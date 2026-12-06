-- Net CLI as an arcade game type: the terminal game, with objectives the
-- admin sets per game, graded on the server by replaying the commands.
-- Run once in the Supabase SQL editor (after arcade-defaults.sql). Safe to run again.

ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'net-cli';

-- One row per objective on a Net CLI arcade game.
CREATE TABLE IF NOT EXISTS "game_cli_objectives" (
  "id" serial PRIMARY KEY,
  "assessment_id" integer NOT NULL REFERENCES "game_assessments"("id") ON DELETE CASCADE,
  "kind" "cli_objective_kind" NOT NULL,
  "iface" varchar(40),
  "value" varchar(120),
  "value2" varchar(120),
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_starter" boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS "gco_assessment_idx" ON "game_cli_objectives" ("assessment_id", "sort_order");
ALTER TABLE "game_cli_objectives" ENABLE ROW LEVEL SECURITY;

-- The commands a student typed in a Net CLI session (what the server grades).
ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "cli_log" jsonb;

-- Check: expect 1 enum value, 1 table, 1 column.
SELECT 'enum' AS what, enumlabel AS name FROM pg_enum WHERE enumlabel = 'net-cli'
UNION ALL SELECT 'table', table_name FROM information_schema.tables WHERE table_name = 'game_cli_objectives'
UNION ALL SELECT 'column', column_name FROM information_schema.columns WHERE table_name = 'game_sessions' AND column_name = 'cli_log';
