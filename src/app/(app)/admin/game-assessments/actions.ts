"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, eq, isNull, max, ne } from "drizzle-orm";
import {
  db, modules, auditLogs, gameAssessments, gameQuestions, gameQuestionChoices, gameSessions, gameCliObjectives,
} from "@/db";
import { OBJECTIVE_KINDS, OBJECTIVE_IFACES } from "@/lib/cli-types";
import { requireRole } from "@/lib/guard";
import { notify, studentIds } from "@/lib/notify";
import { isFinalTask } from "@/lib/game-assessments/final";
import { adminHomeFor } from "@/lib/game-assessments/admin-paths";
import { GAMES, defaultSettings, settingsSchema, normalizeSettings } from "@/lib/game-assessments/games";
import {
  assessmentDetailsSchema, assessmentRulesSchema, questionSchema, firstIssue,
} from "@/lib/game-assessments/validators";
import {
  answeredQuestionIds, assessmentForEditor, choiceRows, publishProblems, realSessionCount,
} from "@/lib/game-assessments/admin";

/* Admin and superadmin, same as the rest of the admin actions. Every
   action checks the role itself: a request can reach an action without
   ever rendering the page. */
const ADMIN = ["admin", "superadmin"] as const;
const LIST = "/admin/game-assessments";

type Tab = "details" | "settings" | "questions" | "preview";

function editor(id: number, tab: Tab, msg?: { error?: string; saved?: string }): never {
  const q = new URLSearchParams({ tab });
  if (msg?.error) q.set("error", msg.error);
  if (msg?.saved) q.set("saved", msg.saved);
  redirect(`${LIST}/${id}?${q.toString()}`);
}

function refresh(id?: number) {
  revalidatePath(LIST);
  revalidatePath("/admin/arcade");
  revalidatePath("/admin/assessment-task");
  if (id) revalidatePath(`${LIST}/${id}`);
}

async function audit(me: { userId: number; role: string }, event: string, details: string) {
  await db.insert(auditLogs).values({
    event, userId: me.userId, userRole: me.role, details: details.slice(0, 500),
  });
}

/* ─────────────────────────── assessments ─────────────────────────── */

export async function createAssessment(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const parsed = assessmentDetailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    redirect(`${LIST}/new?error=${encodeURIComponent(firstIssue(parsed.error))}`);
  }
  const d = parsed.data;
  const back = `${LIST}/new${d.kind === "arcade" ? "?kind=arcade&" : "?"}`;
  if (d.kind === "module" && GAMES[d.game].arcadeOnly) {
    redirect(`${back}error=${encodeURIComponent(`${GAMES[d.game].name} is an arcade game. Pick another game for a module.`)}`);
  }

  /* Arcade games are standalone: no module, unlimited plays. */
  let moduleId: number | null = null;
  if (d.kind === "module") {
    moduleId = Number(d.moduleId);
    const mod = await db.query.modules.findFirst({ where: eq(modules.id, moduleId) });
    if (!mod) redirect(`${back}error=${encodeURIComponent("That module no longer exists.")}`);

    const taken = await db.query.gameAssessments.findFirst({
      where: eq(gameAssessments.moduleId, moduleId),
    });
    if (taken) {
      redirect(`${back}error=${encodeURIComponent(`Module ${mod.moduleNumber} already has a game assessment (${taken.title}).`)}`);
    }
  }

  const [row] = await db
    .insert(gameAssessments)
    .values({
      kind: d.kind,
      moduleId,
      ...(d.kind === "arcade"
        ? { pointsPerRun: d.pointsPerRun, coverUrl: d.coverUrl || null, maxAttempts: 0, cooldownMinutes: 0 }
        : {}),
      game: d.game,
      title: d.title,
      description: d.description,
      instructions: d.instructions,
      settings: defaultSettings(d.game),
      createdBy: me.userId,
    })
    .returning({ id: gameAssessments.id });

  await audit(me, "game_assessment.created", `${d.title} (${d.game}) ${d.kind === "arcade" ? "arcade" : `module:${moduleId}`}`);
  refresh();
  editor(row.id, "questions", { saved: "Assessment created. Add questions next." });
}

