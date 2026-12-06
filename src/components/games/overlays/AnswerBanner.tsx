"use client";

import { Check, X } from "lucide-react";
import type { OpenQuestion } from "@/lib/game-assessments/engine";
import { cn } from "@/lib/utils";

export type WorldFeedback = {
  correct: boolean;
  final: boolean;
  pickedId: number;
  revealIds: number[];
  explanation: string;
};

export const LETTERS = "ABCDEF";

/* ══════════════════════════════════════════════════════════════
   ANSWER BANNER

   For games that are answered by playing: the question and its
   lettered answers sit along the top while the game keeps going, and
   the answer objects in the world wear the same letters. Keys 1–4
   pick too. After a pick it shows the server's verdict.
   ══════════════════════════════════════════════════════════════ */
export default function AnswerBanner({
  question,
  feedback,
  triesLeft,
  busy,
}: {
  question: OpenQuestion;
  feedback: WorldFeedback | null;
  triesLeft: number;
  busy: boolean;
}) {
  const choices = question.choices.slice(0, LETTERS.length);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-14 z-20 flex justify-center px-3 sm:top-16" role="region" aria-label="Question">
      <div className="nq-pop-in w-full max-w-3xl rounded-[14px] border border-[rgba(0,201,255,.45)] bg-[rgba(7,13,22,.9)] px-4 py-3 shadow-2xl backdrop-blur-sm">
        <p className="text-[.95rem] font-semibold leading-snug sm:text-base" aria-live="polite">{question.prompt}</p>
        {question.scenario && (
          <pre className="mt-1.5 max-h-20 overflow-hidden whitespace-pre-wrap font-[family-name:var(--font-mono-src)] text-[.72rem] text-[var(--color-muted)]">
            {question.scenario}
          </pre>
        )}
        <ol className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
          {choices.map((c, i) => {
            const picked = feedback?.pickedId === c.id;
            const right = feedback && ((picked && feedback.correct) || feedback.revealIds.includes(c.id));
            const wrong = feedback && picked && !feedback.correct;
            return (
              <li
                key={c.id}
                className={cn(
                  "flex items-center gap-2.5 rounded-[9px] border px-2.5 py-1.5 text-sm transition-colors",
                  right
                    ? "border-[rgba(0,245,160,.6)] bg-[var(--color-signal-soft)]"
                    : wrong
                      ? "border-[rgba(255,77,109,.6)] bg-[rgba(255,77,109,.1)]"
                      : "border-[var(--color-line)] bg-[rgba(255,255,255,.02)]"
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-[var(--color-wire)] font-[family-name:var(--font-mono-src)] text-xs font-bold text-[var(--color-void)]">
                  {LETTERS[i]}
                </span>
                <span className="min-w-0 flex-1 leading-snug">{c.label}</span>
                {right && <Check size={15} className="text-[var(--color-signal)]" aria-label="right answer" />}
                {wrong && <X size={15} className="text-[var(--color-alert)]" aria-label="wrong answer" />}
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-[var(--color-muted)]" aria-live="polite">
          {feedback ? (
            feedback.correct ? (
              <span className="font-semibold text-[var(--color-signal)]">Correct!</span>
            ) : feedback.final ? (
              <span className="font-semibold text-[var(--color-alert)]">Not this time.</span>
            ) : (
              <span className="font-semibold text-[var(--color-warn)]">Not that one. Try another ({triesLeft} {triesLeft === 1 ? "try" : "tries"} left).</span>
            )
          ) : busy ? (
            "Checking…"
          ) : (
            <>Pick the right answer in the game, or press {choices.map((_, i) => i + 1).join(" / ")}.</>
          )}
          {feedback?.final && feedback.explanation && <span className="ml-1.5 text-[var(--color-text)]">{feedback.explanation}</span>}
        </p>
      </div>
    </div>
  );
}
