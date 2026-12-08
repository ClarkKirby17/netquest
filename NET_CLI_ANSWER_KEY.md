# NET CLI answer key (instructor copy)

Students pick a topology, then a level; each run gets one of 3 sites for that pair at random.
Below: every scenario's briefing (what students see), what is graded, and a model answer that scores 100%.
Any valid way to reach the same configuration also counts, including abbreviations (`conf t`, `int fa0/1`). Pass mark: 70%.
Not graded (realism only): VLAN names, the banner text, access-lists, DHCP pool contents other than the pool's name and network.

## Inter-Switch Connectivity

You configure the first switch (SW1).

### Easy (10 min, up to 50 points)

#### Engineering building

**Briefing:** Link the switches in the Engineering building. You are on the first switch: name it ENG-SW1. FastEthernet0/1 goes to ENG-SW2: make it a trunk and describe it as TO-ENG-SW2. FastEthernet0/2 is a PC port: make it an access port. Save your work.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to ENG-SW1
- Configure Fa0/1 as a trunk port
- Describe Fa0/1 as TO-ENG-SW2
- Configure Fa0/2 as an access port
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname ENG-SW1
interface fa0/1
switchport mode trunk
description TO-ENG-SW2
exit
interface fa0/2
switchport mode access
end
copy running-config startup-config
```

#### Library annex

**Briefing:** Link the switches in the Library annex. You are on the first switch: name it LIB-SW1. FastEthernet0/4 goes to LIB-SW2: make it a trunk and describe it as TO-LIB-SW2. FastEthernet0/3 is a PC port: make it an access port. Save your work.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to LIB-SW1
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-LIB-SW2
- Configure Fa0/3 as an access port
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LIB-SW1
interface fa0/4
switchport mode trunk
description TO-LIB-SW2
exit
interface fa0/3
switchport mode access
end
copy running-config startup-config
```

#### Hospital wing B

