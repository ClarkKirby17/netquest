import { z } from "zod";
import type { AssessmentGame, GameQuestionType } from "@/db/schema";

/* ══════════════════════════════════════════════════════════════
   GAME CATALOGUE

   One place that describes the five assessment games: their names,
   their settings, and the objects questions can attach to. The admin
   form, the server actions and (later) the Phaser games all read it.

   No database or Phaser imports here, so it is safe anywhere.
   ══════════════════════════════════════════════════════════════ */

export const ASSESSMENT_GAMES = [
  "network-explorer",
  "packet-jumper",
  "subnet-maze",
  "firewall-defense",
  "router-racing",
  "door-challenge",
  "packet-run",
  "net-cli",
  "packet-invaders",
  "botnet-boss",
  "bit-breaker",
  "signal-snake",
  "ping-pong",
  "packet-storm",
  "data-center-chase",
  "mac-table-rush",
  "net-strike",
  "console-quest",
  "stack-drop",
  "signal-racer",
  "bit-blaster",
  "cable-crew",
  "arp-bomber",
  "binary-dead",
  "packet-courier",
  "frame-hero",
  "frame-forge",
  "night-shift",
  "net-defense",
  "frame-express",
  "collision-course",
  "switch-rush",
  "hop-runner",
  "route-architect",
  "frame-slicer",
] as const satisfies readonly AssessmentGame[];

export function isAssessmentGame(v: string): v is AssessmentGame {
  return (ASSESSMENT_GAMES as readonly string[]).includes(v);
}

/* A setting is declared once; the form and the validator are built
   from the declaration, so they can never disagree. */
export type SettingField =
  | {
      key: string;
      label: string;
      kind: "select";
      options: readonly { value: string; label: string }[];
      default: string;
      help?: string;
    }
  | {
      key: string;
      label: string;
      kind: "number";
      min: number;
      max: number;
      default: number;
      help?: string;
    }
  | { key: string; label: string; kind: "boolean"; default: boolean; help?: string };

export type GameInfo = {
  name: string;
  tagline: string;
  blurb: string;
  /* Which kind of object a question sits on, in the admin's words. */
  anchorNoun: string;
  /* Question types the game's interaction supports. */
  questionTypes: readonly GameQuestionType[];
  settings: readonly SettingField[];
  /* Object keys a question can attach to, for the given settings. */
  anchors: (settings: Record<string, unknown>) => { key: string; label: string }[];
  /* How a run ends: when every question is answered, or when the player
     reaches the game's goal (unanswered questions then score 0). */
  endsWhen: "all-answered" | "goal";
  /* Publishing is refused until the game itself exists, so a published
     assessment can never lock students out of a module. Flipped to true
     as each game ships (Network Explorer in Phase 5, the rest in Phase 7). */
  playable: boolean;
  /* Only offered for arcade games (not as a module's final assessment). */
  arcadeOnly?: boolean;
  /* A terminal, not a Phaser world: no questions, the admin sets CLI
     objectives instead and the server grades the typed commands. */
  terminal?: boolean;
  /* The player can get hit, so arcade runs get 3 lives (a heart meter;
     the run ends at 0). Module games never end on lives. */
  hasLives?: boolean;
  /* Single-answer questions are answered inside the game: the answers
     become objects to shoot, catch or steer into. Matching and ordering
     questions still open the pop-up. */
  inWorldAnswers?: boolean;
  /* Questions come on a play-time timer (see the "pacing" setting) instead
     of at every wave/room; the run ends with a short final stretch. */
  timedQuestions?: boolean;
  /* No questions: the game itself is the test. The scene records each
     decision; the server rebuilds the run from the session's seed and
     grades the decisions (lib/skill). `noun` names what's scored. */
  /* typing: the scene takes free typing (letters), so the P pause key is off. */
  skill?: { noun: string; short: string; touch?: boolean; typing?: boolean };
};

const SPEED = {
  key: "moveSpeed",
  label: "Movement speed",
  kind: "select",
  options: [
    { value: "slow", label: "Slow" },
    { value: "normal", label: "Normal" },
    { value: "fast", label: "Fast" },
  ],
  default: "normal",
} as const satisfies SettingField;

const PACING = {
  key: "questionGap",
  label: "Seconds between questions",
  kind: "number",
  min: 5,
  max: 600,
  default: 60,
  help: "Seconds of play before each question (paused time doesn't count). A question waits as an item in the game; students grab it when ready, or it opens by itself 20 s later.",
} as const satisfies SettingField;

/* Before questionGap was a number it was a choice; old saved games keep their pace. */
const LEGACY_PACING: Record<string, number> = { relaxed: 90, normal: 60, intense: 40 };

