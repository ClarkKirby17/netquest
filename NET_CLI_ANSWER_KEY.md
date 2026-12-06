# Net CLI answer key (instructor copy)

Each NET CLI arcade run picks one of 10 scenarios at random. Below: each scenario's briefing (what students see in the terminal), what is graded, and a model answer that scores 100%.
Any valid way to reach the same configuration also counts, including abbreviations such as `conf t` or `int g0/0`. Passing score: 70%.
Not graded (realism only): VLAN names, `dns-server`, access-lists, the banner text.

## NET CLI - Easy

10 minutes · up to 50 points · 7 objectives per run

### Easy · Scenario 1

**Briefing:** A new router just arrived for Lab A. Name it LAB-R1. Its LAN port is GigabitEthernet0/0: give it 192.168.10.1 255.255.255.0 (/24), describe it as LAN, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to LAB-R1
- Give Gi0/0 the address 192.168.10.1 255.255.255.0
- Describe Gi0/0 as LAN
- Bring Gi0/0 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LAB-R1
interface g0/0
description LAN
ip address 192.168.10.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 2

**Briefing:** A new router just arrived for the clinic. Name it CLINIC-R1. Its LAN port is GigabitEthernet0/1: give it 192.168.50.1 255.255.255.0 (/24), describe it as RECEPTION, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to CLINIC-R1
- Give Gi0/1 the address 192.168.50.1 255.255.255.0
- Describe Gi0/1 as RECEPTION
- Bring Gi0/1 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CLINIC-R1
interface g0/1
description RECEPTION
ip address 192.168.50.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 3

**Briefing:** A new router just arrived for the library. Name it LIBRARY-R1. Its LAN port is GigabitEthernet0/0: give it 172.16.5.1 255.255.255.0 (/24), describe it as STACKS, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to LIBRARY-R1
- Give Gi0/0 the address 172.16.5.1 255.255.255.0
- Describe Gi0/0 as STACKS
- Bring Gi0/0 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LIBRARY-R1
interface g0/0
description STACKS
ip address 172.16.5.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 4

**Briefing:** A new router just arrived for the campus cafe. Name it CAFE-R1. Its LAN port is GigabitEthernet0/2: give it 10.10.10.1 255.255.255.0 (/24), describe it as GUEST-WIFI, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to CAFE-R1
- Give Gi0/2 the address 10.10.10.1 255.255.255.0
- Describe Gi0/2 as GUEST-WIFI
- Bring Gi0/2 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CAFE-R1
interface g0/2
description GUEST-WIFI
ip address 10.10.10.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 5

**Briefing:** A new router just arrived for the high school. Name it SCHOOL-R1. Its LAN port is GigabitEthernet0/1: give it 192.168.100.1 255.255.255.128 (/25), describe it as CLASSROOMS, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to SCHOOL-R1
- Give Gi0/1 the address 192.168.100.1 255.255.255.128
- Describe Gi0/1 as CLASSROOMS
- Bring Gi0/1 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname SCHOOL-R1
interface g0/1
description CLASSROOMS
ip address 192.168.100.1 255.255.255.128
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 6

**Briefing:** A new router just arrived for the shop. Name it STORE-R1. Its LAN port is GigabitEthernet0/0: give it 172.20.1.1 255.255.255.192 (/26), describe it as POS, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to STORE-R1
- Give Gi0/0 the address 172.20.1.1 255.255.255.192
- Describe Gi0/0 as POS
- Bring Gi0/0 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname STORE-R1
interface g0/0
description POS
ip address 172.20.1.1 255.255.255.192
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 7

**Briefing:** A new router just arrived for the dormitory. Name it DORM-R1. Its LAN port is GigabitEthernet0/2: give it 10.0.50.1 255.255.255.0 (/24), describe it as DORM-LAN, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to DORM-R1
- Give Gi0/2 the address 10.0.50.1 255.255.255.0
- Describe Gi0/2 as DORM-LAN
- Bring Gi0/2 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname DORM-R1
interface g0/2
description DORM-LAN
ip address 10.0.50.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 8

**Briefing:** A new router just arrived for the gym. Name it GYM-R1. Its LAN port is GigabitEthernet0/0: give it 192.168.30.1 255.255.255.224 (/27), describe it as MEMBERS, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to GYM-R1
- Give Gi0/0 the address 192.168.30.1 255.255.255.224
- Describe Gi0/0 as MEMBERS
- Bring Gi0/0 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname GYM-R1
interface g0/0
description MEMBERS
ip address 192.168.30.1 255.255.255.224
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 9

**Briefing:** A new router just arrived for the hotel. Name it HOTEL-R1. Its LAN port is GigabitEthernet0/1: give it 172.31.10.1 255.255.255.0 (/24), describe it as LOBBY, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to HOTEL-R1
- Give Gi0/1 the address 172.31.10.1 255.255.255.0
- Describe Gi0/1 as LOBBY
- Bring Gi0/1 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname HOTEL-R1
interface g0/1
description LOBBY
ip address 172.31.10.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

### Easy · Scenario 10

