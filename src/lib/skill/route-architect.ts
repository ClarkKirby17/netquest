/* ══════════════════════════════════════════════════════════════
   ROUTE ARCHITECT: what's graded (Module 10, Network Layer)

   A build-it-yourself network game, Packet Tracer activity style. Each
   level has a job card (which packets must get where), an addressing
   table and a parts tray with exactly the devices and cables needed;
   some levels start from an existing network. The player:
     · places the devices and cables them (a copper cable between
       Gigabit ports, switches and PCs; a serial cable between serial
       ports). A cabled port is up and has its address from the table,
       so the router gets its connected (C) and local (L) routes;
     · sets each PC's default gateway (8.4);
     · adds static routes and default routes (S, S* 0.0.0.0/0) on the
       routers, out the port toward the next hop (8.5.3–8.5.6).
   SEND forwards every packet by the real rules: delivered locally or to
   the default gateway (which must answer on the PC's own network); each
   router decrements the TTL / hop limit (8.2.2, 8.3.4) and uses the
   best (longest) match (8.5.1); no match and no default = dropped; a
   routing loop runs until the TTL reaches 0.

   Graded: every packet of a level on that level's FIRST send (later
   sends are practice). Log: "d:<difficulty>", then per level one
   "L<n>|c,<port>,<port>|g,<pc>,<ip>|r,<router>,<addr>,<len>,<port>|x,<preset>"
   with the player's cables, gateways, routes and removed preset routes.
   Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type DevKind = "router" | "switch" | "pc" | "isp";
export type Device = { id: string; kind: DevKind; label: string; pre: { x: number; y: number } | null };
export type Addr = { dev: string; port: string; ip: string; len: number };
export type Cable = { a: string; b: string };
export type SRoute = { router: string; addr: string; len: number; port: string; locked?: boolean };
export type LevelNet = { name: string; addr: string; len: number; members: string[] };
export type Flow = { k: number; src: string; dst: string; dstName: string };
export type LevelKind = "GATEWAY" | "STATIC" | "DEFAULT" | "LONGEST" | "V6" | "LOOP";
export type Config = { cables: Cable[]; gw: Record<string, string>; routes: SRoute[]; removed: number[] };
export type Level = {
  n: number;
  kind: LevelKind;
  v6: boolean;
  title: string;
  brief: string;
  devices: Device[];
  addrs: Addr[];
  nets: LevelNet[];
  tray: { copper: number; serial: number };
  preCables: Cable[];
  preGw: Record<string, string>;
  preRoutes: SRoute[];
  flows: Flow[];
  solution: Config;
};
export type Run = { levels: Level[] };

export const ROUTER_PORTS = ["G0", "G1", "G2", "S0", "S1"];
export const SWITCH_PORTS = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"];
export const PORT_NAME: Record<string, string> = { G0: "G0/0/0", G1: "G0/0/1", G2: "G0/0/2", S0: "S0/1/0", S1: "S0/1/1", N: "NIC" };
for (let i = 1; i <= 8; i++) PORT_NAME[`F${i}`] = `Fa0/${i}`;
export const portName = (ref: string) => {
  const [dev, p] = ref.split(".");
  return `${dev === "ISP" ? "ISP" : /^[A-Z]$/.test(dev) ? `PC-${dev}` : dev} ${dev === "ISP" ? "S0/0/0" : PORT_NAME[p] ?? p}`;
};
export const isSerial = (ref: string) => /\.S\d$/.test(ref);

export const LEVELS: Record<Difficulty, { kind: LevelKind; flows: number }[]> = {
  easy: [
    { kind: "GATEWAY", flows: 2 },
    { kind: "STATIC", flows: 2 },
    { kind: "DEFAULT", flows: 2 },
    { kind: "LONGEST", flows: 2 },
  ],
  medium: [
    { kind: "GATEWAY", flows: 2 },
    { kind: "STATIC", flows: 2 },
    { kind: "DEFAULT", flows: 3 },
    { kind: "LONGEST", flows: 3 },
    { kind: "V6", flows: 2 },
  ],
  hard: [
    { kind: "GATEWAY", flows: 2 },
    { kind: "STATIC", flows: 2 },
    { kind: "DEFAULT", flows: 3 },
    { kind: "LONGEST", flows: 3 },
    { kind: "V6", flows: 2 },
    { kind: "LOOP", flows: 3 },
  ],
};
export const itemCount = (d: Difficulty) => LEVELS[d].reduce((s, l) => s + l.flows, 0);
export const START_TTL = 64;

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
const pick = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function distinct(r: () => number, n: number, lo: number, hi: number) {
  const out: number[] = [];
  while (out.length < n) {
    const v = pick(r, lo, hi);
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

/* ─────────────────────────── addresses ─────────────────────────── */

