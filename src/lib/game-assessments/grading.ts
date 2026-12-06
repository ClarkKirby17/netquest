import { z } from "zod";
import type { GameQuestionType } from "@/db/schema";

/* ══════════════════════════════════════════════════════════════
   GRADING

   Pure functions: no database, no clock. The session engine feeds
   them stored choices and the student's response. Kept separate so
   they can be unit-tested (vitest, Phase 6).
   ══════════════════════════════════════════════════════════════ */

export type ChoiceForGrading = {
  id: number;
  isCorrect: boolean;
  side: string | null;
  pairKey: string | null;
  correctPosition: number | null;
};

const id = z.number().int().positive();

/* What the browser may send. Anything else is rejected before grading. */
export const responseSchema = z.union([
  z.object({ choiceId: id }),
  z.object({ pairs: z.array(z.tuple([id, id])).min(1).max(12) }),
  z.object({ order: z.array(id).min(1).max(12) }),
]);
export type GameResponse = z.infer<typeof responseSchema>;

export const SINGLE_TYPES: readonly GameQuestionType[] = [
  "multiple_choice", "true_false", "scenario", "route_selection", "decision",
];

/** Is this response correct for this question? Wrong shape = incorrect. */
export function gradeResponse(
  type: GameQuestionType,
  choices: ChoiceForGrading[],
  response: GameResponse
): boolean {
  const byId = new Map(choices.map((c) => [c.id, c]));

  if (SINGLE_TYPES.includes(type)) {
    if (!("choiceId" in response)) return false;
    return byId.get(response.choiceId)?.isCorrect === true;
  }

  if (type === "matching") {
    if (!("pairs" in response)) return false;
    const lefts = choices.filter((c) => c.side === "left");
    if (response.pairs.length !== lefts.length) return false;
    const seenLeft = new Set<number>();
    const seenRight = new Set<number>();
    for (const [l, r] of response.pairs) {
      const left = byId.get(l);
      const right = byId.get(r);
      if (!left || !right || left.side !== "left" || right.side !== "right") return false;
      if (seenLeft.has(l) || seenRight.has(r)) return false;
      seenLeft.add(l);
      seenRight.add(r);
      if (!left.pairKey || left.pairKey !== right.pairKey) return false;
    }
    return true;
  }

  if (type === "ordering") {
    if (!("order" in response)) return false;
    if (response.order.length !== choices.length) return false;
    if (new Set(response.order).size !== response.order.length) return false;
    return response.order.every((cid, i) => byId.get(cid)?.correctPosition === i + 1);
  }

  return false;
}

/** Points for an answer on a given try. */
export function pointsFor(
  correct: boolean,
  tryNumber: number,
  points: number,
  retryPenaltyPercent: number
) {
  if (!correct) return 0;
  if (tryNumber <= 1) return points;
  const pct = Math.max(0, Math.min(100, retryPenaltyPercent));
  return Math.round((points * (100 - pct)) / 100);
}

/** How many tries a question allows under the assessment's policy. */
export function maxTries(policy: "move_on" | "retry_with_penalty") {
  return policy === "retry_with_penalty" ? 2 : 1;
}

/**
 * Score a session from its stored answers.
 * Each question counts once, at its best try. Unanswered = 0.
 */
export function scoreSession(
  questions: { id: number; points: number }[],
  answers: { questionId: number; isCorrect: boolean; pointsAwarded: number }[],
  passingScore: number
) {
  const ids = new Set(questions.map((q) => q.id));
  const best = new Map<number, { points: number; correct: boolean }>();
  for (const a of answers) {
    if (!ids.has(a.questionId)) continue;
    const prev = best.get(a.questionId);
    best.set(a.questionId, {
      points: Math.max(prev?.points ?? 0, a.pointsAwarded),
      correct: Boolean(prev?.correct) || a.isCorrect,
    });
  }

  const maxScore = questions.reduce((n, q) => n + q.points, 0);
  const score = [...best.values()].reduce((n, b) => n + b.points, 0);
  const correct = [...best.values()].filter((b) => b.correct).length;
  const answered = best.size;
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

  return {
    score,
    maxScore,
    percent,
    passed: percent >= passingScore,
    correct,
    incorrect: answered - correct,
    unanswered: questions.length - answered,
    total: questions.length,
  };
}

/* ── XP for a first pass (server-side only) ──
   Everything here comes from the server's own records: stored answers
   and the server clock. Nothing the browser reports (waves, laps,
   coins) can raise it. */

export const XP_BASE = 40;
export const XP_FLAWLESS = 15;
export const XP_QUICK = 10;

export function xpForPass(input: {
  percent: number;
  passingScore: number;
  questionCount: number;
  answers: { questionId: number; tryNumber: number; isCorrect: boolean }[];
  timeUsedMs: number;
  timeLimitSeconds: number | null;
}) {
  const base = XP_BASE + Math.floor(Math.max(0, input.percent - input.passingScore) / 2);
  const bonuses: { label: string; xp: number }[] = [];

  /* Flawless: every question answered, all right on the first try. */
  const firstTryRight = new Set(
    input.answers.filter((a) => a.tryNumber === 1 && a.isCorrect).map((a) => a.questionId)
  );
  const anyMiss = input.answers.some((a) => !a.isCorrect);
  if (input.questionCount > 0 && !anyMiss && firstTryRight.size === input.questionCount) {
    bonuses.push({ label: "Flawless run", xp: XP_FLAWLESS });
  }

  /* Quick thinker: timed games finished in half the time or less. */
  if (input.timeLimitSeconds && input.timeUsedMs > 0 && input.timeUsedMs <= input.timeLimitSeconds * 500) {
    bonuses.push({ label: "Quick thinker", xp: XP_QUICK });
  }

  return { base, bonuses, total: base + bonuses.reduce((n, b) => n + b.xp, 0) };
}
export type PassXp = ReturnType<typeof xpForPass>;

/** Fisher–Yates, for display order only. Grading never depends on it. */
export function shuffled<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
