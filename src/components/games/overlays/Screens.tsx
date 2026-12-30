"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Clock, Gamepad2, Heart, Keyboard, Loader2, LogOut, Music, Pause, Play, RotateCcw, Send, Smartphone, Volume2, VolumeX, X } from "lucide-react";
import { isMuted, setMuted } from "../sfx";
import type { HowTo } from "../howto";
import { isMusicOn, setMusicOn } from "../music";
import type { GameResult } from "@/lib/game-assessments/engine";
import { OverlayCard } from "./FocusOverlays";

export type GameInfoProps = {
  title: string;
  gameName: string;
  description: string;
  instructions: string;
  passingScore: number;
  questionCount: number;
  maxAttempts: number;
  attemptsUsed: number;
  timeLimitSeconds: number | null;
  requireFullscreen: boolean;
  fullscreenSupported: boolean;
  preview: boolean;
  /* Arcade games: leaderboard points instead of a pass mark. */
  arcade?: { pointsPerRun: number; scoringRunsLeft: number; dailyLimit: number } | null;
  /* Module games and final tasks: most points (earned as the score's percent, once passed). */
  maxPoints?: number | null;
  /* Text of the button that leaves the game. */
  exitLabel?: string;
  /* Net CLI: a terminal with objectives instead of a world with questions. */
  terminal?: boolean;
  /* Skill games: no questions; scored on what's named here ("frames"). */
  skill?: { noun: string; short: string; touch?: boolean } | null;
  /* Arcade lives for this run (null: none). */
  lives?: number | null;
  /* This game's controls card. */
  howTo?: HowTo | null;
  /* Most answers are picked inside the game (it keeps running). */
  inWorld?: boolean;
};

/* ─────────────────────────── intro ─────────────────────────── */

