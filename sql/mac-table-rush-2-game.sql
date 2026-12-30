-- MAC Table Rush, step 2 of 2: publish it on the Arcade games page.
-- Run after step 1. Adds nothing if a MAC Table Rush arcade game exists.
-- No questions: the game grades the player's switching decisions.

insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                              max_attempts, cooldown_minutes, points_per_run, settings, published_at)
select 'arcade', null, 'mac-table-rush', 'MAC Table Rush', 'Ethernet switching: be the switch',
       'Frames arrive on the switch''s ports. The switch learns each source MAC, then you decide: forward the frame out one port, flood it, or drop it. Beat the timer on every frame.',
       'published', 70, 0, 0, 50, '{"difficulty": "easy"}'::jsonb, now()
where not exists (select 1 from game_assessments where game = 'mac-table-rush' and kind = 'arcade');

-- Check: one row.
select id, title, status from game_assessments where game = 'mac-table-rush';
