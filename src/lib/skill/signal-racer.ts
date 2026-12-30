/* ══════════════════════════════════════════════════════════════
   SIGNAL RACER: what's graded (Module 4, Physical Layer)

   A 3D-style arcade racer. The player drives the signal. The road runs
   through places that each need the right medium (4.2–4.6): a factory
   full of motors (EMI), 40 km between two cities, cable TV into a
   home, a desk to a wall jack, laptops roaming a building, earbuds to
   a phone, a campus backbone, smart-home sensors, a city-wide link.
   Before each place the road splits into four lanes under gantry
   signs, one medium per lane. The lane taken is the grade.

   The wrong media offered for a place are only ones that clearly don't
   fit it (e.g. the factory never offers fiber next to STP), so every
   gate has one right answer.

   Log: "d:<difficulty>", then "<k>:<MEDIUM>" per gate in road order.
   The run's gates are rebuilt here from the session id. Pure: the game
   and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export const MEDIA = ["UTP", "STP", "COAX", "SMF", "MMF", "WIFI", "BT", "ZIGBEE", "WIMAX"] as const;
export type Medium = (typeof MEDIA)[number];
export const MEDIUM_INFO: Record<Medium, { name: string; short: string }> = {
  UTP: { name: "UTP copper", short: "UTP" },
  STP: { name: "STP copper (shielded)", short: "STP" },
  COAX: { name: "Coaxial cable", short: "Coax" },
  SMF: { name: "Single-mode fiber", short: "Single-mode fiber" },
  MMF: { name: "Multimode fiber", short: "Multimode fiber" },
  WIFI: { name: "Wi-Fi (802.11)", short: "Wi-Fi" },
  BT: { name: "Bluetooth (802.15)", short: "Bluetooth" },
  ZIGBEE: { name: "Zigbee (802.15.4)", short: "Zigbee" },
  WIMAX: { name: "WiMAX (802.16)", short: "WiMAX" },
};

export const PLACES = ["factory", "longhaul", "cabletv", "desk", "roam", "earbuds", "campus", "sensors", "metro"] as const;
export type Place = (typeof PLACES)[number];

export const PLACE_INFO: Record<Place, { title: string; sign: string; answer: Medium; wrong: Medium[]; why: string }> = {
  factory: {
    title: "Factory floor", sign: "Big electric motors ahead",
    answer: "STP", wrong: ["UTP", "WIFI", "BT", "ZIGBEE"],
    why: "motors throw out EMI; the foil shield in STP keeps the noise off the wires",
  },
  longhaul: {
    title: "City to city", sign: "Next city: 40 km",
    answer: "SMF", wrong: ["MMF", "UTP", "STP", "WIFI", "BT"],
    why: "a laser down one narrow light path carries a signal tens of kilometres",
  },
  cabletv: {
    title: "Cable TV to a home", sign: "From the street to the TV box",
    answer: "COAX", wrong: ["BT", "ZIGBEE", "MMF", "STP"],
    why: "cable TV and cable internet come in on coaxial cable",
  },
  desk: {
    title: "Office desk", sign: "PC to the wall jack · 5 m · quiet room",
    answer: "UTP", wrong: ["SMF", "COAX", "BT", "ZIGBEE", "WIMAX"],
    why: "short, quiet runs to a desk are plain UTP with RJ-45 plugs",
  },
  roam: {
    title: "Laptops on the move", sign: "Users walk around the building",
    answer: "WIFI", wrong: ["UTP", "STP", "SMF", "COAX", "MMF"],
    why: "a wireless LAN (802.11) lets laptops move and stay connected",
  },
  earbuds: {
    title: "Earbuds to a phone", sign: "1 metre · tiny batteries",
    answer: "BT", wrong: ["UTP", "COAX", "SMF", "MMF", "WIMAX"],
    why: "Bluetooth (802.15) is the short-range personal network",
  },
  campus: {
    title: "Campus backbone", sign: "Building to building · 500 m · LED light",
    answer: "MMF", wrong: ["UTP", "BT", "ZIGBEE", "COAX"],
    why: "multimode fiber, lit by LEDs, covers a few hundred metres between buildings",
  },
  sensors: {
    title: "Smart-home sensors", sign: "Battery sensors · a little data",
    answer: "ZIGBEE", wrong: ["SMF", "MMF", "COAX", "UTP", "STP"],
    why: "Zigbee (802.15.4) is low-power, low-data wireless for sensors",
  },
  metro: {
    title: "Across the city", sign: "Wireless broadband · many kilometres",
    answer: "WIMAX", wrong: ["BT", "ZIGBEE", "UTP", "MMF"],
    why: "WiMAX (802.16) delivers wireless broadband over long distances",
  },
};

export const LEVELS: Record<Difficulty, { gates: number; speed: number; rivals: number }> = {
  easy: { gates: 9, speed: 0.85, rivals: 5 },
  medium: { gates: 12, speed: 1, rivals: 6 },
  hard: { gates: 15, speed: 1.15, rivals: 7 },
};

export type Gate = { place: Place; lanes: Medium[] };

/* ─────────────────────────── random, from the seed ─────────────────────────── */

function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Fisher–Yates, never sort(): browsers sort differently, the run must not. */
function shuffle<T>(list: T[], r: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** This run's gates in road order: every place before any repeats, lanes shuffled. */
export function makeGates(seed: string, difficulty: Difficulty): Gate[] {
  const r = rng(`${seed}|signal-racer|${difficulty}`);
  const out: Gate[] = [];
  let bag: Place[] = [];
  while (out.length < LEVELS[difficulty].gates) {
    if (!bag.length) {
      bag = shuffle([...PLACES], r);
      /* Never the same place twice in a row across bags. */
      if (out.length && bag[bag.length - 1] === out[out.length - 1].place) bag.unshift(bag.pop()!);
    }
    const place = bag.pop()!;
    const info = PLACE_INFO[place];
    const wrong = shuffle([...info.wrong], r).slice(0, 3);
    out.push({ place, lanes: shuffle([info.answer, ...wrong], r) });
  }
  return out;
}

/* ─────────────────────────── grading ─────────────────────────── */

const PATTERN = new RegExp(`^(\\d{1,3}):(${MEDIA.join("|")})$`);

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, Medium>();
  for (const l of log) {
    const m = PATTERN.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] as Medium);
  }
  return { difficulty, calls };
}

export function gradeSignalRacer(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const gates = makeGates(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  gates.forEach((g, i) => {
    const c = calls.get(i);
    if (!c) return;
    answered++;
    if (c === PLACE_INFO[g.place].answer) correct++;
  });
  const total = gates.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return {
    score: correct,
    maxScore: total,
    percent,
    passed: percent >= passingScore,
    correct,
    incorrect: answered - correct,
    unanswered: total - answered,
    total,
  };
}
