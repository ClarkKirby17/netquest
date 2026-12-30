/* ══════════════════════════════════════════════════════════════
   NET DEFENSE: what's graded (Module 1, Networking Today)

   A lane tower defense. Threats come in from the internet along a
   path to the company's servers; the player builds defenses beside the
   path and they fire at whatever comes in range. Each defense only
   works on its own kind of threat (1.8.1 / 1.8.2): a wrong one shows
   IMMUNE and the threat keeps walking.
     · viruses, worms and Trojan horses → antivirus
     · spyware and adware               → antivirus (antispyware)
     · threat actors (hackers)          → firewall
     · denial of service floods         → firewall
     · zero-day attacks                 → intrusion prevention (IPS)
     · data interception                → VPN
   Reliable networks (1.6): QoS slows everything in its range (traffic
   is prioritised), and some waves bring a crew digging near the main
   cable: if a backup link is built when the cable is cut (fault
   tolerance), traffic takes the second path; if not, the servers go
   down.

   Graded: each wave once, held (nothing reached the servers and the
   servers stayed up) or not. Log: "d:<difficulty>", builds for a
   reload ("b:<spot>:<T>", "u:<spot>", "s:<spot>", "c:<coins>.<lives>"),
   and "<k>:H" or "<k>:L.<KINDS>" when wave k ends. Pure: the game and
   the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export const TOWERS = ["AV", "FW", "IPS", "VPN", "QOS", "BKP"] as const;
export type Tower = (typeof TOWERS)[number];

export const TOWER_INFO: Record<Tower, { name: string; cost: number; range: number; rate: number; dmg: number; line: string }> = {
  AV: { name: "Antivirus", cost: 10, range: 120, rate: 0.5, dmg: 10, line: "Antivirus and antispyware: protect end devices from malicious software." },
  FW: { name: "Firewall", cost: 10, range: 110, rate: 0.5, dmg: 9, line: "Firewall filtering: blocks unauthorized access into and out of the network (hits 3 at once)." },
  IPS: { name: "IPS", cost: 14, range: 145, rate: 0.3, dmg: 10, line: "Intrusion prevention system: identifies fast-spreading threats, like zero-day attacks." },
  VPN: { name: "VPN", cost: 12, range: 115, rate: 0.7, dmg: 20, line: "Virtual private network: secure, encrypted access for remote workers." },
  QOS: { name: "QoS", cost: 8, range: 110, rate: 0, dmg: 0, line: "Quality of service: manages traffic so everything in range slows down. No damage." },
  BKP: { name: "Backup link", cost: 12, range: 0, rate: 0, dmg: 0, line: "A second path to the servers (fault tolerance). Only on the 2nd-link spot." },
};

export const KINDS = ["VIRUS", "SPYWARE", "HACKER", "DOS", "ZERODAY", "SNOOP"] as const;
export type Kind = (typeof KINDS)[number];

export const ENEMIES: Record<Kind, { name: string; plural: string; counter: Tower; hp: number; speed: number; reward: number; count: number; gap: number; lesson: string }> = {
  VIRUS: { name: "Virus", plural: "Viruses and worms", counter: "AV", hp: 30, speed: 55, reward: 2, count: 6, gap: 1.1, lesson: "Viruses, worms and Trojan horses are malicious software: antivirus on the devices stops them." },
  SPYWARE: { name: "Spyware", plural: "Spyware and adware", counter: "AV", hp: 24, speed: 70, reward: 2, count: 5, gap: 1.0, lesson: "Spyware and adware secretly collect information about the user: antispyware (antivirus) removes them." },
  HACKER: { name: "Threat actor", plural: "Threat actors", counter: "FW", hp: 90, speed: 40, reward: 5, count: 3, gap: 2.2, lesson: "A threat actor (hacker) tries to get into the network from outside: firewall filtering blocks unauthorized access." },
  DOS: { name: "DoS flood", plural: "A denial of service flood", counter: "FW", hp: 8, speed: 95, reward: 1, count: 12, gap: 0.35, lesson: "A denial of service attack floods the network to slow or crash it: the firewall filters the flood out." },
  ZERODAY: { name: "Zero-day", plural: "Zero-day attacks", counter: "IPS", hp: 26, speed: 95, reward: 4, count: 3, gap: 1.4, lesson: "A zero-day attack hits on the day a weakness becomes known, before any fix: an intrusion prevention system spots it from its behavior." },
  SNOOP: { name: "Eavesdropper", plural: "Data interception", counter: "VPN", hp: 50, speed: 50, reward: 4, count: 4, gap: 1.6, lesson: "Data interception and theft captures private information on its way across the network: a VPN encrypts it." },
};

export const CUT_LESSON = "A crew cut the main cable. A fault-tolerant network has a second path: with a backup link built, traffic takes it and the servers stay up.";

export const LEVELS: Record<Difficulty, { waves: number; cuts: number; hp: number; start: number; lives: number }> = {
  easy: { waves: 8, cuts: 1, hp: 1, start: 40, lives: 20 },
  medium: { waves: 10, cuts: 2, hp: 1.25, start: 34, lives: 20 },
  hard: { waves: 12, cuts: 3, hp: 1.5, start: 30, lives: 20 },
};
export const waveCount = (d: Difficulty) => LEVELS[d].waves;
export const UPGRADE = [8, 12];
export const MAX_LEVEL = 3;
export const sellValue = (t: Tower, level: number) => Math.floor((TOWER_INFO[t].cost + UPGRADE.slice(0, level - 1).reduce((a, b) => a + b, 0)) / 2);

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

export type Group = { kind: Kind; count: number };
export type Wave = { k: number; groups: Group[]; cut: boolean };

/** The waves: each threat is introduced on its own first (in a seeded order after the first), then mixes. */
export function makeWaves(seed: string, difficulty: Difficulty): Wave[] {
  const r = rng(`${seed}|net-defense2|${difficulty}`);
  const lv = LEVELS[difficulty];
  const intro: Kind[] = ["VIRUS", ...shuffle(KINDS.filter((k) => k !== "VIRUS") as Kind[], r)];
  const cutAt = new Set(shuffle(Array.from({ length: lv.waves - 3 }, (_, i) => i + 3), r).slice(0, lv.cuts));
  const waves: Wave[] = [];
  for (let i = 0; i < lv.waves; i++) {
    const grow = 1 + 0.12 * i;
    const n = (k: Kind, part = 1) => Math.max(2, Math.round(ENEMIES[k].count * grow * part));
    let groups: Group[];
    if (i < intro.length) {
      groups = [{ kind: intro[i], count: n(intro[i]) }];
      if (i > 0) {
        const old = intro[Math.floor(r() * i)];
        groups.push({ kind: old, count: n(old, 0.5) });
      }
    } else {
      const picks = shuffle([...KINDS] as Kind[], r).slice(0, i >= lv.waves - 2 ? 3 : 2);
      groups = picks.map((k) => ({ kind: k, count: n(k, 0.7) }));
    }
    waves.push({ k: i, groups, cut: cutAt.has(i) });
  }
  return waves;
}

