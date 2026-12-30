import { describe, expect, it } from "vitest";
import {
  gradeResponse, maxTries, pointsFor, responseSchema, scoreSession, xpForPass,
  XP_BASE, XP_FLAWLESS, XP_QUICK, type ChoiceForGrading,
} from "@/lib/game-assessments/grading";

const single: ChoiceForGrading[] = [
  { id: 1, isCorrect: false, side: null, pairKey: null, correctPosition: null },
  { id: 2, isCorrect: true, side: null, pairKey: null, correctPosition: null },
];
const matching: ChoiceForGrading[] = [
  { id: 10, isCorrect: false, side: "left", pairKey: "a", correctPosition: null },
  { id: 11, isCorrect: false, side: "left", pairKey: "b", correctPosition: null },
  { id: 20, isCorrect: false, side: "right", pairKey: "a", correctPosition: null },
  { id: 21, isCorrect: false, side: "right", pairKey: "b", correctPosition: null },
];
const ordering: ChoiceForGrading[] = [
  { id: 30, isCorrect: false, side: null, pairKey: null, correctPosition: 2 },
  { id: 31, isCorrect: false, side: null, pairKey: null, correctPosition: 1 },
  { id: 32, isCorrect: false, side: null, pairKey: null, correctPosition: 3 },
];

describe("gradeResponse", () => {
  it("single-answer types", () => {
    for (const t of ["multiple_choice", "true_false", "scenario", "route_selection", "decision"] as const) {
      expect(gradeResponse(t, single, { choiceId: 2 })).toBe(true);
      expect(gradeResponse(t, single, { choiceId: 1 })).toBe(false);
      expect(gradeResponse(t, single, { choiceId: 999 })).toBe(false);
    }
  });

  it("wrong response shape is incorrect, never an error", () => {
    expect(gradeResponse("multiple_choice", single, { order: [2] })).toBe(false);
    expect(gradeResponse("matching", matching, { choiceId: 10 })).toBe(false);
    expect(gradeResponse("ordering", ordering, { pairs: [[30, 31]] })).toBe(false);
  });

  it("matching needs every left paired once, to its own right", () => {
    expect(gradeResponse("matching", matching, { pairs: [[10, 20], [11, 21]] })).toBe(true);
    expect(gradeResponse("matching", matching, { pairs: [[10, 21], [11, 20]] })).toBe(false);
    expect(gradeResponse("matching", matching, { pairs: [[10, 20]] })).toBe(false); // incomplete
    expect(gradeResponse("matching", matching, { pairs: [[10, 20], [10, 20]] })).toBe(false); // reused
    expect(gradeResponse("matching", matching, { pairs: [[20, 10], [21, 11]] })).toBe(false); // sides swapped
    expect(gradeResponse("matching", matching, { pairs: [[10, 20], [11, 99]] })).toBe(false); // unknown id
  });

  it("ordering needs the exact order with no repeats", () => {
    expect(gradeResponse("ordering", ordering, { order: [31, 30, 32] })).toBe(true);
    expect(gradeResponse("ordering", ordering, { order: [30, 31, 32] })).toBe(false);
    expect(gradeResponse("ordering", ordering, { order: [31, 30] })).toBe(false);
    expect(gradeResponse("ordering", ordering, { order: [31, 31, 32] })).toBe(false);
  });
});

describe("responseSchema", () => {
  it("rejects anything that isn't a known shape", () => {
    expect(responseSchema.safeParse({ choiceId: 3 }).success).toBe(true);
    expect(responseSchema.safeParse({ choiceId: -1 }).success).toBe(false);
    expect(responseSchema.safeParse({ choiceId: "3" }).success).toBe(false);
    expect(responseSchema.safeParse({ score: 100 }).success).toBe(false);
    expect(responseSchema.safeParse({ order: [] }).success).toBe(false);
    expect(responseSchema.safeParse({ order: Array.from({ length: 13 }, (_, i) => i + 1) }).success).toBe(false);
  });
});

describe("points and tries", () => {
  it("pointsFor applies the retry penalty and clamps it", () => {
    expect(pointsFor(false, 1, 10, 50)).toBe(0);
    expect(pointsFor(true, 1, 10, 50)).toBe(10);
    expect(pointsFor(true, 2, 10, 50)).toBe(5);
    expect(pointsFor(true, 2, 10, 150)).toBe(0);
    expect(pointsFor(true, 2, 10, -20)).toBe(10);
  });

  it("maxTries follows the policy", () => {
    expect(maxTries("move_on")).toBe(1);
    expect(maxTries("retry_with_penalty")).toBe(2);
  });
});

describe("scoreSession", () => {
  const qs = [{ id: 1, points: 10 }, { id: 2, points: 10 }, { id: 3, points: 20 }];

  it("counts each question once at its best try; unanswered = 0", () => {
    const r = scoreSession(
      qs,
      [
        { questionId: 1, isCorrect: false, pointsAwarded: 0 },
        { questionId: 1, isCorrect: true, pointsAwarded: 5 },
        { questionId: 2, isCorrect: true, pointsAwarded: 10 },
      ],
      50
    );
    expect(r).toMatchObject({ score: 15, maxScore: 40, percent: 38, passed: false, correct: 2, incorrect: 0, unanswered: 1, total: 3 });
  });

  it("ignores answers to questions not in the session", () => {
    const r = scoreSession(qs, [{ questionId: 99, isCorrect: true, pointsAwarded: 1000 }], 0);
    expect(r.score).toBe(0);
  });

  it("passes at exactly the pass mark", () => {
    const r = scoreSession([{ id: 1, points: 10 }, { id: 2, points: 10 }], [{ questionId: 1, isCorrect: true, pointsAwarded: 10 }], 50);
    expect(r.passed).toBe(true);
  });

  it("no questions never passes by accident", () => {
    expect(scoreSession([], [], 50)).toMatchObject({ percent: 0, passed: false });
  });
});

