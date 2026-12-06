import { asc, count, eq, inArray } from "drizzle-orm";
import { db, gameCliObjectives } from "@/db";
import type { CliObjectiveKind } from "@/db/schema";
import { describeObjective, type PlayableObjective } from "@/lib/cli-types";
import { cleanLog, objectivesMet, replay } from "@/lib/cli-sim";

/* ══════════════════════════════════════════════════════════════
   NET CLI ARCADE GAMES (server side)

   A Net CLI game has objectives instead of questions. The browser
   sends the commands it typed; the server replays them through the
   same simulator (lib/cli-sim) and grades the resulting device.
   ══════════════════════════════════════════════════════════════ */

/** The game's objectives, in order, with readable labels. */
export async function cliObjectivesFor(assessmentId: number): Promise<PlayableObjective[]> {
  const rows = await db
    .select()
    .from(gameCliObjectives)
    .where(eq(gameCliObjectives.assessmentId, assessmentId))
    .orderBy(asc(gameCliObjectives.sortOrder), asc(gameCliObjectives.id));
  return rows.map((o) => ({
    id: o.id,
    kind: o.kind,
    iface: o.iface,
    value: o.value,
    value2: o.value2,
    label: describeObjective(o),
  }));
}

/** Objective counts for several games at once. */
export async function cliObjectiveCounts(assessmentIds: number[]) {
  if (assessmentIds.length === 0) return new Map<number, number>();
  const rows = await db
    .select({ id: gameCliObjectives.assessmentId, n: count() })
    .from(gameCliObjectives)
    .where(inArray(gameCliObjectives.assessmentId, assessmentIds))
    .groupBy(gameCliObjectives.assessmentId);
  return new Map(rows.map((r) => [r.id, Number(r.n)]));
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