export function bits(addr: string): string {
  if (addr.includes(":")) {
    const [l, r] = addr.split("::");
    const L = l ? l.split(":") : [];
    const R = r !== undefined && r !== "" ? r.split(":") : [];
    const hx = [...L, ...Array(Math.max(0, 8 - L.length - R.length)).fill("0"), ...R];
    return hx.map((h) => parseInt(h || "0", 16).toString(2).padStart(16, "0")).join("");
  }
  return addr.split(".").map((o) => Number(o).toString(2).padStart(8, "0")).join("");
}
export const inNet = (addr: string, net: string, len: number) =>
  addr.includes(":") === net.includes(":") && (len === 0 || bits(addr).slice(0, len) === bits(net).slice(0, len));
function netOf(ip: string, len: number) {
  if (ip.includes(":")) return ip.replace(/::[0-9a-f]*$/, "::");
  const b = bits(ip).slice(0, len).padEnd(32, "0");
  return [0, 8, 16, 24].map((i) => parseInt(b.slice(i, i + 8), 2)).join(".");
}

/* ─────────────────────────── building a level ─────────────────────────── */

class Builder {
  devices: Device[] = [];
  addrs: Addr[] = [];
  nets: LevelNet[] = [];
  tray = { copper: 0, serial: 0 };
  preCables: Cable[] = [];
  preGw: Record<string, string> = {};
  preRoutes: SRoute[] = [];
  sol: Config = { cables: [], gw: {}, routes: [], removed: [] };
  private swNext = new Map<string, number>();
  constructor(public v6: boolean) {}

  dev(id: string, kind: DevKind, pre: { x: number; y: number } | null = null) {
    const label = kind === "pc" ? `PC-${id}` : id;
    this.devices.push({ id, kind, label, pre });
  }
  addr(dev: string, port: string, ip: string, len: number) {
    this.addrs.push({ dev, port, ip, len });
  }
  /** A switch's next free port. */
  sw(id: string) {
    const k = (this.swNext.get(id) ?? 0) + 1;
    this.swNext.set(id, k);
    return `${id}.F${k}`;
  }
  cable(a: string, b: string, pre: boolean) {
    const c = { a, b };
    if (pre) this.preCables.push(c);
    else {
      this.sol.cables.push(c);
      if (isSerial(a)) this.tray.serial++;
      else this.tray.copper++;
    }
  }
  gw(pc: string, ip: string, pre: boolean) {
    if (pre) this.preGw[pc] = ip;
    else this.sol.gw[pc] = ip;
  }
  route(router: string, addr: string, len: number, port: string, as: "sol" | "locked" | "open") {
    if (as === "sol") this.sol.routes.push({ router, addr, len, port });
    else this.preRoutes.push({ router, addr, len, port, locked: as === "locked" });
  }
  /** A LAN: a switch with PCs on it, addressed from the network. */
  lan(name: string, sw: string, net: string, len: number, pcs: { id: string; host: number; at?: { x: number; y: number } }[], swAt: { x: number; y: number } | null, pre: boolean) {
    this.dev(sw, "switch", swAt);
    const members: string[] = [];
    for (const p of pcs) {
      this.dev(p.id, "pc", p.at ?? null);
      const ip = this.v6 ? net.replace(/::$/, `::${(16 + p.host).toString(16)}`) : net.replace(/\.0$/, `.${p.host}`);
      this.addr(p.id, "N", ip, len);
      this.cable(`${p.id}.N`, this.sw(sw), pre);
      members.push(`PC-${p.id}`);
    }
    this.nets.push({ name, addr: net, len, members });
  }
  /** The gateway address on a LAN: .1 or ::1. */
  gwIp(net: string) {
    return this.v6 ? net.replace(/::$/, "::1") : net.replace(/\.0$/, ".1");
  }
  ipOf(pc: string) {
    return this.addrs.find((a) => a.dev === pc && a.port === "N")!.ip;
  }
}

const L1 = { x: 140, y: 250 };
const R1P = { x: 720, y: 250 };
const pcsAt = (sw: { x: number; y: number }, n: number) => Array.from({ length: n }, (_, i) => ({ x: sw.x + (i - (n - 1) / 2) * 120, y: sw.y + 170 }));

