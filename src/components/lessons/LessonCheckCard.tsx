"use client";

import { useState, useTransition } from "react";
import { Check, HelpCircle, Lightbulb, Loader2, X } from "lucide-react";
import { answerLessonCheck } from "@/app/(app)/student/actions";
import type { ReaderCheck } from "@/lib/lesson-checks/reader";
import type { CheckAnswer } from "@/lib/lesson-checks/spec";
import { sfx } from "@/components/games/sfx";
import { cn } from "@/lib/utils";

const KIND_LABEL = {
  mc: "Choose one",
  tf: "True or false",
  id: "Type your answer",
  match: "Match each item",
} as const;

/* One mini quiz inside a lesson page. The browser never knows the
   answer: each try goes to the server, which says right or wrong. */
export default function LessonCheckCard({
  lessonId,
  check,
  onPassed,
}: {
  lessonId: number;
  check: ReaderCheck;
  onPassed: (key: string) => void;
}) {
  const [passed, setPassed] = useState(check.passed);
  const [explain, setExplain] = useState<string | null>(check.explain ?? null);
  const [hint, setHint] = useState<string | null>(null);
  const [wrong, setWrong] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // answers per kind
  const [choice, setChoice] = useState<number | null>(null);
  const [tf, setTf] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [pairs, setPairs] = useState<(number | null)[]>(
    check.kind === "match" ? check.left.map(() => null) : []
  );

  const answer: CheckAnswer | null =
    check.kind === "mc" ? (choice === null ? null : { kind: "mc", choice })
    : check.kind === "tf" ? (tf === null ? null : { kind: "tf", value: tf })
    : check.kind === "id" ? (text.trim() ? { kind: "id", text } : null)
    : pairs.every((p) => p !== null) ? { kind: "match", pairs: pairs as number[] } : null;

  const touch = () => setMessage(null);

  const submit = () => {
    if (!answer || passed || pending) return;
    setMessage(null);
    start(async () => {
      try {
        const res = await answerLessonCheck(lessonId, check.key, answer);
        if (!res.ok) {
          setMessage(res.error);
          return;
        }
        if (res.correct) {
          sfx.correct();
          setPassed(true);
          setExplain(res.explain);
          onPassed(check.key);
        } else {
          sfx.wrong();
          setWrong((w) => w + 1);
          if (res.hint) setHint(res.hint);
          setMessage("Not quite. Have another look and try again.");
        }
      } catch {
        setMessage("Couldn't reach the server. Try again.");
      }
    });
  };

  const locked = passed || pending;

  return (
    <section
      className={cn(
        "nq-check not-prose my-6 rounded-[14px] border p-5 transition-colors",
        passed
          ? "border-[rgba(0,245,160,.4)] bg-[var(--color-signal-soft)]"
          : "border-[var(--color-line)] bg-[rgba(255,255,255,.025)]"
      )}
      aria-live="polite"
    >
      <div className="mb-2 flex items-center gap-2 font-[family-name:var(--font-mono-src)] text-[.66rem] uppercase tracking-[.14em] text-[var(--color-muted)]">
        <HelpCircle size={14} className="text-[var(--color-signal)]" />
        Quick check · {KIND_LABEL[check.kind]}
        {passed && (
          <span className="ml-auto inline-flex items-center gap-1 text-[var(--color-signal)]">
            <Check size={13} /> correct
          </span>
        )}
      </div>
      <p className="mb-4 whitespace-pre-line text-[1rem] font-medium leading-snug">{check.prompt}</p>

      {check.kind === "mc" && (
        <div className="grid gap-2" role="radiogroup">
          {check.options.map((o) => (
            <Choice key={o.id} active={choice === o.id} disabled={locked} onClick={() => { setChoice(o.id); touch(); }}>
              {o.text}
            </Choice>
          ))}
        </div>
      )}

      {check.kind === "tf" && (
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {[true, false].map((v) => (
            <Choice key={String(v)} active={tf === v} disabled={locked} onClick={() => { setTf(v); touch(); }}>
              {v ? "True" : "False"}
            </Choice>
          ))}
        </div>
      )}

      {check.kind === "id" && (
        <input
          value={text}
          disabled={locked}
          maxLength={200}
          onChange={(e) => { setText(e.target.value); touch(); }}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), submit())}
          placeholder={passed ? "" : "Your answer"}
          aria-label="Your answer"
          className="w-full rounded-[10px] border border-[var(--color-line)] bg-[rgba(255,255,255,.03)] px-3.5 py-2.5 text-[.95rem] outline-none focus:border-[var(--color-signal)] disabled:opacity-70"
        />
      )}

      {check.kind === "match" && (
        <div className="grid gap-2">
          {check.left.map((l, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
              <span className="rounded-[10px] border border-[var(--color-line)] px-3.5 py-2.5 text-[.92rem]">{l}</span>
              <span className="hidden text-[var(--color-muted)] sm:block">→</span>
              <select
                value={pairs[i] ?? ""}
                disabled={locked}
                aria-label={`Match for ${l}`}
                onChange={(e) => {
                  const v = e.target.value === "" ? null : Number(e.target.value);
                  setPairs((p) => p.map((x, j) => (j === i ? v : x)));
                  touch();
                }}
                className="w-full rounded-[10px] border border-[var(--color-line)] bg-[var(--color-deep)] px-3 py-2.5 text-[.92rem] outline-none focus:border-[var(--color-signal)] disabled:opacity-70"
              >
                <option value="">{passed ? "—" : "Choose…"}</option>
                {check.right.map((r) => (
                  <option key={r.id} value={r.id}>{r.text}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {!passed && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={submit}
            disabled={!answer || pending}
            className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Check answer
          </button>
          {wrong > 0 && (
            <span className="text-xs text-[var(--color-muted)]">
              {wrong} {wrong === 1 ? "try" : "tries"} so far
            </span>
          )}
        </div>
      )}

      {message && !passed && (
        <p className="nq-fade-in mt-3 flex items-center gap-1.5 text-sm text-[var(--color-warn)]">
          <X size={14} /> {message}
        </p>
      )}

      {hint && !passed && (
        <p className="nq-fade-in mt-3 flex items-start gap-2 rounded-[10px] border border-[rgba(255,184,77,.35)] bg-[rgba(255,184,77,.08)] px-3.5 py-2.5 text-sm">
          <Lightbulb size={15} className="mt-0.5 shrink-0 text-[var(--color-warn)]" /> {hint}
        </p>
      )}

      {passed && (
        <p className="nq-pop-in mt-3 text-sm text-[var(--color-signal)]">
          {explain ? <><strong>Nice work.</strong> {explain}</> : <strong>Nice work, you can continue.</strong>}
        </p>
      )}
    </section>
  );
}

function Choice({
  active, disabled, onClick, children,
}: { active: boolean; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-[10px] border px-3.5 py-2.5 text-left text-[.93rem] transition-colors disabled:cursor-default",
        active
          ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)] text-[var(--color-text)]"
          : "border-[var(--color-line)] hover:border-[rgba(0,245,160,.4)]"
      )}
    >
      {children}
    </button>
  );
}
