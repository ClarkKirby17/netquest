-- ══════════════════════════════════════════════════════════════
-- ALL NEW MODULE GAMES, ONE PASTE (Supabase SQL editor, PostgreSQL)
--
-- Paste this whole file once and run it. Safe to run again: anything
-- already done is skipped. Back up first. Run it AFTER deploying the code.
--
-- What it does:
--   1. Registers the game types.
--   2. Module 1 → Net Defense.
--   3. Module 2 → Console Quest.
--   4. Module 3 → Stack Drop.
--   5. Module 4 → Cable Crew.
--   6. Module 5 → Binary of the Dead.
--   7. Module 6 → Packet Courier.
--   8. Module 7 → Collision Course.
--   9. Module 8 → Night Shift.
--   10. Module 9 → Frame Slicer.
--   11. Module 10 → Route Architect.
--   Each module's old game is kept as an unpublished "(retired)" draft;
--   sessions, scores and points stay, and students who already passed
--   a module stay passed. Module 2 also turns any old Mega Admin game
--   into Console Quest in place.
--
-- It replaces running the separate files (module-games-v2-types.sql,
-- console-quest-1-type.sql, module-NN-swap.sql) one by one.
-- Every new module game gets added here.
-- ══════════════════════════════════════════════════════════════

-- 1. Game types. (New types must be saved before they can be used,
--    hence the COMMIT right after.)
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'net-defense';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'console-quest';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'stack-drop';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'cable-crew';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'binary-dead';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'packet-courier';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'collision-course';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'night-shift';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'frame-slicer';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'route-architect';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'signal-racer';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'bit-blaster';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'arp-bomber';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'frame-hero';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'net-strike';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'frame-forge';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'frame-express';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'hop-runner';
ALTER TYPE "assessment_game" ADD VALUE IF NOT EXISTS 'switch-rush';
COMMIT;

-- 2. Module 1 (Networking Today): Net Defense.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 1;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 1 was not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'net-defense') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Networking Today: pick the right defense and hold every wave.',
           instructions = 'A lane tower defense. Threats walk a path from the internet to the company''s servers: viruses and worms, spyware and adware, threat actors, denial of service floods, zero-day attacks and data interception. Build defenses beside the path (antivirus, firewall, IPS, VPN, QoS, a backup link); each one only stops its own kind of threat, the rest show IMMUNE. Some waves cut the main cable: only a backup link keeps the servers up. Each wave counts once: held, or not. The review at the end explains every wave that got through.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'net-defense';
    RAISE NOTICE 'Module 1 already uses Net Defense. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'net-defense',
    'Module 1 Final: Net Defense',
    'Networking Today: pick the right defense and hold every wave.',
    'A lane tower defense. Threats walk a path from the internet to the company''s servers: viruses and worms, spyware and adware, threat actors, denial of service floods, zero-day attacks and data interception. Build defenses beside the path (antivirus, firewall, IPS, VPN, QoS, a backup link); each one only stops its own kind of threat, the rest show IMMUNE. Some waves cut the main cable: only a backup link keeps the servers up. Each wave counts once: held, or not. The review at the end explains every wave that got through.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 900) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 1 now uses Net Defense (old game id %, kept as a retired draft).', old.id;
END $$;