**Briefing:** Link the switches in the Hospital wing B. You are on the first switch: name it WARD-SW1. FastEthernet0/3 goes to WARD-SW2: make it a trunk and describe it as TO-WARD-SW2. FastEthernet0/1 is a PC port: make it an access port. Save your work.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to WARD-SW1
- Configure Fa0/3 as a trunk port
- Describe Fa0/3 as TO-WARD-SW2
- Configure Fa0/1 as an access port
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname WARD-SW1
interface fa0/3
switchport mode trunk
description TO-WARD-SW2
exit
interface fa0/1
switchport mode access
end
copy running-config startup-config
```

### Medium (15 min, up to 75 points)

#### Engineering building

**Briefing:** Carry two VLANs between the switches in the Engineering building. Name this switch ENG-SW1. Create VLAN 10 (Staff) and VLAN 20 (Labs). FastEthernet0/1 is the trunk to ENG-SW2 (describe it as TO-ENG-SW2). FastEthernet0/2 is an access port in VLAN 10, FastEthernet0/3 an access port in VLAN 20. Add a MOTD banner and save.

**Graded:**
- Set the hostname to ENG-SW1
- Create VLAN 10
- Create VLAN 20
- Configure Fa0/1 as a trunk port
- Describe Fa0/1 as TO-ENG-SW2
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 10
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 20
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname ENG-SW1
vlan 10
name Staff
exit
vlan 20
name Labs
exit
interface fa0/1
switchport mode trunk
description TO-ENG-SW2
exit
interface fa0/2
switchport mode access
switchport access vlan 10
exit
interface fa0/3
switchport mode access
switchport access vlan 20
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### Library annex

**Briefing:** Carry two VLANs between the switches in the Library annex. Name this switch LIB-SW1. Create VLAN 40 (Desk) and VLAN 50 (Public). FastEthernet0/1 is the trunk to LIB-SW2 (describe it as TO-LIB-SW2). FastEthernet0/2 is an access port in VLAN 40, FastEthernet0/3 an access port in VLAN 50. Add a MOTD banner and save.

**Graded:**
- Set the hostname to LIB-SW1
- Create VLAN 40
- Create VLAN 50
- Configure Fa0/1 as a trunk port
- Describe Fa0/1 as TO-LIB-SW2
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 40
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 50
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LIB-SW1
vlan 40
name Desk
exit
vlan 50
name Public
exit
interface fa0/1
switchport mode trunk
description TO-LIB-SW2
exit
interface fa0/2
switchport mode access
switchport access vlan 40
exit
interface fa0/3
switchport mode access
switchport access vlan 50
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### Hospital wing B

**Briefing:** Carry two VLANs between the switches in the Hospital wing B. Name this switch WARD-SW1. Create VLAN 110 (Nurses) and VLAN 120 (Devices). FastEthernet0/1 is the trunk to WARD-SW2 (describe it as TO-WARD-SW2). FastEthernet0/2 is an access port in VLAN 110, FastEthernet0/3 an access port in VLAN 120. Add a MOTD banner and save.

**Graded:**
- Set the hostname to WARD-SW1
- Create VLAN 110
- Create VLAN 120
- Configure Fa0/1 as a trunk port
- Describe Fa0/1 as TO-WARD-SW2
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 110
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 120
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname WARD-SW1
vlan 110
name Nurses
exit
vlan 120
name Devices
exit
interface fa0/1
switchport mode trunk
description TO-WARD-SW2
exit
interface fa0/2
switchport mode access
switchport access vlan 110
exit
interface fa0/3
switchport mode access
switchport access vlan 120
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

### Hard (20 min, up to 100 points)

#### Engineering building

**Briefing:** Build the switch chain in the Engineering building. Name this switch ENG-SW1. Create VLANs 10 (Staff), 20 (Labs) and 30 (Printers). Trunks: FastEthernet0/1 to ENG-SW2 and FastEthernet0/4 to ENG-SW3, described as TO-ENG-SW2 and TO-ENG-SW3; set FastEthernet0/1 to speed 100. Access ports: FastEthernet0/2 in VLAN 10, FastEthernet0/3 in VLAN 20. Secure remote access with the VTY password Sw1tchE and require login, add a MOTD banner, and save.

**Graded:**
- Set the hostname to ENG-SW1
- Create VLAN 10
- Create VLAN 20
- Create VLAN 30
- Configure Fa0/1 as a trunk port
- Describe Fa0/1 as TO-ENG-SW2
- Set Fa0/1 speed to 100
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-ENG-SW3
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 10
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 20
- Set the VTY password to Sw1tchE
- Require login on the VTY lines
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname ENG-SW1
vlan 10
name Staff
exit
vlan 20
name Labs
exit
vlan 30
name Printers
exit
interface fa0/1
switchport mode trunk
description TO-ENG-SW2
speed 100
exit
interface fa0/4
switchport mode trunk
description TO-ENG-SW3
exit
interface fa0/2
switchport mode access
switchport access vlan 10
exit
interface fa0/3
switchport mode access
switchport access vlan 20
exit
line vty 0 4
password Sw1tchE
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### Library annex

**Briefing:** Build the switch chain in the Library annex. Name this switch LIB-SW1. Create VLANs 40 (Desk), 50 (Public) and 60 (Kiosks). Trunks: FastEthernet0/1 to LIB-SW2 and FastEthernet0/4 to LIB-SW3, described as TO-LIB-SW2 and TO-LIB-SW3; set FastEthernet0/1 to speed 100. Access ports: FastEthernet0/2 in VLAN 40, FastEthernet0/3 in VLAN 50. Secure remote access with the VTY password L1bSw and require login, add a MOTD banner, and save.

**Graded:**
- Set the hostname to LIB-SW1
- Create VLAN 40
- Create VLAN 50
- Create VLAN 60
- Configure Fa0/1 as a trunk port
- Describe Fa0/1 as TO-LIB-SW2
- Set Fa0/1 speed to 100
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-LIB-SW3
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 40
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 50
- Set the VTY password to L1bSw
- Require login on the VTY lines
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LIB-SW1
vlan 40
name Desk
exit
vlan 50
name Public
exit
vlan 60
name Kiosks
exit
interface fa0/1
switchport mode trunk
description TO-LIB-SW2
speed 100
exit
interface fa0/4
switchport mode trunk
description TO-LIB-SW3
exit
interface fa0/2
switchport mode access
switchport access vlan 40
exit
interface fa0/3
switchport mode access
switchport access vlan 50
exit
line vty 0 4
password L1bSw
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### Hospital wing B

**Briefing:** Build the switch chain in the Hospital wing B. Name this switch WARD-SW1. Create VLANs 110 (Nurses), 120 (Devices) and 130 (Guests). Trunks: FastEthernet0/1 to WARD-SW2 and FastEthernet0/4 to WARD-SW3, described as TO-WARD-SW2 and TO-WARD-SW3; set FastEthernet0/1 to speed 100. Access ports: FastEthernet0/2 in VLAN 110, FastEthernet0/3 in VLAN 120. Secure remote access with the VTY password W4rdB and require login, add a MOTD banner, and save.

**Graded:**
- Set the hostname to WARD-SW1
- Create VLAN 110
- Create VLAN 120
- Create VLAN 130
- Configure Fa0/1 as a trunk port
- Describe Fa0/1 as TO-WARD-SW2
- Set Fa0/1 speed to 100
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-WARD-SW3
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 110
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 120
- Set the VTY password to W4rdB
- Require login on the VTY lines
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname WARD-SW1
vlan 110
name Nurses
exit
vlan 120
name Devices
exit
vlan 130
name Guests
exit
interface fa0/1
switchport mode trunk
description TO-WARD-SW2
speed 100
exit
interface fa0/4
switchport mode trunk
description TO-WARD-SW3
exit
interface fa0/2
switchport mode access
switchport access vlan 110
exit
interface fa0/3
switchport mode access
switchport access vlan 120
exit
line vty 0 4
password W4rdB
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

## Router-to-Switch Integration

You configure the router.

### Easy (10 min, up to 50 points)

#### Branch office

**Briefing:** Connect the router to the LAN switch at the Branch office. Name the router BRANCH-R1. GigabitEthernet0/0 goes to BRANCH-SW1: give it 192.168.20.1 255.255.255.0 (/24), describe it as TO-BRANCH-SW1, switch it on, and save.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to BRANCH-R1
- Give Gi0/0 the address 192.168.20.1 255.255.255.0
- Describe Gi0/0 as TO-BRANCH-SW1
- Bring Gi0/0 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname BRANCH-R1
interface g0/0
description TO-BRANCH-SW1
ip address 192.168.20.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

#### City hall

**Briefing:** Connect the router to the LAN switch at the City hall. Name the router CITY-R1. GigabitEthernet0/1 goes to CITY-SW1: give it 172.18.0.1 255.255.255.0 (/24), describe it as TO-CITY-SW1, switch it on, and save.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to CITY-R1
- Give Gi0/1 the address 172.18.0.1 255.255.255.0
- Describe Gi0/1 as TO-CITY-SW1
- Bring Gi0/1 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CITY-R1
interface g0/1
description TO-CITY-SW1
ip address 172.18.0.1 255.255.255.0
no shutdown
end
copy running-config startup-config
```