**Briefing:** A new router just arrived for the farm office. Name it FARM-R1. Its LAN port is GigabitEthernet0/2: give it 10.200.0.1 255.255.255.240 (/28), describe it as SENSORS, switch it on, and save your work so it survives a reboot.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to FARM-R1
- Give Gi0/2 the address 10.200.0.1 255.255.255.240
- Describe Gi0/2 as SENSORS
- Bring Gi0/2 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname FARM-R1
interface g0/2
description SENSORS
ip address 10.200.0.1 255.255.255.240
no shutdown
end
copy running-config startup-config
```

## NET CLI - Medium

15 minutes · up to 75 points · 11 objectives per run

### Medium · Scenario 1

**Briefing:** Set up the router for the branch office. Name it BRANCH-R1. LAN: GigabitEthernet0/0 = 192.168.20.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.0.0.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password cisco123 and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named BRANCH-LAN, send all other traffic to the ISP with a default route via 10.0.0.2, and save.

**Graded:**
- Set the hostname to BRANCH-R1
- Give Gi0/0 the address 192.168.20.1 255.255.255.0
- Bring Gi0/0 up (no shutdown)
- Give Gi0/1 the address 10.0.0.1 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Set the VTY password to cisco123
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named BRANCH-LAN
- Add a static route to 0.0.0.0 0.0.0.0 via 10.0.0.2
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname BRANCH-R1
interface g0/0
ip address 192.168.20.1 255.255.255.0
no shutdown
exit
interface g0/1
ip address 10.0.0.1 255.255.255.252
no shutdown
exit
line vty 0 4
password cisco123
login
exit
banner motd #Authorized access only#
ip dhcp pool BRANCH-LAN
network 192.168.20.0 255.255.255.0
default-router 192.168.20.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 10.0.0.2
end
copy running-config startup-config
```

### Medium · Scenario 2

**Briefing:** Set up the router for the north campus. Name it NORTH-R1. LAN: GigabitEthernet0/1 = 192.168.60.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/0 = 10.1.1.2 255.255.255.252 (/30), switched on. Secure remote access with the VTY password N0rthPass and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named NORTH-POOL, send all other traffic to the ISP with a default route via 10.1.1.1, and save.

**Graded:**
- Set the hostname to NORTH-R1
- Give Gi0/1 the address 192.168.60.1 255.255.255.0
- Bring Gi0/1 up (no shutdown)
- Give Gi0/0 the address 10.1.1.2 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Set the VTY password to N0rthPass
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named NORTH-POOL
- Add a static route to 0.0.0.0 0.0.0.0 via 10.1.1.1
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname NORTH-R1
interface g0/1
ip address 192.168.60.1 255.255.255.0
no shutdown
exit
interface g0/0
ip address 10.1.1.2 255.255.255.252
no shutdown
exit
line vty 0 4
password N0rthPass
login
exit
banner motd #Authorized access only#
ip dhcp pool NORTH-POOL
network 192.168.60.0 255.255.255.0
default-router 192.168.60.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 10.1.1.1
end
copy running-config startup-config
```

### Medium · Scenario 3

**Briefing:** Set up the router for the warehouse. Name it WH-R1. LAN: GigabitEthernet0/0 = 172.16.40.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.20.0.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Wh2026 and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named WH-SCANNERS, send all other traffic to the ISP with a default route via 10.20.0.2, and save.

**Graded:**
- Set the hostname to WH-R1
- Give Gi0/0 the address 172.16.40.1 255.255.255.0
- Bring Gi0/0 up (no shutdown)
- Give Gi0/1 the address 10.20.0.1 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Set the VTY password to Wh2026
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named WH-SCANNERS
- Add a static route to 0.0.0.0 0.0.0.0 via 10.20.0.2
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname WH-R1
interface g0/0
ip address 172.16.40.1 255.255.255.0
no shutdown
exit
interface g0/1
ip address 10.20.0.1 255.255.255.252
no shutdown
exit
line vty 0 4
password Wh2026
login
exit
banner motd #Authorized access only#
ip dhcp pool WH-SCANNERS
network 172.16.40.0 255.255.255.0
default-router 172.16.40.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 10.20.0.2
end
copy running-config startup-config
```

### Medium · Scenario 4

**Briefing:** Set up the router for the clinic annex. Name it ANNEX-R1. LAN: GigabitEthernet0/1 = 192.168.80.1 255.255.255.128 (/25), switched on. WAN link to the ISP: GigabitEthernet0/0 = 172.30.0.5 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Annex!9 and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named ANNEX-PCS, send all other traffic to the ISP with a default route via 172.30.0.6, and save.

