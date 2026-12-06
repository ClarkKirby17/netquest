-- ════════════════════════════════════════════════════════════════
-- Game assessments: per lesson → per module
-- Run in the Supabase SQL editor, in two steps. Touches ONLY the
-- game_assessments table. No student data, lessons, modules or quizzes
-- are changed.
-- ════════════════════════════════════════════════════════════════

-- STEP 1 (read-only check). Lists modules that would end up with more than
-- one game assessment. If this returns rows, delete the extra draft(s)
-- in Admin → Game assessments first (keep one per module), then re-run.
SELECT l.module_id, count(*) AS assessments, string_agg(ga.title, ' | ') AS titles
FROM game_assessments ga
JOIN lessons l ON l.id = ga.lesson_id
GROUP BY l.module_id
HAVING count(*) > 1;

-- STEP 2. Run as one block. If anything fails, nothing is applied.
BEGIN;

ALTER TABLE game_assessments ADD COLUMN module_id integer;

-- Each existing assessment moves to its lesson's module.
UPDATE game_assessments ga
SET module_id = l.module_id
FROM lessons l
WHERE l.id = ga.lesson_id;

ALTER TABLE game_assessments ALTER COLUMN module_id SET NOT NULL;
ALTER TABLE game_assessments
  ADD CONSTRAINT game_assessments_module_id_modules_id_fk
  FOREIGN KEY (module_id) REFERENCES public.modules(id) ON DELETE restrict ON UPDATE no action;

-- The lesson link is no longer used. Clearing it also stops it from
-- blocking lesson deletes.
ALTER TABLE game_assessments ALTER COLUMN lesson_id DROP NOT NULL;
UPDATE game_assessments SET lesson_id = NULL;

DROP INDEX IF EXISTS ga_lesson_idx;
CREATE UNIQUE INDEX ga_module_idx ON game_assessments USING btree (module_id);

COMMIT;

-- STEP 3 (read-only). Should list every assessment with its module.
SELECT ga.id, ga.title, ga.module_id, m.title AS module, ga.status
FROM game_assessments ga JOIN modules m ON m.id = ga.module_id
ORDER BY m.module_number;
