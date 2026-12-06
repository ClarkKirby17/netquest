-- Default Arcade games: the 14 question games, each with its own 10 questions
-- on its own topic (140 questions, none shared with the module games).
-- Net CLI games are left alone (they are the final assessment now).
--
-- BACK UP THE DATABASE FIRST. Removes every other arcade game first (with
-- students' runs on them; leaderboard points already earned stay).
-- One transaction: if anything fails, nothing changes.

begin;

delete from game_sessions where assessment_id in
  (select id from game_assessments where kind = 'arcade' and game <> 'net-cli');     -- answers cascade
delete from game_assessments where kind = 'arcade' and game <> 'net-cli';            -- questions cascade

do $nq$
declare a_id int; q_id int;
begin
  ------------------------------------------------------------ Network Explorer: Network devices and topologies
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'network-explorer', 'Network Explorer', 'Network devices and topologies',
          'Answer the questions as they come up while you play. Topic: Network devices and topologies.',
          'published', 70, 0, 0, 50, '{"map": "lab", "requiredInteractions": 0, "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which device connects different IP networks and chooses the best path between them?', 'Routers forward packets between networks using their routing tables.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Hub', false, 0),
    (q_id, 'Access point', false, 1),
    (q_id, 'Switch', false, 2),
    (q_id, 'Router', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which device forwards frames inside a LAN based on MAC addresses?', 'A switch learns MAC addresses per port and forwards frames only where they need to go.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Switch', true, 0),
    (q_id, 'Repeater', false, 1),
    (q_id, 'Modem', false, 2),
    (q_id, 'Router', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which topology connects every device to one central device?', 'In a star topology every end device links to a central switch or hub.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Star', true, 0),
    (q_id, 'Bus', false, 1),
    (q_id, 'Ring', false, 2),
    (q_id, 'Full mesh', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which topology gives every device a direct link to every other device?', 'A full mesh has a link between every pair of devices: very redundant, but expensive.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Hub-and-spoke', false, 0),
    (q_id, 'Bus', false, 1),
    (q_id, 'Full mesh', true, 2),
    (q_id, 'Star', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a firewall mainly do?', 'Firewalls permit or deny traffic according to rules.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Amplifies wireless signals', false, 0),
    (q_id, 'Converts digital to analog', false, 1),
    (q_id, 'Assigns IP addresses', false, 2),
    (q_id, 'Filters traffic based on security rules', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which device lets wireless clients join a wired network?', 'A wireless access point bridges Wi-Fi clients onto the wired LAN.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Patch panel', false, 0),
    (q_id, 'Router', false, 1),
    (q_id, 'Access point', true, 2),
    (q_id, 'Modem', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'A hub receives a frame on one port. Where does it send it?', 'Hubs are Layer 1 devices: they repeat every signal out all other ports.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Nowhere; it drops it', false, 0),
    (q_id, 'Only to the destination port', false, 1),
    (q_id, 'Out every other port', true, 2),
    (q_id, 'Back to the sender', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which device is an intermediary device, not an end device?', 'Intermediary devices (switches, routers, APs) connect end devices and move data between them.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Switch', true, 0),
    (q_id, 'Network printer', false, 1),
    (q_id, 'Laptop', false, 2),
    (q_id, 'IP phone', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a modem do for a home internet connection?', 'A modem modulates and demodulates the signal on the provider''s line (cable, DSL, fiber ONT).', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Assigns VLANs', false, 0),
    (q_id, 'Converts between the ISP''s signal and the home network''s', true, 1),
    (q_id, 'Stores web pages', false, 2),
    (q_id, 'Encrypts Wi-Fi passwords', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which diagram shows IP addresses, ports and how devices connect logically?', 'A logical topology shows addressing and connections; a physical one shows locations and cabling.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Rack elevation', false, 0),
    (q_id, 'Physical topology', false, 1),
    (q_id, 'Logical topology', true, 2),
    (q_id, 'Floor plan', false, 3);
  ------------------------------------------------------------ Packet Jumper: The OSI and TCP/IP models
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'packet-jumper', 'Packet Jumper', 'The OSI and TCP/IP models',
          'Answer the questions as they come up while you play. Topic: The OSI and TCP/IP models.',
          'published', 70, 0, 0, 50, '{"level": "osi-tower", "difficulty": "easy", "lives": 3, "collectibles": true, "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which OSI layer is responsible for logical addressing and routing?', 'IP addresses and routing belong to the network layer.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Layer 7: Application', false, 0),
    (q_id, 'Layer 3: Network', true, 1),
    (q_id, 'Layer 2: Data link', false, 2),
    (q_id, 'Layer 4: Transport', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the PDU at the transport layer called when TCP is used?', 'TCP data units are segments (UDP''s are usually called datagrams).', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Bit', false, 0),
    (q_id, 'Frame', false, 1),
    (q_id, 'Segment', true, 2),
    (q_id, 'Packet', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which OSI layer turns bits into electrical, light or radio signals?', 'The physical layer handles signals, connectors and media.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Layer 1: Physical', true, 0),
    (q_id, 'Layer 6: Presentation', false, 1),
    (q_id, 'Layer 2: Data link', false, 2),
    (q_id, 'Layer 3: Network', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'At which OSI layer do MAC addresses work?', 'MAC addresses identify NICs on the local link: the data link layer.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Layer 4: Transport', false, 0),
    (q_id, 'Layer 3: Network', false, 1),
    (q_id, 'Layer 1: Physical', false, 2),
    (q_id, 'Layer 2: Data link', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How many layers does the TCP/IP model have?', 'Application, transport, internet and network access.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '3', false, 0),
    (q_id, '5', false, 1),
    (q_id, '7', false, 2),
    (q_id, '4', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which OSI layer handles encryption, compression and data formats?', 'The presentation layer formats, compresses and encrypts data.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Layer 6: Presentation', true, 0),
    (q_id, 'Layer 5: Session', false, 1),
    (q_id, 'Layer 7: Application', false, 2),
    (q_id, 'Layer 4: Transport', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is it called when each layer adds its header to the data going down the stack?', 'Encapsulation wraps data with each layer''s header (and a trailer at Layer 2).', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Encapsulation', true, 0),
    (q_id, 'Segmentation', false, 1),
    (q_id, 'Multiplexing', false, 2),
    (q_id, 'Fragmentation', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which OSI layer sets up, manages and ends conversations between applications?', 'The session layer manages dialogues between applications.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Layer 3: Network', false, 0),
    (q_id, 'Layer 2: Data link', false, 1),
    (q_id, 'Layer 6: Presentation', false, 2),
    (q_id, 'Layer 5: Session', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'The TCP/IP internet layer matches which OSI layer?', 'The TCP/IP internet layer (IP) corresponds to OSI Layer 3.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Session', false, 0),
    (q_id, 'Data link', false, 1),
    (q_id, 'Network', true, 2),
    (q_id, 'Transport', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the Layer 2 PDU called?', 'Data link layer PDUs are frames.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Segment', false, 0),
    (q_id, 'Frame', true, 1),
    (q_id, 'Packet', false, 2),
    (q_id, 'Datagram', false, 3);
  ------------------------------------------------------------ Subnet Maze: Subnetting
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'subnet-maze', 'Subnet Maze', 'Subnetting',
          'Answer the questions as they come up while you play. Topic: Subnetting.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How many usable host addresses does a /24 network have?', '2^8 = 256 addresses, minus the network and broadcast addresses.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '256', false, 0),
    (q_id, '255', false, 1),
    (q_id, '254', true, 2),
    (q_id, '252', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the subnet mask for /26?', '26 bits on: the last octet is 11000000 = 192.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '255.255.255.192', true, 0),
    (q_id, '255.255.255.128', false, 1),
    (q_id, '255.255.255.224', false, 2),
    (q_id, '255.255.255.240', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How many usable hosts does a /30 subnet have?', '4 addresses minus network and broadcast leaves 2: ideal for point-to-point links.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '2', true, 0),
    (q_id, '4', false, 1),
    (q_id, '0', false, 2),
    (q_id, '6', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the network address of 192.168.1.77/27?', '/27 blocks are 32 wide: 64–95, so 77 is in the 64 subnet.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '192.168.1.64', true, 0),
    (q_id, '192.168.1.0', false, 1),
    (q_id, '192.168.1.96', false, 2),
    (q_id, '192.168.1.32', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the broadcast address of 10.0.0.0/29?', 'A /29 has 8 addresses: 10.0.0.0 to 10.0.0.7.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '10.0.0.255', false, 0),
    (q_id, '10.0.0.7', true, 1),
    (q_id, '10.0.0.8', false, 2),
    (q_id, '10.0.0.6', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which prefix gives at least 50 usable hosts with the fewest wasted addresses?', '/26 gives 62 hosts; /27 gives only 30.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '/24', false, 0),
    (q_id, '/26', true, 1),
    (q_id, '/25', false, 2),
    (q_id, '/27', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How many /26 subnets fit in one /24?', 'Borrowing 2 bits gives 2^2 = 4 subnets.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '8', false, 0),
    (q_id, '2', false, 1),
    (q_id, '6', false, 2),
    (q_id, '4', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the first usable host in 172.16.10.0/23?', 'The network address is 172.16.10.0, so .1 is the first host.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '172.16.11.1', false, 0),
    (q_id, '172.16.10.1', true, 1),
    (q_id, '172.16.10.0', false, 2),
    (q_id, '172.16.9.255', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which mask equals /20?', '20 bits: 255.255 plus 11110000 = 240 in the third octet.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '255.255.240.0', true, 0),
    (q_id, '255.255.224.0', false, 1),
    (q_id, '255.255.255.0', false, 2),
    (q_id, '255.255.248.0', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Are 192.168.5.10/28 and 192.168.5.20/28 in the same subnet?', '/28 blocks are 16 wide: .0–.15 and .16–.31.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'No: they are in the .0 and .16 subnets', true, 0),
    (q_id, 'Yes: both are in 192.168.5.0', false, 1),
    (q_id, 'Yes: /28 covers .0 to .31', false, 2),
    (q_id, 'No: /28 cannot use .20', false, 3);
  ------------------------------------------------------------ Firewall Defense: Network security basics
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'firewall-defense', 'Firewall Defense', 'Network security basics',
          'Answer the questions as they come up while you play. Topic: Network security basics.',
          'published', 70, 0, 0, 50, '{"waves": 3, "difficulty": "normal", "threatSpeed": "slow"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which security goal makes sure data isn''t changed in transit?', 'Integrity protects data from unauthorized changes (for example with hashes).', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Confidentiality', false, 0),
    (q_id, 'Integrity', true, 1),
    (q_id, 'Availability', false, 2),
    (q_id, 'Authentication', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which protocol should replace Telnet for remote management?', 'SSH encrypts the session; Telnet sends everything, passwords included, in clear text.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'SSH', true, 0),
    (q_id, 'SNMPv1', false, 1),
    (q_id, 'FTP', false, 2),
    (q_id, 'HTTP', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does an ACL do on a router?', 'Access control lists filter packets by address, protocol and port.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Encrypts Wi-Fi', false, 0),
    (q_id, 'Builds the MAC table', false, 1),
    (q_id, 'Assigns IP addresses', false, 2),
    (q_id, 'Permits or denies traffic that matches its rules', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the strongest Wi-Fi security option listed?', 'WPA3 is the current standard; WEP is broken.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'WPA', false, 0),
    (q_id, 'WEP', false, 1),
    (q_id, 'WPA3', true, 2),
    (q_id, 'Open with a hidden SSID', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which attack floods a server with traffic so real users can''t reach it?', 'A DoS (or DDoS) attack exhausts resources to stop legitimate service.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Man-in-the-middle', false, 0),
    (q_id, 'Phishing', false, 1),
    (q_id, 'Denial of service (DoS)', true, 2),
    (q_id, 'Password spraying', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the purpose of the ''enable secret'' command?', 'enable secret stores a hashed password for privileged mode.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Sets the console speed', false, 0),
    (q_id, 'Protects privileged EXEC mode with a hashed password', true, 1),
    (q_id, 'Encrypts all traffic', false, 2),
    (q_id, 'Enables SSH', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which practice limits each user to only the access they need?', 'Least privilege reduces damage if an account is misused.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Least privilege', true, 0),
    (q_id, 'Port forwarding', false, 1),
    (q_id, 'Single sign-on', false, 2),
    (q_id, 'Defense in depth', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a VPN mainly provide over the Internet?', 'VPNs encrypt traffic between endpoints across untrusted networks.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A static public IP', false, 0),
    (q_id, 'An encrypted tunnel', true, 1),
    (q_id, 'Free bandwidth', false, 2),
    (q_id, 'Faster download speeds', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Why should unused switch ports be shut down?', 'Disabling unused ports is basic switch hardening.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'To speed up the MAC table', false, 0),
    (q_id, 'To save power on the router', false, 1),
    (q_id, 'To enable trunking', false, 2),
    (q_id, 'To stop unauthorized devices from connecting', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which feature limits which MAC addresses may use a switch port?', 'Port security restricts and learns the allowed MAC addresses per port.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'STP', false, 0),
    (q_id, 'DHCP relay', false, 1),
    (q_id, 'VTP', false, 2),
    (q_id, 'Port security', true, 3);
  ------------------------------------------------------------ Router Racing: Routing basics
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'router-racing', 'Router Racing', 'Routing basics',
          'Answer the questions as they come up while you play. Topic: Routing basics.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "track": "campus", "spacing": "medium", "traffic": "normal", "powerups": true, "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a router use to decide where to send a packet?', 'The routing table maps destination networks to exit interfaces or next hops.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'The DNS cache', false, 0),
    (q_id, 'Its ARP cache only', false, 1),
    (q_id, 'Its routing table', true, 2),
    (q_id, 'Its MAC table', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which route is used when nothing more specific matches?', 'The default route, or gateway of last resort, catches everything else.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'The default route (0.0.0.0/0)', true, 0),
    (q_id, 'A host route', false, 1),
    (q_id, 'A loopback route', false, 2),
    (q_id, 'A connected route', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command shows the routing table on a Cisco router?', 'show ip route lists connected, static and dynamic routes.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'show running-config', false, 0),
    (q_id, 'show mac address-table', false, 1),
    (q_id, 'show ip route', true, 2),
    (q_id, 'show ip interface brief', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'In a routing table, what does a C code mean?', 'C marks networks on the router''s own active interfaces.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Static route', false, 0),
    (q_id, 'Directly connected network', true, 1),
    (q_id, 'OSPF route', false, 2),
    (q_id, 'Default route', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Two routes match a packet: 10.0.0.0/8 and 10.1.0.0/16. Which one is used?', 'The longest prefix match wins.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Both, load balanced', false, 0),
    (q_id, '10.1.0.0/16', true, 1),
    (q_id, 'Neither', false, 2),
    (q_id, '10.0.0.0/8', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which routes are configured by hand by an administrator?', 'Static routes are entered manually with ip route.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Local routes', false, 0),
    (q_id, 'Connected routes', false, 1),
    (q_id, 'Static routes', true, 2),
    (q_id, 'OSPF routes', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is a host''s default gateway?', 'Hosts send traffic for other networks to the default gateway.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'The switch it plugs into', false, 0),
    (q_id, 'Its own IP address', false, 1),
    (q_id, 'The router interface that leads off its local network', true, 2),
    (q_id, 'The DNS server', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which is a dynamic routing protocol?', 'OSPF lets routers learn routes from each other automatically.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'DHCP', false, 0),
    (q_id, 'OSPF', true, 1),
    (q_id, 'ARP', false, 2),
    (q_id, 'STP', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a router do with a packet when the TTL reaches 0?', 'The TTL stops packets from looping forever.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Resets the TTL to 64', false, 0),
    (q_id, 'Drops it and sends an ICMP Time Exceeded', true, 1),
    (q_id, 'Sends it back unchanged', false, 2),
    (q_id, 'Forwards it anyway', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does ''ip route 0.0.0.0 0.0.0.0 10.0.0.2'' configure?', '0.0.0.0 0.0.0.0 matches every destination.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A DHCP pool', false, 0),
    (q_id, 'A loopback address', false, 1),
    (q_id, 'A route to 10.0.0.2 only', false, 2),
    (q_id, 'A default route via 10.0.0.2', true, 3);
  ------------------------------------------------------------ Door Challenge: Switching and VLANs
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'door-challenge', 'Door Challenge', 'Switching and VLANs',
          'Answer the questions as they come up while you play. Topic: Switching and VLANs.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a switch build to know which port each device is on?', 'The switch learns source MAC addresses per port into its MAC (CAM) table.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A DNS zone', false, 0),
    (q_id, 'An ARP cache', false, 1),
    (q_id, 'A routing table', false, 2),
    (q_id, 'A MAC address table', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a VLAN do?', 'Each VLAN is its own broadcast domain.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Encrypts frames', false, 0),
    (q_id, 'Joins two routers', false, 1),
    (q_id, 'Doubles the bandwidth', false, 2),
    (q_id, 'Splits one switch into separate broadcast domains', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which port type carries traffic for several VLANs?', 'Trunk ports tag frames (802.1Q) so many VLANs share one link.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Trunk', true, 0),
    (q_id, 'Access', false, 1),
    (q_id, 'Auxiliary', false, 2),
    (q_id, 'Console', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which standard tags VLAN frames on a trunk?', '802.1Q inserts a 4-byte VLAN tag.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'IEEE 802.3af', false, 0),
    (q_id, 'IEEE 802.1Q', true, 1),
    (q_id, 'IEEE 802.11', false, 2),
    (q_id, 'IEEE 802.1X', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the default VLAN on most Cisco switches?', 'All ports start in VLAN 1.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'VLAN 10', false, 0),
    (q_id, 'VLAN 1', true, 1),
    (q_id, 'VLAN 0', false, 2),
    (q_id, 'VLAN 99', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a switch do with a frame whose destination MAC is unknown?', 'Unknown unicast frames are flooded.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Holds it until the MAC is learned', false, 0),
    (q_id, 'Floods it out every port in the VLAN except the source', true, 1),
    (q_id, 'Sends it to the router', false, 2),
    (q_id, 'Drops it', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command puts a port in VLAN 20?', 'switchport access vlan assigns an access port to a VLAN.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'switchport access vlan 20', true, 0),
    (q_id, 'vlan 20 access', false, 1),
    (q_id, 'ip vlan 20', false, 2),
    (q_id, 'encapsulation dot1q 20', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is needed for devices in different VLANs to talk to each other?', 'VLANs are separate networks, so traffic between them must be routed.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A hub', false, 0),
    (q_id, 'Inter-VLAN routing (a router or Layer 3 switch)', true, 1),
    (q_id, 'A longer cable', false, 2),
    (q_id, 'A bigger MAC table', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does STP prevent?', 'Spanning Tree blocks redundant paths so frames can''t loop forever.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'DNS failures', false, 0),
    (q_id, 'IP address conflicts', false, 1),
    (q_id, 'Duplicate hostnames', false, 2),
    (q_id, 'Layer 2 loops', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which switching method checks the whole frame for errors before forwarding?', 'Store-and-forward receives the full frame and checks the FCS first.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Cut-through', false, 0),
    (q_id, 'Fragment-free', false, 1),
    (q_id, 'Fast-forward', false, 2),
    (q_id, 'Store-and-forward', true, 3);
  ------------------------------------------------------------ Packet Run: Cabling and physical media
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'packet-run', 'Packet Run', 'Cabling and physical media',
          'Answer the questions as they come up while you play. Topic: Cabling and physical media.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which cable type is immune to electromagnetic interference?', 'Fiber carries light, not electricity, so EMI doesn''t affect it.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'UTP', false, 0),
    (q_id, 'Coaxial', false, 1),
    (q_id, 'STP', false, 2),
    (q_id, 'Fiber optic', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the maximum length of a UTP Ethernet run?', 'Copper Ethernet segments are limited to 100 m.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '50 meters', false, 0),
    (q_id, '100 meters', true, 1),
    (q_id, '185 meters', false, 2),
    (q_id, '500 meters', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which connector is used on UTP Ethernet cables?', 'RJ-45 is the 8-pin modular connector for Ethernet.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'RJ-11', false, 0),
    (q_id, 'RJ-45', true, 1),
    (q_id, 'LC', false, 2),
    (q_id, 'BNC', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which fiber type suits long distances with a laser light source?', 'Single-mode fiber''s tiny core carries one light path over long distances.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Twinax', false, 0),
    (q_id, 'Single-mode', true, 1),
    (q_id, 'Plastic optical', false, 2),
    (q_id, 'Multimode', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Why are the pairs in UTP cable twisted?', 'Twisting cancels electromagnetic noise between pairs.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'To slow the signal down', false, 0),
    (q_id, 'To carry power', false, 1),
    (q_id, 'To cancel crosstalk and interference', true, 2),
    (q_id, 'To make the cable stronger', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which category of UTP supports 10 Gbps up to 100 m?', 'Cat 6a is rated for 10GBASE-T at the full 100 m.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Cat 6a', true, 0),
    (q_id, 'Cat 3', false, 1),
    (q_id, 'Cat 5', false, 2),
    (q_id, 'Cat 5e', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is bandwidth?', 'Bandwidth is capacity; throughput is what you actually get.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'The delay of a link', false, 0),
    (q_id, 'The real speed measured right now', false, 1),
    (q_id, 'The capacity of a link to carry data', true, 2),
    (q_id, 'The length of a cable', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which wireless standard is known as Wi-Fi 6?', '802.11ax is Wi-Fi 6 (and 6E in the 6 GHz band).', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '802.11g', false, 0),
    (q_id, '802.11ac', false, 1),
    (q_id, '802.11ax', true, 2),
    (q_id, '802.11n', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does PoE add to an Ethernet cable?', 'Power over Ethernet powers devices over the data cable.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Electrical power for devices like phones and APs', true, 0),
    (q_id, 'Extra VLANs', false, 1),
    (q_id, 'Fiber light', false, 2),
    (q_id, 'Encryption', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which tool checks whether a cable''s wires are connected correctly?', 'A cable tester checks continuity and the wiring order.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Cable tester', true, 0),
    (q_id, 'Loopback plug only', false, 1),
    (q_id, 'Protocol analyzer', false, 2),
    (q_id, 'Crimper', false, 3);
  ------------------------------------------------------------ Firewall Garden: Ports and protocols
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'packet-invaders', 'Firewall Garden', 'Ports and protocols',
          'Answer the questions as they come up while you play. Topic: Ports and protocols.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which port does HTTPS use by default?', 'HTTPS uses TCP 443; plain HTTP uses 80.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '8080', false, 0),
    (q_id, '80', false, 1),
    (q_id, '443', true, 2),
    (q_id, '22', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which port does SSH use?', 'SSH listens on TCP 22; Telnet uses 23.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '21', false, 0),
    (q_id, '22', true, 1),
    (q_id, '23', false, 2),
    (q_id, '25', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which protocol and port does DNS mainly use for queries?', 'DNS queries normally use UDP 53 (TCP 53 for big replies and zone transfers).', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'TCP 80', false, 0),
    (q_id, 'TCP 110', false, 1),
    (q_id, 'UDP 53', true, 2),
    (q_id, 'UDP 67', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which ports does DHCP use?', 'DHCP servers listen on UDP 67 and clients on UDP 68.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'TCP 25 and 587', false, 0),
    (q_id, 'UDP 161 and 162', false, 1),
    (q_id, 'UDP 67 and 68', true, 2),
    (q_id, 'TCP 20 and 21', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which protocol sends email between mail servers?', 'SMTP (port 25) moves mail between servers.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'SMTP', true, 0),
    (q_id, 'POP3', false, 1),
    (q_id, 'IMAP', false, 2),
    (q_id, 'SNMP', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which transport protocol is connectionless?', 'UDP sends without a handshake or acknowledgments.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'TCP', false, 0),
    (q_id, 'UDP', true, 1),
    (q_id, 'SSH', false, 2),
    (q_id, 'HTTP', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which port does RDP (Remote Desktop) use?', 'Microsoft RDP uses TCP 3389.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '1433', false, 0),
    (q_id, '5900', false, 1),
    (q_id, '3306', false, 2),
    (q_id, '3389', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which protocol syncs device clocks over the network?', 'NTP (UDP 123) keeps clocks in step.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'SNMP', false, 0),
    (q_id, 'NTP', true, 1),
    (q_id, 'LDAP', false, 2),
    (q_id, 'TFTP', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'FTP uses which TCP port for control (commands)?', 'FTP control is TCP 21; active-mode data uses TCP 20.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '69', false, 0),
    (q_id, '20', false, 1),
    (q_id, '22', false, 2),
    (q_id, '21', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which range are the well-known ports?', 'Well-known ports are 0–1023; registered are 1024–49151.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '0 to 1023', true, 0),
    (q_id, '0 to 65535', false, 1),
    (q_id, '49152 to 65535', false, 2),
    (q_id, '1024 to 49151', false, 3);
  ------------------------------------------------------------ Botnet Boss: Threats and attacks
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'botnet-boss', 'Botnet Boss', 'Threats and attacks',
          'Answer the questions as they come up while you play. Topic: Threats and attacks.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is a botnet?', 'Bots take commands from a command-and-control server.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A network of web servers', false, 0),
    (q_id, 'A group of infected computers controlled by an attacker', true, 1),
    (q_id, 'A secure VPN', false, 2),
    (q_id, 'A type of firewall', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is phishing?', 'Phishing uses fake emails or sites that look legitimate.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Flooding a server', false, 0),
    (q_id, 'Guessing passwords offline', false, 1),
    (q_id, 'Scanning ports', false, 2),
    (q_id, 'Tricking people into giving information through fake messages', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does ransomware do?', 'Ransomware locks data until a ransom is paid.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Shows adverts', false, 0),
    (q_id, 'Speeds up the PC', false, 1),
    (q_id, 'Encrypts files and demands payment', true, 2),
    (q_id, 'Steals Wi-Fi', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which malware copies itself across a network without user action?', 'Worms self-propagate by exploiting vulnerabilities.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Adware', false, 0),
    (q_id, 'Rootkit', false, 1),
    (q_id, 'Trojan', false, 2),
    (q_id, 'Worm', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which malware hides inside software that looks useful?', 'A Trojan pretends to be legitimate software.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Botnet', false, 0),
    (q_id, 'Worm', false, 1),
    (q_id, 'Virus hoax', false, 2),
    (q_id, 'Trojan horse', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is a man-in-the-middle attack?', 'MITM attackers relay and may change traffic between victims.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Flooding a server', false, 0),
    (q_id, 'An attacker secretly intercepts traffic between two parties', true, 1),
    (q_id, 'Stealing a laptop', false, 2),
    (q_id, 'Guessing a PIN', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which attack tries many passwords until one works?', 'Brute-force attacks try combinations; lockouts and MFA defend against them.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Tailgating', false, 0),
    (q_id, 'Brute force', true, 1),
    (q_id, 'Phishing', false, 2),
    (q_id, 'Spoofing', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does MFA add to a login?', 'Multi-factor authentication combines something you know, have or are.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A bigger password field', false, 0),
    (q_id, 'A second proof of identity, such as a code', true, 1),
    (q_id, 'A longer username', false, 2),
    (q_id, 'A faster connection', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Reconnaissance attacks are used to…', 'Recon (ping sweeps, port scans) maps a target before an attack.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Steal power', false, 0),
    (q_id, 'Overload the network', false, 1),
    (q_id, 'Encrypt the victim''s files', false, 2),
    (q_id, 'Discover hosts, ports and services', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is social engineering?', 'It targets human trust rather than technology.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Hacking with special software', false, 0),
    (q_id, 'Rewiring a network', false, 1),
    (q_id, 'Manipulating people into breaking security', true, 2),
    (q_id, 'Writing malware', false, 3);
  ------------------------------------------------------------ Bit Breaker: Binary and hexadecimal
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'bit-breaker', 'Bit Breaker', 'Binary and hexadecimal',
          'Answer the questions as they come up while you play. Topic: Binary and hexadecimal.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is 11000000 in decimal?', '128 + 64 = 192.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '128', false, 0),
    (q_id, '224', false, 1),
    (q_id, '160', false, 2),
    (q_id, '192', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is 255 in binary?', 'All eight bits on = 255.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '11111110', false, 0),
    (q_id, '01111111', false, 1),
    (q_id, '11111111', true, 2),
    (q_id, '10000000', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the decimal value of hex A?', 'Hex digits run 0–9 then A=10 … F=15.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '10', true, 0),
    (q_id, '16', false, 1),
    (q_id, '11', false, 2),
    (q_id, '12', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How many bits are in one byte?', 'A byte (octet) has 8 bits.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '10', false, 0),
    (q_id, '16', false, 1),
    (q_id, '4', false, 2),
    (q_id, '8', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is 10101010 in decimal?', '128 + 32 + 8 + 2 = 170.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '170', true, 0),
    (q_id, '85', false, 1),
    (q_id, '186', false, 2),
    (q_id, '160', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is hex FF in decimal?', 'F×16 + F = 240 + 15 = 255.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '256', false, 0),
    (q_id, '255', true, 1),
    (q_id, '240', false, 2),
    (q_id, '15', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How many bits does one hex digit represent?', 'One hex digit is a nibble: 4 bits.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '4', true, 0),
    (q_id, '8', false, 1),
    (q_id, '16', false, 2),
    (q_id, '2', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is decimal 100 in binary?', '64 + 32 + 4 = 100.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '01100100', true, 0),
    (q_id, '01010100', false, 1),
    (q_id, '01100010', false, 2),
    (q_id, '01101000', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is 0x1F in decimal?', '1×16 + 15 = 31.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '25', false, 0),
    (q_id, '15', false, 1),
    (q_id, '17', false, 2),
    (q_id, '31', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'A MAC address is how many bits long?', 'MAC addresses are 48 bits, written as 12 hex digits.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '128', false, 0),
    (q_id, '64', false, 1),
    (q_id, '32', false, 2),
    (q_id, '48', true, 3);
  ------------------------------------------------------------ Signal Snake: Wireless networking
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'signal-snake', 'Signal Snake', 'Wireless networking',
          'Answer the questions as they come up while you play. Topic: Wireless networking.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does SSID stand for?', 'The SSID is the wireless network''s name.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Secure Signal ID', false, 0),
    (q_id, 'Service Set Identifier', true, 1),
    (q_id, 'Shared Service Interface', false, 2),
    (q_id, 'System Security ID', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which frequency bands does Wi-Fi commonly use?', 'Most Wi-Fi uses 2.4 and 5 GHz (Wi-Fi 6E adds 6 GHz).', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '2.4 GHz and 5 GHz', true, 0),
    (q_id, '1 GHz and 3 GHz', false, 1),
    (q_id, '900 MHz only', false, 2),
    (q_id, '60 Hz and 50 Hz', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which 2.4 GHz channels don''t overlap in North America?', 'Channels 1, 6 and 11 are spaced far enough apart not to overlap.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '3, 8 and 13', false, 0),
    (q_id, '1, 2 and 3', false, 1),
    (q_id, '2, 7 and 12', false, 2),
    (q_id, '1, 6 and 11', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which band has longer range but more interference?', '2.4 GHz goes further through walls but is crowded.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '60 GHz', false, 0),
    (q_id, '2.4 GHz', true, 1),
    (q_id, '6 GHz', false, 2),
    (q_id, '5 GHz', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a WLAN controller do?', 'A WLC configures and monitors lightweight APs.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Charges phones', false, 0),
    (q_id, 'Routes the Internet', false, 1),
    (q_id, 'Replaces the DNS server', false, 2),
    (q_id, 'Manages many access points centrally', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is a rogue access point?', 'Rogue APs bypass the network''s security.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'An AP with a weak signal', false, 0),
    (q_id, 'A mesh AP', false, 1),
    (q_id, 'A guest AP', false, 2),
    (q_id, 'An unauthorized AP connected to the network', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What causes the most Wi-Fi interference in a microwave-heavy break room?', 'Microwave ovens emit around 2.4 GHz.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Microwave ovens on 2.4 GHz', true, 0),
    (q_id, 'Ethernet cables', false, 1),
    (q_id, 'Fiber links', false, 2),
    (q_id, 'LED lights on 5 GHz', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which Wi-Fi security mode uses a shared password for everyone?', 'Personal mode uses a pre-shared key; Enterprise authenticates each user.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '802.1X with RADIUS', false, 0),
    (q_id, 'Open', false, 1),
    (q_id, 'WPA2-Enterprise', false, 2),
    (q_id, 'WPA2/WPA3-Personal (PSK)', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does hiding the SSID really achieve?', 'Hidden SSIDs still appear in probe traffic.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Very little: the name can still be discovered', true, 0),
    (q_id, 'Doubles the range', false, 1),
    (q_id, 'Full encryption', false, 2),
    (q_id, 'Blocks all attackers', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which access method does Wi-Fi use to avoid collisions?', 'Wireless can''t detect collisions, so it tries to avoid them.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Token passing', false, 0),
    (q_id, 'CSMA/CD', false, 1),
    (q_id, 'CSMA/CA', true, 2),
    (q_id, 'Polling', false, 3);
  ------------------------------------------------------------ Ping Pong: Testing and troubleshooting
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'ping-pong', 'Ping Pong', 'Testing and troubleshooting',
          'Answer the questions as they come up while you play. Topic: Testing and troubleshooting.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does a successful ping prove?', 'Ping tests IP reachability with ICMP echo request and reply.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'The cable is Cat 6', false, 0),
    (q_id, 'DNS is configured', false, 1),
    (q_id, 'Two hosts can reach each other at Layer 3', true, 2),
    (q_id, 'The web server is running', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command shows each router hop on the way to a destination on Windows?', 'tracert (traceroute on Linux/IOS) lists the hops.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'netstat', false, 0),
    (q_id, 'ping -t', false, 1),
    (q_id, 'ipconfig', false, 2),
    (q_id, 'tracert', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which Windows command shows a PC''s IP address, mask and gateway?', 'ipconfig (ipconfig /all for more detail).', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'arp -a', false, 0),
    (q_id, 'hostname', false, 1),
    (q_id, 'ipconfig', true, 2),
    (q_id, 'nslookup', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'A PC has the address 169.254.10.5. What does that usually mean?', '169.254.x.x is an APIPA self-assigned address.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'It is on the Internet', false, 0),
    (q_id, 'It has a static IP', false, 1),
    (q_id, 'It is a router', false, 2),
    (q_id, 'It couldn''t reach a DHCP server', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command tests DNS name resolution?', 'nslookup queries DNS for a name.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'nslookup', true, 0),
    (q_id, 'ping 127.0.0.1', false, 1),
    (q_id, 'tracert', false, 2),
    (q_id, 'ipconfig /release', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Pinging 127.0.0.1 tests what?', '127.0.0.1 is the loopback address.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'The default gateway', false, 0),
    (q_id, 'The DNS server', false, 1),
    (q_id, 'The local TCP/IP stack', true, 2),
    (q_id, 'The Internet', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which approach starts troubleshooting at the physical layer and works up?', 'Bottom-up checks cables and links first.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Follow the path', false, 0),
    (q_id, 'Bottom-up', true, 1),
    (q_id, 'Divide and conquer', false, 2),
    (q_id, 'Top-down', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'On a Cisco router, what does a ''.'' in ping output mean?', '! is success, . is a timeout, U is unreachable.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A reply timed out', true, 0),
    (q_id, 'Bad checksum', false, 1),
    (q_id, 'A reply arrived', false, 2),
    (q_id, 'Destination unreachable', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command shows the IP-to-MAC mappings a PC has learned?', 'arp -a lists the ARP cache.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'ipconfig /flushdns', false, 0),
    (q_id, 'route print', false, 1),
    (q_id, 'netstat -r', false, 2),
    (q_id, 'arp -a', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Users can ping 8.8.8.8 but not www.example.com. What is the likely problem?', 'IP works, so name resolution is the failing part.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'The default gateway', false, 0),
    (q_id, 'DNS', true, 1),
    (q_id, 'The switch port', false, 2),
    (q_id, 'The cable', false, 3);
  ------------------------------------------------------------ Packet Storm: IPv6
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'packet-storm', 'Packet Storm', 'IPv6',
          'Answer the questions as they come up while you play. Topic: IPv6.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How long is an IPv6 address?', 'IPv6 addresses are 128 bits, written as eight hextets.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '48 bits', false, 0),
    (q_id, '128 bits', true, 1),
    (q_id, '64 bits', false, 2),
    (q_id, '32 bits', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the shortest valid form of 2001:0db8:0000:0000:0000:0000:0000:0001?', 'Drop leading zeros and replace one run of zero hextets with ::.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '2001:db8::1', true, 0),
    (q_id, '2001:db8:0:1', false, 1),
    (q_id, '2001::db8::1', false, 2),
    (q_id, '2001:db8:1', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which prefix do IPv6 link-local addresses use?', 'Every IPv6 interface has an fe80:: link-local address.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'fe80::/10', true, 0),
    (q_id, 'fc00::/7', false, 1),
    (q_id, 'ff00::/8', false, 2),
    (q_id, '2000::/3', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What replaces ARP in IPv6?', 'NDP uses neighbor solicitation and advertisement messages.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'NAT64', false, 0),
    (q_id, 'DHCPv6', false, 1),
    (q_id, 'Neighbor Discovery (ICMPv6)', true, 2),
    (q_id, 'RARP', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'How many times can :: appear in one IPv6 address?', 'Using it twice would make the address ambiguous.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Once', true, 0),
    (q_id, 'Never', false, 1),
    (q_id, 'Twice', false, 2),
    (q_id, 'Any number of times', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which address is the IPv6 loopback?', '::1 is the IPv6 loopback.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '::1', true, 0),
    (q_id, '127.0.0.1', false, 1),
    (q_id, 'fe80::1', false, 2),
    (q_id, 'ff02::1', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which IPv6 address type delivers to the nearest of several devices?', 'Anycast goes to the closest device sharing that address; IPv6 has no broadcast.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Multicast', false, 0),
    (q_id, 'Link-local', false, 1),
    (q_id, 'Anycast', true, 2),
    (q_id, 'Broadcast', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Global unicast addresses currently come from which range?', 'Internet-routable IPv6 addresses start with 2 or 3.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'fc00::/7', false, 0),
    (q_id, '2000::/3', true, 1),
    (q_id, 'ff00::/8', false, 2),
    (q_id, 'fe80::/10', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is SLAAC?', 'Stateless address autoconfiguration uses the RA''s prefix.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Hosts build their own address from a router advertisement', true, 0),
    (q_id, 'A DHCPv4 option', false, 1),
    (q_id, 'An IPv6 firewall', false, 2),
    (q_id, 'A NAT method', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is the usual prefix length of an IPv6 LAN?', 'A /64 leaves 64 bits for the interface ID.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, '/24', false, 0),
    (q_id, '/128', false, 1),
    (q_id, '/48', false, 2),
    (q_id, '/64', true, 3);
  ------------------------------------------------------------ Data Center Heist: Cisco IOS and device security
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, points_per_run, settings, published_at)
  values ('arcade', null, 'data-center-chase', 'Data Center Heist', 'Cisco IOS and device security',
          'Answer the questions as they come up while you play. Topic: Cisco IOS and device security.',
          'published', 70, 0, 0, 50, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
  returning id into a_id;
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which prompt shows privileged EXEC mode?', '# is privileged EXEC; > is user EXEC.', 1, 0) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Router(config-if)#', false, 0),
    (q_id, 'Router(config)#', false, 1),
    (q_id, 'Router>', false, 2),
    (q_id, 'Router#', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command enters global configuration mode?', 'configure terminal (conf t) moves into global config.', 1, 1) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'enable', false, 0),
    (q_id, 'show running-config', false, 1),
    (q_id, 'configure terminal', true, 2),
    (q_id, 'interface g0/0', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command saves the running config so it survives a reboot?', 'It copies RAM''s config into NVRAM.', 1, 2) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'write erase', false, 0),
    (q_id, 'show startup-config', false, 1),
    (q_id, 'reload', false, 2),
    (q_id, 'copy running-config startup-config', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command sets a password on the console line?', 'Under line console 0: password …, then login.', 1, 3) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'enable password', false, 0),
    (q_id, 'password (under line console 0)', true, 1),
    (q_id, 'service password-encryption', false, 2),
    (q_id, 'username admin', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does ''service password-encryption'' do?', 'It applies weak (type 7) encryption so passwords aren''t readable at a glance.', 1, 4) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Encrypts all traffic', false, 0),
    (q_id, 'Hides plain-text passwords in the config', true, 1),
    (q_id, 'Enables SSH', false, 2),
    (q_id, 'Removes all passwords', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Where is the running configuration stored?', 'Running config lives in RAM and is lost at power-off unless saved.', 1, 5) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'NVRAM', false, 0),
    (q_id, 'Flash', false, 1),
    (q_id, 'ROM', false, 2),
    (q_id, 'RAM', true, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command shows a quick summary of interfaces and their IP addresses?', 'It lists each interface''s IP and up/down status.', 1, 6) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'show ip interface brief', true, 0),
    (q_id, 'show vlan', false, 1),
    (q_id, 'show version', false, 2),
    (q_id, 'show flash', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What is needed before SSH can be enabled on a Cisco device?', 'SSH needs hostname, ip domain-name, crypto key generate rsa and local users.', 1, 7) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'A DHCP pool', false, 0),
    (q_id, 'A default route only', false, 1),
    (q_id, 'A hostname, a domain name and RSA keys', true, 2),
    (q_id, 'A trunk port', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'Which command shows a warning banner to everyone who connects?', 'banner motd sets the message of the day.', 1, 8) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'banner motd', true, 0),
    (q_id, 'description', false, 1),
    (q_id, 'hostname', false, 2),
    (q_id, 'banner exec', false, 3);
  insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
  values (a_id, 'multiple_choice', 'What does the IOS ''?'' do?', 'Context-sensitive help lists what you can type next.', 1, 9) returning id into q_id;
  insert into game_question_choices (question_id, label, is_correct, sort_order) values
    (q_id, 'Deletes the last command', false, 0),
    (q_id, 'Shows the commands and options available here', true, 1),
    (q_id, 'Saves the config', false, 2),
    (q_id, 'Exits the current mode', false, 3);
end
$nq$;

commit;

-- Check afterwards:
--   select a.title, a.status, count(q.id) as questions from game_assessments a
--   left join game_questions q on q.assessment_id = a.id
--   where a.kind = 'arcade' group by a.id, a.title, a.status order by a.title;