**Graded:**
- Set the hostname to ANNEX-R1
- Give Gi0/1 the address 192.168.80.1 255.255.255.128
- Bring Gi0/1 up (no shutdown)
- Give Gi0/0 the address 172.30.0.5 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Set the VTY password to Annex!9
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named ANNEX-PCS
- Add a static route to 0.0.0.0 0.0.0.0 via 172.30.0.6
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname ANNEX-R1
interface g0/1
ip address 192.168.80.1 255.255.255.128
no shutdown
exit
interface g0/0
ip address 172.30.0.5 255.255.255.252
no shutdown
exit
line vty 0 4
password Annex!9
login
exit
banner motd #Authorized access only#
ip dhcp pool ANNEX-PCS
network 192.168.80.0 255.255.255.128
default-router 192.168.80.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 172.30.0.6
end
copy running-config startup-config
```

### Medium · Scenario 5

**Briefing:** Set up the router for the sales office. Name it SALES-R1. LAN: GigabitEthernet0/0 = 10.50.0.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 192.0.2.9 255.255.255.252 (/30), switched on. Secure remote access with the VTY password S4lesVTY and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named SALES, send all other traffic to the ISP with a default route via 192.0.2.10, and save.

**Graded:**
- Set the hostname to SALES-R1
- Give Gi0/0 the address 10.50.0.1 255.255.255.0
- Bring Gi0/0 up (no shutdown)
- Give Gi0/1 the address 192.0.2.9 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Set the VTY password to S4lesVTY
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named SALES
- Add a static route to 0.0.0.0 0.0.0.0 via 192.0.2.10
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname SALES-R1
interface g0/0
ip address 10.50.0.1 255.255.255.0
no shutdown
exit
interface g0/1
ip address 192.0.2.9 255.255.255.252
no shutdown
exit
line vty 0 4
password S4lesVTY
login
exit
banner motd #Authorized access only#
ip dhcp pool SALES
network 10.50.0.0 255.255.255.0
default-router 10.50.0.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 192.0.2.10
end
copy running-config startup-config
```

### Medium · Scenario 6

**Briefing:** Set up the router for the city hall. Name it CITY-R1. LAN: GigabitEthernet0/1 = 172.18.0.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/0 = 198.51.100.13 255.255.255.252 (/30), switched on. Secure remote access with the VTY password C1tyHall and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named CITY-STAFF, send all other traffic to the ISP with a default route via 198.51.100.14, and save.

**Graded:**
- Set the hostname to CITY-R1
- Give Gi0/1 the address 172.18.0.1 255.255.255.0
- Bring Gi0/1 up (no shutdown)
- Give Gi0/0 the address 198.51.100.13 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Set the VTY password to C1tyHall
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named CITY-STAFF
- Add a static route to 0.0.0.0 0.0.0.0 via 198.51.100.14
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CITY-R1
interface g0/1
ip address 172.18.0.1 255.255.255.0
no shutdown
exit
interface g0/0
ip address 198.51.100.13 255.255.255.252
no shutdown
exit
line vty 0 4
password C1tyHall
login
exit
banner motd #Authorized access only#
ip dhcp pool CITY-STAFF
network 172.18.0.0 255.255.255.0
default-router 172.18.0.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 198.51.100.14
end
copy running-config startup-config
```

### Medium · Scenario 7

**Briefing:** Set up the router for the research lab. Name it LAB2-R1. LAN: GigabitEthernet0/0 = 192.168.150.1 255.255.255.192 (/26), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.99.0.2 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Res3arch and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named LAB-DEVICES, send all other traffic to the ISP with a default route via 10.99.0.1, and save.

**Graded:**
- Set the hostname to LAB2-R1
- Give Gi0/0 the address 192.168.150.1 255.255.255.192
- Bring Gi0/0 up (no shutdown)
- Give Gi0/1 the address 10.99.0.2 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Set the VTY password to Res3arch
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named LAB-DEVICES
- Add a static route to 0.0.0.0 0.0.0.0 via 10.99.0.1
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LAB2-R1
interface g0/0
ip address 192.168.150.1 255.255.255.192
no shutdown
exit
interface g0/1
ip address 10.99.0.2 255.255.255.252
no shutdown
exit
line vty 0 4
password Res3arch
login
exit
banner motd #Authorized access only#
ip dhcp pool LAB-DEVICES
network 192.168.150.0 255.255.255.192
default-router 192.168.150.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 10.99.0.1
end
copy running-config startup-config
```

### Medium · Scenario 8

**Briefing:** Set up the router for the retail kiosk. Name it KIOSK-R1. LAN: GigabitEthernet0/1 = 192.168.5.1 255.255.255.224 (/27), switched on. WAN link to the ISP: GigabitEthernet0/0 = 203.0.113.17 255.255.255.252 (/30), switched on. Secure remote access with the VTY password K1osk and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named KIOSK, send all other traffic to the ISP with a default route via 203.0.113.18, and save.