export async function updateDetails(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const current = id ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) }) : null;
  if (!current) redirect(LIST);

  /* The kind never changes after creation. */
  const parsed = assessmentDetailsSchema.safeParse({ ...Object.fromEntries(formData), kind: current.kind });
  if (!parsed.success) editor(id, "details", { error: firstIssue(parsed.error) });
  const d = parsed.data;
  const newModuleId = current.kind === "module" ? Number(d.moduleId) : null;
  if (current.kind === "module" && GAMES[d.game].arcadeOnly) {
    editor(id, "details", { error: `${GAMES[d.game].name} is an arcade game. Pick another game for a module.` });
  }

  const movesModule = current.kind === "module" && newModuleId !== current.moduleId;
  const changesGame = d.game !== current.game;

  if ((movesModule || changesGame) && (await realSessionCount(id)) > 0) {
    editor(id, "details", {
      error: "Students have already played this assessment, so its module and game can't change. To start over, delete it (that erases their attempts) and create a new one.",
    });
  }
  if (movesModule) {
    const taken = await db.query.gameAssessments.findFirst({
      where: and(eq(gameAssessments.moduleId, newModuleId!), ne(gameAssessments.id, id)),
    });
    if (taken) editor(id, "details", { error: `That module already has a game assessment (${taken.title}).` });
  }

  await db.transaction(async (tx) => {
    await tx
      .update(gameAssessments)
      .set({
        moduleId: newModuleId,
        ...(current.kind === "arcade" ? { pointsPerRun: d.pointsPerRun, coverUrl: d.coverUrl || null } : {}),
        game: d.game,
        title: d.title,
        description: d.description,
        instructions: d.instructions,
        ...(changesGame ? { settings: defaultSettings(d.game) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(gameAssessments.id, id));
    /* A different game has different objects; old attachments are meaningless. */
    if (changesGame) {
      await tx.update(gameQuestions).set({ anchor: null }).where(eq(gameQuestions.assessmentId, id));
    }
  });

  /* A module with no published game can't be completed, so moving a
     game away never auto-completes the old module (see lib/learning.ts). */

  await audit(me, "game_assessment.updated", `${id} ${d.title}`);
  refresh(id);
  editor(id, "details", {
    saved: changesGame ? "Saved. Game changed: settings reset and question placements cleared." : "Saved.",
  });
}

export async function updateRules(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  if (!id) redirect(LIST);

  const parsed = assessmentRulesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) editor(id, "settings", { error: firstIssue(parsed.error) });
  const r = parsed.data;

  await db
    .update(gameAssessments)
    .set({
      passingScore: r.passingScore,
      maxAttempts: r.maxAttempts,
      cooldownMinutes: r.cooldownMinutes,
      timeLimitSeconds: r.timeLimitMinutes > 0 ? r.timeLimitMinutes * 60 : null,
      freeRestarts: r.freeRestarts,
      wrongAnswerPolicy: r.wrongAnswerPolicy,
      retryPenaltyPercent: r.retryPenaltyPercent,
      requireFullscreen: r.requireFullscreen,
      updatedAt: new Date(),
    })
    .where(eq(gameAssessments.id, id));

  await audit(me, "game_assessment.rules", String(id));
  refresh(id);
  editor(id, "settings", { saved: "Assessment rules saved." });
}

export async function updateGameSettings(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const a = id ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) }) : null;
  if (!a) redirect(LIST);

  /* Unchecked checkboxes aren't posted at all; read them explicitly. */
  const raw: Record<string, unknown> = {};
  for (const f of GAMES[a.game].settings) {
    raw[f.key] = f.kind === "boolean" ? formData.has(`s_${f.key}`) : formData.get(`s_${f.key}`);
  }
  const settings = settingsSchema(a.game).parse(raw);

  await db
    .update(gameAssessments)
    .set({ settings, updatedAt: new Date() })
    .where(eq(gameAssessments.id, id));

  /* Settings can shrink the set of objects (e.g. a smaller maze). Clear
     attachments that no longer exist so they get re-picked or auto-placed. */
  const slots = new Set(GAMES[a.game].anchors(settings).map((s) => s.key));
  const qs = await db
    .select({ id: gameQuestions.id, anchor: gameQuestions.anchor })
    .from(gameQuestions)
    .where(and(eq(gameQuestions.assessmentId, id), isNull(gameQuestions.archivedAt)));
  const orphaned = qs.filter((q) => q.anchor && !slots.has(q.anchor));
  for (const q of orphaned) {
    await db.update(gameQuestions).set({ anchor: null }).where(eq(gameQuestions.id, q.id));
  }

  await audit(me, "game_assessment.settings", String(id));
  refresh(id);
  editor(id, "settings", {
    saved: orphaned.length
      ? `Game settings saved. ${orphaned.length} question placement(s) no longer existed and were cleared.`
      : "Game settings saved.",
  });
}

