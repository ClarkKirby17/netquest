/* ══════════════════════════════════════════════════════════════
   CABLE CREW: what's graded (Module 4, Physical Layer)

   A top-down action puzzle. The player is the cable tech on an office
   floor. Each job is a link to build: grab a spool from the shelf,
   start at the patch panel (or the street box), walk the cable through
   the building, then terminate it (crimp the 8 wires in T568B order for
   copper). The link tester then checks it against the physical layer:

     · the medium's length limit (UTP/STP 100 m, coax 500 m, multimode
       fiber 500 m (as Module 4 says), single-mode fiber tens of km)
     · EMI: unshielded UTP laid through electrical noise fails
     · the far end's port (a PC has RJ-45, a TV box an F-connector, a
       building or ISP uplink a fiber port)
     · devices that move around need wireless: an access point
     · the crimp: T568B pinout

   There is no menu of answers: the link is built, and the first test of
   each job is its grade.

   Log: "d:<difficulty>", then "<k>:<RESULT>" per job, RESULT one of
   OK | LONG | NOISE | PORT | NOAP | PIN ("f:<k>" marks a job whose link
   finally passed, for resuming; it isn't graded). The run's jobs are rebuilt
   here from the session id. Pure: the game and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export const MEDIA = ["UTP", "STP", "COAX", "MMF", "SMF"] as const;
export type Medium = (typeof MEDIA)[number];
export const MEDIUM_INFO: Record<Medium, { name: string; short: string; max: number; copper: boolean; shielded: boolean; color: number }> = {
  UTP: { name: "UTP copper (Cat 6)", short: "UTP", max: 100, copper: true, shielded: false, color: 0x3d8bff },
  STP: { name: "STP copper (shielded)", short: "STP", max: 100, copper: true, shielded: true, color: 0xb8c4d8 },
  COAX: { name: "Coaxial cable", short: "Coax", max: 500, copper: false, shielded: true, color: 0x2b2b2b },
  MMF: { name: "Multimode fiber", short: "MM fiber", max: 500, copper: false, shielded: true, color: 0xff9a2e },
  SMF: { name: "Single-mode fiber", short: "SM fiber", max: 40000, copper: false, shielded: true, color: 0xffe14d },
};

/** T568B, pins 1–8. */
export const T568B = ["white-orange", "orange", "white-green", "blue", "white-blue", "green", "white-brown", "brown"] as const;
export type Wire = (typeof T568B)[number];

