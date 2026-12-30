import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  db, gameAssessments, gameQuestions, gameQuestionChoices, gameSessions, gameSessionAnswers,
  gameInterruptions, gameAssessmentProgress,
} from "@/db";
import type { GameAssessment, GameSession, Role } from "@/db/schema";
import { modulesForStudent, refreshModuleCompletion } from "@/lib/learning";
import { onGameAssessmentPassed } from "@/lib/gamification";
import { GAMES, normalizeSettings, placeQuestions } from "./games";
import { cliObjectiveCounts, cliScenario, gradeCli, limitSecondsFor, pickCliVariant, type CliChoice } from "./cli";
import { isCliLevel, isCliTopology, scenarioList } from "@/lib/cli-levels";
import { awardScorePoints, checkCertificateBadge, finalUnlocked, isFinalTask, type ScorePoints } from "./final";
import { checkSpeedRecord } from "@/lib/speed";
import { afterGradedRun } from "./notices";
import { skillGame } from "@/lib/skill";
import { cleanLog } from "@/lib/cli-sim";
import { awardArcadeRun, type ArcadeRunResult } from "./arcade";
import {
  gradeResponse, maxTries, pointsFor, responseSchema, scoreSession, shuffled, SINGLE_TYPES,
  xpForPass, type PassXp,
} from "./grading";

/* ══════════════════════════════════════════════════════════════
   GAME SESSION ENGINE

   Every rule about attempts, sessions, answers and grading lives
   here. The browser only says "the player opened question 12" and
   "the player picked choice 87"; the score is computed here from
   what was stored, never sent by the client.
   ══════════════════════════════════════════════════════════════ */

export type Actor = { userId: number; role: Role };
export type InterruptionKind = "fullscreen_exit" | "visibility_hidden" | "window_blur";

export class GameError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const GRACE_MS = 5_000;
const NO_LIMIT_TTL_MS = 3 * 60 * 60_000; // 3 h without a time limit
const LIMIT_EXTRA_MS = 30 * 60_000; // time limit + 30 min
const FOCUS_KINDS: InterruptionKind[] = ["visibility_hidden", "window_blur"];

const isAdmin = (r: Role) => r === "admin" || r === "superadmin";

/* ───────────────────────────── loading ───────────────────────────── */

async function assessmentById(id: number) {
  return db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) });
}

/** Questions currently on the assessment (not archived), in admin order. */
async function activeQuestions(assessmentId: number) {
  return db
    .select({ id: gameQuestions.id, anchor: gameQuestions.anchor, points: gameQuestions.points })
    .from(gameQuestions)
    .where(and(eq(gameQuestions.assessmentId, assessmentId), isNull(gameQuestions.archivedAt)))
    .orderBy(asc(gameQuestions.sortOrder), asc(gameQuestions.id));
}

/** Questions in a session's snapshot (archived ones included: they were asked). */
async function snapshotQuestions(s: GameSession) {
  const ids = s.questionIds ?? [];
  if (ids.length === 0) return [];
  return db
    .select({ id: gameQuestions.id, anchor: gameQuestions.anchor, points: gameQuestions.points })
    .from(gameQuestions)
    .where(inArray(gameQuestions.id, ids))
    .orderBy(asc(gameQuestions.sortOrder), asc(gameQuestions.id));
}

export async function placementFor(a: GameAssessment, questions: { id: number; anchor: string | null }[]) {
  return placeQuestions(a.game, normalizeSettings(a.game, a.settings), questions);
}

/**
 * Can this actor play this assessment right now (ignoring attempts)?
 * Preview: admins only, any status. Students: published, the module
 * unlocked, and every lesson in it complete.
 */
export async function loadPlayContext(actor: Actor, assessmentId: number, preview: boolean) {
  const a = await assessmentById(assessmentId);
  if (!a) throw new GameError("not_found", "This assessment doesn't exist.");

  if (preview) {
    if (!isAdmin(actor.role)) throw new GameError("forbidden", "Only admins can preview.");
    return { a };
  }
  if (actor.role !== "student") throw new GameError("forbidden", "Only students can take assessments. Admins use Preview.");
  if (a.status !== "published") throw new GameError("not_published", "This assessment isn't available.");
  /* The final assessment (Net CLI) opens once every module is complete;
     arcade games are always open. */
  if (isFinalTask(a)) {
    const f = await finalUnlocked(actor.userId);
    if (!f.unlocked) {
      throw new GameError("locked", `The final assessment opens once every module is complete (${f.done} of ${f.total} done).`);
    }
    return { a };
  }
  if (a.kind === "arcade") return { a };
  if (!a.moduleId) throw new GameError("not_found", "This assessment isn't attached to a module.");

  const card = (await modulesForStudent(actor.userId)).find((m) => m.id === a.moduleId);
  if (!card || card.state === "locked") throw new GameError("locked", "This module isn't unlocked yet.");
  if (!card.lessonsComplete) {
    throw new GameError("locked", "Finish every lesson in this module first. The game unlocks after the last one.");
  }
  return { a };
}