#### Training center

**Briefing:** Connect the router to the LAN switch at the Training center. Name the router TRAIN-R1. GigabitEthernet0/0 goes to TRAIN-SW1: give it 10.50.0.1 255.255.255.128 (/25), describe it as TO-TRAIN-SW1, switch it on, and save.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to TRAIN-R1
- Give Gi0/0 the address 10.50.0.1 255.255.255.128
- Describe Gi0/0 as TO-TRAIN-SW1
- Bring Gi0/0 up (no shutdown)
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname TRAIN-R1
interface g0/0
description TO-TRAIN-SW1
ip address 10.50.0.1 255.255.255.128
no shutdown
end
copy running-config startup-config
```

### Medium (15 min, up to 75 points)

#### Branch office

**Briefing:** Make the Branch office router the LAN's gateway. Name it BRANCH-R1. LAN to BRANCH-SW1: GigabitEthernet0/0 = 192.168.20.1 255.255.255.0 (/24), switched on. ISP link: GigabitEthernet0/1 = 10.0.0.1 255.255.255.252 (/30), switched on, with a default route via 10.0.0.2. Hand out LAN addresses with a DHCP pool named BRANCH-LAN. VTY password cisco123 with login required, a MOTD banner, then save.

**Graded:**
- Set the hostname to BRANCH-R1
- Give Gi0/0 the address 192.168.20.1 255.255.255.0
- Bring Gi0/0 up (no shutdown)
- Give Gi0/1 the address 10.0.0.1 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 10.0.0.2
- Configure a DHCP pool named BRANCH-LAN
- Set the VTY password to cisco123
- Require login on the VTY lines
- Configure a MOTD banner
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
ip route 0.0.0.0 0.0.0.0 10.0.0.2
ip dhcp pool BRANCH-LAN
network 192.168.20.0 255.255.255.0
default-router 192.168.20.1
exit
line vty 0 4
password cisco123
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### City hall

**Briefing:** Make the City hall router the LAN's gateway. Name it CITY-R1. LAN to CITY-SW1: GigabitEthernet0/1 = 172.18.0.1 255.255.255.0 (/24), switched on. ISP link: GigabitEthernet0/0 = 198.51.100.13 255.255.255.252 (/30), switched on, with a default route via 198.51.100.14. Hand out LAN addresses with a DHCP pool named CITY-STAFF. VTY password C1tyHall with login required, a MOTD banner, then save.

**Graded:**
- Set the hostname to CITY-R1
- Give Gi0/1 the address 172.18.0.1 255.255.255.0
- Bring Gi0/1 up (no shutdown)
- Give Gi0/0 the address 198.51.100.13 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 198.51.100.14
- Configure a DHCP pool named CITY-STAFF
- Set the VTY password to C1tyHall
- Require login on the VTY lines
- Configure a MOTD banner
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
ip route 0.0.0.0 0.0.0.0 198.51.100.14
ip dhcp pool CITY-STAFF
network 172.18.0.0 255.255.255.0
default-router 172.18.0.1
exit
line vty 0 4
password C1tyHall
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### Training center

**Briefing:** Make the Training center router the LAN's gateway. Name it TRAIN-R1. LAN to TRAIN-SW1: GigabitEthernet0/0 = 10.50.0.1 255.255.255.128 (/25), switched on. ISP link: GigabitEthernet0/1 = 203.0.113.17 255.255.255.252 (/30), switched on, with a default route via 203.0.113.18. Hand out LAN addresses with a DHCP pool named TRAINEES. VTY password Tr4inMe with login required, a MOTD banner, then save.

**Graded:**
- Set the hostname to TRAIN-R1
- Give Gi0/0 the address 10.50.0.1 255.255.255.128
- Bring Gi0/0 up (no shutdown)
- Give Gi0/1 the address 203.0.113.17 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 203.0.113.18
- Configure a DHCP pool named TRAINEES
- Set the VTY password to Tr4inMe
- Require login on the VTY lines
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname TRAIN-R1
interface g0/0
ip address 10.50.0.1 255.255.255.128
no shutdown
exit
interface g0/1
ip address 203.0.113.17 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 203.0.113.18
ip dhcp pool TRAINEES
network 10.50.0.0 255.255.255.128
default-router 10.50.0.1
exit
line vty 0 4
password Tr4inMe
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

### Hard (20 min, up to 100 points)

#### Branch office

**Briefing:** Route between the VLANs on BRANCH-SW1 at the Branch office. Name the router BRANCH-R1. Switch on GigabitEthernet0/0 (the trunk to BRANCH-SW1) and build router-on-a-stick: sub-interface .10 uses dot1q 10 with 192.168.10.1/24, sub-interface .20 uses dot1q 20 with 192.168.20.1/24. ISP link: GigabitEthernet0/1 = 10.0.0.1/30, switched on, default route via 10.0.0.2. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 10 a DHCP pool named BRANCH-LAN, VTY password cisco123 with login, and save.

**Graded:**
- Set the hostname to BRANCH-R1
- Bring Gi0/0 up (no shutdown)
- Configure Gi0/0.10 for trunking (dot1q VLAN 10)
- Give Gi0/0.10 the address 192.168.10.1 255.255.255.0
- Configure Gi0/0.20 for trunking (dot1q VLAN 20)
- Give Gi0/0.20 the address 192.168.20.1 255.255.255.0
- Give Gi0/1 the address 10.0.0.1 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 10.0.0.2
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named BRANCH-LAN
- Set the VTY password to cisco123
- Require login on the VTY lines
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname BRANCH-R1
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
ip address 10.0.0.1 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 10.0.0.2
ip routing
access-list 1 permit 192.168.10.0 0.0.0.255
access-list 1 permit 192.168.20.0 0.0.0.255
ip nat inside source list 1 interface g0/1 overload
ip dhcp pool BRANCH-LAN
network 192.168.10.0 255.255.255.0
default-router 192.168.10.1
exit
line vty 0 4
password cisco123
login
exit
end
copy running-config startup-config
```

