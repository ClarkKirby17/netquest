import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import {
  db, modules, lessons, gameAssessments, gameQuestions, gameQuestionChoices,
  gameSessions, gameSessionAnswers, gameCliObjectives,
} from "@/db";
import type { AssessmentGame } from "@/db/schema";
import { skillGame } from "@/lib/skill";
import { GAMES, normalizeSettings } from "./games";
import { cliObjectiveCounts, cliObjectivesFor } from "./cli";
import { CLI_LEVELS, CLI_TOPOLOGIES, scenarioList } from "@/lib/cli-levels";
import type { ChoicesInput } from "./validators";

/* ══════════════════════════════════════════════════════════════
   GAME ASSESSMENTS: ADMIN DATA LAYER

   Queries and rules for the admin pages. Authorization happens in the
   "use server" actions that call these (requireRole first, always).
   ══════════════════════════════════════════════════════════════ */

/** Every assessment with its module and question count. */
export async function listAssessments() {
  /* Left join: arcade games have no module. */
  const rows = await db
    .select({
      a: gameAssessments,
      moduleId: modules.id,
      moduleNumber: modules.moduleNumber,
      moduleTitle: modules.title,
    })
    .from(gameAssessments)
    .leftJoin(modules, eq(modules.id, gameAssessments.moduleId))
    .orderBy(asc(modules.moduleNumber), asc(gameAssessments.title));

  const ids = rows.map((r) => r.a.id);
  const counts = ids.length
    ? await db
        .select({ id: gameQuestions.assessmentId, n: count() })
        .from(gameQuestions)
        .where(and(inArray(gameQuestions.assessmentId, ids), isNull(gameQuestions.archivedAt)))
        .groupBy(gameQuestions.assessmentId)
    : [];
  const byId = new Map(counts.map((c) => [c.id, Number(c.n)]));
  /* Net CLI games count objectives instead. */
  const cliIds = rows.filter((r) => GAMES[r.a.game]?.terminal).map((r) => r.a.id);
  for (const [id, n] of await cliObjectiveCounts(cliIds)) byId.set(id, n);
  /* Skill games: the decisions in one run at their default difficulty. */
  for (const r of rows) {
    const sk = skillGame(r.a.game);
    if (sk) byId.set(r.a.id, sk.rounds(String((r.a.settings as Record<string, unknown> | null)?.difficulty ?? "easy")));
  }

  return rows.map((r) => ({ ...r, questionCount: byId.get(r.a.id) ?? 0 }));
}

/** Modules with their lesson counts, flagging modules that already have a game. */
export async function moduleOptions() {
  const rows = await db
    .select({
      id: modules.id,
      moduleNumber: modules.moduleNumber,
      title: modules.title,
      isPublished: modules.isPublished,
      lessonCount: count(lessons.id),
    })
    .from(modules)
    .leftJoin(lessons, eq(lessons.moduleId, modules.id))
    .groupBy(modules.id, modules.moduleNumber, modules.title, modules.isPublished)
    .orderBy(asc(modules.moduleNumber));
  const taken = await db
    .select({ moduleId: gameAssessments.moduleId, id: gameAssessments.id })
    .from(gameAssessments)
    .where(eq(gameAssessments.kind, "module"));
  const takenBy = new Map(taken.map((t) => [t.moduleId, t.id]));
  return rows.map((r) => ({ ...r, lessonCount: Number(r.lessonCount), takenBy: takenBy.get(r.id) ?? null }));
}
export type ModuleOption = Awaited<ReturnType<typeof moduleOptions>>[number];

/** One assessment for the editor: details, module, questions with choices. */
export async function assessmentForEditor(id: number) {
  const [row] = await db
    .select({ a: gameAssessments, module: modules })
    .from(gameAssessments)
    .leftJoin(modules, eq(modules.id, gameAssessments.moduleId))
    .where(eq(gameAssessments.id, id))
    .limit(1);
  if (!row) return null;

  const questions = await db
    .select()
    .from(gameQuestions)
    .where(and(eq(gameQuestions.assessmentId, id), isNull(gameQuestions.archivedAt)))
    .orderBy(asc(gameQuestions.sortOrder), asc(gameQuestions.id));

  const qIds = questions.map((q) => q.id);
  const choices = qIds.length
    ? await db
        .select()
        .from(gameQuestionChoices)
        .where(inArray(gameQuestionChoices.questionId, qIds))
        .orderBy(asc(gameQuestionChoices.sortOrder), asc(gameQuestionChoices.id))
    : [];

  const answered = new Set(await answeredQuestionIds(qIds));
  const realSessions = await realSessionCount(id);
  const scen = scenarioList(row.a.cliScenarios);
  const names = new Map(
    scen.flatMap((x, i) =>
      x ? [[i + 1, [x.topology ? CLI_TOPOLOGIES[x.topology].label : null, CLI_LEVELS[x.level].label, x.title].filter(Boolean).join(" · ")] as [number, string]] : []
    )
  );
  const cliObjectives = GAMES[row.a.game]?.terminal ? await cliObjectivesFor(id, "all", names) : [];
  const starterObjectives = cliObjectives.length
    ? new Set(
        (await db.query.gameCliObjectives.findMany({ where: eq(gameCliObjectives.assessmentId, id) }))
          .filter((o) => o.isStarter)
          .map((o) => o.id)
      )
    : new Set<number>();

  return {
    ...row,
    cliObjectives: cliObjectives.map((o) => ({ ...o, isStarter: starterObjectives.has(o.id) })),
    settings: normalizeSettings(row.a.game, row.a.settings),
    realSessions,
    questions: questions.map((q) => ({
      ...q,
      answered: answered.has(q.id),
      choices: choices.filter((c) => c.questionId === q.id),
    })),
  };
}
export type EditorAssessment = NonNullable<Awaited<ReturnType<typeof assessmentForEditor>>>;
export type EditorQuestion = EditorAssessment["questions"][number];

