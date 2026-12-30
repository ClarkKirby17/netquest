/* ══════════════════════════════════════════════════════════════
   MAC TABLE RUSH: the switch's rules

   The player is a switch. Frames arrive on a port; for each one the
   player decides what the switch does with it:
     • a port number: forward out that one port
     • F: flood out every port except the one it came in on
     • D: drop (filter) it
   Pure and deterministic: the browser uses it to draw the game and the
   server uses the very same code to grade the run, from the session's
   seed and the decisions the browser sends. Nothing to trust on the
   client side but the player's choices.
   ══════════════════════════════════════════════════════════════ */

export const BROADCAST = "FFFF.FFFF.FFFF";

export type Difficulty = "easy" | "medium" | "hard";
export const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];

export const LEVELS: Record<
  Difficulty,
  { ports: number; uplinkHosts: number; spare: boolean; frames: number; seconds: number; aging: number | null; moves: number }
> = {
  /* 4 PCs, one per port. */
  easy: { ports: 4, uplinkHosts: 0, spare: false, frames: 18, seconds: 12, aging: null, moves: 0 },
  /* 5 PCs plus a second switch (3 PCs) on port 6: several MACs on one port. */
  medium: { ports: 6, uplinkHosts: 3, spare: false, frames: 24, seconds: 9, aging: null, moves: 0 },
  /* 6 PCs, an empty port, SW2 on port 8; entries age out; a PC moves. */
  hard: { ports: 8, uplinkHosts: 3, spare: true, frames: 30, seconds: 7, aging: 9, moves: 1 },
};

export type Host = { name: string; mac: string; port: number; behindSwitch: boolean };
export type Frame = { src: string; dst: string; inPort: number; moved?: { name: string; from: number; to: number } };
export type Scenario = {
  difficulty: Difficulty;
  ports: number;
  uplinkPort: number | null;
  /* Where each host starts (moves are on the frames). */
  hosts: Host[];
  frames: Frame[];
  /* Entries not refreshed for more than this many frames are removed. */
  aging: number | null;
  seconds: number;
};

/* What the switch should do: a port as text ("3"), "F" flood, "D" drop. */
export type Action = string;
export type Why = "forward" | "unknown" | "aged" | "broadcast" | "filter";
export type TableRow = { mac: string; port: number; age: number; fresh: boolean };

/* ─────────────────────────── random, from the seed ─────────────────────────── */