describe("xpForPass", () => {
  const base = { percent: 80, passingScore: 70, questionCount: 2, timeLimitSeconds: null, timeUsedMs: 60_000 };

  it("base XP grows with the margin over the pass mark", () => {
    expect(xpForPass({ ...base, answers: [] }).base).toBe(XP_BASE + 5);
  });

  it("flawless only when every question is right on the first try", () => {
    const clean = [
      { questionId: 1, tryNumber: 1, isCorrect: true },
      { questionId: 2, tryNumber: 1, isCorrect: true },
    ];
    expect(xpForPass({ ...base, answers: clean }).bonuses.map((b) => b.xp)).toContain(XP_FLAWLESS);
    const retried = [...clean.slice(0, 1), { questionId: 2, tryNumber: 1, isCorrect: false }, { questionId: 2, tryNumber: 2, isCorrect: true }];
    expect(xpForPass({ ...base, answers: retried }).bonuses).toHaveLength(0);
    expect(xpForPass({ ...base, answers: clean.slice(0, 1) }).bonuses).toHaveLength(0); // one unanswered
  });

  it("quick bonus only for timed games finished in half the time", () => {
    expect(xpForPass({ ...base, answers: [], timeLimitSeconds: 300, timeUsedMs: 150_000 }).bonuses[0]?.xp).toBe(XP_QUICK);
    expect(xpForPass({ ...base, answers: [], timeLimitSeconds: 300, timeUsedMs: 151_000 }).bonuses).toHaveLength(0);
    expect(xpForPass({ ...base, answers: [], timeLimitSeconds: null, timeUsedMs: 1 }).bonuses).toHaveLength(0);
  });

  it("total is base plus bonuses", () => {
    const r = xpForPass({
      ...base, timeLimitSeconds: 300, timeUsedMs: 10_000,
      answers: [{ questionId: 1, tryNumber: 1, isCorrect: true }, { questionId: 2, tryNumber: 1, isCorrect: true }],
    });
    expect(r.total).toBe(r.base + XP_FLAWLESS + XP_QUICK);
  });
});

import { appDayStart, pointsForRun, pointsForScore, pointsTopUp } from "@/lib/game-assessments/arcade-rules";

describe("arcade rules", () => {
  it("points scale with the score and stay whole", () => {
    expect(pointsForRun(50, 100)).toBe(50);
    expect(pointsForRun(50, 80)).toBe(40);
    expect(pointsForRun(50, 33)).toBe(17);
    expect(pointsForRun(50, 0)).toBe(0);
    expect(pointsForRun(50, 150)).toBe(50);
    expect(pointsForRun(50, -5)).toBe(0);
  });

  it("module and final points: 0 below the pass mark, else that percent", () => {
    expect(pointsForScore(100, 69, 70)).toBe(0);
    expect(pointsForScore(100, 70, 70)).toBe(70);
    expect(pointsForScore(100, 80, 70)).toBe(80);
    expect(pointsForScore(100, 100, 70)).toBe(100);
    expect(pointsForScore(75, 80, 70)).toBe(60);
  });

  it("a replay only tops up to the best score", () => {
    expect(pointsTopUp(80, 0)).toBe(80); // first pass at 80%
    expect(pointsTopUp(70, 80)).toBe(0); // a lower replay adds nothing
    expect(pointsTopUp(90, 80)).toBe(10); // a better replay adds the difference
    expect(pointsTopUp(0, 0)).toBe(0); // a fail adds nothing
  });

  it("a day starts at local midnight in the school's time zone", () => {
    // 05:00 on 6 Dec in Manila (UTC+8) is 21:00 UTC on 5 Dec.
    const now = new Date("2026-12-05T21:00:00Z");
    expect(appDayStart(now, "Asia/Manila").toISOString()).toBe("2026-12-05T16:00:00.000Z");
    expect(appDayStart(now, "UTC").toISOString()).toBe("2026-12-05T00:00:00.000Z");
  });
});

import { gradeConsoleQuest, JOBS, makeJobs, MODES } from "@/lib/skill/console-quest";

describe("Console Quest grading", () => {
  it("is the same run every time, 25% per floor, perfect = 100", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const jobs = makeJobs("seed-1", d);
      expect(makeJobs("seed-1", d)).toEqual(jobs);
      const perfect = ["d:" + d, ...jobs.map((k, i) => `${i}:${JOBS[k].mode}`)];
      expect(gradeConsoleQuest("seed-1", perfect, 70).percent).toBe(100);
      for (const m of MODES) expect(gradeConsoleQuest("seed-1", ["d:" + d, ...jobs.map((_, i) => `${i}:${m}`)], 70).percent).toBe(25);
      /* Only the first try on each job counts. */
      const retry = ["d:" + d, `0:${MODES.find((m) => m !== JOBS[jobs[0]].mode)}`, `0:${JOBS[jobs[0]].mode}`];
      expect(gradeConsoleQuest("seed-1", retry, 70).correct).toBe(0);
    }
  });
});

import { gradeStackDrop, judge, makeStages, pieceCount, startBuilt } from "@/lib/skill/stack-drop";

