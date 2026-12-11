import { sql } from "drizzle-orm";
import { db } from "@/db";

/* What instructors need about their students' games, set-based so a
   whole class is one query. */

export type StuckGame = { userId: number; assessmentId: number; title: string };

/**
 * Students who used every attempt on a published module game or final
 * task without passing it (they can't go on until attempts are reset).
 */
export async function stuckGames(userIds: number[]): Promise<StuckGame[]> {
  if (userIds.length === 0) return [];
  const rows = Array.from(
    await db.execute<{ user_id: number; assessment_id: number; title: string }>(sql`
      SELECT gs.user_id, ga.id AS assessment_id, ga.title
      FROM game_sessions gs
      JOIN game_assessments ga ON ga.id = gs.assessment_id
      WHERE gs.user_id IN (${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})
        AND gs.is_preview = false AND gs.counts_as_attempt = true AND gs.status <> 'active'
        AND ga.status = 'published' AND ga.max_attempts > 0
        AND (ga.kind = 'module' OR ga.game = 'net-cli')
      GROUP BY gs.user_id, ga.id, ga.title, ga.max_attempts
      HAVING count(*) >= ga.max_attempts AND NOT bool_or(coalesce(gs.passed, false))
      ORDER BY ga.title
    `)
  ) as { user_id: number; assessment_id: number; title: string }[];
  return rows.map((r) => ({ userId: Number(r.user_id), assessmentId: Number(r.assessment_id), title: r.title }));
}
