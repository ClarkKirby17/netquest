-- Lesson mini quizzes: one new table. Additive only; nothing existing changes.
-- Run once in the Supabase SQL editor (safe to run again).

CREATE TABLE IF NOT EXISTS "lesson_check_results" (
  "id" serial PRIMARY KEY,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "lesson_id" integer NOT NULL REFERENCES "lessons"("id") ON DELETE CASCADE,
  "check_key" varchar(16) NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "passed_at" timestamp,
  "last_answer_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "lcr_user_lesson_key_idx"
  ON "lesson_check_results" ("user_id", "lesson_id", "check_key");
CREATE INDEX IF NOT EXISTS "lcr_lesson_idx" ON "lesson_check_results" ("lesson_id");

-- Same as every other table: RLS on, no policies, so only the app's
-- server connection can read or write it.
ALTER TABLE "lesson_check_results" ENABLE ROW LEVEL SECURITY;

-- Check: should return one row with rowsecurity = true
SELECT tablename, rowsecurity FROM pg_tables WHERE tablename = 'lesson_check_results';