describe("Stack Drop grading", () => {
  it("builds the same stages every time; one hold slot can always sort the order", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const stages = makeStages("seed-1", d);
      expect(makeStages("seed-1", d)).toEqual(stages);
      const pieces = stages.flatMap((s) => s.pieces);
      expect(pieces.length).toBe(pieceCount(d));
      expect(pieces.map((p) => p.k)).toEqual(pieces.map((_, i) => i));
      /* Play every stage with the right moves and a single hold slot: every drop is judged right. */
      for (const st of stages) {
        let built = startBuilt(st.where);
        let held: (typeof pieces)[number] | null = null;
        const q = [...st.pieces];
        let cur = q.shift() ?? null;
        let guard = 0;
        while ((cur || held) && guard++ < 50) {
          if (!cur) {
            cur = held;
            held = null;
          }
          const p: (typeof pieces)[number] = cur!;
          const isReady = (x: (typeof pieces)[number]) => x.kind === "X" || x.kind === "T" || (x.kind === "IP" && built.T) || ((x.kind === "EH" || x.kind === "ET") && built.IP);
          if (!isReady(p)) {
            if (held && isReady(held)) {
              /* Swap with the held piece (the hold button). */
              cur = held;
              held = p;
              continue;
            }
            expect(held).toBe(null);
            held = p;
            cur = q.shift() ?? null;
            continue;
          }
          const drop = p.kind === "X" ? "bin" : p.kind === "ET" ? "right" : "left";
          expect(judge(p, built, drop).ok).toBe(true);
          if (p.kind !== "X") built = { ...built, [p.kind]: true };
          cur = q.shift() ?? null;
          if (held && !cur) {
            cur = held;
            held = null;
          }
        }
        expect(built.T && built.IP && built.EH && built.ET).toBe(true);
      }
      expect(gradeStackDrop("seed-1", ["d:" + d, ...pieces.map((p) => `${p.k}:OK`)], 70).percent).toBe(100);
      expect(gradeStackDrop("seed-1", ["d:" + d, ...pieces.map((p) => `${p.k}:NO`), ...pieces.map((p) => `${p.k}:OK`)], 70).percent).toBe(0);
    }
  });
  it("judges encapsulation and data access", () => {
    const st = makeStages("seed-2", "hard").find((s) => s.where === "host" && s.remote)!;
    const ip = st.pieces.find((p) => p.kind === "IP")!;
    const et = st.pieces.find((p) => p.kind === "ET")!;
    expect(judge(ip, startBuilt("host"), "left").ok).toBe(false);
    expect(judge(et, { T: true, IP: true, EH: false, ET: false }, "left").ok).toBe(false);
    expect(judge(et, { T: true, IP: true, EH: false, ET: false }, "right").ok).toBe(true);
    expect(judge(ip, { T: true, IP: false, EH: false, ET: false }, "bin").ok).toBe(false);
    for (const x of st.pieces.filter((p) => p.kind === "X")) {
      expect(judge(x, startBuilt("host"), "bin").ok).toBe(true);
      expect(judge(x, { T: true, IP: true, EH: false, ET: false }, "left").ok).toBe(false);
    }
  });
});

import { gradeSignalRacer, makeGates, PLACE_INFO } from "@/lib/skill/signal-racer";

describe("Signal Racer grading", () => {
  it("is the same run every time, one right lane per gate, perfect = 100", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const gates = makeGates("seed-1", d);
      expect(makeGates("seed-1", d)).toEqual(gates);
      for (const g of gates) expect(g.lanes.filter((m) => m === PLACE_INFO[g.place].answer).length).toBe(1);
      const perfect = ["d:" + d, ...gates.map((g, i) => `${i}:${PLACE_INFO[g.place].answer}`)];
      expect(gradeSignalRacer("seed-1", perfect, 70).percent).toBe(100);
      /* Always the first lane is no strategy. */
      expect(gradeSignalRacer("seed-1", ["d:" + d, ...gates.map((g, i) => `${i}:${g.lanes[0]}`)], 70).percent < 60).toBe(true);
    }
  });
});

import { gradeBitBlaster, makeRounds } from "@/lib/skill/bit-blaster";

describe("Bit Blaster grading", () => {
  it("is the same run every time, distinct targets in range, perfect = 100", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const rounds = makeRounds("seed-1", d);
      expect(makeRounds("seed-1", d)).toEqual(rounds);
      expect(new Set(rounds.map((rd) => rd.target)).size).toBe(rounds.length);
      expect(rounds[0].from).toBe("dec");
      for (const rd of rounds) expect(rd.target >= 1 && rd.target <= 255).toBe(true);
      expect(gradeBitBlaster("seed-1", ["d:" + d, ...rounds.map((rd, i) => `${i}:${rd.target}`)], 70).percent).toBe(100);
      /* One bit off is wrong; only the first transmit counts. */
      expect(gradeBitBlaster("seed-1", ["d:" + d, ...rounds.map((rd, i) => `${i}:${rd.target ^ 1}`), ...rounds.map((rd, i) => `${i}:${rd.target}`)], 70).percent).toBe(0);
    }
  });
});

import { gradeCableCrew, jobCount, makeJobs as makeCrewJobs, testLink, T568B } from "@/lib/skill/cable-crew";

