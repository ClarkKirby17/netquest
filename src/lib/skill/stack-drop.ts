/* ══════════════════════════════════════════════════════════════
   STACK DROP: what's graded (Module 3, Protocols and Models)

   A crane game where you build the PDU. Each packet starts as the
   application's data on a conveyor. Header pieces come down the hopper
   in a jumbled order; the player carries each one on the crane and drops
   it: on the data's left end (a header), on its right end (the trailer),
   or in a discard bin. Built right, the data becomes a segment (TCP or
   UDP header), then a packet (IP header), then a frame (Ethernet header
   and trailer): encapsulation, 3.6–3.7. One hold slot keeps a piece
   that came too early.

   Some pieces are wrong for this packet and belong in the bin:
     · the wrong transport (UDP for web pages, TCP for TFTP). Module 3
       only says which apps are connection-oriented (FTP) or
       connectionless (TFTP), so DNS (UDP is Module 14) isn't used.
     · data access (3.7): to reach another network, the frame goes to
       the default gateway's MAC while the IP header keeps the far
       server's IP. A frame for a host on the same network goes straight
       to that host's MAC.
   When the destination is on another network, the router stage follows:
   R1 has stripped the old frame and must re-frame the same packet for
   the next network (new MACs, same IP header).

   Every piece is one decision, graded the first time it is resolved:
   attached in the right place and order, or binned when it doesn't
   belong. A wrong attach bounces off; a needed piece that was binned
   comes back later (not graded again).

   Log: "d:<difficulty>", then "<k>:OK" or "<k>:NO" per piece (k is the
   piece number in this run). Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

/** T transport header · IP header · EH Ethernet header · ET Ethernet trailer · X a piece that doesn't belong. */
export type PieceKind = "T" | "IP" | "EH" | "ET" | "X";
/** The layer colour a piece is drawn in. */
export type Layer = "app" | "transport" | "network" | "link";

export type Piece = {
  /** The piece number in this run (one graded decision). */
  k: number;
  kind: PieceKind;
  layer: Layer;
  title: string;
  detail: string;
  /** Why a decoy doesn't belong (shown when it's attached). */
  why: string;
};

export type App = { name: string; data: string; proto: "TCP" | "UDP"; port: number; server: string };
export const APPS: App[] = [
  { name: "HTTP", data: "HTTP GET /index.html", proto: "TCP", port: 80, server: "Web server" },
  { name: "HTTPS", data: "HTTPS: log in to the portal", proto: "TCP", port: 443, server: "Web server" },
  { name: "SMTP", data: "SMTP: send an email", proto: "TCP", port: 25, server: "Mail server" },
  { name: "FTP", data: "FTP: upload report.docx", proto: "TCP", port: 21, server: "File server" },
  { name: "TFTP", data: "TFTP: back up a switch config", proto: "UDP", port: 69, server: "TFTP server" },
];

export type Stage = {
  packet: number;
  /** host: PC-A sends; router: R1 re-frames the packet for the next network. */
  where: "host" | "router";
  remote: boolean;
  app: App;
  /** Addresses, for the scenario card. */
  srcIp: string;
  dstIp: string;
  gatewayIp: string;
  pieces: Piece[];
};

