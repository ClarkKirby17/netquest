/* ══════════════════════════════════════════════════════════════
   PACKET COURIER: what's graded (Module 6, Address Resolution)

   A top-down delivery driving game. The town is one LAN,
   192.168.10.0/24: every house shows its IP address (its house number)
   but the name on the door, its MAC address, is hidden. PC-A's depot
   hands out parcels addressed to an IP. The post office at the edge of
   town is router R1, the default gateway (192.168.10.1), the only way
   to other towns (networks).

   The megaphone is ARP (6.3): the player types an IP and shouts "Who has
   that IP?" to the whole street (a broadcast). Every house hears it;
   only the one that owns the IP answers with its MAC (the reply), which
   goes into the notebook (the ARP cache, entries fade: dynamic
   entries age out). Nobody answers for an address that isn't on the
   street: for another network the player has to ask for the gateway.
   A parcel can only be handed over at a door whose MAC is in the
   notebook.

   IPv6 parcels (9.3): ARP is IPv4 only. For an IPv6 address the van
   uses ICMPv6 Neighbor Discovery instead: NS (a Neighbor Solicitation
   for the parcel's address, answered by the owner's Neighbor
   Advertisement) and RS (a Router Solicitation, answered by the
   router's Router Advertisement). Those answers go in the neighbor
   cache, and an IPv6 parcel can only be handed over at a door in it.

   Graded (6.3.3): where each parcel is handed over first.
     · same network → the house with that IP
     · another network → the post office (gateway), even when a house
       on the street has the same last number (a trap)
   Traffic, bumps and the clock are the action and never graded.

   Log: "d:<difficulty>", then "<k>:<PLACE>" per parcel, PLACE one of
   PO H0…H9. Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export const HOUSES = ["H0", "H1", "H2", "H3", "H4", "H5", "H6", "H7", "H8", "H9"] as const;
export const PLACES = ["PO", ...HOUSES] as const;
export type Place = (typeof PLACES)[number];

export type Town = {
  ip: Record<Place, string>;
  ip6: Record<Place, string>;
  mac: Record<Place, string>;
  name: Record<Place, string>;
  pcIp: string;
  gateway: string;
  pcIp6: string;
  gateway6: string;
};

export const PREFIX6 = "2001:db8:acad:10::";

export type Parcel = { remote: boolean; v6: boolean; dst: string; answer: Place; what: string };

export const LEVELS: Record<Difficulty, { kinds: boolean[]; v6: number; ttl: number; traffic: number }> = {
  /* kinds: true = for another network. v6: how many of the last parcels are IPv6. ttl: seconds a notebook entry lasts. */
  easy: { kinds: [false, true, false, true, false, true], v6: 2, ttl: 75, traffic: 2 },
  medium: { kinds: [false, true, true, false, true, false, true, false], v6: 3, ttl: 55, traffic: 3 },
  hard: { kinds: [true, false, true, true, false, true, false, true, false, true], v6: 4, ttl: 40, traffic: 4 },
};
export const parcelCount = (d: Difficulty) => LEVELS[d].kinds.length;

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

const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");

/** The town: the same for the whole run. */
export function makeTown(seed: string): Town {
  const r = rng(`${seed}|courier-town`);
  const used = new Set<number>([1, 11]);
  const octet = () => {
    let v = 0;
    do v = 12 + Math.floor(r() * 220);
    while (used.has(v));
    used.add(v);
    return v;
  };
  const families = shuffle(["Santos", "Reyes", "Cruz", "Garcia", "Mendoza", "Torres", "Ramos", "Flores", "Bautista", "Villanueva", "Aquino", "Castillo"], r);
  const ip = {} as Record<Place, string>;
  const ip6 = {} as Record<Place, string>;
  const mac = {} as Record<Place, string>;
  const name = {} as Record<Place, string>;
  for (const p of PLACES) {
    ip[p] = `192.168.10.${p === "PO" ? 1 : octet()}`;
    ip6[p] = `${PREFIX6}${ip[p].split(".")[3]}`;
    mac[p] = `${p === "PO" ? "00-0C-29" : ["00-50-56", "3C-52-82", "A4-BB-6D", "F0-1F-AF"][Math.floor(r() * 4)]}-${hex(Math.floor(r() * 256))}-${hex(Math.floor(r() * 256))}-${hex(Math.floor(r() * 256))}`;
    name[p] = p === "PO" ? "Post office (R1, gateway)" : `${families[HOUSES.indexOf(p as (typeof HOUSES)[number])]} family`;
  }
  return { ip, ip6, mac, name, pcIp: "192.168.10.11", gateway: ip.PO, pcIp6: `${PREFIX6}11`, gateway6: ip6.PO };
}

