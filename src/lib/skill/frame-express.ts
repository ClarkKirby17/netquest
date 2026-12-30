/* ══════════════════════════════════════════════════════════════
   FRAME EXPRESS: what's graded (Module 7, Data Link Layer)

   A railway dispatcher. Frames are trains: each one is built car by
   car in the yard (6.3 the frame: an engine of the right protocol for
   the line, the destination and source address cars, the type car,
   the cargo = the packet, the FCS caboose = error detection), then
   sent onto the next line, which works like its medium (6.2):
     · Ethernet over a HUB: one shared track, half duplex, CSMA/CD:
       listen, and only send when the line is clear (else a collision).
     · WIRELESS (802.11): half duplex, CSMA/CA: request to send, and
       only send once the access point gives the clear to send.
     · Ethernet over a SWITCH, and the SERIAL WAN line (PPP,
       point-to-point): full duplex, both directions at once: send.
   At each router the train arrives: the receiver checks the FCS, then
   strips the frame (keeps the cargo) or scraps a damaged one, and a
   new train is built for the next line (6.1.3).

   Graded items, first try each:
     "train" (what was sent for a hop), "send" (the access, only on the
     half-duplex lines), "recv" (handling the train that arrives).

   Log: "d:<difficulty>", then "<k>:<value>" with value
     train: e.g. "ETH.TO.FROM.V4.DATA.FCS"
     send:  "CLEAR" | "BUSY" (hub) · "CTS" | "NOCTS" (wireless)
     recv:  "CHK.STRIP" | "STRIP" | "CHK.BIN" | "BIN"
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Line = "HUB" | "SWITCH" | "WIFI" | "SERIAL";
export type Engine = "ETH" | "WIFI" | "PPP";
export type Ip = "V4" | "V6";
export const LINE_INFO: Record<Line, { name: string; engine: Engine; duplex: "half" | "full"; access: string; topo: string }> = {
  HUB: { name: "Ethernet hub line", engine: "ETH", duplex: "half", access: "CSMA/CD", topo: "a shared LAN through a hub (one track for everyone)" },
  SWITCH: { name: "Ethernet switch line", engine: "ETH", duplex: "full", access: "none needed", topo: "a switched LAN (its own track each way)" },
  WIFI: { name: "Wireless line (802.11)", engine: "WIFI", duplex: "half", access: "CSMA/CA", topo: "a wireless LAN through an access point" },
  SERIAL: { name: "Serial WAN line (PPP)", engine: "PPP", duplex: "full", access: "none needed", topo: "a point-to-point WAN link between two routers" },
};

export type Device = { name: string; mac: string };
export type Order = { path: Device[]; lines: Line[]; ip: Ip; damaged: boolean[] };
export type Item = { k: number; order: number; hop: number; kind: "train" | "send" | "recv" };

export const LEVELS: Record<Difficulty, { orders: number; hops: number; damaged: number }> = {
  easy: { orders: 3, hops: 2, damaged: 1 },
  medium: { orders: 3, hops: 3, damaged: 2 },
  hard: { orders: 4, hops: 3, damaged: 3 },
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

const HOSTS = ["PC-A", "PC-B", "Laptop-C", "Phone-D", "Web Server", "File Server", "Printer-E", "Tablet-F"];
const hex2 = (r: () => number) => Math.floor(r() * 256).toString(16).toUpperCase().padStart(2, "0");
const mac = (r: () => number) => ["00", hex2(r), hex2(r), hex2(r), hex2(r), hex2(r)].join("-");

export function makeOrders(seed: string, difficulty: Difficulty): Order[] {
  const r = rng(`${seed}|frame-express|${difficulty}`);
  const lv = LEVELS[difficulty];
  /* LAN ends: every run has hub and wireless lines, plus some switch lines. */
  const ends: Line[] = shuffle(Array.from({ length: lv.orders * 2 }, (_, i) => (["HUB", "WIFI", "SWITCH"] as Line[])[i % 3]), r);
  const ips: Ip[] = shuffle(Array.from({ length: lv.orders }, (_, i) => (i % 2 ? "V6" : "V4") as Ip), r);
  const names = shuffle([...HOSTS], r);
  const r1 = { name: "R1", mac: mac(r) };
  const r2 = { name: "R2", mac: mac(r) };
  const orders: Order[] = Array.from({ length: lv.orders }, (_, o) => {
    const a = { name: names[(o * 2) % names.length], mac: mac(r) };
    const b = { name: names[(o * 2 + 1) % names.length], mac: mac(r) };
    const lines: Line[] = lv.hops === 2 ? [ends[o * 2], ends[o * 2 + 1]] : [ends[o * 2], "SERIAL", ends[o * 2 + 1]];
    const path = lv.hops === 2 ? [a, r1, b] : [a, r1, r2, b];
    return { path, lines, ip: ips[o], damaged: lines.map(() => false) };
  });
  /* Damaged arrivals (never in the first order). */
  const slots: [number, number][] = [];
  orders.forEach((o, i) => i > 0 && o.lines.forEach((_, h) => h > 0 && slots.push([i, h])));
  for (const [o, h] of shuffle(slots, r).slice(0, lv.damaged)) orders[o].damaged[h] = true;
  return orders;
}