-- 3. Module 2 (Basic Switch and End Device Configuration): Console Quest.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 2;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 2 was not found.';
  END IF;

  /* 0. Mega Admin rows become Console Quest. */
  UPDATE game_assessments
     SET game = 'console-quest',
         title = replace(title, 'Mega Admin', 'Console Quest'),
         description = 'Basic Switch and End Device Configuration: the dungeon is the switch. Take each job to the right floor.',
         instructions = 'A top-down dungeon game. The four floors are the IOS command modes: User EXEC (Switch>), ' ||
           'Privileged EXEC (Switch#), Global config (Switch(config)#) and Interface/line config (Switch(config-if)#). ' ||
           'The stairs are the commands between them: enable, configure terminal, interface, exit, disable and end. ' ||
           'Broken devices wait in the lobby. Pick up a job, carry it to the floor whose mode can do it, and run it at that ' ||
           'floor''s terminal, past bugs and rogue bots. The first floor you try a job on is what counts. ' ||
           'Your score is how many jobs you run on the right floor first.',
         updated_at = now()
   WHERE game = 'mega-admin';

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'console-quest') THEN
    RAISE NOTICE 'Module 2 uses Console Quest.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'console-quest',
    'Module 2 Final: Console Quest',
    'Basic Switch and End Device Configuration: the dungeon is the switch. Take each job to the right floor.',
    'A top-down dungeon game. The four floors are the IOS command modes: User EXEC (Switch>), ' ||
    'Privileged EXEC (Switch#), Global config (Switch(config)#) and Interface/line config (Switch(config-if)#). ' ||
    'The stairs are the commands between them: enable, configure terminal, interface, exit, disable and end. ' ||
    'Broken devices wait in the lobby. Pick up a job, carry it to the floor whose mode can do it, and run it at that ' ||
    'floor''s terminal, past bugs and rogue bots. The first floor you try a job on is what counts. ' ||
    'Your score is how many jobs you run on the right floor first.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 600) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 2 now uses Console Quest (old game id %, kept as a retired draft).', old.id;
END $$;

-- 4. Module 3 (Protocols and Models): Stack Drop.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 3;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 3 was not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'stack-drop') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Protocols and Models: wrap the data, ship the frame.',
           instructions = 'A crane game where you build the PDU. The data (a web page request, an email, a DNS query...) sits on a conveyor, and header pieces come down in a jumbled order. Drop each one on the data''s left end (a header), its right end (the Ethernet trailer), or in the discard bin: data becomes a segment (TCP or UDP header), a packet (IP header), then a frame (Ethernet header and trailer). Watch for pieces that don''t belong: the wrong transport protocol, or MAC and IP addresses pointed at the wrong device. When the server is on another network, router R1 then re-frames the packet for the next network. A hold slot keeps a piece that came too early. Each piece''s first drop is what counts. Your score is how many pieces you place right on the first drop.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'stack-drop';
    RAISE NOTICE 'Module 3 already uses Stack Drop. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'stack-drop',
    'Module 3 Final: Stack Drop',
    'Protocols and Models: wrap the data, ship the frame.',
    'A crane game where you build the PDU. The data (a web page request, an email, a DNS query...) sits on a conveyor, and header pieces come down in a jumbled order. Drop each one on the data''s left end (a header), its right end (the Ethernet trailer), or in the discard bin: data becomes a segment (TCP or UDP header), a packet (IP header), then a frame (Ethernet header and trailer). Watch for pieces that don''t belong: the wrong transport protocol, or MAC and IP addresses pointed at the wrong device. When the server is on another network, router R1 then re-frames the packet for the next network. A hold slot keeps a piece that came too early. Each piece''s first drop is what counts. Your score is how many pieces you place right on the first drop.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 480) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 3 now uses Stack Drop (old game id %, kept as a retired draft).', old.id;
END $$;

-- 5. Module 4 (Physical Layer): Cable Crew.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 4;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 4 was not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'cable-crew') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Physical Layer: pull the cable, crimp it, test it.',
           instructions = 'A top-down cabling game. You are the cable tech on an office floor with a list of work orders: desks, a noisy motor room, the lobby TV, a warehouse full of moving handheld scanners, Building B across the campus, and the ISP 30 km away. For each job, take a spool of cable, plug in at the patch panel, and walk the cable to the target (every tile is 3 m). Crimp copper plugs in T568B order, and give moving devices an access point. A link tester then checks your link: length limits, electrical noise (EMI) on unshielded cable, the port at the far end, and the pinout. The first test of each job is what counts. Your score is how many links pass on the first test.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'cable-crew';
    RAISE NOTICE 'Module 4 already uses Cable Crew. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'cable-crew',
    'Module 4 Final: Cable Crew',
    'Physical Layer: pull the cable, crimp it, test it.',
    'A top-down cabling game. You are the cable tech on an office floor with a list of work orders: desks, a noisy motor room, the lobby TV, a warehouse full of moving handheld scanners, Building B across the campus, and the ISP 30 km away. For each job, take a spool of cable, plug in at the patch panel, and walk the cable to the target (every tile is 3 m). Crimp copper plugs in T568B order, and give moving devices an access point. A link tester then checks your link: length limits, electrical noise (EMI) on unshielded cable, the port at the far end, and the pinout. The first test of each job is what counts. Your score is how many links pass on the first test.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 600) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 4 now uses Cable Crew (old game id %, kept as a retired draft).', old.id;