const DIFFICULTY = {
  key: "difficulty",
  label: "Default difficulty",
  kind: "select",
  options: [
    { value: "easy", label: "Easy" },
    { value: "medium", label: "Medium" },
    { value: "hard", label: "Hard" },
  ],
  default: "easy",
  help: "Players choose Easy, Medium or Hard on the start screen; this is the one picked to begin with. Affects the world (obstacles, speed), never the pass mark.",
} as const satisfies SettingField;

function numbered(prefix: string, label: string, n: number) {
  return Array.from({ length: n }, (_, i) => ({
    key: `${prefix}-${i + 1}`,
    label: `${label} ${i + 1}`,
  }));
}

const ALL_TYPES = [
  "multiple_choice", "true_false", "matching", "ordering",
  "scenario", "route_selection", "decision",
] as const satisfies readonly GameQuestionType[];

export const GAMES: Record<AssessmentGame, GameInfo> = {
  "network-explorer": {
    name: "Network Explorer",
    tagline: "Explore the lab. Every device has a question.",
    blurb:
      "A top-down walk through a networking lab, office or data center. Students approach devices and press E (or tap) to answer.",
    anchorNoun: "Device",
    questionTypes: ALL_TYPES,
    settings: [
      {
        key: "map",
        label: "Map",
        kind: "select",
        options: [
          { value: "lab", label: "Networking lab" },
          { value: "office", label: "Office floor" },
          { value: "datacenter", label: "Data center" },
        ],
        default: "lab",
      },
      {
        key: "requiredInteractions",
        label: "Devices to complete",
        kind: "number",
        min: 0,
        max: 30,
        default: 0,
        help: "0 = every device with a question.",
      },
      SPEED,
    ],
    anchors: (s) => {
      const map = String(s.map ?? "lab");
      const devices: [string, string, number][] =
        map === "datacenter"
          ? [["server", "Server", 6], ["switch", "Switch", 3], ["router", "Router", 2], ["firewall", "Firewall", 1]]
          : map === "office"
            ? [["pc", "Computer", 6], ["ap", "Wireless AP", 2], ["switch", "Switch", 1], ["router", "Router", 1], ["modem", "Modem", 1]]
            : [
                ["router", "Router", 2], ["switch", "Switch", 2], ["server", "Server", 1],
                ["pc", "Computer", 3], ["modem", "Modem", 1], ["firewall", "Firewall", 1],
                ["ap", "Wireless AP", 1], ["cable", "Cable rack", 1],
              ];
      return devices.flatMap(([prefix, label, n]) => numbered(prefix, label, n));
    },
    endsWhen: "all-answered",
    playable: true, // Phase 5
  },

  "packet-jumper": {
    name: "Packet Jumper",
    tagline: "Platform through the stack.",
    blurb:
      "A side-scrolling platformer. Questions wait at checkpoints and on collectibles. Falling only sends you back to the last checkpoint.",
    anchorNoun: "Checkpoint",
    questionTypes: ALL_TYPES,
    settings: [
      {
        key: "level",
        label: "Level",
        kind: "select",
        options: [
          { value: "osi-tower", label: "OSI tower" },
          { value: "tcp-highway", label: "TCP/IP highway" },
        ],
        default: "osi-tower",
      },
      DIFFICULTY,
      {
        key: "lives",
        label: "Lives",
        kind: "number",
        min: 1,
        max: 9,
        default: 3,
        help: "Losing lives only costs bonus XP. It never fails the assessment.",
      },
      { key: "collectibles", label: "Collectibles", kind: "boolean", default: true },
      SPEED,
    ],
    anchors: () => [...numbered("checkpoint", "Checkpoint", 10), ...numbered("collectible", "Collectible", 10)],
    endsWhen: "goal",
    playable: true, // Phase 7
    hasLives: true,
  },

  "subnet-maze": {
    name: "Subnet Maze",
    tagline: "Eat the packets, dodge the ghosts.",
    blurb:
      "Pac-Man style: eat every packet while four ghosts hunt you; firewall pellets turn them blue. Every minute or so a ? packet appears: eat it, then run into the packet with the right answer.",
    anchorNoun: "Question",
    questionTypes: ALL_TYPES,
    settings: [{ ...DIFFICULTY, help: "Faster ghosts that leave the house sooner, shorter blue time. Never changes the pass mark." }, PACING, SPEED],
    anchors: () => numbered("door", "Question", 20),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "firewall-defense": {
    name: "Firewall Defense",
    tagline: "Decide what gets through.",
    blurb:
      "Threats approach the network in waves. Each one pauses while the student picks a rule or identifies the traffic.",
    anchorNoun: "Threat",
    questionTypes: ALL_TYPES,
    settings: [
      { key: "waves", label: "Waves", kind: "number", min: 1, max: 10, default: 3 },
      {
        key: "difficulty",
        label: "Default difficulty",
        kind: "select",
        options: [
          { value: "easy", label: "Easy" },
          { value: "normal", label: "Normal" },
          { value: "hard", label: "Hard" },
        ],
        default: "normal",
        help: "Players choose on the start screen; this is the one picked to begin with. More harmless traffic to tell apart, faster arrivals; on Hard threats can switch lanes. Never changes the pass mark.",
      },
      {
        key: "threatSpeed",
        label: "Threat speed",
        kind: "select",
        options: [
          { value: "slow", label: "Slow" },
          { value: "normal", label: "Normal" },
          { value: "fast", label: "Fast" },
          { value: "rapid", label: "Rapid" },
        ],
        default: "slow",
        help: "How fast threats cross and how often they arrive. They still freeze while a question is open.",
      },
    ],
    anchors: () => [...numbered("threat", "Threat", 20), ...numbered("rule-choice", "Rule decision", 10)],
    endsWhen: "all-answered",
    playable: true, // Phase 7
  },

  "router-racing": {
    name: "Router Racing",
    tagline: "Pick the route, reach the network.",
    blurb:
      "Drive a packet-car through intersections. Each one asks which route a destination takes.",
    anchorNoun: "Intersection",
    questionTypes: ALL_TYPES,
    settings: [
      { ...DIFFICULTY, help: "Denser, faster traffic and more hazards as the race goes on. Never changes the pass mark." },
      {
        key: "track",
        label: "Track",
        kind: "select",
        options: [
          { value: "campus", label: "Campus network" },
          { value: "isp", label: "ISP backbone" },
        ],
        default: "campus",
      },
      {
        key: "spacing",
        label: "Distance between stops",
        kind: "select",
        options: [
          { value: "short", label: "Short (~5 s of driving)" },
          { value: "medium", label: "Medium (~9 s)" },
          { value: "long", label: "Long (~14 s)" },
        ],
        default: "medium",
      },
      {
        key: "traffic",
        label: "Traffic",
        kind: "select",
        options: [
          { value: "light", label: "Light" },
          { value: "normal", label: "Normal" },
          { value: "heavy", label: "Heavy" },
        ],
        default: "normal",
        help: "Bumping into traffic only slows the car down.",
      },
      {
        key: "powerups",
        label: "Power-ups",
        kind: "boolean",
        default: true,
        help: "Turbo, shield and route-flush pickups on the road. They only affect the drive, never the score.",
      },
      SPEED,
    ],
    anchors: () => [...numbered("intersection", "Intersection", 12), ...numbered("checkpoint", "Checkpoint", 6)],
    endsWhen: "goal",
    playable: true, // Phase 7
    hasLives: true,
    inWorldAnswers: true,
  },

  "door-challenge": {
    name: "Door Challenge",
    tagline: "Every room is a challenge.",
    blurb:
      "A corridor of server rooms, each a different challenge: laser gates, turrets, drones, crushers, dark rooms. Grab each keycard to open the door. Every minute or so a ? console appears: stand on the pad with the right answer.",
    anchorNoun: "Door",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING, SPEED],
    anchors: () => numbered("door", "Door", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "packet-run": {
    name: "Packet Run",
    tagline: "You are the packet.",
    blurb:
      "An endless runner along the wire. Jump collisions, duck the drones and broadcast storms. Every minute or so a router appears: jump to grab the packet with the right answer.",
    anchorNoun: "Router",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING, SPEED],
    anchors: () => numbered("router", "Router", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "net-cli": {
    name: "Net CLI",
    tagline: "A real terminal, a real mission.",
    blurb:
      "Configure a simulated router from the command line. You set the objectives; any valid way to reach the right configuration counts.",
    anchorNoun: "Objective",
    questionTypes: [],
    settings: [],
    anchors: () => [],
    endsWhen: "all-answered",
    playable: true,
    terminal: true,
  },

  "packet-invaders": {
    name: "Firewall Garden",
    tagline: "Plant defenses, hold the lanes.",
    blurb:
      "Lane defense in the spirit of Plants vs. Zombies: spend bandwidth on turrets, walls, mines and honeypots to stop the malware. Every minute or so a ? packet drifts down: click it, then click the right answer.",
    anchorNoun: "Question",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING],
    anchors: () => numbered("wave", "Question", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "botnet-boss": {
    name: "Botnet Boss",
    tagline: "Take down the command server.",
    blurb:
      "A shoot-'em-up in cycles: the swarm, an elite drone, then the command server with a new attack pattern each cycle. Every minute or so a ? capsule appears: fly into it and shoot the right shield.",
    anchorNoun: "Phase",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING, SPEED],
    anchors: () => numbered("phase", "Phase", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "bit-breaker": {
    name: "Bit Breaker",
    tagline: "Break the bits, flip the right one.",
    blurb:
      "A brick-breaker. Break bits to free a ? capsule and catch it; then move under the brick with the right answer's letter and launch the ball.",
    anchorNoun: "Level",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, SPEED],
    anchors: () => numbered("level", "Level", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
  },

  "signal-snake": {
    name: "Signal Snake",
    tagline: "Grow the signal, eat the right packet.",
    blurb:
      "Snake with levels: new arenas, portals, golden packets, power-ups and a rival worm. Every minute or so a ? packet appears: eat it, then steer into the packet with the right answer.",
    anchorNoun: "Signal",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING, SPEED],
    anchors: () => numbered("signal", "Signal", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "ping-pong": {
    name: "Ping Pong",
    tagline: "Out-rally the router.",
    blurb:
      "Pong against a router that reads the ball, aims away from you and smashes. Every minute or so, between points, fire the ball into the goal with the right answer. Missed balls cost a heart.",
    anchorNoun: "Rally",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING, SPEED],
    anchors: () => numbered("rally", "Rally", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "packet-storm": {
    name: "Packet Storm",
    tagline: "Aim, shoot, survive the swarm.",
    blurb:
      "A top-down shooter: move with WASD, aim with the mouse, click to fire. Waves keep coming; every minute or so a ? node appears: shoot it, then shoot the target with the right answer.",
    anchorNoun: "Wave",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING, SPEED],
    anchors: () => numbered("wave", "Wave", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "data-center-chase": {
    name: "Data Center Heist",
    tagline: "Sneak in, pull the right drive.",
    blurb:
      "A stealth game: slip past guards and cameras, grab the gold drives on each floor, and when the terminal blinks, hack it and pull the drive with the right answer.",
    anchorNoun: "Floor",
    questionTypes: ALL_TYPES,
    settings: [DIFFICULTY, PACING, SPEED],
    anchors: () => numbered("floor", "Floor", 15),
    endsWhen: "all-answered",
    playable: true,
    hasLives: true,
    inWorldAnswers: true,
    timedQuestions: true,
  },

  "mac-table-rush": {
    name: "MAC Table Rush",
    tagline: "You are the switch.",
    blurb:
      "No questions: frames arrive on the switch's ports and the player forwards, floods or drops each one, learning MAC addresses as they go. Scored on how many frames the switch handled correctly.",
    anchorNoun: "Frame",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "frames", short: "FRAMES" },
  },

  "net-strike": {
    name: "Net Strike",
    tagline: "Run, gun, and pick the right defense.",
    blurb:
      "A Contra-style run-and-gun, single player (Module 1: Networking Today). The four guns are Module 1's defenses (Antivirus, Firewall, IPS, VPN); each threat (virus, worm, Trojan, spyware, threat actor, DoS, zero-day, data interception) is immune to the wrong ones and chases the player until the right one stops it. Graded on the first defense used on each threat; no questions.",
    anchorNoun: "Threat",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "threats", short: "THREATS", touch: true },
  },

  "console-quest": {
    name: "Console Quest",
    tagline: "The dungeon is the switch. Take each job to the right floor.",
    blurb:
      "A top-down dungeon game, single player (Module 2: Basic Switch and End Device Configuration). The four floors are the IOS command modes (User EXEC, Privileged EXEC, Global config, Interface/line config) and the stairs are the commands between them (enable, configure terminal, interface, exit, disable, end). Ma'am Lia, the senior admin in the lobby, hands out the jobs as quests (save the config, set a hostname, no shutdown…): accept one, take it to a floor and run it at that floor's terminal, past bugs and rogue bots, then turn it in for the next. Graded on the first floor each job is tried on; no questions.",
    anchorNoun: "Job",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "jobs", short: "JOBS", touch: true },
  },

  "stack-drop": {
    name: "Stack Drop",
    tagline: "Wrap the data. Ship the frame.",
    blurb:
      "A crane game where you build the PDU, single player (Module 3: Protocols and Models). The application's data (HTTP, HTTPS, DNS, SMTP, FTP, TFTP) sits on a conveyor; header pieces come down a hopper in a jumbled order. Drop each on the data's left end (a header), its right end (the Ethernet trailer) or in a discard bin: data → segment (TCP or UDP header) → packet (IP header) → frame (Ethernet header and trailer). Decoys test the protocol suite and data access: the wrong transport, a frame to the server's MAC when it's on another network (it goes to the gateway's MAC), an IP header pointed at the gateway. For another network, a router stage follows: re-frame the same packet with new MACs. One hold slot; the conveyor drifts on medium and hard. Graded on each piece's first drop; no questions.",
    anchorNoun: "Piece",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "pieces", short: "PIECES", touch: true },
  },

  "signal-racer": {
    name: "Signal Racer",
    tagline: "Race the signal. Pick the right medium for every place.",
    blurb:
      "A 3D-style arcade racer, single player (Module 4: Physical Layer). The road runs through places that each need the right medium: a factory full of motors (EMI), 40 km between cities, cable TV into a home, a desk, laptops on the move, earbuds, a campus backbone, smart-home sensors, a city-wide link. Before each place the road splits into four lanes under signs (UTP, STP, coax, single-mode or multimode fiber, Wi-Fi, Bluetooth, Zigbee, WiMAX); the right lane boosts the signal, the wrong one fills the screen with static. Graded on the lane taken at each gate; no questions.",
    anchorNoun: "Gate",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "gates", short: "GATES", touch: true },
  },

  "bit-blaster": {
    name: "Bit Blaster",
    tagline: "Flip the bits. Build the number.",
    blurb:
      "A Galaga-style space shooter, single player (Module 5: Number Systems). The formation is the eight bit places of an octet (128 64 32 16 8 4 2 1); shooting an alien flips its bit, and a lit alien is a 1. The target lock gives a number in decimal (an IPv4 octet, a subnet mask octet) or hexadecimal (a MAC address byte): build it in binary, then TRANSMIT. No options to pick: the binary is built bit by bit. Drones dive and shoot. Graded on the first transmit of each number; after a miss the player fixes the bits and transmits again; no questions.",
    anchorNoun: "Number",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "numbers", short: "NUMBERS", touch: true },
  },

  "cable-crew": {
    name: "Cable Crew",
    tagline: "Pull the cable. Crimp it. Test it.",
    blurb:
      "A top-down cabling action puzzle, single player (Module 4: Physical Layer). The player is the cable tech on an office floor with work orders: desks, a noisy motor room, the lobby's cable TV, a warehouse full of roaming handheld scanners, Building B across the campus, and the ISP 30 km away. For each job: take a spool (UTP, STP, coax, multimode or single-mode fiber), plug in at the patch panel or street box, and walk the cable to the target, every tile 3 m; copper ends are crimped by hand in T568B order, and moving devices need an access point. A link tester then checks the link like the physical layer does: length limits, EMI on unshielded copper, the far end's port, wireless for moving devices, the pinout. Rats chew cable being laid (time only). Graded on each job's first link test; no questions.",
    anchorNoun: "Job",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "links", short: "LINKS", touch: true },
  },
  "arp-bomber": {
    name: "Broadcast Bomber",
    tagline: "Blast the broadcast. Learn the MAC. Deliver the frame.",
    blurb:
      "A Bomberman-style maze game, single player (Module 6: Address Resolution). The maze is one LAN: PC-A, six hosts, switch S1 and router R1 (the default gateway) behind crates. Each round PC-A has a packet for an address. Bombs are ARP requests: a broadcast whose blast floods the corridors, and every device it reaches answers with its MAC, which goes into the ARP cache (entries age out). Carry the frame to the device that should get it and walk into it: the host itself on the same network, the gateway R1 for another network (where a host often shares the last octet as a trap); IPv6 rounds use Neighbor Solicitation. Storm bugs roam the maze. Graded on the first device each frame is handed to; no questions.",
    anchorNoun: "Frame",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "frames", short: "FRAMES", touch: true },
  },
  "binary-dead": {
    name: "Binary of the Dead",
    tagline: "Type the conversion. Drop the zombie.",
    blurb:
      "A typing shooter in the style of Typing of the Dead, single player (Module 5: Number Systems). Zombie processes shamble down a server-room corridor, each holding up a number in decimal, binary or hexadecimal and the base to convert it to. The player types the conversion and presses Enter to fire: no options to pick and no digit-by-digit hints. A miss shows the working (place values, nibbles) and the zombie keeps coming. On-screen keypad for touch. Graded on the first shot at each zombie (one that reaches you first counts as missed); no questions.",
    anchorNoun: "Zombie",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "zombies", short: "ZOMBIES", touch: true },
  },
  "packet-courier": {
    name: "Packet Courier",
    tagline: "Shout the IP. Learn the MAC. Deliver the parcel.",
    blurb:
      "A top-down delivery driving game, single player (Module 6: Address Resolution). The town is one LAN: every house shows its IP address, but who lives there (its MAC address) is unknown. Parcels from PC-A's depot are addressed to an IP. The megaphone is ARP: type an IP and shout it to the whole street (a broadcast); only the owner answers with its MAC, which goes in the notebook (the ARP cache, entries fade). Nobody answers for an address on another network: those parcels go to the post office, router R1, the default gateway. IPv6 parcels use ICMPv6 Neighbor Discovery instead: a Neighbor Solicitation for the address (the owner answers with a Neighbor Advertisement) or a Router Solicitation (the router answers with a Router Advertisement). Traffic on the ring road. Graded on the first door each parcel is handed to; no questions.",
    anchorNoun: "Parcel",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "parcels", short: "PARCELS", touch: true },
  },
  "frame-hero": {
    name: "Frame Hero",
    tagline: "Play the frames. Know your link.",
    blurb:
      "A Guitar Hero-style rhythm game, single player (Module 7: Data Link Layer). Four lanes are four stations and every gem is a frame one of them sends: play it as it crosses the line. The song moves across links: a shared hub (half-duplex, CSMA/CD), a switch (full-duplex), wireless (half-duplex, CSMA/CA) and a point-to-point serial link (full-duplex). When two stations want to send at once, play what the link allows: one on half-duplex media, both on full-duplex. Frames whose FCS fails (CRC ✗) are discarded, not played. Graded on the first time through each of those moments; the rest of the song is for score and combo. No questions.",
    anchorNoun: "Moment",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "link moments", short: "MOMENTS", touch: true },
  },
  "frame-forge": {
    name: "Frame Forge",
    tagline: "Build the frame. Seal it. Ship it. Hop by hop.",
    blurb:
      "A top-down workshop game, single player (Module 7: Data Link Layer). Every order is a packet crossing three links: host → R1 → R2 → host, over Ethernet, wireless and serial WAN links. For each hop the player builds that link's frame on the workbench by hand: the right frame shell (Ethernet, 802.11 or PPP), the destination and source address tags in order (printed for the hop), the type stamp for the packet (IPv4 or IPv6), the packet itself, then the FCS trailer from the CRC machine, and ships it. At each router the frame arrives on the inbound belt: check its FCS, then strip it or bin it if it's damaged, and build the next link's frame around the packet. Graded on the first frame shipped for each hop and the first handling of each arriving frame; no questions.",
    anchorNoun: "Frame",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "frames", short: "FRAMES", touch: true },
  },
  "night-shift": {
    name: "Night Shift",
    tagline: "Fix the router. Close the door. Survive until 6 AM.",
    blurb:
      "A Five Nights at Freddy's-style survival game, single player (Module 8: Basic Router Configuration). From the chair in the network room the player looks left and right (the hallway door, the cable-duct vent), flips up the camera tablet, and types real IOS commands into R1's and S1's consoles on the laptop. Tickets open through the night (a floor offline, the wrong gateway address, an open console port, unprotected remote logins, no enable secret, readable passwords, no banner, a switch with no default gateway, a missing IPv6 address, the factory hostname); each sends a gremlin creeping camera by camera. Fixing the config makes it flee; doors hold it back but drain power. Near dawn the power cuts and R1 reboots into its startup-config. A built-in IOS simulator runs the commands; the server replays them and checks each ticket's config when it closed. No questions.",
    anchorNoun: "Ticket",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "tickets", short: "TICKETS", touch: false, typing: true },
  },
  "net-defense": {
    name: "Net Defense",
    tagline: "Pick the right defense. Hold every wave.",
    blurb:
      "A lane tower defense, single player (Module 1: Networking Today). Threats walk a path from the internet to the company's servers: viruses and worms, spyware and adware, threat actors, denial of service floods, zero-day attacks (out of an unknown hole halfway along) and data interception. The player builds defenses beside the path: antivirus/antispyware, firewall, intrusion prevention (IPS), VPN, QoS (slows traffic in range) and a backup link (a second path to the servers). Every defense fires at what comes in range but only hurts its own kind of threat; the rest show IMMUNE. Kills earn coins for more defenses and upgrades. Some waves bring a crew that cuts the main cable: only a backup link keeps the servers up (fault tolerance). Graded on each wave: held or not; no questions.",
    anchorNoun: "Wave",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "waves", short: "WAVES", touch: true },
  },
  "frame-slicer": {
    name: "Frame Slicer",
    tagline: "Be the switch. Learn it, slice it, fling it.",
    blurb:
      "A fast swipe arcade game, single player (Module 9: Ethernet Switching). Ethernet frames fly up out of the switch's ports as ribbons showing their fields: preamble, destination MAC, source MAC, type, data and FCS. The player is the switch: drags each frame's source MAC tag into the MAC address table (learned with the port it came in on), swipes to slice the frame where the shift's forwarding method stops reading (cut-through after the destination MAC, fragment-free after the first 64 bytes, store-and-forward after the FCS), then flings it: out the port the table gives for its destination, into the FLOOD ring (unknown unicast, broadcast FF-FF-FF-FF-FF-FF, multicast 01-00-5E… / 33-33…), or into the BIN (store-and-forward discards bad FCS frames and runts; fragment-free discards runts). Frames that fall back are lost. Graded on every frame's slice point and handling; no questions.",
    anchorNoun: "Frame",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "frames", short: "FRAMES", touch: true },
  },
  "route-architect": {
    name: "Route Architect",
    tagline: "Build the network. Route it. Send the packets and watch them go.",
    blurb:
      "A build-it-yourself network game in the style of a Packet Tracer activity, single player (Module 10: Network Layer). Each level has a job card (which packets must reach where), an addressing table and a parts tray with exactly the routers, switches, PCs and copper / serial cables needed; later levels start from an existing network. The player places the devices, cables them (a cabled port comes up with its address from the table, so the router gets its connected and local routes), sets each PC's default gateway, and adds static and default routes (S, S* 0.0.0.0/0) out the right router ports, then SENDs. Every packet is forwarded by the real rules: delivered locally or to the default gateway, the TTL / hop limit drops at every router, the longest match wins, no route and no default is a drop, and a routing loop runs until the TTL hits 0. Levels: first network with gateways, two routers with static routes, default routes to the ISP, a new branch behind a locked summary route (longest match), IPv6, and a loop to fix. Graded on every packet of each level's first send; no questions.",
    anchorNoun: "Packet",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "packets", short: "PACKETS", touch: true },
  },
  "hop-runner": {
    name: "Hop Runner",
    tagline: "Be the packet. Read the table, pick the lane, make every hop.",
    blurb:
      "A 4-lane runner, single player (Module 10: Network Layer). The player is an IPv4 or IPv6 packet running from its source host across routers. Gates across the road are forwarding decisions. At the source host's gate: deliver to itself (loopback), to a host on the local network, or to the default gateway. At each router's gate the player reads the router's routing table (show ip route, with codes L, C, S, O, D and S*) and takes the lane of the exit interface: the longest prefix match, the default route when nothing else matches, or DROP when there is no route or the packet arrives with TTL / hop limit 1. Noise canisters, collision bars and other packets cost integrity (best effort: nothing resends it) but aren't graded. Graded on the first lane taken at every gate; no questions.",
    anchorNoun: "Gate",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "gates", short: "GATES", touch: true },
  },
  "switch-rush": {
    name: "Switch Rush",
    tagline: "Be the switch. Learn, forward, flood, and keep the buffers moving.",
    blurb:
      "A top-down action game, single player (Module 9: Ethernet Switching). The player works inside a 6-port switch while frames pour in through the port doors. Grabbing a frame learns its source MAC on the MAC address table (with the port it came in on); then the frame goes out the port the table says for its destination, or onto the FLOOD pad when the destination is unknown (an unknown unicast), the broadcast address FF-FF-FF-FF-FF-FF, or a multicast (01-00-5E… or 33-33…). Before each shift the player sets the forwarding method on a lever from the shift's brief: store-and-forward (every frame's CRC is checked at the FCS scanner and bad ones are discarded; needed for QoS on voice networks) or cut-through (lowest latency). Full port buffers lose frames. Graded on the method for each shift and what happened to every frame; no questions.",
    anchorNoun: "Frame",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "frames", short: "FRAMES", touch: true },
  },
  "collision-course": {
    name: "Collision Course",
    tagline: "You are the frame. Dress right, listen first, don't collide.",
    blurb:
      "A top-down stealth game, single player (Module 7: Data Link Layer). The player is the frame, carrying a packet from one device to another across a building, one link at a time. In each room a wardrobe builds the frame for the next link: the protocol header (Ethernet, 802.11 or PPP), the destination and source addresses, the type (IPv4 or IPv6), the packet, and the FCS trailer last. Then the link is crossed the way its medium works: a hub corridor is shared and half duplex (watch the line activity and only go when it's clear, or it's a collision with a jam signal and a random backoff: CSMA/CD), a wireless hall needs a request to send and the access point's clear to send (CSMA/CA), and switch hallways and the serial WAN bridge are full duplex. Noise sparks corrupt a frame so it fails the FCS check, and routers strip the old frame and keep the packet. Graded on the first frame sent onto each link and how each shared link was entered; no questions.",
    anchorNoun: "Link",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "moves", short: "MOVES", touch: true },
  },
  "frame-express": {
    name: "Frame Express",
    tagline: "Build the train. Read the line. Send it hop by hop.",
    blurb:
      "A railway dispatcher game, single player (Module 7: Data Link Layer). Every frame is a train and every order is a packet crossing two or three links: Ethernet hub and switch lines, wireless and a serial WAN line. For each hop the player couples the train for that line in the yard: the engine (Ethernet, 802.11 or PPP), the TO and FROM address cars in order, the type car for the packet (IPv4 or IPv6), the cargo (the packet) and the FCS caboose. Then they send it the way the line works: a hub line is one shared, half-duplex track (watch the line activity and send while it's clear: CSMA/CD), wireless asks first (request to send, wait for the clear to send: CSMA/CA), and switch and serial lines are full duplex. At each router the train arrives: check its FCS, then unload the cargo or scrap a damaged frame. Graded on the first train sent for each hop, how it was sent, and the first handling of each arrival; no questions.",
    anchorNoun: "Train",
    questionTypes: [],
    settings: [DIFFICULTY],
    anchors: () => [],
    endsWhen: "goal",
    playable: true,
    skill: { noun: "dispatches", short: "DISPATCHES", touch: true },
  },
};

