"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AssessmentGame } from "@/db/schema";
import type { GameResult, OpenQuestion, SessionPayload } from "@/lib/game-assessments/engine";
import { GAME_MODULES } from "@/games/registry";
import { GameBridge, type BootConfig, type HostedGame, type Slot } from "@/games/core/bridge";
import {
  answerGameQuestion, finishGameSession, gameTimeUp, openGameQuestion, pauseGameSession,
  restartGameSession, resumeGameSession, saveGameCliLog, startGameSession,
} from "@/app/games/actions";
import type { PlayableObjective } from "@/lib/cli-types";
import PhaserHost from "./PhaserHost";
import CliTerminal from "./CliTerminal";
import TouchControls from "./TouchControls";
import QuestionOverlay from "./overlays/QuestionOverlay";
import AnswerBanner, { LETTERS, type WorldFeedback } from "./overlays/AnswerBanner";
import { GAMES } from "@/lib/game-assessments/games";
import { skillGame } from "@/lib/skill";
import { FullscreenOverlay, InterruptOverlay } from "./overlays/FocusOverlays";
import { ArmedHint, ErrorScreen, Hud, IntroScreen, PauseMenu, ResultsScreen, type GameInfoProps } from "./overlays/Screens";
import { exitPageFullscreen, fullscreenElement, useGameFocusGuard } from "./useGameFocusGuard";
import { preloadSounds, sfx } from "./sfx";
import { HOW_TO } from "./howto";
import { music } from "./music";

/* ══════════════════════════════════════════════════════════════
   GAME RUNNER

   The flow every game shares:
     intro ──Start──▶ (fullscreen) ──▶ session ──▶ playing ──▶ results
   or, from the Quick Mission countdown:
     armed (world visible) ──first key/tap──▶ (fullscreen) ──▶ playing

   It owns the session id, talks to the server, freezes Phaser for
   questions / pauses / interruptions, and shows the overlays. The
   games themselves only move things around and report interactions.
   ══════════════════════════════════════════════════════════════ */

const LIVES = 3;

/* Question types that one pick answers (the rest open the pop-up). */
const SINGLE = ["multiple_choice", "true_false", "scenario", "route_selection", "decision"];

type Phase = "intro" | "armed" | "starting" | "playing" | "finishing" | "results" | "leaving" | "error";

