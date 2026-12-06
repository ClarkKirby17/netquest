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
