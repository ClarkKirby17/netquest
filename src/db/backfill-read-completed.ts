/* One-off backfill for lesson_progress.read_completed_at.
 *
 * Before game assessments, `completed` meant "last page read". This
 * copies that moment into the new read_completed_at column so the new
 * completion rule sees every lesson students already read.
 *
 * Safe to run more than once: it only fills rows that are still empty.
 * Run it right after `drizzle-kit push`, and once more after the new
 * code is deployed (to catch anyone who finished a lesson in between).
 *
 *   npm run db:backfill-read
 */
import { config } from "dotenv";
config({ path: ".env" });
config({ path: ".env.local" });

import postgres from "postgres";

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Set DIRECT_URL or DATABASE_URL first.");

const sql = postgres(url, { prepare: false, max: 1 });

async function main() {
  const rows = await sql`
    UPDATE lesson_progress
    SET read_completed_at = COALESCE(completed_at, NOW())
    WHERE completed = true AND read_completed_at IS NULL
    RETURNING id
  `;
  const [{ n }] = await sql`
    SELECT count(*)::int AS n FROM lesson_progress
    WHERE completed = true AND read_completed_at IS NULL
  `;
  console.log(`Backfilled ${rows.length} lesson_progress rows. Remaining without a read date: ${n}.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => sql.end());