END $$;

-- 6. Module 5 (Number Systems): Binary of the Dead.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 5;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 5 was not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'binary-dead') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Number Systems: type the conversion, drop the zombie.',
           instructions = 'A typing shooter. Zombie processes shamble down a server-room corridor, each holding up a number in decimal, binary or hexadecimal, and the base to convert it to. Type the conversion (0-9, A-F, or the keypad on screen) and press Enter to fire. There are no options to pick from. A miss shows the working, and the zombie keeps coming until you type it right. Your first shot at each zombie is what counts; a zombie that reaches you first counts as missed. Your score is how many zombies you drop with the first shot.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'binary-dead';
    RAISE NOTICE 'Module 5 already uses Binary of the Dead. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'binary-dead',
    'Module 5 Final: Binary of the Dead',
    'Number Systems: type the conversion, drop the zombie.',
    'A typing shooter. Zombie processes shamble down a server-room corridor, each holding up a number in decimal, binary or hexadecimal, and the base to convert it to. Type the conversion (0-9, A-F, or the keypad on screen) and press Enter to fire. There are no options to pick from. A miss shows the working, and the zombie keeps coming until you type it right. Your first shot at each zombie is what counts; a zombie that reaches you first counts as missed. Your score is how many zombies you drop with the first shot.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 420) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 5 now uses Binary of the Dead (old game id %, kept as a retired draft).', old.id;
END $$;

-- 7. Module 6 (Address Resolution): Packet Courier.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 6;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 6 was not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'packet-courier') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Address Resolution: shout the IP, learn the MAC, deliver the parcel.',
           instructions = 'A top-down delivery driving game. The town is one network: every house shows its IP address, but who lives there (its MAC address) is unknown. Your megaphone is ARP: type an IP and shout it to the whole street. Every house hears it, but only the owner answers with its MAC, which goes in your notebook (your ARP cache; notes fade). Hand each parcel over at a door whose MAC you know. Parcels for another network go to the post office, the default gateway. The first door you hand each parcel to is what counts. Your score is how many parcels you hand to the right door first.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'packet-courier';
    RAISE NOTICE 'Module 6 already uses Packet Courier. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'packet-courier',
    'Module 6 Final: Packet Courier',
    'Address Resolution: shout the IP, learn the MAC, deliver the parcel.',
    'A top-down delivery driving game. The town is one network: every house shows its IP address, but who lives there (its MAC address) is unknown. Your megaphone is ARP: type an IP and shout it to the whole street. Every house hears it, but only the owner answers with its MAC, which goes in your notebook (your ARP cache; notes fade). Hand each parcel over at a door whose MAC you know. Parcels for another network go to the post office, the default gateway. The first door you hand each parcel to is what counts. Your score is how many parcels you hand to the right door first.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 480) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 6 now uses Packet Courier (old game id %, kept as a retired draft).', old.id;
END $$;

