-- Built-in arcade games: one per game type, ready for students from the
-- start with starter questions that disappear once an admin adds real ones.
-- Run once in the Supabase SQL editor (after arcade-games.sql). Safe to run again.
-- The games themselves are created automatically by the app the first time
-- someone opens an Arcade games page.

ALTER TABLE "game_assessments" ADD COLUMN IF NOT EXISTS "is_builtin" boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS "ga_builtin_game_idx" ON "game_assessments" ("game") WHERE "is_builtin";

ALTER TABLE "game_questions" ADD COLUMN IF NOT EXISTS "is_starter" boolean NOT NULL DEFAULT false;

-- Check: expect 2 rows.
SELECT table_name, column_name FROM information_schema.columns
WHERE (table_name = 'game_assessments' AND column_name = 'is_builtin')
   OR (table_name = 'game_questions' AND column_name = 'is_starter');
