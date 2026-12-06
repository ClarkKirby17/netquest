-- Arcade games: standalone game assessments that aren't tied to a module.
-- Additive: existing module games keep working exactly as before.
-- BACK UP FIRST (Supabase: Database → Backups, or pg_dump), then run once
-- in the Supabase SQL editor. Safe to run again.

DO $$ BEGIN
  CREATE TYPE "game_assessment_kind" AS ENUM ('module', 'arcade');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Every existing row is a module game.
ALTER TABLE "game_assessments"
  ADD COLUMN IF NOT EXISTS "kind" "game_assessment_kind" NOT NULL DEFAULT 'module';

-- Arcade games have no module.
ALTER TABLE "game_assessments" ALTER COLUMN "module_id" DROP NOT NULL;

-- Leaderboard points for a perfect run (scaled by the run's score).
ALTER TABLE "game_assessments"
  ADD COLUMN IF NOT EXISTS "points_per_run" integer NOT NULL DEFAULT 50;

-- Optional cover picture for the game grid.
ALTER TABLE "game_assessments"
  ADD COLUMN IF NOT EXISTS "cover_url" varchar(500);

-- A module game always has a module; an arcade game never does.
DO $$ BEGIN
  ALTER TABLE "game_assessments"
    ADD CONSTRAINT "ga_kind_module_chk"
    CHECK (("kind" = 'module') = ("module_id" IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Points each session gave (arcade only; 0 when the daily limit was used up).
ALTER TABLE "game_sessions"
  ADD COLUMN IF NOT EXISTS "points_awarded" integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "ga_kind_idx" ON "game_assessments" ("kind", "status");

-- Check: expect kind/points_per_run/cover_url, module_id nullable, and points_awarded.
SELECT table_name, column_name, is_nullable, data_type
FROM information_schema.columns
WHERE (table_name = 'game_assessments' AND column_name IN ('kind', 'module_id', 'points_per_run', 'cover_url'))
   OR (table_name = 'game_sessions' AND column_name = 'points_awarded')
ORDER BY table_name, column_name;
