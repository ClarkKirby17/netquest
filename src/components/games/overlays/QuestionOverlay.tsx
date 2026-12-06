"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Loader2, X } from "lucide-react";
import type { AnswerResult, OpenQuestion } from "@/lib/game-assessments/engine";
import { sfx } from "../sfx";

type Answered = Extract<AnswerResult, { timeUp: false }>;
type Response = { choiceId: number } | { pairs: [number, number][] } | { order: number[] };

const SINGLE = ["multiple_choice", "true_false", "scenario", "route_selection", "decision"];
const LETTERS = "ABCDEF";

/* ══════════════════════════════════════════════════════════════
   QUESTION OVERLAY

   Shown over the frozen game. Sends the student's selection to the
   server and shows the server's verdict. It never knows the right
   answer in advance: the server reveals it only when the question is
   over. Keyboard: 1–6 pick, Enter submits / continues.
   ══════════════════════════════════════════════════════════════ */
export default function QuestionOverlay({
  question,
  disabled,
  onAnswer,
  onDone,
  onClose,
}: {
  question: OpenQuestion;
  /* True while the game is paused by the focus guard. */
  disabled: boolean;
  onAnswer: (response: Response) => Promise<AnswerResult | null>;
  onDone: (outcome: { correct: boolean }) => void;
  onClose: () => void;
}) {
  const single = SINGLE.includes(question.type);
  const lefts = useMemo(() => question.choices.filter((c) => c.side === "left"), [question]);
  const rights = useMemo(() => question.choices.filter((c) => c.side === "right"), [question]);

  const [picked, setPicked] = useState<number | null>(null);
  const [pairs, setPairs] = useState<Record<number, number>>({});
  const [activeLeft, setActiveLeft] = useState<number | null>(lefts[0]?.id ?? null);
  const [order, setOrder] = useState<number[]>(() => question.choices.map((c) => c.id));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Answered | null>(null);
  const [triesUsed, setTriesUsed] = useState(question.triesUsed);

  const label = (id: number) => question.choices.find((c) => c.id === id)?.label ?? "";
  const ready =
    single ? picked !== null : question.type === "matching" ? lefts.every((l) => pairs[l.id] !== undefined) : order.length > 0;
  const locked = Boolean(result) || busy || disabled;

  async function submit() {
    if (!ready || locked) return;
    const response: Response = single
      ? { choiceId: picked! }
      : question.type === "matching"
        ? { pairs: lefts.map((l) => [l.id, pairs[l.id]] as [number, number]) }
        : { order };
    setBusy(true);
    const r = await onAnswer(response);
    setBusy(false);
    if (!r || r.timeUp) return; // parent handles errors and time-up
    setResult(r);
    setTriesUsed((n) => n + 1);
    if (r.correct) sfx.correct();
    else sfx.wrong();
  }

  function retry() {
    setResult(null);
    setPicked(null);
    setPairs({});
    setActiveLeft(lefts[0]?.id ?? null);
  }

  function next() {
    if (!result) return;
    if (result.final) onDone({ correct: result.correct });
    else retry();
  }

  /* Keyboard shortcuts. Phaser's key capture is off while this is open. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (result) next();
        else void submit();
        return;
      }
      if (!result && single) {
        const n = Number(e.key);
        if (n >= 1 && n <= question.choices.length) setPicked(question.choices[n - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const revealIds = new Set(result?.reveal?.choiceIds ?? []);
  const penalty = question.retryPenaltyPercent;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="q-prompt"
      className="absolute inset-0 z-40 flex items-end justify-center bg-[rgba(7,13,22,.72)] p-3 backdrop-blur-[2px] nq-fade-in sm:items-center sm:p-6"
    >
      <div className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-[16px] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-2xl nq-pop-in">
        <div className="flex items-center justify-between border-b border-[var(--color-line)] px-5 py-3">
          <span className="font-[family-name:var(--font-mono-src)] text-[.7rem] uppercase tracking-[.14em] text-[var(--color-muted)]">
            {question.points} pt{question.points === 1 ? "" : "s"}
            {question.maxTries > 1 && ` · try ${Math.min(triesUsed + (result ? 0 : 1), question.maxTries)} of ${question.maxTries}`}
          </span>
          {!result && (
            <button onClick={onClose} disabled={busy} className="p-1 text-[var(--color-muted)] hover:text-[var(--color-text)]" aria-label="Close and come back later">
              <X size={18} />
            </button>
          )}
        </div>

        <div className="overflow-y-auto px-5 py-5 sm:px-7">
          {question.scenario && (
            <pre className="mb-4 whitespace-pre-wrap rounded-[10px] border border-[var(--color-line)] bg-[var(--color-deep)] px-4 py-3 font-[family-name:var(--font-mono-src)] text-[.8rem] leading-relaxed">
              {question.scenario}
            </pre>
          )}
          <h2 id="q-prompt" className="text-lg font-semibold leading-snug sm:text-xl">{question.prompt}</h2>

          {/* single answer */}
          {single && (
            <div className="mt-4 grid gap-2" role="radiogroup" aria-label="Answers">
              {question.choices.map((c, i) => {
                const chosen = picked === c.id;
                const showRight = result && (result.correct ? chosen : revealIds.has(c.id));
                const showWrong = result && chosen && !result.correct;
                return (
                  <button
                    key={c.id}
                    role="radio"
                    aria-checked={chosen}
                    disabled={locked}
                    onClick={() => setPicked(c.id)}
                    className={
                      "flex min-h-[48px] items-center gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors " +
                      (showRight
                        ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)]"
                        : showWrong
                          ? "border-[var(--color-alert)] bg-[rgba(255,77,109,.08)]"
                          : chosen
                            ? "border-[var(--color-wire)] bg-[var(--color-wire-soft)]"
                            : "border-[var(--color-line)] hover:border-[var(--color-muted)]")
                    }
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--color-line)] font-[family-name:var(--font-mono-src)] text-xs">
                      {LETTERS[i]}
                    </span>
                    <span className="flex-1">{c.label}</span>
                    {showRight && <Check size={18} className="text-[var(--color-signal)]" aria-label="correct answer" />}
                    {showWrong && <X size={18} className="text-[var(--color-alert)]" aria-label="your answer, incorrect" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* matching: pick a left item, then its partner */}
          {question.type === "matching" && (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-[var(--color-muted)]">Choose an item, then tap its match.</p>
              {lefts.map((l) => {
                const mine = pairs[l.id];
                const truth = result?.reveal?.pairs?.find((p) => p[0] === l.id)?.[1];
                return (
                  <div
                    key={l.id}
                    className={
                      "rounded-[12px] border p-3 " +
                      (activeLeft === l.id && !result ? "border-[var(--color-wire)]" : "border-[var(--color-line)]")
                    }
                  >
                    <button disabled={locked} onClick={() => setActiveLeft(l.id)} className="w-full text-left font-medium">
                      {l.label}
                      <span className="ml-2 text-sm font-normal text-[var(--color-muted)]">
                        → {mine ? label(mine) : "choose…"}
                        {result && truth && truth !== mine && <span className="text-[var(--color-signal)]"> (correct: {label(truth)})</span>}
                      </span>
                    </button>
                    {activeLeft === l.id && !result && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {rights.map((r) => {
                          const usedBy = Object.entries(pairs).find(([, v]) => v === r.id)?.[0];
                          return (
                            <button
                              key={r.id}
                              disabled={locked}
                              onClick={() => {
                                const next = { ...pairs };
                                if (usedBy) delete next[Number(usedBy)];
                                next[l.id] = r.id;
                                setPairs(next);
                                const nextLeft = lefts.find((x) => next[x.id] === undefined);
                                setActiveLeft(nextLeft?.id ?? null);
                              }}
                              className={
                                "min-h-[40px] rounded-[10px] border px-3 py-2 text-sm " +
                                (mine === r.id
                                  ? "border-[var(--color-wire)] bg-[var(--color-wire-soft)]"
                                  : usedBy
                                    ? "border-[var(--color-line)] opacity-50"
                                    : "border-[var(--color-line)] hover:border-[var(--color-muted)]")
                              }
                            >
                              {r.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ordering */}
          {question.type === "ordering" && (
            <div className="mt-4">
              <p className="mb-2 text-sm text-[var(--color-muted)]">Put these in the right order (first at the top).</p>
              <ol className="space-y-2">
                {order.map((id, i) => (
                  <li key={id} className="flex items-center gap-2 rounded-[12px] border border-[var(--color-line)] px-3 py-2">
                    <span className="w-5 text-right font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">{i + 1}</span>
                    <span className="flex-1">{label(id)}</span>
                    <button
                      disabled={locked || i === 0}
                      onClick={() => setOrder(order.map((x, j) => (j === i - 1 ? order[i] : j === i ? order[i - 1] : x)))}
                      className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-line)] disabled:opacity-30"
                      aria-label={`Move ${label(id)} up`}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      disabled={locked || i === order.length - 1}
                      onClick={() => setOrder(order.map((x, j) => (j === i + 1 ? order[i] : j === i ? order[i + 1] : x)))}
                      className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-line)] disabled:opacity-30"
                      aria-label={`Move ${label(id)} down`}
                    >
                      <ArrowDown size={15} />
                    </button>
                  </li>
                ))}
              </ol>
              {result?.reveal?.order && (
                <p className="mt-3 text-sm text-[var(--color-signal)]">
                  Correct order: {result.reveal.order.map(label).join(" → ")}
                </p>
              )}
            </div>
          )}

          {/* verdict */}
          {result && (
            <div
              role="status"
              className={
                "mt-5 rounded-[12px] border px-4 py-3 nq-pop-in " +
                (result.correct
                  ? "border-[rgba(0,245,160,.35)] bg-[var(--color-signal-soft)]"
                  : "border-[rgba(255,184,77,.35)] bg-[rgba(255,184,77,.08)]")
              }
            >
              <p className={"flex items-center gap-2 font-semibold " + (result.correct ? "text-[var(--color-signal)]" : "text-[var(--color-warn)]")}>
                {result.correct ? <Check size={18} aria-hidden /> : <X size={18} aria-hidden />}
                {result.correct
                  ? `Correct! +${result.pointsAwarded} pt${result.pointsAwarded === 1 ? "" : "s"}`
                  : result.canRetry
                    ? "Not quite. You can try once more."
                    : "Not quite."}
              </p>
              {result.canRetry && (
                <p className="mt-1 text-sm text-[var(--color-muted)]">A correct second try earns {100 - penalty}% of the points.</p>
              )}
              {result.explanation && <p className="mt-1.5 text-sm">{result.explanation}</p>}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--color-line)] px-5 py-3 sm:px-7">
          {disabled && <p className="mb-2 text-center text-xs text-[var(--color-warn)]">Paused. Answers can&apos;t be submitted right now.</p>}
          {!result ? (
            <button
              onClick={() => void submit()}
              disabled={!ready || locked}
              className="btn btn-primary w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy && <Loader2 size={16} className="animate-spin" />} Submit answer
            </button>
          ) : (
            <button autoFocus onClick={next} disabled={disabled} className="btn btn-primary w-full justify-center">
              {result.final ? "Continue" : "Try again"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