/* ───────────────────────────── timing ───────────────────────────── */

function timeUsedMs(s: GameSession, now = Date.now()) {
  const pausedNow = s.pausedAt ? now - s.pausedAt.getTime() : 0;
  return now - s.startedAt.getTime() - s.pausedMs - pausedNow;
}

/* Net CLI levels have their own time limit; everything else uses the game's. */
const limitOf = (s: GameSession, a: GameAssessment) => limitSecondsFor(a, s.cliVariant);

function overTime(s: GameSession, a: GameAssessment, now = Date.now()) {
  const limit = limitOf(s, a);
  return Boolean(limit) && timeUsedMs(s, now) > limit! * 1000 + GRACE_MS;
}

function timingOf(s: GameSession, a: GameAssessment) {
  return {
    serverNow: Date.now(),
    timeUsedMs: timeUsedMs(s),
    timeLimitSeconds: limitOf(s, a),
    paused: Boolean(s.pausedAt),
  };
}

/* ─────────────────────────── student state ─────────────────────────── */

export type GameStatus =
  | "locked" | "not_started" | "available" | "in_progress"
  | "interrupted" | "passed" | "failed" | "cooldown";

/**
 * Where a student stands with one assessment. Ended, counted sessions
 * are attempts; an active session is the attempt in progress.
 */
export async function studentState(userId: number, a: GameAssessment) {
  await expireStale(userId, a);

  const sessions = await db
    .select()
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, userId),
        eq(gameSessions.assessmentId, a.id),
        eq(gameSessions.isPreview, false)
      )
    )
    .orderBy(desc(gameSessions.startedAt));

  const counted = sessions.filter((s) => s.countsAsAttempt && s.status !== "active");
  const active = sessions.find((s) => s.status === "active") ?? null;
  const passed = counted.some((s) => s.passed);
  const attemptsUsed = counted.length;
  const bestPercent = counted.reduce((m, s) => Math.max(m, s.percent), 0);
  const exhausted = a.maxAttempts > 0 && attemptsUsed >= a.maxAttempts;

  const lastEnded = counted
    .filter((s) => s.endedAt)
    .sort((x, y) => y.endedAt!.getTime() - x.endedAt!.getTime())[0];
  const retryAt =
    a.cooldownMinutes > 0 && lastEnded?.endedAt
      ? new Date(lastEnded.endedAt.getTime() + a.cooldownMinutes * 60_000)
      : null;
  const coolingDown = Boolean(retryAt && retryAt > new Date());

  let status: GameStatus;
  if (active) status = active.pausedAt ? "interrupted" : "in_progress";
  else if (passed) status = "passed";
  else if (exhausted) status = "failed";
  else if (coolingDown) status = "cooldown";
  else status = attemptsUsed === 0 ? "not_started" : "available";

  return {
    status,
    attemptsUsed,
    attemptsLeft: a.maxAttempts > 0 ? Math.max(0, a.maxAttempts - attemptsUsed) : null,
    bestPercent,
    passed,
    retryAt: coolingDown ? retryAt : null,
    activeSession: active,
    canStart: Boolean(active) || (!exhausted && !coolingDown),
  };
}

/** The module's game card. Null when the module has no published game. */
export async function moduleGameFor(userId: number, moduleId: number) {
  const a = await db.query.gameAssessments.findFirst({
    where: and(eq(gameAssessments.moduleId, moduleId), eq(gameAssessments.status, "published")),
  });
  if (!a) return null;

  const questionCount = isTerminal(a)
    ? (await cliObjectiveCounts([a.id])).get(a.id) ?? 0
    : isSkill(a)
      ? skillGame(a.game)!.rounds(String((a.settings as Record<string, unknown> | null)?.difficulty ?? "easy"))
      : (await activeQuestions(a.id)).length;
  const card = (await modulesForStudent(userId)).find((m) => m.id === moduleId);
  const unlocked = Boolean(card && card.state !== "locked" && card.lessonsComplete);
  const state = await studentState(userId, a);

  return {
    assessmentId: a.id,
    game: a.game,
    title: a.title,
    description: a.description,
    instructions: a.instructions,
    passingScore: a.passingScore,
    maxAttempts: a.maxAttempts,
    timeLimitSeconds: a.timeLimitSeconds,
    questionCount,
    href: `/games/${a.game}/${a.id}`,
    ...state,
    activeSession: undefined, // not sent to the browser
    status: (unlocked || state.passed ? state.status : "locked") as GameStatus,
    unlocked,
  };
}
export type ModuleGame = NonNullable<Awaited<ReturnType<typeof moduleGameFor>>>;

/* ──────────────────────────── sessions ──────────────────────────── */

const isTerminal = (a: GameAssessment) => Boolean(GAMES[a.game]?.terminal);
/* Skill games (MAC Table Rush…): no questions; the play itself is graded. */
const isSkill = (a: GameAssessment) => Boolean(GAMES[a.game]?.skill && skillGame(a.game));
/* Games that send a log (typed commands, or decisions) instead of answers. */
const usesLog = (a: GameAssessment) => isTerminal(a) || isSkill(a);

