-- Adds the Packet Invaders game type.
-- Run once in the Supabase SQL editor. Safe to run again.
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'packet-invaders';