function buildLevel(r: () => number, n: number, kind: LevelKind, flows: number): Level {
  const v6 = kind === "V6";
  const b = new Builder(v6);
  const [o1, o2, o3] = distinct(r, 3, 10, 250);
  const hk = distinct(r, 6, 10, 200);
  const fl: Flow[] = [];
  let title = "";
  let brief = "";
  const add = (src: string, dst: string, dstName: string) => fl.push({ k: fl.length, src, dst, dstName });
  const [ga, gb] = r() < 0.5 ? ["G0", "G1"] : ["G1", "G0"];

  if (kind === "GATEWAY") {
    title = "First network";
    brief = "Build it from the tray: one router joining two LANs. Cable each switch to the router port the addressing table gives its network, cable the PCs to their switch, then give every PC its default gateway.";
    const A = `192.168.${o1}.0`;
    const B = `192.168.${o2}.0`;
    b.dev("R1", "router");
    b.lan("LAN A", "SW1", A, 24, [{ id: "A", host: hk[0] }, { id: "B", host: hk[1] }], null, false);
    b.lan("LAN B", "SW2", B, 24, [{ id: "C", host: hk[2] }], null, false);
    b.addr("R1", ga, b.gwIp(A), 24);
    b.addr("R1", gb, b.gwIp(B), 24);
    b.cable(`R1.${ga}`, b.sw("SW1"), false);
    b.cable(`R1.${gb}`, b.sw("SW2"), false);
    for (const pc of ["A", "B"]) b.gw(pc, b.gwIp(A), false);
    b.gw("C", b.gwIp(B), false);
    add("A", b.ipOf("C"), "PC-C");
    add("C", b.ipOf("B"), "PC-B");
  } else if (kind === "STATIC" || kind === "V6") {
    title = v6 ? "IPv6 too" : "Two routers";
    brief = v6
      ? "The same with IPv6. Both LANs are built but their PCs have no gateway. Place R1 and R2, cable them (LANs and the serial link between them), set the PCs' gateways, and give each router a static route to the far LAN."
      : "The LANs are already built. Place R1 and R2, cable each to its LAN and to each other with the serial cable, then give each router a static route to the LAN on the far side.";
    const A = v6 ? `2001:db8:acad:${o1.toString(16)}::` : `192.168.${o1}.0`;
    const B = v6 ? `2001:db8:acad:${o2.toString(16)}::` : `192.168.${o2}.0`;
    const len = v6 ? 64 : 24;
    b.dev("R1", "router");
    b.dev("R2", "router");
    b.lan("LAN A", "SW1", A, len, [{ id: "A", host: hk[0], at: pcsAt(L1, 1)[0] }], L1, true);
    b.lan("LAN B", "SW2", B, len, [{ id: "B", host: hk[1], at: pcsAt(R1P, 1)[0] }], R1P, true);
    b.addr("R1", ga, b.gwIp(A), len);
    b.addr("R2", gb, b.gwIp(B), len);
    const link = v6 ? `2001:db8:acad:${o3.toString(16)}::` : `10.0.${o3}.0`;
    b.addr("R1", "S0", v6 ? `${link}1` : `10.0.${o3}.1`, v6 ? 64 : 30);
    b.addr("R2", "S0", v6 ? `${link}2` : `10.0.${o3}.2`, v6 ? 64 : 30);
    b.nets.push({ name: "R1–R2 link", addr: link, len: v6 ? 64 : 30, members: [] });
    b.cable(`R1.${ga}`, b.sw("SW1"), false);
    b.cable(`R2.${gb}`, b.sw("SW2"), false);
    b.cable("R1.S0", "R2.S0", false);
    b.gw("A", b.gwIp(A), !v6);
    b.gw("B", b.gwIp(B), !v6);
    b.route("R1", B, len, "R1.S0", "sol");
    b.route("R2", A, len, "R2.S0", "sol");
    add("A", b.ipOf("B"), "PC-B");
    add("B", b.ipOf("A"), "PC-A");
  } else if (kind === "DEFAULT") {
    title = "The way out";
    brief = "R1 and LAN A are running. Connect R1 to the ISP (serial), place R2 and cable it to R1 (copper, Gigabit to Gigabit) and to LAN B. Nobody can list every network on the internet: give the routers default routes toward the ISP.";
    const A = `192.168.${o1}.0`;
    const B = `172.16.${o2}.0`;
    b.dev("ISP", "isp", { x: 440, y: 150 });
    b.dev("R1", "router", { x: 330, y: 330 });
    b.dev("R2", "router");
    b.lan("LAN A", "SW1", A, 24, [{ id: "A", host: hk[0], at: { x: 110, y: 470 } }], { x: 110, y: 300 }, true);
    b.lan("LAN B", "SW2", B, 24, [{ id: "B", host: hk[1], at: { x: 760, y: 470 } }], { x: 760, y: 300 }, true);
    b.addr("R1", ga, b.gwIp(A), 24);
    b.addr("R1", gb, `10.0.${o3}.1`, 30);
    b.addr("R2", "G0", `10.0.${o3}.2`, 30);
    b.addr("R2", "G1", b.gwIp(B), 24);
    b.addr("R1", "S0", "209.165.200.226", 30);
    b.addr("ISP", "S0", "209.165.200.225", 30);
    b.nets.push({ name: "R1–R2 link", addr: `10.0.${o3}.0`, len: 30, members: [] });
    b.nets.push({ name: "Internet (default)", addr: "0.0.0.0", len: 0, members: [] });
    b.cable(`R1.${ga}`, b.sw("SW1"), true);
    b.cable("R1.S0", "ISP.S0", false);
    b.cable(`R1.${gb}`, "R2.G0", false);
    b.cable("R2.G1", b.sw("SW2"), false);
    b.gw("A", b.gwIp(A), true);
    b.gw("B", b.gwIp(B), true);
    b.route("R1", "0.0.0.0", 0, "R1.S0", "sol");
    b.route("R2", "0.0.0.0", 0, "R2.G0", "sol");
    b.route("R1", B, 24, `R1.${gb}`, "sol");
    const web = [`8.8.${pick(r, 1, 8)}.8`, `203.0.113.${pick(r, 10, 200)}`];
    add("A", web[0], "a web server");
    add("B", web[1], "a cloud server");
    if (flows > 2) add("A", b.ipOf("B"), "PC-B");
  } else if (kind === "LONGEST") {
    title = "Best match";
    const [x3, z3] = distinct(r, 2, 1, 120);
    const X = `10.${o1}.${x3}.0`;
    const Z = `10.${o1}.${z3 + 128}.0`;
    const A = `192.168.${o2}.0`;
    brief = `R1 has a summary route for the whole 10.${o1}.0.0/16 block (locked, from the network admin): it sends all of it to R2. Build the new branch from the tray: R3 on R1's serial port and LAN Z behind it. Then make sure LAN Z's traffic really goes to R3.`;
    b.dev("R1", "router", { x: 300, y: 330 });
    b.dev("R2", "router", { x: 560, y: 190 });
    b.dev("R3", "router");
    b.lan("LAN A", "SW1", A, 24, [{ id: "A", host: hk[0], at: { x: 100, y: 470 } }], { x: 100, y: 300 }, true);
    b.lan("LAN X", "SW2", X, 24, [{ id: "X", host: hk[1], at: { x: 780, y: 330 } }], { x: 780, y: 170 }, true);
    b.lan("LAN Z", "SW3", Z, 24, [{ id: "Z", host: hk[2] }, { id: "Y", host: hk[3] }], null, false);
    b.addr("R1", ga, b.gwIp(A), 24);
    b.addr("R1", gb, `10.0.${o3}.1`, 30);
    b.addr("R2", "G0", `10.0.${o3}.2`, 30);
    b.addr("R2", "G1", b.gwIp(X), 24);
    b.addr("R1", "S0", `10.0.${o3}.5`, 30);
    b.addr("R3", "S0", `10.0.${o3}.6`, 30);
    b.addr("R3", "G0", b.gwIp(Z), 24);
    b.nets.push({ name: "Summary block", addr: `10.${o1}.0.0`, len: 16, members: [] });
    b.cable(`R1.${ga}`, b.sw("SW1"), true);
    b.cable(`R1.${gb}`, "R2.G0", true);
    b.cable("R2.G1", b.sw("SW2"), true);
    b.cable("R1.S0", "R3.S0", false);
    b.cable("R3.G0", b.sw("SW3"), false);
    b.gw("A", b.gwIp(A), true);
    b.gw("X", b.gwIp(X), true);
    b.gw("Z", b.gwIp(Z), true);
    b.gw("Y", b.gwIp(Z), true);
    b.route("R1", `10.${o1}.0.0`, 16, `R1.${gb}`, "locked");
    b.route("R2", "0.0.0.0", 0, "R2.G0", "locked");
    b.route("R1", Z, 24, "R1.S0", "sol");
    add("A", b.ipOf("X"), "PC-X");
    add("A", b.ipOf("Z"), "PC-Z");
    if (flows > 2) add("A", b.ipOf("Y"), "PC-Y");
  } else {
    title = "Loop trap";
    brief = "This network was set up in a hurry and some packets never arrive. Send to see what happens, or read the routing tables (click each router): two routers point at each other for one network. Fix the routes (✕ removes one; a new route for the same network replaces it).";
    const A = `192.168.${o1}.0`;
    const B = `192.168.${o2}.0`;
    const C = `192.168.${o3}.0`;
    const q = pick(r, 1, 200);
    b.dev("R1", "router", { x: 300, y: 330 });
    b.dev("R2", "router", { x: 540, y: 180 });
    b.dev("R3", "router", { x: 540, y: 500 });
    b.lan("LAN A", "SW1", A, 24, [{ id: "A", host: hk[0], at: { x: 100, y: 470 } }], { x: 100, y: 300 }, true);
    b.lan("LAN B", "SW2", B, 24, [{ id: "B", host: hk[1], at: { x: 780, y: 300 } }], { x: 780, y: 160 }, true);
    b.lan("LAN C", "SW3", C, 24, [{ id: "C", host: hk[2], at: { x: 780, y: 600 } }], { x: 780, y: 470 }, true);
    b.addr("R1", ga, b.gwIp(A), 24);
    b.addr("R1", gb, `10.0.${q}.1`, 30);
    b.addr("R2", "G0", `10.0.${q}.2`, 30);
    b.addr("R1", "S0", `10.0.${q}.5`, 30);
    b.addr("R3", "S0", `10.0.${q}.6`, 30);
    b.addr("R2", "S0", `10.0.${q}.9`, 30);
    b.addr("R3", "S1", `10.0.${q}.10`, 30);
    b.addr("R2", "G1", b.gwIp(B), 24);
    b.addr("R3", "G0", b.gwIp(C), 24);
    b.cable(`R1.${ga}`, b.sw("SW1"), true);
    b.cable(`R1.${gb}`, "R2.G0", true);
    b.cable("R1.S0", "R3.S0", true);
    b.cable("R2.S0", "R3.S1", true);
    b.cable("R2.G1", b.sw("SW2"), true);
    b.cable("R3.G0", b.sw("SW3"), true);
    for (const [pc, net] of [["A", A], ["B", B], ["C", C]]) b.gw(pc, b.gwIp(net), true);
    b.route("R1", B, 24, `R1.${gb}`, "open");
    b.route("R1", C, 24, `R1.${gb}`, "open");
    b.route("R2", A, 24, "R2.G0", "open");
    b.route("R2", C, 24, "R2.G0", "open");
    b.route("R3", "0.0.0.0", 0, "R3.S0", "open");
    b.route("R2", C, 24, "R2.S0", "sol");
    add("A", b.ipOf("C"), "PC-C");
    add("B", b.ipOf("C"), "PC-C");
    add("C", b.ipOf("A"), "PC-A");
  }
  return {
    n, kind, v6, title, brief,
    devices: b.devices, addrs: b.addrs, nets: b.nets, tray: b.tray,
    preCables: b.preCables, preGw: b.preGw, preRoutes: b.preRoutes, flows: fl, solution: b.sol,
  };
}