/** Grade a skill game's run: rebuilt from the session id, scored on the logged decisions. */
function gradeSkill(s: GameSession, a: GameAssessment, raw: unknown) {
  const log = cleanLog(raw);
  const difficulty = String((a.settings as Record<string, unknown> | null)?.difficulty ?? "easy");
  return { log, score: skillGame(a.game)!.grade(s.id, log, a.passingScore, difficulty) };
}

async function newSession(
  actor: Actor,
  a: GameAssessment,
  opts: { preview: boolean; attemptNumber: number; restartOf?: string; cli?: CliChoice }
) {
  let placement: { questionId: number }[] = [];
  let cliVariant: number | null = null;
  if (isTerminal(a)) {
    /* Net CLI: objectives, no questions. The student's chosen topology,
       or a random one (within their chosen level, if any). */
    cliVariant = await pickCliVariant(a.id, actor.userId, opts.cli ?? {}, a);
    if ((await cliScenario(a, cliVariant)).objectives.length === 0) throw new GameError("empty", "This game has no objectives yet.");
  } else if (isSkill(a)) {
    /* Skill game: nothing to place; the run is built from the session id. */
  } else {
    const questions = await activeQuestions(a.id);
    placement = await placementFor(a, questions);
    if (placement.length === 0) throw new GameError("empty", "This assessment has no questions yet.");
  }

  const now = Date.now();
  const limit = limitSecondsFor(a, cliVariant);
  const ttl = limit ? limit * 1000 + LIMIT_EXTRA_MS : NO_LIMIT_TTL_MS;

  try {
    const [s] = await db
      .insert(gameSessions)
      .values({
        userId: actor.userId,
        assessmentId: a.id,
        attemptNumber: opts.attemptNumber,
        isPreview: opts.preview,
        restartOf: opts.restartOf ?? null,
        questionIds: placement.map((p) => p.questionId),
        cliVariant,
        expiresAt: new Date(now + ttl),
      })
      .returning();
    return s;
  } catch (e) {
    /* Double click / two tabs: the unique index allows one live session.
       Return that one instead of failing. */
    if (isUniqueViolation(e)) {
      const existing = await db.query.gameSessions.findFirst({
        where: and(
          eq(gameSessions.userId, actor.userId),
          eq(gameSessions.assessmentId, a.id),
          eq(gameSessions.status, "active"),
          eq(gameSessions.isPreview, false)
        ),
      });
      if (existing) return existing;
    }
    throw e;
  }
}

