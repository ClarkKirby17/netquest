/* ══════════════════════════════════════════════════════════════
   COLLISION COURSE: what's graded (Module 7, Data Link Layer)

   A top-down stealth game. The player IS the frame, crossing a building
   from one device to another, hop by hop (6.1.3: each link gets its own
   frame). In each room a wardrobe builds the disguise for the next link
   (6.3 the frame: the header for the link's protocol, the destination
   and source addresses, the type, the packet, the FCS trailer last).
   Then the link has to be crossed the way its medium works (6.2):
     · a HUB corridor is shared and half duplex (CSMA/CD): listen to the
       line activity and only go when it's clear, or it's a collision;
     · a WIRELESS hall is half duplex (CSMA/CA): request to send and only
       go once the access point gives the clear to send;
     · a SWITCH hallway and the SERIAL WAN bridge (PPP, point-to-point)
       are full duplex: go any time.
   At the next device a guard checks the frame (a wrong one is sent back)
   and its FCS (a frame hit by electrical noise fails the check).

   The routes and the right frames are Frame Express's (one module, one
   set of rules); the frames are built and crossed differently.

   Graded items, first try each:
     "frame" (the first frame sent onto each link) and
     "send" (how each half-duplex link was entered).
   Log: "d:<difficulty>", then "<k>:<value>":
     frame: e.g. "ETH.TO.FROM.V4.DATA.FCS"
     send:  "CLEAR" | "BUSY" (hub) · "CTS" | "NOCTS" (wireless)
   ══════════════════════════════════════════════════════════════ */

import {
  isDifficulty, LINE_INFO, makeOrders as expressOrders, rightSend, rightTrains,
  type Difficulty, type Ip, type Line, type Order,
} from "./frame-express";

export { isDifficulty, LINE_INFO, rightSend, rightTrains };
export type { Difficulty, Ip, Line, Order };

export type Item = { k: number; order: number; hop: number; kind: "frame" | "send" };

export const makeOrders = (seed: string, difficulty: Difficulty): Order[] => expressOrders(`${seed}|collision-course`, difficulty);

export function makeItems(orders: Order[]): Item[] {
  const items: Item[] = [];
  orders.forEach((o, i) =>
    o.lines.forEach((line, h) => {
      items.push({ k: items.length, order: i, hop: h, kind: "frame" });
      if (LINE_INFO[line].duplex === "half") items.push({ k: items.length, order: i, hop: h, kind: "send" });
    }),
  );
  return items;
}
export const itemCount = (d: Difficulty) => makeItems(makeOrders("count", d)).length;

export function isRight(orders: Order[], it: Item, value: string) {
  const o = orders[it.order];
  const line = o.lines[it.hop];
  return it.kind === "frame" ? rightTrains(line, o.ip).includes(value) : value === rightSend(line);
}

const NAMES: Record<string, string> = { ETH: "Ethernet", WIFI: "802.11", PPP: "PPP", TO: "TO", FROM: "FROM", V4: "IPv4", V6: "IPv6", DATA: "packet", FCS: "FCS" };
const SENDS: Record<string, string> = {
  CLEAR: "went in while the line was clear",
  BUSY: "went in while the line was busy (a collision)",
  CTS: "went in with a clear to send",
  NOCTS: "went in without a clear to send",
};

export function describe(value: string, kind: Item["kind"]) {
  if (kind === "send") return SENDS[value] ?? value;
  return value.split(".").map((x) => NAMES[x] ?? x).join(" › ");
}

export function lesson(o: Order, it: Item, value: string) {
  const line = o.lines[it.hop];
  const info = LINE_INFO[line];
  if (it.kind === "send") {
    return line === "HUB"
      ? "A hub is one shared medium, half duplex. Ethernet uses CSMA/CD there: listen first (carrier sense) and only send when nobody else is; two frames at once collide, a jam signal goes out and both wait a random backoff."
      : "Wireless is half duplex and can't hear collisions, so 802.11 uses CSMA/CA: ask the access point with a request to send and only send after its clear to send.";
  }
  const parts = value.split(".");
  const e = parts[0];
  if (e !== info.engine)
    return `Each link has its own data link protocol: the ${info.name} needs a ${NAMES[info.engine]} frame. A router strips the old frame and builds a new one for the next link.`;
  if (e === "PPP") return "A point-to-point WAN link has only two ends, so its PPP frame needs no destination or source MAC addresses: header (with the protocol type), the packet, then the FCS trailer.";
  if (parts.indexOf("TO") > parts.indexOf("FROM") || parts.indexOf("TO") < 0 || parts.indexOf("FROM") < 0)
    return "An Ethernet or 802.11 header carries the destination address first, then the source address.";
  if (parts[parts.length - 1] !== "FCS") return "The FCS (frame check sequence) is the trailer: it goes last, after the packet, so the receiver can check the whole frame for errors.";
  if (e === "ETH" && !parts.includes(o.ip)) return `Ethernet's type field says what's inside: this packet is ${o.ip === "V4" ? "IPv4 (0x0800)" : "IPv6 (0x86DD)"}.`;
  return "The header (protocol, addresses, type) comes first, then the packet as the data, then the FCS trailer.";
}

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

export function gradeCollisionCourse(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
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