export function makeRun(seed: string, difficulty: Difficulty): Run {
  const r = rng(`${seed}|route-architect|${difficulty}`);
  return { levels: LEVELS[difficulty].map((l, i) => buildLevel(r, i, l.kind, l.flows)) };
}

/** A small practice level (never graded): R2 and LAN B are running; add R1. */
export function practiceLevel(): Level {
  const b = new Builder(false);
  const A = "192.168.10.0";
  const B = "192.168.20.0";
  b.dev("R1", "router");
  b.dev("R2", "router", { x: 560, y: 330 });
  b.lan("LAN A", "SW1", A, 24, [{ id: "A", host: 10, at: { x: 110, y: 470 } }], { x: 110, y: 300 }, true);
  b.lan("LAN B", "SW2", B, 24, [{ id: "B", host: 10, at: { x: 780, y: 470 } }], { x: 780, y: 300 }, true);
  b.addr("R1", "G0", "192.168.10.1", 24);
  b.addr("R1", "S0", "10.0.0.1", 30);
  b.addr("R2", "S0", "10.0.0.2", 30);
  b.addr("R2", "G0", "192.168.20.1", 24);
  b.nets.push({ name: "R1–R2 link", addr: "10.0.0.0", len: 30, members: [] });
  b.cable("R2.G0", b.sw("SW2"), true);
  b.cable("R1.G0", b.sw("SW1"), false);
  b.cable("R1.S0", "R2.S0", false);
  b.gw("A", "192.168.10.1", false);
  b.gw("B", "192.168.20.1", true);
  b.route("R2", A, 24, "R2.S0", "locked");
  b.route("R1", B, 24, "R1.S0", "sol");
  return {
    n: -1, kind: "STATIC", v6: false, title: "Practice",
    brief: "PC-A on LAN A must reach PC-B. R2 and LAN B already work (R2 even knows the way back). Build R1 into the network, following the steps.",
    devices: b.devices, addrs: b.addrs, nets: b.nets, tray: b.tray, preCables: b.preCables, preGw: b.preGw, preRoutes: b.preRoutes,
    flows: [{ k: 0, src: "A", dst: "192.168.20.10", dstName: "PC-B" }], solution: b.sol,
  };
}

