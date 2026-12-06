-- Adds the Door Challenge game type (arcade games only).
-- Run once in the Supabase SQL editor. Safe to run again.
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'door-challenge';
