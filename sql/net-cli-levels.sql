-- NET CLI: each level's time limit and points, set by admins on the
-- Assessment task page (Easy | Medium | Hard tabs). Run BEFORE deploying the
-- update that adds those tabs: the app reads this column.
-- Safe to run more than once. Changes no data: levels keep the defaults
-- (Easy 10 min / 50 pts, Medium 15 / 75, Hard 20 / 100) until an admin edits them.

alter table game_assessments add column if not exists cli_levels jsonb;
-- (Earlier NET CLI columns, in case sql/net-cli-one-game.sql hasn't been run yet.)
alter table game_assessments add column if not exists cli_scenarios jsonb;
alter table game_assessments add column if not exists cli_briefings jsonb;
alter table game_cli_objectives add column if not exists variant smallint not null default 0;
alter table game_sessions add column if not exists cli_variant smallint;
