-- Arcade reset: removes EVERY arcade game (built-in or not, draft or published),
-- including students' arcade runs on them, then adds three Net CLI games:
--   NET CLI - Easy (7 objectives), NET CLI - Medium (11), NET CLI - Hard (20).
-- Module games are not touched. Leaderboard points students already earned stay.
--
-- BACK UP THE DATABASE FIRST. Needs the app update that stops re-creating the
-- built-in arcade games (deploy it first, or they come back on the next visit).
-- One transaction: if anything fails, nothing changes.

begin;

delete from game_sessions
 where assessment_id in (select id from game_assessments where kind = 'arcade');   -- answers cascade
delete from game_assessments where kind = 'arcade';                                -- questions, objectives, progress cascade

do $nq$
declare a_id int;
begin
  -- NET CLI - Easy
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, time_limit_seconds, points_per_run, settings, published_at)
  values ('arcade', null, 'net-cli', 'NET CLI - Easy', 'Bring a new router online.',
          'A new router just arrived for the Lab A network. Name it LAB-R1, give its LAN port GigabitEthernet0/0 the address 192.168.10.1/24 with the description LAN, switch the port on and save your work so it survives a reboot.',
          'published', 70, 0, 0, 600, 50, '{}'::jsonb, now())
  returning id into a_id;
  insert into game_cli_objectives (assessment_id, kind, iface, value, value2, sort_order) values
    (a_id, 'reach_priv', null, null, null, 1),
    (a_id, 'reach_conf', null, null, null, 2),
    (a_id, 'hostname', null, 'LAB-R1', null, 3),
    (a_id, 'interface_ip', 'GigabitEthernet0/0', '192.168.10.1', '255.255.255.0', 4),
    (a_id, 'interface_desc', 'GigabitEthernet0/0', 'LAN', null, 5),
    (a_id, 'interface_up', 'GigabitEthernet0/0', null, null, 6),
    (a_id, 'saved', null, null, null, 7);

  -- NET CLI - Medium
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, time_limit_seconds, points_per_run, settings, published_at)
  values ('arcade', null, 'net-cli', 'NET CLI - Medium', 'Set up a branch router with remote access and DHCP.',
          'Set up the Branch router. Name it BRANCH-R1. LAN: GigabitEthernet0/0 = 192.168.20.1/24, switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.0.0.1/30, switched on. Secure remote access: VTY password cisco123 with login required, plus a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named BRANCH-LAN, send all other traffic to the ISP with a default route via 10.0.0.2, and save.',
          'published', 70, 0, 0, 900, 75, '{}'::jsonb, now())
  returning id into a_id;
  insert into game_cli_objectives (assessment_id, kind, iface, value, value2, sort_order) values
    (a_id, 'hostname', null, 'BRANCH-R1', null, 1),
    (a_id, 'interface_ip', 'GigabitEthernet0/0', '192.168.20.1', '255.255.255.0', 2),
    (a_id, 'interface_up', 'GigabitEthernet0/0', null, null, 3),
    (a_id, 'interface_ip', 'GigabitEthernet0/1', '10.0.0.1', '255.255.255.252', 4),
    (a_id, 'interface_up', 'GigabitEthernet0/1', null, null, 5),
    (a_id, 'vty_password', null, 'cisco123', null, 6),
    (a_id, 'vty_login', null, null, null, 7),
    (a_id, 'banner', null, null, null, 8),
    (a_id, 'dhcp_pool', null, 'BRANCH-LAN', null, 9),
    (a_id, 'static_route', null, '0.0.0.0 0.0.0.0', '10.0.0.2', 10),
    (a_id, 'saved', null, null, null, 11);

  -- NET CLI - Hard
  insert into game_assessments (kind, module_id, game, title, description, instructions, status, passing_score,
                                max_attempts, cooldown_minutes, time_limit_seconds, points_per_run, settings, published_at)
  values ('arcade', null, 'net-cli', 'NET CLI - Hard', 'VLANs, router-on-a-stick, NAT and a default route.',
          'Build the HQ edge. Name the device HQ-R1. Create VLAN 10 (Staff) and VLAN 20 (Guests). Switch ports: FastEthernet0/1 is the trunk to the router, FastEthernet0/2 is an access port in VLAN 10, FastEthernet0/3 an access port in VLAN 20. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .10 uses dot1q 10 with 192.168.10.1/24, sub-interface .20 uses dot1q 20 with 192.168.20.1/24. ISP link: GigabitEthernet0/1 = 203.0.113.2/30, switched on, with a default route via 203.0.113.1. Turn on IP routing, translate the inside networks with NAT overload (PAT), give the Staff VLAN a DHCP pool named STAFF, and save.',
          'published', 70, 0, 0, 1200, 100, '{}'::jsonb, now())
  returning id into a_id;
  insert into game_cli_objectives (assessment_id, kind, iface, value, value2, sort_order) values
    (a_id, 'hostname', null, 'HQ-R1', null, 1),
    (a_id, 'vlan_create', null, '10', null, 2),
    (a_id, 'vlan_create', null, '20', null, 3),
    (a_id, 'trunk_port', 'FastEthernet0/1', null, null, 4),
    (a_id, 'access_port', 'FastEthernet0/2', null, null, 5),
    (a_id, 'vlan_assign', 'FastEthernet0/2', '10', null, 6),
    (a_id, 'access_port', 'FastEthernet0/3', null, null, 7),
    (a_id, 'vlan_assign', 'FastEthernet0/3', '20', null, 8),
    (a_id, 'interface_up', 'GigabitEthernet0/0', null, null, 9),
    (a_id, 'router_trunk', 'GigabitEthernet0/0.10', '10', null, 10),
    (a_id, 'interface_ip', 'GigabitEthernet0/0.10', '192.168.10.1', '255.255.255.0', 11),
    (a_id, 'router_trunk', 'GigabitEthernet0/0.20', '20', null, 12),
    (a_id, 'interface_ip', 'GigabitEthernet0/0.20', '192.168.20.1', '255.255.255.0', 13),
    (a_id, 'interface_ip', 'GigabitEthernet0/1', '203.0.113.2', '255.255.255.252', 14),
    (a_id, 'interface_up', 'GigabitEthernet0/1', null, null, 15),
    (a_id, 'static_route', null, '0.0.0.0 0.0.0.0', '203.0.113.1', 16),
    (a_id, 'ip_routing', null, null, null, 17),
    (a_id, 'nat_overload', null, null, null, 18),
    (a_id, 'dhcp_pool', null, 'STAFF', null, 19),
    (a_id, 'saved', null, null, null, 20);

end
$nq$;

commit;

-- Check afterwards:
--   select a.id, a.title, a.status, a.time_limit_seconds, count(o.id) as objectives
--   from game_assessments a left join game_cli_objectives o on o.assessment_id = a.id
--   where a.kind = 'arcade' group by 1, 2, 3, 4 order by 1;
