"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { preloadSounds, sfx } from "@/components/games/sfx";
import { requestPageFullscreen } from "@/components/games/useGameFocusGuard";

/* ══════════════════════════════════════════════════════════════
   QUICK MISSION TRANSITION

   Learning mode → game mode. Shown once the student has really read
   to the bottom of the lesson's last page (the reader's sentinel +
   minimum time + the server confirming the read).

     READY FOR QUICK MISSION?  →  3  →  2  →  1  →  GO!  →  game

   CSS animations only (keyframes in globals.css), short synthesized
   beeps, no new dependencies. Cancel (or Esc) at any time: nobody
   gets pulled into a graded attempt by accident.

   Fullscreen: browsers only allow it right after a click / tap / key.
   If the countdown started from one (e.g. "I've read this page"), we
   ask at GO while it still counts; otherwise the game asks on the
   student's first move.
   ══════════════════════════════════════════════════════════════ */

const STEPS = ["ready", "3", "2", "1", "go"] as const;
type Step = (typeof STEPS)[number];
const DURATION: Record<Step, number> = { ready: 1600, "3": 850, "2": 850, "1": 850, go: 650 };

export default function QuickMissionTransition({
  href,
  gameName,
  onCancel,
}: {
  href: string;
  gameName: string;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("ready");
  const cancelled = useRef(false);
  const target = `${href}${href.includes("?") ? "&" : "?"}autostart=1`;

  /* Warm up the game route and its sounds while the countdown plays. */
  useEffect(() => {
    router.prefetch(target);
    preloadSounds();
  }, [router, target]);

  useEffect(() => {
    if (step === "3" || step === "2" || step === "1") sfx.tick();
    if (step === "go") sfx.go();

    const t = window.setTimeout(async () => {
      if (cancelled.current) return;
      const i = STEPS.indexOf(step);
      if (i < STEPS.length - 1) {
        setStep(STEPS[i + 1]);
        return;
      }
      const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
      if (activation?.isActive) await requestPageFullscreen();
      if (!cancelled.current) router.push(target);
    }, DURATION[step]);
    return () => window.clearTimeout(t);
  }, [step, router, target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function cancel() {
    cancelled.current = true;
    onCancel();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick mission starting"
      className="qm-backdrop fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-6 text-center"
    >
      <div className="qm-scan" aria-hidden />
      <div className="qm-rings" aria-hidden>
        <span /><span /><span />
      </div>

      <div className="relative" aria-live="assertive">
        {step === "ready" ? (
          <>
            <p className="qm-sub font-[family-name:var(--font-mono-src)] text-xs uppercase tracking-[.3em] text-[var(--color-wire)]">
              lesson complete · {gameName}
            </p>
            <h2 className="qm-title mt-4 font-[family-name:var(--font-display-src)] text-4xl font-bold tracking-tight sm:text-6xl">
              READY FOR <span className="text-[var(--color-signal)]">QUICK MISSION</span>?
            </h2>
          </>
        ) : (
          <span
            key={step}
            className={
              (step === "go" ? "qm-go text-[var(--color-signal)]" : "qm-count") +
              " block font-[family-name:var(--font-display-src)] text-[9rem] font-bold leading-none sm:text-[13rem]"
            }
          >
            {step === "go" ? "GO!" : step}
          </span>
        )}
      </div>

      <button
        onClick={cancel}
        className="btn btn-ghost absolute bottom-8 left-1/2 -translate-x-1/2 bg-[rgba(7,13,22,.6)]"
      >
        <X size={16} /> Not now
      </button>
    </div>
  );
}