/* ─────────────────────────── the network as cabled ─────────────────────────── */

export const emptyConfig = (): Config => ({ cables: [], gw: {}, routes: [], removed: [] });

const devOf = (ref: string) => ref.split(".")[0];

/** Which port refs a device has. */
export function portsOf(lv: Level, dev: string) {
  const d = lv.devices.find((x) => x.id === dev);
  if (!d) return [];
  if (d.kind === "router") return ROUTER_PORTS.map((p) => `${dev}.${p}`);
  if (d.kind === "switch") return SWITCH_PORTS.map((p) => `${dev}.${p}`);
  if (d.kind === "pc") return [`${dev}.N`];
  return [`${dev}.S0`];
}

/** Why a cable can't go here, or null. */
export function cableProblem(lv: Level, cables: Cable[], a: string, b: string, trayLeft: { copper: number; serial: number }) {
  if (devOf(a) === devOf(b)) return "A cable has to join two different devices.";
  if (!portsOf(lv, devOf(a)).includes(a) || !portsOf(lv, devOf(b)).includes(b)) return "That isn't a port.";
  const used = new Set(cables.flatMap((c) => [c.a, c.b]));
  if (used.has(a)) return `${portName(a)} already has a cable. Remove it first (✕ on the cable).`;
  if (used.has(b)) return `${portName(b)} already has a cable. Remove it first (✕ on the cable).`;
  if (isSerial(a) !== isSerial(b)) return "A serial port only connects to another serial port, with a serial cable.";
  if (isSerial(a) && trayLeft.serial <= 0) return "No serial cables left in the tray.";
  if (!isSerial(a) && trayLeft.copper <= 0) return "No copper cables left in the tray.";
  return null;
}