describe("Cable Crew grading", () => {
  it("builds the same jobs every time, with distinct desks", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const jobs = makeCrewJobs("seed-1", d);
      expect(makeCrewJobs("seed-1", d)).toEqual(jobs);
      expect(jobs.length).toBe(jobCount(d));
      const desks = jobs.filter((j) => j.kind === "desk").map((j) => j.desk);
      expect(new Set(desks).size).toBe(desks.length);
      expect(jobs[0].kind).toBe("desk");
      expect(gradeCableCrew("seed-1", ["d:" + d, ...jobs.map((_, i) => `${i}:OK`)], 70).percent).toBe(100);
      expect(gradeCableCrew("seed-1", ["d:" + d, ...jobs.map((_, i) => `${i}:NOISE`), ...jobs.map((_, i) => `${i}:OK`)], 70).percent).toBe(0);
    }
  });
  it("tests links like the physical layer", () => {
    const pins = [...T568B];
    expect(testLink("desk", { medium: "UTP", metres: 60, noisy: 0, ap: false, pins }).result).toBe("OK");
    expect(testLink("desk", { medium: "UTP", metres: 105, noisy: 0, ap: false, pins }).result).toBe("LONG");
    expect(testLink("desk", { medium: "UTP", metres: 60, noisy: 6, ap: false, pins }).result).toBe("NOISE");
    expect(testLink("desk", { medium: "STP", metres: 60, noisy: 6, ap: false, pins }).result).toBe("OK");
    expect(testLink("desk", { medium: "UTP", metres: 60, noisy: 0, ap: false, pins: [...pins].reverse() }).result).toBe("PIN");
    expect(testLink("desk", { medium: "MMF", metres: 60, noisy: 0, ap: false, pins: null }).result).toBe("PORT");
    expect(testLink("emi", { medium: "UTP", metres: 57, noisy: 20, ap: false, pins }).result).toBe("NOISE");
    expect(testLink("emi", { medium: "STP", metres: 57, noisy: 20, ap: false, pins }).result).toBe("OK");
    expect(testLink("bldg", { medium: "UTP", metres: 84, noisy: 0, ap: false, pins }).result).toBe("LONG");
    expect(testLink("bldg", { medium: "MMF", metres: 84, noisy: 0, ap: false, pins: null }).result).toBe("OK");
    expect(testLink("isp", { medium: "MMF", metres: 6, noisy: 0, ap: false, pins: null }).result).toBe("LONG");
    expect(testLink("isp", { medium: "SMF", metres: 6, noisy: 0, ap: false, pins: null }).result).toBe("OK");
    expect(testLink("tv", { medium: "COAX", metres: 12, noisy: 0, ap: false, pins: null }).result).toBe("OK");
    expect(testLink("tv", { medium: "UTP", metres: 12, noisy: 0, ap: false, pins }).result).toBe("PORT");
    expect(testLink("wifi", { medium: "UTP", metres: 87, noisy: 0, ap: false, pins }).result).toBe("NOAP");
    expect(testLink("wifi", { medium: "UTP", metres: 87, noisy: 0, ap: true, pins }).result).toBe("OK");
  });
});

import { gradeArpBomber, makeLan, makeRounds as makeArpRounds, roundCount as arpRoundCount } from "@/lib/skill/arp-bomber";

describe("Broadcast Bomber grading", () => {
  it("is the same LAN and rounds every time; remote rounds go to R1, local to the host", () => {
    const lan = makeLan("seed-1");
    expect(makeLan("seed-1")).toEqual(lan);
    expect(new Set(Object.values(lan.ip)).size).toBe(8);
    expect(new Set(Object.values(lan.mac)).size).toBe(8);
    for (const d of ["easy", "medium", "hard"] as const) {
      const rounds = makeArpRounds("seed-1", d);
      expect(makeArpRounds("seed-1", d)).toEqual(rounds);
      expect(rounds.length).toBe(arpRoundCount(d));
      for (const rd of rounds) {
        if (rd.kind === "remote") {
          expect(rd.answer).toBe("R1");
          expect(rd.dst.startsWith("192.168.10.")).toBe(false);
        } else if (rd.kind === "local") expect(lan.ip[rd.answer]).toBe(rd.dst);
        else expect(lan.ip6[rd.answer]).toBe(rd.dst);
        expect(rd.answer === "S1").toBe(false);
      }
      expect(gradeArpBomber("seed-1", ["d:" + d, ...rounds.map((rd, i) => `${i}:${rd.answer}`)], 70).percent).toBe(100);
      expect(gradeArpBomber("seed-1", ["d:" + d, ...rounds.map((_, i) => `${i}:S1`), ...rounds.map((rd, i) => `${i}:${rd.answer}`)], 70).percent).toBe(0);
    }
  });
});

import { gradeBinaryDead, makeZombies, parseTyped, zombieCount } from "@/lib/skill/binary-dead";

describe("Binary of the Dead grading", () => {
  it("is the same run every time; typed answers parse in their base; first shot counts", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const zs = makeZombies("seed-1", d);
      expect(makeZombies("seed-1", d)).toEqual(zs);
      expect(zs.length).toBe(zombieCount(d));
      expect(new Set(zs.map((z) => z.value)).size).toBe(zs.length);
      for (const z of zs) expect(z.value >= 3 && z.value <= 255 && z.from !== z.to).toBe(true);
      expect(gradeBinaryDead("seed-1", ["d:" + d, ...zs.map((z, i) => `${i}:${z.value}`)], 70).percent).toBe(100);
      expect(gradeBinaryDead("seed-1", ["d:" + d, ...zs.map((_, i) => `${i}:X`), ...zs.map((z, i) => `${i}:${z.value}`)], 70).percent).toBe(0);
    }
    expect(parseTyped("1010 0010", "bin")).toBe(162);
    expect(parseTyped("a2", "hex")).toBe(162);
    expect(parseTyped("0xA2", "hex")).toBe(162);
    expect(parseTyped("162", "dec")).toBe(162);
    /* Leading zeros are optional: 0001, 1 and 0000 0001 are all one. */
    expect(parseTyped("0001", "bin")).toBe(1);
    expect(parseTyped("1", "bin")).toBe(1);
    expect(parseTyped("0000 0001", "bin")).toBe(1);
    expect(parseTyped("A", "hex")).toBe(10);
    expect(parseTyped("102", "bin")).toBe(null);
    expect(parseTyped("256", "dec")).toBe(null);
  });
});