function isUniqueViolation(e: unknown) {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

/** What the browser needs to (re)build the game for a session. */
async function sessionPayload(s: GameSession, a: GameAssessment) {
  const questions = await snapshotQuestions(s);
  const slots = await placementFor(a, questions);

  const answers = await db
    .select()
    .from(gameSessionAnswers)
    .where(eq(gameSessionAnswers.sessionId, s.id));
  const limit = maxTries(a.wrongAnswerPolicy);
  const done = slots
    .map((slot) => {
      const mine = answers.filter((x) => x.questionId === slot.questionId);
      const correct = mine.some((x) => x.isCorrect);
      return correct || mine.length >= limit ? { questionId: slot.questionId, anchor: slot.anchor, correct } : null;
    })
    .filter(Boolean) as { questionId: number; anchor: string; correct: boolean }[];
  const pointsSoFar = answers.reduce((n, x) => n + x.pointsAwarded, 0);

  let pending: InterruptionKind | null = null;
  if (s.pausedAt) {
    const open = await db
      .select({ kind: gameInterruptions.kind })
      .from(gameInterruptions)
      .where(and(eq(gameInterruptions.sessionId, s.id), isNull(gameInterruptions.resolvedAt)));
    /* A focus loss needs a restart; anything else can resume in fullscreen. */
    pending = (open.find((o) => FOCUS_KINDS.includes(o.kind))?.kind ?? "fullscreen_exit") as InterruptionKind;
  }

  return {
    sessionId: s.id,
    attemptNumber: s.attemptNumber,
    isPreview: s.isPreview,
    slots,
    done,
    pointsSoFar,
    pending,
    timing: timingOf(s, a),
    /* Net CLI: the commands typed so far, so a reload picks up where it left off. */
    cliLog: s.cliLog ?? [],
    /* Net CLI: this run's scenario (objectives + briefing). */
    cli: isTerminal(a) ? await cliScenario(a, s.cliVariant) : null,
  };
}
export type SessionPayload = Awaited<ReturnType<typeof sessionPayload>>;

/** Is an open Net CLI run the topology / level / site the student just picked? */
function matchesChoice(a: GameAssessment, variant: number | null, cli: CliChoice) {
  const wanted = Number(cli.variant);
  if (Number.isInteger(wanted) && wanted > 0) return wanted === variant;
  const info = variant ? scenarioList(a.cliScenarios)[variant - 1] : null;
  if (!info) return !isCliLevel(cli.level) && !isCliTopology(cli.topology);
  if (isCliLevel(cli.level) && info.level !== cli.level) return false;
  if (isCliTopology(cli.topology) && info.topology !== cli.topology) return false;
  return true;
}

/** Start (or resume) a session. */
export async function startSession(actor: Actor, assessmentId: number, preview: boolean, cli: CliChoice = {}) {
  const { a } = await loadPlayContext(actor, assessmentId, preview);

  if (preview) {
    const s = await newSession(actor, a, { preview: true, attemptNumber: 1, cli });
    return sessionPayload(s, a);
  }

  let state = await studentState(actor.userId, a);
  if (state.activeSession) {
    const open = state.activeSession;
    if (!isTerminal(a) || matchesChoice(a, open.cliVariant, cli)) return sessionPayload(open, a);
    /* Net CLI: the student picked another topology or level while a run
       was still open. An untouched run is set aside (no attempt used);
       one with commands typed is graded as it stands. Then start fresh. */
    if ((open.cliLog ?? []).length === 0) {
      const ended = await db
        .update(gameSessions)
        .set({ status: "interrupted", countsAsAttempt: false, endedAt: new Date() })
        .where(and(eq(gameSessions.id, open.id), eq(gameSessions.status, "active")))
        .returning({ id: gameSessions.id });
      if (ended.length) await resolveOpen(open.id, "restarted");
      const fresh = await newSession(actor, a, { preview: false, attemptNumber: open.attemptNumber, restartOf: open.id, cli });
      return sessionPayload(fresh, a);
    }
    await closeSession(open, a, "abandoned");
    await resolveOpen(open.id, "abandoned");
    state = await studentState(actor.userId, a);
  }
  if (!state.canStart) {
    if (state.status === "failed") throw new GameError("exhausted", "You've used every attempt for this assessment.");
    if (state.retryAt) {
      throw new GameError("cooldown", `You can try again at ${state.retryAt.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" })}.`);
    }
    throw new GameError("unavailable", "This assessment can't be started right now.");
  }

  const s = await newSession(actor, a, { preview: false, attemptNumber: state.attemptsUsed + 1, cli });
  return sessionPayload(s, a);
}

/** Load a live session owned by this actor, expiring it if its time is up. */
async function liveSession(actor: Actor, sessionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new GameError("not_found", "Session not found.");
  const s = await db.query.gameSessions.findFirst({
    where: and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, actor.userId)),
  });
  if (!s) throw new GameError("not_found", "Session not found.");
  const a = await assessmentById(s.assessmentId);
  if (!a) throw new GameError("not_found", "This assessment doesn't exist.");
  if (s.status !== "active") throw new GameError("ended", "This game session has already ended.");
  if (!s.isPreview && a.status !== "published") throw new GameError("not_published", "This assessment was unpublished.");

  if (s.expiresAt.getTime() < Date.now()) {
    await closeSession(s, a, "expired");
    throw new GameError("expired", "This game session expired.");
  }
  return { s, a };
}

async function touch(sessionId: string) {
  await db.update(gameSessions).set({ lastActivityAt: new Date() }).where(eq(gameSessions.id, sessionId));
}

/* ─────────────────────────── questions ─────────────────────────── */

async function questionWithChoices(questionId: number) {
  const q = await db.query.gameQuestions.findFirst({ where: eq(gameQuestions.id, questionId) });
  if (!q) throw new GameError("not_found", "Question not found.");
  const choices = await db
    .select()
    .from(gameQuestionChoices)
    .where(eq(gameQuestionChoices.questionId, questionId))
    .orderBy(asc(gameQuestionChoices.sortOrder), asc(gameQuestionChoices.id));
  return { q, choices };
}

/** The question as the student sees it: no correctness data at all. */
export async function openQuestion(actor: Actor, sessionId: string, questionId: number) {
  const { s, a } = await liveSession(actor, sessionId);
  if (s.pausedAt) throw new GameError("paused", "The game is paused.");
  if (!(s.questionIds ?? []).includes(questionId)) throw new GameError("not_in_session", "That question isn't part of this game.");

  const { q, choices } = await questionWithChoices(questionId);
  const prior = await db
    .select()
    .from(gameSessionAnswers)
    .where(and(eq(gameSessionAnswers.sessionId, s.id), eq(gameSessionAnswers.questionId, questionId)));
  const limit = maxTries(a.wrongAnswerPolicy);
  if (prior.some((p) => p.isCorrect) || prior.length >= limit) {
    throw new GameError("done", "You've already answered this one.");
  }

  let display = choices;
  if (q.type === "true_false") {
    display = choices; // keep True / False order
  } else if (q.type === "matching") {
    display = [...choices.filter((c) => c.side === "left"), ...shuffled(choices.filter((c) => c.side === "right"))];
  } else if (q.type === "ordering") {
    /* Don't hand out the answer by accident. */
    for (let i = 0; i < 6; i++) {
      display = shuffled(choices);
      if (!display.every((c, j) => c.correctPosition === j + 1)) break;
    }
  } else {
    display = shuffled(choices);
  }

  await touch(s.id);
  return {
    questionId: q.id,
    type: q.type,
    prompt: q.prompt,
    scenario: q.scenario,
    imagePath: q.imagePath,
    points: q.points,
    triesUsed: prior.length,
    maxTries: limit,
    retryPenaltyPercent: a.retryPenaltyPercent,
    choices: display.map((c) => ({ id: c.id, label: c.label, side: c.side })),
  };
}
export type OpenQuestion = Awaited<ReturnType<typeof openQuestion>>;

