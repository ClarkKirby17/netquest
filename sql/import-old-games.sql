-- Carry the old classic-arcade content over to the new arcade games, as DRAFTS
-- an admin can review and publish:
--   * old Question pool (door_questions)  -> Door Challenge games, 15 questions each
--   * old CLI missions (cli_missions)     -> one Net CLI game per mission, objectives copied
-- Nothing old is changed or deleted; the old tables stay as they are.
-- Run AFTER arcade-net-cli.sql, in the Supabase SQL editor. BACK UP FIRST.
-- Safe to run again: games already imported (same title) are skipped.

DO $$
DECLARE
  chunk int;
  chunks int;
  ga_id int;
  q record;
  q_id int;
  m record;
  pos int;
BEGIN
  /* ── Question pool -> Door Challenge (a corridor holds 15 doors) ── */
  SELECT ceil(count(*) / 15.0)::int INTO chunks FROM door_questions WHERE active;
  FOR chunk IN 1 .. coalesce(chunks, 0) LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM game_assessments
      WHERE kind = 'arcade' AND title = 'Imported questions ' || chunk
    );
    INSERT INTO game_assessments (kind, module_id, game, title, description, instructions, status, settings)
    VALUES ('arcade', NULL, 'door-challenge', 'Imported questions ' || chunk,
            'Questions from the old Question pool.', '', 'draft', '{}'::jsonb)
    RETURNING id INTO ga_id;

    pos := 0;
    FOR q IN
      SELECT * FROM door_questions WHERE active
      ORDER BY id OFFSET (chunk - 1) * 15 LIMIT 15
    LOOP
      pos := pos + 1;
      INSERT INTO game_questions (assessment_id, type, prompt, explanation, points, sort_order)
      VALUES (ga_id, 'multiple_choice', q.question, coalesce(q.explanation, ''), 1, pos)
      RETURNING id INTO q_id;
      INSERT INTO game_question_choices (question_id, label, is_correct, sort_order) VALUES
        (q_id, q.option_a, upper(q.correct_option) = 'A', 0),
        (q_id, q.option_b, upper(q.correct_option) = 'B', 1),
        (q_id, q.option_c, upper(q.correct_option) = 'C', 2);
    END LOOP;
  END LOOP;

  /* ── CLI missions -> Net CLI games ── */
  FOR m IN SELECT * FROM cli_missions WHERE active ORDER BY id LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM game_assessments
      WHERE kind = 'arcade' AND game = 'net-cli' AND title = left(m.title, 150) || ' (imported)'
    );
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM cli_objectives WHERE mission_id = m.id);
    INSERT INTO game_assessments (kind, module_id, game, title, description, instructions, status, settings, time_limit_seconds)
    VALUES ('arcade', NULL, 'net-cli', left(m.title, 150) || ' (imported)',
            'From the old CLI missions (' || m.difficulty || ').', coalesce(m.briefing, ''), 'draft', '{}'::jsonb,
            m.time_limit_seconds)
    RETURNING id INTO ga_id;

    INSERT INTO game_cli_objectives (assessment_id, kind, iface, value, value2, sort_order)
    SELECT ga_id, o.kind, o.iface, o.value, o.value2, row_number() OVER (ORDER BY o.sort_order, o.id)
    FROM cli_objectives o WHERE o.mission_id = m.id;
  END LOOP;
END $$;

-- Check: the imported drafts and what they hold.
SELECT g.id, g.game, g.title, g.status,
       (SELECT count(*) FROM game_questions q WHERE q.assessment_id = g.id) AS questions,
       (SELECT count(*) FROM game_cli_objectives o WHERE o.assessment_id = g.id) AS objectives
FROM game_assessments g
WHERE g.kind = 'arcade' AND (g.title LIKE 'Imported questions %' OR g.title LIKE '% (imported)')
ORDER BY g.id;
