import { and, count, desc, eq, gt, gte, inArray, isNull, sql } from "drizzle-orm";
import { cliObjectiveCounts } from "./cli";
import { db, gameAssessments, gameQuestions, gameSessions, studentProfiles, auditLogs } from "@/db";
import type { GameAssessment, GameSession } from "@/db/schema";
import { touchStreak } from "@/lib/gamification";
import { getSettingInt } from "@/lib/settings";
import { skillGame } from "@/lib/skill";
import { GAMES } from "./games";

/* ══════════════════════════════════════════════════════════════
   ARCADE GAMES

   Standalone game assessments (kind = 'arcade'): always open, played
   as often as students like. Each run is graded on the server like a
   module game; the first N runs per game per day (Settings:
   arcade_scoring_runs, default 3) add leaderboard points scaled by
   the run's score. Later runs are practice.
   ══════════════════════════════════════════════════════════════ */

export { appDayStart, pointsForRun } from "./arcade-rules";
import { appDayStart, pointsForRun } from "./arcade-rules";

export async function dailyScoringRuns() {
  return Math.max(0, await getSettingInt("arcade_scoring_runs", 3));
}

/** Runs of this game today that earned points. */
export async function scoringRunsToday(userId: number, assessmentId: number) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, userId),
        eq(gameSessions.assessmentId, assessmentId),
        eq(gameSessions.isPreview, false),
        gt(gameSessions.pointsAwarded, 0),
        gte(gameSessions.endedAt, appDayStart())
      )
    );
  return Number(n);
}

export type ArcadeRunResult = {
  pointsEarned: number;
  pointsPerRun: number;
  dailyLimit: number;
  scoringRunsLeft: number;
  /* true when this run was practice because today's point runs were used */
  capped: boolean;
};

/**
 * Called once, by the request that closed a real arcade session.
 * Awards the run's points if today's limit allows.
 */
export async function awardArcadeRun(s: GameSession, a: GameAssessment): Promise<ArcadeRunResult> {
  const dailyLimit = await dailyScoringRuns();
  const used = await scoringRunsToday(s.userId, a.id);
  const points = pointsForRun(a.pointsPerRun, s.percent);
  const capped = used >= dailyLimit;

  let pointsEarned = 0;
  if (!capped && points > 0 && s.countsAsAttempt) {
    /* Only while still 0, so a repeated call can't add twice. */
    const [row] = await db
      .update(gameSessions)
      .set({ pointsAwarded: points })
      .where(and(eq(gameSessions.id, s.id), eq(gameSessions.pointsAwarded, 0)))
      .returning({ id: gameSessions.id });
    if (row) {
      pointsEarned = points;
      await db
        .update(studentProfiles)
        .set({ totalPoints: sql`${studentProfiles.totalPoints} + ${points}` })
        .where(eq(studentProfiles.userId, s.userId));
      await db.insert(auditLogs).values({
        event: "arcade.points",
        userId: s.userId,
        userRole: "student",
        details: `game:${a.id} +${points} (${s.percent}%)`,
      });
    }
  }
  try {
    await touchStreak(s.userId);
  } catch {
    /* never block a result on the streak */
  }

  return {
    pointsEarned,
    pointsPerRun: a.pointsPerRun,
    dailyLimit,
    scoringRunsLeft: Math.max(0, dailyLimit - used - (pointsEarned > 0 ? 1 : 0)),
    capped,
  };
}

/** Published arcade games with this student's stats, for the games page. */
export async function arcadeGamesFor(userId: number) {
  const games = await db
    .select()
    .from(gameAssessments)
    .where(and(eq(gameAssessments.kind, "arcade"), eq(gameAssessments.status, "published")))
    .orderBy(desc(gameAssessments.publishedAt))
    /* Net CLI games are the final assessment (Assessment task page), not arcade games. */
    .then((rows) => rows.filter((g) => GAMES[g.game] && !GAMES[g.game].terminal));
  if (games.length === 0) return [];
  const ids = games.map((g) => g.id);

  const qCounts = await db
    .select({ id: gameQuestions.assessmentId, n: count() })
    .from(gameQuestions)
    .where(and(inArray(gameQuestions.assessmentId, ids), isNull(gameQuestions.archivedAt)))
    .groupBy(gameQuestions.assessmentId);

  const mine = await db
    .select({
      id: gameSessions.assessmentId,
      plays: count(),
      best: sql<number>`coalesce(max(${gameSessions.percent}), 0)`,
      points: sql<number>`coalesce(sum(${gameSessions.pointsAwarded}), 0)`,
    })
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, userId),
        inArray(gameSessions.assessmentId, ids),
        eq(gameSessions.isPreview, false),
        eq(gameSessions.countsAsAttempt, true)
      )
    )
    .groupBy(gameSessions.assessmentId);

  /* Point runs today, per game. A separate query so the date goes through
     the column's own encoding (a Date inside raw SQL crashes the driver). */
  const todayRows = await db
    .select({ id: gameSessions.assessmentId, n: count() })
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, userId),
        inArray(gameSessions.assessmentId, ids),
        eq(gameSessions.isPreview, false),
        gt(gameSessions.pointsAwarded, 0),
        gte(gameSessions.endedAt, appDayStart())
      )
    )
    .groupBy(gameSessions.assessmentId);
  const todayById = new Map(todayRows.map((r) => [r.id, Number(r.n)]));

  const everyone = await db
    .select({ id: gameSessions.assessmentId, players: sql<number>`count(distinct ${gameSessions.userId})` })
    .from(gameSessions)
    .where(and(inArray(gameSessions.assessmentId, ids), eq(gameSessions.isPreview, false)))
    .groupBy(gameSessions.assessmentId);

  const limit = await dailyScoringRuns();
  const q = new Map(qCounts.map((r) => [r.id, Number(r.n)]));
  /* Net CLI games have objectives instead of questions. */
  for (const [id, n] of await cliObjectiveCounts(games.filter((g) => GAMES[g.game]?.terminal).map((g) => g.id))) q.set(id, n);
  /* Skill games have no questions: count the decisions in a run. */
  for (const g of games) {
    const sk = skillGame(g.game);
    if (sk) q.set(g.id, sk.rounds(String((g.settings as Record<string, unknown> | null)?.difficulty ?? "easy")));
  }
  const m = new Map(mine.map((r) => [r.id, r]));
  const p = new Map(everyone.map((r) => [r.id, Number(r.players)]));

  return games
    .filter((g) => (q.get(g.id) ?? 0) > 0)
    .map((g) => {
      const s = m.get(g.id);
      const today = todayById.get(g.id) ?? 0;
      return {
        id: g.id,
        game: g.game,
        gameName: GAMES[g.game].name,
        title: g.title,
        description: g.description,
        coverUrl: g.coverUrl,
        href: `/games/${g.game}/${g.id}`,
        pointsPerRun: g.pointsPerRun,
        questionCount: q.get(g.id) ?? 0,
        timeLimitSeconds: g.timeLimitSeconds,
        plays: Number(s?.plays ?? 0),
        bestPercent: Number(s?.best ?? 0),
        pointsEarned: Number(s?.points ?? 0),
        scoringRunsLeft: Math.max(0, limit - today),
        dailyLimit: limit,
        players: p.get(g.id) ?? 0,
        publishedAt: g.publishedAt,
      };
    });
}
export type ArcadeGameCard = Awaited<ReturnType<typeof arcadeGamesFor>>[number];