/** All cables in use: the level's, then the player's valid ones (in order, within the tray). */
export function allCables(lv: Level, cfg: Config) {
  const out = [...lv.preCables];
  const left = { ...lv.tray };
  for (const c of cfg.cables) {
    if (cableProblem(lv, out, c.a, c.b, left)) continue;
    out.push(c);
    if (isSerial(c.a)) left.serial--;
    else left.copper--;
  }
  return out;
}

export function trayLeft(lv: Level, cfg: Config) {
  const left = { ...lv.tray };
  for (const c of allCables(lv, cfg).slice(lv.preCables.length)) {
    if (isSerial(c.a)) left.serial--;
    else left.copper--;
  }
  return left;
}

type Net = {
  cables: Cable[];
  seg: (ref: string) => string;
  up: (ref: string) => boolean;
  addr: (ref: string) => Addr | null;
};

function wire(lv: Level, cfg: Config): Net {
  const cables = allCables(lv, cfg);
  const parent = new Map<string, string>();
  const node = (ref: string) => (lv.devices.find((d) => d.id === devOf(ref))?.kind === "switch" ? devOf(ref) : ref);
  const find = (x: string): string => {
    let p = parent.get(x) ?? x;
    while (p !== (parent.get(p) ?? p)) p = parent.get(p) ?? p;
    return p;
  };
  for (const c of cables) {
    const ra = find(node(c.a));
    const rb = find(node(c.b));
    if (ra !== rb) parent.set(ra, rb);
  }
  const used = new Set(cables.flatMap((c) => [c.a, c.b]));
  return {
    cables,
    seg: (ref) => find(node(ref)),
    up: (ref) => used.has(ref),
    addr: (ref) => lv.addrs.find((a) => `${a.dev}.${a.port}` === ref) ?? null,
  };
}

export type TableRow = { code: "C" | "L" | "S" | "S*"; addr: string; len: number; port: string; via: string | null; mine: boolean; preset: number | null; locked: boolean; down: boolean };

/** What `show ip route` shows on a router: C and L for its up ports, then the static routes. */
export function table(lv: Level, cfg: Config, rid: string, net = wire(lv, cfg)): TableRow[] {
  const rows: TableRow[] = [];
  for (const ref of portsOf(lv, rid)) {
    const a = net.addr(ref);
    if (!a || !net.up(ref)) continue;
    rows.push({ code: "C", addr: netOf(a.ip, a.len), len: a.len, port: ref, via: null, mine: false, preset: null, locked: true, down: false });
    rows.push({ code: "L", addr: a.ip, len: lv.v6 ? 128 : 32, port: ref, via: null, mine: false, preset: null, locked: true, down: false });
  }
  const statics: TableRow[] = [];
  const push = (s: SRoute, mine: boolean, preset: number | null) => {
    const hop = nextHop(lv, net, s.port);
    const row: TableRow = { code: s.len === 0 ? "S*" : "S", addr: s.addr, len: s.len, port: s.port, via: hop?.ip ?? null, mine, preset, locked: !!s.locked, down: !net.up(s.port) };
    const same = statics.findIndex((x) => x.addr === s.addr && x.len === s.len);
    if (same >= 0) statics[same] = row;
    else statics.push(row);
  };
  lv.preRoutes.forEach((s, i) => s.router === rid && !cfg.removed.includes(i) && push(s, false, i));
  cfg.routes.forEach((s) => s.router === rid && push(s, true, null));
  return [...rows, ...statics].sort((a, b) => (a.len === 0 ? 1 : 0) - (b.len === 0 ? 1 : 0) || a.addr.localeCompare(b.addr, undefined, { numeric: true }) || a.len - b.len);
}

/** The other router (or the ISP) on the far side of a port, if any. */
function nextHop(lv: Level, net: Net, port: string): { ref: string; ip: string } | null {
  if (!net.up(port)) return null;
  const s = net.seg(port);
  for (const d of lv.devices) {
    if (d.kind !== "router" && d.kind !== "isp") continue;
    for (const ref of portsOf(lv, d.id)) {
      if (ref === port || !net.up(ref) || net.seg(ref) !== s) continue;
      const a = net.addr(ref);
      if (a) return { ref, ip: a.ip };
    }
  }
  return null;
}

export function rowText(row: TableRow) {
  const net = `${row.addr}/${row.len}`;
  const ifn = PORT_NAME[row.port.split(".")[1]];
  if (row.code === "C" || row.code === "L") return `${row.code.padEnd(3)}${net} is directly connected, ${ifn}`;
  if (row.down) return `${row.code.padEnd(3)}${net} out ${ifn} (port down: not installed)`;
  if (!row.via) return `${row.code.padEnd(3)}${net} is directly connected, ${ifn}`;
  return `${row.code.padEnd(3)}${net} [1/0] via ${row.via}`;
}

export type Step = { at: string; ttl: number };
export type Outcome = { k: number; ok: boolean; why: string; steps: Step[]; looped: boolean };

