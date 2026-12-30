/* ══════════════════════════════════════════════════════════════
   BIT BLASTER: what's graded (Module 5, Number Systems)

   A Galaga-style shooter where you build the number. The formation is
   eight aliens, one per bit place of an octet: 128 64 32 16 8 4 2 1
   (5.1, positional notation). Shooting an alien flips its bit (0 ↔ 1).
   The target lock gives a value in decimal (an IPv4 octet, a subnet
   mask octet, a plain number) or in hexadecimal (a MAC address byte,
   0x..; 5.2, one hex digit = 4 bits). Set the bits, then TRANSMIT.
   There are no options to pick from: the binary is built bit by bit.

   The first transmit of a round is its grade; after a wrong one the
   bits stay, the player fixes them and transmits again (not graded).
   Diving drones are never graded; losing ships costs time only.

   Log: "d:<difficulty>", then "<k>:<value>" (the value transmitted, as
   a decimal number) per round. Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Base = "bin" | "dec" | "hex";
export const BASE_NAME: Record<Base, string> = { bin: "binary", dec: "decimal", hex: "hexadecimal" };

export function show(v: number, base: Base) {
  if (base === "dec") return String(v);
  if (base === "hex") return `0x${v.toString(16).toUpperCase().padStart(2, "0")}`;
  const b = v.toString(2).padStart(8, "0");
  return `${b.slice(0, 4)} ${b.slice(4)}`;
}

/** The bit places of an octet, left to right. */
export const PLACES = [128, 64, 32, 16, 8, 4, 2, 1] as const;

/** How a value breaks into place values, e.g. 162 → "128 + 32 + 2". */
export const placesOf = (v: number) => PLACES.filter((p) => v & p).join(" + ") || "0";

/** The target is shown in `from`; `context` says where the number comes from. */
export type Round = { target: number; from: "dec" | "hex"; context: string };

export const LEVELS: Record<Difficulty, { rounds: number; hex: number }> = {
  easy: { rounds: 8, hex: 0 },
  medium: { rounds: 10, hex: 4 },
  hard: { rounds: 12, hex: 6 },
};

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

const MASKS = [128, 192, 224, 240, 248, 252, 254];

/** Where a number turns up in networking, so the rounds read like real work. */
function context(v: number, from: "dec" | "hex", r: () => number) {
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const o = () => 1 + Math.floor(r() * 254);
  if (from === "hex") {
    const hx = v.toString(16).toUpperCase().padStart(2, "0");
    const b = () => Math.floor(r() * 256).toString(16).toUpperCase().padStart(2, "0");
    return pick([
      `MAC address 00:1A:${hx}:${b()}:${b()}:${b()}, the third byte`,
      `the hex byte 0x${hx}`,
      `IPv6 address 2001:db8::${hx}${b()}, the byte ${hx}`,
    ]);
  }
  if (MASKS.includes(v)) return `subnet mask 255.255.${v}.0, the third octet`;
  return pick([
    `IPv4 address 192.168.${v}.${o()}, the third octet`,
    `IPv4 address 10.${o()}.${o()}.${v}, the last octet`,
    `IPv4 address ${v}.${o()}.${o()}.${o()}, the first octet`,
    `the number ${v}`,
  ]);
}

/** This run's rounds: decimal targets (some subnet-mask octets), hex mixed in on medium and hard. */
export function makeRounds(seed: string, difficulty: Difficulty): Round[] {
  const r = rng(`${seed}|bit-blaster2|${difficulty}`);
  const { rounds, hex } = LEVELS[difficulty];
  const kinds = shuffle([...Array(rounds - hex).fill("dec"), ...Array(hex).fill("hex")] as ("dec" | "hex")[], r);
  /* Start with an easy decimal one, so the first round teaches the controls. */
  const firstDec = kinds.indexOf("dec");
  if (firstDec > 0) [kinds[0], kinds[firstDec]] = [kinds[firstDec], kinds[0]];
  const used = new Set<number>();
  return kinds.map((from, i) => {
    let target = 0;
    do {
      if (i === 0) target = [5, 9, 12, 17, 20, 24, 33, 40, 48, 65, 66, 80][Math.floor(r() * 12)];
      else if (from === "dec" && r() < 0.15) target = MASKS[Math.floor(r() * MASKS.length)];
      else target = 3 + Math.floor(r() * 250);
    } while (used.has(target));
    used.add(target);
    return { target, from, context: context(target, from, r) };
  });
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, number>();
  for (const l of log) {
    const m = /^(\d{1,3}):(\d{1,3})$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), Number(m[2]));
  }
  return { difficulty, calls };
}

export function gradeBitBlaster(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const rounds = makeRounds(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  rounds.forEach((rd, i) => {
    const c = calls.get(i);
    if (c === undefined) return;
    answered++;
    if (c === rd.target) correct++;
  });
  const total = rounds.length;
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
