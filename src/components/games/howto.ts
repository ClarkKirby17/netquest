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
    tip: "Jump on blobs to stomp them; touching them from the side hurts.",
  },
  "subnet-maze": {
    keys: [["WASD / arrows", "Walk"], ["E / Space", "Answer a locked door"], ["P", "Pause"]],
    touch: "Drag the joystick to walk; tap Interact at a door.",
    answer: "Each locked door and key opens a question in a pop-up. Answering a door scares the ghosts away.",
    tip: "Ghosts are always slower than you. Use the loops to run around them.",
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
    keys: [["WASD / arrows", "Walk"], ["E / Space", "Use a door, pick a pad"], ["P", "Pause"]],
    touch: "Drag the joystick to walk; tap Interact.",
    answer: "Press E at a door: lettered pads light up on the floor. Stand on the right one and press E.",
    tip: "Walking over a pad never picks it. Watch the drones and laser gates.",
  },
  "packet-run": {
    keys: [["W / ↑ / Space", "Jump (hold for higher)"], ["S / ↓", "Duck"], ["P", "Pause"]],
    touch: "Push the joystick up to jump, down to duck.",
    answer: "At each router, lettered packets come along the wire. Jump into the right one.",
    tip: "Read the storms: duck the middle ones, jump the low ones, run under the high ones.",
  },
  "net-cli": {
    keys: [["Type + Enter", "Run a command"], ["?", "List commands"], ["↑", "Repeat an earlier command"]],
    touch: "Tap the terminal to type.",
    answer: "Objectives tick off as soon as the device's configuration matches.",
  },
  "packet-invaders": {
    keys: [["A D / ← →", "Move"], ["(automatic)", "Fire"], ["Space / E", "Aimed shot while answers are out"], ["P", "Pause"]],
    touch: "Joystick left/right to move; tap Interact for an aimed shot.",
    answer: "Shoot the ? capsule, then shoot the ship wearing the right answer's letter (or press 1–6).",
    tip: "Auto-fire stops while answers are out, so nothing gets picked by accident.",
  },
  "botnet-boss": {
    keys: [["WASD / arrows", "Move"], ["(automatic)", "Fire"], ["Space / E", "Aimed shot at a shield"], ["P", "Pause"]],
    touch: "Drag the joystick to move; tap Interact for an aimed shot.",
    answer: "Break the boss's firewall, then shoot the lettered shield with the right answer.",
    tip: "Every phase brings a new attack pattern. Keep moving.",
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
    answer: "Eat the ? packet, then steer into the packet with the right answer's letter.",
    tip: "Walls, your tail and firewall blocks cost a heart in arcade runs.",
  },
  "ping-pong": {
    keys: [["W S / ↑ ↓", "Move your paddle"], ["Space / E", "Serve, or fire at a goal"], ["P", "Pause"]],
    touch: "Joystick up/down to move; tap Interact to serve or fire.",
    answer: "Charge the rally with returns, then line up with the right goal and press Space.",
    tip: "Hit the ball with the edge of your paddle for a sharper angle.",
  },
  "packet-storm": {
    keys: [["WASD", "Move"], ["Mouse", "Aim"], ["Click / hold", "Fire"], ["Arrow keys", "Aim and fire that way"], ["R", "Reload"], ["P", "Pause"]],
    touch: "Drag the joystick to move; tap where you want to shoot.",
    answer: "Clear the wave, then put the crosshair on the right target and click (single shots).",
    tip: "Grab power-ups: spread, rapid fire, piercing shots and a shield.",
  },
  "data-center-chase": {
    keys: [["WASD / arrows", "Move (noisy)"], ["Shift + move", "Sneak (silent)"], ["E / Space", "Hack a terminal, pull a drive"], ["P", "Pause"]],
    touch: "Drag the joystick to move; push it gently to sneak. Tap Interact to hack or pull.",
    answer: "Hack the terminal, then stand on the drive bay with the right letter and press E.",
    tip: "Stay out of the flashlight cones and hide in a cable closet if a guard spots you.",
  },
};