#### City hall

**Briefing:** Route between the VLANs on CITY-SW1 at the City hall. Name the router CITY-R1. Switch on GigabitEthernet0/1 (the trunk to CITY-SW1) and build router-on-a-stick: sub-interface .30 uses dot1q 30 with 172.18.30.1/24, sub-interface .40 uses dot1q 40 with 172.18.40.1/24. ISP link: GigabitEthernet0/0 = 198.51.100.13/30, switched on, default route via 198.51.100.14. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 30 a DHCP pool named CITY-STAFF, VTY password C1tyHall with login, and save.

**Graded:**
- Set the hostname to CITY-R1
- Bring Gi0/1 up (no shutdown)
- Configure Gi0/1.30 for trunking (dot1q VLAN 30)
- Give Gi0/1.30 the address 172.18.30.1 255.255.255.0
- Configure Gi0/1.40 for trunking (dot1q VLAN 40)
- Give Gi0/1.40 the address 172.18.40.1 255.255.255.0
- Give Gi0/0 the address 198.51.100.13 255.255.255.252
- Bring Gi0/0 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 198.51.100.14
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named CITY-STAFF
- Set the VTY password to C1tyHall
- Require login on the VTY lines
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CITY-R1
interface g0/1
no shutdown
exit
interface g0/1.30
encapsulation dot1q 30
ip address 172.18.30.1 255.255.255.0
exit
interface g0/1.40
encapsulation dot1q 40
ip address 172.18.40.1 255.255.255.0
exit
interface g0/0
ip address 198.51.100.13 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 198.51.100.14
ip routing
access-list 1 permit 172.18.30.0 0.0.0.255
access-list 1 permit 172.18.40.0 0.0.0.255
ip nat inside source list 1 interface g0/0 overload
ip dhcp pool CITY-STAFF
network 172.18.30.0 255.255.255.0
default-router 172.18.30.1
exit
line vty 0 4
password C1tyHall
login
exit
end
copy running-config startup-config
```

#### Training center

**Briefing:** Route between the VLANs on TRAIN-SW1 at the Training center. Name the router TRAIN-R1. Switch on GigabitEthernet0/0 (the trunk to TRAIN-SW1) and build router-on-a-stick: sub-interface .50 uses dot1q 50 with 10.50.50.1/24, sub-interface .60 uses dot1q 60 with 10.50.60.1/24. ISP link: GigabitEthernet0/1 = 203.0.113.17/30, switched on, default route via 203.0.113.18. Turn on IP routing, translate the inside networks with NAT overload (PAT), give VLAN 50 a DHCP pool named TRAINEES, VTY password Tr4inMe with login, and save.

**Graded:**
- Set the hostname to TRAIN-R1
- Bring Gi0/0 up (no shutdown)
- Configure Gi0/0.50 for trunking (dot1q VLAN 50)
- Give Gi0/0.50 the address 10.50.50.1 255.255.255.0
- Configure Gi0/0.60 for trunking (dot1q VLAN 60)
- Give Gi0/0.60 the address 10.50.60.1 255.255.255.0
- Give Gi0/1 the address 203.0.113.17 255.255.255.252
- Bring Gi0/1 up (no shutdown)
- Add a static route to 0.0.0.0 0.0.0.0 via 203.0.113.18
- Enable IP routing
- Configure NAT overload (PAT)
- Configure a DHCP pool named TRAINEES
- Set the VTY password to Tr4inMe
- Require login on the VTY lines
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname TRAIN-R1
interface g0/0
no shutdown
exit
interface g0/0.50
encapsulation dot1q 50
ip address 10.50.50.1 255.255.255.0
exit
interface g0/0.60
encapsulation dot1q 60
ip address 10.50.60.1 255.255.255.0
exit
interface g0/1
ip address 203.0.113.17 255.255.255.252
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 203.0.113.18
ip routing
access-list 1 permit 10.50.50.0 0.0.0.255
access-list 1 permit 10.50.60.0 0.0.0.255
ip nat inside source list 1 interface g0/1 overload
ip dhcp pool TRAINEES
network 10.50.50.0 255.255.255.0
default-router 10.50.50.1
exit
line vty 0 4
password Tr4inMe
login
exit
end
copy running-config startup-config
```