export const LEVELS: Record<Difficulty, { packets: boolean[]; decoys: number }> = {
  /* true = the destination is on another network (adds a router stage). */
  easy: { packets: [false, true, false, true], decoys: 1 },
  medium: { packets: [false, true, true, false, true], decoys: 1 },
  hard: { packets: [true, false, true, true, false, true], decoys: 2 },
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
 * A falling order that one hold slot can always sort out: the needed
 * pieces in a working order, with at most one of them moved a step early,
 * and the decoys mixed in anywhere.
 */
function order(needed: Omit<Piece, "k">[], decoys: Omit<Piece, "k">[], r: () => number) {
  const seq = [...needed];
  /* EH and ET may come in either order. */
  const eh = seq.findIndex((p) => p.kind === "EH");
  const et = seq.findIndex((p) => p.kind === "ET");
  if (eh >= 0 && et >= 0 && r() < 0.5) [seq[eh], seq[et]] = [seq[et], seq[eh]];
  if (seq.length > 2 && r() < 0.6) {
    const i = 1 + Math.floor(r() * (seq.length - 1));
    const [p] = seq.splice(i, 1);
    seq.splice(i - 1, 0, p);
  }
  for (const d of decoys) seq.splice(Math.floor(r() * (seq.length + 1)), 0, d);
  return seq;
}

/** This run's stages (host, then router for remote packets) and their pieces. */
export function makeStages(seed: string, difficulty: Difficulty): Stage[] {
  const r = rng(`${seed}|stack-drop2|${difficulty}`);
  const lv = LEVELS[difficulty];
  const apps = shuffle([...APPS], r);
  const stages: Stage[] = [];
  let k = 0;
  lv.packets.forEach((remote, packet) => {
    const app = apps[packet % apps.length];
    const srcIp = "192.168.1.10";
    const gatewayIp = "192.168.1.1";
    const dstIp = remote ? `172.16.${5 + packet}.20` : `192.168.1.${30 + packet * 7}`;
    const other = app.proto === "TCP" ? "UDP" : "TCP";
    const T: Omit<Piece, "k"> = { kind: "T", layer: "transport", title: `${app.proto} header`, detail: `to port ${app.port}`, why: "" };
    const IP: Omit<Piece, "k"> = { kind: "IP", layer: "network", title: "IP header", detail: `to ${dstIp}`, why: "" };
    const ET: Omit<Piece, "k"> = { kind: "ET", layer: "link", title: "Ethernet trailer", detail: "FCS error check", why: "" };
    const ehTo = remote ? "R1 (gateway)" : app.server;
    const EH: Omit<Piece, "k"> = { kind: "EH", layer: "link", title: "Ethernet header", detail: `to MAC of ${ehTo}`, why: "" };
    const decoyPool: Omit<Piece, "k">[] = [
      { kind: "X", layer: "transport", title: `${other} header`, detail: `to port ${app.port}`, why: `${app.name} runs over ${app.proto}, not ${other}.` },
      remote
        ? { kind: "X", layer: "link", title: "Ethernet header", detail: `to MAC of ${app.server}`, why: `The ${app.server} is on another network, so the frame goes to the default gateway's MAC (R1).` }
        : { kind: "X", layer: "link", title: "Ethernet header", detail: "to MAC of R1 (gateway)", why: `The ${app.server} is on the same network: the frame goes straight to its MAC, not to the router.` },
    ];
    if (remote) decoyPool.push({ kind: "X", layer: "network", title: "IP header", detail: `to ${gatewayIp} (R1)`, why: "The IP header keeps the final destination's IP end to end. Only the MAC addresses point at the gateway." });
    const decoys = shuffle(decoyPool, r).slice(0, lv.decoys);
    const host = order([T, IP, EH, ET], decoys, r).map((p) => ({ ...p, k: k++ }));
    stages.push({ packet, where: "host", remote, app, srcIp, dstIp, gatewayIp, pieces: host });
    if (remote) {
      const EH2: Omit<Piece, "k"> = { kind: "EH", layer: "link", title: "Ethernet header", detail: `to MAC of ${app.server}`, why: "" };
      const routerDecoys: Omit<Piece, "k">[] = shuffle([
        { kind: "X", layer: "network", title: "New IP header", detail: `to ${dstIp}`, why: "A router keeps the packet's IP header (same source and destination IP). Only the frame is rebuilt." },
        { kind: "X", layer: "link", title: "Ethernet header", detail: "to MAC of R1 (gateway)", why: "That was the old frame's destination. On this network the frame goes to the server's own MAC." },
        { kind: "X", layer: "transport", title: `${app.proto} header`, detail: `to port ${app.port}`, why: "The segment is already inside the packet. Routers don't add transport headers." },
      ] as Omit<Piece, "k">[], r).slice(0, lv.decoys);
      const router = order([EH2, { ...ET }], routerDecoys, r).map((p) => ({ ...p, k: k++ }));
      stages.push({ packet, where: "router", remote, app, srcIp, dstIp, gatewayIp, pieces: router });
    }
  });
  return stages;
}

export const pieceCount = (d: Difficulty) => makeStages("count", d).reduce((n, s) => n + s.pieces.length, 0);

/* ─────────────────────────── the rules ─────────────────────────── */

/** What is attached so far, for one stage. */
export type Built = { T: boolean; IP: boolean; EH: boolean; ET: boolean };
export const startBuilt = (where: "host" | "router"): Built => (where === "router" ? { T: true, IP: true, EH: false, ET: false } : { T: false, IP: false, EH: false, ET: false });

export type Drop = "left" | "right" | "bin";

/** Is dropping this piece there right? Returns the verdict and a short reason. */
export function judge(p: Piece, built: Built, drop: Drop): { ok: boolean; why: string } {
  if (p.kind === "X") {
    return drop === "bin" ? { ok: true, why: "Binned: it doesn't belong in this frame." } : { ok: false, why: p.why };
  }
  if (drop === "bin") return { ok: false, why: `This frame needs that ${p.title} (${p.detail}). It'll come round again.` };
  if (p.kind === "ET") {
    if (drop !== "right") return { ok: false, why: "A trailer goes on the end of the frame (the right side), after the data." };
    if (!built.IP) return { ok: false, why: "Too early: the data link layer frames a packet, so the IP header goes on first." };
    return { ok: true, why: "Trailer on: the FCS lets the receiver check the frame for errors." };
  }
  if (drop !== "left") return { ok: false, why: "Headers go on the front (the left side). Only the Ethernet trailer goes at the end." };
  if (p.kind === "T") return { ok: true, why: "Data + transport header = a segment." };
  if (p.kind === "IP") {
    if (!built.T) return { ok: false, why: "Too early: the transport header wraps the data first (segment), then IP (packet)." };
    return { ok: true, why: "Segment + IP header = a packet." };
  }
  if (!built.IP) return { ok: false, why: "Too early: the Ethernet header wraps the packet, so IP goes on first." };
  return { ok: true, why: "Packet + Ethernet header and trailer = a frame." };
}

/** What the PDU is called once these are on. */
export function pduName(b: Built) {
  if (b.EH && b.ET) return "FRAME";
  if (b.IP) return "PACKET";
  if (b.T) return "SEGMENT";
  return "DATA";
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, boolean>();
  for (const l of log) {
    const m = /^(\d{1,3}):(OK|NO)$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] === "OK");
  }
  return { difficulty, calls };
}

export function gradeStackDrop(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const total = makeStages(seed, difficulty ?? fallback).reduce((n, s) => n + s.pieces.length, 0);
  let correct = 0;
  let answered = 0;
  for (const [k, ok] of calls) {
    if (k >= total) continue;
    answered++;
    if (ok) correct++;
  }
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