export const waveKinds = (w: Wave) => w.groups.map((g) => g.kind);

/** Why a wave that got through got through (shown in the review). */
export function lesson(w: Wave, value: string) {
  const leaked = value.startsWith("L.") ? value.slice(2).split("+") : [];
  const lines: string[] = [];
  for (const k of KINDS) if (leaked.includes(k)) lines.push(ENEMIES[k].lesson);
  if (leaked.includes("CUT")) lines.push(CUT_LESSON);
  if (!lines.length) for (const k of waveKinds(w)) lines.push(ENEMIES[k].lesson);
  return lines.join(" ");
}

/** The defenses a wave needs. */
export function needs(w: Wave) {
  const t = new Set<Tower>(waveKinds(w).map((k) => ENEMIES[k].counter));
  if (w.cut) t.add("BKP");
  return [...t].map((x) => TOWER_INFO[x].name).join(", ");
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, string>();
  for (const l of log) {
    const m = /^(\d{1,2}):(H|L(?:\.[A-Z+]{1,40})?)$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2]);
  }
  return { difficulty, calls };
}

export const isRight = (value: string) => value === "H";

export function gradeNetDefense(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const waves = makeWaves(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  for (const w of waves) {
    const v = calls.get(w.k);
    if (v === undefined) continue;
    answered++;
    if (isRight(v)) correct++;
  }
  const total = waves.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { score: correct, maxScore: total, percent, passed: percent >= passingScore, correct, incorrect: answered - correct, unanswered: total - answered, total };
}