## Star Topology

You configure the hub switch.

### Easy (10 min, up to 50 points)

#### Computer lab

**Briefing:** Set up the center of the star in the Computer lab. Every PC plugs into this switch: name it LAB-HUB. Make FastEthernet0/1 and FastEthernet0/2 access ports for the PCs, describe FastEthernet0/1 as PC1, and save.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to LAB-HUB
- Configure Fa0/1 as an access port
- Configure Fa0/2 as an access port
- Describe Fa0/1 as PC1
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LAB-HUB
interface fa0/1
switchport mode access
description PC1
exit
interface fa0/2
switchport mode access
end
copy running-config startup-config
```

#### Campus cafe

**Briefing:** Set up the center of the star in the Campus cafe. Every PC plugs into this switch: name it CAFE-HUB. Make FastEthernet0/2 and FastEthernet0/3 access ports for the PCs, describe FastEthernet0/2 as REGISTER, and save.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to CAFE-HUB
- Configure Fa0/2 as an access port
- Configure Fa0/3 as an access port
- Describe Fa0/2 as REGISTER
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CAFE-HUB
interface fa0/2
switchport mode access
description REGISTER
exit
interface fa0/3
switchport mode access
end
copy running-config startup-config
```

#### Dormitory floor 3

**Briefing:** Set up the center of the star in the Dormitory floor 3. Every PC plugs into this switch: name it DORM-HUB. Make FastEthernet0/3 and FastEthernet0/4 access ports for the PCs, describe FastEthernet0/3 as ROOM301, and save.

