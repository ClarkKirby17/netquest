/* ══════════════════════════════════════════════════════════════
   FRAME FORGE: what's graded (Module 7, Data Link Layer)

   A top-down workshop game. Every order is a packet that crosses three
   links: host → R1 → R2 → host. For each hop the player builds the
   frame for that hop's link on the workbench, piece by piece, seals it
   with the FCS and ships it; at each router the frame that arrives is
   checked and stripped (de-encapsulated) and a new frame is built for
   the next link. The address tags are printed for the player: what's
   tested is the frame, not finding the MAC.

   Graded items, first try each:
     · "frame": the frame shipped for one hop. Right =
         Ethernet LAN  → ETH  · TO · FROM · type · DATA · FCS
         wireless LAN  → WIFI · TO · FROM · (type) · DATA · FCS
         serial WAN    → PPP  · type (protocol field) · DATA · FCS
       (destination before source; the type names the packet, IPv4 or
       IPv6; a point-to-point PPP frame takes no MAC addresses; the FCS
       is the trailer, worked out over the whole frame, so it's last.)  (7.3–7.4)
     · "recv": the frame that arrives at a router. Right = check its FCS
       first (the CRC machine), then strip it if it's good or bin it if
       it's damaged (the receiver discards it).                       (7.4)

   Log: "d:<difficulty>", then "<k>:<what was done>", e.g.
   "3:PPP.V4.DATA.FCS" or "4:CHK.STRIP". Pure: game and server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Link = "ETH" | "WIFI" | "PPP";
export type Ip = "V4" | "V6";
export const LINK_INFO: Record<Link, { name: string; media: string; shell: string }> = {
  ETH: { name: "Ethernet LAN", media: "a wired Ethernet LAN", shell: "Ethernet frame" },
  WIFI: { name: "Wireless LAN", media: "an 802.11 wireless LAN", shell: "802.11 frame" },
  PPP: { name: "Serial WAN", media: "a point-to-point serial WAN link", shell: "PPP frame" },
};
export const PART_NAME: Record<string, string> = {
  ETH: "Ethernet shell", WIFI: "802.11 shell", PPP: "PPP shell",
  TO: "TO (destination) tag", FROM: "FROM (source) tag", V4: "IPv4 type stamp", V6: "IPv6 type stamp",
  DATA: "the packet (data)", FCS: "FCS trailer",
};

export type Device = { name: string; kind: "host" | "router"; mac: string };
export type Order = { path: Device[]; links: Link[]; ip: Ip; damaged: boolean[] };
export type Item = { k: number; order: number; hop: number; kind: "frame" | "recv" };

export const LEVELS: Record<Difficulty, { orders: number; damaged: number; time: number }> = {
  /* time: seconds per order for the stars (score only, not the grade). */
  easy: { orders: 3, damaged: 1, time: 150 },
  medium: { orders: 4, damaged: 2, time: 120 },
  hard: { orders: 5, damaged: 4, time: 95 },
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

const HOSTS = ["PC-A", "PC-B", "Laptop-C", "Phone-D", "Web Server", "File Server", "Printer-E", "Tablet-F"];
const hex2 = (r: () => number) => Math.floor(r() * 256).toString(16).toUpperCase().padStart(2, "0");
const mac = (r: () => number) => ["00", hex2(r), hex2(r), hex2(r), hex2(r), hex2(r)].join("-");

/** The orders for this run. */
export function makeOrders(seed: string, difficulty: Difficulty): Order[] {
  const r = rng(`${seed}|frame-forge|${difficulty}`);
  const lv = LEVELS[difficulty];
  const r1 = { name: "R1", kind: "router" as const, mac: mac(r) };
  const r2 = { name: "R2", kind: "router" as const, mac: mac(r) };
  /* Middle links: mostly serial WAN, some Ethernet between the routers. */
  const middles: Link[] = shuffle(Array.from({ length: lv.orders }, (_, i) => (i % 3 === 2 ? "ETH" : "PPP") as Link), r);
  /* Ends: a fair mix of wired and wireless. */
  const ends: Link[] = shuffle(Array.from({ length: lv.orders * 2 }, (_, i) => (i % 2 ? "WIFI" : "ETH") as Link), r);
  const ips: Ip[] = shuffle(Array.from({ length: lv.orders }, (_, i) => (i % 2 ? "V6" : "V4") as Ip), r);
  /* Damaged frames: arrivals at routers (hops 1 and 2), never the first order's. */
  const slots: [number, number][] = [];
  for (let o = 1; o < lv.orders; o++) for (const h of [1, 2]) slots.push([o, h]);
  const bad = new Set(shuffle(slots, r).slice(0, lv.damaged).map(([o, h]) => `${o}:${h}`));
  const names = shuffle([...HOSTS], r);
  return Array.from({ length: lv.orders }, (_, o) => {
    const a = names[(o * 2) % names.length];
    let b = names[(o * 2 + 1) % names.length];
    if (b === a) b = names[(o * 2 + 2) % names.length];
    return {
      path: [{ name: a, kind: "host", mac: mac(r) }, r1, r2, { name: b, kind: "host", mac: mac(r) }],
      links: [ends[o * 2], middles[o], ends[o * 2 + 1]],
      ip: ips[o],
      damaged: [false, bad.has(`${o}:1`), bad.has(`${o}:2`)],
    };
  });
}

