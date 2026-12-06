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
};
