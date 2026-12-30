import type { AssessmentGame } from "@/db/schema";

/* ══════════════════════════════════════════════════════════════
   HOW TO PLAY

   The controls card on each game's intro screen: the keys that
   matter in this game, what touch players do, how a question is
   answered here, and one tip.
   ══════════════════════════════════════════════════════════════ */

export type HowTo = {
  /* [key(s), what it does] */
  keys: [string, string][];
  touch: string;
  answer: string;
  tip?: string;
};

export const HOW_TO: Record<AssessmentGame, HowTo> = {
  "network-explorer": {
    keys: [["WASD / arrows", "Walk"], ["E / Space", "Talk to a device or NPC"], ["P", "Pause"]],
    touch: "Drag the joystick to walk; tap Interact next to a device.",
    answer: "Walk up to a glowing device and press E: its question opens in a pop-up.",
  },
  "packet-jumper": {
    keys: [["A D / ← →", "Run"], ["W / ↑ / Space", "Jump (hold for higher)"], ["E", "Reopen a gate's question"], ["P", "Pause"]],
    touch: "Joystick left/right to run, push up to jump, tap Interact at a gate.",
    answer: "Run up to a checkpoint gate or touch a coin: its question opens in a pop-up.",
    tip: "Stomp blobs and winged packets from above; touching them from the side hurts.",
  },
  "subnet-maze": {
    keys: [["WASD / arrows", "Steer (turns are remembered until the next corner)"], ["P", "Pause"]],
    touch: "Flick the joystick to steer.",
    answer: "Every minute or so a ? packet appears below the ghost house: eat it, then run into the packet with the right letter.",
    tip: "Corner pellets (and right answers) turn the ghosts blue: eat them for points. Use the side tunnels to escape.",
  },
  "firewall-defense": {
    keys: [["W S / ↑ ↓", "Move the scanner between lanes"], ["E / Space", "Inspect the lead threat"], ["P", "Pause"]],
    touch: "Joystick up/down to change lanes; tap Interact to inspect.",
    answer: "Inspecting a threat (or letting it reach the wall) opens its question in a pop-up.",
    tip: "HTTPS, DNS and mail are harmless: inspecting them is a false alarm.",
  },
  "router-racing": {
    keys: [["A D / ← →", "Change lane"], ["W / ↑", "Speed up (or take a route sign)"], ["S / ↓", "Brake"], ["E", "Take the route sign at your car"]],
    touch: "Flick the joystick left/right to change lane, up to speed up; tap Interact to take a sign.",
    answer: "At each stop, lettered route signs roll down the lanes. Line up with the right one and press ↑ or E.",
    tip: "Bumping cars slows you; a real crash costs a heart in arcade runs.",
  },
  "door-challenge": {
    keys: [["WASD / arrows", "Walk"], ["E / Space", "Use the ? console, pick a pad"], ["P", "Pause"]],
    touch: "Drag the joystick to walk; tap Interact.",
    answer: "Every minute or so a ? console appears in your room: press E at it, then stand on the right pad and press E.",
    tip: "Grab each room's keycard to open its door. A right answer opens the door for you and gives a short shield.",
  },
  "packet-run": {
    keys: [["W / ↑ / Space", "Jump (hold for higher)"], ["S / ↓", "Duck"], ["P", "Pause"]],
    touch: "Push the joystick up to jump, down to duck.",
    answer: "Every minute or so a router appears ahead. There, lettered packets come along the wire: jump into the right one.",
    tip: "Duck the drones; jump the low storms, run under the high ones. A right answer gives a 6-second shield.",
  },
  "net-cli": {
    keys: [["Type + Enter", "Run a command"], ["?", "List commands"], ["↑", "Repeat an earlier command"]],
    touch: "Tap the terminal to type.",
    answer: "Objectives tick off as soon as the device's configuration matches.",
  },
  "packet-invaders": {
    keys: [["1–5 / click a card", "Choose a defense"], ["Click a cell", "Place it"], ["Arrows / WASD", "Move the cell cursor"], ["Space / E", "Place at the cursor"], ["P", "Pause"]],
    touch: "Tap a card, then tap a cell.",
    answer: "Every minute or so a ? packet drifts down: click it. The lanes freeze; click the packet with the right answer (or press 1–6).",
    tip: "Build bandwidth nodes early. Each lane's first breach triggers its emergency purge; after that, breaches cost hearts.",
  },
  "botnet-boss": {
    keys: [["WASD / arrows", "Move"], ["(automatic)", "Fire"], ["Space / E", "Aimed shot at a shield"], ["P", "Pause"]],
    touch: "Drag the joystick to move; tap Interact for an aimed shot.",
    answer: "Every minute or so a gold ? capsule floats into your area: fly into it, then aim and press Space to shoot the right shield.",
    tip: "Each cycle: the swarm, an elite drone, then the boss with a new attack. A right answer hits everything on screen.",
  },
  "bit-breaker": {
    keys: [["A D / ← →", "Move the paddle"], ["Space / E", "Launch the ball"], ["P", "Pause"]],
    touch: "Joystick left/right to move; tap Interact to launch.",
    answer: "Catch the ? capsule, then move under the brick with the right letter and press Space.",
    tip: "Where the ball hits the paddle decides its angle.",
  },
  "signal-snake": {
    keys: [["WASD / arrows", "Steer"], ["P", "Pause"]],
    touch: "Flick the joystick to steer.",
    answer: "Every minute or so a gold ? packet appears: eat it, then steer into the packet with the right answer's letter.",
    tip: "Grab power-ups (slow-mo, ghost, shrink) and golden packets; use the portals. A right answer gives 8 s of ghost mode.",
  },
  "ping-pong": {
    keys: [["W S / ↑ ↓", "Move your paddle"], ["Space / E", "Serve, or fire at a goal"], ["P", "Pause"]],
    touch: "Joystick up/down to move; tap Interact to serve or fire.",
    answer: "Every minute or so, at the next break between points, goals open in the router's wall: line up with the right one and press Space.",
    tip: "Hit with the edge of your paddle for a sharper angle. Every 5 points you win, the router levels up.",
  },
  "packet-storm": {
    keys: [["WASD", "Move"], ["Mouse", "Aim"], ["Click / hold", "Fire"], ["Arrow keys", "Aim and fire that way"], ["R", "Reload"], ["P", "Pause"]],
    touch: "Drag the joystick to move; tap where you want to shoot.",
    answer: "Every minute or so a gold ? node appears: shoot it when you're ready. The swarm freezes; put the crosshair on the right target and click.",
    tip: "A right answer gives a shield and a power-up. Watch for red portals: that's where malware appears.",
  },
  "data-center-chase": {
    keys: [["WASD / arrows", "Move (noisy)"], ["Shift + move", "Sneak (silent)"], ["E / Space", "Hack a terminal, pull a drive"], ["P", "Pause"]],
    touch: "Drag the joystick to move; push it gently to sneak. Tap Interact to hack or pull.",
    answer: "Grab the 3 gold drives to open each floor's exit. When the terminal blinks, hack it, then stand on the bay with the right letter and press E.",
    tip: "Cameras call every guard to you. A right answer sets off an EMP that knocks guards and cameras out for 6 seconds.",
  },
  "net-strike": {
    keys: [["WASD / arrows", "Move and aim (8 ways); ↓ to lie prone"], ["J", "Shoot"], ["K", "Jump"], ["L or 1–4", "Switch defense: AV · FW · IPS · VPN"], ["P", "Pause"]],
    touch: "Joystick to move and aim (push up to jump), Interact to shoot, tap a defense at the bottom to switch. Gamepads work too.",
    answer: "No questions: your guns are Module 1's defenses. Threats are immune to the wrong ones and keep coming after you until the right one stops them. Switch before you hit a threat: the first defense that hits it is what counts.",
    tip: "Your first run starts with a short practice round (not graded; Skip practice ends it). Antivirus for malware (virus, worm, Trojan, spyware). Firewall for attackers and floods. IPS for zero-days. VPN against eavesdroppers. Hit a worm with the wrong gun and it copies itself.",
  },
  "console-quest": {
    keys: [["WASD / arrows", "Walk"], ["J / Space", "Swing your blade"], ["E / K / Enter", "Talk to Ma'am Lia (quests) · run a job at a terminal"], ["Stairs", "Down: enable, configure terminal, interface · Up: disable, exit · end pad: back to Switch#"], ["P", "Pause"]],
    touch: "Joystick to walk; Interact talks to Ma'am Lia or uses the terminal when you're next to one, and swings your blade otherwise. Gamepads work too.",
    answer: "No questions: Ma'am Lia, the senior admin in the lobby, gives you each job as a quest. Each floor of the dungeon is an IOS mode: take the job to the floor whose mode can do it, run it at that floor's terminal, then go back to her to turn it in. The first floor you try a job on is what counts.",
    tip: "Your first run starts with a short practice round (not graded; Skip practice ends it). Ping, traceroute and enable: User EXEC (floor 1). Saving (copy run start), show running-config, reload: Privileged EXEC (floor 2). Hostname, enable secret, banner motd, password encryption: Global config (floor 3). no shutdown, ip address, line passwords: Interface / line config (floor 4).",
  },
  "stack-drop": {
    keys: [["← → / A D", "Move the crane"], ["Space / ↓ / Enter", "Drop the piece"], ["C / ↑ / Shift", "Hold (swap with the held piece)"]],
    touch: "Joystick left/right moves the crane; Interact drops; push the joystick up to hold. Gamepads: A drops, Y holds.",
    answer: "No questions: you build the PDU. Headers go on the data's left end, the Ethernet trailer on its right end, and pieces that don't belong go in a bin. Each piece's first drop is what counts.",
    tip: "Your first run starts with a short practice round (not graded; Skip practice ends it). Order: data → TCP/UDP header (segment) → IP header (packet) → Ethernet header + trailer (frame). Another network? The frame goes to the gateway's MAC, but the IP header keeps the server's IP. Web, email and FTP use TCP; DNS and TFTP use UDP.",
  },
  "signal-racer": {
    keys: [["← → / A D", "Steer (the car speeds up on its own)"], ["↓ / S", "Brake"], ["P", "Pause"]],
    touch: "Joystick left/right to steer, pull it down to brake. Gamepads work too.",
    answer: "No questions: before each place the road splits into four lanes, each signed with a medium. Steer into the lane with the right medium for the place ahead. The lane you're in under the sign is what counts.",
    tip: "Motors (EMI): STP. Tens of kilometres: single-mode fiber (laser). A few hundred metres between buildings: multimode fiber (LED). Cable TV: coax. A desk: UTP. Laptops moving around: Wi-Fi. Earbuds: Bluetooth. Battery sensors: Zigbee. Wireless across a city: WiMAX.",
  },
  "bit-blaster": {
    keys: [["← → / A D", "Move your fighter"], ["Space / J", "Fire: flip the bit you hit"], ["↓ / S / Enter", "TRANSMIT the number you built"]],
    touch: "Joystick left/right to move; Interact fires; pull the joystick down or tap TRANSMIT to send. Gamepads: A fires, B transmits.",
    answer: "No questions and no options: each alien is a bit place (128 64 32 16 8 4 2 1). Shoot to flip bits until the binary matches the target, then transmit. Your first transmit for each number is what counts.",
    tip: "Subtract the biggest place value that fits: 162 − 128 = 34, 34 − 32 = 2 → 128 + 32 + 2 = 1010 0010. For hex, each digit is a nibble: 0xA2 → A = 1010, 2 = 0010.",
  },
  "cable-crew": {
    keys: [["Arrows / WASD", "Walk (laying cable as you go)"], ["Space / E / Enter", "Take a spool, start or finish a cable"], ["← → then Space", "Crimp: pick and swap wires, then CRIMP (C)"]],
    touch: "Joystick to walk; Interact to use things. In the crimp view, tap a wire, tap another to swap, then tap CRIMP.",
    answer: "No questions: you build each link. Pick the spool, lay the route, crimp the plug. The link tester's first result for each work order is what counts; a failed link is pulled out so you can rebuild it.",
    tip: "Your first run starts with a short practice round (not graded; Skip practice ends it). UTP and STP stop at 100 m. Electrical noise (the motor room, the lift motor) ruins unshielded UTP. Fiber goes far: multimode for a few hundred metres, single-mode for kilometres. Coax for cable TV. Devices that move need wireless. T568B: white-orange, orange, white-green, blue, white-blue, green, white-brown, brown.",
  },
  "arp-bomber": {
    keys: [["Arrows / WASD", "Walk the maze"], ["Space / J", "Drop an ARP request bomb (a broadcast)"], ["Walk into a device", "Hand it the frame"]],
    touch: "Joystick to walk; Interact drops a bomb. Walk into a device to hand it the frame.",
    answer: "No questions: bombs are ARP requests, and every device the blast reaches replies with its MAC (into your ARP cache). Then carry the frame to the device that should get it. The first device you hand each frame to is what counts.",
    tip: "Same network (192.168.10.x): the frame goes straight to that host. Another network: it goes to the default gateway, R1, even though the IP packet keeps the far address. Watch for hosts that share the last octet. Cache entries expire: ARP again. IPv6 uses Neighbor Solicitation / Advertisement for the same job.",
  },
  "binary-dead": {
    keys: [["0–9, A–F", "Type the conversion"], ["Backspace", "Fix a digit"], ["Enter / Space", "Fire"]],
    touch: "Use the keypad at the bottom: tap the digits, then FIRE.",
    answer: "No questions and no options: each zombie holds a number and the base to convert it to. Type the whole answer and fire. Your first shot at each zombie is what counts; one that reaches you first counts as missed.",
    tip: "Your first run starts with a short practice round (not graded; Skip practice ends it). Binary place values: 128 64 32 16 8 4 2 1. One hex digit = 4 bits: 0xA2 → A = 1010, 2 = 0010. Hex to decimal: first digit × 16 + second digit.",
  },
  "packet-courier": {
    keys: [["Arrows / WASD", "Drive"], ["Type an IP + Enter", "Shout it through the megaphone (ARP request)"], ["N / R", "IPv6: Neighbor Solicitation for the parcel / Router Solicitation"], ["E / Space", "Hand over the parcel at a door · pick up the next at the depot"]],
    touch: "Joystick drives; the keypad types the IP and SHOUTs; Interact hands over the parcel at the door you're parked at.",
    answer: "No questions: every house shows its IP. Shout an IP: only its owner answers with its MAC, which goes in your notebook. Then hand the parcel over at a door whose MAC you know. IPv6 parcels don't use ARP: press NS (Neighbor Solicitation) for the parcel's address, or RS (Router Solicitation) to find the router. The first door you hand each parcel to is what counts.",
    tip: "Your first run starts with a short practice round (not graded; Skip practice ends it). Drive on the road: the grass slows you down, and traffic bumps you. Notes in the notebook fade, so you may need to shout again.",
  },
  "night-shift": {
    keys: [["Mouse at the edges / A D", "Look left and right"], ["Space", "Camera tablet (1–5 switch cams; CAM 5 = network status)"], ["T", "R1's console on the laptop (Shift+Tab: S1 · ✕ Close laptop or click outside it to close)"], ["Q / E", "Close the door / the vent"], ["Z / C", "Door light / vent light"]],
    touch: "Needs a keyboard: you type real router commands.",
    answer: "No questions: you keep the network alive from 12 AM to 6 AM. Tickets open through the night (what's broken, never the command). Fix each one by typing real IOS commands on R1 or S1; the gremlin it sent flees. Closed doors hold gremlins back but drain power. Each ticket counts once: fixed before its gremlin got in, or not. Near dawn the power cuts and R1 reboots into its startup-config.",
    tip: "Your first run starts with a short practice round (not graded; Skip practice ends it). show ip interface brief and show running-config tell you what's wrong. ? lists the commands of the mode you're in, and Tab completes a word. The review at the end shows the fix for every ticket you missed.",
  },
  "net-defense": {
    keys: [["Click a defense, then a build spot", "Build it"], ["Click a built defense", "Upgrade or sell it"], ["Esc / right-click", "Cancel"], ["Space / Enter", "Send the wave"]],
    touch: "Tap a defense in the toolbar, then a build spot; tap a built defense to upgrade or sell it; tap Send wave.",
    answer: "No questions: threats walk the path from the internet to your servers. Build defenses beside the path; each one fires at what comes in range, but only hurts its own kind of threat (the rest show IMMUNE). The card at the top says what each wave brings, including a crew digging near the main cable. Each wave counts once: held (nothing reached the servers and they stayed up) or not.",
    tip: "Your first run starts with a short practice wave (not graded; Skip practice ends it). Point at a defense to read what it does. Zero-day attacks pop out of the unknown hole halfway along the path. 2× speeds a wave up; you can build during a wave.",
  },
  "frame-slicer": {
    keys: [["Drag a SRC tag up into the table", "Learn the source MAC on its port"], ["Swipe across a frame", "Slice it where this shift's forwarding method stops reading"], ["Grab a sliced frame, then fling or drop it", "Into an OUT tube, the FLOOD ring or the BIN"], ["Enter / click", "Open the ports (start a shift)"]],
    touch: "The same with your finger: drag tags, swipe through frames, flick sliced frames at their target.",
    answer: "No questions: for every frame, learn its source MAC, slice it where the forwarding method reads to (cut-through: after the destination MAC; fragment-free: at the 64-byte mark; store-and-forward: after the FCS), then send it out the port the MAC table gives, flood it (unknown unicast, broadcast, multicast), or bin it (bad FCS in store-and-forward, runts in fragment-free and store-and-forward). The slice and what you do with each frame are what count.",
    tip: "Your first run starts with a short practice (not graded; Skip practice ends it). Learn every SRC tag: the table is what tells you where frames go. Frames hang near the top for a moment; a frame that falls back is lost.",
  },
  "route-architect": {
    keys: [["Drag from the parts tray", "Place a device (drag it back to the tray to remove it)"], ["Drag a port onto a device", "Cable it (copper or serial, by the port) · ✕ on a cable removes it"], ["Drag a PC's GW tag onto a router port", "Set its default gateway"], ["Drag a network chip onto a router port", "Add a route out that port (ROUTER tab; Default = 0.0.0.0/0)"], ["Click a router", "Its routing table · ✕ removes a route"]],
    touch: "The same with your finger: drag parts, ports, GW tags and network chips; tap a router; tap SEND.",
    answer: "No questions: build the network from the parts tray so every packet on the job card arrives. Cable each router port to the network the addressing table gives it, give every PC a default gateway on its own network, add static routes to remote networks out the port toward the next router, default routes toward the ISP, a more specific route where a summary sends traffic the wrong way, and break routing loops. Every packet of each level's first SEND is what counts.",
    tip: "Your first run starts with a short practice (not graded; Skip practice ends it). Check the ADDRESSING tab before you cable, and each router's table before you send. After the graded send you can fix things and send again to see it work.",
  },
  "hop-runner": {
    keys: [["← → / A D", "Change lanes"], ["↑ / W / Space", "Jump (over noise canisters)"], ["↓ / S", "Slide (under collision bars)"]],
    touch: "Push the stick left or right to change lanes, up to jump, down to slide.",
    answer: "No questions: run through each gate in the right lane. At the source host's gate: ITSELF (loopback), LOCAL network or DEFAULT GATEWAY. At a router's gate, read its routing table (top right) and take the exit interface of the longest match for the destination in your header, the default route (S*) if nothing else matches, or DROP when there's no route or the packet arrives with TTL 1. The first lane you take at each gate is what counts.",
    tip: "Your first run starts with a short practice packet (not graded; Skip practice ends it). A wrong lane loses the packet and sends you round to that gate again. Hitting obstacles costs integrity but not marks.",
  },
  "switch-rush": {
    keys: [["Arrows / WASD", "Move"], ["E / Space", "Grab a frame at a port door · with a frame: send it out a door, flood it on the FLOOD pad, discard it at the bin, check it at the scanner · flip the method lever"], ["Enter", "Open the ports (start the shift)"]],
    touch: "Drag the stick to move; tap the use button to grab, send, flood, scan or flip the lever; tap Open the ports.",
    answer: "No questions: grab each frame (its source MAC is learned on the MAC address table), then send it out the port the table gives for its destination, or flood it when the destination is unknown, a broadcast (FF-FF-FF-FF-FF-FF) or a multicast (01-00-5E… / 33-33…). Before each shift, set the forwarding method the brief calls for. In store-and-forward mode, check each frame at the FCS scanner first and discard any with errors. What happens to each frame, and the method for each shift, are what count.",
    tip: "Your first run starts with a short practice shift (not graded; Skip practice ends it). Keep moving: a port holds only a few frames, and a full one loses the next frame. Watch the MAC table grow as frames come in.",
  },
  "collision-course": {
    keys: [["Arrows / WASD", "Move"], ["E / Space", "Use the wardrobe (build your frame)"], ["R", "Request to send (wireless halls)"], ["Backspace / Esc", "Remove the last piece / close the wardrobe"]],
    touch: "Drag the stick to move, tap the use button at a wardrobe, tap Request to send at a wireless hall.",
    answer: "No questions: in each room, build the frame for the next link at the wardrobe, then cross the link the way it works. Hub corridors are shared: go only while the line activity says CLEAR. Wireless halls: request to send, then go on the clear to send. Switch hallways and the serial WAN bridge: just go. The first frame you take onto each link, and how you enter each shared link, are what count.",
    tip: "Your first run starts with a short practice (not graded; Skip practice ends it). Dodge the noise sparks: a hit frame fails the FCS check at the next device and has to be sent again. A guard sends a wrong frame back to the wardrobe.",
  },
  "frame-express": {
    keys: [["Click the yard buttons", "Couple a car (engine first) · ↶ uncouples the last one"], ["Signal box", "Request to send · SEND TRAIN"], ["Arrivals", "Check FCS · Unload cargo · Scrap it"]],
    touch: "Tap the yard and signal box buttons.",
    answer: "No questions: build the train for the next line (engine, TO, FROM, type, cargo, FCS caboose), then send it the way that line works: on a hub line only while the line is clear, on wireless after a clear to send, any time on switch and serial lines. At each router, check the arriving train's FCS, then unload it or scrap it. The first train you send for each hop, how you send it, and the first thing you do with each arrival are what count.",
    tip: "Your first run starts with a short practice order (not graded; Skip practice ends it). A wrong train is rejected without saying why; the review at the end goes through every mistake.",
  },
  "frame-forge": {
    keys: [["Arrows / WASD", "Walk"], ["E / Space / Enter", "Use the station you're facing: take, stamp, ship · put anything down on (or pick it up from) an empty counter"]],
    touch: "Joystick walks; Interact uses the station you're facing.",
    answer: "No questions: you build the frames. Each order is a packet crossing three links (host → R1 → R2 → host). For each hop, put a frame shell on the workbench and add the pieces in order (the TO and FROM tags are printed for that hop, the type stamps, and the packet you call in at the INBOUND hatch), seal it at the CRC machine, and ship it at the chute. At each router the frame comes back to the INBOUND hatch: deal with it before building the next frame. The first frame you ship for each hop, and the first thing you do with each frame that arrives, are what count.",
    tip: "A first run starts with a short practice order (not graded) that shows what every station does; you can skip it. A wrong frame is rejected without saying why; the review at the end goes through every mistake. The timer only affects your score.",
  },
  "frame-hero": {
    keys: [["D F J K", "Play the four lanes (also 1–4 or the arrow keys)"]],
    touch: "Tap a lane to play it.",
    answer: "No questions: the song is the test. Each lane is a station and each gem a frame it sends; play them as they cross the line. The song moves across links (a hub, a switch, wireless, a serial link). When two stations want to send at the same moment, play what that link allows. Frames marked CRC ✗ arrived corrupted. Your first time through each of those moments is what counts; the rest of the notes are for score and combo.",
    tip: "Mistakes aren't explained during the song: the review at the end goes through each one.",
  },
  "mac-table-rush": {
    keys: [["1–8", "Forward out that port"], ["F", "Flood (every port but the one it came in)"], ["D", "Drop (filter)"], ["P", "Pause"]],
    touch: "Tap a port to forward, or the Flood and Drop buttons.",
    answer: "No questions: each frame is the test. The switch learns the source MAC first, then you decide where the frame goes before its timer runs out.",
    tip: "Destination in the table on another port: forward. Not in the table, or a broadcast: flood. On the same port it came in: drop.",
  },
};
