/* ══════════════════════════════════════════════════════════════
   FRAME HERO: what's graded (Module 7, Data Link Layer)

   A Guitar Hero-style rhythm game. The four lanes are four stations on
   a link; every note is a station with a frame to send right now. The
   song goes through sections, each on a different kind of link, and the
   player plays (transmits) the notes in time.

   Most notes are just the rhythm. The graded moments are:
     · chords: two stations want to send at the very same moment.
         HUB (shared, half-duplex, CSMA/CD) and WIRELESS (half-duplex,
         CSMA/CA): only one may transmit; play exactly ONE note and the
         other backs off (play both = a collision).
         SWITCH (full-duplex) and SERIAL point-to-point (full-duplex):
         both can send at once; play BOTH (holding one back is a
         needless backoff).                                  (7.2–7.3)
     · bad frames: a frame whose FCS doesn't match the CRC must be
       discarded: DON'T play it.                                 (7.4)
   The first play of each graded moment is its grade; the rest of the
   notes give score and combo only.

   Log: "d:<difficulty>", then "<k>:<n>" per graded moment, n = how many
   of its notes were played (0, 1 or 2). Pure: the game and the server
   share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Medium = "hub" | "switch" | "wifi" | "serial";
export const MEDIUM_INFO: Record<Medium, { name: string; sub: string; full: boolean; lanes: number[] }> = {
  hub: { name: "HUB", sub: "a shared Ethernet hub", full: false, lanes: [0, 1, 2, 3] },
  switch: { name: "SWITCH", sub: "switched Ethernet, full-duplex ports", full: true, lanes: [0, 1, 2, 3] },
  wifi: { name: "WIRELESS", sub: "an 802.11 WLAN", full: false, lanes: [0, 1, 2, 3] },
  serial: { name: "SERIAL", sub: "a point-to-point WAN link between two routers", full: true, lanes: [0, 3] },
};

export const BPM = 120;
export const BEAT = 60000 / BPM;
export const SECTION_BEATS = 16;
export const LEAD_IN = 3000;

export type Note = {
  /** Time it should be played, ms from the song's start. */
  t: number;
  lane: number;
  kind: "note" | "chord" | "bad";
  /** Graded moment index (chords share one), -1 for rhythm notes. */
  g: number;
};
export type Section = { medium: Medium; start: number };
export type Moment = { k: number; kind: "chord" | "bad"; medium: Medium; t: number; expect: number };
export type Chart = { sections: Section[]; notes: Note[]; moments: Moment[]; length: number };

export const LEVELS: Record<Difficulty, { media: Medium[]; chords: number; bad: number[]; window: number; travel: number; density: [number, number] }> = {
  /* bad: which sections get a bad frame. window: ± ms to hit. travel: ms a note takes down the highway.
     density: chance of a rhythm note on a beat / between beats. */
  easy: { media: ["switch", "hub", "switch", "hub", "wifi", "serial"], chords: 2, bad: [2, 4], window: 170, travel: 2200, density: [0.75, 0.15] },
  medium: { media: ["hub", "switch", "wifi", "hub", "serial", "switch", "wifi"], chords: 2, bad: [1, 3, 5, 6], window: 150, travel: 1900, density: [0.85, 0.3] },
  hard: { media: ["switch", "hub", "wifi", "serial", "hub", "switch", "wifi", "hub"], chords: 2, bad: [1, 2, 3, 5, 6, 7], window: 130, travel: 1650, density: [0.9, 0.45] },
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

/** The song for this run: sections, notes and the graded moments. */
export function makeChart(seed: string, difficulty: Difficulty): Chart {
  const r = rng(`${seed}|frame-hero|${difficulty}`);
  const lv = LEVELS[difficulty];
  const sections: Section[] = [];
  const notes: Note[] = [];
  const moments: Moment[] = [];
  const half = BEAT / 2;
  lv.media.forEach((medium, si) => {
    const start = LEAD_IN + si * SECTION_BEATS * BEAT;
    sections.push({ medium, start });
    const lanes = MEDIUM_INFO[medium].lanes;
    /* Eighth-note slots from beat 2 to beat 15 (the first two beats show the banner). */
    const slots: number[] = [];
    for (let e = 4; e < (SECTION_BEATS - 1) * 2; e++) slots.push(e);
    /* Graded slots on beats, spread out: chords and maybe a bad frame. */
    const beatsFree = shuffle([3, 5, 7, 9, 11, 13], r);
    const gradedBeats = beatsFree.slice(0, lv.chords + (lv.bad.includes(si) ? 1 : 0)).map((b) => b * 2);
    const gradedSet = new Set(gradedBeats.flatMap((e) => [e - 1, e, e + 1]));
    gradedBeats.forEach((e, i) => {
      const t = start + e * half;
      if (i < lv.chords) {
        const pair = shuffle([...lanes], r).slice(0, 2).sort((a, b) => a - b);
        const k = moments.length;
        moments.push({ k, kind: "chord", medium, t, expect: MEDIUM_INFO[medium].full ? 2 : 1 });
        for (const lane of pair) notes.push({ t, lane, kind: "chord", g: k });
      } else {
        const k = moments.length;
        moments.push({ k, kind: "bad", medium, t, expect: 0 });
        notes.push({ t, lane: lanes[Math.floor(r() * lanes.length)], kind: "bad", g: k });
      }
    });
    /* Rhythm notes on the other slots: about every other eighth, never next to a graded one. */
    let last = -1;
    for (const e of slots) {
      if (gradedSet.has(e)) continue;
      if (r() < (e % 2 === 0 ? lv.density[0] : lv.density[1])) {
        let lane = lanes[Math.floor(r() * lanes.length)];
        if (lane === last && lanes.length > 2) lane = lanes[(lanes.indexOf(lane) + 1) % lanes.length];
        last = lane;
        notes.push({ t: start + e * half, lane, kind: "note", g: -1 });
      }
    }
  });
  notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
  const length = LEAD_IN + lv.media.length * SECTION_BEATS * BEAT + 2000;
  return { sections, notes, moments, length };
}

export const momentCount = (d: Difficulty) => makeChart("count", d).moments.length;

/** Why a moment's right answer is right (for the review). */
export function lesson(m: Moment) {
  if (m.kind === "bad") return "The frame's FCS didn't match the CRC the receiver worked out: the frame is corrupted and is discarded (not passed up). So you don't play it.";
  if (m.medium === "hub") return "A hub is one shared, half-duplex wire: CSMA/CD. Two stations sending at once collide. One sends; the other backs off and tries later.";
  if (m.medium === "wifi") return "Wireless is half-duplex and can't detect collisions while sending: CSMA/CA avoids them. One station sends at a time; the other waits.";
  if (m.medium === "switch") return "A switch port is its own full-duplex link: no shared wire, no collisions, no CSMA/CD. Both stations send at once.";
  return "A point-to-point serial link has only two ends and is full-duplex: no media contention, so both routers send at once.";
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, number>();
  for (const l of log) {
    const m = /^(\d{1,3}):([012])$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), Number(m[2]));
  }
  return { difficulty, calls };
}

export function gradeFrameHero(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const { moments } = makeChart(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  for (const m of moments) {
    const c = calls.get(m.k);
    if (c === undefined) continue;
    answered++;
    if (c === m.expect) correct++;
  }
  const total = moments.length;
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