**Graded:**
- Enter privileged EXEC mode
- Enter global configuration mode
- Set the hostname to DORM-HUB
- Configure Fa0/3 as an access port
- Configure Fa0/4 as an access port
- Describe Fa0/3 as ROOM301
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname DORM-HUB
interface fa0/3
switchport mode access
description ROOM301
exit
interface fa0/4
switchport mode access
end
copy running-config startup-config
```

### Medium (15 min, up to 75 points)

#### Computer lab

**Briefing:** Put the Computer lab star on its own VLAN. Name the hub switch LAB-HUB and create VLAN 10 (Students). FastEthernet0/1 and FastEthernet0/2 are access ports in VLAN 10. FastEthernet0/4 is the uplink trunk to the gateway router LAB-R1: describe it as TO-LAB-R1. Set the VTY password L4bHub and require login, then save.

**Graded:**
- Set the hostname to LAB-HUB
- Create VLAN 10
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 10
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 10
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-LAB-R1
- Set the VTY password to L4bHub
- Require login on the VTY lines
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LAB-HUB
vlan 10
name Students
exit
interface fa0/1
switchport mode access
switchport access vlan 10
exit
interface fa0/2
switchport mode access
switchport access vlan 10
exit
interface fa0/4
switchport mode trunk
description TO-LAB-R1
exit
line vty 0 4
password L4bHub
login
exit
end
copy running-config startup-config
```

