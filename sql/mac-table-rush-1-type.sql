-- MAC Table Rush, step 1 of 2: add the new game type.
-- Run this on its own first (Postgres can't use a new enum value in the
-- same run that adds it). Safe to run again.

ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'mac-table-rush';

-- Check: 'mac-table-rush' is in the list.
SELECT enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
WHERE t.typname = 'assessment_game' ORDER BY e.enumsortorder;
