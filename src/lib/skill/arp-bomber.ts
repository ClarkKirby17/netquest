/* ══════════════════════════════════════════════════════════════
   BROADCAST BOMBER: what's graded (Module 6, Address Resolution)

   A Bomberman-style maze game. The maze is one LAN (192.168.10.0/24,
   with IPv6 on medium and hard): PC-A (the player's host), six other
   hosts, switch S1 and router R1, the default gateway, behind crates.
   Each round PC-A has a packet to send. The player drops ARP request
   bombs: a broadcast (FF-FF-FF-FF-FF-FF) whose blast floods the
   corridors; every device it reaches answers with its MAC, which goes
   into PC-A's ARP cache (6.2–6.3). Cache entries age out (dynamic
   entries), so they may need a fresh request.

   Then the frame is carried through the maze and delivered to a device
   whose MAC is in the cache. That is the graded decision (6.3.3):
     · destination on the same network → the host itself
     · destination on another network → the default gateway, R1
       (the IP packet still says the far host's IP; only the frame
       goes to the router's MAC)
     · IPv6 rounds use Neighbor Solicitation / Advertisement (6.3.6)
       for the same job, still delivered to the neighbor that owns
       the address.
   The first delivery of a round is its grade. Enemies (broadcast-storm
   bugs), crates and lives are the action and never graded.

   Log: "d:<difficulty>", then "<k>:<DEVICE>" per round, DEVICE one of
   R1 S1 H0…H5. Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export const DEVICES = ["R1", "S1", "H0", "H1", "H2", "H3", "H4", "H5"] as const;
export type DeviceId = (typeof DEVICES)[number];
export const HOSTS: DeviceId[] = ["H0", "H1", "H2", "H3", "H4", "H5"];

export type Lan = {
  /** IPv4 of every device (S1's is its management address). */
  ip: Record<DeviceId, string>;
  ip6: Record<DeviceId, string>;
  mac: Record<DeviceId, string>;
  name: Record<DeviceId, string>;
  pcIp: string;
  pcIp6: string;
  pcMac: string;
  gateway: string;
};

export type RoundKind = "local" | "remote" | "v6";
export type Round = {
  kind: RoundKind;
  /** The packet's destination address, as PC-A's app knows it. */
  dst: string;
  /** Who should get the frame. */
  answer: DeviceId;
  /** What the packet is, for flavour. */
  what: string;
};

export const LEVELS: Record<Difficulty, { kinds: RoundKind[]; ttl: number }> = {
  easy: { kinds: ["local", "remote", "local", "remote", "local", "remote"], ttl: 60 },
  medium: { kinds: ["local", "remote", "v6", "remote", "local", "v6", "remote", "local"], ttl: 40 },
  hard: { kinds: ["remote", "local", "v6", "remote", "v6", "local", "remote", "v6", "local", "remote"], ttl: 28 },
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

const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");

/** The LAN for this run: same for the whole run, like a real office. */
export function makeLan(seed: string): Lan {
  const r = rng(`${seed}|arp-lan`);
  const used = new Set<number>([1, 2, 11]);
  const octet = () => {
    let v = 0;
    do v = 12 + Math.floor(r() * 200);
    while (used.has(v));
    used.add(v);
    return v;
  };
  const mac = (oui: string) => `${oui}-${hex(Math.floor(r() * 256))}-${hex(Math.floor(r() * 256))}-${hex(Math.floor(r() * 256))}`;
  const names = shuffle(["Printer", "Lab PC", "Faculty PC", "Library PC", "File server", "Kiosk", "Registrar PC", "Laptop"], r);
  const ip = {} as Record<DeviceId, string>;
  const ip6 = {} as Record<DeviceId, string>;
  const m = {} as Record<DeviceId, string>;
  const name = {} as Record<DeviceId, string>;
  for (const d of DEVICES) {
    const o = d === "R1" ? 1 : d === "S1" ? 2 : octet();
    ip[d] = `192.168.10.${o}`;
    ip6[d] = `2001:db8:acad:10::${o.toString(16)}`;
    m[d] = d === "R1" ? mac("00-0C-29") : d === "S1" ? mac("00-1B-54") : mac(["00-50-56", "3C-52-82", "A4-BB-6D", "F0-1F-AF"][Math.floor(r() * 4)]);
    name[d] = d === "R1" ? "R1 (gateway)" : d === "S1" ? "Switch S1" : names[HOSTS.indexOf(d)];
  }
  return { ip, ip6, mac: m, name, pcIp: "192.168.10.11", pcIp6: "2001:db8:acad:10::b", pcMac: mac("00-50-56"), gateway: ip.R1 };
}

/** This run's rounds. Remote destinations reuse a host's last octet on another network, as a trap. */
export function makeRounds(seed: string, difficulty: Difficulty): Round[] {
  const r = rng(`${seed}|arp-rounds|${difficulty}`);
  const lan = makeLan(seed);
  const hosts = shuffle([...HOSTS], r);
  let h = 0;
  const nextHost = () => hosts[h++ % hosts.length];
  const what = ["a web request", "a print job", "a file upload", "a ping", "an email", "a video call"];
  return LEVELS[difficulty].kinds.map((kind, i) => {
    if (kind === "local") {
      const d = nextHost();
      return { kind, dst: lan.ip[d], answer: d, what: what[i % what.length] };
    }
    if (kind === "v6") {
      const d = nextHost();
      return { kind, dst: lan.ip6[d], answer: d, what: what[i % what.length] };
    }
    /* Another network: same last octet as a LAN host (trap), different network. */
    const trap = hosts[Math.floor(r() * hosts.length)];
    const last = lan.ip[trap].split(".")[3];
    const net = ["192.168.20", "192.168.30", "172.16.5", "10.1.1"][Math.floor(r() * 4)];
    return { kind, dst: `${net}.${last}`, answer: "R1" as DeviceId, what: what[i % what.length] };
  });
}

export const roundCount = (d: Difficulty) => LEVELS[d].kinds.length;

/** Why the right device is right (shown after a wrong delivery, and after a right one). */
export function lesson(rd: Round, lan: Lan) {
  if (rd.kind === "remote") {
    return `${rd.dst} is on another network (PC-A is on 192.168.10.0/24). The frame goes to the default gateway's MAC (R1, ${lan.gateway}); the IP packet still says ${rd.dst}.`;
  }
  const d = rd.answer;
  if (rd.kind === "v6") return `${rd.dst} is on PC-A's own link: Neighbor Solicitation finds its MAC and the frame goes straight to ${lan.name[d]} (${lan.mac[d]}).`;
  return `${rd.dst} is on PC-A's own network (192.168.10.0/24): the frame goes straight to ${lan.name[d]} at ${lan.mac[d]}.`;
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, DeviceId>();
  const re = new RegExp(`^(\\d{1,3}):(${DEVICES.join("|")})$`);
  for (const l of log) {
    const m = re.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] as DeviceId);
  }
  return { difficulty, calls };
}

export function gradeArpBomber(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const rounds = makeRounds(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  rounds.forEach((rd, i) => {
    const c = calls.get(i);
    if (!c) return;
    answered++;
    if (c === rd.answer) correct++;
  });
  const total = rounds.length;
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
