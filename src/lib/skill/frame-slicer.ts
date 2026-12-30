/* ══════════════════════════════════════════════════════════════
   FRAME SLICER: what's graded (Module 9, Ethernet Switching)

   A fast swipe arcade game. Ethernet frames fly up out of the switch's
   ports as ribbons with their fields (preamble | destination MAC |
   source MAC | type | data | FCS, 9.1). The player is the switch:
     · learns: drags each frame's source MAC tag onto the MAC address
       table, with the port it came in on (9.1.4);
     · reads the frame as far as the shift's forwarding method does and
       slices it there (9.2): cut-through right after the destination
       MAC, fragment-free after the first 64 bytes, store-and-forward
       after the FCS (the whole frame, so the CRC can be checked);
     · flings it: out the port the table gives for its destination, into
       the FLOOD ring (unknown unicast, broadcast FF-FF-FF-FF-FF-FF,
       multicast 01-00-5E… / 33-33…), or into the BIN: store-and-forward
       discards frames that fail the FCS check and runts; fragment-free
       discards runts (collision fragments under 64 bytes); cut-through
       forwards everything.
   The table a real switch would have: every frame's source, learned in
   arrival order. Frames that fall back unhandled are lost.

   Graded: every frame once: the slice point and what was done with it
   (any slice is fine for a runt that has to be discarded). Log:
   "d:<difficulty>", "<k>:<P|D|S|T|64|DA|F|->:<P1-6|FLOOD|DROP|LOST>".
   Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Mode = "CT" | "FF" | "SF";
export type Cut = "P" | "D" | "S" | "T" | "64" | "DA" | "F";
export type Handle = "P1" | "P2" | "P3" | "P4" | "P5" | "P6" | "FLOOD" | "DROP" | "LOST";
export type Host = { name: string; mac: string; port: number };
export type Frame = {
  k: number;
  shift: number;
  at: number;
  inPort: number;
  src: string;
  srcName: string;
  dst: string;
  dstName: string;
  type: "0800" | "86DD" | "0806";
  kind: "uni" | "bcast" | "mcast";
  bad: boolean;
  runt: boolean;
};
export type Run = { shifts: Mode[]; hosts: Host[]; frames: Frame[] };

export const MODE_INFO: Record<Mode, { name: string; cut: Cut; reads: string; why: string }> = {
  CT: {
    name: "Cut-through",
    cut: "D",
    reads: "only up to the destination MAC",
    why: "lowest latency: it starts forwarding as soon as it has read the destination MAC, so it can't check the FCS",
  },
  FF: {
    name: "Fragment-free",
    cut: "64",
    reads: "the first 64 bytes",
    why: "a compromise: it reads the first 64 bytes before forwarding, which filters out collision fragments (runts), but it still can't check the FCS",
  },
  SF: {
    name: "Store-and-forward",
    cut: "F",
    reads: "the whole frame, FCS included",
    why: "it receives the whole frame and checks the CRC in the FCS before forwarding, discarding frames with errors; needed for QoS on converged voice and video networks",
  },
};
export const CUT_NAME: Record<Cut, string> = {
  P: "after the preamble",
  D: "after the destination MAC",
  S: "after the source MAC",
  T: "after the type",
  "64": "after the first 64 bytes",
  DA: "after the data (before the FCS)",
  F: "after the FCS (the whole frame)",
};
export const BROADCAST = "FF-FF-FF-FF-FF-FF";

export const LEVELS: Record<Difficulty, { modes: Mode[]; per: number; gap: number; speed: number }> = {
  easy: { modes: ["CT", "SF"], per: 6, gap: 3.6, speed: 1 },
  medium: { modes: ["CT", "FF", "SF"], per: 6, gap: 3.2, speed: 1.1 },
  hard: { modes: ["FF", "SF", "CT"], per: 8, gap: 2.7, speed: 1.2 },
};
export const itemCount = (d: Difficulty) => LEVELS[d].modes.length * LEVELS[d].per;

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
const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");

export function makeRun(seed: string, difficulty: Difficulty): Run {
  const r = rng(`${seed}|frame-slicer|${difficulty}`);
  const lv = LEVELS[difficulty];
  const ports = shuffle([1, 2, 3, 4, 5, 6], r);
  const used = new Set<string>();
  const hosts: Host[] = "ABCDEF".split("").map((c, i) => {
    let mac = "";
    do mac = `00-60-2F-3A-${hex2(Math.floor(r() * 256))}-${hex2(Math.floor(r() * 256))}`;
    while (used.has(mac));
    used.add(mac);
    return { name: `PC-${c}`, mac, port: ports[i] };
  });
  const frames: Frame[] = [];
  lv.modes.forEach((mode, s) => {
    /* What each frame of the shift is. */
    const specials: ("bcast" | "mcast" | "bad" | "runt")[] = ["bcast"];
    if (difficulty !== "easy") specials.push("mcast");
    if (mode === "SF") specials.push("bad", ...(difficulty === "easy" ? [] : (["runt"] as const)));
    if (mode === "FF") specials.push("runt", "bad");
    if (mode === "CT" && difficulty === "hard") specials.push("bad");
    const kinds: ("uni" | "bcast" | "mcast" | "bad" | "runt")[] = [...specials];
    while (kinds.length < lv.per) kinds.push("uni");
    shuffle(kinds, r);
    /* The very first frame of the run is a plain unicast: nothing is learned yet. */
    if (s === 0) {
      const i = kinds.indexOf("uni");
      [kinds[0], kinds[i]] = [kinds[i], kinds[0]];
    }
    kinds.forEach((kd, i) => {
      const from = hosts[Math.floor(r() * 6)];
      let to = hosts[Math.floor(r() * 6)];
      while (to === from) to = hosts[Math.floor(r() * 6)];
      /* Unicasts lean toward hosts already heard from, so the table gets used. */
      const heard = hosts.filter((h) => h !== from && frames.some((f) => f.src === h.mac));
      if (kd !== "bcast" && kd !== "mcast" && heard.length && r() < 0.6) to = heard[Math.floor(r() * heard.length)];
      const v6 = r() < 0.4;
      const f: Frame = {
        k: frames.length,
        shift: s,
        at: 1.2 + i * lv.gap + r() * 0.6,
        inPort: from.port,
        src: from.mac,
        srcName: from.name,
        dst: to.mac,
        dstName: to.name,
        type: v6 ? "86DD" : "0800",
        kind: "uni",
        bad: kd === "bad",
        runt: kd === "runt",
      };
      if (kd === "bcast") Object.assign(f, { dst: BROADCAST, dstName: "everyone (broadcast)", type: "0806", kind: "bcast" });
      if (kd === "mcast") Object.assign(f, v6 ? { dst: "33-33-00-00-00-FB", dstName: "a multicast group", type: "86DD", kind: "mcast" } : { dst: "01-00-5E-00-00-FB", dstName: "a multicast group", type: "0800", kind: "mcast" });
      frames.push(f);
    });
  });
  return { shifts: lv.modes, hosts, frames };
}

