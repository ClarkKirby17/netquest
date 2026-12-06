import { and, asc, count, desc, eq, inArray, isNotNull, or } from "drizzle-orm";
import { db, gameCliObjectives, gameSessions } from "@/db";
import type { CliObjectiveKind, GameAssessment } from "@/db/schema";
import { describeObjective, type PlayableObjective } from "@/lib/cli-types";
import { cleanLog, objectivesMet, replay } from "@/lib/cli-sim";

/* ══════════════════════════════════════════════════════════════
   NET CLI ARCADE GAMES (server side)

   A Net CLI game has objectives instead of questions. The browser
   sends the commands it typed; the server replays them through the
   same simulator (lib/cli-sim) and grades the resulting device.

   Scenarios: an objective with variant 0 is part of every run; one
   with variant n > 0 belongs to scenario n. When a game has scenarios,
   each run picks one at random (never the same one twice in a row for
   a student) and stores it on the session, so the run is graded
   against the scenario it showed. Briefings per scenario live in
   game_assessments.cli_briefings.
   ══════════════════════════════════════════════════════════════ */

/**
 * The objectives, in order, with readable labels.
 *   variant = a number → that scenario's objectives plus the shared ones
 *   variant = null     → only the shared ones (a game without scenarios)
 *   variant = "all"    → every objective (the admin editor), labelled by scenario
 */
export async function cliObjectivesFor(
  assessmentId: number,
  variant: number | null | "all" = null
): Promise<PlayableObjective[]> {
  const rows = await db
    .select()
    .from(gameCliObjectives)
    .where(
      variant === "all"
        ? eq(gameCliObjectives.assessmentId, assessmentId)
        : and(
            eq(gameCliObjectives.assessmentId, assessmentId),
            variant ? or(eq(gameCliObjectives.variant, 0), eq(gameCliObjectives.variant, variant)) : eq(gameCliObjectives.variant, 0)
          )
    )
    /* A run: shared and scenario objectives interleave by sort order (so a
       shared "save" can come last). The editor: grouped by scenario. */
    .orderBy(
      ...(variant === "all"
        ? [asc(gameCliObjectives.variant), asc(gameCliObjectives.sortOrder), asc(gameCliObjectives.id)]
        : [asc(gameCliObjectives.sortOrder), asc(gameCliObjectives.id)])
    );
  return rows.map((o) => ({
    id: o.id,
    kind: o.kind,
    iface: o.iface,
    value: o.value,
    value2: o.value2,
    label: variant === "all" && o.variant > 0 ? `Scenario ${o.variant}: ${describeObjective(o)}` : describeObjective(o),
  }));
}

/** The scenario numbers a game has (empty = no scenarios). */
export async function cliVariants(assessmentId: number): Promise<number[]> {
  const rows = await db
    .selectDistinct({ v: gameCliObjectives.variant })
    .from(gameCliObjectives)
    .where(eq(gameCliObjectives.assessmentId, assessmentId));
  return rows.map((r) => r.v).filter((v) => v > 0).sort((x, y) => x - y);
}

/** A random scenario for a new run; avoids the one this student had last time. */
export async function pickCliVariant(assessmentId: number, userId: number): Promise<number | null> {
  const variants = await cliVariants(assessmentId);
  if (variants.length === 0) return null;
  const [last] = await db
    .select({ v: gameSessions.cliVariant })
    .from(gameSessions)
    .where(and(eq(gameSessions.assessmentId, assessmentId), eq(gameSessions.userId, userId), isNotNull(gameSessions.cliVariant)))
    .orderBy(desc(gameSessions.startedAt))
    .limit(1);
  const pool = variants.length > 1 ? variants.filter((v) => v !== last?.v) : variants;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** What a run shows: its objectives and its briefing. */
export async function cliScenario(a: Pick<GameAssessment, "id" | "instructions" | "cliBriefings">, variant: number | null) {
  return {
    variant,
    objectives: await cliObjectivesFor(a.id, variant),
    briefing: (variant && a.cliBriefings?.[variant - 1]) || a.instructions,
  };
}

/** Objectives per run for several games at once (shared + the first scenario). */
export async function cliObjectiveCounts(assessmentIds: number[]) {
  if (assessmentIds.length === 0) return new Map<number, number>();
  const rows = await db
    .select({ id: gameCliObjectives.assessmentId, v: gameCliObjectives.variant, n: count() })
    .from(gameCliObjectives)
    .where(inArray(gameCliObjectives.assessmentId, assessmentIds))
    .groupBy(gameCliObjectives.assessmentId, gameCliObjectives.variant);
  const out = new Map<number, number>();
  for (const id of assessmentIds) {
    const mine = rows.filter((r) => r.id === id);
    const shared = Number(mine.find((r) => r.v === 0)?.n ?? 0);
    const scen = mine.filter((r) => r.v > 0).sort((x, y) => x.v - y.v)[0];
    if (mine.length) out.set(id, shared + Number(scen?.n ?? 0));
  }
  return out;
}

/** Grade a command log: one point per objective met. */
export function gradeCli(objectives: PlayableObjective[], rawLog: unknown, passingScore: number) {
  const log = cleanLog(rawLog);
  const met = objectivesMet(objectives, replay(log).device);
  const total = objectives.length;
  const percent = total > 0 ? Math.round((met / total) * 100) : 0;
  return {
    log,
    score: {
      score: met,
      maxScore: total,
      percent,
      passed: percent >= passingScore,
      correct: met,
      incorrect: 0,
      unanswered: total - met,
      total,
    },
  };
}

/* Starter objectives for the built-in Net CLI game: a short first
   bring-up that every student can finish. */
export const STARTER_OBJECTIVES: { kind: CliObjectiveKind; iface?: string; value?: string; value2?: string }[] = [
  { kind: "reach_priv" },
  { kind: "reach_conf" },
  { kind: "hostname", value: "R1" },
  { kind: "interface_ip", iface: "GigabitEthernet0/0", value: "192.168.1.1", value2: "255.255.255.0" },
  { kind: "interface_up", iface: "GigabitEthernet0/0" },
  { kind: "saved" },
];
