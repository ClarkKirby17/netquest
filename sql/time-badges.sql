-- Badges for the time leaderboards and the Net CLI certificate.
-- Safe to run more than once (existing badges are left as they are).
insert into badges (slug, name, description, icon, sort_order) values
  ('speedrunner',   'Speedrunner',    'Be one of the 3 fastest to finish every module.',              'timer',       13),
  ('speed-record',  'Record Breaker', 'Set the fastest passing time on a module game or final task.', 'medal',       14),
  ('cli-certified', 'CLI Certified',  'Pass the Net CLI final assessment at Easy, Medium and Hard.',  'badge-check', 15)
on conflict (slug) do nothing;