function hash(s: string) {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function rng(seed: string) {
  let a = hash(seed)();
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(r: () => number, list: T[]) => list[Math.floor(r() * list.length)];

export function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === "string" && (DIFFICULTIES as string[]).includes(v);
}

/* ─────────────────────────── the switch ─────────────────────────── */

/**
 * Walk the frames like a switch does and report, for each frame, the
 * MAC table the player sees (source already learned) and the right action.
 */
export function replay(s: Scenario) {
  const table = new Map<string, { port: number; last: number }>();
  const everSeen = new Set<string>();
  return s.frames.map((f, i) => {
    /* Aging: entries not refreshed recently are removed first. */
    if (s.aging !== null) for (const [mac, e] of table) if (i - e.last > s.aging) table.delete(mac);
    /* Learning: the source MAC is on the port the frame came in on. */
    table.set(f.src, { port: f.inPort, last: i });
    everSeen.add(f.src);

    let action: Action;
    let why: Why;
    const entry = table.get(f.dst);
    if (f.dst === BROADCAST) {
      action = "F";
      why = "broadcast";
    } else if (!entry) {
      action = "F";
      why = everSeen.has(f.dst) ? "aged" : "unknown";
    } else if (entry.port === f.inPort) {
      action = "D";
      why = "filter";
    } else {
      action = String(entry.port);
      why = "forward";
    }
    const rows: TableRow[] = [...table.entries()]
      .map(([mac, e]) => ({ mac, port: e.port, age: i - e.last, fresh: mac === f.src }))
      .sort((a, b) => a.port - b.port || a.mac.localeCompare(b.mac));
    return { action, why, table: rows };
  });
}

/** The sentence shown when the player gets a frame wrong (or right). */
export function explain(why: Why, action: Action, inPort: number) {
  switch (why) {
    case "broadcast":
      return `Broadcast: flood it out every port except port ${inPort}.`;
    case "unknown":
      return "That MAC isn't in the table yet: flood it.";
    case "aged":
      return "That MAC's entry aged out of the table: flood it.";
    case "filter":
      return `The destination is on port ${inPort}, the port it came in on: drop it.`;
    case "forward":
      return `The table has that MAC on port ${action}: forward it there only.`;
  }
}

/* ─────────────────────────── a run ─────────────────────────── */

function macFor(r: () => number, used: Set<string>) {
  for (;;) {
    const h = () => Math.floor(r() * 0x10000).toString(16).toUpperCase().padStart(4, "0");
    const mac = `0050.${h()}.${h()}`;
    if (!used.has(mac) && mac !== BROADCAST) {
      used.add(mac);
      return mac;
    }
  }
}

/** The run for this session and difficulty. Same input, same run. */
export function makeScenario(seed: string, difficulty: Difficulty): Scenario {
  const L = LEVELS[difficulty];
  const r = rng(`${seed}|mac-rush|${difficulty}`);
  const used = new Set<string>();
  const uplinkPort = L.uplinkHosts ? L.ports : null;
  const access = L.ports - (uplinkPort ? 1 : 0) - (L.spare ? 1 : 0);
  const sparePort = L.spare ? L.ports - 1 : null;

  const hosts: Host[] = [];
  for (let p = 1; p <= access; p++) hosts.push({ name: `PC${p}`, mac: macFor(r, used), port: p, behindSwitch: false });
  for (let k = 0; k < L.uplinkHosts; k++) {
    hosts.push({ name: `PC${access + k + 1}`, mac: macFor(r, used), port: uplinkPort!, behindSwitch: true });
  }

  /* Where hosts are now (a move changes it), and what the switch knows. */
  const where = new Map(hosts.map((h) => [h.mac, h.port]));
  const table = new Map<string, { port: number; last: number }>();
  const frames: Frame[] = [];
  const moveAt = L.moves ? Math.floor(L.frames * 0.55) : -1;
  const uplinkMacs = hosts.filter((h) => h.behindSwitch).map((h) => h.mac);

  for (let i = 0; i < L.frames; i++) {
    if (L.aging !== null) for (const [mac, e] of table) if (i - e.last > L.aging) table.delete(mac);

    let frame: Frame | null = null;

    /* Hard: a PC is unplugged and moved to the spare port; its next frame comes from there. */
    if (i === moveAt && sparePort) {
      const mover = pick(r, hosts.filter((h) => !h.behindSwitch && table.has(h.mac)));
      if (mover) {
        const from = where.get(mover.mac)!;
        where.set(mover.mac, sparePort);
        const others = hosts.filter((h) => h.mac !== mover.mac && table.has(h.mac) && table.get(h.mac)!.port !== sparePort);
        const dst = others.length ? pick(r, others).mac : BROADCAST;
        frame = { src: mover.mac, dst, inPort: sparePort, moved: { name: mover.name, from, to: sparePort } };
      }
    }

    if (!frame) {
      const roll = r();
      const known = hosts.filter((h) => table.has(h.mac));
      const unknown = hosts.filter((h) => !table.has(h.mac));
      const knownUplink = uplinkMacs.filter((m) => table.has(m) && table.get(m)!.port === uplinkPort);

      if (uplinkPort && roll < 0.16 && knownUplink.length >= 1) {
        /* Filter: two PCs behind SW2 talk; the frame reaches this switch on the same port. */
        const dst = pick(r, knownUplink);
        const src = pick(r, uplinkMacs.filter((m) => m !== dst));
        frame = { src, dst, inPort: uplinkPort };
      } else if (roll < 0.3) {
        const src = pick(r, hosts);
        frame = { src: src.mac, dst: BROADCAST, inPort: where.get(src.mac)! };
      } else if (roll < 0.52 && unknown.length) {
        const dst = pick(r, unknown);
        const src = pick(r, hosts.filter((h) => h.mac !== dst.mac));
        frame = { src: src.mac, dst: dst.mac, inPort: where.get(src.mac)! };
      } else {
        /* Forward: the destination is known on another port. */
        const src = pick(r, hosts);
        const inPort = where.get(src.mac)!;
        const targets = known.filter((h) => h.mac !== src.mac && table.get(h.mac)!.port !== inPort);
        const dst = targets.length ? pick(r, targets).mac : pick(r, hosts.filter((h) => h.mac !== src.mac)).mac;
        frame = { src: src.mac, dst, inPort };
      }
    }

    table.set(frame.src, { port: frame.inPort, last: i });
    frames.push(frame);
  }

  return { difficulty, ports: L.ports, uplinkPort, hosts, frames, aging: L.aging, seconds: L.seconds };
}

/* ─────────────────────────── grading ─────────────────────────── */

/**
 * The run's log: "d:<difficulty>" first, then "<frame>:<action>" for each
 * decision ("T" = ran out of time). Only the first decision per frame counts.
 */
export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const picks = new Map<number, string>();
  for (const l of log) {
    const m = /^(\d{1,3}):([1-9]|F|D|T)$/.exec(l);
    if (!m) continue;
    const i = Number(m[1]);
    if (!picks.has(i)) picks.set(i, m[2]);
  }
  return { difficulty, picks };
}

export function gradeMacRush(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, picks } = readLog(log);
  const s = makeScenario(seed, difficulty ?? fallback);
  const steps = replay(s);
  let correct = 0;
  let answered = 0;
  steps.forEach((st, i) => {
    const p = picks.get(i);
    if (p === undefined) return;
    answered++;
    if (p === st.action) correct++;
  });
  const total = steps.length;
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