/** Grade one answer on the server and store it. */
export async function answerQuestion(actor: Actor, sessionId: string, questionId: number, raw: unknown) {
  const { s, a } = await liveSession(actor, sessionId);
  if (s.pausedAt) throw new GameError("paused", "The game is paused. Answers can't be submitted.");
  if (overTime(s, a)) {
    const result = await closeSession(s, a, "completed");
    return { timeUp: true as const, result };
  }
  if (!(s.questionIds ?? []).includes(questionId)) throw new GameError("not_in_session", "That question isn't part of this game.");

  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success) throw new GameError("bad_response", "That answer couldn't be read. Try again.");

  const { q, choices } = await questionWithChoices(questionId);
  const prior = await db
    .select()
    .from(gameSessionAnswers)
    .where(and(eq(gameSessionAnswers.sessionId, s.id), eq(gameSessionAnswers.questionId, questionId)));
  const limit = maxTries(a.wrongAnswerPolicy);
  if (prior.some((p) => p.isCorrect) || prior.length >= limit) {
    throw new GameError("done", "You've already answered this one.");
  }

  const tryNumber = prior.length + 1;
  const correct = gradeResponse(q.type, choices, parsed.data);
  const pointsAwarded = pointsFor(correct, tryNumber, q.points, a.retryPenaltyPercent);

  try {
    await db.insert(gameSessionAnswers).values({
      sessionId: s.id,
      questionId,
      tryNumber,
      response: parsed.data,
      isCorrect: correct,
      pointsAwarded,
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new GameError("duplicate", "That answer was already submitted.");
    throw e;
  }
  await touch(s.id);

  const final = correct || tryNumber >= limit;

  /* The right answer is revealed only once the question is over. */
  let reveal: { choiceIds?: number[]; pairs?: [number, number][]; order?: number[] } | null = null;
  if (final && !correct) {
    if (SINGLE_TYPES.includes(q.type)) {
      reveal = { choiceIds: choices.filter((c) => c.isCorrect).map((c) => c.id) };
    } else if (q.type === "matching") {
      const lefts = choices.filter((c) => c.side === "left");
      reveal = {
        pairs: lefts
          .map((l) => [l.id, choices.find((r) => r.side === "right" && r.pairKey === l.pairKey)?.id] as const)
          .filter((p): p is readonly [number, number] => typeof p[1] === "number")
          .map((p) => [p[0], p[1]] as [number, number]),
      };
    } else if (q.type === "ordering") {
      reveal = {
        order: [...choices].sort((x, y) => (x.correctPosition ?? 0) - (y.correctPosition ?? 0)).map((c) => c.id),
      };
    }
  }

  return {
    timeUp: false as const,
    correct,
    pointsAwarded,
    tryNumber,
    final,
    canRetry: !final,
    explanation: final ? q.explanation : "",
    reveal,
  };
}
export type AnswerResult = Awaited<ReturnType<typeof answerQuestion>>;

/* ─────────────────────────── interruptions ─────────────────────────── */

/** Pause the session and record the interruption once per episode. */
export async function pauseSession(actor: Actor, sessionId: string, kind: InterruptionKind) {
  const { s } = await liveSession(actor, sessionId);

  if (!s.pausedAt) {
    await db
      .update(gameSessions)
      .set({ pausedAt: new Date() })
      .where(and(eq(gameSessions.id, s.id), isNull(gameSessions.pausedAt)));
  }

  const open = await db
    .select({ kind: gameInterruptions.kind })
    .from(gameInterruptions)
    .where(and(eq(gameInterruptions.sessionId, s.id), isNull(gameInterruptions.resolvedAt)));

  /* Duplicate guard: blur + visibilitychange for the same Alt+Tab, or a
     second fullscreen exit, add nothing. Escalating from a fullscreen
     exit to a focus loss IS recorded, because it changes what happens next. */
  const hasFocusLoss = open.some((o) => FOCUS_KINDS.includes(o.kind));
  const isFocusLoss = FOCUS_KINDS.includes(kind);
  const duplicate = isFocusLoss ? hasFocusLoss : open.length > 0;
  if (!duplicate) {
    await db.insert(gameInterruptions).values({ sessionId: s.id, kind });
  }

  const focus = open.find((o) => FOCUS_KINDS.includes(o.kind))?.kind ?? (isFocusLoss ? kind : null);
  return { pending: (focus ?? "fullscreen_exit") as InterruptionKind };
}

/** Resume after returning to fullscreen. Focus losses require a restart instead. */
export async function resumeSession(actor: Actor, sessionId: string) {
  const { s, a } = await liveSession(actor, sessionId);

  const open = await db
    .select({ id: gameInterruptions.id, kind: gameInterruptions.kind })
    .from(gameInterruptions)
    .where(and(eq(gameInterruptions.sessionId, s.id), isNull(gameInterruptions.resolvedAt)));
  if (open.some((o) => FOCUS_KINDS.includes(o.kind))) {
    throw new GameError("restart_required", "This session was interrupted. Restart the game to continue.");
  }

  if (s.pausedAt) {
    const extra = Date.now() - s.pausedAt.getTime();
    await db
      .update(gameSessions)
      .set({ pausedAt: null, pausedMs: s.pausedMs + Math.max(0, extra), lastActivityAt: new Date() })
      .where(eq(gameSessions.id, s.id));
  }
  if (open.length) {
    await db
      .update(gameInterruptions)
      .set({ resolvedAt: new Date(), resolution: "resumed" })
      .where(inArray(gameInterruptions.id, open.map((o) => o.id)));
  }

  const fresh = await db.query.gameSessions.findFirst({ where: eq(gameSessions.id, s.id) });
  return { timing: timingOf(fresh ?? s, a) };
}

/**
 * Restart after an interruption.
 * Free restart (within the limit): the old session is set aside and does
 * not count; the new one keeps the same attempt number. Past the limit:
 * the old session is closed as abandoned (it counts as an attempt, graded
 * on what was answered, never auto-failed) and a new attempt starts if
 * one is left.
 */
export async function restartSession(actor: Actor, sessionId: string) {
  const s = await db.query.gameSessions.findFirst({
    where: and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, actor.userId)),
  });
  if (!s) throw new GameError("not_found", "Session not found.");
  if (s.status !== "active") throw new GameError("ended", "This game session has already ended.");
  const a = await assessmentById(s.assessmentId);
  if (!a) throw new GameError("not_found", "This assessment doesn't exist.");

  const priorRestarts = await db
    .select({ id: gameSessions.id })
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, actor.userId),
        eq(gameSessions.assessmentId, a.id),
        eq(gameSessions.attemptNumber, s.attemptNumber),
        eq(gameSessions.isPreview, s.isPreview),
        eq(gameSessions.status, "interrupted"),
        eq(gameSessions.countsAsAttempt, false)
      )
    );
  const free = s.isPreview || priorRestarts.length < a.freeRestarts;

  if (free) {
    await loadPlayContext(actor, a.id, s.isPreview); // still allowed to play? (checked before ending anything)
    const ended = await db
      .update(gameSessions)
      .set({ status: "interrupted", countsAsAttempt: false, endedAt: new Date() })
      .where(and(eq(gameSessions.id, s.id), eq(gameSessions.status, "active")))
      .returning({ id: gameSessions.id });
    if (ended.length === 0) throw new GameError("ended", "This game session has already ended.");
    await resolveOpen(s.id, "restarted");

    const fresh = await newSession(actor, a, {
      preview: s.isPreview,
      attemptNumber: s.attemptNumber,
      restartOf: s.id,
      cli: { variant: s.cliVariant }, // Net CLI: a restart keeps the same topology
    });
    return {
      restarted: true as const,
      freeRestart: true,
      restartsLeft: s.isPreview ? null : Math.max(0, a.freeRestarts - priorRestarts.length - 1),
      session: await sessionPayload(fresh, a),
    };
  }

  const result = await closeSession(s, a, "abandoned");
  await resolveOpen(s.id, "abandoned");
  const state = await studentState(actor.userId, a);
  if (!state.canStart) {
    return { restarted: false as const, freeRestart: false, result, reason: state.status === "failed" ? "No attempts left." : "Please wait before trying again." };
  }
  const fresh = await newSession(actor, a, { preview: false, attemptNumber: state.attemptsUsed + 1, cli: { variant: s.cliVariant } });
  return { restarted: true as const, freeRestart: false, restartsLeft: 0, session: await sessionPayload(fresh, a) };
}

