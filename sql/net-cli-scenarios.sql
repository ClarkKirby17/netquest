-- Net CLI scenario pools: 10 random scenarios for each of
--   NET CLI - Easy (7 objectives per run), NET CLI - Medium (11), NET CLI - Hard (20).
-- Each run picks a random scenario (never the same one twice in a row for a
-- student); the briefing in the terminal says what to configure.
--
-- Needs the app update that reads scenarios (deploy it first).
-- BACK UP THE DATABASE FIRST. Adds 3 columns (safe to re-run), then for each
-- of the three games: creates it if missing, otherwise clears its objectives
-- and its runs (students' points already earned stay) and refills it.
-- Other arcade games and module games are not touched. One transaction.

begin;

alter table game_cli_objectives add column if not exists variant smallint not null default 0;
alter table game_sessions       add column if not exists cli_variant smallint;
alter table game_assessments    add column if not exists cli_briefings jsonb;

do $nq$
declare a_id int;
begin
  ------------------------------------------------------------ NET CLI - Easy
  select id into a_id from game_assessments where kind = 'arcade' and game = 'net-cli' and title = 'NET CLI - Easy' order by id limit 1;
  if a_id is null then
    insert into game_assessments (kind, module_id, game, title, status, settings, published_at)
    values ('arcade', null, 'net-cli', 'NET CLI - Easy', 'published', '{}'::jsonb, now())
    returning id into a_id;
  else
    delete from game_sessions where assessment_id = a_id;
    delete from game_cli_objectives where assessment_id = a_id;
  end if;
  update game_assessments set
    description = 'Bring a new router online.',
    instructions = 'Bring a brand-new router online: name it, address one LAN port, describe it, switch it on and save. Every run gives you a different site, so read the briefing in the terminal.',
    cli_briefings = '["A new router just arrived for Lab A. Name it LAB-R1. Its LAN port is GigabitEthernet0/0: give it 192.168.10.1 255.255.255.0 (/24), describe it as LAN, switch it on, and save your work so it survives a reboot.","A new router just arrived for the clinic. Name it CLINIC-R1. Its LAN port is GigabitEthernet0/1: give it 192.168.50.1 255.255.255.0 (/24), describe it as RECEPTION, switch it on, and save your work so it survives a reboot.","A new router just arrived for the library. Name it LIBRARY-R1. Its LAN port is GigabitEthernet0/0: give it 172.16.5.1 255.255.255.0 (/24), describe it as STACKS, switch it on, and save your work so it survives a reboot.","A new router just arrived for the campus cafe. Name it CAFE-R1. Its LAN port is GigabitEthernet0/2: give it 10.10.10.1 255.255.255.0 (/24), describe it as GUEST-WIFI, switch it on, and save your work so it survives a reboot.","A new router just arrived for the high school. Name it SCHOOL-R1. Its LAN port is GigabitEthernet0/1: give it 192.168.100.1 255.255.255.128 (/25), describe it as CLASSROOMS, switch it on, and save your work so it survives a reboot.","A new router just arrived for the shop. Name it STORE-R1. Its LAN port is GigabitEthernet0/0: give it 172.20.1.1 255.255.255.192 (/26), describe it as POS, switch it on, and save your work so it survives a reboot.","A new router just arrived for the dormitory. Name it DORM-R1. Its LAN port is GigabitEthernet0/2: give it 10.0.50.1 255.255.255.0 (/24), describe it as DORM-LAN, switch it on, and save your work so it survives a reboot.","A new router just arrived for the gym. Name it GYM-R1. Its LAN port is GigabitEthernet0/0: give it 192.168.30.1 255.255.255.224 (/27), describe it as MEMBERS, switch it on, and save your work so it survives a reboot.","A new router just arrived for the hotel. Name it HOTEL-R1. Its LAN port is GigabitEthernet0/1: give it 172.31.10.1 255.255.255.0 (/24), describe it as LOBBY, switch it on, and save your work so it survives a reboot.","A new router just arrived for the farm office. Name it FARM-R1. Its LAN port is GigabitEthernet0/2: give it 10.200.0.1 255.255.255.240 (/28), describe it as SENSORS, switch it on, and save your work so it survives a reboot."]'::jsonb,
    status = 'published', passing_score = 70, max_attempts = 0, cooldown_minutes = 0,
    time_limit_seconds = 600, points_per_run = 50, updated_at = now()
  where id = a_id;
  insert into game_cli_objectives (assessment_id, variant, kind, iface, value, value2, sort_order) values
    (a_id, 0, 'reach_priv', null, null, null, 1),
    (a_id, 0, 'reach_conf', null, null, null, 2),
    (a_id, 0, 'saved', null, null, null, 99),
    (a_id, 1, 'hostname', null, 'LAB-R1', null, 10),
    (a_id, 1, 'interface_ip', 'GigabitEthernet0/0', '192.168.10.1', '255.255.255.0', 11),
    (a_id, 1, 'interface_desc', 'GigabitEthernet0/0', 'LAN', null, 12),
    (a_id, 1, 'interface_up', 'GigabitEthernet0/0', null, null, 13),
    (a_id, 2, 'hostname', null, 'CLINIC-R1', null, 10),
    (a_id, 2, 'interface_ip', 'GigabitEthernet0/1', '192.168.50.1', '255.255.255.0', 11),
    (a_id, 2, 'interface_desc', 'GigabitEthernet0/1', 'RECEPTION', null, 12),
    (a_id, 2, 'interface_up', 'GigabitEthernet0/1', null, null, 13),
    (a_id, 3, 'hostname', null, 'LIBRARY-R1', null, 10),
    (a_id, 3, 'interface_ip', 'GigabitEthernet0/0', '172.16.5.1', '255.255.255.0', 11),
    (a_id, 3, 'interface_desc', 'GigabitEthernet0/0', 'STACKS', null, 12),
    (a_id, 3, 'interface_up', 'GigabitEthernet0/0', null, null, 13),
    (a_id, 4, 'hostname', null, 'CAFE-R1', null, 10),
    (a_id, 4, 'interface_ip', 'GigabitEthernet0/2', '10.10.10.1', '255.255.255.0', 11),
    (a_id, 4, 'interface_desc', 'GigabitEthernet0/2', 'GUEST-WIFI', null, 12),
    (a_id, 4, 'interface_up', 'GigabitEthernet0/2', null, null, 13),
    (a_id, 5, 'hostname', null, 'SCHOOL-R1', null, 10),
    (a_id, 5, 'interface_ip', 'GigabitEthernet0/1', '192.168.100.1', '255.255.255.128', 11),
    (a_id, 5, 'interface_desc', 'GigabitEthernet0/1', 'CLASSROOMS', null, 12),
    (a_id, 5, 'interface_up', 'GigabitEthernet0/1', null, null, 13),
    (a_id, 6, 'hostname', null, 'STORE-R1', null, 10),
    (a_id, 6, 'interface_ip', 'GigabitEthernet0/0', '172.20.1.1', '255.255.255.192', 11),
    (a_id, 6, 'interface_desc', 'GigabitEthernet0/0', 'POS', null, 12),
    (a_id, 6, 'interface_up', 'GigabitEthernet0/0', null, null, 13),
    (a_id, 7, 'hostname', null, 'DORM-R1', null, 10),
    (a_id, 7, 'interface_ip', 'GigabitEthernet0/2', '10.0.50.1', '255.255.255.0', 11),
    (a_id, 7, 'interface_desc', 'GigabitEthernet0/2', 'DORM-LAN', null, 12),
    (a_id, 7, 'interface_up', 'GigabitEthernet0/2', null, null, 13),
    (a_id, 8, 'hostname', null, 'GYM-R1', null, 10),
    (a_id, 8, 'interface_ip', 'GigabitEthernet0/0', '192.168.30.1', '255.255.255.224', 11),
    (a_id, 8, 'interface_desc', 'GigabitEthernet0/0', 'MEMBERS', null, 12),
    (a_id, 8, 'interface_up', 'GigabitEthernet0/0', null, null, 13),
    (a_id, 9, 'hostname', null, 'HOTEL-R1', null, 10),
    (a_id, 9, 'interface_ip', 'GigabitEthernet0/1', '172.31.10.1', '255.255.255.0', 11),
    (a_id, 9, 'interface_desc', 'GigabitEthernet0/1', 'LOBBY', null, 12),
    (a_id, 9, 'interface_up', 'GigabitEthernet0/1', null, null, 13),
    (a_id, 10, 'hostname', null, 'FARM-R1', null, 10),
    (a_id, 10, 'interface_ip', 'GigabitEthernet0/2', '10.200.0.1', '255.255.255.240', 11),
    (a_id, 10, 'interface_desc', 'GigabitEthernet0/2', 'SENSORS', null, 12),
    (a_id, 10, 'interface_up', 'GigabitEthernet0/2', null, null, 13);

  ------------------------------------------------------------ NET CLI - Medium
  select id into a_id from game_assessments where kind = 'arcade' and game = 'net-cli' and title = 'NET CLI - Medium' order by id limit 1;
  if a_id is null then
    insert into game_assessments (kind, module_id, game, title, status, settings, published_at)
    values ('arcade', null, 'net-cli', 'NET CLI - Medium', 'published', '{}'::jsonb, now())
    returning id into a_id;
  else
    delete from game_sessions where assessment_id = a_id;
    delete from game_cli_objectives where assessment_id = a_id;
  end if;
  update game_assessments set
    description = 'Set up a site router: LAN, WAN, remote access, DHCP and a default route.',
    instructions = 'Set up a site router: LAN and WAN ports, secure remote access, a login banner, DHCP for the LAN and a default route to the ISP. Every run gives you a different site, so read the briefing in the terminal.',
    cli_briefings = '["Set up the router for the branch office. Name it BRANCH-R1. LAN: GigabitEthernet0/0 = 192.168.20.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.0.0.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password cisco123 and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named BRANCH-LAN, send all other traffic to the ISP with a default route via 10.0.0.2, and save.","Set up the router for the north campus. Name it NORTH-R1. LAN: GigabitEthernet0/1 = 192.168.60.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/0 = 10.1.1.2 255.255.255.252 (/30), switched on. Secure remote access with the VTY password N0rthPass and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named NORTH-POOL, send all other traffic to the ISP with a default route via 10.1.1.1, and save.","Set up the router for the warehouse. Name it WH-R1. LAN: GigabitEthernet0/0 = 172.16.40.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.20.0.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Wh2026 and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named WH-SCANNERS, send all other traffic to the ISP with a default route via 10.20.0.2, and save.","Set up the router for the clinic annex. Name it ANNEX-R1. LAN: GigabitEthernet0/1 = 192.168.80.1 255.255.255.128 (/25), switched on. WAN link to the ISP: GigabitEthernet0/0 = 172.30.0.5 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Annex!9 and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named ANNEX-PCS, send all other traffic to the ISP with a default route via 172.30.0.6, and save.","Set up the router for the sales office. Name it SALES-R1. LAN: GigabitEthernet0/0 = 10.50.0.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 192.0.2.9 255.255.255.252 (/30), switched on. Secure remote access with the VTY password S4lesVTY and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named SALES, send all other traffic to the ISP with a default route via 192.0.2.10, and save.","Set up the router for the city hall. Name it CITY-R1. LAN: GigabitEthernet0/1 = 172.18.0.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/0 = 198.51.100.13 255.255.255.252 (/30), switched on. Secure remote access with the VTY password C1tyHall and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named CITY-STAFF, send all other traffic to the ISP with a default route via 198.51.100.14, and save.","Set up the router for the research lab. Name it LAB2-R1. LAN: GigabitEthernet0/0 = 192.168.150.1 255.255.255.192 (/26), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.99.0.2 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Res3arch and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named LAB-DEVICES, send all other traffic to the ISP with a default route via 10.99.0.1, and save.","Set up the router for the retail kiosk. Name it KIOSK-R1. LAN: GigabitEthernet0/1 = 192.168.5.1 255.255.255.224 (/27), switched on. WAN link to the ISP: GigabitEthernet0/0 = 203.0.113.17 255.255.255.252 (/30), switched on. Secure remote access with the VTY password K1osk and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named KIOSK, send all other traffic to the ISP with a default route via 203.0.113.18, and save.","Set up the router for the training center. Name it TRAIN-R1. LAN: GigabitEthernet0/0 = 172.22.8.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.8.8.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Tr4inMe and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named TRAINEES, send all other traffic to the ISP with a default route via 10.8.8.2, and save.","Set up the router for the port office. Name it PORT-R1. LAN: GigabitEthernet0/1 = 10.70.1.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/0 = 100.64.0.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password P0rtSide and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named PORT-LAN, send all other traffic to the ISP with a default route via 100.64.0.2, and save."]'::jsonb,
    status = 'published', passing_score = 70, max_attempts = 0, cooldown_minutes = 0,
    time_limit_seconds = 900, points_per_run = 75, updated_at = now()
  where id = a_id;
  insert into game_cli_objectives (assessment_id, variant, kind, iface, value, value2, sort_order) values
    (a_id, 0, 'vty_login', null, null, null, 30),
    (a_id, 0, 'banner', null, null, null, 31),
    (a_id, 0, 'saved', null, null, null, 99),
    (a_id, 1, 'hostname', null, 'BRANCH-R1', null, 10),
    (a_id, 1, 'interface_ip', 'GigabitEthernet0/0', '192.168.20.1', '255.255.255.0', 11),
    (a_id, 1, 'interface_up', 'GigabitEthernet0/0', null, null, 12),
    (a_id, 1, 'interface_ip', 'GigabitEthernet0/1', '10.0.0.1', '255.255.255.252', 13),
    (a_id, 1, 'interface_up', 'GigabitEthernet0/1', null, null, 14),
    (a_id, 1, 'vty_password', null, 'cisco123', null, 20),
    (a_id, 1, 'dhcp_pool', null, 'BRANCH-LAN', null, 40),
    (a_id, 1, 'static_route', null, '0.0.0.0 0.0.0.0', '10.0.0.2', 41),
    (a_id, 2, 'hostname', null, 'NORTH-R1', null, 10),
    (a_id, 2, 'interface_ip', 'GigabitEthernet0/1', '192.168.60.1', '255.255.255.0', 11),
    (a_id, 2, 'interface_up', 'GigabitEthernet0/1', null, null, 12),
    (a_id, 2, 'interface_ip', 'GigabitEthernet0/0', '10.1.1.2', '255.255.255.252', 13),
    (a_id, 2, 'interface_up', 'GigabitEthernet0/0', null, null, 14),
    (a_id, 2, 'vty_password', null, 'N0rthPass', null, 20),
    (a_id, 2, 'dhcp_pool', null, 'NORTH-POOL', null, 40),
    (a_id, 2, 'static_route', null, '0.0.0.0 0.0.0.0', '10.1.1.1', 41),
    (a_id, 3, 'hostname', null, 'WH-R1', null, 10),
    (a_id, 3, 'interface_ip', 'GigabitEthernet0/0', '172.16.40.1', '255.255.255.0', 11),
    (a_id, 3, 'interface_up', 'GigabitEthernet0/0', null, null, 12),
    (a_id, 3, 'interface_ip', 'GigabitEthernet0/1', '10.20.0.1', '255.255.255.252', 13),
    (a_id, 3, 'interface_up', 'GigabitEthernet0/1', null, null, 14),
    (a_id, 3, 'vty_password', null, 'Wh2026', null, 20),
    (a_id, 3, 'dhcp_pool', null, 'WH-SCANNERS', null, 40),
    (a_id, 3, 'static_route', null, '0.0.0.0 0.0.0.0', '10.20.0.2', 41),
    (a_id, 4, 'hostname', null, 'ANNEX-R1', null, 10),
    (a_id, 4, 'interface_ip', 'GigabitEthernet0/1', '192.168.80.1', '255.255.255.128', 11),
    (a_id, 4, 'interface_up', 'GigabitEthernet0/1', null, null, 12),
    (a_id, 4, 'interface_ip', 'GigabitEthernet0/0', '172.30.0.5', '255.255.255.252', 13),
    (a_id, 4, 'interface_up', 'GigabitEthernet0/0', null, null, 14),
    (a_id, 4, 'vty_password', null, 'Annex!9', null, 20),
    (a_id, 4, 'dhcp_pool', null, 'ANNEX-PCS', null, 40),
    (a_id, 4, 'static_route', null, '0.0.0.0 0.0.0.0', '172.30.0.6', 41),
    (a_id, 5, 'hostname', null, 'SALES-R1', null, 10),
    (a_id, 5, 'interface_ip', 'GigabitEthernet0/0', '10.50.0.1', '255.255.255.0', 11),
    (a_id, 5, 'interface_up', 'GigabitEthernet0/0', null, null, 12),
    (a_id, 5, 'interface_ip', 'GigabitEthernet0/1', '192.0.2.9', '255.255.255.252', 13),
    (a_id, 5, 'interface_up', 'GigabitEthernet0/1', null, null, 14),
    (a_id, 5, 'vty_password', null, 'S4lesVTY', null, 20),
    (a_id, 5, 'dhcp_pool', null, 'SALES', null, 40),
    (a_id, 5, 'static_route', null, '0.0.0.0 0.0.0.0', '192.0.2.10', 41),
    (a_id, 6, 'hostname', null, 'CITY-R1', null, 10),
    (a_id, 6, 'interface_ip', 'GigabitEthernet0/1', '172.18.0.1', '255.255.255.0', 11),
    (a_id, 6, 'interface_up', 'GigabitEthernet0/1', null, null, 12),
    (a_id, 6, 'interface_ip', 'GigabitEthernet0/0', '198.51.100.13', '255.255.255.252', 13),
    (a_id, 6, 'interface_up', 'GigabitEthernet0/0', null, null, 14),
    (a_id, 6, 'vty_password', null, 'C1tyHall', null, 20),
    (a_id, 6, 'dhcp_pool', null, 'CITY-STAFF', null, 40),
    (a_id, 6, 'static_route', null, '0.0.0.0 0.0.0.0', '198.51.100.14', 41),
    (a_id, 7, 'hostname', null, 'LAB2-R1', null, 10),
    (a_id, 7, 'interface_ip', 'GigabitEthernet0/0', '192.168.150.1', '255.255.255.192', 11),
    (a_id, 7, 'interface_up', 'GigabitEthernet0/0', null, null, 12),
    (a_id, 7, 'interface_ip', 'GigabitEthernet0/1', '10.99.0.2', '255.255.255.252', 13),
    (a_id, 7, 'interface_up', 'GigabitEthernet0/1', null, null, 14),
    (a_id, 7, 'vty_password', null, 'Res3arch', null, 20),
    (a_id, 7, 'dhcp_pool', null, 'LAB-DEVICES', null, 40),
    (a_id, 7, 'static_route', null, '0.0.0.0 0.0.0.0', '10.99.0.1', 41),
    (a_id, 8, 'hostname', null, 'KIOSK-R1', null, 10),
    (a_id, 8, 'interface_ip', 'GigabitEthernet0/1', '192.168.5.1', '255.255.255.224', 11),
    (a_id, 8, 'interface_up', 'GigabitEthernet0/1', null, null, 12),
    (a_id, 8, 'interface_ip', 'GigabitEthernet0/0', '203.0.113.17', '255.255.255.252', 13),
    (a_id, 8, 'interface_up', 'GigabitEthernet0/0', null, null, 14),
    (a_id, 8, 'vty_password', null, 'K1osk', null, 20),
    (a_id, 8, 'dhcp_pool', null, 'KIOSK', null, 40),
    (a_id, 8, 'static_route', null, '0.0.0.0 0.0.0.0', '203.0.113.18', 41),
    (a_id, 9, 'hostname', null, 'TRAIN-R1', null, 10),
    (a_id, 9, 'interface_ip', 'GigabitEthernet0/0', '172.22.8.1', '255.255.255.0', 11),
    (a_id, 9, 'interface_up', 'GigabitEthernet0/0', null, null, 12),
    (a_id, 9, 'interface_ip', 'GigabitEthernet0/1', '10.8.8.1', '255.255.255.252', 13),
    (a_id, 9, 'interface_up', 'GigabitEthernet0/1', null, null, 14),
    (a_id, 9, 'vty_password', null, 'Tr4inMe', null, 20),
    (a_id, 9, 'dhcp_pool', null, 'TRAINEES', null, 40),
    (a_id, 9, 'static_route', null, '0.0.0.0 0.0.0.0', '10.8.8.2', 41),
    (a_id, 10, 'hostname', null, 'PORT-R1', null, 10),
    (a_id, 10, 'interface_ip', 'GigabitEthernet0/1', '10.70.1.1', '255.255.255.0', 11),
    (a_id, 10, 'interface_up', 'GigabitEthernet0/1', null, null, 12),
    (a_id, 10, 'interface_ip', 'GigabitEthernet0/0', '100.64.0.1', '255.255.255.252', 13),
    (a_id, 10, 'interface_up', 'GigabitEthernet0/0', null, null, 14),
    (a_id, 10, 'vty_password', null, 'P0rtSide', null, 20),
    (a_id, 10, 'dhcp_pool', null, 'PORT-LAN', null, 40),
    (a_id, 10, 'static_route', null, '0.0.0.0 0.0.0.0', '100.64.0.2', 41);

  ------------------------------------------------------------ NET CLI - Hard
  select id into a_id from game_assessments where kind = 'arcade' and game = 'net-cli' and title = 'NET CLI - Hard' order by id limit 1;
  if a_id is null then
    insert into game_assessments (kind, module_id, game, title, status, settings, published_at)
    values ('arcade', null, 'net-cli', 'NET CLI - Hard', 'published', '{}'::jsonb, now())
    returning id into a_id;
  else
    delete from game_sessions where assessment_id = a_id;
    delete from game_cli_objectives where assessment_id = a_id;
  end if;
  update game_assessments set
    description = 'VLANs, router-on-a-stick, NAT and a default route.',
    instructions = 'Build a site''s edge: two VLANs with trunk and access ports, router-on-a-stick sub-interfaces, an ISP link with a default route, IP routing, NAT overload and DHCP. Every run gives you a different site, so read the briefing in the terminal.',
    cli_briefings = '["Build the edge for HQ. Name the device HQ-R1. Create VLAN 10 (Staff) and VLAN 20 (Guests). Switch ports: FastEthernet0/1 is the trunk to the router, FastEthernet0/2 is an access port in VLAN 10, FastEthernet0/3 an access port in VLAN 20. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .10 uses dot1q 10 with 192.168.10.1/24, sub-interface .20 uses dot1q 20 with 192.168.20.1/24. ISP link: GigabitEthernet0/1 = 203.0.113.2/30, switched on, with a default route via 203.0.113.1. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 10 a DHCP pool named STAFF, and save.","Build the edge for the hospital. Name the device HOSP-R1. Create VLAN 30 (Nurses) and VLAN 40 (Visitors). Switch ports: FastEthernet0/4 is the trunk to the router, FastEthernet0/1 is an access port in VLAN 30, FastEthernet0/2 an access port in VLAN 40. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .30 uses dot1q 30 with 10.30.0.1/24, sub-interface .40 uses dot1q 40 with 10.40.0.1/24. ISP link: GigabitEthernet0/0 = 198.51.100.2/30, switched on, with a default route via 198.51.100.1. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 30 a DHCP pool named NURSES, and save.","Build the edge for the university. Name the device UNI-R1. Create VLAN 100 (Faculty) and VLAN 200 (Students). Switch ports: FastEthernet0/2 is the trunk to the router, FastEthernet0/3 is an access port in VLAN 100, FastEthernet0/4 an access port in VLAN 200. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .100 uses dot1q 100 with 172.16.100.1/24, sub-interface .200 uses dot1q 200 with 172.16.200.1/24. ISP link: GigabitEthernet0/1 = 192.0.2.6/30, switched on, with a default route via 192.0.2.5. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 100 a DHCP pool named FACULTY, and save.","Build the edge for the bank branch. Name the device BANK-R1. Create VLAN 11 (Tellers) and VLAN 99 (ATM). Switch ports: FastEthernet0/3 is the trunk to the router, FastEthernet0/1 is an access port in VLAN 11, FastEthernet0/4 an access port in VLAN 99. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .11 uses dot1q 11 with 192.168.11.1/24, sub-interface .99 uses dot1q 99 with 192.168.99.1/24. ISP link: GigabitEthernet0/0 = 203.0.113.10/30, switched on, with a default route via 203.0.113.9. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 11 a DHCP pool named TELLERS, and save.","Build the edge for the factory. Name the device FAB-R1. Create VLAN 50 (Office) and VLAN 60 (Machines). Switch ports: FastEthernet0/1 is the trunk to the router, FastEthernet0/3 is an access port in VLAN 50, FastEthernet0/2 an access port in VLAN 60. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .50 uses dot1q 50 with 10.50.1.1/24, sub-interface .60 uses dot1q 60 with 10.60.1.1/24. ISP link: GigabitEthernet0/1 = 100.64.10.2/30, switched on, with a default route via 100.64.10.1. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 50 a DHCP pool named OFFICE, and save.","Build the edge for the airport. Name the device AIR-R1. Create VLAN 70 (Crew) and VLAN 80 (Kiosks). Switch ports: FastEthernet0/4 is the trunk to the router, FastEthernet0/2 is an access port in VLAN 70, FastEthernet0/3 an access port in VLAN 80. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .70 uses dot1q 70 with 172.17.70.1/24, sub-interface .80 uses dot1q 80 with 172.17.80.1/24. ISP link: GigabitEthernet0/0 = 198.51.100.18/30, switched on, with a default route via 198.51.100.17. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 70 a DHCP pool named CREW, and save.","Build the edge for the call center. Name the device CALL-R1. Create VLAN 15 (Agents) and VLAN 25 (Voice). Switch ports: FastEthernet0/2 is the trunk to the router, FastEthernet0/1 is an access port in VLAN 15, FastEthernet0/3 an access port in VLAN 25. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .15 uses dot1q 15 with 192.168.15.1/24, sub-interface .25 uses dot1q 25 with 192.168.25.1/24. ISP link: GigabitEthernet0/1 = 192.0.2.14/30, switched on, with a default route via 192.0.2.13. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 15 a DHCP pool named AGENTS, and save.","Build the edge for the newsroom. Name the device NEWS-R1. Create VLAN 110 (Editors) and VLAN 120 (Studio). Switch ports: FastEthernet0/3 is the trunk to the router, FastEthernet0/4 is an access port in VLAN 110, FastEthernet0/1 an access port in VLAN 120. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .110 uses dot1q 110 with 10.110.0.1/24, sub-interface .120 uses dot1q 120 with 10.120.0.1/24. ISP link: GigabitEthernet0/0 = 203.0.113.22/30, switched on, with a default route via 203.0.113.21. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 110 a DHCP pool named EDITORS, and save.","Build the edge for the hotel. Name the device HOTEL-HQ. Create VLAN 5 (Admin) and VLAN 6 (Rooms). Switch ports: FastEthernet0/1 is the trunk to the router, FastEthernet0/4 is an access port in VLAN 5, FastEthernet0/2 an access port in VLAN 6. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .5 uses dot1q 5 with 172.20.5.1/24, sub-interface .6 uses dot1q 6 with 172.20.6.1/24. ISP link: GigabitEthernet0/1 = 100.64.20.6/30, switched on, with a default route via 100.64.20.5. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 5 a DHCP pool named ADMIN, and save.","Build the edge for the stadium. Name the device ARENA-R1. Create VLAN 300 (Security) and VLAN 301 (Vendors). Switch ports: FastEthernet0/4 is the trunk to the router, FastEthernet0/3 is an access port in VLAN 300, FastEthernet0/1 an access port in VLAN 301. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .300 uses dot1q 300 with 10.3.0.1/24, sub-interface .301 uses dot1q 301 with 10.3.1.1/24. ISP link: GigabitEthernet0/0 = 198.51.100.26/30, switched on, with a default route via 198.51.100.25. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 300 a DHCP pool named SECURITY, and save."]'::jsonb,
    status = 'published', passing_score = 70, max_attempts = 0, cooldown_minutes = 0,
    time_limit_seconds = 1200, points_per_run = 100, updated_at = now()
  where id = a_id;
  insert into game_cli_objectives (assessment_id, variant, kind, iface, value, value2, sort_order) values
    (a_id, 0, 'ip_routing', null, null, null, 60),
    (a_id, 0, 'nat_overload', null, null, null, 61),
    (a_id, 0, 'saved', null, null, null, 99),
    (a_id, 1, 'hostname', null, 'HQ-R1', null, 10),
    (a_id, 1, 'vlan_create', null, '10', null, 11),
    (a_id, 1, 'vlan_create', null, '20', null, 12),
    (a_id, 1, 'trunk_port', 'FastEthernet0/1', null, null, 13),
    (a_id, 1, 'access_port', 'FastEthernet0/2', null, null, 14),
    (a_id, 1, 'vlan_assign', 'FastEthernet0/2', '10', null, 15),
    (a_id, 1, 'access_port', 'FastEthernet0/3', null, null, 16),
    (a_id, 1, 'vlan_assign', 'FastEthernet0/3', '20', null, 17),
    (a_id, 1, 'interface_up', 'GigabitEthernet0/0', null, null, 20),
    (a_id, 1, 'router_trunk', 'GigabitEthernet0/0.10', '10', null, 21),
    (a_id, 1, 'interface_ip', 'GigabitEthernet0/0.10', '192.168.10.1', '255.255.255.0', 22),
    (a_id, 1, 'router_trunk', 'GigabitEthernet0/0.20', '20', null, 23),
    (a_id, 1, 'interface_ip', 'GigabitEthernet0/0.20', '192.168.20.1', '255.255.255.0', 24),
    (a_id, 1, 'interface_ip', 'GigabitEthernet0/1', '203.0.113.2', '255.255.255.252', 30),
    (a_id, 1, 'interface_up', 'GigabitEthernet0/1', null, null, 31),
    (a_id, 1, 'static_route', null, '0.0.0.0 0.0.0.0', '203.0.113.1', 32),
    (a_id, 1, 'dhcp_pool', null, 'STAFF', null, 62),
    (a_id, 2, 'hostname', null, 'HOSP-R1', null, 10),
    (a_id, 2, 'vlan_create', null, '30', null, 11),
    (a_id, 2, 'vlan_create', null, '40', null, 12),
    (a_id, 2, 'trunk_port', 'FastEthernet0/4', null, null, 13),
    (a_id, 2, 'access_port', 'FastEthernet0/1', null, null, 14),
    (a_id, 2, 'vlan_assign', 'FastEthernet0/1', '30', null, 15),
    (a_id, 2, 'access_port', 'FastEthernet0/2', null, null, 16),
    (a_id, 2, 'vlan_assign', 'FastEthernet0/2', '40', null, 17),
    (a_id, 2, 'interface_up', 'GigabitEthernet0/1', null, null, 20),
    (a_id, 2, 'router_trunk', 'GigabitEthernet0/1.30', '30', null, 21),
    (a_id, 2, 'interface_ip', 'GigabitEthernet0/1.30', '10.30.0.1', '255.255.255.0', 22),
    (a_id, 2, 'router_trunk', 'GigabitEthernet0/1.40', '40', null, 23),
    (a_id, 2, 'interface_ip', 'GigabitEthernet0/1.40', '10.40.0.1', '255.255.255.0', 24),
    (a_id, 2, 'interface_ip', 'GigabitEthernet0/0', '198.51.100.2', '255.255.255.252', 30),
    (a_id, 2, 'interface_up', 'GigabitEthernet0/0', null, null, 31),
    (a_id, 2, 'static_route', null, '0.0.0.0 0.0.0.0', '198.51.100.1', 32),
    (a_id, 2, 'dhcp_pool', null, 'NURSES', null, 62),
    (a_id, 3, 'hostname', null, 'UNI-R1', null, 10),
    (a_id, 3, 'vlan_create', null, '100', null, 11),
    (a_id, 3, 'vlan_create', null, '200', null, 12),
    (a_id, 3, 'trunk_port', 'FastEthernet0/2', null, null, 13),
    (a_id, 3, 'access_port', 'FastEthernet0/3', null, null, 14),
    (a_id, 3, 'vlan_assign', 'FastEthernet0/3', '100', null, 15),
    (a_id, 3, 'access_port', 'FastEthernet0/4', null, null, 16),
    (a_id, 3, 'vlan_assign', 'FastEthernet0/4', '200', null, 17),
    (a_id, 3, 'interface_up', 'GigabitEthernet0/0', null, null, 20),
    (a_id, 3, 'router_trunk', 'GigabitEthernet0/0.100', '100', null, 21),
    (a_id, 3, 'interface_ip', 'GigabitEthernet0/0.100', '172.16.100.1', '255.255.255.0', 22),
    (a_id, 3, 'router_trunk', 'GigabitEthernet0/0.200', '200', null, 23),
    (a_id, 3, 'interface_ip', 'GigabitEthernet0/0.200', '172.16.200.1', '255.255.255.0', 24),
    (a_id, 3, 'interface_ip', 'GigabitEthernet0/1', '192.0.2.6', '255.255.255.252', 30),
    (a_id, 3, 'interface_up', 'GigabitEthernet0/1', null, null, 31),
    (a_id, 3, 'static_route', null, '0.0.0.0 0.0.0.0', '192.0.2.5', 32),
    (a_id, 3, 'dhcp_pool', null, 'FACULTY', null, 62),
    (a_id, 4, 'hostname', null, 'BANK-R1', null, 10),
    (a_id, 4, 'vlan_create', null, '11', null, 11),
    (a_id, 4, 'vlan_create', null, '99', null, 12),
    (a_id, 4, 'trunk_port', 'FastEthernet0/3', null, null, 13),
    (a_id, 4, 'access_port', 'FastEthernet0/1', null, null, 14),
    (a_id, 4, 'vlan_assign', 'FastEthernet0/1', '11', null, 15),
    (a_id, 4, 'access_port', 'FastEthernet0/4', null, null, 16),
    (a_id, 4, 'vlan_assign', 'FastEthernet0/4', '99', null, 17),
    (a_id, 4, 'interface_up', 'GigabitEthernet0/1', null, null, 20),
    (a_id, 4, 'router_trunk', 'GigabitEthernet0/1.11', '11', null, 21),
    (a_id, 4, 'interface_ip', 'GigabitEthernet0/1.11', '192.168.11.1', '255.255.255.0', 22),
    (a_id, 4, 'router_trunk', 'GigabitEthernet0/1.99', '99', null, 23),
    (a_id, 4, 'interface_ip', 'GigabitEthernet0/1.99', '192.168.99.1', '255.255.255.0', 24),
    (a_id, 4, 'interface_ip', 'GigabitEthernet0/0', '203.0.113.10', '255.255.255.252', 30),
    (a_id, 4, 'interface_up', 'GigabitEthernet0/0', null, null, 31),
    (a_id, 4, 'static_route', null, '0.0.0.0 0.0.0.0', '203.0.113.9', 32),
    (a_id, 4, 'dhcp_pool', null, 'TELLERS', null, 62),
    (a_id, 5, 'hostname', null, 'FAB-R1', null, 10),
    (a_id, 5, 'vlan_create', null, '50', null, 11),
    (a_id, 5, 'vlan_create', null, '60', null, 12),
    (a_id, 5, 'trunk_port', 'FastEthernet0/1', null, null, 13),
    (a_id, 5, 'access_port', 'FastEthernet0/3', null, null, 14),
    (a_id, 5, 'vlan_assign', 'FastEthernet0/3', '50', null, 15),
    (a_id, 5, 'access_port', 'FastEthernet0/2', null, null, 16),
    (a_id, 5, 'vlan_assign', 'FastEthernet0/2', '60', null, 17),
    (a_id, 5, 'interface_up', 'GigabitEthernet0/0', null, null, 20),
    (a_id, 5, 'router_trunk', 'GigabitEthernet0/0.50', '50', null, 21),
    (a_id, 5, 'interface_ip', 'GigabitEthernet0/0.50', '10.50.1.1', '255.255.255.0', 22),
    (a_id, 5, 'router_trunk', 'GigabitEthernet0/0.60', '60', null, 23),
    (a_id, 5, 'interface_ip', 'GigabitEthernet0/0.60', '10.60.1.1', '255.255.255.0', 24),
    (a_id, 5, 'interface_ip', 'GigabitEthernet0/1', '100.64.10.2', '255.255.255.252', 30),
    (a_id, 5, 'interface_up', 'GigabitEthernet0/1', null, null, 31),
    (a_id, 5, 'static_route', null, '0.0.0.0 0.0.0.0', '100.64.10.1', 32),
    (a_id, 5, 'dhcp_pool', null, 'OFFICE', null, 62),
    (a_id, 6, 'hostname', null, 'AIR-R1', null, 10),
    (a_id, 6, 'vlan_create', null, '70', null, 11),
    (a_id, 6, 'vlan_create', null, '80', null, 12),
    (a_id, 6, 'trunk_port', 'FastEthernet0/4', null, null, 13),
    (a_id, 6, 'access_port', 'FastEthernet0/2', null, null, 14),
    (a_id, 6, 'vlan_assign', 'FastEthernet0/2', '70', null, 15),
    (a_id, 6, 'access_port', 'FastEthernet0/3', null, null, 16),
    (a_id, 6, 'vlan_assign', 'FastEthernet0/3', '80', null, 17),
    (a_id, 6, 'interface_up', 'GigabitEthernet0/1', null, null, 20),
    (a_id, 6, 'router_trunk', 'GigabitEthernet0/1.70', '70', null, 21),
    (a_id, 6, 'interface_ip', 'GigabitEthernet0/1.70', '172.17.70.1', '255.255.255.0', 22),
    (a_id, 6, 'router_trunk', 'GigabitEthernet0/1.80', '80', null, 23),
    (a_id, 6, 'interface_ip', 'GigabitEthernet0/1.80', '172.17.80.1', '255.255.255.0', 24),
    (a_id, 6, 'interface_ip', 'GigabitEthernet0/0', '198.51.100.18', '255.255.255.252', 30),
    (a_id, 6, 'interface_up', 'GigabitEthernet0/0', null, null, 31),
    (a_id, 6, 'static_route', null, '0.0.0.0 0.0.0.0', '198.51.100.17', 32),
    (a_id, 6, 'dhcp_pool', null, 'CREW', null, 62),
    (a_id, 7, 'hostname', null, 'CALL-R1', null, 10),
    (a_id, 7, 'vlan_create', null, '15', null, 11),
    (a_id, 7, 'vlan_create', null, '25', null, 12),
    (a_id, 7, 'trunk_port', 'FastEthernet0/2', null, null, 13),
    (a_id, 7, 'access_port', 'FastEthernet0/1', null, null, 14),
    (a_id, 7, 'vlan_assign', 'FastEthernet0/1', '15', null, 15),
    (a_id, 7, 'access_port', 'FastEthernet0/3', null, null, 16),
    (a_id, 7, 'vlan_assign', 'FastEthernet0/3', '25', null, 17),
    (a_id, 7, 'interface_up', 'GigabitEthernet0/0', null, null, 20),
    (a_id, 7, 'router_trunk', 'GigabitEthernet0/0.15', '15', null, 21),
    (a_id, 7, 'interface_ip', 'GigabitEthernet0/0.15', '192.168.15.1', '255.255.255.0', 22),
    (a_id, 7, 'router_trunk', 'GigabitEthernet0/0.25', '25', null, 23),
    (a_id, 7, 'interface_ip', 'GigabitEthernet0/0.25', '192.168.25.1', '255.255.255.0', 24),
    (a_id, 7, 'interface_ip', 'GigabitEthernet0/1', '192.0.2.14', '255.255.255.252', 30),
    (a_id, 7, 'interface_up', 'GigabitEthernet0/1', null, null, 31),
    (a_id, 7, 'static_route', null, '0.0.0.0 0.0.0.0', '192.0.2.13', 32),
    (a_id, 7, 'dhcp_pool', null, 'AGENTS', null, 62),
    (a_id, 8, 'hostname', null, 'NEWS-R1', null, 10),
    (a_id, 8, 'vlan_create', null, '110', null, 11),
    (a_id, 8, 'vlan_create', null, '120', null, 12),
    (a_id, 8, 'trunk_port', 'FastEthernet0/3', null, null, 13),
    (a_id, 8, 'access_port', 'FastEthernet0/4', null, null, 14),
    (a_id, 8, 'vlan_assign', 'FastEthernet0/4', '110', null, 15),
    (a_id, 8, 'access_port', 'FastEthernet0/1', null, null, 16),
    (a_id, 8, 'vlan_assign', 'FastEthernet0/1', '120', null, 17),
    (a_id, 8, 'interface_up', 'GigabitEthernet0/1', null, null, 20),
    (a_id, 8, 'router_trunk', 'GigabitEthernet0/1.110', '110', null, 21),
    (a_id, 8, 'interface_ip', 'GigabitEthernet0/1.110', '10.110.0.1', '255.255.255.0', 22),
    (a_id, 8, 'router_trunk', 'GigabitEthernet0/1.120', '120', null, 23),
    (a_id, 8, 'interface_ip', 'GigabitEthernet0/1.120', '10.120.0.1', '255.255.255.0', 24),
    (a_id, 8, 'interface_ip', 'GigabitEthernet0/0', '203.0.113.22', '255.255.255.252', 30),
    (a_id, 8, 'interface_up', 'GigabitEthernet0/0', null, null, 31),
    (a_id, 8, 'static_route', null, '0.0.0.0 0.0.0.0', '203.0.113.21', 32),
    (a_id, 8, 'dhcp_pool', null, 'EDITORS', null, 62),
    (a_id, 9, 'hostname', null, 'HOTEL-HQ', null, 10),
    (a_id, 9, 'vlan_create', null, '5', null, 11),
    (a_id, 9, 'vlan_create', null, '6', null, 12),
    (a_id, 9, 'trunk_port', 'FastEthernet0/1', null, null, 13),
    (a_id, 9, 'access_port', 'FastEthernet0/4', null, null, 14),
    (a_id, 9, 'vlan_assign', 'FastEthernet0/4', '5', null, 15),
    (a_id, 9, 'access_port', 'FastEthernet0/2', null, null, 16),
    (a_id, 9, 'vlan_assign', 'FastEthernet0/2', '6', null, 17),
    (a_id, 9, 'interface_up', 'GigabitEthernet0/0', null, null, 20),
    (a_id, 9, 'router_trunk', 'GigabitEthernet0/0.5', '5', null, 21),
    (a_id, 9, 'interface_ip', 'GigabitEthernet0/0.5', '172.20.5.1', '255.255.255.0', 22),
    (a_id, 9, 'router_trunk', 'GigabitEthernet0/0.6', '6', null, 23),
    (a_id, 9, 'interface_ip', 'GigabitEthernet0/0.6', '172.20.6.1', '255.255.255.0', 24),
    (a_id, 9, 'interface_ip', 'GigabitEthernet0/1', '100.64.20.6', '255.255.255.252', 30),
    (a_id, 9, 'interface_up', 'GigabitEthernet0/1', null, null, 31),
    (a_id, 9, 'static_route', null, '0.0.0.0 0.0.0.0', '100.64.20.5', 32),
    (a_id, 9, 'dhcp_pool', null, 'ADMIN', null, 62),
    (a_id, 10, 'hostname', null, 'ARENA-R1', null, 10),
    (a_id, 10, 'vlan_create', null, '300', null, 11),
    (a_id, 10, 'vlan_create', null, '301', null, 12),
    (a_id, 10, 'trunk_port', 'FastEthernet0/4', null, null, 13),
    (a_id, 10, 'access_port', 'FastEthernet0/3', null, null, 14),
    (a_id, 10, 'vlan_assign', 'FastEthernet0/3', '300', null, 15),
    (a_id, 10, 'access_port', 'FastEthernet0/1', null, null, 16),
    (a_id, 10, 'vlan_assign', 'FastEthernet0/1', '301', null, 17),
    (a_id, 10, 'interface_up', 'GigabitEthernet0/1', null, null, 20),
    (a_id, 10, 'router_trunk', 'GigabitEthernet0/1.300', '300', null, 21),
    (a_id, 10, 'interface_ip', 'GigabitEthernet0/1.300', '10.3.0.1', '255.255.255.0', 22),
    (a_id, 10, 'router_trunk', 'GigabitEthernet0/1.301', '301', null, 23),
    (a_id, 10, 'interface_ip', 'GigabitEthernet0/1.301', '10.3.1.1', '255.255.255.0', 24),
    (a_id, 10, 'interface_ip', 'GigabitEthernet0/0', '198.51.100.26', '255.255.255.252', 30),
    (a_id, 10, 'interface_up', 'GigabitEthernet0/0', null, null, 31),
    (a_id, 10, 'static_route', null, '0.0.0.0 0.0.0.0', '198.51.100.25', 32),
    (a_id, 10, 'dhcp_pool', null, 'SECURITY', null, 62);

end
$nq$;

commit;

-- Check afterwards (expect 10 scenarios each):
--   select a.title, count(distinct o.variant) filter (where o.variant > 0) as scenarios,
--          jsonb_array_length(a.cli_briefings) as briefings, count(o.id) as objective_rows
--   from game_assessments a join game_cli_objectives o on o.assessment_id = a.id
--   where a.game = 'net-cli' and a.kind = 'arcade' group by a.id, a.title, a.cli_briefings order by a.title;