-- 8. Module 7 (Data Link Layer): Collision Course.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 7;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 7 was not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'collision-course') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Data Link Layer: you are the frame. Dress right for every link, listen first, don''t collide.',
           instructions = 'A top-down stealth game. You are the frame, carrying a packet across a building one link at a time. In each room, build the frame for the next link at the wardrobe: the protocol header (Ethernet, 802.11 or PPP), the destination and source addresses, the type, the packet and the FCS trailer. Then cross the link the way it works: hub corridors are shared (go only when the line activity is clear, or it''s a collision: CSMA/CD), wireless halls need a request to send and a clear to send (CSMA/CA), switch hallways and the serial WAN bridge are full duplex. Dodge the noise sparks: a hit frame fails the FCS check. The first frame you take onto each link and how you enter each shared link are what count; the review at the end goes through every mistake.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'collision-course';
    RAISE NOTICE 'Module 7 already uses Collision Course. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'collision-course',
    'Module 7 Final: Collision Course',
    'Data Link Layer: you are the frame. Dress right for every link, listen first, don''t collide.',
    'A top-down stealth game. You are the frame, carrying a packet across a building one link at a time. In each room, build the frame for the next link at the wardrobe: the protocol header (Ethernet, 802.11 or PPP), the destination and source addresses, the type, the packet and the FCS trailer. Then cross the link the way it works: hub corridors are shared (go only when the line activity is clear, or it''s a collision: CSMA/CD), wireless halls need a request to send and a clear to send (CSMA/CA), switch hallways and the serial WAN bridge are full duplex. Dodge the noise sparks: a hit frame fails the FCS check. The first frame you take onto each link and how you enter each shared link are what count; the review at the end goes through every mistake.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 600) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 7 now uses Collision Course (old game id %, kept as a retired draft).', old.id;
END $$;

-- 9. Module 8 (Basic Router Configuration): Night Shift.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 8;
  IF m_id IS NULL THEN
    RAISE EXCEPTION 'Module 8 was not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'night-shift') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Basic Router Configuration: keep the network alive until 6 AM.',
           instructions = 'A Five Nights at Freddy''s-style night in the network room. Tickets open through the night: a floor offline, the wrong gateway address, an open console port, unprotected remote logins, no enable secret, readable passwords, no banner, a switch that can''t be managed, a missing IPv6 address, the wrong hostname. Each sends a gremlin creeping towards your room. Fix each one by typing real IOS commands on R1 or S1 (the laptop), and it flees; closing the door or vent holds it back but drains power. Near dawn the power cuts and R1 reboots into its startup-config. Each ticket counts once: fixed before its gremlin got in, or not. Needs a keyboard.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'night-shift';
    RAISE NOTICE 'Module 8 already uses Night Shift. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'night-shift',
    'Module 8 Final: Night Shift',
    'Basic Router Configuration: keep the network alive until 6 AM.',
    'A Five Nights at Freddy''s-style night in the network room. Tickets open through the night: a floor offline, the wrong gateway address, an open console port, unprotected remote logins, no enable secret, readable passwords, no banner, a switch that can''t be managed, a missing IPv6 address, the wrong hostname. Each sends a gremlin creeping towards your room. Fix each one by typing real IOS commands on R1 or S1 (the laptop), and it flees; closing the door or vent holds it back but drains power. Near dawn the power cuts and R1 reboots into its startup-config. Each ticket counts once: fixed before its gremlin got in, or not. Needs a keyboard.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 900) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 8 now uses Night Shift (old game id %, kept as a retired draft).', old.id;
END $$;

-- 10. Module 9 (Ethernet Switching): Frame Slicer.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 9;
  IF m_id IS NULL THEN
    RAISE NOTICE 'Module 9 was not found: skipped.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'frame-slicer') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Ethernet Switching: be the switch. Learn it, slice it, fling it.',
           instructions = 'A fast swipe arcade game. Ethernet frames fly up out of the switch''s ports showing their fields (preamble, destination MAC, source MAC, type, data, FCS). Drag each frame''s source MAC tag into the MAC address table, swipe to slice the frame where the shift''s forwarding method stops reading (cut-through: after the destination MAC; fragment-free: after the first 64 bytes; store-and-forward: after the FCS), then fling it out the port the table gives, into the FLOOD ring (unknown unicast, broadcast, multicast), or into the BIN (bad FCS frames and runts, when the method can catch them). Every frame''s slice and handling count; the review at the end explains every miss.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'frame-slicer';
    RAISE NOTICE 'Module 9 already uses Frame Slicer. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'frame-slicer',
    'Module 9 Final: Frame Slicer',
    'Ethernet Switching: be the switch. Learn it, slice it, fling it.',
    'A fast swipe arcade game. Ethernet frames fly up out of the switch''s ports showing their fields (preamble, destination MAC, source MAC, type, data, FCS). Drag each frame''s source MAC tag into the MAC address table, swipe to slice the frame where the shift''s forwarding method stops reading (cut-through: after the destination MAC; fragment-free: after the first 64 bytes; store-and-forward: after the FCS), then fling it out the port the table gives, into the FLOOD ring (unknown unicast, broadcast, multicast), or into the BIN (bad FCS frames and runts, when the method can catch them). Every frame''s slice and handling count; the review at the end explains every miss.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 600) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 9 now uses Frame Slicer (old game id %, kept as a retired draft).', old.id;