import { gradePacketCourier, makeParcels, makeTown, parcelCount, whoHas, whoHas6 } from "@/lib/skill/packet-courier";

describe("Packet Courier grading", () => {
  it("is the same town and parcels every time; only the owner answers; remote goes to the post office", () => {
    const town = makeTown("seed-1");
    expect(makeTown("seed-1")).toEqual(town);
    expect(new Set(Object.values(town.ip)).size).toBe(11);
    expect(whoHas(town, town.gateway)).toBe("PO");
    expect(whoHas(town, "172.16.5.20")).toBe(null);
    for (const d of ["easy", "medium", "hard"] as const) {
      const ps = makeParcels("seed-1", d);
      expect(makeParcels("seed-1", d)).toEqual(ps);
      expect(ps.length).toBe(parcelCount(d));
      expect(ps.some((p) => p.v6 && p.remote) && ps.some((p) => p.v6 && !p.remote)).toBe(true);
      for (const p of ps) {
        const who = p.v6 ? whoHas6 : whoHas;
        expect(whoHas(town, p.dst) === null || !p.v6).toBe(true);
        if (p.remote) {
          expect(p.answer).toBe("PO");
          expect(who(town, p.dst)).toBe(null);
        } else expect(who(town, p.dst)).toBe(p.answer);
      }
      expect(whoHas6(town, town.gateway6)).toBe("PO");
      expect(gradePacketCourier("seed-1", ["d:" + d, ...ps.map((p, i) => `${i}:${p.answer}`)], 70).percent).toBe(100);
      expect(gradePacketCourier("seed-1", ["d:" + d, ...ps.map((p, i) => `${i}:${p.answer === "PO" ? "H0" : "PO"}`), ...ps.map((p, i) => `${i}:${p.answer}`)], 70).percent).toBe(0);
    }
  });
});

import { gradeFrameHero, makeChart, momentCount, MEDIUM_INFO } from "@/lib/skill/frame-hero";

describe("Frame Hero grading", () => {
  it("is the same chart every time; half-duplex chords want one, full-duplex both, bad frames none", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const c = makeChart("seed-1", d);
      expect(makeChart("seed-1", d)).toEqual(c);
      expect(c.moments.length).toBe(momentCount(d));
      for (const m of c.moments) {
        const notes = c.notes.filter((n) => n.g === m.k);
        if (m.kind === "bad") {
          expect(m.expect).toBe(0);
          expect(notes.length).toBe(1);
        } else {
          expect(notes.length).toBe(2);
          expect(new Set(notes.map((n) => n.lane)).size).toBe(2);
          expect(m.expect).toBe(MEDIUM_INFO[m.medium].full ? 2 : 1);
          for (const n of notes) expect(MEDIUM_INFO[m.medium].lanes).toContain(n.lane);
        }
      }
      const right = c.moments.map((m) => `${m.k}:${m.expect}`);
      const wrong = c.moments.map((m) => `${m.k}:${m.kind === "bad" ? 1 : m.expect === 2 ? 1 : 2}`);
      expect(gradeFrameHero("seed-1", ["d:" + d, ...right], 70).percent).toBe(100);
      expect(gradeFrameHero("seed-1", ["d:" + d, ...wrong, ...right], 70).percent).toBe(0);
    }
    expect(momentCount("easy") < momentCount("hard")).toBe(true);
  });
});

import { gradeFrameForge, isRight, itemCount, makeItems, makeOrders, rightFrames, rightRecv } from "@/lib/skill/frame-forge";

describe("Frame Forge grading", () => {
  it("is the same orders every time; right frames per link, check-then-strip/bin on arrival", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const os = makeOrders("seed-1", d);
      expect(makeOrders("seed-1", d)).toEqual(os);
      const items = makeItems(os);
      expect(items.length).toBe(itemCount(d));
      const right = items.map((it) => `${it.k}:${it.kind === "frame" ? rightFrames(os[it.order].links[it.hop], os[it.order].ip)[0] : rightRecv(os[it.order].damaged[it.hop])}`);
      expect(gradeFrameForge("seed-1", ["d:" + d, ...right], 70).percent).toBe(100);
      const wrong = items.map((it) => `${it.k}:${it.kind === "frame" ? "ETH.FROM.TO.V4.DATA.FCS" : "STRIP"}`);
      expect(gradeFrameForge("seed-1", ["d:" + d, ...wrong, ...right], 70).percent).toBe(0);
      expect(os.some((o) => o.links.includes("PPP"))).toBe(true);
    }
    const o = makeOrders("seed-1", "easy")[0];
    const it = { k: 0, order: 0, hop: 0, kind: "frame" as const };
    o.links[0] = "PPP";
    expect(isRight([o], it, `PPP.${o.ip}.DATA.FCS`)).toBe(true);
    expect(isRight([o], it, `PPP.TO.FROM.${o.ip}.DATA.FCS`)).toBe(false);
    o.links[0] = "WIFI";
    expect(isRight([o], it, "WIFI.TO.FROM.DATA.FCS")).toBe(true);
    expect(isRight([o], it, `WIFI.TO.FROM.DATA.${o.ip}.FCS`)).toBe(false);
    o.links[0] = "ETH";
    expect(isRight([o], it, `ETH.TO.FROM.${o.ip}.FCS.DATA`)).toBe(false);
  });
});

