import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, gameAssessments, gameCliObjectives, gameSessions, studentProfiles, auditLogs } from "@/db";
import type { GameAssessment, GameSession } from "@/db/schema";
import { modulesForStudent } from "@/lib/learning";
import { award, touchStreak } from "@/lib/gamification";
import { getSettingInt } from "@/lib/settings";
import { GAMES } from "./games";
import { cliObjectiveCounts, cliObjectivesFor, levelOf, variantsOfLevel } from "./cli";
import { CLI_LEVELS, CLI_LEVEL_KEYS, levelConfig, scenarioList, type CliLevel, type CliTopology } from "@/lib/cli-levels";
import type { PlayableObjective } from "@/lib/cli-types";
import { pointsForScore, pointsTopUp } from "./arcade-rules";

/* ══════════════════════════════════════════════════════════════
   FINAL ASSESSMENT + SCORE POINTS

   Net CLI games outside modules are the course's final assessment
   (the student "Assessment task" page), not arcade games. They open
   once every published module is complete.

   Points for module games and final tasks: 0 below the pass mark;
   otherwise that percent of the maximum (module: Settings → module
   points; final task: the game's points). A replay only adds the part
   above the student's best so far, so each game is worth its best score.
   ══════════════════════════════════════════════════════════════ */

/** A Net CLI game that isn't attached to a module = a final assessment task. */
export const isFinalTask = (a: Pick<GameAssessment, "kind" | "game">) =>
  a.kind === "arcade" && Boolean(GAMES[a.game]?.terminal);

/** Is the final assessment open for this student? */
export async function finalUnlocked(userId: number) {
  const cards = await modulesForStudent(userId);
  const done = cards.filter((c) => c.state === "completed").length;
  return { unlocked: cards.length > 0 && done === cards.length, done, total: cards.length };
}

export type ScorePoints = { earned: number; total: number; max: number };

/** Most points one game (or, for a levelled Net CLI game, one level) is worth. */
export async function maxPointsFor(a: GameAssessment, variant: number | null = null) {
  const level = levelOf(a, variant);
  if (level) return levelConfig(a.cliLevels, level).points;
  return isFinalTask(a) ? a.pointsPerRun : Math.max(0, await getSettingInt("module_points", 100));
}

/**
 * Called once, by the request that closed a real (non-preview) session of
 * a module game or a final task. Adds the points this run earns on top of
 * the student's best so far.
 */
export async function awardScorePoints(s: GameSession, a: GameAssessment): Promise<ScorePoints> {
  const max = await maxPointsFor(a, s.cliVariant);
  /* A levelled Net CLI game: each level is worth its own points. */
  const level = levelOf(a, s.cliVariant);
  const [{ before }] = await db
    .select({ before: sql<number>`coalesce(sum(${gameSessions.pointsAwarded}), 0)` })
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, s.userId),
        eq(gameSessions.assessmentId, a.id),
        eq(gameSessions.isPreview, false),
        level ? inArray(gameSessions.cliVariant, variantsOfLevel(a, level)) : undefined
      )
    );
  const already = Number(before);
  const owed = s.passed && s.countsAsAttempt ? pointsForScore(max, s.percent, a.passingScore) : 0;
  const add = pointsTopUp(owed, already);

  let earned = 0;
  if (add > 0) {
    /* Only while still 0, so a repeated call can't add twice. */
    const [row] = await db
      .update(gameSessions)
      .set({ pointsAwarded: add })
      .where(and(eq(gameSessions.id, s.id), eq(gameSessions.pointsAwarded, 0)))
      .returning({ id: gameSessions.id });
    if (row) {
      earned = add;
      await db
        .update(studentProfiles)
        .set({ totalPoints: sql`${studentProfiles.totalPoints} + ${add}` })
        .where(eq(studentProfiles.userId, s.userId));
      await db.insert(auditLogs).values({
        event: isFinalTask(a) ? "final.points" : "module.points",
        userId: s.userId,
        userRole: "student",
        details: `game:${a.id} +${add} (${s.percent}%)`,
      });
    }
  }
  if (isFinalTask(a)) {
    try {
      await touchStreak(s.userId);
    } catch {
      /* never block a result on the streak */
    }
  }
  return { earned, total: already + earned, max };
}

export type LevelStanding = {
  key: CliLevel;
  label: string;
  minutes: number;
  maxPoints: number;
  blurb: string;
  runs: number;
  bestPercent: number;
  passed: boolean;
  points: number;
  firstPassAt: Date | null;
  /* Every topology of this level, with its objectives (for the diagram). */
  scenarios: { variant: number; title: string; topology: CliTopology | null; objectives: PlayableObjective[] }[];
};