/** Build the zod validator for one game's settings from its declaration. */
export function settingsSchema(game: AssessmentGame) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of GAMES[game].settings) {
    if (f.kind === "select") {
      const values = f.options.map((o) => o.value) as [string, ...string[]];
      shape[f.key] = z.enum(values).catch(f.default);
    } else if (f.kind === "number") {
      shape[f.key] = z.coerce.number().int().min(f.min).max(f.max).catch(f.default);
    } else {
      shape[f.key] = z
        .union([z.boolean(), z.string()])
        .transform((v) => v === true || v === "on" || v === "true" || v === "1")
        .catch(f.default);
    }
  }
  return z.object(shape);
}

export function defaultSettings(game: AssessmentGame): Record<string, unknown> {
  return Object.fromEntries(GAMES[game].settings.map((f) => [f.key, f.default]));
}

/** Stored settings, with anything missing or invalid replaced by defaults. */
export function normalizeSettings(game: AssessmentGame, raw: unknown): Record<string, unknown> {
  const input: Record<string, unknown> = raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>) } : {};
  if (input.questionGap === undefined && typeof input.pacing === "string" && LEGACY_PACING[input.pacing]) {
    input.questionGap = LEGACY_PACING[input.pacing];
  }
  return settingsSchema(game).parse({ ...defaultSettings(game), ...input });
}