import { exec, gradeNightShift, incidentCount, isFixed, makeNight, startNet, type Net } from "@/lib/skill/night-shift";

describe("Night Shift grading", () => {
  const FIX: Record<string, string[]> = {
    DOWN: [], WRONGIP: ["R:conf t", "R:int g0/0", "R:ip add 192.168.1.1 255.255.255.0", "R:end"],
    CONSOLE: ["R:conf t", "R:line con 0", "R:pass cisco", "R:login", "R:end"],
    VTY: ["R:conf t", "R:line vty 0 4", "R:pass cisco", "R:login", "R:end"],
    ENABLE: ["R:conf t", "R:enable secret class", "R:end"], ENCRYPT: ["R:conf t", "R:service password-encryption", "R:end"],
    BANNER: ["R:conf t", "R:banner motd #Authorized only#", "R:end"], SWGW: ["S:en", "S:conf t", "S:ip default-gateway 192.168.1.1", "S:end"],
    IPV6: ["R:conf t", "R:int g0/1", "R:ipv6 address 2001:db8:acad:2::1/64", "R:end"], HOSTNAME: [], SAVE: ["R:copy run start"],
  };
  it("the console fixes each incident; the server replays commands and checks at each marker", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const night = makeNight("seed-1", d);
      expect(makeNight("seed-1", d)).toEqual(night);
      expect(night.incidents.length).toBe(incidentCount(d));
      const log = ["d:" + d, "c:R:en"];
      let net: Net = startNet(night);
      net = exec(net, "R", "en").net;
      for (const inc of night.incidents) {
        if (inc.kind !== "SAVE") expect(isFixed(night, inc, net)).toBe(false);
        const cmds = inc.kind === "DOWN" ? ["R:conf t", `R:int ${night.downIf === "GigabitEthernet0/0" ? "g0/0" : "g0/1"}`, "R:no shut", "R:end"]
          : inc.kind === "HOSTNAME" ? ["R:conf t", `R:hostname ${night.hostname}`, "R:end"] : FIX[inc.kind];
        for (const c of cmds) {
          net = exec(net, c[0] as "R" | "S", c.slice(2)).net;
          log.push(`c:${c}`);
        }
        expect(isFixed(night, inc, net)).toBe(true);
        log.push(`${inc.k}:FIX`);
      }
      expect(gradeNightShift("seed-1", log, 70).percent).toBe(100);
      /* Markers with nothing typed: everything but an untouched save is wrong. */
      const lazy = gradeNightShift("seed-1", ["d:" + d, ...night.incidents.map((i) => `${i.k}:LATE`)], 70);
      expect(lazy.correct).toBe(1);
      /* The client's FIX claims don't count without the commands. */
      expect(gradeNightShift("seed-1", ["d:" + d, ...night.incidents.map((i) => `${i.k}:FIX`)], 70).correct).toBe(1);
    }
  });
  it("the power cut loses unsaved changes", () => {
    const night = makeNight("seed-2", "hard");
    let net: Net = startNet(night);
    for (const c of ["en", "conf t", "hostname X1", "end"]) net = exec(net, "R", c).net;
    const save = night.incidents.find((i) => i.kind === "SAVE")!;
    expect(isFixed(night, save, net)).toBe(false);
    net = exec(net, "R", "wr").net;
    expect(isFixed(night, save, net)).toBe(true);
  });
});

import { ENEMIES, gradeNetDefense, KINDS, LEVELS as ND_LEVELS, makeWaves, needs, readLog as ndRead, waveCount } from "@/lib/skill/net-defense";

describe("Net Defense grading", () => {
  it("is the same waves every time; every threat gets introduced; held waves pass", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const ws = makeWaves("seed-1", d);
      expect(makeWaves("seed-1", d)).toEqual(ws);
      expect(ws.length).toBe(waveCount(d));
      expect(ws.filter((w) => w.cut).length).toBe(ND_LEVELS[d].cuts);
      expect(ws.slice(0, 3).some((w) => w.cut)).toBe(false);
      expect(ws[0].groups[0].kind).toBe("VIRUS");
      expect(new Set(ws.flatMap((w) => w.groups.map((g) => g.kind))).size).toBe(KINDS.length);
      const all = ["d:" + d, "b:1:AV", "c:20.20", ...ws.map((w) => `${w.k}:H`)];
      expect(gradeNetDefense("seed-1", all, 70).percent).toBe(100);
      expect(gradeNetDefense("seed-1", ["d:" + d, ...ws.map((w) => `${w.k}:L.HACKER+CUT`), ...ws.map((w) => `${w.k}:H`)], 70).percent).toBe(0);
    }
    expect(ndRead(["0:L.ZERODAY", "1:H", "c:3.4", "u:2"]).calls.size).toBe(2);
    expect(ENEMIES.DOS.counter).toBe("FW");
    expect(needs({ k: 0, groups: [{ kind: "SNOOP", count: 2 }, { kind: "SPYWARE", count: 2 }], cut: true })).toBe("VPN, Antivirus, Backup link");
  });
});

import { gradeFrameExpress, isRight as fxRight, itemCount as fxCount, makeItems as fxItems, makeOrders as fxOrders, rightRecv as fxRecv, rightSend, rightTrains } from "@/lib/skill/frame-express";