/** The final assessment tasks with this student's standing, for the Assessment task page. */
export async function finalTasksFor(userId: number) {
  const games = (
    await db
      .select()
      .from(gameAssessments)
      .where(and(eq(gameAssessments.kind, "arcade"), eq(gameAssessments.status, "published")))
      .orderBy(gameAssessments.pointsPerRun, gameAssessments.title)
  ).filter(isFinalTask);
  if (games.length === 0) return [];

  const counts = await cliObjectiveCounts(games.map((g) => g.id));
  const out = [];
  for (const g of games) {
    const runs = await db
      .select({
        percent: gameSessions.percent,
        passed: gameSessions.passed,
        points: gameSessions.pointsAwarded,
        status: gameSessions.status,
        variant: gameSessions.cliVariant,
        endedAt: gameSessions.endedAt,
      })
      .from(gameSessions)
      .where(and(eq(gameSessions.userId, userId), eq(gameSessions.assessmentId, g.id), eq(gameSessions.isPreview, false)))
      .orderBy(desc(gameSessions.startedAt));
    const ended = runs.filter((r) => r.status !== "active");

    /* Levelled Net CLI game: standing per level, plus every topology. */
    const scen = scenarioList(g.cliScenarios);
    let levels: LevelStanding[] | null = null;
    if (scen.some(Boolean)) {
      const all = await cliObjectivesFor(g.id, "all");
      const rows = await db
        .select({ id: gameCliObjectives.id, variant: gameCliObjectives.variant })
        .from(gameCliObjectives)
        .where(eq(gameCliObjectives.assessmentId, g.id));
      const variantOf = new Map(rows.map((r) => [r.id, r.variant]));
      levels = CLI_LEVEL_KEYS.map((key) => {
        const vs = variantsOfLevel(g, key);
        const mine = ended.filter((r) => r.variant !== null && vs.includes(r.variant));
        const passes = mine.filter((r) => r.passed && r.endedAt).map((r) => r.endedAt!.getTime());
        return {
          key,
          label: CLI_LEVELS[key].label,
          minutes: levelConfig(g.cliLevels, key).minutes,
          maxPoints: levelConfig(g.cliLevels, key).points,
          blurb: CLI_LEVELS[key].blurb,
          runs: mine.length,
          bestPercent: mine.reduce((m, r) => Math.max(m, r.percent), 0),
          passed: passes.length > 0,
          points: mine.reduce((n, r) => n + r.points, 0),
          firstPassAt: passes.length ? new Date(Math.min(...passes)) : null,
          scenarios: vs.map((v) => ({
            variant: v,
            title: scen[v - 1]?.title ?? `Scenario ${v}`,
            topology: scen[v - 1]?.topology ?? null,
            objectives: all.filter((o) => [0, v].includes(variantOf.get(o.id) ?? -1)),
          })),
        };
      }).filter((l) => l.scenarios.length > 0);
    }

    out.push({
      id: g.id,
      title: g.title,
      description: g.description,
      href: `/games/${g.game}/${g.id}`,
      objectives: counts.get(g.id) ?? 0,
      timeLimitSeconds: g.timeLimitSeconds,
      passingScore: g.passingScore,
      maxPoints: levels ? levels.reduce((n, l) => n + l.maxPoints, 0) : g.pointsPerRun,
      runs: ended.length,
      bestPercent: ended.reduce((m, r) => Math.max(m, r.percent), 0),
      passed: levels ? levels.every((l) => l.passed) : ended.some((r) => r.passed),
      points: runs.reduce((n, r) => n + r.points, 0),
      inProgress: runs.some((r) => r.status === "active"),
      levels,
    });
  }
  return out;
}
export type FinalTask = Awaited<ReturnType<typeof finalTasksFor>>[number];

/* ─────────────────────────── certificate ─────────────────────────── */

/**
 * The Net CLI certificate: earned once every published final task is
 * passed (for a levelled Net CLI game: every level). completedAt is when
 * the last of them was first passed.
 */
export async function certificateFor(userId: number) {
  const tasks = await finalTasksFor(userId);
  const rows: { title: string; bestPercent: number; passed: boolean; passingScore: number }[] = [];
  let completedAt: Date | null = null;
  const later = (d: Date | null | undefined) => {
    if (d && (!completedAt || d.getTime() > completedAt.getTime())) completedAt = d;
  };
  for (const t of tasks) {
    if (t.levels) {
      for (const l of t.levels) {
        later(l.firstPassAt);
        rows.push({ title: l.label, bestPercent: l.bestPercent, passed: l.passed, passingScore: t.passingScore });
      }
      continue;
    }
    const [first] = await db
      .select({ at: gameSessions.endedAt })
      .from(gameSessions)
      .where(and(eq(gameSessions.userId, userId), eq(gameSessions.assessmentId, t.id), eq(gameSessions.isPreview, false), eq(gameSessions.passed, true)))
      .orderBy(gameSessions.endedAt)
      .limit(1);
    later(first?.at);
    rows.push({ title: t.title, bestPercent: t.bestPercent, passed: t.passed, passingScore: t.passingScore });
  }
  const earned = tasks.length > 0 && tasks.every((t) => t.passed);
  return { earned, tasks: rows, completedAt: earned ? (completedAt as Date | null) : null };
}

/** After a passing final-task run: the certificate earns "cli-certified". */
export async function checkCertificateBadge(userId: number) {
  try {
    if ((await certificateFor(userId)).earned) await award(userId, ["cli-certified"]);
  } catch (e) {
    console.error("final.checkCertificateBadge", e);
  }
}