async function resolveOpen(sessionId: string, resolution: "restarted" | "abandoned" | "resumed") {
  await db
    .update(gameInterruptions)
    .set({ resolvedAt: new Date(), resolution })
    .where(and(eq(gameInterruptions.sessionId, sessionId), isNull(gameInterruptions.resolvedAt)));
}

/* ──────────────────────────── finishing ──────────────────────────── */

/** Finish and grade. Safe to call twice: the second call returns the stored result. */
export async function finishSession(actor: Actor, sessionId: string, cliLog?: unknown) {
  const s = await db.query.gameSessions.findFirst({
    where: and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, actor.userId)),
  });
  if (!s) throw new GameError("not_found", "Session not found.");
  const a = await assessmentById(s.assessmentId);
  if (!a) throw new GameError("not_found", "This assessment doesn't exist.");
  if (s.status !== "active") return resultFor(s, a, { moduleCompleted: false });
  return closeSession(s, a, s.expiresAt.getTime() < Date.now() ? "expired" : "completed", cliLog);
}

/**
 * Close a session with a final status and score. The update only applies
 * while the session is still active, so concurrent submits can't grade
 * it twice or create extra attempts.
 */
async function closeSession(
  s: GameSession,
  a: GameAssessment,
  status: "completed" | "expired" | "abandoned",
  cliLog?: unknown
) {
  const questions = await snapshotQuestions(s);
  const answers = await db
    .select()
    .from(gameSessionAnswers)
    .where(eq(gameSessionAnswers.sessionId, s.id));
  let score = scoreSession(questions, answers, a.passingScore);
  let log: string[] | undefined;
  if (isTerminal(a)) {
    /* Net CLI: replay the commands (sent now, or the last ones saved). */
    const graded = gradeCli((await cliScenario(a, s.cliVariant)).objectives, cliLog ?? s.cliLog ?? [], a.passingScore);
    score = graded.score;
    log = graded.log;
  } else if (isSkill(a)) {
    const graded = gradeSkill(s, a, cliLog ?? s.cliLog ?? []);
    score = graded.score;
    log = graded.log;
  }

  /* An expired session with nothing answered isn't held against anyone. */
  const acted = log ? log.filter((l) => !l.startsWith("d:")).length : answers.length;
  const counts = status === "expired" ? acted > 0 : true;

  const [closed] = await db
    .update(gameSessions)
    .set({
      status,
      countsAsAttempt: counts,
      endedAt: new Date(),
      score: score.score,
      maxScore: score.maxScore,
      percent: score.percent,
      passed: score.passed,
      pausedAt: null,
      pausedMs: s.pausedAt ? s.pausedMs + (Date.now() - s.pausedAt.getTime()) : s.pausedMs,
      ...(log ? { cliLog: log } : {}),
    })
    .where(and(eq(gameSessions.id, s.id), eq(gameSessions.status, "active")))
    .returning();

  if (!closed) {
    /* Someone else closed it first; report what's stored. */
    const stored = await db.query.gameSessions.findFirst({ where: eq(gameSessions.id, s.id) });
    return resultFor(stored ?? s, a, { moduleCompleted: false });
  }

  let moduleCompleted = false;
  let xp: PassXp | null = null;
  let arcade: ArcadeRunResult | null = null;
  let points: ScorePoints | null = null;
  if (!closed.isPreview && isFinalTask(a)) {
    /* Final assessment task: points for the best passing score, no module. */
    await refreshProgress(closed.userId, a.id);
    points = await awardScorePoints(closed, a);
    if (closed.passed) {
      await checkSpeedRecord(closed.userId, a.id, closed.id, a.title);
      await checkCertificateBadge(closed.userId);
    }
  } else if (!closed.isPreview && a.kind === "arcade") {
    /* Arcade: leaderboard points for today's first runs; no module, no XP. */
    await refreshProgress(closed.userId, a.id);
    arcade = await awardArcadeRun(closed, a);
  } else if (!closed.isPreview) {
    await refreshProgress(closed.userId, a.id);
    /* Passing the module's game completes the module (and unlocks the next).
       XP and badges only on the FIRST pass, so replays can't farm them. */
    if (closed.passed) {
      const earlierPasses = await db
        .select({ id: gameSessions.id })
        .from(gameSessions)
        .where(
          and(
            eq(gameSessions.userId, closed.userId),
            eq(gameSessions.assessmentId, a.id),
            eq(gameSessions.isPreview, false),
            eq(gameSessions.passed, true)
          )
        );
      if (earlierPasses.length === 1) {
        xp = xpForPass({
          percent: closed.percent,
          passingScore: a.passingScore,
          questionCount: questions.length,
          answers,
          timeUsedMs: closed.endedAt ? timeUsedMs(closed, closed.endedAt.getTime()) : 0,
          timeLimitSeconds: limitOf(closed, a),
        });
        await onGameAssessmentPassed(closed.userId, closed.percent, closed.attemptNumber, xp.total);
      }
      if (a.moduleId) moduleCompleted = await refreshModuleCompletion(closed.userId, a.moduleId);
      await checkSpeedRecord(closed.userId, a.id, closed.id, a.title);
    }
    /* Module points: 0 below the pass mark, else that percent of the module's points (best score counts). */
    points = await awardScorePoints(closed, a);
  }
  /* Bell: instructor notices (passed final, stuck, flagged) and the
     student's "retry is open" notice. */
  if (!closed.isPreview && (isFinalTask(a) || a.kind !== "arcade")) {
    await afterGradedRun(closed, a, await studentState(closed.userId, a));
  }
  return resultFor(closed, a, { moduleCompleted, xp, arcade, points }, score);
}

