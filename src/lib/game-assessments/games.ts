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