**Graded:**
- Set the hostname to KIOSK-R1
- Give Gi0/1 the address 192.168.5.1 255.255.255.224
- Bring Gi0/1 up (no shutdown)
- Give Gi0/0 the address 203.0.113.17 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Set the VTY password to K1osk
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named KIOSK
- Add a static route to 0.0.0.0 0.0.0.0 via 203.0.113.18
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname KIOSK-R1
interface g0/1
ip address 192.168.5.1 255.255.255.224
no shutdown
exit
interface g0/0
ip address 203.0.113.17 255.255.255.252
no shutdown
exit
line vty 0 4
password K1osk
login
exit
banner motd #Authorized access only#
ip dhcp pool KIOSK
network 192.168.5.0 255.255.255.224
default-router 192.168.5.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 203.0.113.18
end
copy running-config startup-config
```

### Medium · Scenario 9

**Briefing:** Set up the router for the training center. Name it TRAIN-R1. LAN: GigabitEthernet0/0 = 172.22.8.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/1 = 10.8.8.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password Tr4inMe and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named TRAINEES, send all other traffic to the ISP with a default route via 10.8.8.2, and save.

**Graded:**
- Set the hostname to TRAIN-R1
- Give Gi0/0 the address 172.22.8.1 255.255.255.0
- Bring Gi0/0 up (no shutdown)
- Give Gi0/1 the address 10.8.8.1 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Set the VTY password to Tr4inMe
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named TRAINEES
- Add a static route to 0.0.0.0 0.0.0.0 via 10.8.8.2
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname TRAIN-R1
interface g0/0
ip address 172.22.8.1 255.255.255.0
no shutdown
exit
interface g0/1
ip address 10.8.8.1 255.255.255.252
no shutdown
exit
line vty 0 4
password Tr4inMe
login
exit
banner motd #Authorized access only#
ip dhcp pool TRAINEES
network 172.22.8.0 255.255.255.0
default-router 172.22.8.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 10.8.8.2
end
copy running-config startup-config
```

### Medium · Scenario 10

**Briefing:** Set up the router for the port office. Name it PORT-R1. LAN: GigabitEthernet0/1 = 10.70.1.1 255.255.255.0 (/24), switched on. WAN link to the ISP: GigabitEthernet0/0 = 100.64.0.1 255.255.255.252 (/30), switched on. Secure remote access with the VTY password P0rtSide and require login, and add a MOTD banner warning unauthorized users. Hand out LAN addresses with a DHCP pool named PORT-LAN, send all other traffic to the ISP with a default route via 100.64.0.2, and save.