describe("Frame Express grading", () => {
  it("is the same orders every time; right trains, sends and arrivals pass", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const os = fxOrders("seed-1", d);
      expect(fxOrders("seed-1", d)).toEqual(os);
      const items = fxItems(os);
      expect(items.length).toBe(fxCount(d));
      const right = (it: (typeof items)[number]) => {
        const o = os[it.order];
        return it.kind === "train" ? rightTrains(o.lines[it.hop], o.ip)[0] : it.kind === "send" ? rightSend(o.lines[it.hop]) : fxRecv(o.damaged[it.hop]);
      };
      const good = ["d:" + d, ...items.map((it) => `${it.k}:${right(it)}`)];
      expect(gradeFrameExpress("seed-1", good, 70).percent).toBe(100);
      const bad = ["d:" + d, ...items.map((it) => `${it.k}:${it.kind === "train" ? "ETH.FROM.TO.DATA.FCS" : it.kind === "send" ? "BUSY" : "STRIP"}`), ...good];
      expect(gradeFrameExpress("seed-1", bad, 70).percent).toBe(0);
    }
    const o = { path: [], lines: ["SERIAL", "WIFI"], ip: "V6", damaged: [false, true] } as unknown as Parameters<typeof fxRight>[0][number];
    expect(fxRight([o], { k: 0, order: 0, hop: 0, kind: "train" }, "PPP.V6.DATA.FCS")).toBe(true);
    expect(fxRight([o], { k: 0, order: 0, hop: 0, kind: "train" }, "PPP.TO.FROM.V6.DATA.FCS")).toBe(false);
    expect(fxRight([o], { k: 0, order: 0, hop: 1, kind: "train" }, "WIFI.TO.FROM.DATA.FCS")).toBe(true);
    expect(fxRight([o], { k: 0, order: 0, hop: 1, kind: "recv" }, "CHK.BIN")).toBe(true);
    expect(fxRight([o], { k: 0, order: 0, hop: 1, kind: "send" }, "NOCTS")).toBe(false);
  });
});

import { gradeCollisionCourse, isRight as ccRight, itemCount as ccCount, makeItems as ccItems, makeOrders as ccOrders, rightSend as ccSend, rightTrains as ccTrains } from "@/lib/skill/collision-course";

describe("Collision Course grading", () => {
  it("is the same route every time; right frames and entries pass, wrong ones fail", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const os = ccOrders("seed-1", d);
      expect(ccOrders("seed-1", d)).toEqual(os);
      const items = ccItems(os);
      expect(items.length).toBe(ccCount(d));
      const right = (it: (typeof items)[number]) => (it.kind === "frame" ? ccTrains(os[it.order].lines[it.hop], os[it.order].ip)[0] : ccSend(os[it.order].lines[it.hop]));
      const good = ["d:" + d, ...items.map((it) => `${it.k}:${right(it)}`)];
      expect(gradeCollisionCourse("seed-1", good, 70).percent).toBe(100);
      const bad = ["d:" + d, ...items.map((it) => `${it.k}:${it.kind === "frame" ? "ETH.FROM.TO.DATA.FCS" : "BUSY"}`), ...good];
      expect(gradeCollisionCourse("seed-1", bad, 70).percent).toBe(0);
    }
    const o = { path: [], lines: ["HUB", "SERIAL"], ip: "V4", damaged: [false, false] } as unknown as Parameters<typeof ccRight>[0][number];
    expect(ccRight([o], { k: 0, order: 0, hop: 0, kind: "send" }, "CLEAR")).toBe(true);
    expect(ccRight([o], { k: 0, order: 0, hop: 1, kind: "frame" }, "PPP.V4.DATA.FCS")).toBe(true);
    expect(ccRight([o], { k: 0, order: 0, hop: 1, kind: "frame" }, "ETH.TO.FROM.V4.DATA.FCS")).toBe(false);
  });
});

import { BROADCAST as SR_BC, gradeSwitchRush, itemCount as srCount, learn as srLearn, makeRun as srRun, rightFor as srRight, SHIFTS as SR_SHIFTS } from "@/lib/skill/switch-rush";

describe("Switch Rush grading", () => {
  it("is the same run every time; right handling passes, the table replays in order", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const run = srRun("seed-1", d);
      expect(srRun("seed-1", d)).toEqual(run);
      expect(run.frames.length + run.shifts.length).toBe(srCount(d));
      expect(run.shifts.some((k) => SR_SHIFTS[k].mode === "CT") && run.shifts.some((k) => SR_SHIFTS[k].mode === "SF")).toBe(true);
      const table = new Map<string, number>();
      const good = ["d:" + d];
      run.shifts.forEach((k, s) => {
        good.push(`m${s}:${SR_SHIFTS[k].mode}`);
        for (const f of run.frames.filter((x) => x.shift === s)) {
          const v = srRight(run, f, table);
          srLearn(table, f, v);
          good.push(`${f.k}:${v}`);
        }
      });
      expect(gradeSwitchRush("seed-1", good, 70).percent).toBe(100);
      const allFlood = ["d:" + d, ...run.shifts.map((_, s) => `m${s}:CT`), ...run.frames.map((f) => `${f.k}:FLOOD`)];
      expect(gradeSwitchRush("seed-1", allFlood, 70).percent < 100).toBe(true);
      expect(gradeSwitchRush("seed-1", ["d:" + d, ...run.frames.map((f) => `${f.k}:LOST`)], 70).correct).toBe(0);
    }
    const run = srRun("seed-2", "easy");
    const f0 = run.frames[0];
    expect(srRight(run, f0, new Map())).toBe("FLOOD");
    expect(srRight(run, { ...f0, dst: SR_BC }, new Map([[SR_BC, 3]]))).toBe("FLOOD");
    expect(srRight(run, { ...f0, damaged: false }, new Map([[f0.dst, 4]]))).toBe(f0.dst.startsWith("00-60") ? "P4" : "FLOOD");
  });
});