export async function publishAssessment(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const a = id ? await assessmentForEditor(id) : null;
  if (!a) redirect(LIST);

  const problems = publishProblems({
    game: a.a.game,
    passingScore: a.a.passingScore,
    settings: a.settings,
    questions: a.questions,
    cliObjectiveCount: a.cliObjectives.length,
  });
  if (problems.length) editor(id, (formData.get("tab") as Tab) || "details", { error: problems[0] });

  await db
    .update(gameAssessments)
    .set({ status: "published", publishedAt: new Date(), updatedAt: new Date() })
    .where(eq(gameAssessments.id, id));

  await audit(me, "game_assessment.published", `${id} ${a.a.title}`);
  /* Tell students, once per game. */
  const mod = a.a.moduleId ? await db.query.modules.findFirst({ where: eq(modules.id, a.a.moduleId) }) : null;
  /* A game for a module students can't see yet stays quiet. */
  if (!a.a.moduleId || mod?.isPublished) await notify(await studentIds(), isFinalTask(a.a)
    ? { kind: "content", key: `content:game:${id}`, title: `Final assessment ready: ${a.a.title}`, body: "It opens once you finish every module.", link: "/student/assessment" }
    : a.a.kind === "arcade"
      ? { kind: "content", key: `content:game:${id}`, title: `New arcade game: ${a.a.title}`, body: "Play it on the Arcade games page.", link: "/student/arcade" }
      : { kind: "content", key: `content:game:${id}`, title: `Module game ready: ${a.a.title}`, body: mod ? `Module ${mod.moduleNumber}'s game is live. Finish the lessons, then pass it to complete the module.` : "A module game is live.", link: a.a.moduleId ? `/student/modules/${a.a.moduleId}` : "/student/modules" });
  refresh(id);
  revalidatePath("/student/modules");
  revalidatePath("/student/arcade");
  editor(id, (formData.get("tab") as Tab) || "details", {
    saved: a.a.kind === "arcade" ? "Published. It's on the Arcade games page now." : "Published. It's now this module's final assessment.",
  });
}

export async function unpublishAssessment(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const a = id ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) }) : null;
  if (!a) redirect(LIST);

  await db
    .update(gameAssessments)
    .set({ status: "draft", updatedAt: new Date() })
    .where(eq(gameAssessments.id, id));

  revalidatePath("/student/arcade");

  await audit(me, "game_assessment.unpublished", `${id} ${a.title}`);
  refresh(id);
  revalidatePath("/student/modules");
  revalidatePath("/student");

  const fromList = formData.get("from") === "list";
  const msg = a.moduleId
    ? "Unpublished. It's a draft again: students can't complete this module (or unlock the next one) until a game is published for it."
    : "Unpublished. It's a draft again and hidden from students.";
  if (fromList) redirect(`${adminHomeFor(a)}?saved=${encodeURIComponent(msg)}`);
  editor(id, (formData.get("tab") as Tab) || "details", { saved: msg });
}

