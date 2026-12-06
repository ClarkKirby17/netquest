import { sql } from "drizzle-orm";
import { db } from "@/db";
import { award } from "@/lib/gamification";

/* ══════════════════════════════════════════════════════════════
   TIME LEADERBOARDS

   Fastest finish: students who completed every published module,
   ranked by how long it took (first lesson finished → last module
   completed). Fastest runs: each module game / final task, ranked by
   each student's quickest PASSING run (play time, pauses excluded).

   Badges: "speedrunner" for the 3 fastest course finishers (checked
   when a student completes the course), "speed-record" for setting a
   game's fastest passing time (checked when the run is graded).
   ══════════════════════════════════════════════════════════════ */

export type Finisher = {
  userId: number;
  name: string;
  section: string;
  sectionId: number;
  instructorId: number | null;
  startedAt: Date | null;
  finishedAt: Date;
  durationMs: number;
  rank: number;
};

type FinisherRow = {
  user_id: number;
  name: string;
  section: string;
  section_id: number;
  instructor_id: number | null;
  started_at: string | Date | null;
  finished_at: string | Date;
};

const asDate = (v: string | Date | null) => (v ? new Date(v) : null);

/** Everyone who completed every published module, fastest first. */
export async function courseFinishers(): Promise<Finisher[]> {
  const rows = Array.from(
    await db.execute<FinisherRow>(sql`
      WITH pub AS (SELECT id FROM modules WHERE is_published = true),
           total AS (SELECT count(*) AS n FROM pub),
           fin AS (
             SELECT mp.user_id, max(mp.completed_at) AS finished_at, count(*) AS done
             FROM module_progress mp JOIN pub ON pub.id = mp.module_id
             WHERE mp.completed = true
             GROUP BY mp.user_id
           )
      SELECT u.id AS user_id, u.full_name AS name, s.name AS section, sp.section_id, sp.instructor_id,
             (SELECT min(lp.completed_at) FROM lesson_progress lp
               WHERE lp.user_id = u.id AND lp.completed = true) AS started_at,
             fin.finished_at
      FROM fin
      JOIN total ON fin.done = total.n AND total.n > 0
      JOIN users u ON u.id = fin.user_id AND u.role = 'student' AND u.status = 'active'
      JOIN student_profiles sp ON sp.user_id = u.id
      JOIN sections s ON s.id = sp.section_id
      WHERE fin.finished_at IS NOT NULL
    `)
  ) as FinisherRow[];

  const list = rows.map((r) => {
    const startedAt = asDate(r.started_at);
    const finishedAt = asDate(r.finished_at)!;
    return {
      userId: Number(r.user_id),
      name: r.name,
      section: r.section,
      sectionId: Number(r.section_id),
      instructorId: r.instructor_id === null ? null : Number(r.instructor_id),
      startedAt,
      finishedAt,
      durationMs: Math.max(0, finishedAt.getTime() - (startedAt ?? finishedAt).getTime()),
      rank: 0,
    };
  });
  list.sort((a, b) => a.durationMs - b.durationMs || a.finishedAt.getTime() - b.finishedAt.getTime());
  list.forEach((f, i) => (f.rank = i + 1));
  return list;
}

export type FastRun = { userId: number; name: string; section: string; sectionId: number; instructorId: number | null; ms: number; percent: number; at: Date; rank: number };

type RunRow = {
  user_id: number;
  name: string;
  section: string;
  section_id: number;
  instructor_id: number | null;
  ms: string | number;
  percent: number;
  ended_at: string | Date;
};

/** Each student's quickest passing run of one game, fastest first. */
export async function fastestRuns(assessmentId: number, limit = 50): Promise<FastRun[]> {
  const rows = Array.from(
    await db.execute<RunRow>(sql`
      SELECT DISTINCT ON (gs.user_id)
             gs.user_id, u.full_name AS name, s.name AS section, sp.section_id, sp.instructor_id,
             (extract(epoch FROM (gs.ended_at - gs.started_at)) * 1000 - gs.paused_ms)::bigint AS ms,
             gs.percent, gs.ended_at
      FROM game_sessions gs
      JOIN users u ON u.id = gs.user_id AND u.role = 'student' AND u.status = 'active'
      JOIN student_profiles sp ON sp.user_id = u.id
      JOIN sections s ON s.id = sp.section_id
      WHERE gs.assessment_id = ${assessmentId} AND gs.is_preview = false AND gs.passed = true
        AND gs.status = 'completed' AND gs.ended_at IS NOT NULL
      ORDER BY gs.user_id, ms ASC
    `)
  ) as RunRow[];
  const list = rows
    .map((r) => ({
      userId: Number(r.user_id),
      name: r.name,
      section: r.section,
      sectionId: Number(r.section_id),
      instructorId: r.instructor_id === null ? null : Number(r.instructor_id),
      ms: Math.max(0, Number(r.ms)),
      percent: Number(r.percent),
      at: new Date(r.ended_at),
      rank: 0,
    }))
    .sort((a, b) => a.ms - b.ms || a.at.getTime() - b.at.getTime())
    .slice(0, limit);
  list.forEach((f, i) => (f.rank = i + 1));
  return list;
}

/** "2h 05m", "3d 4h", "4:07": compact durations for the boards. */
export function formatDuration(ms: number, clock = false) {
  const s = Math.round(ms / 1000);
  if (clock) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${Math.max(1, m)}m`;
}

/** After a student completes the course: a top-3 finish earns "speedrunner". */
export async function checkSpeedrunner(userId: number) {
  try {
    const top = (await courseFinishers()).slice(0, 3);
    if (top.some((f) => f.userId === userId)) await award(userId, ["speedrunner"]);
  } catch (e) {
    console.error("speed.checkSpeedrunner", e);
  }
}

/** After a passing run: the game's fastest passing time earns "speed-record". */
export async function checkSpeedRecord(userId: number, assessmentId: number, sessionId: string) {
  try {
    const rows = Array.from(
      await db.execute<{ id: string; ms: string | number }>(sql`
        SELECT id, (extract(epoch FROM (ended_at - started_at)) * 1000 - paused_ms)::bigint AS ms
        FROM game_sessions
        WHERE assessment_id = ${assessmentId} AND is_preview = false AND passed = true
          AND status = 'completed' AND ended_at IS NOT NULL
        ORDER BY ms ASC, ended_at ASC
        LIMIT 1
      `)
    ) as { id: string; ms: string | number }[];
    if (rows[0]?.id === sessionId) await award(userId, ["speed-record"]);
  } catch (e) {
    console.error("speed.checkSpeedRecord", e);
  }
}