import { gradeHopRunner, itemCount as hrCount, lookup as hrLookup, makeRun as hrRun } from "@/lib/skill/hop-runner";

describe("Hop Runner grading", () => {
  it("is the same run every time; the right lanes pass, the gate count is fixed", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const run = hrRun("seed-1", d);
      expect(hrRun("seed-1", d)).toEqual(run);
      expect(run.gates.length).toBe(hrCount(d));
      expect(hrRun("seed-9", d).gates.length).toBe(hrCount(d));
      const good = ["d:" + d, ...run.gates.map((g) => `${g.g}:${g.right}`)];
      expect(gradeHopRunner("seed-1", good, 70).percent).toBe(100);
      const wrong = ["d:" + d, ...run.gates.map((g) => `${g.g}:${g.right === "DROP" ? "G0" : "DROP"}`)];
      expect(gradeHopRunner("seed-1", wrong, 70).correct).toBe(0);
      for (const g of run.gates) {
        if (g.kind !== "router") continue;
        const jr = run.journeys[g.journey];
        const hit = hrLookup(g.table, jr.dst);
        const want = g.ttl <= 1 || !hit ? "DROP" : hit.iface;
        expect(g.right).toBe(want);
      }
    }
    expect(hrLookup([{ code: "S", net: "10.9.0.0", len: 16, via: "x", iface: "G0" }, { code: "O", net: "10.9.149.0", len: 24, via: "y", iface: "G1" }], "10.9.149.27")?.iface).toBe("G1");
  });
});

import { emptyConfig as raEmpty, encode as raEncode, forward as raForward, gradeRouteArchitect, itemCount as raCount, makeRun as raRun } from "@/lib/skill/route-architect";

describe("Route Architect grading", () => {
  it("builds the same levels every time; a working build passes, an empty one fails", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const run = raRun("seed-1", d);
      expect(raRun("seed-1", d)).toEqual(run);
      expect(run.levels.reduce((s, l) => s + l.flows.length, 0)).toBe(raCount(d));
      const good = ["d:" + d, ...run.levels.map((lv) => raEncode(lv, lv.solution))];
      expect(gradeRouteArchitect("seed-1", good, 70).percent).toBe(100);
      const none = ["d:" + d, ...run.levels.map((lv) => raEncode(lv, raEmpty()))];
      expect(gradeRouteArchitect("seed-1", none, 70).percent < 40).toBe(true);
      /* Only the first send of a level counts. */
      const late = [...none, ...run.levels.map((lv) => raEncode(lv, lv.solution))];
      expect(gradeRouteArchitect("seed-1", late, 70).percent).toBe(gradeRouteArchitect("seed-1", none, 70).percent);
    }
    const lv = raRun("seed-2", "easy").levels.find((l) => l.kind === "LONGEST")!;
    /* Cabled but no specific route: the /16 summary loops LAN Z's packets until the TTL runs out. */
    const cabledOnly = { ...raEmpty(), cables: lv.solution.cables };
    const o = raForward(lv, cabledOnly, lv.flows[1]);
    expect(o.ok).toBe(false);
    expect(o.looped).toBe(true);
    expect(raForward(lv, lv.solution, lv.flows[1]).ok).toBe(true);
    /* A cable between a serial and a Gigabit port is not allowed. */
    const st = raRun("seed-2", "easy").levels.find((l) => l.kind === "STATIC")!;
    const wrong = { ...st.solution, cables: [{ a: "R1.S0", b: "R2.G0" }, ...st.solution.cables.slice(0, 2)] };
    expect(raForward(st, wrong, st.flows[0]).ok).toBe(false);
  });
});

import { gradeFrameSlicer, itemCount as fsCount, makeRun as fsRun, MODE_INFO as FS_MODES, rightHandle as fsRight, tableBefore as fsTable } from "@/lib/skill/frame-slicer";

describe("Frame Slicer grading", () => {
  it("is the same run every time; right slices and handling pass, the table is learned in order", () => {
    for (const d of ["easy", "medium", "hard"] as const) {
      const run = fsRun("seed-1", d);
      expect(fsRun("seed-1", d)).toEqual(run);
      expect(run.frames.length).toBe(fsCount(d));
      const good = ["d:" + d, ...run.frames.map((f) => `${f.k}:${FS_MODES[run.shifts[f.shift]].cut}:${fsRight(run, f)}`)];
      expect(gradeFrameSlicer("seed-1", good, 70).percent).toBe(100);
      /* The right handling but always the wrong slice: only discarded runts survive. */
      const badCut = ["d:" + d, ...run.frames.map((f) => `${f.k}:S:${fsRight(run, f)}`)];
      expect(gradeFrameSlicer("seed-1", badCut, 70).correct).toBe(run.frames.filter((f) => f.runt && run.shifts[f.shift] !== "CT").length);
      expect(gradeFrameSlicer("seed-1", ["d:" + d, ...run.frames.map((f) => `${f.k}:-:LOST`)], 70).correct).toBe(0);
      expect(fsRight(run, run.frames[0])).toBe("FLOOD");
    }
    const run = fsRun("seed-3", "hard");
    for (const f of run.frames) {
      const h = fsRight(run, f);
      if (f.kind !== "uni" && h !== "DROP") expect(h).toBe("FLOOD");
      if (h.startsWith("P")) expect(fsTable(run, f.k).get(f.dst)).toBe(Number(h.slice(1)));
    }
  });
});
