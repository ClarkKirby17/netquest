/* ══════════════════════════════════════════════════════════════
   NET STRIKE: what's graded (Module 1, Networking Today)

   A Contra-style run-and-gun. The player's four guns are Module 1's
   security solutions (1.8.2):
     AV   antivirus and antispyware
     FW   firewall (filtering, blocking unauthorized access)
     IPS  intrusion prevention (fast-spreading threats: zero-day)
     VPN  virtual private network (secure access, no eavesdropping)
   Each graded threat (1.8.1) only goes down to the right defense; the
   others do nothing to it (and a worm hit with the wrong gun copies
   itself). Grade = threats whose first hit was the right defense / all
   threats in the run. Soldiers, turrets and the boss are the action
   and aren't graded.

   Log: "d:<difficulty>", then "<k>:<AV|FW|IPS|VPN|X>" per threat in
   run order: the first defense that hit it, or X if it got away. The
   run's threats are rebuilt here from the session id, so the server
   knows what each one was. Pure: the game and server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Weapon = "AV" | "FW" | "IPS" | "VPN";
export const WEAPONS: Weapon[] = ["AV", "FW", "IPS", "VPN"];
export const WEAPON_INFO: Record<Weapon, { name: string; color: number; css: string; line: string }> = {
  AV: { name: "Antivirus", color: 0x00f5a0, css: "#00f5a0", line: "finds and removes malware" },
  FW: { name: "Firewall", color: 0x00d9ff, css: "#00d9ff", line: "filters traffic, blocks unauthorized access" },
  IPS: { name: "IPS", color: 0xffb84d, css: "#ffb84d", line: "stops fast-spreading attacks like zero-days" },
  VPN: { name: "VPN", color: 0xc58bff, css: "#c58bff", line: "a secure tunnel nobody can listen in on" },
};

export type ThreatKind = "virus" | "worm" | "trojan" | "spyware" | "hacker" | "dos" | "zeroday" | "eavesdropper";
export const THREATS: Record<ThreatKind, { name: string; line: string; counter: Weapon }> = {
  virus: { name: "Virus", line: "malicious code that attaches to files and programs", counter: "AV" },
  worm: { name: "Worm", line: "malware that copies itself across the network", counter: "AV" },
  trojan: { name: "Trojan horse", line: "malware disguised as something useful", counter: "AV" },
  spyware: { name: "Spyware", line: "secretly watches users and steals their information", counter: "AV" },
  hacker: { name: "Threat actor", line: "an attacker trying to get unauthorized access", counter: "FW" },
  dos: { name: "DoS attack", line: "floods the network so services slow down or crash", counter: "FW" },
  zeroday: { name: "Zero-day attack", line: "attacks a flaw on the day it is discovered", counter: "IPS" },
  eavesdropper: { name: "Data interception", line: "captures private data as it travels the network", counter: "VPN" },
};
const BY_COUNTER: Record<Weapon, ThreatKind[]> = {
  AV: ["virus", "worm", "trojan", "spyware"],
  FW: ["hacker", "dos"],
  IPS: ["zeroday"],
  VPN: ["eavesdropper"],
};

export const LEVELS: Record<Difficulty, { threats: number }> = {
  easy: { threats: 12 },
  medium: { threats: 16 },
  hard: { threats: 20 },
};

export type Threat = {
  kind: ThreatKind;
  /* Where along the stage it shows up, 0–1 (before the boss). */
  at: number;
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

/**
 * This run's threats, in the order they come. Every defense is needed
 * about equally often, so no single gun can carry a run.
 */
export function makeThreats(seed: string, difficulty: Difficulty): Threat[] {
  const n = LEVELS[difficulty].threats;
  const r = rng(`${seed}|net-strike-v2|${difficulty}`);
  const counters: Weapon[] = [];
  for (let i = 0; i < n; i++) counters.push(WEAPONS[i % WEAPONS.length]);
  shuffle(counters, r);
  /* The first threat is a plain one, so the opening is fair. */
  const first = counters.indexOf("AV");
  if (first > 0) [counters[0], counters[first]] = [counters[first], counters[0]];
  return counters.map((w, i) => {
    const kinds = BY_COUNTER[w];
    const kind = kinds[Math.floor(r() * kinds.length)];
    return { kind, at: 0.06 + (0.84 * (i + 0.25 + r() * 0.5)) / n };
  });
}

/** One line for after a threat: what it was and what stops it. */
export function lesson(kind: ThreatKind) {
  const t = THREATS[kind];
  return `${t.name}: ${t.line}. ${WEAPON_INFO[t.counter].name} stops it.`;
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, Weapon | "X">();
  for (const l of log) {
    const m = /^(\d{1,3}):(AV|FW|IPS|VPN|X)$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] as Weapon | "X");
  }
  return { difficulty, calls };
}

export function gradeNetStrike(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const threats = makeThreats(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  threats.forEach((t, i) => {
    const c = calls.get(i);
    if (!c) return;
    answered++;
    if (c === THREATS[t.kind].counter) correct++;
  });
  const total = threats.length;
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