/** The MAC table a real switch has when frame k arrives: every earlier frame's source. */
export function tableBefore(run: Run, k: number) {
  const t = new Map<string, number>();
  for (const f of run.frames) {
    if (f.k >= k) break;
    t.set(f.src, f.inPort);
  }
  return t;
}

export function rightHandle(run: Run, f: Frame): Handle {
  const mode = run.shifts[f.shift];
  if (f.runt && mode !== "CT") return "DROP";
  if (f.bad && mode === "SF") return "DROP";
  if (f.kind !== "uni") return "FLOOD";
  const p = tableBefore(run, f.k).get(f.dst);
  return p ? (`P${p}` as Handle) : "FLOOD";
}

/** Does the slice point count for this frame? (Not for a runt that has to be discarded.) */
export const cutMatters = (run: Run, f: Frame) => !(f.runt && run.shifts[f.shift] !== "CT");
export const rightCut = (run: Run, f: Frame): Cut => MODE_INFO[run.shifts[f.shift]].cut;

export function isRight(run: Run, f: Frame, cut: string, handle: string) {
  if (handle !== rightHandle(run, f)) return false;
  return !cutMatters(run, f) || cut === rightCut(run, f);
}

/* ─────────────────────────── review text ─────────────────────────── */

const handleText = (h: string) => (h === "FLOOD" ? "flooded it" : h === "DROP" ? "discarded it" : h === "LOST" ? "let it fall (lost)" : `sent it out ${h}`);

export function describe(run: Run, f: Frame, cut: string, handle: string) {
  if (handle === "LOST") return "It fell back unhandled: lost.";
  return `You sliced it ${CUT_NAME[cut as Cut] ?? "?"} and ${handleText(handle)}.`;
}

export function rightText(run: Run, f: Frame) {
  const h = rightHandle(run, f);
  const cut = cutMatters(run, f) ? `Slice ${CUT_NAME[rightCut(run, f)]}, then ` : "";
  const what = h === "FLOOD" ? "flood it" : h === "DROP" ? "discard it" : `send it out ${h}`;
  return `${cut}${what}.`.replace(/^./, (c) => c.toUpperCase());
}

export function lesson(run: Run, f: Frame) {
  const mode = run.shifts[f.shift];
  const info = MODE_INFO[mode];
  const parts: string[] = [];
  parts.push(`This shift ran ${info.name.toLowerCase()}: the switch reads ${info.reads} (${info.why}).`);
  if (f.runt) parts.push(mode === "CT" ? "It was a runt (a collision fragment under 64 bytes), but cut-through has already forwarded it before it knows." : "It was a runt: a collision fragment under 64 bytes. Fragment-free and store-and-forward discard it.");
  else if (f.bad) parts.push(mode === "SF" ? "Its FCS didn't match the CRC the switch calculated: store-and-forward discards frames with errors." : "Its FCS was bad, but this method forwards before the FCS arrives, so the switch can't catch it.");
  const h = rightHandle(run, f);
  if (h === "FLOOD")
    parts.push(f.kind === "bcast" ? `${BROADCAST} is the broadcast address: the switch floods it out every port except the one it came in on.` : f.kind === "mcast" ? `${f.dst} is a multicast address (01-00-5E… for IPv4, 33-33… for IPv6): a basic switch floods it like a broadcast.` : `${f.dst} (${f.dstName}) wasn't in the MAC table yet: an unknown unicast is flooded out every port except the incoming one.`);
  else if (h.startsWith("P")) parts.push(`${f.dstName}'s MAC ${f.dst} was already in the MAC table on ${h} (learned from a frame it sent), so the switch forwards it only out ${h}.`);
  return parts.join(" ");
}

/* ─────────────────────────── grading ─────────────────────────── */

const LINE = /^(\d{1,2}):(P|D|S|T|64|DA|F|-):(P[1-6]|FLOOD|DROP|LOST)$/;

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, { cut: string; handle: string }>();
  for (const l of log) {
    const m = LINE.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), { cut: m[2], handle: m[3] });
  }
  return { difficulty, calls };
}

export function gradeFrameSlicer(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const run = makeRun(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  for (const f of run.frames) {
    const c = calls.get(f.k);
    if (!c) continue;
    answered++;
    if (isRight(run, f, c.cut, c.handle)) correct++;
  }
  const total = run.frames.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { score: correct, maxScore: total, percent, passed: percent >= passingScore, correct, incorrect: answered - correct, unanswered: total - answered, total };
}
