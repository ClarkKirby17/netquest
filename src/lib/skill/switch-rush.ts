/* ══════════════════════════════════════════════════════════════
   SWITCH RUSH: what's graded (Module 9, Ethernet Switching)

   A top-down action game inside a 6-port switch. Frames walk in
   through the port doors; the player (the switch's brain) grabs each
   one and sends it on, the way a switch does (7.3):
     · learn: a frame's source MAC goes on the MAC address table with
       the port it came in on (done for you when you grab it);
     · forward: a unicast destination in the table goes out that port;
     · flood: an unknown unicast, a broadcast (FF-FF-FF-FF-FF-FF) or a
       multicast (01-00-5E-… IPv4, 33-33-… IPv6) goes out all ports but
       the one it came in on (7.2.4–7.2.6, 7.3.2).
   Each shift starts with a forwarding method (7.4): store-and-forward
   checks the CRC of every frame and discards errors, and is required for
   QoS (voice traffic); cut-through (fast-forward) reads only the
   destination and has the lowest latency. In store-and-forward mode
   every frame goes through the FCS scanner first; a frame that fails it
   must be discarded.

   Graded:
     "m<s>:SF|CT"  the method set when shift s starts;
     "<k>:P1…P6 | FLOOD | DROP | LOST"  what happened to frame k
       (LOST = its port's buffer was full when it arrived).
   The right answer for a frame depends on what the switch had learned
   before it (the sources of the frames handled earlier, in the order
   they were handled), so the grader replays the log in order. Pure: the
   game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Mode = "SF" | "CT";
export type ShiftKind = "NOISY" | "VOIP" | "FAST";
export const SHIFTS: Record<ShiftKind, { title: string; brief: string; mode: Mode; why: string }> = {
  NOISY: {
    title: "Bad cable day",
    brief: "A damaged cable is corrupting frames, and the corrupt ones waste bandwidth on every port they reach.",
    mode: "SF",
    why: "Store-and-forward receives the whole frame and checks its CRC first, so frames with errors are discarded instead of wasting bandwidth.",
  },
  VOIP: {
    title: "Voice day",
    brief: "The office moved its phones to VoIP: voice calls must get priority over web browsing (QoS).",
    mode: "SF",
    why: "Store-and-forward switching is required for QoS on converged networks, where frames are classified so voice gets priority over web traffic.",
  },
  FAST: {
    title: "Trading floor",
    brief: "Clean new cabling, and every microsecond of delay costs money: the lowest latency wins.",
    mode: "CT",
    why: "Cut-through (fast-forward) switching forwards as soon as the destination MAC is read: the lowest latency. With clean cabling there are almost no errors to catch.",
  },
};

export const PORTS = 6;
export const BROADCAST = "FF-FF-FF-FF-FF-FF";

export type Host = { name: string; mac: string; port: number };
export type Frame = { k: number; shift: number; port: number; src: string; dst: string; damaged: boolean; at: number };
export type Run = { hosts: Host[]; shifts: ShiftKind[]; frames: Frame[] };

export const LEVELS: Record<Difficulty, { shifts: number; perShift: number; gap: number; buffer: number }> = {
  easy: { shifts: 2, perShift: 7, gap: 4.2, buffer: 3 },
  medium: { shifts: 3, perShift: 6, gap: 3.4, buffer: 3 },
  hard: { shifts: 3, perShift: 8, gap: 2.8, buffer: 2 },
};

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
function shuffle<T>(list: T[], r: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");

export const isBroadcast = (mac: string) => mac === BROADCAST;
export const isMulticast = (mac: string) => mac.startsWith("01-00-5E-") || mac.startsWith("33-33-");

export function makeRun(seed: string, difficulty: Difficulty): Run {
  const r = rng(`${seed}|switch-rush|${difficulty}`);
  const lv = LEVELS[difficulty];
  const used = new Set<string>();
  const hosts: Host[] = Array.from({ length: PORTS }, (_, i) => {
    let mac = "";
    do mac = `00-60-2F-${hex(Math.floor(r() * 256))}-${hex(Math.floor(r() * 256))}-${hex(Math.floor(r() * 256))}`;
    while (used.has(mac));
    used.add(mac);
    return { name: `PC-${String.fromCharCode(65 + i)}`, mac, port: i + 1 };
  });
  /* Shifts: always at least one store-and-forward and one cut-through day. */
  const sf: ShiftKind[] = shuffle(["NOISY", "VOIP"] as ShiftKind[], r);
  const shifts: ShiftKind[] = lv.shifts === 2 ? shuffle([sf[0], "FAST"], r) : shuffle([sf[0], sf[1], "FAST"], r);
  const frames: Frame[] = [];
  const seen = new Set<number>();
  shifts.forEach((kind, s) => {
    let t = 1.5;
    for (let i = 0; i < lv.perShift; i++) {
      const from = Math.floor(r() * PORTS);
      const others = hosts.filter((h) => h.port !== from + 1);
      const roll = r();
      let dst: string;
      if (frames.length === 0) dst = others[Math.floor(r() * others.length)].mac;
      else if (roll < 0.17) dst = BROADCAST;
      else if (roll < 0.3) dst = r() < 0.5 ? `01-00-5E-00-00-${hex(1 + Math.floor(r() * 250))}` : `33-33-00-00-00-${hex(1 + Math.floor(r() * 250))}`;
      else {
        /* Prefer a host the switch has heard from, so forwarding happens; sometimes a new one (unknown unicast). */
        const known = others.filter((h) => seen.has(h.port));
        const pool = known.length && r() < 0.72 ? known : others;
        dst = pool[Math.floor(r() * pool.length)].mac;
      }
      seen.add(from + 1);
      const damaged = kind === "NOISY" && i > 0 && r() < 0.34;
      frames.push({ k: frames.length, shift: s, port: from + 1, src: hosts[from].mac, dst, damaged, at: t });
      t += lv.gap * (kind === "FAST" ? 0.6 : 1) * (0.75 + r() * 0.5);
    }
  });
  return { hosts, shifts, frames };
}