export const JOB_KINDS = ["desk", "emi", "bldg", "isp", "tv", "wifi"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const JOB_INFO: Record<JobKind, { title: string; brief: string; accept: Medium[]; extra: number; from: "panel" | "street" }> = {
  desk: {
    title: "Desk", brief: "A new PC needs a wired link to the patch panel.",
    accept: ["UTP", "STP"], extra: 0, from: "panel",
  },
  emi: {
    title: "Motor room", brief: "The motor controller PC needs a wired link. The big motors throw off a lot of electrical noise.",
    accept: ["STP"], extra: 0, from: "panel",
  },
  bldg: {
    title: "Building B", brief: "Link the patch panel to Building B's switch: out the east door, then 300 m across the campus.",
    accept: ["MMF", "SMF"], extra: 300, from: "panel",
  },
  isp: {
    title: "ISP uplink", brief: "Connect the patch panel to the ISP. Their office is 30 km away; use the west conduit.",
    accept: ["SMF"], extra: 30000, from: "panel",
  },
  tv: {
    title: "Lobby TV", brief: "Bring cable TV in from the street box to the lobby TV.",
    accept: ["COAX"], extra: 0, from: "street",
  },
  wifi: {
    title: "Warehouse", brief: "The staff's handheld scanners move around the warehouse all day. Get them on the network.",
    accept: ["UTP", "STP"], extra: 0, from: "panel",
  },
};

export const RESULTS = ["OK", "LONG", "NOISE", "PORT", "NOAP", "PIN"] as const;
export type Result = (typeof RESULTS)[number];

export const LEVELS: Record<Difficulty, { kinds: JobKind[]; desks: number; rat: boolean }> = {
  easy: { kinds: ["emi", "bldg", "tv", "wifi"], desks: 2, rat: false },
  medium: { kinds: ["emi", "bldg", "isp", "tv", "wifi"], desks: 3, rat: true },
  hard: { kinds: ["emi", "bldg", "isp", "tv", "wifi"], desks: 5, rat: true },
};
export const jobCount = (d: Difficulty) => LEVELS[d].kinds.length + LEVELS[d].desks;

/** Desk jacks on the floor plan: 0–3 upper office, 4–7 lower office (farther). */
export const DESKS = 8;

export type Job = { kind: JobKind; desk: number };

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

/** This run's work orders, in order. Desks are distinct; hard uses more of the far desks. */
export function makeJobs(seed: string, difficulty: Difficulty): Job[] {
  const r = rng(`${seed}|cable-crew|${difficulty}`);
  const lv = LEVELS[difficulty];
  const near = shuffle([0, 1, 2, 3], r);
  const far = shuffle([4, 5, 6, 7], r);
  const desks = difficulty === "easy" ? [near[0], far[0]] : difficulty === "medium" ? [near[0], far[0], far[1]] : [near[0], near[1], far[0], far[1], far[2]];
  const jobs: Job[] = [...lv.kinds.map((kind) => ({ kind, desk: -1 })), ...desks.map((desk) => ({ kind: "desk" as JobKind, desk }))];
  shuffle(jobs, r);
  /* Open with a desk, so the first job teaches the walk-lay-crimp loop. */
  const firstDesk = jobs.findIndex((j) => j.kind === "desk");
  if (firstDesk > 0) [jobs[0], jobs[firstDesk]] = [jobs[firstDesk], jobs[0]];
  return jobs;
}

/* ─────────────────────────── the link tester ─────────────────────────── */

export type Build = {
  medium: Medium;
  /** Cable laid inside the building, in metres. */
  metres: number;
  /** Metres of the run inside an electrical-noise zone. */
  noisy: number;
  /** An access point is mounted at the end of the run. */
  ap: boolean;
  /** Copper only: the 8 wires as crimped, pin 1 → 8. */
  pins: Wire[] | null;
};

export const pinsOk = (pins: Wire[] | null) => Boolean(pins && pins.length === 8 && pins.every((w, i) => w === T568B[i]));

/** What the cable tester says. `total` is the whole run's length (campus/ISP legs included). */
export function testLink(job: JobKind, b: Build): { result: Result; total: number; why: string } {
  const info = JOB_INFO[job];
  const m = MEDIUM_INFO[b.medium];
  const total = Math.round(b.metres + info.extra);
  const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)} km` : `${n} m`);
  if (total > m.max) {
    return { result: "LONG", total, why: `${m.short} only carries a clean signal ${fmt(m.max)}; this run is ${fmt(total)}.` };
  }
  if (!info.accept.includes(b.medium)) {
    const port =
      job === "tv" ? "The TV box's input is a coax F-connector." :
      job === "bldg" || job === "isp" ? "The uplink port at the far end is a fiber port." :
      "The far end has an RJ-45 Ethernet port.";
    if (job === "emi" && b.medium === "UTP") return { result: "NOISE", total, why: "The motors' EMI swamps unshielded UTP. Shielded STP keeps the noise off the pairs." };
    return { result: "PORT", total, why: `${port} ${m.short} can't plug into it.` };
  }
  if (!m.shielded && b.noisy > 0) {
    return { result: "NOISE", total, why: `${Math.round(b.noisy)} m of the UTP ran through electrical noise (EMI). Route around it or use shielded cable.` };
  }
  if (job === "wifi" && !b.ap) {
    return { result: "NOAP", total, why: "Scanners that move can't stay plugged in. Mount an access point and cable that: wireless (802.11) does the rest." };
  }
  if (m.copper && !pinsOk(b.pins)) {
    return { result: "PIN", total, why: "Wrong pinout. T568B: white-orange, orange, white-green, blue, white-blue, green, white-brown, brown." };
  }
  return { result: "OK", total, why: `${m.short}, ${fmt(total)}: link up.` };
}

/* ─────────────────────────── grading ─────────────────────────── */

const PATTERN = new RegExp(`^(\\d{1,3}):(${RESULTS.join("|")})$`);

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, Result>();
  /* "f:<k>": job k's link finally passed (a run resumes after it). Not graded. */
  const finished = new Set<number>();
  for (const l of log) {
    const m = PATTERN.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] as Result);
    const f = /^f:(\d{1,3})$/.exec(l);
    if (f) finished.add(Number(f[1]));
  }
  return { difficulty, calls, finished };
}

export function gradeCableCrew(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const jobs = makeJobs(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  jobs.forEach((_, i) => {
    const c = calls.get(i);
    if (!c) return;
    answered++;
    if (c === "OK") correct++;
  });
  const total = jobs.length;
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