export async function deleteAssessment(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const a = id ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) }) : null;
  if (!a) redirect(LIST);

  if (a.isBuiltin) {
    redirect(`${LIST}/${id}?tab=details&error=${encodeURIComponent("Built-in arcade games can't be deleted. Unpublish it to hide it from students.")}`);
  }

  const confirm = String(formData.get("confirm") ?? "").trim();
  if (confirm !== "DELETE") {
    redirect(`${LIST}/${id}?tab=details&error=${encodeURIComponent('Type DELETE to confirm.')}`);
  }

  /* Students' attempts go with it: sessions first (their answers and
     interruptions cascade), then the assessment (questions, choices and
     per-student progress cascade). XP and points already earned stay,
     and modules students already completed stay complete. */
  const attempts = await realSessionCount(id);
  await db.transaction(async (tx) => {
    await tx.delete(gameSessions).where(eq(gameSessions.assessmentId, id));
    await tx.delete(gameAssessments).where(eq(gameAssessments.id, id));
  });

  await audit(me, "game_assessment.deleted", `${id} ${a.title}${attempts ? ` (erased ${attempts} student session(s))` : ""}`);
  refresh();
  revalidatePath("/admin/arcade");
  revalidatePath("/admin/assessment-task");
  redirect(`${adminHomeFor(a)}?saved=${encodeURIComponent(`Deleted "${a.title}".`)}`);
}

/* ──────────────────────────── questions ──────────────────────────── */

export async function saveQuestion(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const assessmentId = Number(formData.get("assessmentId"));
  const questionId = Number(formData.get("questionId") || 0);
  const a = assessmentId
    ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, assessmentId) })
    : null;
  if (!a) redirect(LIST);

  const parsed = questionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) editor(assessmentId, "questions", { error: firstIssue(parsed.error) });
  const q = parsed.data;

  const info = GAMES[a.game];
  if (!info.questionTypes.includes(q.type)) {
    editor(assessmentId, "questions", { error: `${info.name} doesn't support that question type.` });
  }

  /* Placement: must exist for the current settings and not be used twice. */
  const anchor = q.anchor || null;
  if (anchor) {
    const slots = info.anchors(normalizeSettings(a.game, a.settings)).map((s) => s.key);
    if (!slots.includes(anchor)) {
      editor(assessmentId, "questions", { error: `That ${info.anchorNoun.toLowerCase()} doesn't exist with the current game settings.` });
    }
    const clash = await db.query.gameQuestions.findFirst({
      where: and(
        eq(gameQuestions.assessmentId, assessmentId),
        eq(gameQuestions.anchor, anchor),
        isNull(gameQuestions.archivedAt),
        ...(questionId ? [ne(gameQuestions.id, questionId)] : [])
      ),
    });
    if (clash) {
      editor(assessmentId, "questions", { error: `Another question is already on that ${info.anchorNoun.toLowerCase()}.` });
    }
  }

  if (questionId) {
    const existing = await db.query.gameQuestions.findFirst({
      where: and(eq(gameQuestions.id, questionId), eq(gameQuestions.assessmentId, assessmentId)),
    });
    if (!existing) editor(assessmentId, "questions", { error: "That question no longer exists." });
    /* Answers are stored against choice ids. Rewriting a question students
       have already answered would change what their answers mean. */
    if ((await answeredQuestionIds([questionId])).length > 0) {
      editor(assessmentId, "questions", {
        error: "Students have answered this question, so it can't be edited. Delete it (it's archived, not erased) and add a new one.",
      });
    }
  }

  await db.transaction(async (tx) => {
    let id = questionId;
    const values = {
      type: q.type,
      prompt: q.prompt,
      scenario: q.scenario || null,
      explanation: q.explanation,
      points: q.points,
      anchor,
    };
    if (id) {
      /* Editing a starter question makes it the admin's own. */
      await tx.update(gameQuestions).set({ ...values, isStarter: false }).where(eq(gameQuestions.id, id));
      await tx.delete(gameQuestionChoices).where(eq(gameQuestionChoices.questionId, id));
    } else {
      const [{ maxOrder }] = await tx
        .select({ maxOrder: max(gameQuestions.sortOrder) })
        .from(gameQuestions)
        .where(eq(gameQuestions.assessmentId, assessmentId));
      const [row] = await tx
        .insert(gameQuestions)
        .values({ ...values, assessmentId, sortOrder: (maxOrder ?? 0) + 1 })
        .returning({ id: gameQuestions.id });
      id = row.id;
    }
    await tx.insert(gameQuestionChoices).values(choiceRows(id, q.choices));
    /* A built-in game's starter questions step aside once the admin adds
       a question of their own. Archived, not deleted: past runs keep
       their answers. */
    if (!questionId) await tx
      .update(gameQuestions)
      .set({ archivedAt: new Date() })
      .where(
        and(
          eq(gameQuestions.assessmentId, assessmentId),
          eq(gameQuestions.isStarter, true),
          isNull(gameQuestions.archivedAt),
          ne(gameQuestions.id, id)
        )
      );
    await tx
      .update(gameAssessments)
      .set({ updatedAt: new Date() })
      .where(eq(gameAssessments.id, assessmentId));
  });

  await audit(me, questionId ? "game_question.updated" : "game_question.created", `assessment:${assessmentId}`);
  refresh(assessmentId);
  editor(assessmentId, "questions", { saved: questionId ? "Question updated." : "Question added." });
}