/** The game's controls: key chips, touch, how to answer, a tip. */
function HowToCard({ howTo }: { howTo: HowTo }) {
  return (
    <div className="mt-6 rounded-[12px] border border-[var(--color-line)] p-4 text-sm">
      <p className="mb-3 flex items-center gap-2 font-semibold"><Keyboard size={15} aria-hidden /> How to play</p>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
        {howTo.keys.map(([k, what]) => (
          <div key={k} className="contents">
            <dt>
              <kbd className="inline-block whitespace-nowrap rounded-[6px] border border-[var(--color-line)] border-b-2 bg-[var(--color-surface)] px-2 py-0.5 font-[family-name:var(--font-mono-src)] text-xs">
                {k}
              </kbd>
            </dt>
            <dd className="text-[var(--color-muted)]">{what}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 flex gap-2 text-[var(--color-muted)]">
        <Smartphone size={15} className="mt-0.5 shrink-0" aria-hidden />
        <span>{howTo.touch}</span>
      </p>
      <p className="mt-3 rounded-[10px] border border-[rgba(0,201,255,.3)] bg-[rgba(0,201,255,.06)] px-3 py-2">
        <span className="font-semibold text-[var(--color-wire)]">Answering: </span>
        {howTo.answer}
      </p>
      {howTo.tip && <p className="mt-2 text-xs text-[var(--color-muted)]">Tip: {howTo.tip}</p>}
    </div>
  );
}

export function IntroScreen({
  info,
  busy,
  error,
  onStart,
  onExit,
  difficulty,
}: {
  info: GameInfoProps;
  busy: boolean;
  error?: string | null;
  onStart: () => void;
  onExit: () => void;
  /* The player picks the difficulty here (the admin's setting is the default). */
  difficulty?: { options: readonly { value: string; label: string }[]; value: string; onChange: (v: string) => void } | null;
}) {
  const attemptsText =
    info.maxAttempts === 0
      ? "Unlimited attempts"
      : `Attempt ${Math.min(info.attemptsUsed + 1, info.maxAttempts)} of ${info.maxAttempts}`;
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-[var(--color-void)] nq-fade-in">
      <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center px-5 py-10">
        <p className="nq-eyebrow">{info.preview ? "admin preview · not counted" : info.gameName}</p>
        <h1 className="mt-3 font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight sm:text-4xl">{info.title}</h1>
        {info.description && <p className="mt-2 text-[var(--color-muted)]">{info.description}</p>}

        <div className="mt-6 flex flex-wrap gap-2 font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">
          <span className="rounded-full border border-[var(--color-line)] px-3 py-1">{info.questionCount} {info.terminal ? "objectives" : info.skill ? info.skill.noun : "questions"}</span>
          {info.arcade ? (
            <>
              <span className="rounded-full border border-[rgba(0,245,160,.35)] px-3 py-1 text-[var(--color-signal)]">
                Up to {info.arcade.pointsPerRun} points
              </span>
              {!info.preview && (
                <span className="rounded-full border border-[var(--color-line)] px-3 py-1">
                  {info.arcade.scoringRunsLeft > 0
                    ? `${info.arcade.scoringRunsLeft} of ${info.arcade.dailyLimit} point runs left today`
                    : "Practice run: today's points are used up"}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="rounded-full border border-[var(--color-line)] px-3 py-1">Pass at {info.passingScore}%</span>
              {info.maxPoints ? (
                <span className="rounded-full border border-[rgba(0,245,160,.35)] px-3 py-1 text-[var(--color-signal)]">
                  Up to {info.maxPoints} points (your score&apos;s %, once you pass)
                </span>
              ) : null}
              <span className="rounded-full border border-[var(--color-line)] px-3 py-1">{info.preview ? "Preview" : attemptsText}</span>
            </>
          )}
          {info.lives ? (
            <span className="rounded-full border border-[rgba(255,77,109,.35)] px-3 py-1 text-[#ffc2cd]">
              <Heart size={11} className="mr-1 inline" fill="currentColor" aria-hidden />
              {info.lives} lives: the run ends when they&apos;re gone
            </span>
          ) : null}
          <span className="rounded-full border border-[var(--color-line)] px-3 py-1">
            <Clock size={11} className="mr-1 inline" aria-hidden />
            {info.timeLimitSeconds ? `${Math.round(info.timeLimitSeconds / 60)} min` : "No time limit"}
          </span>
        </div>

        {info.instructions && (
          <div className="mt-6 whitespace-pre-line rounded-[12px] border border-[var(--color-line)] bg-[var(--color-surface)] p-4 text-sm leading-relaxed">
            {info.instructions}
          </div>
        )}

        {info.howTo && !info.terminal ? (
          <HowToCard howTo={info.howTo} />
        ) : info.terminal ? (
          <div className="mt-6 rounded-[12px] border border-[var(--color-line)] p-4 text-sm">
            <p className="mb-2 flex items-center gap-2 font-semibold"><Keyboard size={15} aria-hidden /> Terminal</p>
            <p className="text-[var(--color-muted)]">
              Type commands and press Enter. Commands abbreviate (<code>conf t</code> works), <code>?</code> lists them,
              and the up arrow repeats earlier ones. Objectives tick off as soon as the device config matches.
            </p>
          </div>
        ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-[12px] border border-[var(--color-line)] p-4 text-sm">
            <p className="mb-2 flex items-center gap-2 font-semibold"><Keyboard size={15} aria-hidden /> Keyboard</p>
            <p className="text-[var(--color-muted)]">Move with WASD or the arrow keys. Press E or Space near an object to answer. P pauses.</p>
          </div>
          <div className="rounded-[12px] border border-[var(--color-line)] p-4 text-sm">
            <p className="mb-2 flex items-center gap-2 font-semibold"><Smartphone size={15} aria-hidden /> Touch</p>
            <p className="text-[var(--color-muted)]">Drag the joystick to move. Tap Interact near an object.</p>
          </div>
        </div>
        )}

        <ul className="mt-6 space-y-1.5 text-sm text-[var(--color-muted)]">
          {info.terminal ? (
            <li>• Your score is the share of objectives your configuration meets when you finish. Mistyped commands never cost points.</li>
          ) : info.skill ? (
            <li>• No questions: your score is the share of {info.skill.noun} you handle correctly. Each one has its own timer; letting it run out counts as a miss.</li>
          ) : (
            <>
              <li>• Your score comes from your answers. Moving around never costs you points.</li>
              {info.inWorld ? (
                <li>• Most questions are answered inside the game while it keeps going. Keys 1–6 also pick an answer. Matching and ordering questions pause the game.</li>
              ) : (
                <li>• The game freezes while a question is open. Take your time.</li>
              )}
            </>
          )}
          {info.requireFullscreen && info.fullscreenSupported && (
            <li>• The game plays in full screen. Leaving full screen pauses it; switching tabs or apps means restarting.</li>
          )}
          {info.requireFullscreen && !info.fullscreenSupported && (
            <li>• Your browser can&apos;t go full screen, so focus mode is used: switching tabs or apps means restarting.</li>
          )}
        </ul>

        {difficulty && (
          <fieldset className="mt-7">
            <legend className="text-sm font-semibold">Difficulty</legend>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">Changes the game world (speed, enemies, obstacles), never the pass mark or your points.</p>
            <div role="radiogroup" aria-label="Difficulty" className="mt-3 grid grid-cols-3 gap-2 sm:max-w-md">
              {difficulty.options.map((o) => {
                const on = o.value === difficulty.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => difficulty.onChange(o.value)}
                    className={
                      "rounded-[10px] border px-3 py-2.5 text-sm font-semibold transition-colors " +
                      (on
                        ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)] text-[var(--color-signal)]"
                        : "border-[var(--color-line)] text-[var(--color-muted)] hover:border-[var(--color-muted)] hover:text-[var(--color-text)]")
                    }
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {error && <p role="alert" className="mt-5 rounded-[10px] border border-[rgba(255,77,109,.35)] bg-[rgba(255,77,109,.08)] px-4 py-3 text-sm text-[var(--color-alert)]">{error}</p>}

        <div className="mt-8 flex flex-wrap gap-3">
          <button autoFocus onClick={onStart} disabled={busy} className="btn btn-primary px-6 disabled:opacity-70">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Start game
          </button>
          <button onClick={onExit} className="btn btn-ghost">{info.exitLabel ?? (info.arcade ? "Back to arcade games" : "Back to module")}</button>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── armed (Quick Mission) ───────────────────────── */

/** After the Quick Mission countdown: the world is visible; the first move starts it. */
export function ArmedHint({ touch }: { touch: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-24 z-30 flex justify-center px-4 sm:bottom-10">
      <p className="rounded-full border border-[rgba(0,245,160,.4)] bg-[rgba(7,13,22,.85)] px-5 py-2.5 text-center text-sm font-medium text-[var(--color-signal)] nq-pulse">
        {touch ? "Touch the screen to start" : "Press any key to start"}
      </p>
    </div>
  );
}

/* ─────────────────────────── HUD ─────────────────────────── */

export function Hud({
  title,
  preview,
  answered,
  total,
  points,
  remainingMs,
  status,
  progress,
  required,
  onPause,
  onFinish,
  terminal = false,
  unit,
  lives = null,
  maxLives = null,
}: {
  terminal?: boolean;
  /* Skill games: what the counter counts ("FRAMES"); no points shown. */
  unit?: string;
  /* Arcade lives: hearts left and the most there can be (null: no lives). */
  lives?: number | null;
  maxLives?: number | null;
  title: string;
  preview: boolean;
  answered: number;
  total: number;
  points: number;
  remainingMs: number | null;
  /* Game-specific line from the scene (lives, keys, network health…). */
  status?: string | null;
  /* Meter under the HUD, e.g. "Next stop 420 m". */
  progress?: { value: number; label: string } | null;
  /* Answers needed before the student may finish early (= total when all are required). */
  required: number;
  onPause: () => void;
  onFinish: () => void;
}) {
  const mm = remainingMs !== null ? Math.max(0, Math.floor(remainingMs / 60000)) : 0;
  const ss = remainingMs !== null ? Math.max(0, Math.floor((remainingMs % 60000) / 1000)) : 0;
  const low = remainingMs !== null && remainingMs < 60_000;
  return (
    <>
    {progress && (
      <div className="pointer-events-none absolute inset-x-0 top-16 z-20 flex justify-center px-4 sm:top-[4.5rem]">
        <div
          className="w-full max-w-md rounded-[12px] border border-[var(--color-line)] bg-[rgba(7,13,22,.82)] px-3 py-2 backdrop-blur-sm"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.value * 100)}
          aria-label={progress.label}
        >
          <div className="mb-1 flex justify-between font-[family-name:var(--font-mono-src)] text-[.68rem] text-[var(--color-muted)]">
            <span>{progress.label}</span>
            <span className="text-[var(--color-signal)]">{Math.round(progress.value * 100)}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.08)]">
            <div className="h-full rounded-full bg-[var(--color-signal)] transition-[width] duration-300" style={{ width: `${progress.value * 100}%` }} />
          </div>
        </div>
      </div>
    )}
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
      <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-[12px] border border-[var(--color-line)] bg-[rgba(7,13,22,.82)] px-3 py-2 backdrop-blur-sm">
        <Gamepad2 size={15} className="shrink-0 text-[var(--color-signal)]" aria-hidden />
        <span className="truncate text-sm font-semibold">{title}</span>
        {preview && <span className="shrink-0 rounded bg-[rgba(255,184,77,.15)] px-1.5 py-0.5 font-[family-name:var(--font-mono-src)] text-[.62rem] uppercase text-[var(--color-warn)]">preview</span>}
      </div>
      <div className="pointer-events-auto flex items-center gap-2">
        <div className="rounded-[12px] border border-[var(--color-line)] bg-[rgba(7,13,22,.82)] px-3 py-2 font-[family-name:var(--font-mono-src)] text-xs backdrop-blur-sm" aria-live="polite">
          {lives !== null && maxLives !== null && <Hearts lives={lives} max={maxLives} />}
          <span className="text-[var(--color-muted)]">{unit ? `${unit} ` : terminal ? "OBJ " : "Q "}</span>{answered}/{total}
          {required < total && <span className="text-[var(--color-muted)]"> (need {required})</span>}
          {status && <span className="ml-3">{status}</span>}
          {!terminal && !unit && (
            <>
              <span className="ml-3 text-[var(--color-muted)]">PTS </span>{points}
            </>
          )}
          {remainingMs !== null && (
            <span className={"ml-3 " + (low ? "text-[var(--color-alert)]" : "")}>
              <Clock size={11} className="mr-1 inline" aria-hidden />
              {mm}:{String(ss).padStart(2, "0")}
            </span>
          )}
        </div>
        {required < total && answered >= required && answered < total && (
          <button
            onClick={onFinish}
            className="h-9 rounded-[10px] border border-[rgba(0,245,160,.5)] bg-[var(--color-signal-soft)] px-3 text-xs font-semibold text-[var(--color-signal)] nq-pop-in"
          >
            Finish
          </button>
        )}
        <MusicButton />
        <MuteButton />
        <button
          onClick={onPause}
          className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--color-line)] bg-[rgba(7,13,22,.82)] text-[var(--color-text)] backdrop-blur-sm hover:border-[var(--color-muted)]"
          aria-label="Pause"
        >
          <Pause size={16} />
        </button>
      </div>
    </div>
    </>
  );
}

/** Heart meter for arcade lives. The heart just lost pops. */
function Hearts({ lives, max }: { lives: number; max: number }) {
  return (
    <span className="mr-3 inline-flex items-center gap-0.5 align-[-2px]" role="img" aria-label={`Lives: ${lives} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <Heart
          key={i}
          size={14}
          aria-hidden
          className={i < lives ? "text-[var(--color-alert)]" : "text-[#3d4f6b] nq-pop-in"}
          fill={i < lives ? "currentColor" : "none"}
        />
      ))}
    </span>
  );
}

/** Background music on/off (remembered per browser). The game turns it back on by itself. */
function MusicButton() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      setOn(localStorage.getItem("nq:music-off") !== "1");
    } catch {
      /* storage unavailable */
    }
  }, []);
  return (
    <button
      onClick={() => {
        setMusicOn(!on);
        setOn(!on);
        if (!on) window.dispatchEvent(new Event("nq:music-on"));
      }}
      aria-pressed={on}
      aria-label={on ? "Turn music off" : "Turn music on"}
      title={on ? "Music on" : "Music off"}
      className={
        "relative flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--color-line)] bg-[rgba(7,13,22,.82)] backdrop-blur-sm hover:border-[var(--color-muted)] " +
        (on ? "text-[var(--color-text)]" : "text-[var(--color-faint)]")
      }
    >
      <Music size={16} aria-hidden />
      {!on && <span aria-hidden className="absolute h-[2px] w-5 rotate-45 rounded bg-current" />}
    </button>
  );
}

function MuteButton() {
  const [muted, setM] = useState(false);
  useEffect(() => setM(isMuted()), []);
  return (
    <button
      onClick={() => {
        setMuted(!muted);
        setM(!muted);
        if (muted) window.dispatchEvent(new Event("nq:music-on")); // unmuted: let the music come back
      }}
      aria-pressed={muted}
      aria-label={muted ? "Turn sound on" : "Mute sound"}
      className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--color-line)] bg-[rgba(7,13,22,.82)] text-[var(--color-text)] backdrop-blur-sm hover:border-[var(--color-muted)]"
    >
      {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
    </button>
  );
}

/* ─────────────────────────── pause menu ─────────────────────────── */

export function PauseMenu({
  unanswered,
  timed,
  onResume,
  onSubmit,
  onExit,
}: {
  unanswered: number;
  timed: boolean;
  onResume: () => void;
  onSubmit: () => void;
  onExit: () => void;
}) {
  return (
    <OverlayCard labelledBy="pause-title">
      <h2 id="pause-title" className="font-[family-name:var(--font-display-src)] text-2xl font-bold">Paused</h2>
      {timed && <p className="mt-2 text-sm text-[var(--color-warn)]">The time limit keeps running while you&apos;re on this menu.</p>}
      <div className="mt-6 space-y-2">
        <button autoFocus onClick={onResume} className="btn btn-primary w-full justify-center"><Play size={16} /> Resume</button>
        <button onClick={onSubmit} className="btn btn-ghost w-full justify-center">
          <Send size={16} /> Submit now{unanswered > 0 ? ` (${unanswered} unanswered score 0)` : ""}
        </button>
        <button onClick={onExit} className="btn btn-ghost w-full justify-center">
          <LogOut size={16} /> Exit to module
        </button>
      </div>
      <p className="mt-3 text-xs text-[var(--color-muted)]">Exiting keeps this attempt open. You&apos;ll continue where you left off.</p>
    </OverlayCard>
  );
}

/* ─────────────────────────── motivation ─────────────────────────── */

/* Feedback that matches how it went: celebrates a pass, keeps a near
   miss close, and turns a low score into a clear next step. */
function motivation(r: GameResult): { headline: string; lines: string[] } {
  const gap = r.passingScore - r.percent;
  const pick = (xs: string[]) => xs[(r.attemptNumber + r.score) % xs.length];

  if (r.passed && r.percent === 100) {
    return {
      headline: pick(["Flawless!", "Perfect score!", "100%, no packet dropped!"]),
      lines: [pick([
        "Every answer right. You know this module inside out.",
        "Not a single wrong turn. That's network-engineer level.",
      ])],
    };
  }
  if (r.passed && r.attemptNumber > 1) {
    return {
      headline: pick(["Persistence pays off!", "You came back and nailed it!", "Comeback complete!"]),
      lines: ["You learned from the last attempt and it shows. That's exactly how real troubleshooting works."],
    };
  }
  if (r.passed && r.percent >= 90) {
    return {
      headline: pick(["Outstanding!", "Excellent work!", "Top-tier routing!"]),
      lines: [pick(["You clearly understand this module.", "Only a detail or two away from perfect."])],
    };
  }
  if (r.passed) {
    return {
      headline: pick(["Mission accomplished!", "You passed!", "Module cleared!"]),
      lines: [pick([
        "Solid work. Skim the explanations you missed to lock it in.",
        "You've got the essentials. A quick review will make it stick.",
      ])],
    };
  }
  if (gap <= 10) {
    return {
      headline: pick(["So close!", "Almost there!", "Just a few packets short!"]),
      lines: [
        `Only ${gap}% away from the pass mark.`,
        r.canRetry ? "One more run and you've got it." : "Review the lessons once more. You're nearly there.",
      ],
    };
  }
  if (!r.canRetry && !r.retryAt) {
    return {
      headline: "Don't stop here",
      lines: [
        "Every network engineer has failed a lab. Go back through the lessons, then talk to your instructor about another try.",
      ],
    };
  }
  return {
    headline: pick(["Every expert started here", "Reboot and try again", "Good first run"]),
    lines: [
      "Go back through the lessons, focus on the questions that tripped you up, and come back stronger.",
      `You need ${r.passingScore}% to pass. You can do this.`,
    ],
  };
}

/* ─────────────────────────── results ─────────────────────────── */

export function ResultsScreen({
  title,
  result,
  busy,
  onRetry,
  onExit,
  terminal = false,
  skill = null,
  outOfLives = false,
}: {
  terminal?: boolean;
  skill?: { noun: string; short: string; touch?: boolean } | null;
  outOfLives?: boolean;
  title: string;
  result: GameResult;
  busy: boolean;
  onRetry: () => void;
  onExit: () => void;
}) {
  const passed = result.passed;
  const m = useMemo(() => motivation(result), [result]);
  return (
    <div className="absolute inset-0 z-50 overflow-y-auto bg-[var(--color-void)] nq-fade-in">
      <div className="mx-auto flex min-h-full max-w-xl flex-col justify-center px-5 py-10 text-center">
        <p className="nq-eyebrow">{result.isPreview ? "preview result · not recorded" : `attempt ${result.attemptNumber}`}</p>
        <span
          className={
            "mx-auto mt-5 flex h-16 w-16 items-center justify-center rounded-full nq-pop-in " +
            (passed ? "bg-[var(--color-signal-soft)] text-[var(--color-signal)]" : "bg-[rgba(255,184,77,.12)] text-[var(--color-warn)]")
          }
        >
          {passed ? <Check size={30} aria-hidden /> : <X size={30} aria-hidden />}
        </span>
        <p className={"mt-4 font-[family-name:var(--font-mono-src)] text-xs uppercase tracking-[.2em] " + (passed ? "text-[var(--color-signal)]" : "text-[var(--color-warn)]")}>
          {passed ? "Passed" : "Not passed yet"}
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display-src)] text-3xl font-bold nq-pop-in">{m.headline}</h1>
        <div className="mx-auto mt-2 max-w-md space-y-1 text-[var(--color-muted)]">
          {m.lines.map((l) => <p key={l}>{l}</p>)}
        </div>
        <p className="mt-2 text-xs text-[var(--color-faint)]">{title}</p>

        <div className="mt-6 font-[family-name:var(--font-display-src)] text-6xl font-bold nq-count-up">{result.percent}%</div>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {result.score} of {result.maxScore} {terminal ? "objectives" : skill ? `${skill.noun} right` : "points"} · pass mark {result.passingScore}%
          {result.status === "expired" && " · time ran out"}
          {outOfLives && " · out of lives"}
        </p>

        {skill ? (
        <dl className="mt-6 grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Right</dt>
            <dd className="mt-1 text-xl font-bold text-[var(--color-signal)]">{result.correct}</dd>
          </div>
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Wrong</dt>
            <dd className="mt-1 text-xl font-bold text-[var(--color-warn)]">{result.incorrect}</dd>
          </div>
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Missed</dt>
            <dd className="mt-1 text-xl font-bold">{result.unanswered}</dd>
          </div>
        </dl>
        ) : terminal ? (
        <dl className="mt-6 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Objectives met</dt>
            <dd className="mt-1 text-xl font-bold text-[var(--color-signal)]">{result.correct}</dd>
          </div>
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Not met</dt>
            <dd className="mt-1 text-xl font-bold text-[var(--color-warn)]">{result.unanswered}</dd>
          </div>
        </dl>
        ) : (
        <>
        <dl className="mt-6 grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Correct</dt>
            <dd className="mt-1 text-xl font-bold text-[var(--color-signal)]">{result.correct}</dd>
          </div>
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Incorrect</dt>
            <dd className="mt-1 text-xl font-bold text-[var(--color-warn)]">{result.incorrect}</dd>
          </div>
          <div className="rounded-[12px] border border-[var(--color-line)] p-3">
            <dt className="text-[var(--color-muted)]">Questions</dt>
            <dd className="mt-1 text-xl font-bold">{result.total}</dd>
          </div>
        </dl>
        {result.unanswered > 0 && (
          <p className="mt-2 text-xs text-[var(--color-muted)]">{result.unanswered} not answered (0 points).</p>
        )}
        </>
        )}

        {result.arcade && (
          <div className="nq-pop-in mx-auto mt-5 max-w-xs rounded-[12px] border border-[rgba(0,201,255,.35)] bg-[var(--color-wire-soft)] px-4 py-3 text-sm">
            {result.arcade.pointsEarned > 0 ? (
              <>
                <div className="font-[family-name:var(--font-display-src)] text-2xl font-bold text-[var(--color-wire)]">
                  +{result.arcade.pointsEarned} points
                </div>
                <div className="mt-0.5 text-[var(--color-muted)]">
                  {result.arcade.scoringRunsLeft > 0
                    ? `${result.arcade.scoringRunsLeft} point run${result.arcade.scoringRunsLeft === 1 ? "" : "s"} left today for this game.`
                    : "That was today's last point run for this game."}
                </div>
              </>
            ) : result.arcade.capped ? (
              <div className="text-[var(--color-muted)]">
                Practice run. You&apos;ve used today&apos;s {result.arcade.dailyLimit} point runs for this game; come back tomorrow for more points.
              </div>
            ) : (
              <div className="text-[var(--color-muted)]">
                No points this run. {terminal ? "Meet more objectives to score." : skill ? `Handle more ${skill.noun} correctly to score.` : "Answer more questions correctly to score."}
              </div>
            )}
          </div>
        )}

        {result.points && !result.isPreview && (
          <div className="nq-pop-in mx-auto mt-5 max-w-xs rounded-[12px] border border-[rgba(0,201,255,.35)] bg-[var(--color-wire-soft)] px-4 py-3 text-sm">
            {result.points.earned > 0 ? (
              <div className="font-[family-name:var(--font-display-src)] text-2xl font-bold text-[var(--color-wire)]">
                +{result.points.earned} points
              </div>
            ) : (
              <div className="text-[var(--color-muted)]">
                {passed ? "No new points: your best score on this game already counts." : `No points: reach ${result.passingScore}% to earn points.`}
              </div>
            )}
            <div className="mt-0.5 text-[var(--color-muted)]">
              {result.points.total} of {result.points.max} points earned on this game (best score counts).
            </div>
          </div>
        )}

        {result.xp && (
          <div className="nq-pop-in mx-auto mt-5 max-w-xs rounded-[12px] border border-[rgba(0,245,160,.3)] bg-[var(--color-signal-soft)] px-4 py-3 text-left text-sm">
            <div className="flex justify-between"><span>Pass reward</span><span>+{result.xp.base} XP</span></div>
            {result.xp.bonuses.map((b) => (
              <div key={b.label} className="flex justify-between text-[var(--color-signal)]">
                <span>{b.label}</span><span>+{b.xp} XP</span>
              </div>
            ))}
            <div className="mt-1.5 flex justify-between border-t border-[rgba(0,245,160,.25)] pt-1.5 font-bold">
              <span>Total</span><span>+{result.xp.total} XP</span>
            </div>
          </div>
        )}

        {!result.isPreview && (
          <p className="mt-4 text-sm text-[var(--color-muted)]">
            {result.attemptsLeft === null
              ? "Unlimited attempts."
              : `${result.attemptsLeft} attempt${result.attemptsLeft === 1 ? "" : "s"} left.`}
            {result.moduleCompleted && passed && " Module complete, and the next module is unlocked!"}
          </p>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {result.canRetry && !result.retryAt && (
            <button onClick={onRetry} disabled={busy} className={(passed ? "btn btn-ghost" : "btn btn-primary") + " disabled:opacity-70"}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />} {passed ? "Play again" : "Retry"}
            </button>
          )}
          <button autoFocus onClick={onExit} className={passed || !result.canRetry ? "btn btn-primary" : "btn btn-ghost"}>
            {result.finalTask ? "Return to the final assessment" : result.kind === "arcade" ? "Return to arcade games" : "Return to module"}
          </button>
        </div>
        {result.retryAt && (
          <p className="mt-3 text-xs text-[var(--color-muted)]">
            You can try again at {new Date(result.retryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
          </p>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── blocked / error ─────────────────────────── */

export function ErrorScreen({ message, onExit }: { message: string; onExit: () => void }) {
  return (
    <OverlayCard labelledBy="err-title" tone="alert">
      <h2 id="err-title" className="font-[family-name:var(--font-display-src)] text-xl font-bold">Can&apos;t continue</h2>
      <p className="mt-2 text-[var(--color-muted)]">{message}</p>
      <button autoFocus onClick={onExit} className="btn btn-primary mt-6 w-full justify-center">Back to module</button>
    </OverlayCard>
  );
}
