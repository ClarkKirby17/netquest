-- Optional: refresh the titles and taglines of the BUILT-IN arcade games
-- after the gameplay rework (Packet Invaders became "Firewall Garden",
-- Subnet Maze is Pac-Man style, Door Challenge rooms are challenges).
-- Only built-in arcade games are touched; games an admin made keep their
-- own titles. Safe to run more than once.

begin;

update game_assessments
   set title = 'Firewall Garden', description = 'Plant defenses, hold the lanes.'
 where kind = 'arcade' and is_builtin = true and game = 'packet-invaders';

update game_assessments
   set description = 'Eat the packets, dodge the ghosts.'
 where kind = 'arcade' and is_builtin = true and game = 'subnet-maze';

update game_assessments
   set description = 'Every room is a challenge.'
 where kind = 'arcade' and is_builtin = true and game = 'door-challenge';

commit;

-- Check:
-- select game, title, description from game_assessments where kind = 'arcade' and is_builtin = true order by game;