export const QUESTION_TYPE_LABEL: Record<GameQuestionType, string> = {
  multiple_choice: "Multiple choice",
  true_false: "True / false",
  matching: "Matching",
  ordering: "Ordering",
  scenario: "Scenario",
  route_selection: "Route selection",
  decision: "Configuration / decision",
};

/**
 * Where each question sits in the game. Questions with an anchor keep
 * it; the rest fill the free slots in slot order. Questions beyond the
 * available slots are left out (publishing refuses that case; admin
 * previews just show what fits). Same input → same output, so the page
 * and the session agree without storing the placement.
 */
export function placeQuestions(
  game: AssessmentGame,
  settings: Record<string, unknown>,
  questions: { id: number; anchor: string | null }[]
): { questionId: number; anchor: string; label: string }[] {
  const slots = GAMES[game].anchors(settings);
  const label = new Map(slots.map((s) => [s.key, s.label]));
  const used = new Set<string>();
  const placed: { questionId: number; anchor: string; label: string }[] = [];
  const waiting: number[] = [];

  for (const q of questions) {
    if (q.anchor && label.has(q.anchor) && !used.has(q.anchor)) {
      used.add(q.anchor);
      placed.push({ questionId: q.id, anchor: q.anchor, label: label.get(q.anchor)! });
    } else {
      waiting.push(q.id);
    }
  }
  const free = slots.filter((s) => !used.has(s.key));
  waiting.forEach((id, i) => {
    const slot = free[i];
    if (slot) placed.push({ questionId: id, anchor: slot.key, label: slot.label });
  });

  /* Keep question order (the admin's order) for anything that lists them. */
  const order = new Map(questions.map((q, i) => [q.id, i]));
  return placed.sort((a, b) => order.get(a.questionId)! - order.get(b.questionId)!);
}