export const itemCount = (d: Difficulty) => LEVELS[d].shifts * (LEVELS[d].perShift + 1);

/** The right handling of a frame, given what the switch has learned (MAC → port). */
export function rightFor(run: Run, f: Frame, table: Map<string, number>): string {
  if (f.damaged && SHIFTS[run.shifts[f.shift]].mode === "SF") return "DROP";
  if (isBroadcast(f.dst) || isMulticast(f.dst)) return "FLOOD";
  const p = table.get(f.dst);
  return p ? `P${p}` : "FLOOD";
}

/** Learn a handled frame's source (a lost frame never arrived, so nothing is learned). */
export function learn(table: Map<string, number>, f: Frame, value: string) {
  if (value !== "LOST") table.set(f.src, f.port);
}

export type Entry = { kind: "mode"; shift: number; value: string } | { kind: "frame"; k: number; value: string };

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const entries: Entry[] = [];
  const doneF = new Set<number>();
  const doneM = new Set<number>();
  for (const l of log) {
    let m = /^m(\d):(SF|CT)$/.exec(l);
    if (m) {
      const s = Number(m[1]);
      if (!doneM.has(s)) {
        doneM.add(s);
        entries.push({ kind: "mode", shift: s, value: m[2] });
      }
      continue;
    }
    m = /^(\d{1,2}):(P[1-6]|FLOOD|DROP|LOST)$/.exec(l);
    if (m) {
      const k = Number(m[1]);
      if (!doneF.has(k)) {
        doneF.add(k);
        entries.push({ kind: "frame", k, value: m[2] });
      }
    }
  }
  return { difficulty, entries };
}

/** Replay the log in order: each entry with its right answer. */
export function replay(run: Run, entries: Entry[]) {
  const table = new Map<string, number>();
  return entries.map((e) => {
    if (e.kind === "mode") return { e, right: SHIFTS[run.shifts[e.shift]]?.mode ?? "SF" };
    const f = run.frames[e.k];
    if (!f) return { e, right: "?" };
    const right = rightFor(run, f, table);
    learn(table, f, e.value);
    return { e, right };
  });
}

export function describe(value: string) {
  if (value === "FLOOD") return "flooded out all other ports";
  if (value === "DROP") return "discarded it";
  if (value === "LOST") return "lost it (the port's buffer was full)";
  if (value === "SF") return "store-and-forward";
  if (value === "CT") return "cut-through";
  return `sent it out ${value.replace("P", "port ")}`;
}

export function lesson(run: Run, e: Entry, right: string) {
  if (e.kind === "mode") return SHIFTS[run.shifts[e.shift]].why;
  const f = run.frames[e.k];
  if (e.value === "LOST") return "Frames waited too long in a full port buffer. Keep the queues moving: in store-and-forward mode every frame needs its CRC check first, so on a latency-critical day that method is too slow.";
  if (right === "DROP") return "In store-and-forward mode the switch checks every frame's CRC; a frame with errors is discarded, not forwarded.";
  if (isBroadcast(f.dst)) return "FF-FF-FF-FF-FF-FF is the broadcast MAC address: a switch floods it out every port except the one it came in on.";
  if (isMulticast(f.dst)) return "A destination starting 01-00-5E (IPv4) or 33-33 (IPv6) is a multicast MAC address: like a broadcast, the switch floods it out every port except the incoming one.";
  if (right === "FLOOD") return "The destination isn't in the MAC address table yet (an unknown unicast), so the switch floods it out all ports except the incoming port. It learns where that host is when the host sends a frame.";
  return `The destination ${f.dst} is in the MAC address table on ${right.replace("P", "port ")} (learned from a frame that host sent), so the switch forwards it out that port only.`;
}

export function gradeSwitchRush(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, entries } = readLog(log);
  const run = makeRun(seed, difficulty ?? fallback);
  const total = itemCount(difficulty ?? fallback);
  let correct = 0;
  const rows = replay(run, entries);
  for (const { e, right } of rows) if (e.value === right) correct++;
  const answered = rows.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { score: correct, maxScore: total, percent, passed: percent >= passingScore, correct, incorrect: answered - correct, unanswered: Math.max(0, total - answered), total };
}