/** Per order: hop 0 train (+ send), then for each next hop: recv, train (+ send). */
export function makeItems(orders: Order[]): Item[] {
  const items: Item[] = [];
  orders.forEach((o, i) => {
    o.lines.forEach((line, h) => {
      if (h > 0) items.push({ k: items.length, order: i, hop: h, kind: "recv" });
      items.push({ k: items.length, order: i, hop: h, kind: "train" });
      if (LINE_INFO[line].duplex === "half") items.push({ k: items.length, order: i, hop: h, kind: "send" });
    });
  });
  return items;
}
export const itemCount = (d: Difficulty) => makeItems(makeOrders("count", d)).length;

export function rightTrains(line: Line, ip: Ip): string[] {
  const e = LINE_INFO[line].engine;
  if (e === "PPP") return [`PPP.${ip}.DATA.FCS`];
  if (e === "WIFI") return [`WIFI.TO.FROM.${ip}.DATA.FCS`, "WIFI.TO.FROM.DATA.FCS"];
  return [`ETH.TO.FROM.${ip}.DATA.FCS`];
}
export const rightSend = (line: Line) => (line === "WIFI" ? "CTS" : "CLEAR");
export const rightRecv = (damaged: boolean) => (damaged ? "CHK.BIN" : "CHK.STRIP");

export function isRight(orders: Order[], it: Item, value: string) {
  const o = orders[it.order];
  if (!o) return false;
  if (it.kind === "recv") return value === rightRecv(o.damaged[it.hop]);
  if (it.kind === "send") return value === rightSend(o.lines[it.hop]);
  return rightTrains(o.lines[it.hop], o.ip).includes(value);
}

const NAMES: Record<string, string> = { ETH: "Ethernet", WIFI: "802.11", PPP: "PPP", TO: "TO", FROM: "FROM", V4: "IPv4", V6: "IPv6", DATA: "cargo", FCS: "FCS" };
export function describe(value: string, kind: Item["kind"]) {
  if (kind === "recv") return value === "CHK.STRIP" ? "Checked it, then unloaded it." : value === "CHK.BIN" ? "Checked it, then scrapped it." : value === "STRIP" ? "Unloaded it without checking." : value === "BIN" ? "Scrapped it without checking." : value;
  if (kind === "send") return ({ CLEAR: "Sent when the line was clear.", BUSY: "Sent while the line was busy.", CTS: "Requested, then sent on the clear to send.", NOCTS: "Sent without a clear to send." } as Record<string, string>)[value] ?? value;
  const p = value.split(".");
  return p.map((x) => NAMES[x] ?? x).join(" › ");
}

export function lesson(o: Order, it: Item, value: string): string {
  const line = o.lines[it.hop];
  const info = LINE_INFO[line];
  if (it.kind === "recv") {
    if (!value.startsWith("CHK")) return "A receiver checks every frame's FCS (works out the CRC again and compares) before using it.";
    return o.damaged[it.hop] ? "The FCS didn't match: the frame was damaged on the way, so it's discarded." : "The FCS matched: strip the frame and keep the packet for the next link.";
  }
  if (it.kind === "send") {
    return line === "HUB"
      ? "A hub is one shared, half-duplex medium: CSMA/CD. A NIC listens first and only sends when no one else is; two at once collide (and back off)."
      : "Wireless is half duplex and can't detect collisions: CSMA/CA. Ask to send (RTS), wait for the access point's clear to send (CTS), then send.";
  }
  const p = value.split(".");
  if (p[0] !== info.engine) return `Each link has its own frame: ${info.name} needs ${info.engine === "PPP" ? "a PPP" : info.engine === "WIFI" ? "an 802.11" : "an Ethernet"} frame. Ethernet for wired LANs (hub or switch), 802.11 for wireless, PPP for the serial WAN.`;
  const body = p.slice(1);
  if (info.engine === "PPP" && (body.includes("TO") || body.includes("FROM"))) return "A point-to-point link has only two ends: a PPP node never has to work out who a frame is for, so no MAC addresses are added.";
  if (info.engine !== "PPP" && (body.indexOf("TO") < 0 || body.indexOf("FROM") < 0)) return "A LAN frame needs both Layer 2 addresses: the destination (the next hop's NIC) and the source.";
  if (info.engine !== "PPP" && body.indexOf("TO") > body.indexOf("FROM")) return "The destination address comes first in the header, then the source.";
  if (info.engine !== "WIFI" && !body.includes(o.ip)) return `The type field names the Layer 3 protocol in the data: this packet is ${o.ip === "V4" ? "IPv4" : "IPv6"}.`;
  if (body.includes(o.ip === "V4" ? "V6" : "V4")) return `The type must match the packet: it's ${o.ip === "V4" ? "IPv4" : "IPv6"}.`;
  if (!body.includes("DATA")) return "The frame carries the packet in its data field.";
  if (body[body.length - 1] !== "FCS") return "Error detection (the FCS) is the trailer: added after the data, at the very end.";
  return "Header (addresses, type), then the data, then the FCS trailer.";
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, string>();
  for (const l of log) {
    const m = /^(\d{1,3}):([A-Z0-9.]{1,40})$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2]);
  }
  return { difficulty, calls };
}

export function gradeFrameExpress(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const orders = makeOrders(seed, difficulty ?? fallback);
  const items = makeItems(orders);
  let correct = 0;
  let answered = 0;
  for (const it of items) {
    const v = calls.get(it.k);
    if (v === undefined) continue;
    answered++;
    if (isRight(orders, it, v)) correct++;
  }
  const total = items.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { score: correct, maxScore: total, percent, passed: percent >= passingScore, correct, incorrect: answered - correct, unanswered: total - answered, total };
}
