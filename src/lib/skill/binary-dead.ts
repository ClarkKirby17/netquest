/* ══════════════════════════════════════════════════════════════
   BINARY OF THE DEAD: what's graded (Module 5, Number Systems)

   A typing shooter in the style of Typing of the Dead. Zombie processes
   shamble down a server-room corridor, each holding up a number: in
   decimal, binary or hexadecimal, with the base to convert it to. The
   player types the conversion and presses Enter to fire (5.1–5.2):
     dec → bin   162 → 1010 0010     bin → dec   1010 0010 → 162
     dec → hex   162 → A2            hex → dec   0xA2 → 162
     hex → bin   0xA2 → 1010 0010    bin → hex   1010 0010 → A2
   Nothing to pick from: the answer is typed in full, and there is no
   digit-by-digit feedback, so it can't be guessed one bit at a time.

   The first shot at each zombie is its grade. A miss shows the working
   and the zombie keeps coming until the right answer is typed. A
   zombie that reaches the player before any shot counts as missed.

   Log: "d:<difficulty>", then "<k>:<value>" per zombie: what the first
   shot meant as a number (decimal), or "<k>:X" if it got through.
   Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Base = "bin" | "dec" | "hex";
export const BASE_NAME: Record<Base, string> = { bin: "binary", dec: "decimal", hex: "hexadecimal" };
export const RADIX: Record<Base, number> = { bin: 2, dec: 10, hex: 16 };
/** The keys that make sense when typing in a base. */
export const DIGITS: Record<Base, string> = { bin: "01", dec: "0123456789", hex: "0123456789ABCDEF" };

export type Zombie = { value: number; from: Base; to: Base };

export const PAIRS: [Base, Base][] = [["dec", "bin"], ["bin", "dec"], ["dec", "hex"], ["hex", "dec"], ["hex", "bin"], ["bin", "hex"]];

export const LEVELS: Record<Difficulty, { count: number; pairs: number; walk: number; crowd: number }> = {
  /* pairs: how many of PAIRS are used; walk: seconds a zombie takes to reach you; crowd: zombies at once. */
  easy: { count: 10, pairs: 2, walk: 26, crowd: 1 },
  medium: { count: 14, pairs: 4, walk: 22, crowd: 2 },
  hard: { count: 18, pairs: 6, walk: 18, crowd: 2 },
};

/** How a value looks in a base: binary in two nibbles, hex with 0x. */
export function show(v: number, base: Base) {
  if (base === "dec") return String(v);
  if (base === "hex") return `0x${v.toString(16).toUpperCase().padStart(2, "0")}`;
  const b = v.toString(2).padStart(8, "0");
  return `${b.slice(0, 4)} ${b.slice(4)}`;
}

/** Reads what the player typed in a base; null if it isn't a number in that base or is out of range. */
export function parseTyped(s: string, base: Base): number | null {
  const t = s.replace(/\s+/g, "").replace(/^0x/i, "").toUpperCase();
  if (!t || t.length > (base === "bin" ? 8 : base === "dec" ? 3 : 2)) return null;
  if (![...t].every((c) => DIGITS[base].includes(c))) return null;
  const v = parseInt(t, RADIX[base]);
  return v >= 0 && v <= 255 ? v : null;
}

const PLACES = [128, 64, 32, 16, 8, 4, 2, 1];

/** The working, shown after a miss. */
export function working(z: Zombie) {
  const v = z.value;
  const bits = show(v, "bin");
  const hx = v.toString(16).toUpperCase().padStart(2, "0");
  const sum = PLACES.filter((p) => v & p).join(" + ") || "0";
  if (z.to === "bin" && z.from === "dec") return `${v} = ${sum} → ${bits}`;
  if (z.to === "dec" && z.from === "bin") return `${bits} = ${sum} = ${v}`;
  if (z.to === "hex" && z.from === "dec") return `${v} = ${Math.floor(v / 16)} × 16 + ${v % 16} → ${hx}`;
  if (z.to === "dec" && z.from === "hex") return `0x${hx} = ${parseInt(hx[0], 16)} × 16 + ${parseInt(hx[1], 16)} = ${v}`;
  if (z.to === "bin") return `0x${hx}: ${hx[0]} = ${bits.slice(0, 4)}, ${hx[1]} = ${bits.slice(5)} → ${bits}`;
  return `${bits}: ${bits.slice(0, 4)} = ${hx[0]}, ${bits.slice(5)} = ${hx[1]} → ${hx}`;
}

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

/** This run's zombies: every conversion of the level used in turn, distinct values, small ones first. */
export function makeZombies(seed: string, difficulty: Difficulty): Zombie[] {
  const r = rng(`${seed}|binary-dead|${difficulty}`);
  const lv = LEVELS[difficulty];
  const used = new Set<number>();
  const out: Zombie[] = [];
  for (let i = 0; i < lv.count; i++) {
    const [from, to] = PAIRS[i % lv.pairs];
    /* Warm up with small numbers, then the full octet. */
    const max = i < 3 ? 31 : i < 6 ? 127 : 255;
    let v = 0;
    do v = 3 + Math.floor(r() * (max - 2));
    while (used.has(v));
    used.add(v);
    out.push({ value: v, from, to });
  }
  return out;
}

export const zombieCount = (d: Difficulty) => LEVELS[d].count;

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, number | "X">();
  for (const l of log) {
    const m = /^(\d{1,3}):(\d{1,3}|X)$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] === "X" ? "X" : Number(m[2]));
  }
  return { difficulty, calls };
}

export function gradeBinaryDead(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const zs = makeZombies(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  zs.forEach((z, i) => {
    const c = calls.get(i);
    if (c === undefined) return;
    answered++;
    if (c === z.value) correct++;
  });
  const total = zs.length;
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
