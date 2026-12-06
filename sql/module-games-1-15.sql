-- Module final game assessments for modules 1–15 (from Modules-1-5/6-10/11-15-Hard.docx).
-- 150 questions: 10 multiple-choice questions per module, each with its explanation.
-- One question game per module (no Net CLI); Packet Run is used twice (modules 4 and 14).
--
-- BACK UP THE DATABASE FIRST. Modules are found by module_number (1–15).
--
-- If a module already has a game assessment:
--   replace_existing = true  -> it is deleted first, WITH any student attempts on it
--   replace_existing = false -> that module is skipped (a NOTICE says which)
-- Everything runs in one transaction: if anything fails, nothing changes.
--
-- Optional check before running (module_number and title):
--   select module_number, title from modules order by module_number;

begin;

do $nq$
declare
  replace_existing constant boolean := true;
  m_id int; old_id int; a_id int; q_id int; m_title text;
begin
  ---------------------------------------------------------------- module 1: network-explorer
  select id, title into m_id, m_title from modules where module_number = 1;
  if m_id is null then raise exception 'No module with module_number 1'; end if;
  if m_title not ilike '%Networking Today%' then
    raise notice 'Module 1 is titled "%" in the database (questions are for "Networking Today")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 1 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 1: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'network-explorer', 'Module 1 Final: Networking Today', 'Explore the network lab and answer at each device.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"map": "lab", "requiredInteractions": 0, "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A small office wants every computer to both request files and provide files, without buying a dedicated server. Which network design best matches this requirement?', 'In a peer-to-peer network, a device can act as both a client and a server. The module recommends this design mainly for very small networks.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Client-server', false, 0),
      (q_id, 'Peer-to-peer', true, 1),
      (q_id, 'WAN', false, 2),
      (q_id, 'Extranet', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network diagram shows where switches are physically installed and where cables run through a building. What type of topology diagram is this?', 'A physical topology shows the physical location of intermediary devices and cable installation, while a logical topology focuses on devices, ports, and addressing.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Logical topology', false, 0),
      (q_id, 'Physical topology', true, 1),
      (q_id, 'Protocol topology', false, 2),
      (q_id, 'Addressing topology', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A company wants to connect several offices across different cities. Which network type is most appropriate based on geographic coverage?', 'A WAN spans a wide geographic area, while a LAN is intended for a smaller geographic area.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'LAN', false, 0),
      (q_id, 'WAN', true, 1),
      (q_id, 'PAN', false, 2),
      (q_id, 'Peer-to-peer', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A video call keeps pausing because many users are competing for limited bandwidth. Which network architecture characteristic is most directly intended to manage this kind of traffic?', 'QoS helps manage traffic such as voice and live video when demand for bandwidth is high.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Fault tolerance', false, 0),
      (q_id, 'Scalability', false, 1),
      (q_id, 'Quality of Service', true, 2),
      (q_id, 'Confidentiality', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A link failure occurs in a network, but traffic continues using another available path. Which design principle is being demonstrated?', 'Fault tolerance limits the impact of failures. The module identifies multiple paths and redundancy as key to fault-tolerant networks.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Scalability', false, 0),
      (q_id, 'Fault tolerance', true, 1),
      (q_id, 'Confidentiality', false, 2),
      (q_id, 'BYOD', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An employee accesses company resources from a personally owned smartphone. Which trend is most directly represented?', 'Bring Your Own Device allows users to use personal devices to access information and communicate over the network.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Cloud computing', false, 0),
      (q_id, 'BYOD', true, 1),
      (q_id, 'Converged networking', false, 2),
      (q_id, 'Powerline networking', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A company wants telephone, video, and data services to travel across the same network infrastructure instead of using separate networks. What is this approach called?', 'A converged network carries multiple services, including data, voice, and video, over the same infrastructure using common rules and standards.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Packet filtering', false, 0),
      (q_id, 'Converged networking', true, 1),
      (q_id, 'Peer-to-peer networking', false, 2),
      (q_id, 'Extranet networking', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A business allows an authorized employee from another organization to securely access selected internal network data. Which concept best describes this?', 'An extranet provides secure network access to individuals from a different organization who need access to selected data.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Intranet', false, 0),
      (q_id, 'Extranet', true, 1),
      (q_id, 'LAN', false, 2),
      (q_id, 'Public cloud', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network administrator wants to protect data so that only the intended recipients can read it. Which security goal is being addressed?', 'Confidentiality means only intended recipients can read the data. Integrity protects against unauthorized changes, while availability concerns timely access.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Integrity', false, 0),
      (q_id, 'Availability', false, 1),
      (q_id, 'Confidentiality', true, 2),
      (q_id, 'Scalability', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A remote rural home needs internet access where traditional cable and DSL are not practical. The provider uses an outdoor antenna and wireless access point. Which technology from the module best fits?', 'The module describes WISPs as providers that connect subscribers to designated access points or hotspots, with wireless broadband being especially useful in rural environments.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Wireless broadband/WISP', true, 0),
      (q_id, 'Powerline networking', false, 1),
      (q_id, 'Leased line', false, 2),
      (q_id, 'Console access', false, 3);
  end if;
  ---------------------------------------------------------------- module 2: data-center-chase
  select id, title into m_id, m_title from modules where module_number = 2;
  if m_id is null then raise exception 'No module with module_number 2'; end if;
  if m_title not ilike '%Basic Switch and E%' then
    raise notice 'Module 2 is titled "%" in the database (questions are for "Basic Switch and End Device Configuration")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 2 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 2: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'data-center-chase', 'Module 2 Final: Basic Switch and End Device Configuration', 'Sneak through the data center, pull the drives and hack the terminals.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician is configuring a new switch with no network connectivity yet. Which IOS access method is the best choice for the initial setup?', 'Console access is out-of-band and does not require a working network connection, making it suitable for initial setup and recovery.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Telnet', false, 0),
      (q_id, 'SSH', false, 1),
      (q_id, 'Console', true, 2),
      (q_id, 'VTY', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator needs secure remote CLI access to a Cisco device. Which option should be preferred over Telnet?', 'SSH uses TCP port 22 and encrypts remote management traffic. Telnet uses TCP port 23 and sends traffic in plaintext.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'AUX', false, 0),
      (q_id, 'SSH', true, 1),
      (q_id, 'Console', false, 2),
      (q_id, 'HTTP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'The prompt currently shows SW1(config-if), The administrator wants to return directly to Privileged EXEC mode. Which action is most appropriate?', 'Ctrl+Z exits configuration mode and returns directly to Privileged EXEC mode. exit only moves back one configuration level.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Type exit once', false, 0),
      (q_id, 'Type enable', false, 1),
      (q_id, 'Press Ctrl+Z', true, 2),
      (q_id, 'Type configure terminal', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator enters a command that is missing a required keyword or argument. Which IOS message should be expected?', 'An incomplete command is missing a required keyword or argument. An ambiguous command means IOS cannot determine which command was intended.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '% Ambiguous command', false, 0),
      (q_id, '% Incomplete command', true, 1),
      (q_id, '% Invalid input detected at ''^''', false, 2),
      (q_id, '% Access denied', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician changes a switch configuration and immediately reloads the device without saving it. What happens to those unsaved changes?', 'Running-config is active in RAM and is temporary. To preserve changes across a restart, copy it to startup-config in NVRAM.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'They remain in startup-config', false, 0),
      (q_id, 'They are copied automatically to NVRAM', false, 1),
      (q_id, 'They are lost because running-config is in RAM', true, 2),
      (q_id, 'They are stored in the ROM bootstrap', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which command correctly saves the current active configuration so it survives a restart?', 'This copies the active running configuration in RAM to startup-config in NVRAM.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'copy startup-config running-config', false, 0),
      (q_id, 'copy running-config startup-confi', true, 1),
      (q_id, 'show running-config startup-config', false, 2),
      (q_id, 'save running-config reload', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch must be managed remotely over the network. Which configuration is required for its management interface?', 'The module uses the SVI, such as interface vlan 1, for switch management. The interface also needs an IP address and no shutdown.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Assign an IP address to VLAN 1 SVI and enable it', true, 0),
      (q_id, 'Assign an IP address directly to every physical switch port', false, 1),
      (q_id, 'Configure only the console password', false, 2),
      (q_id, 'Disable the SVI', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A PC has IP address 192.168.1.10/24 but no default gateway. Which communication is still possible according to the module?', 'Without a default gateway, the device can communicate within its own network but cannot use the router to reach other networks.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Communication with devices on its own network', true, 0),
      (q_id, 'Communication with every remote network', false, 1),
      (q_id, 'Internet access through any router', false, 2),
      (q_id, 'Communication with all WAN destinations', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician wants a quick summary showing interface IP addresses and whether interfaces are up. Which command is the best first check?', 'The module identifies show ip interface brief as the most-used quick summary for interface status and IP addressing.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'show version', false, 0),
      (q_id, 'show ip interface brief', true, 1),
      (q_id, 'show startup-config', false, 2),
      (q_id, 'show vlan brief', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A ping displays !!!!! after five ICMP echo requests. What is the strongest conclusion based on the module?', 'The module defines !!!!! as 100% success, meaning all five packets received replies.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The destination is unreachable', false, 0),
      (q_id, 'All five packets timed out', false, 1),
      (q_id, 'Full connectivity was confirmed', true, 2),
      (q_id, 'The interface has a duplex mismatch', false, 3);
  end if;
  ---------------------------------------------------------------- module 3: packet-jumper
  select id, title into m_id, m_title from modules where module_number = 3;
  if m_id is null then raise exception 'No module with module_number 3'; end if;
  if m_title not ilike '%Protocols and Mode%' then
    raise notice 'Module 3 is titled "%" in the database (questions are for "Protocols and Models")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 3 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 3: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'packet-jumper', 'Module 3 Final: Protocols and Models', 'Climb the OSI tower, layer by layer.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"level": "osi-tower", "difficulty": "easy", "lives": 3, "collectibles": true, "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Two devices are physically connected but still cannot communicate because they do not agree on how messages should be formatted and transmitted. What is missing?', 'Protocols are agreed-upon rules that define how devices format, address, transmit, receive, and handle messages.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'A protocol', true, 0),
      (q_id, 'A topology diagram', false, 1),
      (q_id, 'A physical port', false, 2),
      (q_id, 'A subnet mask', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network application sends a large stream of information as smaller units so different conversations can share the network. Which concept from the module explains this?', 'Segmentation divides data into smaller units, allowing multiple conversations to be interleaved across the network.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Segmentation and multiplexing', true, 0),
      (q_id, 'Physical signaling', false, 1),
      (q_id, 'MAC filtering', false, 2),
      (q_id, 'Route summarization', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A device receives segments out of order and must reconstruct the original message correctly. Which protocol function is most directly responsible?', 'Sequencing labels transmitted segments so the receiver can reassemble them in the correct order. The module identifies TCP as providing sequencing.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Addressing', false, 0),
      (q_id, 'Sequencing', true, 1),
      (q_id, 'Error detection', false, 2),
      (q_id, 'Application interface', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A user opens a web page. Which protocol is responsible for defining the content and formatting of the requests and responses between the web client and server?', 'HTTP governs the interaction between a web client and web server and defines the content and formatting of their requests and responses.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'IP', false, 0),
      (q_id, 'TCP', false, 1),
      (q_id, 'Ethernet', false, 2),
      (q_id, 'HTTP', true, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router must move a packet across several networks toward its destination. Which protocol is responsible for the logical delivery across those networks?', 'IP is responsible for delivering messages from sender to receiver across multiple networks, with routers forwarding the messages.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Ethernet', false, 0),
      (q_id, 'IP', true, 1),
      (q_id, 'HTTP', false, 2),
      (q_id, 'SMTP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A frame is being transmitted on an Ethernet LAN from one NIC to another NIC on the same LAN. Which protocol technology in the module is responsible for this local delivery?', 'Ethernet is responsible for delivering messages from one NIC to another NIC on the same Ethernet LAN.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Ethernet', true, 0),
      (q_id, 'IP', false, 1),
      (q_id, 'TCP', false, 2),
      (q_id, 'DNS', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which mapping between the OSI and TCP/IP models is correct according to the module?', 'The module states that OSI Layers 5, 6, and 7 map to the TCP/IP Application layer.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'OSI Layers 1--2 map to TCP/IP Application', false, 0),
      (q_id, 'OSI Layers 5--7 map to TCP/IP Application', true, 1),
      (q_id, 'OSI Layer 4 maps to TCP/IP Network Access', false, 2),
      (q_id, 'OSI Layer 7 maps to TCP/IP Internet only', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'As data moves down the protocol stack, which sequence of protocol data units is correct from the application layer toward the physical medium?', 'The module gives the encapsulation sequence as Data, Segment, Packet, Frame, and Bits.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Data → Packet → Segment → Frame → Bits', false, 0),
      (q_id, 'Data → Segment → Packet → Frame → Bits', true, 1),
      (q_id, 'Bits → Frame → Packet → Segment → Data', false, 2),
      (q_id, 'Data → Frame → Segment → Packet → Bits', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A packet is traveling to a host on a different IP network. What destination MAC address should the source use for the first Ethernet frame?', 'For a remote IP destination, the source sends the Ethernet frame to the MAC address of the local default gateway/router.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The final host''s MAC address', false, 0),
      (q_id, 'The source host''s MAC address', false, 1),
      (q_id, 'The local default gateway''s MAC address', true, 2),
      (q_id, 'The DNS server''s MAC address', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which organization is specifically described as developing, updating, and maintaining Internet and TCP/IP technologies and the RFC process?', 'The module identifies the IETF as responsible for developing, updating, and maintaining Internet and TCP/IP technologies, including RFC documents.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'IETF', true, 0),
      (q_id, 'IEEE', false, 1),
      (q_id, 'ICANN', false, 2),
      (q_id, 'EIA', false, 3);
  end if;
  ---------------------------------------------------------------- module 4: packet-run
  select id, title into m_id, m_title from modules where module_number = 4;
  if m_id is null then raise exception 'No module with module_number 4'; end if;
  if m_title not ilike '%Physical Layer%' then
    raise notice 'Module 4 is titled "%" in the database (questions are for "Physical Layer")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 4 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 4: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'packet-run', 'Module 4 Final: Physical Layer', 'Run along the wire: jump, duck and reach the routers.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network device receives a complete Layer 2 frame and must turn its bits into signals for transmission over the medium. Which OSI layer performs this operation?', 'The physical layer accepts a complete frame and encodes its bits into electrical, optical, or radio signals for transmission.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Application', false, 0),
      (q_id, 'Transport', false, 1),
      (q_id, 'Data Link', false, 2),
      (q_id, 'Physical', true, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician needs a medium that is completely immune to EMI and RFI and can carry data over long distances. Which choice best fits?', 'The module states that fiber supports long distances and high bandwidth and is completely immune to EMI and RFI.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'UTP', false, 0),
      (q_id, 'STP', false, 1),
      (q_id, 'Fiber-optic cable', true, 2),
      (q_id, 'Coaxial cable', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Why does UTP use twisted wire pairs even though it has no metallic shielding?', 'UTP relies on cancellation from twisted pairs and varying the number of twists to limit signal degradation and crosstalk.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'To create optical signals', false, 0),
      (q_id, 'To reduce crosstalk through cancellation', true, 1),
      (q_id, 'To increase the number of IP addresses', false, 2),
      (q_id, 'To eliminate the need for RJ-45 connectors', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network engineer installs UTP in an area with significant EMI/RFI and wants stronger protection than ordinary UTP provides. Which cable is the better choice?', 'STP adds shielding to counter EMI/RFI while also using twisted pairs to reduce crosstalk.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'STP', true, 0),
      (q_id, 'UTP', false, 1),
      (q_id, 'Rollover', false, 2),
      (q_id, 'Straight-through', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician connects two similar Ethernet devices and does not have auto-MDIX available. Which cable type is traditionally required?', 'Traditionally, crossover cables connect similar devices such as switch-to-switch or host-to-host. Auto-MDIX can remove this requirement when enabled.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Straight-through', false, 0),
      (q_id, 'Crossover', true, 1),
      (q_id, 'Rollover', false, 2),
      (q_id, 'Fiber patch cord', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network has a high nominal bandwidth, but users experience poor performance because traffic passes through several devices and one link is much slower. Which concept best describes the measured transfer of bits across the media?', 'Throughput is the actual transfer of bits over a period of time and is usually lower than the specified bandwidth.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Bandwidth', false, 0),
      (q_id, 'Throughput', true, 1),
      (q_id, 'Encoding', false, 2),
      (q_id, 'Signaling', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician wants to measure usable application data after accounting for acknowledgments, encapsulation, session overhead, and retransmissions. What measurement should be used?', 'Goodput measures usable data transferred and is throughput minus traffic overhead and retransmitted bits.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Goodput', true, 0),
      (q_id, 'Bandwidth', false, 1),
      (q_id, 'Latency', false, 2),
      (q_id, 'Signal attenuation', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A wireless LAN becomes slower as more users transmit because the medium is shared. Which wireless limitation is being demonstrated?', 'The module states that WLANs operate in half-duplex and share the wireless medium, so more simultaneous users reduce the bandwidth available to each.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Electrical hazard', false, 0),
      (q_id, 'Shared medium', true, 1),
      (q_id, 'Fiber dispersion', false, 2),
      (q_id, 'Copper attenuation', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A company needs a low-power, short-range wireless technology for IoT devices where long battery life matters more than high data rates. Which technology best fits?', 'Zigbee is intended for low-data-rate, low-power, short-range communication with long battery life and is commonly used in IoT environments.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Wi-Fi', false, 0),
      (q_id, 'WiMAX', false, 1),
      (q_id, 'Zigbee', true, 2),
      (q_id, 'Bluetooth', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A fiber link uses multimode fiber and the engineer is concerned about dispersion limiting its distance. Which statement matches the module?', 'The module states that multimode fiber has greater dispersion than single-mode fiber, which limits MMF to shorter distances.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'MMF has less dispersion than SMF', false, 0),
      (q_id, 'MMF has greater dispersion than SMF', true, 1),
      (q_id, 'SMF cannot carry light signals', false, 2),
      (q_id, 'Dispersion only affects copper', false, 3);
  end if;
  ---------------------------------------------------------------- module 5: bit-breaker
  select id, title into m_id, m_title from modules where module_number = 5;
  if m_id is null then raise exception 'No module with module_number 5'; end if;
  if m_title not ilike '%Number Systems%' then
    raise notice 'Module 5 is titled "%" in the database (questions are for "Number Systems")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 5 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 5: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'bit-breaker', 'Module 5 Final: Number Systems', 'Break the bits and answer between levels.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An IPv4 address is written as 11010110.00011110.00101001.11110000. What is its dotted-decimal form?', 'Convert each octet using 128, 64, 32, 16, 8, 4, 2, 1: 11010110=214, 00011110=30, 00101001=41, and 11110000=240.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '214.30.41.240', true, 0),
      (q_id, '216.31.42.241', false, 1),
      (q_id, '214.31.41.240', false, 2),
      (q_id, '212.30.40.242', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which binary value correctly represents the decimal octet 173?', '173 = 128 + 32 + 8 + 4 + 1, so the bits are 1 0 1 0 1 1 0 1.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '10101101', true, 0),
      (q_id, '10110101', false, 1),
      (q_id, '11001101', false, 2),
      (q_id, '10011101', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A student converts the IPv4 octet 192 using positional notation. Which combination of positional values must be added to obtain 192?', 'The binary representation of 192 is 11000000, so only the 128 and 64 positions contribute.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '128 + 32 + 16 + 8 + 4 + 2 + 1', false, 0),
      (q_id, '128 + 64', true, 1),
      (q_id, '64 + 32 + 16 + 8', false, 2),
      (q_id, '128 + 32 + 16', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator sees the binary octet 01101101. What decimal value does it represent?', '01101101 = 64 + 32 + 8 + 4 + 1 = 109.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '101', false, 0),
      (q_id, '105', false, 1),
      (q_id, '109', true, 2),
      (q_id, '113', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which binary sequence is the correct 8-bit representation of decimal 200?', '200 = 128 + 64 + 8, giving 11001000.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '11000100', false, 0),
      (q_id, '11001000', true, 1),
      (q_id, '10101000', false, 2),
      (q_id, '11100000', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An IPv4 address is 172.16.25.7. Which binary representation is correct for the third octet only?', '25 = 16 + 8 + 1, so the 8-bit binary value is 00011001.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '00011001', true, 0),
      (q_id, '00010101', false, 1),
      (q_id, '00011100', false, 2),
      (q_id, '00010011', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A hexadecimal digit represents how many binary bits, according to the module?', 'Hexadecimal and binary work well together because one hexadecimal digit represents four binary bits.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '2 bits', false, 0),
      (q_id, '4 bits', true, 1),
      (q_id, '8 bits', false, 2),
      (q_id, '16 bits', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which hexadecimal value is equivalent to the binary nibble 1011?', 'Binary 1011 equals decimal 11, which is represented by B in hexadecimal.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '9', false, 0),
      (q_id, 'A', false, 1),
      (q_id, 'B', true, 2),
      (q_id, 'C', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An IPv6 address contains 128 bits. If every 4 bits are represented by one hexadecimal digit, how many hexadecimal digits represent the full address?', '128 bits ÷ 4 bits per hexadecimal digit = 32 hexadecimal digits.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '16', false, 0),
      (q_id, '24', false, 1),
      (q_id, '32', true, 2),
      (q_id, '64', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network technician needs to represent an Ethernet MAC address compactly. Why is hexadecimal especially useful for this purpose?', 'The module explains that hexadecimal is convenient in networking because each hexadecimal digit corresponds directly to four binary bits and is used for MAC addresses.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'One hexadecimal digit represents four binary bits', true, 0),
      (q_id, 'Hexadecimal uses only two symbols', false, 1),
      (q_id, 'MAC addresses are stored as decimal values', false, 2),
      (q_id, 'Hexadecimal eliminates the need for binary conversion', false, 3);
  end if;
  ---------------------------------------------------------------- module 6: subnet-maze
  select id, title into m_id, m_title from modules where module_number = 6;
  if m_id is null then raise exception 'No module with module_number 6'; end if;
  if m_title not ilike '%Address Resolution%' then
    raise notice 'Module 6 is titled "%" in the database (questions are for "Address Resolution")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 6 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 6: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'subnet-maze', 'Module 6 Final: Address Resolution', 'Eat the packets, dodge the ghosts.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A PC on 192.168.10.0/24 needs to send a packet to 192.168.20.10. Its ARP cache has no entry for 192.168.10.1. Which IPv4 address should the PC resolve with ARP before sending the frame?', 'Because the destination is on a remote network, the PC sends the frame to its local default gateway. It therefore needs the gateway''s MAC address, not the remote host''s MAC address.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '192.168.20.10', false, 0),
      (q_id, '192.168.10.1', true, 1),
      (q_id, '255.255.255.255', false, 2),
      (q_id, '192.168.20.1', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A host has an ARP entry for 192.168.10.20, but the entry expires before the next packet is sent. What must happen before the host can create the new Ethernet frame?', 'Expired dynamic ARP entries are removed from the cache. The host must resolve the IPv4-to-MAC mapping again before it can use that destination MAC in a frame.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The router must forward the old ARP entry', false, 0),
      (q_id, 'The host must send an ARP request and receive an ARP reply', true, 1),
      (q_id, 'The switch must rebuild its MAC table', false, 2),
      (q_id, 'The host must change its IP address', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'PC1 sends an ARP request for 192.168.10.50. Which device should normally answer the request?', 'ARP requests are broadcast, so all local devices process them. Only the device whose IPv4 address matches the target address sends the ARP reply.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Every device on the LAN', false, 0),
      (q_id, 'The default gateway only', false, 1),
      (q_id, 'Only the device configured with 192.168.10.50', true, 2),
      (q_id, 'The switch that received the broadcast', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'PC1 sends traffic to a remote network. Which statement correctly describes the addresses after PC1 creates the first Ethernet frame?', 'The IP packet keeps the final destination IP, while the local Ethernet frame uses the default gateway''s MAC as the next-hop Layer 2 destination.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Destination IP and destination MAC are both the remote host', false, 0),
      (q_id, 'Destination IP is the remote host, while destination MAC is the local router interface', true, 1),
      (q_id, 'Destination IP is the router, while destination MAC is the remote host', false, 2),
      (q_id, 'Both destination addresses are the router', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Why does an ARP request use FF-FF-FF-FF-FF-FF as its Ethernet destination?', 'The sender knows the target IPv4 address but not its MAC address. A broadcast lets every local Ethernet NIC inspect the request and identify the matching device.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The sender already knows the target MAC', false, 0),
      (q_id, 'The switch must send it only to the router', false, 1),
      (q_id, 'The sender does not yet know which local device owns the target IPv4 address', true, 2),
      (q_id, 'ARP is a Layer 3 protocol', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch receives an ARP request on one port. What should the switch normally do with that broadcast frame?', 'ARP requests are Ethernet broadcasts. A switch floods broadcasts out all ports except the port on which the request arrived.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Send it only to the default gateway', false, 0),
      (q_id, 'Flood it out all other ports in the local LAN', true, 1),
      (q_id, 'Route it through every interface', false, 2),
      (q_id, 'Drop it because ARP has no IPv4 header', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An attacker sends a false ARP reply claiming that the default gateway''s IPv4 address belongs to the attacker''s MAC address. What is the main result described in the module?', 'ARP spoofing can poison the ARP cache with an incorrect IPv4-to-MAC mapping, causing traffic intended for another device to be sent to the attacker.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The ARP table can store the wrong MAC mapping and send traffic to the attacker', true, 0),
      (q_id, 'The switch automatically blocks the attacker', false, 1),
      (q_id, 'The victim changes to IPv6', false, 2),
      (q_id, 'The router removes its default route', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which pairing correctly replaces the IPv4 ARP process for IPv6 address resolution?', 'IPv6 does not use ARP. Neighbor Solicitation and Neighbor Advertisement messages in ICMPv6 perform address resolution similar to ARP request and reply.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'DHCPv6 and DNS', false, 0),
      (q_id, 'ICMPv6 Neighbor Solicitation and Neighbor Advertisement', true, 1),
      (q_id, 'TCP SYN and SYN-ACK', false, 2),
      (q_id, 'IPv6 broadcast and ARP reply', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router receives an Ethernet frame whose destination MAC matches the router''s incoming interface, but the IP destination is on another network. What happens next?', 'The Layer 2 frame is local to the current link. The router de-encapsulates it, routes the IP packet, and re-encapsulates it for the next link.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The router forwards the original Layer 2 frame unchanged', false, 0),
      (q_id, 'The router removes the Layer 2 header/trailer, examines the IP destination, then builds a new frame', true, 1),
      (q_id, 'The router changes only the source IP address', false, 2),
      (q_id, 'The router broadcasts the frame', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which situation would require ARP to resolve the MAC address of the default gateway rather than the final destination host?', 'For a remote IPv4 destination, the host''s first-hop Ethernet destination is the local default gateway. If its MAC is not cached, ARP resolves the gateway address.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The final IPv4 destination is on the same subnet', false, 0),
      (q_id, 'The final IPv4 destination is on a remote network and the gateway MAC is not cached', true, 1),
      (q_id, 'The destination is a broadcast address', false, 2),
      (q_id, 'The switch has already learned the destination MAC', false, 3);
  end if;
  ---------------------------------------------------------------- module 7: signal-snake
  select id, title into m_id, m_title from modules where module_number = 7;
  if m_id is null then raise exception 'No module with module_number 7'; end if;
  if m_title not ilike '%Data Link Layer%' then
    raise notice 'Module 7 is titled "%" in the database (questions are for "Data Link Layer")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 7 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 7: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'signal-snake', 'Module 7 Final: Data Link Layer', 'Grow the signal through every level.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router receives an Ethernet frame and must send the IP packet over a serial link. Which Layer 2 behavior is correct?', 'Each link can use a different data link technology. The router removes the incoming Layer 2 framing and creates new Layer 2 framing appropriate for the outgoing link.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Keep the Ethernet frame and change only the IP destination', false, 0),
      (q_id, 'De-encapsulate the Ethernet frame and re-encapsulate the packet in a new frame for the next medium', true, 1),
      (q_id, 'Broadcast the Ethernet frame across the serial link', false, 2),
      (q_id, 'Remove the IP header before forwarding', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Why can multiple Layer 3 protocols such as IPv4 and IPv6 use the same Ethernet interface?', 'The LLC sublayer provides information identifying the network layer protocol, allowing multiple Layer 3 protocols to share the same interface and media.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The physical layer assigns them different MAC addresses', false, 0),
      (q_id, 'The LLC sublayer identifies which network layer protocol is being carried', true, 1),
      (q_id, 'CSMA/CD separates them', false, 2),
      (q_id, 'The router rewrites both into IPv4', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switched Ethernet link operates in full-duplex. Which statement best explains why CSMA/CD is not required on that link?', 'CSMA/CD is associated with contention on shared half-duplex media. Full-duplex links allow simultaneous transmission and reception.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Full-duplex disables MAC addressing', false, 0),
      (q_id, 'Both devices can transmit simultaneously without contending for a shared half-duplex medium', true, 1),
      (q_id, 'The switch converts frames into packets', false, 2),
      (q_id, 'Full-duplex prevents all physical errors', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network diagram shows cables and the physical location of switches, but no IP addressing information. What type of topology is primarily represented?', 'Physical topology describes the actual physical connections and locations of devices. Logical topology describes how frames move and how interfaces and addressing are related.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Logical topology', false, 0),
      (q_id, 'Physical topology', true, 1),
      (q_id, 'Routing topology', false, 2),
      (q_id, 'Transport topology', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Three branch offices connect to one central office, and branch A cannot communicate directly with branch B without passing through the central site. Which WAN topology is this?', 'Hub-and-spoke uses a central site to connect branches. Branch-to-branch traffic must pass through the central site.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Full mesh', false, 0),
      (q_id, 'Point-to-point', false, 1),
      (q_id, 'Hub and spoke', true, 2),
      (q_id, 'Ring', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A legacy Ethernet network uses a hub and two hosts transmit at exactly the same time. Which access method and condition best fit the module?', 'Legacy Ethernet hubs use shared half-duplex media. CSMA/CD detects collisions that occur when multiple devices transmit simultaneously.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'CSMA/CA and full-duplex', false, 0),
      (q_id, 'CSMA/CD and half-duplex', true, 1),
      (q_id, 'Controlled access and full-duplex', false, 2),
      (q_id, 'ARP and half-duplex', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Why is a duplex mismatch likely to cause poor performance?', 'If one interface uses full-duplex and the other uses half-duplex, the link can experience collisions, inefficiency, and latency.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'One side may transmit and receive simultaneously while the other expects one direction at a time', true, 0),
      (q_id, 'The devices will use different IP versions', false, 1),
      (q_id, 'The switch loses all MAC addresses permanently', false, 2),
      (q_id, 'The router cannot calculate a CRC', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A WLAN device cannot reliably detect collisions while transmitting. Which method does the module identify as the WLAN contention approach?', 'Wireless LANs use CSMA/CA. Instead of detecting collisions like CSMA/CD, the method attempts to avoid them by waiting before transmission.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'CSMA/CD', false, 0),
      (q_id, 'CSMA/CA', true, 1),
      (q_id, 'Token Ring', false, 2),
      (q_id, 'PPP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A frame reaches the receiving device with a CRC result that does not match the value in the FCS. What should happen?', 'The FCS uses CRC-based error detection. A mismatch indicates that the frame was altered or corrupted, so the receiving device drops it.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The frame should be accepted because the MAC address matches', false, 0),
      (q_id, 'The frame should be routed to the next network', false, 1),
      (q_id, 'The frame should be discarded because an error is detected', true, 2),
      (q_id, 'The IP source address should be changed', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network designer chooses a point-to-point serial link between two routers. Why is the media-access problem simpler than on a shared Ethernet LAN?', 'A point-to-point link has only two nodes sharing the circuit. The data link protocol does not need the same contention-management techniques used by shared media.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Only two nodes use the link, so frames can only travel between those two endpoints', true, 0),
      (q_id, 'Serial links do not use frames', false, 1),
      (q_id, 'Routers do not have Layer 2 addresses', false, 2),
      (q_id, 'The IP layer controls the physical medium directly', false, 3);
  end if;
  ---------------------------------------------------------------- module 8: router-racing
  select id, title into m_id, m_title from modules where module_number = 8;
  if m_id is null then raise exception 'No module with module_number 8'; end if;
  if m_title not ilike '%Basic Router Confi%' then
    raise notice 'Module 8 is titled "%" in the database (questions are for "Basic Router Configuration")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 8 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 8: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'router-racing', 'Module 8 Final: Basic Router Configuration', 'Race the campus track and stop at each router.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "track": "campus", "spacing": "medium", "traffic": "normal", "powerups": true, "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router interface has the correct IPv4 address but remains administratively down. Which command from the module is required to activate it?', 'The module states that no shutdown activates the router interface. The interface must also have a physical connection for the physical layer to become active.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'shutdown', false, 0),
      (q_id, 'enable secret', false, 1),
      (q_id, 'no shutdown', true, 2),
      (q_id, 'copy running-config startup-config', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator configures R1 and then the router loses power. Which configuration will disappear if it was never saved?', 'Changes are placed in running-config in RAM. They are lost after a restart unless copied to startup-config in NVRAM.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'startup-config in NVRAM', false, 0),
      (q_id, 'running-config in RAM', true, 1),
      (q_id, 'The IOS image', false, 2),
      (q_id, 'The router''s MAC address', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch is reachable from local hosts but cannot reply to an administrator located on another network. The SVI is correctly configured. Which missing setting is most likely responsible?', 'A Layer 2 switch needs a default gateway to send management traffic to a device on another network. The gateway is normally the local router interface.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'A second MAC address', false, 0),
      (q_id, 'The switch''s default gateway', true, 1),
      (q_id, 'An additional console password', false, 2),
      (q_id, 'A broadcast address', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator wants to verify whether configured router interfaces are both operational at Layer 1 and Layer 2. Which output is most useful according to the module?', 'The module states that configured and connected interfaces should show Status ''up'' and Protocol ''up'' in show ip interface brief.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'show running-config only', false, 0),
      (q_id, 'show ip interface brief showing Status up and Protocol up', true, 1),
      (q_id, 'show mac address-table', false, 2),
      (q_id, 'copy running-config startup-config', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'PC1 and PC2 are on the same IPv4 network. PC1 sends traffic directly to PC2. Which statement about the default gateway is correct?', 'A host uses its default gateway when it needs to reach another network. Hosts on the same local network can communicate directly through the local Layer 2 infrastructure.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'PC1 must always send the frame to the gateway first', false, 0),
      (q_id, 'The gateway is used only when the destination is on another network', true, 1),
      (q_id, 'The gateway changes the destination IP to PC2', false, 2),
      (q_id, 'The gateway is required for all Layer 2 communication', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router interface is configured with IPv4 and IPv6 addresses and no shutdown, but the cable is disconnected. What should you expect?', 'No shutdown activates the interface administratively, but the module notes that the interface must also be connected to another device for the physical layer to be active.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The interface must still show a fully active physical link', false, 0),
      (q_id, 'The configuration disappears', false, 1),
      (q_id, 'The physical layer cannot become active because the interface is not connected', true, 2),
      (q_id, 'The router automatically creates a static route', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Why is the command copy running-config startup-config important after configuring a router?', 'The command saves the current running configuration to startup-config in NVRAM, allowing it to survive a restart.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'It moves the active configuration from RAM to NVRAM so it survives restart', true, 0),
      (q_id, 'It changes the router''s IP address', false, 1),
      (q_id, 'It enables SSH automatically', false, 2),
      (q_id, 'It removes the running configuration', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router has G0/0/0 connected to 192.168.10.0/24 and G0/0/1 connected to 192.168.11.0/24. PC1 is on 192.168.10.0/24 and sends to PC3 on 192.168.11.0/24. Which interface is PC1''s default gateway?', 'The default gateway for a host is the router interface on the host''s local network. PC1 therefore uses G0/0/0.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'G0/0/1', false, 0),
      (q_id, 'G0/0/0', true, 1),
      (q_id, 'The switch SVI only', false, 2),
      (q_id, 'PC3''s interface', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which command sequence best secures the privileged EXEC mode while using the mechanism emphasized in the module?', 'The module specifically uses enable secret to secure privileged EXEC mode. It is the preferred mechanism shown in the router configuration steps.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'enable password then shutdown', false, 0),
      (q_id, 'enable secret followed by a password', true, 1),
      (q_id, 'line console 0 followed by hostname', false, 2),
      (q_id, 'banner motd followed by erase startup-config', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator configures a legal warning and several passwords but forgets service password-encryption. What is the purpose of the omitted command?', 'service password-encryption is used to encrypt plaintext passwords stored in the configuration, improving basic device-access security.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'It encrypts passwords stored in plaintext in the configuration', true, 0),
      (q_id, 'It enables the router interface', false, 1),
      (q_id, 'It saves the configuration to NVRAM', false, 2),
      (q_id, 'It creates a default route', false, 3);
  end if;
  ---------------------------------------------------------------- module 9: door-challenge
  select id, title into m_id, m_title from modules where module_number = 9;
  if m_id is null then raise exception 'No module with module_number 9'; end if;
  if m_title not ilike '%Ethernet Switching%' then
    raise notice 'Module 9 is titled "%" in the database (questions are for "Ethernet Switching")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 9 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 9: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'door-challenge', 'Module 9 Final: Ethernet Switching', 'Every room is a challenge: find the keycard, open the door.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch receives a frame from PC-A on port 3. The source MAC is not in the switch table, while the destination MAC is also unknown. What does the switch do?', 'The switch learns from the source MAC and incoming port. Because the destination is unknown, it floods the unicast frame out all ports except the incoming port.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Learn the source MAC on port 3 and flood the unknown unicast out all other ports', true, 0),
      (q_id, 'Learn the destination MAC on port 3 and send only to port 3', false, 1),
      (q_id, 'Drop the frame because the destination is unknown', false, 2),
      (q_id, 'Route the frame using the IP address', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch already knows that MAC address AA-AA-AA is on port 5. A frame destined for AA-AA-AA arrives on port 2. What is the expected forwarding action?', 'A known unicast destination lets the switch filter the frame and forward it only through the port associated with that MAC address.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Flood the frame to every port', false, 0),
      (q_id, 'Send the frame only out port 5', true, 1),
      (q_id, 'Drop the frame because source and destination ports differ', false, 2),
      (q_id, 'Send it to the router first', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A 62-byte Ethernet frame arrives at a switch. Based on the module''s standard Ethernet frame limits, what should the receiving station do?', 'The Ethernet frame minimum is 64 bytes, excluding the preamble. Frames smaller than 64 bytes are treated as invalid runt frames.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Accept it as a valid minimum-size frame', false, 0),
      (q_id, 'Discard it as a runt/collision fragment', true, 1),
      (q_id, 'Convert it to a jumbo frame', false, 2),
      (q_id, 'Add an IPv6 header', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An Ethernet frame has EtherType 0x86DD. What does that field indicate?', 'The module lists 0x800 for IPv4, 0x86DD for IPv6, and 0x806 for ARP.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The payload contains IPv4', false, 0),
      (q_id, 'The payload contains ARP', false, 1),
      (q_id, 'The payload contains IPv6', true, 2),
      (q_id, 'The frame is always broadcast', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A vendor is assigned OUI 00-60-2F. Which address follows the module''s vendor-assignment structure?', 'The first 6 hexadecimal digits are the vendor OUI, while the final 6 digits are assigned by the vendor as a unique value.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '00-60-2F-3A-07-BC', true, 0),
      (q_id, '3A-07-BC-00-60-2F', false, 1),
      (q_id, '00-60-2F-00-60-2F', false, 2),
      (q_id, 'FF-FF-FF-3A-07-BC', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch uses store-and-forward switching. A received frame has a CRC mismatch. What is the key advantage of this method in this situation?', 'Store-and-forward receives the entire frame and checks its CRC before forwarding, so corrupted frames can be discarded rather than propagated.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The switch can detect the error before forwarding the corrupted frame', true, 0),
      (q_id, 'The switch forwards it faster than cut-through', false, 1),
      (q_id, 'The switch ignores the FCS', false, 2),
      (q_id, 'The switch changes the destination IP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch is configured for cut-through fast-forward switching. What trade-off is being made?', 'Fast-forward begins forwarding as soon as it reads the destination MAC, reducing latency but allowing an erroneous frame to be forwarded.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Higher latency in exchange for perfect error checking', false, 0),
      (q_id, 'Lower latency, but a corrupted frame may be forwarded before the error is known', true, 1),
      (q_id, 'More buffering and higher error detection', false, 2),
      (q_id, 'Broadcast-only forwarding', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch uses port-based memory. One frame is waiting because its destination port is congested, while another frame could use an idle destination port. What problem can occur?', 'Port-based buffering ties frames to specific queues. A frame waiting for a busy destination can block other frames behind it.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The queued frame can delay other frames even when their destination ports are available', true, 0),
      (q_id, 'The switch automatically changes the IP addresses', false, 1),
      (q_id, 'The MAC table is erased', false, 2),
      (q_id, 'All ports become full-duplex automatically', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Two connected Ethernet interfaces are configured with different duplex settings. What is the likely result described in the module?', 'Both ends should use the same duplex mode. A full/half-duplex mismatch is a common performance problem on Ethernet links.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Improved performance because one side is faster', false, 0),
      (q_id, 'Duplex mismatch causing inefficiency, latency, and possible collisions', true, 1),
      (q_id, 'Automatic conversion to IPv6', false, 2),
      (q_id, 'The switch becomes a router', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A switch receives a broadcast Ethernet frame. Even if the destination MAC is not in the MAC table, why is flooding still expected?', 'Ethernet broadcasts use FF-FF-FF-FF-FF-FF and are flooded out all switch ports except the incoming port. Routers normally do not forward them.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Broadcast frames are intentionally delivered across the local Ethernet LAN', true, 0),
      (q_id, 'The switch must route broadcasts between all networks', false, 1),
      (q_id, 'Broadcast MAC addresses are learned as source addresses', false, 2),
      (q_id, 'The frame is treated as an unknown unicast', false, 3);
  end if;
  ---------------------------------------------------------------- module 10: firewall-defense
  select id, title into m_id, m_title from modules where module_number = 10;
  if m_id is null then raise exception 'No module with module_number 10'; end if;
  if m_title not ilike '%Network Layer%' then
    raise notice 'Module 10 is titled "%" in the database (questions are for "Network Layer")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 10 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 10: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'firewall-defense', 'Module 10 Final: Network Layer', 'Inspect the threats before they reach the wall.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"waves": 3, "difficulty": "normal", "threatSpeed": "slow"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router has routes 10.0.0.0/8, 10.1.0.0/16, and 10.1.1.0/24. A packet is destined for 10.1.1.50. Which route should the router prefer?', 'The router uses the longest matching route. /24 is more specific than /16 and /8, so 10.1.1.0/24 is selected.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '10.0.0.0/8', false, 0),
      (q_id, '10.1.0.0/16', false, 1),
      (q_id, '10.1.1.0/24', true, 2),
      (q_id, '0.0.0.0/0', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An IPv4 packet passes through three routers. If no NAT occurs, which addressing information normally remains unchanged from source to destination?', 'Layer 2 framing is rebuilt at every hop, but the IP source and destination normally remain the same end-to-end unless IPv4 NAT changes them.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The Ethernet source and destination MAC addresses', false, 0),
      (q_id, 'The IPv4 source and destination addresses', true, 1),
      (q_id, 'The outgoing interface MAC address', false, 2),
      (q_id, 'The Ethernet frame header', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An IPv4 packet begins with TTL 3. It is processed by two routers before reaching the destination host. What TTL value should reach the destination, assuming no other changes?', 'Each router decrements TTL by one. Starting at 3, two router hops reduce it to 1.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '0', false, 0),
      (q_id, '1', true, 1),
      (q_id, '2', false, 2),
      (q_id, '3', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router receives an IPv4 packet with TTL already decremented to zero. What action does the module associate with this condition?', 'When TTL reaches zero, the router discards the packet and sends an ICMP Time Exceeded message to the source.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Forward the packet normally', false, 0),
      (q_id, 'Discard the packet and send an ICMP Time Exceeded message', true, 1),
      (q_id, 'Increase TTL and forward it', false, 2),
      (q_id, 'Convert it to IPv6', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which IPv6 header field performs the function most closely corresponding to IPv4 TTL?', 'IPv6 uses Hop Limit in place of IPv4 TTL. Routers decrement it by one for each forwarded hop.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Flow Label', false, 0),
      (q_id, 'Payload Length', false, 1),
      (q_id, 'Hop Limit', true, 2),
      (q_id, 'Next Header', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Why does IPv6 improve router processing compared with IPv4 according to the module?', 'The IPv6 base header is fixed at 40 bytes and has no header checksum, so routers do not need to recalculate a checksum when Hop Limit changes.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'IPv6 removes all addressing', false, 0),
      (q_id, 'IPv6 uses a fixed 40-byte base header and does not include a header checksum', true, 1),
      (q_id, 'IPv6 requires NAT at every router', false, 2),
      (q_id, 'IPv6 fragments packets at every router', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A host needs to decide whether 192.168.20.40 is local or remote. In IPv4, which information does the host use for the decision?', 'The IPv4 host compares its own address and subnet mask with the destination IPv4 address to determine whether the destination is on the same network.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Only the destination MAC address', false, 0),
      (q_id, 'Its own IPv4 address and subnet mask together with the destination IPv4 address', true, 1),
      (q_id, 'Only the default gateway MAC', false, 2),
      (q_id, 'The TCP port number', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router has a directly connected interface configured with an IP address and activated. Which route entries can the router automatically create for that network?', 'The module states that an active configured interface creates a C route for the connected network and an L route for the local interface IP.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Only a default route', false, 0),
      (q_id, 'A connected route and a local interface route', true, 1),
      (q_id, 'Only an OSPF route', false, 2),
      (q_id, 'Only a static route', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network link has an MTU smaller than the IPv4 packet being forwarded. What may an IPv4 router do according to the module?', 'The module states that a router may fragment an IPv4 packet when forwarding it over a medium with a smaller MTU. It also notes that IPv6 packets cannot be fragmented by the router.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Fragment the IPv4 packet', true, 0),
      (q_id, 'Increase the MTU automatically', false, 1),
      (q_id, 'Change the packet into an Ethernet broadcast', false, 2),
      (q_id, 'Always discard it without processing', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network administrator wants routes to adapt automatically when a link fails. Which approach best fits the module?', 'Dynamic routing protocols automatically learn remote networks and can update routing information and select a new best path after topology changes.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Use only static routes', false, 0),
      (q_id, 'Use dynamic routing such as OSPF or EIGRP', true, 1),
      (q_id, 'Remove the routing table', false, 2),
      (q_id, 'Use ARP instead of routing', false, 3);
  end if;
  ---------------------------------------------------------------- module 11: packet-invaders
  select id, title into m_id, m_title from modules where module_number = 11;
  if m_id is null then raise exception 'No module with module_number 11'; end if;
  if m_title not ilike '%IPv4 Addressing%' then
    raise notice 'Module 11 is titled "%" in the database (questions are for "IPv4 Addressing")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 11 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 11: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'packet-invaders', 'Module 11 Final: IPv4 Addressing', 'Plant defenses and hold the lanes (Firewall Garden).',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network administrator has 192.168.10.0/24 and needs 4 equal-sized subnets. Which prefix should be used?', 'Borrowing 2 host bits creates 2² = 4 subnets. A /26 leaves 6 host bits, giving 64 addresses per subnet.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '/25', false, 0),
      (q_id, '/26', true, 1),
      (q_id, '/27', false, 2),
      (q_id, '/28', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A host is configured as 192.168.10.130/26. Which network does it belong to?', 'A /26 divides the last octet into blocks of 64: 0--63, 64--127, 128--191, and 192--255. Address .130 falls in 128--191.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '192.168.10.0/26', false, 0),
      (q_id, '192.168.10.64/26', false, 1),
      (q_id, '192.168.10.128/26', true, 2),
      (q_id, '192.168.10.192/26', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator borrows more host bits while subnetting an IPv4 network. What trade-off must be expected?', 'Borrowing host bits creates additional network bits, increasing the number of subnets but reducing the host bits available in each subnet.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'More subnets and more hosts per subnet', false, 0),
      (q_id, 'Fewer subnets and fewer hosts per subnet', false, 1),
      (q_id, 'More subnets and fewer hosts per subnet', true, 2),
      (q_id, 'Fewer subnets and more hosts per subnet', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A company needs four departments with very different host requirements. Which IPv4 technique is best for avoiding large amounts of unused address space?', 'VLSM allows subnets to use different masks. The source recommends satisfying the largest host requirement first, then continuing to smaller networks.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Limited broadcast', false, 0),
      (q_id, 'VLSM', true, 1),
      (q_id, 'Multicast', false, 2),
      (q_id, 'Loopback addressing', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which address could be assigned to an internal host without being globally routable on the Internet?', '172.16.0.0/12 is a private IPv4 range, so 172.20.5.10 is suitable for internal addressing and is not globally routable.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '8.8.8.8', false, 0),
      (q_id, '172.20.5.10', true, 1),
      (q_id, '224.0.0.5', false, 2),
      (q_id, '223.255.255.255', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router must send one packet to every host on 192.168.1.0/24. Which destination address represents that network''s directed broadcast?', 'A /24 leaves 8 host bits. Setting all host bits to 1 produces the directed broadcast address 192.168.1.255.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '192.168.1.0', false, 0),
      (q_id, '192.168.1.1', false, 1),
      (q_id, '192.168.1.254', false, 2),
      (q_id, '192.168.1.255', true, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A host needs to communicate with a selected group of subscribed hosts rather than every host on the network. Which transmission type fits this requirement?', 'Multicast sends one packet to a selected group of hosts that have subscribed to the multicast group. IPv4 multicast uses 224.0.0.0--239.255.255.255.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Unicast', false, 0),
      (q_id, 'Broadcast', false, 1),
      (q_id, 'Multicast', true, 2),
      (q_id, 'Loopback', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Two devices are on the same IPv4 network. Which condition must be true for their network portions to match?', 'The subnet mask separates network and host portions. Devices on the same network share the same network bits, while their host portions must remain unique.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'They must have identical host portions', false, 0),
      (q_id, 'They must use the same network bits identified by the subnet mask', true, 1),
      (q_id, 'They must have identical full IPv4 addresses', false, 2),
      (q_id, 'They must use different subnet masks', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An enterprise separates a large LAN into smaller subnets mainly to reduce excessive broadcast traffic. What networking benefit is being applied?', 'Subnetting creates smaller broadcast domains. Routers separate these domains, reducing the amount of broadcast traffic each group of hosts must process.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Larger broadcast domains', false, 0),
      (q_id, 'Network segmentation', true, 1),
      (q_id, 'Increased host-bit availability', false, 2),
      (q_id, 'Public address translation', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A public-facing DMZ has several networks with different host requirements. Why would VLSM be especially useful there?', 'The module notes that public IPv4 space in a DMZ is limited, so VLSM can create unequal subnet sizes and conserve addresses.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'It makes private addresses globally routable', false, 0),
      (q_id, 'It removes the need for subnet masks', false, 1),
      (q_id, 'It reduces wasted public IPv4 addresses by allowing different subnet sizes', true, 2),
      (q_id, 'It converts IPv4 addresses to IPv6 automatically', false, 3);
  end if;
  ---------------------------------------------------------------- module 12: packet-storm
  select id, title into m_id, m_title from modules where module_number = 12;
  if m_id is null then raise exception 'No module with module_number 12'; end if;
  if m_title not ilike '%IPv6 Addressing%' then
    raise notice 'Module 12 is titled "%" in the database (questions are for "IPv6 Addressing")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 12 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 12: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'packet-storm', 'Module 12 Final: IPv6 Addressing', 'Survive the malware storm.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Why was IPv6 introduced primarily from an addressing perspective?', 'The module identifies IPv4 address exhaustion as the main motivation for moving to IPv6, which uses a 128-bit address space.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'IPv4 could not use subnetting', false, 0),
      (q_id, 'IPv4 address space was becoming depleted', true, 1),
      (q_id, 'Ethernet could not support IPv4', false, 2),
      (q_id, 'IPv4 did not support private addresses', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which IPv6 address is written in the preferred full eight-hextet format?', 'IPv6 addresses are 128 bits and are represented as eight groups of four hexadecimal digits. Leading zeros may be omitted in the shortened form.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '2001:db8::1', false, 0),
      (q_id, '2001:0db8:0000:0001:0000:0000:0000:0001', true, 1),
      (q_id, '2001.0db8.0000.0001', false, 2),
      (q_id, '2001-0db8-0000-0001', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A device receives an IPv6 Router Advertisement containing a network prefix and prefix length, then creates its own interface ID. Which method is this?', 'With SLAAC, the router supplies prefix information through an RA, while the device creates its own interface ID using EUI-64 or a randomly generated 64-bit value.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'SLAAC', true, 0),
      (q_id, 'IPv4 DHCP', false, 1),
      (q_id, 'ARP', false, 2),
      (q_id, 'NAT', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A host sends an IPv6 Router Solicitation because it wants addressing information immediately. What should normally respond?', 'An RS requests addressing information from IPv6 routers. The router responds with an RA containing information such as the prefix and default gateway.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'An ARP reply', false, 0),
      (q_id, 'An ICMPv6 Router Advertisement', true, 1),
      (q_id, 'A DHCPv4 offer', false, 2),
      (q_id, 'An ICMPv4 echo reply', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'In an IPv6 network using stateful DHCPv6, a host receives its default gateway from which source?', 'The module specifically notes that the default gateway is obtained dynamically from the RA. Stateful DHCPv6 supplies the IPv6 address and other information.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'The DHCPv6 server', false, 0),
      (q_id, 'The RA message from the router', true, 1),
      (q_id, 'An ARP request', false, 2),
      (q_id, 'The DNS server', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network uses SLAAC with stateless DHCPv6. What is the best description of the division of work?', 'In this method, the RA provides the addressing guidance, while stateless DHCPv6 can provide additional information such as DNS addresses.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'DHCPv6 supplies the default gateway and the host supplies the prefix', false, 0),
      (q_id, 'RA supplies prefix/default-gateway information while DHCPv6 can supply additional information such as DNS', true, 1),
      (q_id, 'ARP supplies the IPv6 address while DHCPv6 supplies the MAC address', false, 2),
      (q_id, 'DHCPv6 supplies everything and RA is ignored', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which address represents the IPv6 all-nodes multicast group described in the module?', 'The module identifies ff02::1 as the all-nodes multicast group and ff02::2 as the all-routers multicast group.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'ff02::1', true, 0),
      (q_id, 'ff02::2', false, 1),
      (q_id, 'fe80::1', false, 2),
      (q_id, '2001:db8::1', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A /48 IPv6 global routing prefix is used with a typical 64-bit interface ID. How many bits remain for the subnet ID?', 'IPv6 addresses are 128 bits. With 48 bits for the global routing prefix and 64 bits for the interface ID, 16 bits remain for the subnet ID.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '8 bits', false, 0),
      (q_id, '16 bits', true, 1),
      (q_id, '32 bits', false, 2),
      (q_id, '48 bits', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'What is the practical result of a 16-bit IPv6 subnet ID field?', 'A 16-bit subnet ID provides 2^16 possible values, or 65,536 subnets.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Up to 256 subnets', false, 0),
      (q_id, 'Up to 1,024 subnets', false, 1),
      (q_id, 'Up to 65,536 subnets', true, 2),
      (q_id, 'Up to 4.3 billion subnets', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An administrator needs IPv6 address resolution for a neighbor. Which mechanism replaces ARP in IPv6?', 'IPv6 does not use ARP. Neighbor Discovery uses ICMPv6 messages for functions including address resolution, router discovery, and redirection.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'DHCPv6 only', false, 0),
      (q_id, 'ICMPv6 Neighbor Discovery', true, 1),
      (q_id, 'IPv4 broadcast', false, 2),
      (q_id, 'NAT', false, 3);
  end if;
  ---------------------------------------------------------------- module 13: ping-pong
  select id, title into m_id, m_title from modules where module_number = 13;
  if m_id is null then raise exception 'No module with module_number 13'; end if;
  if m_title not ilike '%Internet Control M%' then
    raise notice 'Module 13 is titled "%" in the database (questions are for "Internet Control Message Protocol (ICMP)")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 13 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 13: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'ping-pong', 'Module 13 Final: Internet Control Message Protocol (ICMP)', 'Out-rally the smart router.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A network device needs to report that a packet could not reach its destination. Which protocol is designed to provide this type of feedback?', 'ICMP supports IP by reporting errors such as unreachable destinations, timeouts, and other delivery problems.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'ICMP', true, 0),
      (q_id, 'TCP', false, 1),
      (q_id, 'FTP', false, 2),
      (q_id, 'ARP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician runs ping to test whether a destination is reachable. Which ICMP message pair is involved?', 'Ping uses ICMP echo-request and echo-reply messages to test connectivity and measure round-trip time.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Redirect and Time Exceeded', false, 0),
      (q_id, 'Echo Request and Echo Reply', true, 1),
      (q_id, 'Router Solicitation and Router Advertisement', false, 2),
      (q_id, 'Destination Unreachable and Redirect', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which ICMP type represents an Echo Request?', 'The module lists Type 8 as Echo Request and Type 0 as Echo Reply.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Type 0', false, 0),
      (q_id, 'Type 3', false, 1),
      (q_id, 'Type 8', true, 2),
      (q_id, 'Type 11', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A packet''s TTL expires while it is traveling through routers. Which ICMP message best explains the event?', 'ICMP Type 11 is Time Exceeded. The module identifies TTL expiration as one condition that can cause an ICMP message.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Echo Reply', false, 0),
      (q_id, 'Destination Unreachable', false, 1),
      (q_id, 'Redirect', false, 2),
      (q_id, 'Time Exceeded', true, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which ICMP message tells a host that a more appropriate route can be used through another gateway?', 'An ICMP Redirect informs a host that it should update its routing information because an alternate route is more appropriate.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Redirect', true, 0),
      (q_id, 'Echo Request', false, 1),
      (q_id, 'Parameter Problem', false, 2),
      (q_id, 'Timestamp Reply', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A router cannot deliver a packet because the destination host cannot be reached. Which ICMP category should the sender receive?', 'ICMP Destination Unreachable reports that a destination cannot be reached. The source document lists several codes under this type.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Destination Unreachable', true, 0),
      (q_id, 'Echo Reply', false, 1),
      (q_id, 'Timestamp', false, 2),
      (q_id, 'Router Advertisement', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which statement correctly describes how ICMP is carried?', 'The module states that ICMP is connectionless and that its messages are carried inside IP datagrams with an IP header followed by the ICMP header and payload.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'ICMP establishes a TCP session before sending messages', false, 0),
      (q_id, 'ICMP messages are encapsulated within IP datagrams', true, 1),
      (q_id, 'ICMP replaces the IP header', false, 2),
      (q_id, 'ICMP works only at the Ethernet layer', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A technician wants to see the routers between a source and destination rather than simply test end-to-end reachability. Which tool is the better choice?', 'Ping tests connectivity and round-trip time, while traceroute is used to determine the path packets take across routers.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Ping', false, 0),
      (q_id, 'Traceroute', true, 1),
      (q_id, 'Nslookup', false, 2),
      (q_id, 'Netstat', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which ICMP field provides additional information about the specific message type or error?', 'The ICMP Code field follows the Type field and provides additional information about the error or message type.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Code', true, 0),
      (q_id, 'Source MAC', false, 1),
      (q_id, 'Port', false, 2),
      (q_id, 'Window Size', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which ICMP field is used to help check the integrity of the ICMP message?', 'The module identifies the 16-bit checksum field as the field used to check the completeness/integrity of the ICMP message.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Type', false, 0),
      (q_id, 'Code', false, 1),
      (q_id, 'Checksum', true, 2),
      (q_id, 'Pointer', false, 3);
  end if;
  ---------------------------------------------------------------- module 14: packet-run
  select id, title into m_id, m_title from modules where module_number = 14;
  if m_id is null then raise exception 'No module with module_number 14'; end if;
  if m_title not ilike '%Transport Layer%' then
    raise notice 'Module 14 is titled "%" in the database (questions are for "Transport Layer")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 14 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 14: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'packet-run', 'Module 14 Final: Transport Layer', 'Carry the segments home: jump, duck and reach the routers.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A computer is running a browser, email client, and file-transfer application at the same time. Which transport-layer feature keeps their data directed to the correct applications?', 'The transport layer uses port numbers to identify target applications and keep multiple conversations separate.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'MAC addressing', false, 0),
      (q_id, 'Port numbers', true, 1),
      (q_id, 'IP prefixes', false, 2),
      (q_id, 'ICMP types', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A developer needs reliable, ordered delivery and flow control for an application. Which transport protocol best matches those requirements?', 'TCP provides reliable delivery, same-order delivery, session establishment, and flow control. UDP does not provide those reliability features.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'UDP', false, 0),
      (q_id, 'ICMP', false, 1),
      (q_id, 'TCP', true, 2),
      (q_id, 'ARP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A real-time application can tolerate some lost data but needs low overhead and does not want retransmission delays. Which protocol is generally the better fit?', 'UDP is connectionless and does not confirm successful delivery. The module notes that real-time voice and video usually use UDP because delays from retransmission can hurt the experience.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'TCP', false, 0),
      (q_id, 'UDP', true, 1),
      (q_id, 'FTP', false, 2),
      (q_id, 'ICMP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A client requests a web service using destination port 80 and source port 49152. What source and destination ports should normally appear in the server''s response?', 'The server response reverses the source and destination ports from the original request. The server''s service port becomes the response source port.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Source 49152, destination 80', false, 0),
      (q_id, 'Source 80, destination 49152', true, 1),
      (q_id, 'Source 80, destination 25', false, 2),
      (q_id, 'Source 49152, destination 25', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which port range is identified in the module as private/dynamic, commonly used for client source ports?', 'The module identifies 49,152--65,535 as private/dynamic or ephemeral ports, which operating systems commonly assign to clients.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, '0--1023', false, 0),
      (q_id, '1024--49151', false, 1),
      (q_id, '49152--65535', true, 2),
      (q_id, '65536--70000', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A TCP client starts a connection. Which sequence correctly represents the three-way handshake?', 'The client begins with SYN, the server responds with SYN and ACK, and the client completes the handshake with ACK.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'ACK → SYN → FIN', false, 0),
      (q_id, 'SYN → SYN/ACK → ACK', true, 1),
      (q_id, 'FIN → ACK → SYN', false, 2),
      (q_id, 'SYN → FIN → ACK', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'During TCP session termination, which control flag indicates that the sender has no more data to send?', 'FIN indicates that the sender has no more data for that one-way session. Each direction is closed with a FIN and ACK exchange.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'SYN', false, 0),
      (q_id, 'ACK', false, 1),
      (q_id, 'FIN', true, 2),
      (q_id, 'RST', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'TCP receives segments out of order. Which mechanism allows the receiving side to reconstruct the original data correctly?', 'TCP assigns sequence numbers to data bytes so the receiving process can reorder segments and reassemble the data correctly.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Sequence numbers', true, 0),
      (q_id, 'MAC addresses', false, 1),
      (q_id, 'DNS records', false, 2),
      (q_id, 'ICMP codes', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A receiving host has limited buffer space and needs the sender to slow down. Which TCP feature allows the receiver to communicate how much data it can accept?', 'TCP flow control uses the window size to indicate how many bytes the destination can receive and process before more acknowledgments are needed.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Window size', true, 0),
      (q_id, 'Destination MAC', false, 1),
      (q_id, 'TTL', false, 2),
      (q_id, 'DNS cache', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A DNS client sends a normal query to a DNS server, while two DNS servers need to exchange information. According to the module, which transport behavior is expected?', 'The module states that DNS uses UDP when clients send requests to a DNS server, while communication between two DNS servers uses TCP.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Both always use UDP', false, 0),
      (q_id, 'The client uses UDP, while server-to-server DNS communication uses TCP', true, 1),
      (q_id, 'The client uses TCP, while server-to-server uses UDP', false, 2),
      (q_id, 'Both always use TCP', false, 3);
  end if;
  ---------------------------------------------------------------- module 15: botnet-boss
  select id, title into m_id, m_title from modules where module_number = 15;
  if m_id is null then raise exception 'No module with module_number 15'; end if;
  if m_title not ilike '%Application Layer%' then
    raise notice 'Module 15 is titled "%" in the database (questions are for "Application Layer")', m_title;
  end if;
  select id into old_id from game_assessments where module_id = m_id;
  if old_id is not null and not replace_existing then
    raise notice 'Module 15 already has a game assessment (id %): skipped', old_id;
  else
    if old_id is not null then
      delete from game_sessions where assessment_id = old_id;   -- answers cascade
      delete from game_assessments where id = old_id;           -- questions, progress cascade
      raise notice 'Module 15: replaced game assessment %', old_id;
    end if;
    insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score, settings, published_at)
    values ('module', m_id, 'botnet-boss', 'Module 15 Final: Application Layer', 'The final boss: break the botnet.',
            'Answer the 10 questions as they come up while you play. Pass with 70% to complete the module.',
            'published', 70, '{"difficulty": "easy", "pacing": "normal", "moveSpeed": "normal"}'::jsonb, now())
    returning id into a_id;
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A web browser requests a page from a web server. Which application-layer protocol defines the request/response exchange?', 'HTTP is a request/response protocol used between web clients and web servers. Common request methods include GET, POST, and PUT.', 1, 0) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'HTTP', true, 0),
      (q_id, 'IMAP', false, 1),
      (q_id, 'DHCP', false, 2),
      (q_id, 'FTP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A browser needs a page securely over the Internet. What is the key difference between HTTP and HTTPS in the module?', 'HTTPS uses the same basic request/response process as HTTP, but the data stream is encrypted and the connection is authenticated.', 1, 1) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'HTTPS replaces DNS', false, 0),
      (q_id, 'HTTPS uses encryption and authentication while keeping the HTTP request/response model', true, 1),
      (q_id, 'HTTPS does not use client requests', false, 2),
      (q_id, 'HTTPS is used only for email', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A browser sends a GET request for index.html. What is the main purpose of GET?', 'The module describes GET as a client request for data, such as an HTML page requested from a web server.', 1, 2) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Upload form data', false, 0),
      (q_id, 'Request data such as an HTML page', true, 1),
      (q_id, 'Assign an IP address', false, 2),
      (q_id, 'Retrieve email from a mail server', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An organization wants users to access email while keeping the original messages stored on the mail server. Which protocol best matches this requirement?', 'IMAP downloads copies to the client while keeping the original messages on the server until they are deleted.', 1, 3) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'POP', false, 0),
      (q_id, 'IMAP', true, 1),
      (q_id, 'SMTP', false, 2),
      (q_id, 'TFTP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Which protocol is responsible for sending email from a client to a mail server and between mail servers?', 'SMTP is the application-layer protocol used to send mail. The module gives TCP port 25 as its well-known port.', 1, 4) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'POP', false, 0),
      (q_id, 'IMAP', false, 1),
      (q_id, 'SMTP', true, 2),
      (q_id, 'DNS', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A user wants email downloaded to a client and normally removed from the server. Which protocol fits that behavior?', 'POP retrieves mail by downloading it to the client and, by default, deleting it from the server.', 1, 5) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'IMAP', false, 0),
      (q_id, 'SMTP', false, 1),
      (q_id, 'POP', true, 2),
      (q_id, 'HTTPS', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A user enters a domain name instead of an IP address in a browser. Which service resolves the name to the numeric network address?', 'DNS matches resource names such as domain names with their numeric IP addresses, allowing users to work with recognizable names.', 1, 6) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'DHCP', false, 0),
      (q_id, 'DNS', true, 1),
      (q_id, 'FTP', false, 2),
      (q_id, 'SMTP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'A newly connected IPv4 host needs an address, subnet mask, and default gateway automatically. Which service is designed for this?', 'DHCPv4 automates the assignment of IPv4 addressing information, including the address, subnet mask, gateway, and other parameters.', 1, 7) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'DHCPv4', true, 0),
      (q_id, 'DNS', false, 1),
      (q_id, 'IMAP', false, 2),
      (q_id, 'ICMP', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'Two computers share files directly without a dedicated server. What model is being used?', 'In a P2P network, each peer can act as both a client and a server, allowing resources to be shared without a dedicated server.', 1, 8) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'Client/server only', false, 0),
      (q_id, 'Peer-to-peer', true, 1),
      (q_id, 'Hierarchical DNS', false, 2),
      (q_id, 'Store-and-forward email', false, 3);
    insert into game_questions (assessment_id, type, prompt, explanation, points, sort_order)
    values (a_id, 'multiple_choice', 'An FTP client needs to communicate with an FTP server. Which port is used for the FTP control connection in the module?', 'The module states that FTP uses TCP port 21 for control traffic and TCP port 20 for the actual data-transfer connection.', 1, 9) returning id into q_id;
    insert into game_question_choices (question_id, label, is_correct, sort_order) values
      (q_id, 'TCP 20', false, 0),
      (q_id, 'TCP 21', true, 1),
      (q_id, 'TCP 22', false, 2),
      (q_id, 'UDP 69', false, 3);
  end if;
end
$nq$;

commit;

-- Check afterwards:
--   select m.module_number, a.game, a.title, a.status, count(q.id) as questions
--   from game_assessments a join modules m on m.id = a.module_id
--   left join game_questions q on q.assessment_id = a.id and q.archived_at is null
--   where a.kind = 'module' group by 1, 2, 3, 4 order by 1;