/** Sessions by real students (admin previews don't count). */
export async function realSessionCount(assessmentId: number) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(gameSessions)
    .where(and(eq(gameSessions.assessmentId, assessmentId), eq(gameSessions.isPreview, false)));
  return Number(n);
}

/** Question ids that have stored answers (any session). */
export async function answeredQuestionIds(questionIds: number[]) {
  if (questionIds.length === 0) return [];
  const rows = await db
    .selectDistinct({ id: gameSessionAnswers.questionId })
    .from(gameSessionAnswers)
    .where(inArray(gameSessionAnswers.questionId, questionIds));
  return rows.map((r) => r.id);
}

/**
 * Delete guard for modules. Returns the module's game assessment title
 * if it has real student sessions (then the module can't be deleted).
 */
export async function assessmentBlockingModuleDelete(moduleId: number) {
  const a = await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.moduleId, moduleId) });
  if (!a) return null;
  return (await realSessionCount(a.id)) > 0 ? a.title : null;
}

/**
 * Remove a module's game assessment (only after the guard above returned
 * null). Preview sessions go first because sessions restrict deletes;
 * questions, choices and progress cascade.
 */
export async function removeAssessmentForModule(moduleId: number) {
  const a = await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.moduleId, moduleId) });
  if (!a) return;
  await db.transaction(async (tx) => {
    await tx.delete(gameSessions).where(eq(gameSessions.assessmentId, a.id));
    await tx.delete(gameAssessments).where(eq(gameAssessments.id, a.id));
  });
}

/** Problems that stop an assessment from being published. Empty = ready. */
export function publishProblems(a: {
  game: AssessmentGame;
  passingScore: number;
  questions: { anchor: string | null; choices: { id: number }[] }[];
  settings: Record<string, unknown>;
  cliObjectiveCount?: number;
}) {
  const problems: string[] = [];
  const info = GAMES[a.game];
  if (!info.playable) {
    problems.push(`${info.name} isn't playable yet. Publishing opens once the game ships, so students can't get stuck on a module.`);
  }
  if (info.skill) {
    /* Graded on play: nothing to add before publishing. */
    if (a.passingScore < 1 || a.passingScore > 100) problems.push("Passing score must be between 1 and 100.");
    return problems;
  }
  if (info.terminal) {
    if (!a.cliObjectiveCount) problems.push("Add at least one objective.");
    if (a.passingScore < 1 || a.passingScore > 100) problems.push("Passing score must be between 1 and 100.");
    return problems;
  }
  if (a.questions.length === 0) problems.push("Add at least one question.");
  if (a.questions.some((q) => q.choices.length < 2)) problems.push("Every question needs at least two answers.");
  if (a.passingScore < 1 || a.passingScore > 100) problems.push("Passing score must be between 1 and 100.");
  const required = Number(a.settings.requiredInteractions ?? 0);
  if (required > a.questions.length) {
    problems.push(`"${info.anchorNoun}s to complete" is ${required}, but there are only ${a.questions.length} questions.`);
  }

  const slots = info.anchors(a.settings).map((s) => s.key);
  if (a.questions.length > slots.length) {
    problems.push(`${info.name} has ${slots.length} ${info.anchorNoun.toLowerCase()} slots for these settings, but there are ${a.questions.length} questions.`);
  }
  const anchors = a.questions.map((q) => q.anchor).filter(Boolean) as string[];
  if (anchors.some((k) => !slots.includes(k))) {
    problems.push(`Some questions are attached to a ${info.anchorNoun.toLowerCase()} that doesn't exist with the current settings. Re-pick them.`);
  }
  if (new Set(anchors).size !== anchors.length) {
    problems.push(`Two questions share the same ${info.anchorNoun.toLowerCase()}.`);
  }
  return problems;
}

/** Turn the builder's answer JSON into choice rows. */
export function choiceRows(questionId: number, c: ChoicesInput) {
  if (c.kind === "single") {
    return c.options.map((label, i) => ({
      questionId, label, isCorrect: i === c.correctIndex, sortOrder: i,
    }));
  }
  if (c.kind === "matching") {
    return c.pairs.flatMap((p, i) => [
      { questionId, label: p.left, side: "left", pairKey: `p${i + 1}`, sortOrder: i },
      { questionId, label: p.right, side: "right", pairKey: `p${i + 1}`, sortOrder: i },
    ]);
  }
  return c.items.map((label, i) => ({ questionId, label, correctPosition: i + 1, sortOrder: i }));
}