export async function deleteQuestion(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const assessmentId = Number(formData.get("assessmentId"));
  const q = id
    ? await db.query.gameQuestions.findFirst({
        where: and(eq(gameQuestions.id, id), eq(gameQuestions.assessmentId, assessmentId)),
      })
    : null;
  if (!q) editor(assessmentId, "questions");

  const answered = (await answeredQuestionIds([id])).length > 0;
  if (answered) {
    /* Keep it for the attempt history; it just stops appearing. */
    await db.update(gameQuestions).set({ archivedAt: new Date(), anchor: null }).where(eq(gameQuestions.id, id));
  } else {
    await db.delete(gameQuestions).where(eq(gameQuestions.id, id)); // choices cascade
  }

  await audit(me, "game_question.deleted", `assessment:${assessmentId} q:${id}${answered ? " (archived)" : ""}`);
  refresh(assessmentId);
  editor(assessmentId, "questions", { saved: answered ? "Question archived (students had answered it)." : "Question deleted." });
}

export async function moveQuestion(formData: FormData) {
  await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const assessmentId = Number(formData.get("assessmentId"));
  const dir = formData.get("dir") === "up" ? -1 : 1;

  const rows = await db
    .select({ id: gameQuestions.id })
    .from(gameQuestions)
    .where(and(eq(gameQuestions.assessmentId, assessmentId), isNull(gameQuestions.archivedAt)))
    .orderBy(asc(gameQuestions.sortOrder), asc(gameQuestions.id));

  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i === -1 || j < 0 || j >= rows.length) editor(assessmentId, "questions");

  [rows[i], rows[j]] = [rows[j], rows[i]];
  /* Rewrite as a clean 1..n so gaps and ties from older edits disappear. */
  await db.transaction(async (tx) => {
    for (let k = 0; k < rows.length; k++) {
      await tx.update(gameQuestions).set({ sortOrder: k + 1 }).where(eq(gameQuestions.id, rows[k].id));
    }
  });

  refresh(assessmentId);
  editor(assessmentId, "questions");
}


/* ─────────────────────────── Net CLI objectives ─────────────────────────── */

const IP = /^\d{1,3}(\.\d{1,3}){3}$/;