async function resultFor(
  s: GameSession,
  a: GameAssessment,
  extra: { moduleCompleted: boolean; xp?: PassXp | null; arcade?: ArcadeRunResult | null; points?: ScorePoints | null },
  score?: ReturnType<typeof scoreSession>
) {
  const sc =
    score ??
    (isTerminal(a)
      ? gradeCli((await cliScenario(a, s.cliVariant)).objectives, s.cliLog ?? [], a.passingScore).score
      : isSkill(a)
        ? gradeSkill(s, a, s.cliLog ?? []).score
        : scoreSession(
          await snapshotQuestions(s),
          await db.select().from(gameSessionAnswers).where(eq(gameSessionAnswers.sessionId, s.id)),
          a.passingScore
        ));
  const state = s.isPreview ? null : await studentState(s.userId, a);
  return {
    ...sc,
    passed: s.passed,
    percent: s.percent,
    score: s.score,
    maxScore: s.maxScore,
    status: s.status,
    passingScore: a.passingScore,
    attemptNumber: s.attemptNumber,
    isPreview: s.isPreview,
    attemptsUsed: state?.attemptsUsed ?? 0,
    attemptsLeft: state?.attemptsLeft ?? null,
    canRetry: s.isPreview ? true : Boolean(state?.canStart),
    retryAt: state?.retryAt ?? null,
    moduleCompleted: extra.moduleCompleted,
    /* Only on the request that recorded the first pass. */
    xp: extra.xp ?? null,
    kind: a.kind,
    /* Arcade: points this run earned (only on the request that closed it). */
    arcade: extra.arcade ?? null,
    /* Module game / final task: points this run added and the game's total so far. */
    points: extra.points ?? null,
    finalTask: isFinalTask(a),
  };
}
export type GameResult = Awaited<ReturnType<typeof resultFor>>;