/** Forward one packet by the rules. Steps are device ids ("A", "R1", "ISP") with the TTL there. */
export function forward(lv: Level, cfg: Config, f: Flow, net = wire(lv, cfg)): Outcome {
  const ttlName = lv.v6 ? "hop limit" : "TTL";
  const src = lv.devices.find((d) => d.id === f.src)!;
  const me = net.addr(`${src.id}.N`)!;
  const steps: Step[] = [{ at: src.id, ttl: START_TTL }];
  const out = (ok: boolean, why: string, looped = false): Outcome => ({ k: f.k, ok, why, steps, looped });
  const pcAt = (seg: string, ip: string) => lv.devices.find((d) => d.kind === "pc" && net.up(`${d.id}.N`) && net.seg(`${d.id}.N`) === seg && net.addr(`${d.id}.N`)?.ip === ip);
  if (!net.up(`${src.id}.N`)) return out(false, `${src.label} isn't cabled to anything.`);
  if (inNet(f.dst, netOf(me.ip, me.len), me.len)) {
    const d = pcAt(net.seg(`${src.id}.N`), f.dst);
    if (!d) return out(false, `${f.dst} is on ${src.label}'s own network, but nothing with that address is connected there.`);
    steps.push({ at: d.id, ttl: START_TTL });
    return out(true, "Delivered on the local network.");
  }
  const gw = cfg.gw[src.id] ?? lv.preGw[src.id];
  if (!gw) return out(false, `${src.label} has no default gateway, so it can't send anything off its own network.`);
  if (!inNet(gw, netOf(me.ip, me.len), me.len)) return out(false, `${src.label}'s default gateway ${gw} isn't on its own network, so it can't reach it.`);
  let gport: string | null = null;
  for (const d of lv.devices)
    if (d.kind === "router")
      for (const ref of portsOf(lv, d.id)) if (net.up(ref) && net.addr(ref)?.ip === gw && net.seg(ref) === net.seg(`${src.id}.N`)) gport = ref;
  if (!gport) return out(false, `${src.label}'s default gateway ${gw} doesn't answer: no router port with that address is cabled to its network.`);
  let rid = devOf(gport);
  let ttl = START_TTL;
  const seen = new Map<string, number>();
  for (;;) {
    steps.push({ at: rid, ttl });
    seen.set(rid, (seen.get(rid) ?? 0) + 1);
    const looped = [...seen.values()].some((v) => v > 1);
    if (ttl <= 1) {
      const ring = [...seen.entries()].filter(([, v]) => v > 1).map(([k]) => k);
      return out(false, `Routing loop between ${ring.join(" and ")}: the packet went round until its ${ttlName} ran out and ${rid} dropped it.`, true);
    }
    ttl--;
    const rows = table(lv, cfg, rid, net).filter((x) => x.code !== "L" && !x.down);
    let best: TableRow | null = null;
    for (const row of rows) if (inNet(f.dst, row.addr, row.len) && (!best || row.len > best.len || (row.len === best.len && row.code === "C"))) best = row;
    if (!best) return out(false, `${rid} has no route to ${f.dst} and no default route, so it dropped the packet.`, looped);
    const seg = net.seg(best.port);
    const host = pcAt(seg, f.dst);
    if (host) {
      steps.push({ at: host.id, ttl });
      return out(true, `Delivered: ${rid} has ${f.dst}'s network out ${PORT_NAME[best.port.split(".")[1]]}.`, looped);
    }
    if (best.code === "C") return out(false, `${rid} has ${f.dst}'s network on ${PORT_NAME[best.port.split(".")[1]]}, but nothing with that address is connected there.`, looped);
    const hop = nextHop(lv, net, best.port);
    if (!hop) return out(false, `${rid} sends it out ${PORT_NAME[best.port.split(".")[1]]}, but there's no next router on that side.`, looped);
    if (devOf(hop.ref) === "ISP") {
      steps.push({ at: "ISP", ttl });
      if (lv.nets.some((n) => n.len > 0 && n.members.length && inNet(f.dst, n.addr, n.len))) return out(false, `${rid} sent a packet for our own network ${f.dst} to the ISP, which doesn't route our private networks back to us.`, looped);
      return out(true, "Delivered to the ISP and out to the internet.", looped);
    }
    rid = devOf(hop.ref);
    if (steps.length > 200) return out(false, "Lost.", true);
  }
}

export const runLevel = (lv: Level, cfg: Config) => {
  const net = wire(lv, cfg);
  return lv.flows.map((f) => forward(lv, cfg, f, net));
};

/* ─────────────────────────── review text ─────────────────────────── */