**Graded:**
- Set the hostname to PORT-R1
- Give Gi0/1 the address 10.70.1.1 255.255.255.0
- Bring Gi0/1 up (no shutdown)
- Give Gi0/0 the address 100.64.0.1 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Set the VTY password to P0rtSide
- Require login on the VTY lines
- Configure a MOTD banner
- Configure a DHCP pool named PORT-LAN
- Add a static route to 0.0.0.0 0.0.0.0 via 100.64.0.2
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname PORT-R1
interface g0/1
ip address 10.70.1.1 255.255.255.0
no shutdown
exit
interface g0/0
ip address 100.64.0.1 255.255.255.252
no shutdown
exit
line vty 0 4
password P0rtSide
login
exit
banner motd #Authorized access only#
ip dhcp pool PORT-LAN
network 10.70.1.0 255.255.255.0
default-router 10.70.1.1
dns-server 8.8.8.8
exit
ip route 0.0.0.0 0.0.0.0 100.64.0.2
end
copy running-config startup-config
```

## NET CLI - Hard

20 minutes · up to 100 points · 20 objectives per run

### Hard · Scenario 1

**Briefing:** Build the edge for HQ. Name the device HQ-R1. Create VLAN 10 (Staff) and VLAN 20 (Guests). Switch ports: FastEthernet0/1 is the trunk to the router, FastEthernet0/2 is an access port in VLAN 10, FastEthernet0/3 an access port in VLAN 20. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .10 uses dot1q 10 with 192.168.10.1/24, sub-interface .20 uses dot1q 20 with 192.168.20.1/24. ISP link: GigabitEthernet0/1 = 203.0.113.2/30, switched on, with a default route via 203.0.113.1. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 10 a DHCP pool named STAFF, and save.

**Graded:**
- Set the hostname to HQ-R1
- Create VLAN 10
- Create VLAN 20
- Configure Fa0/1 as a trunk port
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 10
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 20
- Bring Gi0/0 up (no shutdown)
- Configure Gi0/0.10 for trunking (dot1q VLAN 10)
- Give Gi0/0.10 the address 192.168.10.1 255.255.255.0
- Configure Gi0/0.20 for trunking (dot1q VLAN 20)
- Give Gi0/0.20 the address 192.168.20.1 255.255.255.0
- Give Gi0/1 the address 203.0.113.2 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 203.0.113.1
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named STAFF
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname HQ-R1
vlan 10
name Staff
exit
vlan 20
name Guests
exit
interface fa0/1
switchport mode trunk
exit
interface fa0/2
switchport mode access
switchport access vlan 10
exit
interface fa0/3
switchport mode access
switchport access vlan 20
exit
interface g0/0
no shutdown
exit
interface g0/0.10
encapsulation dot1q 10
ip address 192.168.10.1 255.255.255.0
exit
interface g0/0.20
encapsulation dot1q 20
ip address 192.168.20.1 255.255.255.0
exit
interface g0/1
ip address 203.0.113.2 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 203.0.113.1
ip routing
access-list 1 permit 192.168.10.0 0.0.0.255
access-list 1 permit 192.168.20.0 0.0.0.255
ip nat inside source list 1 interface g0/1 overload
ip dhcp pool STAFF
network 192.168.10.0 255.255.255.0
default-router 192.168.10.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 2

**Briefing:** Build the edge for the hospital. Name the device HOSP-R1. Create VLAN 30 (Nurses) and VLAN 40 (Visitors). Switch ports: FastEthernet0/4 is the trunk to the router, FastEthernet0/1 is an access port in VLAN 30, FastEthernet0/2 an access port in VLAN 40. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .30 uses dot1q 30 with 10.30.0.1/24, sub-interface .40 uses dot1q 40 with 10.40.0.1/24. ISP link: GigabitEthernet0/0 = 198.51.100.2/30, switched on, with a default route via 198.51.100.1. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 30 a DHCP pool named NURSES, and save.

**Graded:**
- Set the hostname to HOSP-R1
- Create VLAN 30
- Create VLAN 40
- Configure Fa0/4 as a trunk port
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 30
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 40
- Bring Gi0/1 up (no shutdown)
- Configure Gi0/1.30 for trunking (dot1q VLAN 30)
- Give Gi0/1.30 the address 10.30.0.1 255.255.255.0
- Configure Gi0/1.40 for trunking (dot1q VLAN 40)
- Give Gi0/1.40 the address 10.40.0.1 255.255.255.0
- Give Gi0/0 the address 198.51.100.2 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 198.51.100.1
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named NURSES
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname HOSP-R1
vlan 30
name Nurses
exit
vlan 40
name Visitors
exit
interface fa0/4
switchport mode trunk
exit
interface fa0/1
switchport mode access
switchport access vlan 30
exit
interface fa0/2
switchport mode access
switchport access vlan 40
exit
interface g0/1
no shutdown
exit
interface g0/1.30
encapsulation dot1q 30
ip address 10.30.0.1 255.255.255.0
exit
interface g0/1.40
encapsulation dot1q 40
ip address 10.40.0.1 255.255.255.0
exit
interface g0/0
ip address 198.51.100.2 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 198.51.100.1
ip routing
access-list 1 permit 10.30.0.0 0.0.0.255
access-list 1 permit 10.40.0.0 0.0.0.255
ip nat inside source list 1 interface g0/0 overload
ip dhcp pool NURSES
network 10.30.0.0 255.255.255.0
default-router 10.30.0.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 3

**Briefing:** Build the edge for the university. Name the device UNI-R1. Create VLAN 100 (Faculty) and VLAN 200 (Students). Switch ports: FastEthernet0/2 is the trunk to the router, FastEthernet0/3 is an access port in VLAN 100, FastEthernet0/4 an access port in VLAN 200. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .100 uses dot1q 100 with 172.16.100.1/24, sub-interface .200 uses dot1q 200 with 172.16.200.1/24. ISP link: GigabitEthernet0/1 = 192.0.2.6/30, switched on, with a default route via 192.0.2.5. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 100 a DHCP pool named FACULTY, and save.

**Graded:**
- Set the hostname to UNI-R1
- Create VLAN 100
- Create VLAN 200
- Configure Fa0/2 as a trunk port
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 100
- Configure Fa0/4 as an access port
- Assign Fa0/4 to VLAN 200
- Bring Gi0/0 up (no shutdown)
- Configure Gi0/0.100 for trunking (dot1q VLAN 100)
- Give Gi0/0.100 the address 172.16.100.1 255.255.255.0
- Configure Gi0/0.200 for trunking (dot1q VLAN 200)
- Give Gi0/0.200 the address 172.16.200.1 255.255.255.0
- Give Gi0/1 the address 192.0.2.6 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 192.0.2.5
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named FACULTY
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname UNI-R1
vlan 100
name Faculty
exit
vlan 200
name Students
exit
interface fa0/2
switchport mode trunk
exit
interface fa0/3
switchport mode access
switchport access vlan 100
exit
interface fa0/4
switchport mode access
switchport access vlan 200
exit
interface g0/0
no shutdown
exit
interface g0/0.100
encapsulation dot1q 100
ip address 172.16.100.1 255.255.255.0
exit
interface g0/0.200
encapsulation dot1q 200
ip address 172.16.200.1 255.255.255.0
exit
interface g0/1
ip address 192.0.2.6 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 192.0.2.5
ip routing
access-list 1 permit 172.16.100.0 0.0.0.255
access-list 1 permit 172.16.200.0 0.0.0.255
ip nat inside source list 1 interface g0/1 overload
ip dhcp pool FACULTY
network 172.16.100.0 255.255.255.0
default-router 172.16.100.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 4

**Briefing:** Build the edge for the bank branch. Name the device BANK-R1. Create VLAN 11 (Tellers) and VLAN 99 (ATM). Switch ports: FastEthernet0/3 is the trunk to the router, FastEthernet0/1 is an access port in VLAN 11, FastEthernet0/4 an access port in VLAN 99. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .11 uses dot1q 11 with 192.168.11.1/24, sub-interface .99 uses dot1q 99 with 192.168.99.1/24. ISP link: GigabitEthernet0/0 = 203.0.113.10/30, switched on, with a default route via 203.0.113.9. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 11 a DHCP pool named TELLERS, and save.

**Graded:**
- Set the hostname to BANK-R1
- Create VLAN 11
- Create VLAN 99
- Configure Fa0/3 as a trunk port
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 11
- Configure Fa0/4 as an access port
- Assign Fa0/4 to VLAN 99
- Bring Gi0/1 up (no shutdown)
- Configure Gi0/1.11 for trunking (dot1q VLAN 11)
- Give Gi0/1.11 the address 192.168.11.1 255.255.255.0
- Configure Gi0/1.99 for trunking (dot1q VLAN 99)
- Give Gi0/1.99 the address 192.168.99.1 255.255.255.0
- Give Gi0/0 the address 203.0.113.10 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 203.0.113.9
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named TELLERS
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname BANK-R1
vlan 11
name Tellers
exit
vlan 99
name ATM
exit
interface fa0/3
switchport mode trunk
exit
interface fa0/1
switchport mode access
switchport access vlan 11
exit
interface fa0/4
switchport mode access
switchport access vlan 99
exit
interface g0/1
no shutdown
exit
interface g0/1.11
encapsulation dot1q 11
ip address 192.168.11.1 255.255.255.0
exit
interface g0/1.99
encapsulation dot1q 99
ip address 192.168.99.1 255.255.255.0
exit
interface g0/0
ip address 203.0.113.10 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 203.0.113.9
ip routing
access-list 1 permit 192.168.11.0 0.0.0.255
access-list 1 permit 192.168.99.0 0.0.0.255
ip nat inside source list 1 interface g0/0 overload
ip dhcp pool TELLERS
network 192.168.11.0 255.255.255.0
default-router 192.168.11.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 5

**Briefing:** Build the edge for the factory. Name the device FAB-R1. Create VLAN 50 (Office) and VLAN 60 (Machines). Switch ports: FastEthernet0/1 is the trunk to the router, FastEthernet0/3 is an access port in VLAN 50, FastEthernet0/2 an access port in VLAN 60. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .50 uses dot1q 50 with 10.50.1.1/24, sub-interface .60 uses dot1q 60 with 10.60.1.1/24. ISP link: GigabitEthernet0/1 = 100.64.10.2/30, switched on, with a default route via 100.64.10.1. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 50 a DHCP pool named OFFICE, and save.

**Graded:**
- Set the hostname to FAB-R1
- Create VLAN 50
- Create VLAN 60
- Configure Fa0/1 as a trunk port
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 50
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 60
- Bring Gi0/0 up (no shutdown)
- Configure Gi0/0.50 for trunking (dot1q VLAN 50)
- Give Gi0/0.50 the address 10.50.1.1 255.255.255.0
- Configure Gi0/0.60 for trunking (dot1q VLAN 60)
- Give Gi0/0.60 the address 10.60.1.1 255.255.255.0
- Give Gi0/1 the address 100.64.10.2 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 100.64.10.1
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named OFFICE
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname FAB-R1
vlan 50
name Office
exit
vlan 60
name Machines
exit
interface fa0/1
switchport mode trunk
exit
interface fa0/3
switchport mode access
switchport access vlan 50
exit
interface fa0/2
switchport mode access
switchport access vlan 60
exit
interface g0/0
no shutdown
exit
interface g0/0.50
encapsulation dot1q 50
ip address 10.50.1.1 255.255.255.0
exit
interface g0/0.60
encapsulation dot1q 60
ip address 10.60.1.1 255.255.255.0
exit
interface g0/1
ip address 100.64.10.2 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 100.64.10.1
ip routing
access-list 1 permit 10.50.1.0 0.0.0.255
access-list 1 permit 10.60.1.0 0.0.0.255
ip nat inside source list 1 interface g0/1 overload
ip dhcp pool OFFICE
network 10.50.1.0 255.255.255.0
default-router 10.50.1.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 6

**Briefing:** Build the edge for the airport. Name the device AIR-R1. Create VLAN 70 (Crew) and VLAN 80 (Kiosks). Switch ports: FastEthernet0/4 is the trunk to the router, FastEthernet0/2 is an access port in VLAN 70, FastEthernet0/3 an access port in VLAN 80. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .70 uses dot1q 70 with 172.17.70.1/24, sub-interface .80 uses dot1q 80 with 172.17.80.1/24. ISP link: GigabitEthernet0/0 = 198.51.100.18/30, switched on, with a default route via 198.51.100.17. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 70 a DHCP pool named CREW, and save.

**Graded:**
- Set the hostname to AIR-R1
- Create VLAN 70
- Create VLAN 80
- Configure Fa0/4 as a trunk port
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 70
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 80
- Bring Gi0/1 up (no shutdown)
- Configure Gi0/1.70 for trunking (dot1q VLAN 70)
- Give Gi0/1.70 the address 172.17.70.1 255.255.255.0
- Configure Gi0/1.80 for trunking (dot1q VLAN 80)
- Give Gi0/1.80 the address 172.17.80.1 255.255.255.0
- Give Gi0/0 the address 198.51.100.18 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 198.51.100.17
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named CREW
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname AIR-R1
vlan 70
name Crew
exit
vlan 80
name Kiosks
exit
interface fa0/4
switchport mode trunk
exit
interface fa0/2
switchport mode access
switchport access vlan 70
exit
interface fa0/3
switchport mode access
switchport access vlan 80
exit
interface g0/1
no shutdown
exit
interface g0/1.70
encapsulation dot1q 70
ip address 172.17.70.1 255.255.255.0
exit
interface g0/1.80
encapsulation dot1q 80
ip address 172.17.80.1 255.255.255.0
exit
interface g0/0
ip address 198.51.100.18 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 198.51.100.17
ip routing
access-list 1 permit 172.17.70.0 0.0.0.255
access-list 1 permit 172.17.80.0 0.0.0.255
ip nat inside source list 1 interface g0/0 overload
ip dhcp pool CREW
network 172.17.70.0 255.255.255.0
default-router 172.17.70.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 7

**Briefing:** Build the edge for the call center. Name the device CALL-R1. Create VLAN 15 (Agents) and VLAN 25 (Voice). Switch ports: FastEthernet0/2 is the trunk to the router, FastEthernet0/1 is an access port in VLAN 15, FastEthernet0/3 an access port in VLAN 25. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .15 uses dot1q 15 with 192.168.15.1/24, sub-interface .25 uses dot1q 25 with 192.168.25.1/24. ISP link: GigabitEthernet0/1 = 192.0.2.14/30, switched on, with a default route via 192.0.2.13. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 15 a DHCP pool named AGENTS, and save.

**Graded:**
- Set the hostname to CALL-R1
- Create VLAN 15
- Create VLAN 25
- Configure Fa0/2 as a trunk port
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 15
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 25
- Bring Gi0/0 up (no shutdown)
- Configure Gi0/0.15 for trunking (dot1q VLAN 15)
- Give Gi0/0.15 the address 192.168.15.1 255.255.255.0
- Configure Gi0/0.25 for trunking (dot1q VLAN 25)
- Give Gi0/0.25 the address 192.168.25.1 255.255.255.0
- Give Gi0/1 the address 192.0.2.14 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 192.0.2.13
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named AGENTS
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CALL-R1
vlan 15
name Agents
exit
vlan 25
name Voice
exit
interface fa0/2
switchport mode trunk
exit
interface fa0/1
switchport mode access
switchport access vlan 15
exit
interface fa0/3
switchport mode access
switchport access vlan 25
exit
interface g0/0
no shutdown
exit
interface g0/0.15
encapsulation dot1q 15
ip address 192.168.15.1 255.255.255.0
exit
interface g0/0.25
encapsulation dot1q 25
ip address 192.168.25.1 255.255.255.0
exit
interface g0/1
ip address 192.0.2.14 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 192.0.2.13
ip routing
access-list 1 permit 192.168.15.0 0.0.0.255
access-list 1 permit 192.168.25.0 0.0.0.255
ip nat inside source list 1 interface g0/1 overload
ip dhcp pool AGENTS
network 192.168.15.0 255.255.255.0
default-router 192.168.15.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 8

**Briefing:** Build the edge for the newsroom. Name the device NEWS-R1. Create VLAN 110 (Editors) and VLAN 120 (Studio). Switch ports: FastEthernet0/3 is the trunk to the router, FastEthernet0/4 is an access port in VLAN 110, FastEthernet0/1 an access port in VLAN 120. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .110 uses dot1q 110 with 10.110.0.1/24, sub-interface .120 uses dot1q 120 with 10.120.0.1/24. ISP link: GigabitEthernet0/0 = 203.0.113.22/30, switched on, with a default route via 203.0.113.21. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 110 a DHCP pool named EDITORS, and save.

**Graded:**
- Set the hostname to NEWS-R1
- Create VLAN 110
- Create VLAN 120
- Configure Fa0/3 as a trunk port
- Configure Fa0/4 as an access port
- Assign Fa0/4 to VLAN 110
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 120
- Bring Gi0/1 up (no shutdown)
- Configure Gi0/1.110 for trunking (dot1q VLAN 110)
- Give Gi0/1.110 the address 10.110.0.1 255.255.255.0
- Configure Gi0/1.120 for trunking (dot1q VLAN 120)
- Give Gi0/1.120 the address 10.120.0.1 255.255.255.0
- Give Gi0/0 the address 203.0.113.22 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 203.0.113.21
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named EDITORS
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname NEWS-R1
vlan 110
name Editors
exit
vlan 120
name Studio
exit
interface fa0/3
switchport mode trunk
exit
interface fa0/4
switchport mode access
switchport access vlan 110
exit
interface fa0/1
switchport mode access
switchport access vlan 120
exit
interface g0/1
no shutdown
exit
interface g0/1.110
encapsulation dot1q 110
ip address 10.110.0.1 255.255.255.0
exit
interface g0/1.120
encapsulation dot1q 120
ip address 10.120.0.1 255.255.255.0
exit
interface g0/0
ip address 203.0.113.22 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 203.0.113.21
ip routing
access-list 1 permit 10.110.0.0 0.0.0.255
access-list 1 permit 10.120.0.0 0.0.0.255
ip nat inside source list 1 interface g0/0 overload
ip dhcp pool EDITORS
network 10.110.0.0 255.255.255.0
default-router 10.110.0.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 9

**Briefing:** Build the edge for the hotel. Name the device HOTEL-HQ. Create VLAN 5 (Admin) and VLAN 6 (Rooms). Switch ports: FastEthernet0/1 is the trunk to the router, FastEthernet0/4 is an access port in VLAN 5, FastEthernet0/2 an access port in VLAN 6. Router-on-a-stick on GigabitEthernet0/0 (switch it on): sub-interface .5 uses dot1q 5 with 172.20.5.1/24, sub-interface .6 uses dot1q 6 with 172.20.6.1/24. ISP link: GigabitEthernet0/1 = 100.64.20.6/30, switched on, with a default route via 100.64.20.5. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 5 a DHCP pool named ADMIN, and save.

**Graded:**
- Set the hostname to HOTEL-HQ
- Create VLAN 5
- Create VLAN 6
- Configure Fa0/1 as a trunk port
- Configure Fa0/4 as an access port
- Assign Fa0/4 to VLAN 5
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 6
- Bring Gi0/0 up (no shutdown)
- Configure Gi0/0.5 for trunking (dot1q VLAN 5)
- Give Gi0/0.5 the address 172.20.5.1 255.255.255.0
- Configure Gi0/0.6 for trunking (dot1q VLAN 6)
- Give Gi0/0.6 the address 172.20.6.1 255.255.255.0
- Give Gi0/1 the address 100.64.20.6 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 100.64.20.5
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named ADMIN
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname HOTEL-HQ
vlan 5
name Admin
exit
vlan 6
name Rooms
exit
interface fa0/1
switchport mode trunk
exit
interface fa0/4
switchport mode access
switchport access vlan 5
exit
interface fa0/2
switchport mode access
switchport access vlan 6
exit
interface g0/0
no shutdown
exit
interface g0/0.5
encapsulation dot1q 5
ip address 172.20.5.1 255.255.255.0
exit
interface g0/0.6
encapsulation dot1q 6
ip address 172.20.6.1 255.255.255.0
exit
interface g0/1
ip address 100.64.20.6 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 100.64.20.5
ip routing
access-list 1 permit 172.20.5.0 0.0.0.255
access-list 1 permit 172.20.6.0 0.0.0.255
ip nat inside source list 1 interface g0/1 overload
ip dhcp pool ADMIN
network 172.20.5.0 255.255.255.0
default-router 172.20.5.1
exit
end
copy running-config startup-config
```