/** Graded items in order: frame hop 0, recv hop 1, frame hop 1, recv hop 2, frame hop 2, … */
export function makeItems(orders: Order[]): Item[] {
  const items: Item[] = [];
  orders.forEach((o, i) => {
    for (let h = 0; h < o.links.length; h++) {
      if (h > 0) items.push({ k: items.length, order: i, hop: h, kind: "recv" });
      items.push({ k: items.length, order: i, hop: h, kind: "frame" });
    }
  });
  return items;
}

export const itemCount = (d: Difficulty) => makeItems(makeOrders("count", d)).length;

/** The right frames for a hop (802.11 may leave out the type). */
export function rightFrames(link: Link, ip: Ip): string[] {
  if (link === "PPP") return [`PPP.${ip}.DATA.FCS`];
  if (link === "WIFI") return [`WIFI.TO.FROM.${ip}.DATA.FCS`, "WIFI.TO.FROM.DATA.FCS"];
  return [`ETH.TO.FROM.${ip}.DATA.FCS`];
}
export const rightRecv = (damaged: boolean) => (damaged ? "CHK.BIN" : "CHK.STRIP");

export function isRight(orders: Order[], it: Item, value: string) {
  const o = orders[it.order];
  if (!o) return false;
  if (it.kind === "recv") return value === rightRecv(o.damaged[it.hop]);
  return rightFrames(o.links[it.hop], o.ip).includes(value);
}

/** Why the right answer is right, for the review: the first thing wrong with what was built. */
export function lesson(o: Order, it: Item, value: string): string {
  if (it.kind === "recv") {
    if (!value.startsWith("CHK")) return "A receiver checks every frame's FCS before it uses it: it works out the CRC again and compares. Only then is the frame stripped (or discarded).";
    if (o.damaged[it.hop]) return "The CRC the receiver worked out didn't match the FCS: the bits were damaged on the way. A damaged frame is discarded, never passed up.";
    return "The FCS matched, so the frame is good: strip the header and trailer and pass the packet up (then it gets a new frame for the next link).";
  }
  const link = o.links[it.hop];
  const parts = value.split(".");
  if (parts[0] !== link) {
    return `Every link has its own frame: ${LINK_INFO[link].media} carries ${link === "PPP" ? "PPP (or HDLC)" : LINK_INFO[link].shell}s. Ethernet frames are for wired LANs, 802.11 frames for wireless, PPP/HDLC for serial WAN links.`;
  }
  const body = parts.slice(1);
  if (link === "PPP" && (body.includes("TO") || body.includes("FROM"))) {
    return "A point-to-point link has only one other end, so PPP adds no MAC addresses: its address field is always all 1s (broadcast).";
  }
  const ti = body.indexOf("TO");
  const fi = body.indexOf("FROM");
  if (link !== "PPP" && (ti < 0 || fi < 0)) return "On a LAN the frame needs both MAC addresses: the destination (the next hop on this link) and the source.";
  if (link !== "PPP" && ti > fi) return "In the header the destination MAC comes first, then the source MAC: a NIC reads the destination first to see if the frame is for it.";
  if (link !== "WIFI" && !body.includes(o.ip)) return `The type (protocol) field names what's in the data: this packet is ${o.ip === "V4" ? "IPv4" : "IPv6"}, so the field says ${o.ip === "V4" ? "IPv4 (0x0800)" : "IPv6 (0x86DD)"}.`;
  if (body.includes(o.ip === "V4" ? "V6" : "V4")) return `The type field must match the packet inside: this one is ${o.ip === "V4" ? "IPv4" : "IPv6"}.`;
  if (!body.includes("DATA")) return "The frame carries the packet in its data field: it goes in after the header.";
  if (body[body.length - 1] !== "FCS") return "The FCS is the trailer: the CRC is worked out over the whole frame, so it's added last, after everything else.";
  return "Header first (addresses, then type), then the data, then the FCS trailer, in that order.";
}

/** Describe what was built, for the review. */
export function describe(value: string, kind: Item["kind"]) {
  if (kind === "recv") {
    return value === "CHK.STRIP" ? "Checked it, then stripped it." : value === "CHK.BIN" ? "Checked it, then binned it." : value === "STRIP" ? "Stripped it without checking." : value === "BIN" ? "Binned it without checking." : value;
  }
  const p = value.split(".");
  const n: Record<string, string> = { ETH: "Ethernet", WIFI: "802.11", PPP: "PPP", TO: "TO", FROM: "FROM", V4: "IPv4", V6: "IPv6", DATA: "data", FCS: "FCS" };
  return `${n[p[0]] ?? p[0]}: ${p.slice(1).map((x) => n[x] ?? x).join(" · ") || "(empty)"}`;
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, string>();
  for (const l of log) {
    const m = /^(\d{1,3}):([A-Z0-9.]{1,60})$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2]);
  }
  return { difficulty, calls };
}

export function gradeFrameForge(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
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