/** This run's parcels. Remote ones reuse a house's last number on another network, as a trap. */
export function makeParcels(seed: string, difficulty: Difficulty): Parcel[] {
  const r = rng(`${seed}|courier-parcels|${difficulty}`);
  const town = makeTown(seed);
  const houses = shuffle([...HOUSES], r);
  let h = 0;
  const what = ["a print job", "a web page", "an email", "a file", "a video call", "a ping", "a game update", "a photo"];
  const { kinds, v6: n6 } = LEVELS[difficulty];
  return kinds.map((remote, i) => {
    const v6 = i >= kinds.length - n6;
    if (!remote) {
      const d = houses[h++ % houses.length];
      return { remote, v6, dst: v6 ? town.ip6[d] : town.ip[d], answer: d as Place, what: what[i % what.length] };
    }
    const trap = houses[Math.floor(r() * houses.length)];
    const last = town.ip[trap].split(".")[3];
    const k = Math.floor(r() * 4);
    const dst = v6 ? `2001:db8:acad:${["20", "30", "99", "a1"][k]}::${last}` : `${["192.168.20", "192.168.30", "172.16.5", "10.1.1"][k]}.${last}`;
    return { remote, v6, dst, answer: "PO" as Place, what: what[i % what.length] };
  });
}

/** Who answers an ARP request for this IP (null: nobody on the street has it). */
export function whoHas(town: Town, ip: string): Place | null {
  const t = ip.trim();
  return (PLACES as readonly Place[]).find((p) => town.ip[p] === t) ?? null;
}

/** Who answers a Neighbor Solicitation for this IPv6 address (null: nobody on the street has it). */
export function whoHas6(town: Town, ip: string): Place | null {
  const t = ip.trim().toLowerCase();
  return (PLACES as readonly Place[]).find((p) => town.ip6[p] === t) ?? null;
}

/** Why the right place is right (shown in the review). */
export function lesson(p: Parcel, town: Town) {
  if (p.v6) {
    if (p.remote) {
      return `${p.dst} is on another network: its /64 prefix isn't your street's (${PREFIX6}/64), even though the end matches a house. A Neighbor Solicitation gets no answer; send a Router Solicitation (RS), the router answers with a Router Advertisement (RA), and the frame goes to the gateway's MAC.`;
    }
    return `${p.dst} is on your own street (${PREFIX6}/64). IPv6 doesn't use ARP: a Neighbor Solicitation (NS) for ${p.dst} is answered by that house's Neighbor Advertisement (NA) with its MAC (${town.mac[p.answer]}), and the frame goes straight there.`;
  }
  if (p.remote) {
    return `${p.dst} is on another network (your street is 192.168.10.0/24). The frame goes to the default gateway: ARP for ${town.gateway} and hand it to the post office, which forwards it. The IP packet still says ${p.dst}.`;
  }
  return `${p.dst} is on your own street (192.168.10.0/24): ARP for ${p.dst}, only that house answers, and the frame goes straight to its MAC (${town.mac[p.answer]}).`;
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, Place>();
  const re = new RegExp(`^(\\d{1,3}):(${PLACES.join("|")})$`);
  for (const l of log) {
    const m = re.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] as Place);
  }
  return { difficulty, calls };
}

export function gradePacketCourier(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const parcels = makeParcels(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  parcels.forEach((p, i) => {
    const c = calls.get(i);
    if (!c) return;
    answered++;
    if (c === p.answer) correct++;
  });
  const total = parcels.length;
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
