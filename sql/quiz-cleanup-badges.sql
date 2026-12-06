-- Optional: update the two quiz-era badge descriptions in your live database
-- so they mention module games. Only text changes; badges already earned stay earned.
UPDATE badges SET description = 'Pass a module game on attempt one.' WHERE slug = 'quiz-first-try';
UPDATE badges SET description = 'Score 100% on a module game.'        WHERE slug = 'perfect-score';
SELECT slug, name, description FROM badges WHERE slug IN ('quiz-first-try', 'perfect-score');