#### Campus cafe

**Briefing:** Put the Campus cafe star on its own VLAN. Name the hub switch CAFE-HUB and create VLAN 30 (Registers). FastEthernet0/1 and FastEthernet0/2 are access ports in VLAN 30. FastEthernet0/4 is the uplink trunk to the gateway router CAFE-R1: describe it as TO-CAFE-R1. Set the VTY password Caf3Hub and require login, then save.

**Graded:**
- Set the hostname to CAFE-HUB
- Create VLAN 30
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 30
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 30
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-CAFE-R1
- Set the VTY password to Caf3Hub
- Require login on the VTY lines
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CAFE-HUB
vlan 30
name Registers
exit
interface fa0/1
switchport mode access
switchport access vlan 30
exit
interface fa0/2
switchport mode access
switchport access vlan 30
exit
interface fa0/4
switchport mode trunk
description TO-CAFE-R1
exit
line vty 0 4
password Caf3Hub
login
exit
end
copy running-config startup-config
```

#### Dormitory floor 3

**Briefing:** Put the Dormitory floor 3 star on its own VLAN. Name the hub switch DORM-HUB and create VLAN 70 (Rooms). FastEthernet0/1 and FastEthernet0/2 are access ports in VLAN 70. FastEthernet0/4 is the uplink trunk to the gateway router DORM-R1: describe it as TO-DORM-R1. Set the VTY password D0rmHub and require login, then save.

**Graded:**
- Set the hostname to DORM-HUB
- Create VLAN 70
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 70
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 70
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-DORM-R1
- Set the VTY password to D0rmHub
- Require login on the VTY lines
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname DORM-HUB
vlan 70
name Rooms
exit
interface fa0/1
switchport mode access
switchport access vlan 70
exit
interface fa0/2
switchport mode access
switchport access vlan 70
exit
interface fa0/4
switchport mode trunk
description TO-DORM-R1
exit
line vty 0 4
password D0rmHub
login
exit
end
copy running-config startup-config
```

### Hard (20 min, up to 100 points)

#### Computer lab

**Briefing:** Run the whole Computer lab star from its hub. Name the switch LAB-HUB. Create VLAN 10 (Students) and VLAN 99 (Teacher). FastEthernet0/1 and FastEthernet0/2 are access ports in VLAN 10, FastEthernet0/3 an access port in VLAN 99; set FastEthernet0/1 and FastEthernet0/2 to speed 100. FastEthernet0/4 is the trunk to the gateway router LAB-R1 (describe it as TO-LAB-R1). VTY password L4bHub with login, a MOTD banner, then save.