### Hard · Scenario 10

**Briefing:** Build the edge for the stadium. Name the device ARENA-R1. Create VLAN 300 (Security) and VLAN 301 (Vendors). Switch ports: FastEthernet0/4 is the trunk to the router, FastEthernet0/3 is an access port in VLAN 300, FastEthernet0/1 an access port in VLAN 301. Router-on-a-stick on GigabitEthernet0/1 (switch it on): sub-interface .300 uses dot1q 300 with 10.3.0.1/24, sub-interface .301 uses dot1q 301 with 10.3.1.1/24. ISP link: GigabitEthernet0/0 = 198.51.100.26/30, switched on, with a default route via 198.51.100.25. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 300 a DHCP pool named SECURITY, and save.

**Graded:**
- Set the hostname to ARENA-R1
- Create VLAN 300
- Create VLAN 301
- Configure Fa0/4 as a trunk port
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 300
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 301
- Bring Gi0/1 up (no shutdown)
- Configure Gi0/1.300 for trunking (dot1q VLAN 300)
- Give Gi0/1.300 the address 10.3.0.1 255.255.255.0
- Configure Gi0/1.301 for trunking (dot1q VLAN 301)
- Give Gi0/1.301 the address 10.3.1.1 255.255.255.0
- Give Gi0/0 the address 198.51.100.26 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 198.51.100.25
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named SECURITY
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname ARENA-R1
vlan 300
name Security
exit
vlan 301
name Vendors
exit
interface fa0/4
switchport mode trunk
exit
interface fa0/3
switchport mode access
switchport access vlan 300
exit
interface fa0/1
switchport mode access
switchport access vlan 301
exit
interface g0/1
no shutdown
exit
interface g0/1.300
encapsulation dot1q 300
ip address 10.3.0.1 255.255.255.0
exit
interface g0/1.301
encapsulation dot1q 301
ip address 10.3.1.1 255.255.255.0
exit
interface g0/0
ip address 198.51.100.26 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 198.51.100.25
ip routing
access-list 1 permit 10.3.0.0 0.0.0.255
access-list 1 permit 10.3.1.0 0.0.0.255
ip nat inside source list 1 interface g0/0 overload
ip dhcp pool SECURITY
network 10.3.0.0 255.255.255.0
default-router 10.3.0.1
exit
end
copy running-config startup-config
```