export function fixText(lv: Level, f: Flow) {
  const sol = lv.solution;
  const res = forward(lv, sol, f);
  const on = new Set(res.steps.map((s) => s.at));
  const parts: string[] = [];
  const all = [...lv.preCables, ...sol.cables];
  for (const c of all) {
    const [a, b] = [devOf(c.a), devOf(c.b)];
    const sw = (x: string) => lv.devices.find((d) => d.id === x)?.kind === "switch";
    if (sw(a) && on.has(b)) on.add(a);
    if (sw(b) && on.has(a)) on.add(b);
  }
  const shown = sol.cables.filter((c) => on.has(devOf(c.a)) && on.has(devOf(c.b)));
  const end = (ref: string) => (lv.devices.find((d) => d.id === devOf(ref))?.kind === "switch" ? devOf(ref) : portName(ref));
  if (shown.length) parts.push(`cable ${shown.map((c) => `${end(c.a)} ↔ ${end(c.b)}`).join(", ")}`);
  const gw = sol.gw[f.src];
  if (gw) parts.push(`PC-${f.src}'s default gateway ${gw}`);
  for (const s of res.steps) {
    const rt = sol.routes.filter((x) => x.router === s.at && inNet(f.dst, x.addr, x.len)).sort((a, b) => b.len - a.len)[0];
    if (!rt) continue;
    const row = table(lv, sol, s.at).find((x) => x.addr === rt.addr && x.len === rt.len)!;
    parts.push(`${s.at}: ${row.code} ${rt.addr}/${rt.len} via ${row.via ?? PORT_NAME[rt.port.split(".")[1]]}`);
  }
  return parts.join(" · ") || "Nothing more was needed on this path.";
}

export function lesson(lv: Level) {
  switch (lv.kind) {
    case "GATEWAY":
      return "A PC sends packets for other networks to its default gateway: the router interface on its own network (8.4). The router port only works once it's cabled to that LAN; without a gateway, or with one off the PC's network, nothing leaves the LAN.";
    case "STATIC":
      return "A router knows its directly connected (C) and local (L) networks by itself, once those ports are cabled and up. For a remote network it needs a route: a static route (S) out the port toward the next-hop router (8.5.3, 8.5.4).";
    case "DEFAULT":
      return "No router can list every network on the internet. A default route (S* 0.0.0.0/0, the gateway of last resort) matches anything no other route does: the edge router points it at the ISP, inside routers point theirs at the edge router (8.5.3, 8.5.6).";
    case "LONGEST":
      return "When several routes match, the router uses the best match: the longest prefix (8.5.1). The /16 summary still covers LAN X, but a /24 route for LAN Z out toward R3 beats it for LAN Z.";
    case "V6":
      return "IPv6 routing works the same way: a default gateway on the PC's /64, static routes to remote /64 prefixes, and the Hop Limit counting down like the TTL (8.3, 8.4.3, 8.5.5).";
    default:
      return "Each router forwards on its own table. If two routers point at each other for a network, the packet bounces between them; the TTL drops by 1 at every router and the packet is discarded at 0, which is what stops it looping forever (8.2.2).";
  }
}

/* ─────────────────────────── log ─────────────────────────── */

export function encode(lv: Level, cfg: Config) {
  const parts = [`L${lv.n}`];
  for (const c of cfg.cables) parts.push(`c,${c.a},${c.b}`);
  for (const [h, ip] of Object.entries(cfg.gw)) parts.push(`g,${h},${ip}`);
  for (const s of cfg.routes) parts.push(`r,${s.router},${s.addr},${s.len},${s.port}`);
  for (const x of cfg.removed) parts.push(`x,${x}`);
  return parts.join("|");
}

const REF = /^(R\d|SW\d|[A-Z]|ISP)\.(G\d|S\d|F\d|N)$/;
export function decode(entry: string): { n: number; cfg: Config } | null {
  const fields = entry.split("|");
  const m = /^L(\d{1,2})$/.exec(fields[0] ?? "");
  if (!m) return null;
  const cfg = emptyConfig();
  for (const b of fields.slice(1)) {
    const f = b.split(",");
    if (f[0] === "c" && f.length === 3 && REF.test(f[1]) && REF.test(f[2])) cfg.cables.push({ a: f[1], b: f[2] });
    else if (f[0] === "g" && f.length === 3 && /^[A-Z]$/.test(f[1]) && /^[0-9a-f.:]{2,40}$/.test(f[2])) cfg.gw[f[1]] = f[2];
    else if (f[0] === "r" && f.length === 5 && /^R\d$/.test(f[1]) && /^[0-9a-f.:]{2,40}$/.test(f[2]) && /^\d{1,3}$/.test(f[3]) && REF.test(f[4]) && f[4].startsWith(f[1] + "."))
      cfg.routes.push({ router: f[1], addr: f[2], len: Number(f[3]), port: f[4] });
    else if (f[0] === "x" && f.length === 2 && /^\d{1,2}$/.test(f[1])) cfg.removed.push(Number(f[1]));
  }
  return { n: Number(m[1]), cfg };
}

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const sends = new Map<number, Config>();
  for (const l of log) {
    const d = decode(l);
    if (d && !sends.has(d.n)) sends.set(d.n, d.cfg);
  }
  return { difficulty, sends };
}

export function gradeRouteArchitect(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, sends } = readLog(log);
  const run = makeRun(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  for (const lv of run.levels) {
    const cfg = sends.get(lv.n);
    if (!cfg) continue;
    for (const o of runLevel(lv, cfg)) {
      answered++;
      if (o.ok) correct++;
    }
  }
  const total = run.levels.reduce((s, l) => s + l.flows.length, 0);
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { score: correct, maxScore: total, percent, passed: percent >= passingScore, correct, incorrect: answered - correct, unanswered: total - answered, total };
}