END $$;

-- 11. Module 10 (Network Layer): Route Architect.
DO $$
DECLARE
  m_id   int;
  old    game_assessments%ROWTYPE;
BEGIN
  SELECT id INTO m_id FROM modules WHERE module_number = 10;
  IF m_id IS NULL THEN
    RAISE NOTICE 'Module 10 was not found: skipped.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM game_assessments WHERE module_id = m_id AND game = 'route-architect') THEN
    -- Keep the text current (the game may have been reworked).
    UPDATE game_assessments
       SET description = 'Network Layer: build the network, route it, then send the packets and watch them go.',
           instructions = 'A build-it-yourself network game, Packet Tracer activity style: a job card, an addressing table and a parts tray. Place the routers, switches and PCs, cable them (copper or serial), give each PC its default gateway, and add static and default routes out the right router ports. SEND forwards every packet by the real rules: the TTL (hop limit) drops at every router, the longest match wins, no route means a drop, and a routing loop runs until the TTL hits 0. Levels cover default gateways, static routes, default routes, longest match, IPv6 and a loop to fix. Every packet of each level''s first send counts; the review at the end explains every miss.',
           updated_at = now()
     WHERE module_id = m_id AND game = 'route-architect';
    RAISE NOTICE 'Module 10 already uses Route Architect. Its description was refreshed.';
    RETURN;
  END IF;

  SELECT * INTO old FROM game_assessments WHERE module_id = m_id;

  IF old.id IS NOT NULL THEN
    /* A module game must belong to a module (ga_kind_module_chk), so the
       retired one becomes an unpublished arcade draft. */
    UPDATE game_assessments
       SET module_id = NULL,
           kind = 'arcade',
           status = 'draft',
           title = left(title || ' (retired)', 160),
           updated_at = now()
     WHERE id = old.id;
  END IF;

  INSERT INTO game_assessments (
    kind, module_id, game, title, description, instructions, status,
    passing_score, max_attempts, cooldown_minutes, time_limit_seconds,
    free_restarts, require_fullscreen, settings, published_at
  ) VALUES (
    'module', m_id, 'route-architect',
    'Module 10 Final: Route Architect',
    'Network Layer: build the network, route it, then send the packets and watch them go.',
    'A build-it-yourself network game, Packet Tracer activity style: a job card, an addressing table and a parts tray. Place the routers, switches and PCs, cable them (copper or serial), give each PC its default gateway, and add static and default routes out the right router ports. SEND forwards every packet by the real rules: the TTL (hop limit) drops at every router, the longest match wins, no route means a drop, and a routing loop runs until the TTL hits 0. Levels cover default gateways, static routes, default routes, longest match, IPv6 and a loop to fix. Every packet of each level''s first send counts; the review at the end explains every miss.',
    'published',
    coalesce(old.passing_score, 70),
    coalesce(old.max_attempts, 0),
    coalesce(old.cooldown_minutes, 0),
    CASE WHEN old.time_limit_seconds IS NULL THEN NULL ELSE greatest(old.time_limit_seconds, 900) END,
    coalesce(old.free_restarts, 1),
    coalesce(old.require_fullscreen, true),
    '{"difficulty": "easy"}'::jsonb,
    now()
  );

  RAISE NOTICE 'Module 10 now uses Route Architect (old game id %, kept as a retired draft).', old.id;
END $$;

-- Check: the module games.
SELECT m.module_number AS module, ga.id, ga.game, ga.title, ga.status
FROM game_assessments ga JOIN modules m ON m.id = ga.module_id
ORDER BY m.module_number;
