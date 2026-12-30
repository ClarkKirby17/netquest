/* ══════════════════════════════════════════════════════════════
   HOP RUNNER: what's graded (Module 10, Network Layer)

   A 4-lane runner. The player is a packet sprinting from its source
   host, router to router, to its destination. Every so often the road
   reaches a gate whose lanes are the choices:
     · a HOST gate (8.4): the packet is for itself (loopback), a host on
       the local network (deliver directly), or a remote network (send it
       to the default gateway);
     · a ROUTER gate (8.5): the lanes are the router's exit interfaces
       plus DROP. The router's routing table (show ip route, with the
       codes C, L, S, O, D and S*) is shown before the gate: the best
       (longest) matching route wins (8.5.1); with no match, the default
       route (S* 0.0.0.0/0); with neither, the packet is dropped. A router
       decrements the TTL / hop limit, and a packet whose TTL reaches 0 is
       dropped (8.2.2, 8.3.4).
   Some packets are IPv6 (8.3): the same decisions with IPv6 prefixes and
   the Hop Limit.

   Graded: each gate, first try (a wrong lane sends the packet around
   to try that gate again, ungraded). Log: "d:<difficulty>",
   "<g>:LO|LOCAL|GW|G0|G1|S0|DROP". Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export const IFACES = [
  { code: "G0", name: "GigabitEthernet0/0/0", short: "G0/0/0" },
  { code: "G1", name: "GigabitEthernet0/0/1", short: "G0/0/1" },
  { code: "S0", name: "Serial0/1/0", short: "S0/1/0" },
] as const;
export type Lane = "LO" | "LOCAL" | "GW" | "G0" | "G1" | "S0" | "DROP";
export const HOST_LANES: Lane[] = ["LO", "LOCAL", "GW"];
export const ROUTER_LANES: Lane[] = ["G0", "G1", "S0", "DROP"];
export const LANE_LABEL: Record<Lane, string> = {
  LO: "ITSELF (loopback)", LOCAL: "LOCAL network", GW: "DEFAULT GATEWAY",
  G0: "G0/0/0", G1: "G0/0/1", S0: "S0/1/0", DROP: "✕ DROP",
};

export type Route = { code: "C" | "L" | "S" | "O" | "D" | "S*"; net: string; len: number; via: string | null; iface: (typeof IFACES)[number]["code"] };
export type Gate =
  | { g: number; journey: number; kind: "host"; host: string; hostIp: string; len: number; gw: string; right: Lane }
  | { g: number; journey: number; kind: "router"; name: string; ttl: number; table: Route[]; right: Lane; why: "match" | "longest" | "default" | "noroute" | "ttl" };
export type Journey = { j: number; v6: boolean; src: string; dst: string; ttl: number; protocol: string; gates: Gate[] };
export type Run = { journeys: Journey[]; gates: Gate[] };

/* hops: routers crossed by each routed journey (a fixed set, so every run has the same number of gates). */
export const LEVELS: Record<Difficulty, { journeys: number; speed: number; hops: number[]; ttlTraps: number }> = {
  easy: { journeys: 5, speed: 1, hops: [2, 1, 2, 1], ttlTraps: 1 },
  medium: { journeys: 6, speed: 1.2, hops: [2, 3, 2, 1], ttlTraps: 1 },
  hard: { journeys: 7, speed: 1.4, hops: [3, 2, 3, 2, 1], ttlTraps: 2 },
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

/* ─────────────────────────── addresses ─────────────────────────── */

/** An address as a bit string (IPv4: 32 bits, IPv6: 128 bits from up to 8 hextets, :: expanded). */
export function bits(addr: string): string {
  if (addr.includes(":")) {
    const [l, r] = addr.split("::");
    const L = l ? l.split(":") : [];
    const Rr = r !== undefined && r !== "" ? r.split(":") : [];
    const hx = [...L, ...Array(8 - L.length - Rr.length).fill("0"), ...Rr];
    return hx.map((h) => parseInt(h || "0", 16).toString(2).padStart(16, "0")).join("");
  }
  return addr.split(".").map((o) => Number(o).toString(2).padStart(8, "0")).join("");
}
export const matches = (addr: string, net: string, len: number) => len === 0 || bits(addr).slice(0, len) === bits(net).slice(0, len);

/** The router's choice for a destination: the longest match, or null. */
export function lookup(table: Route[], dst: string): Route | null {
  let best: Route | null = null;
  for (const rt of table) if (matches(dst, rt.net, rt.len) && (!best || rt.len > best.len)) best = rt;
  return best;
}

/* ─────────────────────────── the run ─────────────────────────── */

const v4 = (a: number, b: number, c: number, d: number) => `${a}.${b}.${c}.${d}`;

function routerGate(r: () => number, g: number, journey: number, name: string, v6: boolean, dst: string, ttl: number, mode: "match" | "longest" | "default" | "noroute" | "ttl"): Gate {
  const ifs = shuffle(["G0", "G1", "S0"] as const as unknown as ("G0" | "G1" | "S0")[], r);
  const [right, other, wan] = ifs;
  const table: Route[] = [];
  const hops = () => (v6 ? `fe80::${Math.floor(2 + r() * 8)}` : v4(10, 0, Math.floor(r() * 200), Math.floor(2 + r() * 250)));
  /* The destination's network, and look-alikes. */
  let dNet: string;
  let wideNet: string;
  let wideLen: number;
  let nearNet: string;
  let len: number;
  if (v6) {
    const hx = dst.split("::")[0].split(":");
    dNet = `${hx.slice(0, 4).join(":")}::`;
    len = 64;
    wideNet = `${hx.slice(0, 3).join(":")}::`;
    wideLen = 48;
    nearNet = `${hx.slice(0, 3).join(":")}:${(parseInt(hx[3], 16) + 1 + Math.floor(r() * 9)).toString(16)}::`;
  } else {
    const o = dst.split(".").map(Number);
    dNet = v4(o[0], o[1], o[2], 0);
    len = 24;
    wideNet = v4(o[0], o[1], 0, 0);
    wideLen = 16;
    nearNet = v4(o[0], o[1], (o[2] + 1 + Math.floor(r() * 30)) % 250, 0);
  }
  const dyn = () => (r() < 0.5 ? "O" : "D") as Route["code"];
  const viaOr = (code: Route["code"]) => (code === "C" || code === "L" ? null : hops());
  /* Connected networks on two interfaces (they never match the destination). */
  const conn = v6
    ? [`2001:db8:acad:${(100 + Math.floor(r() * 50)).toString(16)}::`, `2001:db8:acad:${(200 + Math.floor(r() * 50)).toString(16)}::`]
    : [v4(192, 168, 10 + Math.floor(r() * 40), 0), v4(172, 16, Math.floor(r() * 30), 0)];
  table.push({ code: "C", net: conn[0], len: v6 ? 64 : 24, via: null, iface: other });
  table.push({ code: "L", net: v6 ? conn[0].replace("::", "::1") : conn[0].replace(/0$/, "1"), len: v6 ? 128 : 32, via: null, iface: other });
  table.push({ code: "C", net: conn[1], len: v6 ? 64 : 24, via: null, iface: wan });
  /* A look-alike network that doesn't match (tests matching the right bits). */
  table.push({ code: dyn(), net: nearNet, len, via: hops(), iface: other });
  if (mode === "match" || mode === "ttl") {
    const code = r() < 0.5 ? "S" : dyn();
    table.push({ code, net: dNet, len, via: viaOr(code), iface: right });
    if (r() < 0.5) table.push({ code: "S*", net: v6 ? "::" : "0.0.0.0", len: 0, via: hops(), iface: wan });
  } else if (mode === "longest") {
    table.push({ code: "S", net: wideNet, len: wideLen, via: hops(), iface: other === right ? wan : other });
    const code = dyn();
    table.push({ code, net: dNet, len, via: hops(), iface: right });
    table.push({ code: "S*", net: v6 ? "::" : "0.0.0.0", len: 0, via: hops(), iface: wan === right ? other : wan });
  } else if (mode === "default") {
    table.push({ code: "S*", net: v6 ? "::" : "0.0.0.0", len: 0, via: hops(), iface: right });
  }
  /* mode "noroute": no default, nothing matches. */
  shuffle(table, r);
  /* Show it the way show ip route sorts: default first, then by network. */
  table.sort((a, b) => (a.len === 0 ? -1 : b.len === 0 ? 1 : bits(a.net) < bits(b.net) ? -1 : bits(a.net) > bits(b.net) ? 1 : a.len - b.len));
  const pick = lookup(table, dst);
  const answer: Lane = mode === "ttl" || !pick ? "DROP" : pick.iface;
  return { g, journey, kind: "router", name, ttl, table, right: answer, why: mode };
}

export function makeRun(seed: string, difficulty: Difficulty): Run {
  const r = rng(`${seed}|hop-runner|${difficulty}`);
  const lv = LEVELS[difficulty];
  const journeys: Journey[] = [];
  const gates: Gate[] = [];
  /* Journey kinds: one stays local, one is IPv6, the rest cross routers; one router gate per run is a default-route case, ttlTraps are TTL-expired, hard adds a no-route drop. */
  const kinds = shuffle(Array.from({ length: lv.journeys }, (_, i) => (i === 0 ? "LOCAL" : i === 1 ? "V6" : i === 2 && difficulty !== "easy" ? "LO" : "REMOTE")), r);
  let ttlLeft = lv.ttlTraps;
  let noRoute = difficulty === "hard" ? 1 : 0;
  const modes: ("match" | "longest" | "default")[] = ["longest", "default", "match", "longest", "match", "default", "longest", "match"];
  let mi = 0;
  const hopList = shuffle([...lv.hops], r);
  kinds.forEach((kind, j) => {
    const v6 = kind === "V6";
    const hostIp = v6 ? `2001:db8:acad:${(1 + j).toString(16)}::${(10 + Math.floor(r() * 80)).toString(16)}` : v4(192, 168, 10 + j, 10 + Math.floor(r() * 80));
    const gw = v6 ? `2001:db8:acad:${(1 + j).toString(16)}::1` : v4(192, 168, 10 + j, 1);
    let dst: string;
    if (kind === "LO") dst = v6 ? "::1" : "127.0.0.1";
    else if (kind === "LOCAL") dst = v4(192, 168, 10 + j, 100 + Math.floor(r() * 120));
    else if (v6) dst = `2001:db8:cafe:${(10 + Math.floor(r() * 200)).toString(16)}::${(1 + Math.floor(r() * 200)).toString(16)}`;
    else dst = v4(10, 1 + Math.floor(r() * 120), Math.floor(r() * 200), 2 + Math.floor(r() * 250));
    const hops = kind === "LOCAL" || kind === "LO" ? 0 : hopList.shift() ?? 1;
    let ttl = hops > 0 && ttlLeft > 0 && r() < 0.6 ? hops : 32 + Math.floor(r() * 96);
    if (hops > 0 && ttl === hops) ttlLeft--;
    const jr: Journey = { j, v6, src: hostIp, dst, ttl, protocol: r() < 0.6 ? "TCP (6)" : "UDP (17)", gates: [] };
    const hostGate: Gate = { g: gates.length, journey: j, kind: "host", host: `PC-${String.fromCharCode(65 + j)}`, hostIp, len: v6 ? 64 : 24, gw, right: kind === "LO" ? "LO" : kind === "LOCAL" ? "LOCAL" : "GW" };
    gates.push(hostGate);
    jr.gates.push(hostGate);
    for (let h = 0; h < hops; h++) {
      const arriving = ttl - h;
      let mode: "match" | "longest" | "default" | "noroute" | "ttl" = arriving <= 1 ? "ttl" : modes[mi++ % modes.length];
      if (mode !== "ttl" && noRoute > 0 && h === hops - 1 && r() < 0.5) {
        mode = "noroute";
        noRoute--;
      }
      const gate = routerGate(r, gates.length, j, `R${h + 1}`, v6, dst, arriving, mode);
      gates.push(gate);
      jr.gates.push(gate);
      if (gate.right === "DROP") break;
    }
    journeys.push(jr);
  });
  return { journeys, gates };
}

export const gateCount = (seed: string, d: Difficulty) => makeRun(seed, d).gates.length;
export const itemCount = (d: Difficulty) => gateCount("count", d);

/* ─────────────────────────── review text ─────────────────────────── */

export function routeLine(rt: Route, v6: boolean) {
  const net = `${rt.net}/${rt.len}`;
  const ifn = IFACES.find((i) => i.code === rt.iface)!.name;
  if (rt.code === "C" || rt.code === "L") return `${rt.code.padEnd(3)}${net} is directly connected, ${ifn}`;
  const ad = rt.code === "O" ? "[110/65]" : rt.code === "D" ? "[90/2172416]" : "[1/0]";
  void v6;
  return `${rt.code.padEnd(3)}${net} ${ad} via ${rt.via}, ${ifn}`;
}

export function lesson(run: Run, gt: Gate, value: string) {
  const jr = run.journeys[gt.journey];
  if (gt.kind === "host") {
    if (gt.right === "LO") return `${jr.dst} is the loopback address: the host is sending to itself, so the packet never leaves it.`;
    if (gt.right === "LOCAL") return `${jr.dst} is on the host's own network (${gt.hostIp}/${gt.len}: the same network part), so the host delivers it directly on the local network.`;
    return `${jr.dst} is on a remote network (not in ${gt.hostIp}/${gt.len}), so the host sends it to its default gateway (${gt.gw}), the local router.`;
  }
  if (gt.why === "ttl") return `The packet reached ${gt.name} with ${jr.v6 ? "a hop limit" : "a TTL"} of 1. The router decrements it to 0, discards the packet and sends an ICMP message back to the source.`;
  const best = lookup(gt.table, jr.dst);
  if (!best) return `No route matches ${jr.dst} and there is no default route (no gateway of last resort), so the router drops the packet.`;
  if (best.len === 0) return `No specific route matches ${jr.dst}, so the router uses the default route (S* ${best.net}/0) out ${IFACES.find((i) => i.code === best.iface)!.short}.`;
  const shorter = gt.table.filter((rt) => rt !== best && rt.len > 0 && matches(jr.dst, rt.net, rt.len));
  const tail = shorter.length ? ` It also matches ${shorter.map((rt) => `${rt.net}/${rt.len}`).join(", ")}, but the router uses the best (longest) match.` : "";
  void value;
  return `${jr.dst} matches ${best.net}/${best.len} (${best.code}), so it leaves out ${IFACES.find((i) => i.code === best.iface)!.short}.${tail}`;
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, string>();
  for (const l of log) {
    const m = /^(\d{1,2}):(LO|LOCAL|GW|G0|G1|S0|DROP)$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2]);
  }
  return { difficulty, calls };
}

export function gradeHopRunner(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const run = makeRun(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  for (const gt of run.gates) {
    const v = calls.get(gt.g);
    if (v === undefined) continue;
    answered++;
    if (v === gt.right) correct++;
  }
  const total = run.gates.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { score: correct, maxScore: total, percent, passed: percent >= passingScore, correct, incorrect: answered - correct, unanswered: total - answered, total };
}
