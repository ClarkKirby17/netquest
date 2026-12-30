import Link from "next/link";
import { Check, Clock, Gamepad2, Lock, Play, RotateCcw, X } from "lucide-react";
import { Pill } from "@/components/ui";
import { GAMES } from "@/lib/game-assessments/games";

/* Plain, serializable data for the card (built on the server). */
export type ModuleGameCard = {
  assessmentId: number;
  game: string;
  gameName: string;
  title: string;
  description: string;
  instructions: string;
  passingScore: number;
  maxAttempts: number;
  attemptsUsed: number;
  attemptsLeft: number | null;
  bestPercent: number;
  questionCount: number;
  timeLimitSeconds: number | null;
  status: "locked" | "not_started" | "available" | "in_progress" | "interrupted" | "passed" | "failed" | "cooldown";
  retryAt: string | null;
  href: string;
  /* Every lesson in the module is complete. */
  unlocked: boolean;
};

const STATUS: Record<ModuleGameCard["status"], { label: string; tone: "signal" | "wire" | "warn" | "alert" | "muted" }> = {
  locked: { label: "Locked", tone: "muted" },
  not_started: { label: "Not started", tone: "wire" },
  available: { label: "Available", tone: "wire" },
  in_progress: { label: "In progress", tone: "warn" },
  interrupted: { label: "Interrupted", tone: "warn" },
  passed: { label: "Passed", tone: "signal" },
  failed: { label: "Failed", tone: "alert" },
  cooldown: { label: "Try again soon", tone: "muted" },
};

/* A module's game assessment (its final assessment): what it is, where
   the student stands, and the Play button. No hooks, so it renders anywhere. */
export default function GameAssessmentCard({ game }: { game: ModuleGameCard }) {
  const s = STATUS[game.status];
  const canPlay =
    game.status === "not_started" ||
    game.status === "available" ||
    game.status === "in_progress" ||
    game.status === "interrupted" ||
    (game.status === "passed" && (game.attemptsLeft === null || game.attemptsLeft > 0));

  const playLabel =
    game.status === "in_progress" || game.status === "interrupted"
      ? "Continue game"
      : game.status === "passed"
        ? "Play again"
        : game.attemptsUsed > 0
          ? "Try again"
          : "Play game";

  return (
    <div className="overflow-hidden rounded-[16px] border border-[var(--color-line)] bg-[var(--color-surface)]">
      <div className="flex flex-col sm:flex-row">
        {/* thumbnail */}
        <div className="nq-game-thumb relative flex h-28 shrink-0 items-center justify-center sm:h-auto sm:w-40" aria-hidden>
          <Gamepad2 size={34} className="text-[var(--color-signal)]" />
          <span className="absolute bottom-2 left-0 right-0 text-center font-[family-name:var(--font-mono-src)] text-[.62rem] uppercase tracking-[.14em] text-[var(--color-muted)]">
            {game.gameName}
          </span>
        </div>

        <div className="min-w-0 flex-1 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="nq-eyebrow">module game assessment</span>
            <Pill tone={s.tone}>
              {game.status === "passed" ? <Check size={11} aria-hidden /> : game.status === "failed" ? <X size={11} aria-hidden /> : game.status === "locked" ? <Lock size={11} aria-hidden /> : null}
              {s.label}
            </Pill>
          </div>
          <h3 className="mt-2 font-[family-name:var(--font-display-src)] text-lg font-bold">{game.title}</h3>
          {game.description && <p className="mt-1 text-sm text-[var(--color-muted)]">{game.description}</p>}

          <p className="mt-3 font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">
            {game.questionCount} {game.game === "net-cli" ? "objectives" : (GAMES as Record<string, { skill?: { noun: string } } | undefined>)[game.game]?.skill?.noun ?? "questions"} · pass at {game.passingScore}%
            {game.attemptsUsed > 0 && ` · best ${game.bestPercent}%`}
            {` · ${game.maxAttempts === 0 ? `attempts used ${game.attemptsUsed}` : `attempt ${Math.min(game.attemptsUsed, game.maxAttempts)} of ${game.maxAttempts}`}`}
            {game.timeLimitSeconds ? ` · ${Math.round(game.timeLimitSeconds / 60)} min` : ""}
          </p>

          {game.instructions && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-[var(--color-muted)] hover:text-[var(--color-text)]">Instructions</summary>
              <p className="mt-2 whitespace-pre-line">{game.instructions}</p>
            </details>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {canPlay ? (
              <Link href={game.href} className="btn btn-primary">
                {game.status === "passed" || game.attemptsUsed > 0 ? <RotateCcw size={16} /> : <Play size={16} />} {playLabel}
              </Link>
            ) : (
              <span className="text-sm text-[var(--color-muted)]">
                {game.status === "locked" && "Finish every lesson in this module to unlock the game."}
                {game.status === "failed" && "No attempts left. Ask your instructor if you need another try."}
                {game.status === "cooldown" && (
                  <>
                    <Clock size={13} className="mr-1 inline" aria-hidden />
                    Available again at{" "}
                    {game.retryAt ? new Date(game.retryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "soon"}.
                  </>
                )}
              </span>
            )}
            {game.status !== "passed" && game.unlocked && (
              <span className="text-xs text-[var(--color-muted)]">Pass it to complete this module.</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
