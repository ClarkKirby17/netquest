-- Adds every new game type in one go (games 9–15), so no more SQL is
-- needed as each game is built. Each game shows up in the app only once
-- its code ships; until then the extra values are simply unused.
-- Run once in the Supabase SQL editor. Safe to run again (and safe if
-- arcade-packet-invaders.sql was already run).

ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'packet-invaders';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'botnet-boss';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'bit-breaker';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'packet-storm';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'signal-snake';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'data-center-chase';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'ping-pong';

-- Check: expect 15 game types.
SELECT enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
WHERE t.typname = 'assessment_game' ORDER BY e.enumsortorder;