**Graded:**
- Set the hostname to LAB-HUB
- Create VLAN 10
- Create VLAN 99
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 10
- Set Fa0/1 speed to 100
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 10
- Set Fa0/2 speed to 100
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 99
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-LAB-R1
- Set the VTY password to L4bHub
- Require login on the VTY lines
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname LAB-HUB
vlan 10
name Students
exit
vlan 99
name Teacher
exit
interface fa0/1
switchport mode access
switchport access vlan 10
speed 100
exit
interface fa0/2
switchport mode access
switchport access vlan 10
speed 100
exit
interface fa0/3
switchport mode access
switchport access vlan 99
exit
interface fa0/4
switchport mode trunk
description TO-LAB-R1
exit
line vty 0 4
password L4bHub
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### Campus cafe

**Briefing:** Run the whole Campus cafe star from its hub. Name the switch CAFE-HUB. Create VLAN 30 (Registers) and VLAN 31 (GuestWiFi). FastEthernet0/1 and FastEthernet0/2 are access ports in VLAN 30, FastEthernet0/3 an access port in VLAN 31; set FastEthernet0/1 and FastEthernet0/2 to speed 100. FastEthernet0/4 is the trunk to the gateway router CAFE-R1 (describe it as TO-CAFE-R1). VTY password Caf3Hub with login, a MOTD banner, then save.

**Graded:**
- Set the hostname to CAFE-HUB
- Create VLAN 30
- Create VLAN 31
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 30
- Set Fa0/1 speed to 100
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 30
- Set Fa0/2 speed to 100
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 31
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-CAFE-R1
- Set the VTY password to Caf3Hub
- Require login on the VTY lines
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname CAFE-HUB
vlan 30
name Registers
exit
vlan 31
name GuestWiFi
exit
interface fa0/1
switchport mode access
switchport access vlan 30
speed 100
exit
interface fa0/2
switchport mode access
switchport access vlan 30
speed 100
exit
interface fa0/3
switchport mode access
switchport access vlan 31
exit
interface fa0/4
switchport mode trunk
description TO-CAFE-R1
exit
line vty 0 4
password Caf3Hub
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

#### Dormitory floor 3

**Briefing:** Run the whole Dormitory floor 3 star from its hub. Name the switch DORM-HUB. Create VLAN 70 (Rooms) and VLAN 71 (Wardens). FastEthernet0/1 and FastEthernet0/2 are access ports in VLAN 70, FastEthernet0/3 an access port in VLAN 71; set FastEthernet0/1 and FastEthernet0/2 to speed 100. FastEthernet0/4 is the trunk to the gateway router DORM-R1 (describe it as TO-DORM-R1). VTY password D0rmHub with login, a MOTD banner, then save.

**Graded:**
- Set the hostname to DORM-HUB
- Create VLAN 70
- Create VLAN 71
- Configure Fa0/1 as an access port
- Assign Fa0/1 to VLAN 70
- Set Fa0/1 speed to 100
- Configure Fa0/2 as an access port
- Assign Fa0/2 to VLAN 70
- Set Fa0/2 speed to 100
- Configure Fa0/3 as an access port
- Assign Fa0/3 to VLAN 71
- Configure Fa0/4 as a trunk port
- Describe Fa0/4 as TO-DORM-R1
- Set the VTY password to D0rmHub
- Require login on the VTY lines
- Configure a MOTD banner
- Save the configuration

**Model answer:**

```
enable
configure terminal
hostname DORM-HUB
vlan 70
name Rooms
exit
vlan 71
name Wardens
exit
interface fa0/1
switchport mode access
switchport access vlan 70
speed 100
exit
interface fa0/2
switchport mode access
switchport access vlan 70
speed 100
exit
interface fa0/3
switchport mode access
switchport access vlan 71
exit
interface fa0/4
switchport mode trunk
description TO-DORM-R1
exit
line vty 0 4
password D0rmHub
login
exit
banner motd #Authorized access only#
end
copy running-config startup-config
```