export default function GameRunner({
  game,
  assessmentId,
  preview,
  autostart,
  info,
  settings,
  initialSlots,
  freeRestarts,
  requiredCount,
  endsWhen,
  exitHref,
  terminal = null,
  cliChoice,
  skill = null,
}: {
  /* Skill games: no questions; the scene logs decisions, the server grades them. */
  skill?: { noun: string; short: string; touch?: boolean; typing?: boolean } | null;
  /* Net CLI final assessment: the level / topology the student picked. */
  cliChoice?: { variant: number | null; level: string | null; topology?: string | null };
  /* Net CLI: a terminal with objectives replaces the Phaser world. */
  terminal?: { objectives: PlayableObjective[]; briefing: string; topology?: string | null } | null;
  game: AssessmentGame;
  assessmentId: number;
  preview: boolean;
  autostart: boolean;
  info: Omit<GameInfoProps, "fullscreenSupported">;
  settings: Record<string, unknown>;
  initialSlots: Slot[];
  freeRestarts: number;
  /* Answers required before Finish is offered; the game also ends by itself when all are answered. */
  requiredCount: number;
  /* "goal": the scene says when the player reached the end; answering everything doesn't end it. */
  endsWhen: "all-answered" | "goal";
  exitHref: string;
}) {
  const router = useRouter();
  const bridge = useRef(new GameBridge()).current;
  const gameRef = useRef<HostedGame | null>(null);
  const sessionRef = useRef<string | null>(null);
  const hasGameRef = useRef(false);
  const activeAnchor = useRef<string | null>(null);
  const bootSlots = useRef<Slot[]>(initialSlots);

  const [phase, setPhase] = useState<Phase>(autostart ? "armed" : "intro");
  const [gameKey, setGameKey] = useState(autostart ? 1 : 0);
  /* Arcade runs of games you can get hit in: 3 lives, and the run ends at 0. */
  const maxLives = info.arcade && GAMES[game].hasLives ? LIVES : null;
  const [lives, setLives] = useState<number | null>(maxLives);
  const livesRef = useRef<number | null>(maxLives);
  livesRef.current = lives;
  const [outOfLives, setOutOfLives] = useState(false);
  const [boot, setBoot] = useState<BootConfig>(() => ({
    slots: initialSlots,
    done: [],
    settings,
    gameName: info.gameName,
    touch: false,
    lives: maxLives,
  }));
  const [touch, setTouch] = useState(false);

  /* Difficulty: the player picks it on the start screen; the admin's
     setting is the default, and the last pick per game is remembered.
     It only changes the world, never where questions sit. */
  const diffField = GAMES[game].settings.find((f) => f.key === "difficulty");
  const diffOptions = diffField && diffField.kind === "select" ? diffField.options : null;
  const diffKey = `nq-difficulty-${game}`;
  const [difficulty, setDifficulty] = useState<string | null>(diffOptions ? String(settings.difficulty ?? diffOptions[0].value) : null);
  const pickDifficulty = useCallback(
    (v: string) => {
      if (!diffOptions?.some((o) => o.value === v)) return;
      setDifficulty(v);
      setBoot((b) => ({ ...b, settings: { ...b.settings, difficulty: v } }));
      try {
        localStorage.setItem(diffKey, v);
      } catch {
        /* storage blocked: the pick still applies to this run */
      }
    },
    [diffOptions, diffKey]
  );
  useEffect(() => {
    try {
      const saved = localStorage.getItem(diffKey);
      if (saved) pickDifficulty(saved);
    } catch {
      /* storage blocked */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [points, setPoints] = useState(0);
  const [question, setQuestion] = useState<OpenQuestion | null>(null);
  /* In-game answering: the question whose answers are out in the world. */
  const [world, setWorld] = useState<{ q: OpenQuestion; anchor: string; feedback: WorldFeedback | null; triesLeft: number; busy: boolean } | null>(null);
  const worldRef = useRef(world);
  worldRef.current = world;
  const [pauseMenu, setPauseMenu] = useState(false);
  const [result, setResult] = useState<GameResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [introError, setIntroError] = useState<string | null>(null);
  const [overlayError, setOverlayError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [restartsLeft, setRestartsLeft] = useState<number | null>(preview ? null : freeRestarts);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [sceneStatus, setSceneStatus] = useState<string | null>(null);
  const [sceneProgress, setSceneProgress] = useState<{ value: number; label: string } | null>(null);
  /* Net CLI: the commands typed this session, and objectives met. */
  const cliLog = useRef<string[]>([]);
  const [cliStart, setCliStart] = useState<string[]>([]);
  /* Net CLI: the run's own scenario from the server (random per run). */
  const [cliRun, setCliRun] = useState<{ objectives: PlayableObjective[]; briefing: string; topology?: string | null } | null>(null);
  const term = terminal ? (cliRun ?? terminal) : null;
  const [cliMet, setCliMet] = useState(0);
  const cliSaveTimer = useRef<number | null>(null);
  const logArg = () => (terminal || skill ? cliLog.current : undefined);
  /* Skill games: decisions made so far (the log's "d:" header doesn't count). */
  const [skillDone, setSkillDone] = useState(0);
  const bootSeed = useRef<string | null>(null);

  /* Latest values for event handlers registered once. */
  const live = useRef({ phase, question, pauseMenu, world });
  live.current = { phase, question, pauseMenu, world };
  const doneRef = useRef<Record<string, boolean>>({});
  const total = term
    ? term.objectives.length
    : skill
      ? skillGame(game)?.rounds(difficulty ?? "easy") ?? requiredCount
      : (session?.slots.length ?? initialSlots.length);

  useEffect(() => {
    preloadSounds();
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    setTouch(coarse);
    setBoot((b) => ({ ...b, touch: coarse }));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  /* ───────────── freezing the world ───────────── */

  const freeze = useCallback(() => {
    gameRef.current?.pause();
    bridge.emit("set-input", { enabled: false });
  }, [bridge]);

  const guardStateRef = useRef<string>("inactive");

  const unfreezeIfIdle = useCallback(() => {
    const l = live.current;
    if (l.phase !== "playing" && l.phase !== "armed") return;
    if (l.question || l.pauseMenu) return;
    if (guardStateRef.current === "fullscreen-lost" || guardStateRef.current === "interrupted") return;
    gameRef.current?.resume();
    bridge.emit("set-input", { enabled: true });
  }, [bridge]);

  /* ───────────── timer (display only; the server enforces) ───────────── */

  const timer = useRef({ limitMs: null as number | null, usedAtSync: 0, syncedAt: 0, running: false });

  const syncTimer = useCallback((t: SessionPayload["timing"], running: boolean) => {
    timer.current = {
      limitMs: t.timeLimitSeconds ? t.timeLimitSeconds * 1000 : null,
      usedAtSync: t.timeUsedMs,
      syncedAt: performance.now(),
      running,
    };
  }, []);

  const stopTimer = useCallback(() => {
    const tm = timer.current;
    if (!tm.running) return;
    tm.usedAtSync += performance.now() - tm.syncedAt;
    tm.syncedAt = performance.now();
    tm.running = false;
  }, []);

  /* ───────────── server calls ───────────── */

  const finish = useCallback(async () => {
    const sid = sessionRef.current;
    if (!sid) return;
    setPhase("finishing");
    freeze();
    if (cliSaveTimer.current) window.clearTimeout(cliSaveTimer.current);
    const r = await finishGameSession(sid, logArg());
    if (!r.ok) {
      setToast(r.error);
      setPhase("playing");
      unfreezeIfIdle();
      return;
    }
    setResult(r.data);
    setPhase("results");
    if (r.data.passed) sfx.pass();
    else sfx.fail();
  }, [freeze, unfreezeIfIdle]);

  const finishRef = useRef(finish);
  finishRef.current = finish;

  const guard = useGameFocusGuard({
    active: phase === "playing",
    requireFullscreen: info.requireFullscreen,
    onPause: (kind) => {
      freeze();
      stopTimer();
      setPauseMenu(false);
      sfx.pause();
      const sid = sessionRef.current;
      if (sid) void pauseGameSession(sid, kind);
    },
    onFullscreenBack: () => void resumeAfterFullscreen(false),
  });
  guardStateRef.current = guard.state;

  /** Apply a session from the server. Remounts the game for a new session. */
  const applySession = useCallback(
    (s: SessionPayload) => {
      /* New session, no game yet, or the questions moved since the world was drawn. */
      const sameSlots = JSON.stringify(bootSlots.current) === JSON.stringify(s.slots);
      /* A skill game's world is built from the session id, so it needs this session's. */
      const reseed = Boolean(skill) && bootSeed.current !== s.sessionId;
      const remount = sessionRef.current !== null || !hasGameRef.current || !sameSlots || reseed;
      sessionRef.current = s.sessionId;
      setSession(s);
      setDone(Object.fromEntries(s.done.map((d) => [d.anchor, d.correct])));
      setPoints(s.pointsSoFar);
      setQuestion(null);
      if (worldRef.current) bridge.emit("question-closed", { anchor: worldRef.current.anchor });
      setWorld(null);
      setPauseMenu(false);
      setResult(null);
      setOverlayError(null);
      cliLog.current = s.cliLog ?? [];
      setSkillDone((s.cliLog ?? []).filter((l) => /^\d{1,3}:/.test(l)).length);
      setLives(maxLives); // a new session starts with full hearts
      livesRef.current = maxLives;
      setOutOfLives(false);

      if (remount) {
        setCliStart(s.cliLog ?? []);
        if (s.cli) setCliRun({ objectives: s.cli.objectives, briefing: s.cli.briefing, topology: s.cli.topology });
        bootSlots.current = s.slots;
        bootSeed.current = s.sessionId;
        setBoot((b) => ({ ...b, slots: s.slots, done: s.done, seed: s.sessionId, log: s.cliLog ?? [] }));
        setGameKey((k) => k + 1);
      } else {
        for (const d of s.done) bridge.emit("mark-done", d);
        bridge.emit("set-ready", { ready: true });
      }

      syncTimer(s.timing, !s.pending);
      if (s.pending) {
        guard.setGuardState(s.pending === "fullscreen_exit" ? "fullscreen-lost" : "interrupted");
        guardStateRef.current = s.pending === "fullscreen_exit" ? "fullscreen-lost" : "interrupted";
        freeze();
      } else {
        guard.setGuardState("playing");
        guardStateRef.current = "playing";
      }
      setPhase("playing");
    },
    [bridge, freeze, guard, syncTimer]
  );

  const begin = useCallback(async () => {
    setBusy(true);
    setIntroError(null);
    const prev = live.current.phase;
    setPhase("starting");
    const r = await startGameSession(assessmentId, preview, cliChoice);
    setBusy(false);
    if (!r.ok) {
      if (prev === "armed" || prev === "results") setFatal(r.error);
      else {
        setIntroError(r.error);
        setPhase("intro");
      }
      return;
    }
    applySession(r.data);
  }, [assessmentId, preview, applySession, cliChoice]);

  /* Intro → Start (a click, so fullscreen is allowed). */
  const onStart = useCallback(async () => {
    const ok = await guard.enterFullscreen();
    if (!ok) {
      setIntroError("Your browser didn't allow full screen. Allow it for this site and press Start again.");
      return;
    }
    await begin();
  }, [guard, begin]);

  /* Quick Mission: if fullscreen already happened during the countdown, go;
     otherwise wait for the first key or tap (which the browser accepts). */
  useEffect(() => {
    if (phase !== "armed") return;
    if (!guard.needsFullscreen || fullscreenElement()) {
      void begin();
      return;
    }
    const go = async () => {
      window.removeEventListener("keydown", go);
      window.removeEventListener("pointerdown", go);
      await guard.enterFullscreen(); // proceeds either way; the guard catches a refusal
      await begin();
    };
    window.addEventListener("keydown", go, { once: true });
    window.addEventListener("pointerdown", go, { once: true });
    return () => {
      window.removeEventListener("keydown", go);
      window.removeEventListener("pointerdown", go);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, guard.needsFullscreen]);

  /* If the armed start couldn't get fullscreen, the guard sees "not in
     fullscreen" as soon as play begins and shows Return to Game. */
  useEffect(() => {
    if (phase === "playing" && guard.needsFullscreen && !fullscreenElement() && guard.state === "playing") {
      guard.setGuardState("fullscreen-lost");
      guardStateRef.current = "fullscreen-lost";
      freeze();
      stopTimer();
      const sid = sessionRef.current;
      if (sid) void pauseGameSession(sid, "fullscreen_exit");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, guard.state]);

  async function resumeAfterFullscreen(needGesture: boolean) {
    const sid = sessionRef.current;
    if (!sid) return;
    if (needGesture) {
      const ok = await guard.enterFullscreen();
      if (!ok) {
        setOverlayError("Full screen was blocked. Allow it for this site, then press Return to Game again.");
        return;
      }
    }
    const r = await resumeGameSession(sid);
    if (!r.ok) {
      if (r.code === "restart_required") {
        guard.setGuardState("interrupted");
        guardStateRef.current = "interrupted";
      } else setOverlayError(r.error);
      return;
    }
    setOverlayError(null);
    guard.setGuardState("playing");
    guardStateRef.current = "playing";
    syncTimer(r.data.timing, true);
    unfreezeIfIdle();
  }

  async function restart() {
    const sid = sessionRef.current;
    if (!sid) return;
    /* Ask for fullscreen first, while the click still counts as a gesture. */
    await guard.enterFullscreen();
    const r = await restartGameSession(sid);
    if (!r.ok) {
      setOverlayError(r.error);
      return;
    }
    if (!r.data.restarted) {
      setResult(r.data.result);
      setPhase("results");
      setToast(r.data.reason);
      return;
    }
    setRestartsLeft(r.data.restartsLeft);
    applySession(r.data.session);
    if (!r.data.freeRestart) setToast("A new attempt has started.");
  }

  async function retry() {
    await guard.enterFullscreen();
    await begin();
  }

  async function leave() {
    setPhase("leaving"); // turns the guard off before we leave fullscreen
    freeze();
    await exitPageFullscreen();
    router.push(exitHref);
  }

  /* ───────────── a question is over ───────────── */

  doneRef.current = done;
  const questionDone = useCallback(
    (anchor: string, correct: boolean) => {
      bridge.emit("mark-done", { anchor, correct });
      const next = { ...doneRef.current, [anchor]: correct };
      doneRef.current = next;
      setDone(next);
      const count = Object.keys(next).length;
      if (count >= total && endsWhen === "all-answered") {
        if (GAMES[game].timedQuestions) {
          /* Timed games end like a game: a short final stretch, then the scene
             reports "complete". If it never does, finish anyway. */
          setToast("All questions answered! Final stretch…");
          window.setTimeout(() => {
            if (live.current.phase === "playing") void finishRef.current();
          }, 40_000);
          return true;
        }
        void finishRef.current();
        return true;
      }
      if (requiredCount < total && count === requiredCount) {
        setToast("Objective complete! Press Finish now, or keep exploring for more points.");
      }
      return false;
    },
    [bridge, endsWhen, requiredCount, total, game]
  );

  /* In-game answering: send a pick, pass the verdict back to the game. */
  const submitWorld = useCallback(
    async (anchor: string, choiceId: number) => {
      const w = worldRef.current;
      const sid = sessionRef.current;
      const fail = () => bridge.emit("answer-result", { anchor, choiceId, correct: false, final: false, revealIds: [], failed: true });
      if (!w || w.anchor !== anchor || w.busy || w.feedback?.final || !sid || guardStateRef.current !== "playing") return fail();
      setWorld({ ...w, busy: true });
      const r = await answerGameQuestion(sid, w.q.questionId, { choiceId });
      if (!r.ok) {
        setToast(r.error);
        setWorld((cur) => (cur ? { ...cur, busy: false } : cur));
        return fail();
      }
      if (r.data.timeUp) {
        bridge.emit("question-closed", { anchor });
        setWorld(null);
        freeze();
        setResult(r.data.result);
        setPhase("results");
        setToast("Time's up. Your answers so far were scored.");
        return;
      }
      const d = r.data;
      if (d.correct) sfx.correct();
      else sfx.wrong();
      setPoints((p) => p + (d.pointsAwarded ?? 0));
      const revealIds = d.reveal?.choiceIds ?? [];
      bridge.emit("answer-result", { anchor, choiceId, correct: d.correct, final: d.final, revealIds });
      setWorld((cur) =>
        cur
          ? {
              ...cur,
              busy: false,
              triesLeft: Math.max(0, cur.triesLeft - 1),
              feedback: { correct: d.correct, final: d.final, pickedId: choiceId, revealIds, explanation: d.explanation ?? "" },
            }
          : cur
      );
      if (d.final) {
        /* Leave the verdict up for a moment, then clear it and move on. */
        window.setTimeout(() => {
          if (worldRef.current?.anchor !== anchor) return;
          bridge.emit("question-closed", { anchor });
          setWorld(null);
          questionDone(anchor, d.correct);
        }, d.correct ? 1400 : 2600);
      } else {
        /* A wrong try with tries left: clear the verdict after a moment, keep the answers out. */
        window.setTimeout(() => {
          setWorld((cur) => (cur && cur.anchor === anchor && cur.feedback && !cur.feedback.final ? { ...cur, feedback: null } : cur));
        }, 1400);
      }
    },
    [bridge, freeze, questionDone]
  );

  /* Keys 1–6 pick while answers are out (for anyone who'd rather not aim). */
  useEffect(() => {
    if (!world) return;
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      const w = worldRef.current;
      if (!w || !Number.isInteger(i) || i < 0 || i >= Math.min(LETTERS.length, w.q.choices.length)) return;
      if (live.current.pauseMenu || guardStateRef.current !== "playing") return;
      e.preventDefault();
      void submitWorld(w.anchor, w.q.choices[i].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [world, submitWorld]);

  /* ───────────── events from the game ───────────── */

  useEffect(() => {
    const offInteract = bridge.on("interact", async ({ anchor, questionId }) => {
      const l = live.current;
      const sid = sessionRef.current;
      if (!sid || l.phase !== "playing" || l.question || l.world || l.pauseMenu || guardStateRef.current !== "playing") return;
      const inWorld = Boolean(GAMES[game].inWorldAnswers);
      if (!inWorld) freeze();
      sfx.open();
      const r = await openGameQuestion(sid, questionId);
      if (!r.ok) {
        setToast(r.error);
        unfreezeIfIdle();
        return;
      }
      activeAnchor.current = anchor;
      if (inWorld && SINGLE.includes(r.data.type)) {
        /* Answered by playing: the game keeps going, the answers go out into the world. */
        const choices = r.data.choices.slice(0, LETTERS.length).map((c, i) => ({ id: c.id, letter: LETTERS[i], label: c.label }));
        const triesLeft = Math.max(1, r.data.maxTries - r.data.triesUsed);
        setWorld({ q: r.data, anchor, feedback: null, triesLeft, busy: false });
        bridge.emit("question", { anchor, questionId, prompt: r.data.prompt, choices, triesLeft });
        return;
      }
      if (inWorld) freeze(); // matching / ordering: the pop-up, over a frozen game
      setQuestion(r.data);
    });
    /* Hit in the game: a heart goes. At 0 the run ends and what's answered is scored. */
    const offHurt = bridge.on("hurt", () => {
      if (live.current.phase !== "playing" || guardStateRef.current !== "playing") return;
      sfx.game("hurt");
      const n = livesRef.current;
      if (n === null || n <= 0) return;
      const left = n - 1;
      livesRef.current = left;
      setLives(left);
      if (left === 0) {
        setOutOfLives(true);
        setToast("Out of lives! Your answers so far are scored.");
        window.setTimeout(() => void finishRef.current(), 600);
      }
    });
    /* In-game sound effects (the mute button covers them). */
    const offSfx = bridge.on("sfx", ({ name }) => {
      if (live.current.phase === "playing" && guardStateRef.current === "playing") sfx.game(name);
    });
    /* A pick made in the world (or with keys 1–6): graded on the server. */
    const offAnswer = bridge.on("answer", ({ anchor, choiceId }) => void submitWorld(anchor, choiceId));
    const offReady = bridge.on("ready", () => {
      hasGameRef.current = true;
      if (sessionRef.current) bridge.emit("set-ready", { ready: true });
      const l = live.current;
      if (l.question || l.pauseMenu || guardStateRef.current === "fullscreen-lost" || guardStateRef.current === "interrupted") {
        freeze();
      }
    });
    /* Skill games: each decision is logged, and saved every so often so a
       reload or a lost tab still scores what was played. */
    const offLog = bridge.on("log", ({ entry }) => {
      if (live.current.phase !== "playing" || !sessionRef.current) return;
      if (typeof entry !== "string" || entry.length > 40) return;
      cliLog.current = [...cliLog.current, entry];
      if (/^\d{1,3}:/.test(entry)) setSkillDone((n) => n + 1);
      if (cliSaveTimer.current) window.clearTimeout(cliSaveTimer.current);
      cliSaveTimer.current = window.setTimeout(() => {
        const sid = sessionRef.current;
        if (sid && live.current.phase === "playing") void saveGameCliLog(sid, cliLog.current);
      }, 1200);
    });
    const offStatus = bridge.on("status", ({ text }) => setSceneStatus(text));
    const offProgress = bridge.on("progress", (p) => setSceneProgress(p));
    const offComplete = bridge.on("complete", () => {
      const l = live.current;
      if (l.phase !== "playing" || l.question || guardStateRef.current !== "playing") return;
      void finishRef.current();
    });
    return () => {
      offInteract();
      offLog();
      offAnswer();
      offHurt();
      offSfx();
      offReady();
      offStatus();
      offProgress();
      offComplete();
    };
  }, [bridge, freeze, unfreezeIfIdle]);

  /* P pauses (Esc belongs to the browser's fullscreen exit). */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "p" && e.key !== "P") return;
      if (terminal || skill?.typing) return; // P is a letter you type in the terminal; use the pause button
      const l = live.current;
      if (l.phase !== "playing" || l.question || guardStateRef.current !== "playing") return;
      setPauseMenu((open) => {
        if (open) {
          window.setTimeout(unfreezeIfIdle, 0);
          return false;
        }
        freeze();
        return true;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [freeze, unfreezeIfIdle, terminal, skill?.typing]);

  /* Timer display + time-up. */
  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(async () => {
      const tm = timer.current;
      if (tm.limitMs === null) {
        setRemainingMs(null);
        return;
      }
      const used = tm.usedAtSync + (tm.running ? performance.now() - tm.syncedAt : 0);
      const left = tm.limitMs - used;
      setRemainingMs(left);
      if (left <= 0 && tm.running && sessionRef.current) {
        tm.running = false;
        const r = await gameTimeUp(sessionRef.current, logArg());
        if (r.ok && r.data.finished) {
          freeze();
          setQuestion(null);
          setResult(r.data.result);
          setPhase("results");
          setToast("Time's up. Your answers so far were scored.");
        } else if (r.ok && !r.data.finished) {
          syncTimer(r.data.timing, true);
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [phase, freeze, syncTimer]);

  /* Background music: plays while the game runs, quieter while a question
     is open, paused with the game, gone on the results screen. */
  const [musicNudge, setMusicNudge] = useState(0);
  useEffect(() => {
    const on = () => setMusicNudge((n) => n + 1);
    window.addEventListener("nq:music-on", on);
    return () => window.removeEventListener("nq:music-on", on);
  }, []);
  useEffect(() => {
    const live = phase === "playing" && !pauseMenu && guard.state !== "fullscreen-lost" && guard.state !== "interrupted";
    if (live) {
      music.start(game);
      music.duck(Boolean(question || world));
    } else if (phase === "playing" || phase === "finishing") {
      music.pause();
    } else {
      music.stop();
    }
  }, [phase, pauseMenu, question, world, guard.state, game, musicNudge]);
  useEffect(() => () => music.stop(), []);

  /* Keep the guard's "paused" state in step with the timer. */
  useEffect(() => {
    if (guard.state === "fullscreen-lost" || guard.state === "interrupted") stopTimer();
  }, [guard.state, stopTimer]);

  /* ───────────── render ───────────── */

  const answered = terminal ? cliMet : skill ? skillDone : Object.keys(done).length;
  const paused = guard.state === "fullscreen-lost" || guard.state === "interrupted";
  const showGame = gameKey > 0 && phase !== "intro";

  return (
    <div className="absolute inset-0 overflow-hidden bg-[var(--color-void)]">
      {showGame && terminal && (
        <CliTerminal
          key={gameKey}
          objectives={term!.objectives}
          briefing={term!.briefing}
          topology={term!.topology}
          initialLog={cliStart}
          disabled={phase !== "playing" || paused || pauseMenu}
          onLog={(log) => {
            cliLog.current = log;
            /* Save every so often, so a reload or a lost tab still scores what was typed. */
            if (cliSaveTimer.current) window.clearTimeout(cliSaveTimer.current);
            cliSaveTimer.current = window.setTimeout(() => {
              const sid = sessionRef.current;
              if (sid && live.current.phase === "playing") void saveGameCliLog(sid, cliLog.current);
            }, 1500);
          }}
          onProgress={(met) => setCliMet(met)}
          onAllMet={() => {
            if (live.current.phase === "playing" && guardStateRef.current === "playing") void finishRef.current();
          }}
          onFinish={() => {
            if (phase !== "playing" || paused) return;
            void finish();
          }}
        />
      )}
      {showGame && !terminal && (
        <PhaserHost
          key={gameKey}
          load={GAME_MODULES[game]}
          bridge={bridge}
          config={boot}
          onGame={(g) => {
            gameRef.current = g;
            if (!g) hasGameRef.current = false;
          }}
          onError={setFatal}
        />
      )}

      {(phase === "playing" || phase === "armed" || phase === "starting") && showGame && (
        <>
          <Hud
            title={info.title}
            preview={preview}
            answered={answered}
            total={total}
            points={points}
            remainingMs={remainingMs}
            status={sceneStatus}
            progress={sceneProgress}
            required={endsWhen === "goal" || terminal ? total : Math.min(requiredCount, total)}
            terminal={Boolean(terminal)}
            unit={skill?.short}
            lives={lives}
            maxLives={maxLives}
            onFinish={() => {
              if (phase !== "playing" || question || paused) return;
              void finish();
            }}
            onPause={() => {
              if (phase !== "playing" || question || paused) return;
              freeze();
              setPauseMenu(true);
            }}
          />
          {touch && !terminal && (!skill || skill.touch) && <TouchControls bridge={bridge} disabled={Boolean(question) || pauseMenu || paused || phase !== "playing"} />}
        </>
      )}

      {phase === "armed" && <ArmedHint touch={touch} />}

      {phase === "intro" && (
        <IntroScreen
          info={{
            ...info,
            questionCount: skill ? total : info.questionCount,
            fullscreenSupported: guard.supported,
            lives: maxLives,
            howTo: HOW_TO[game],
            inWorld: Boolean(GAMES[game].inWorldAnswers),
          }}
          busy={busy}
          error={introError}
          onStart={() => void onStart()}
          onExit={() => void leave()}
          difficulty={diffOptions && difficulty ? { options: diffOptions, value: difficulty, onChange: pickDifficulty } : null}
        />
      )}

      {world && phase === "playing" && (
        <AnswerBanner question={world.q} feedback={world.feedback} triesLeft={world.triesLeft} busy={world.busy} />
      )}

      {question && phase === "playing" && (
        <QuestionOverlay
          key={question.questionId}
          question={question}
          disabled={paused}
          onAnswer={async (response) => {
            const sid = sessionRef.current;
            if (!sid) return null;
            const r = await answerGameQuestion(sid, question.questionId, response);
            if (!r.ok) {
              setToast(r.error);
              return null;
            }
            if (r.data.timeUp) {
              setQuestion(null);
              setResult(r.data.result);
              setPhase("results");
              setToast("Time's up. Your answers so far were scored.");
              return r.data;
            }
            setPoints((p) => p + (r.data.pointsAwarded ?? 0));
            return r.data;
          }}
          onDone={({ correct }) => {
            const anchor = activeAnchor.current;
            setQuestion(null);
            if (anchor && questionDone(anchor, correct)) return;
            window.setTimeout(unfreezeIfIdle, 0);
          }}
          onClose={() => {
            setQuestion(null);
            window.setTimeout(unfreezeIfIdle, 0);
          }}
        />
      )}

      {pauseMenu && phase === "playing" && !paused && (
        <PauseMenu
          unanswered={total - answered}
          timed={remainingMs !== null}
          onResume={() => {
            setPauseMenu(false);
            window.setTimeout(unfreezeIfIdle, 0);
          }}
          onSubmit={() => {
            setPauseMenu(false);
            void finish();
          }}
          onExit={() => void leave()}
        />
      )}

      {phase === "playing" && guard.state === "fullscreen-lost" && (
        <FullscreenOverlay onReturn={() => resumeAfterFullscreen(true)} error={overlayError} />
      )}
      {phase === "playing" && guard.state === "interrupted" && (
        <InterruptOverlay
          restartsLeft={restartsLeft}
          freeRestarts={freeRestarts}
          onRestart={restart}
          onExit={() => void leave()}
          error={overlayError}
        />
      )}

      {(phase === "starting" || phase === "finishing") && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(7,13,22,.6)]">
          <p className="rounded-full border border-[var(--color-line)] bg-[var(--color-surface)] px-5 py-2.5 text-sm" role="status">
            {phase === "starting" ? "Starting…" : "Scoring your answers…"}
          </p>
        </div>
      )}

      {phase === "results" && result && (
        <ResultsScreen terminal={Boolean(terminal)} skill={skill} outOfLives={outOfLives} title={info.title} result={result} busy={busy} onRetry={() => void retry()} onExit={() => void leave()} />
      )}

      {fatal && <ErrorScreen message={fatal} onExit={() => void leave()} />}

      {toast && (
        <div role="status" className="absolute inset-x-0 bottom-28 z-[60] flex justify-center px-4 sm:bottom-8">
          <p className="rounded-[12px] border border-[var(--color-line)] bg-[var(--color-surface)] px-4 py-2.5 text-sm shadow-xl nq-pop-in">{toast}</p>
        </div>
      )}
    </div>
  );
}
