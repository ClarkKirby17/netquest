"use client";

import { useState } from "react";
import { Loader2, Maximize, RotateCcw } from "lucide-react";

/* The same look for every game: a dimmed screen with one card. */
export function OverlayCard({
  children,
  labelledBy,
  tone = "default",
}: {
  children: React.ReactNode;
  labelledBy: string;
  tone?: "default" | "warn" | "alert";
}) {
  const border =
    tone === "alert"
      ? "border-[rgba(255,77,109,.4)]"
      : tone === "warn"
        ? "border-[rgba(255,184,77,.4)]"
        : "border-[var(--color-line)]";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      className="absolute inset-0 z-50 flex items-center justify-center bg-[rgba(7,13,22,.86)] p-4 backdrop-blur-sm nq-fade-in"
    >
      <div className={`w-full max-w-md rounded-[16px] border ${border} bg-[var(--color-surface)] p-6 text-center shadow-2xl nq-pop-in sm:p-8`}>
        {children}
      </div>
    </div>
  );
}

/** Shown after leaving fullscreen. The session resumes once fullscreen is back. */
export function FullscreenOverlay({
  onReturn,
  error,
}: {
  onReturn: () => Promise<void>;
  error?: string | null;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <OverlayCard labelledBy="fs-title" tone="warn">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(255,184,77,.12)] text-[var(--color-warn)]">
        <Maximize size={22} aria-hidden />
      </span>
      <h2 id="fs-title" className="font-[family-name:var(--font-display-src)] text-2xl font-bold">
        Please play in full screen
      </h2>
      <p className="mt-2 text-[var(--color-muted)]">
        Your game is no longer in fullscreen mode. Return to fullscreen to continue your assessment.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--color-alert)]">{error}</p>}
      <button
        autoFocus
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onReturn();
          } finally {
            setBusy(false);
          }
        }}
        className="btn btn-primary mt-6 w-full justify-center disabled:opacity-70"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Maximize size={16} />} Return to Game
      </button>
      <p className="mt-3 text-xs text-[var(--color-muted)]">The game and its timer are paused.</p>
    </OverlayCard>
  );
}

/** Shown after a tab / app switch. Restarting needs a confirmation. */
export function InterruptOverlay({
  restartsLeft,
  freeRestarts,
  onRestart,
  onExit,
  error,
}: {
  /* null = unlimited (preview) */
  restartsLeft: number | null;
  freeRestarts: number;
  onRestart: () => Promise<void>;
  onExit: () => void;
  error?: string | null;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const consequence =
    restartsLeft === null
      ? "Preview restarts are unlimited."
      : restartsLeft > 0
        ? `This restart won't use up an attempt (${restartsLeft} free restart${restartsLeft === 1 ? "" : "s"} left).`
        : freeRestarts > 0
          ? "You've used your free restarts. Restarting ends this attempt, scored on what you've answered, and starts a new one if you have attempts left."
          : "Restarting ends this attempt, scored on what you've answered, and starts a new one if you have attempts left.";

  return (
    <OverlayCard labelledBy="int-title" tone="alert">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(255,77,109,.12)] text-[var(--color-alert)]">
        <RotateCcw size={22} aria-hidden />
      </span>
      <h2 id="int-title" className="font-[family-name:var(--font-display-src)] text-2xl font-bold">
        Please try again
      </h2>
      <p className="mt-2 text-[var(--color-muted)]">
        Your game session was interrupted. Restart the game to continue your assessment.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--color-alert)]">{error}</p>}

      {!confirming ? (
        <div className="mt-6 space-y-2">
          <button autoFocus onClick={() => setConfirming(true)} className="btn btn-primary w-full justify-center">
            <RotateCcw size={16} /> Restart Game
          </button>
          <button onClick={onExit} className="btn btn-ghost w-full justify-center">Back to module</button>
        </div>
      ) : (
        <div className="mt-6 rounded-[12px] border border-[var(--color-line)] p-4 text-left">
          <p className="text-sm font-semibold">Restart the game?</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            The game starts over from the beginning. {consequence}
          </p>
          <div className="mt-4 flex gap-2">
            <button
              autoFocus
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onRestart();
                } finally {
                  setBusy(false);
                  setConfirming(false);
                }
              }}
              className="btn btn-primary flex-1 justify-center disabled:opacity-70"
            >
              {busy && <Loader2 size={16} className="animate-spin" />} Yes, restart
            </button>
            <button disabled={busy} onClick={() => setConfirming(false)} className="btn btn-ghost flex-1 justify-center">
              Cancel
            </button>
          </div>
        </div>
      )}
    </OverlayCard>
  );
}