/** Add an objective to a Net CLI game. The first one an admin adds removes the starters. */
export async function addCliObjective(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const assessmentId = Number(formData.get("assessmentId"));
  const a = assessmentId ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, assessmentId) }) : null;
  if (!a) redirect(LIST);
  if (!GAMES[a.game].terminal) editor(assessmentId, "questions", { error: "This game uses questions, not objectives." });

  const def = OBJECTIVE_KINDS.find((k) => k.kind === formData.get("kind"));
  if (!def) editor(assessmentId, "questions", { error: "Pick what the student has to do." });

  const field = (k: string) => String(formData.get(k) ?? "").trim().slice(0, 120) || null;
  const given = { iface: def.needs.includes("iface") ? field("iface") : null, value: def.needs.includes("value") ? field("value") : null, value2: def.needs.includes("value2") ? field("value2") : null };
  const missing = def.needs.find((n) => !given[n]);
  if (missing) {
    editor(assessmentId, "questions", { error: `"${def.label}" needs ${missing === "iface" ? "an interface" : "a value"}.` });
  }
  if (given.iface && !OBJECTIVE_IFACES.includes(given.iface)) {
    editor(assessmentId, "questions", { error: "Pick an interface from the list." });
  }
  /* Address-like values must be addresses, or the objective could never be met. */
  if (def.kind === "interface_ip" && !(IP.test(given.value ?? "") && IP.test(given.value2 ?? ""))) {
    editor(assessmentId, "questions", { error: "Enter the address and mask as dotted numbers, e.g. 192.168.1.1 and 255.255.255.0." });
  }
  if (def.kind === "static_route" && !(/^\S+ \S+$/.test(given.value ?? "") && IP.test(given.value2 ?? ""))) {
    editor(assessmentId, "questions", { error: 'Static route: network and mask as "10.0.0.0 255.0.0.0", next hop as an address.' });
  }

  const [{ top }] = await db
    .select({ top: max(gameCliObjectives.sortOrder) })
    .from(gameCliObjectives)
    .where(eq(gameCliObjectives.assessmentId, assessmentId));
  const removed = await db.transaction(async (tx) => {
    const gone = await tx
      .delete(gameCliObjectives)
      .where(and(eq(gameCliObjectives.assessmentId, assessmentId), eq(gameCliObjectives.isStarter, true)))
      .returning({ id: gameCliObjectives.id });
    await tx.insert(gameCliObjectives).values({ assessmentId, kind: def.kind, ...given, sortOrder: (top ?? 0) + 1 });
    return gone.length;
  });

  await audit(me, "game_cli_objective.added", `assessment:${assessmentId} ${def.kind}`);
  refresh(assessmentId);
  editor(assessmentId, "questions", {
    saved: removed ? "Objective added. The starter objectives were removed." : "Objective added.",
  });
}

export async function deleteCliObjective(formData: FormData) {
  const me = await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const assessmentId = Number(formData.get("assessmentId"));
  await db
    .delete(gameCliObjectives)
    .where(and(eq(gameCliObjectives.id, id), eq(gameCliObjectives.assessmentId, assessmentId)));
  await audit(me, "game_cli_objective.deleted", `assessment:${assessmentId} o:${id}`);
  refresh(assessmentId);
  editor(assessmentId, "questions", { saved: "Objective removed." });
}

export async function moveCliObjective(formData: FormData) {
  await requireRole(...ADMIN);
  const id = Number(formData.get("id"));
  const assessmentId = Number(formData.get("assessmentId"));
  const dir = formData.get("dir") === "up" ? -1 : 1;
  const rows = await db
    .select({ id: gameCliObjectives.id })
    .from(gameCliObjectives)
    .where(eq(gameCliObjectives.assessmentId, assessmentId))
    .orderBy(asc(gameCliObjectives.sortOrder), asc(gameCliObjectives.id));
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i === -1 || j < 0 || j >= rows.length) editor(assessmentId, "questions");
  [rows[i], rows[j]] = [rows[j], rows[i]];
  await db.transaction(async (tx) => {
    for (let k = 0; k < rows.length; k++) {
      await tx.update(gameCliObjectives).set({ sortOrder: k + 1 }).where(eq(gameCliObjectives.id, rows[k].id));
    }
  });
  refresh(assessmentId);
  editor(assessmentId, "questions");
}