/** Rebuild the per-student summary row from sessions. */
async function refreshProgress(userId: number, assessmentId: number) {
  const rows = await db
    .select()
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, userId),
        eq(gameSessions.assessmentId, assessmentId),
        eq(gameSessions.isPreview, false),
        eq(gameSessions.countsAsAttempt, true)
      )
    )
    .orderBy(desc(gameSessions.startedAt));
  const ended = rows.filter((r) => r.status !== "active");
  const passedRows = ended.filter((r) => r.passed && r.endedAt);
  const firstPass = passedRows.sort((x, y) => x.endedAt!.getTime() - y.endedAt!.getTime())[0];

  const values = {
    attemptsUsed: ended.length,
    bestPercent: ended.reduce((m, r) => Math.max(m, r.percent), 0),
    passed: passedRows.length > 0,
    passedAt: firstPass?.endedAt ?? null,
    lastSessionId: ended[0]?.id ?? null,
    updatedAt: new Date(),
  };
  await db
    .insert(gameAssessmentProgress)
    .values({ userId, assessmentId, ...values })
    .onConflictDoUpdate({
      target: [gameAssessmentProgress.userId, gameAssessmentProgress.assessmentId],
      set: values,
    });
}

/** Close any of this student's sessions whose time ran out. */
async function expireStale(userId: number, a: GameAssessment) {
  const live = await db
    .select()
    .from(gameSessions)
    .where(
      and(
        eq(gameSessions.userId, userId),
        eq(gameSessions.assessmentId, a.id),
        eq(gameSessions.status, "active")
      )
    );
  const now = Date.now();
  for (const s of live) {
    if (s.expiresAt.getTime() < now) await closeSession(s, a, "expired");
    else if (!s.pausedAt && overTime(s, a, now)) await closeSession(s, a, "completed");
  }
}

/** Finish when the time limit is reached (called by the client timer; the server re-checks). */
export async function timeUp(actor: Actor, sessionId: string, cliLog?: unknown) {
  const { s, a } = await liveSession(actor, sessionId);
  if (!overTime(s, a, Date.now() + GRACE_MS)) {
    if (cliLog !== undefined && usesLog(a)) await saveLog(s.id, cliLog);
    return { finished: false as const, timing: timingOf(s, a) };
  }
  return { finished: true as const, result: await closeSession(s, a, "completed", cliLog) };
}

async function saveLog(sessionId: string, raw: unknown) {
  const log = cleanLog(raw);
  await db
    .update(gameSessions)
    .set({ cliLog: log, lastActivityAt: new Date() })
    .where(and(eq(gameSessions.id, sessionId), eq(gameSessions.status, "active")));
}

/**
 * Net CLI: save the commands typed so far (the browser sends them every
 * few commands), so a session that's closed without a final submit
 * (expired, abandoned, a reload) is still graded on what was typed.
 */
export async function saveCliLog(actor: Actor, sessionId: string, cliLog: unknown) {
  const { s, a } = await liveSession(actor, sessionId);
  if (!usesLog(a)) throw new GameError("bad_request", "This game doesn't take commands.");
  if (s.pausedAt) throw new GameError("paused", "The game is paused.");
  await saveLog(s.id, cliLog);
  return { saved: true };
}
