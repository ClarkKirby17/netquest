"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Trash2, X } from "lucide-react";
import {
  blankCheck, checkSchema, CHECK_KINDS, CHECK_KIND_LABEL,
  type CheckKind, type CheckSpec,
} from "@/lib/lesson-checks/spec";
import { inputCx, labelCx, helpCx } from "@/components/game-assessments/styles";
import { cn } from "@/lib/utils";

/* The mini-quiz editor, opened from a quiz block in the lesson editor.
   Rendered into <body> so typing here never reaches the lesson editor
   or submits the lesson form. */
export default function CheckBuilder({
  initial,
  onSave,
  onCancel,
}: {
  initial: CheckSpec;
  onSave: (spec: CheckSpec) => void;
  onCancel: () => void;
}) {
  const [spec, setSpec] = useState<CheckSpec>(initial);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  /* Switching type keeps the question, hint and explanation. */
  const switchKind = (kind: CheckKind) => {
    if (kind === spec.kind) return;
    const next = blankCheck(kind);
    setSpec({ ...next, key: spec.key, prompt: spec.prompt, hint: spec.hint, explain: spec.explain } as CheckSpec);
    setErrors([]);
  };

  const patch = (p: Partial<CheckSpec>) => setSpec((s) => ({ ...s, ...p }) as CheckSpec);

  const save = () => {
    const parsed = checkSchema.safeParse(spec);
    if (!parsed.success) {
      const EMPTY: Record<string, string> = {
        prompt: "Write the question.",
        options: "Fill in every choice (or remove the empty ones).",
        accepted: "Fill in every accepted answer (or remove the empty ones).",
        pairs: "Fill in both sides of every pair (or remove the empty ones).",
      };
      setErrors([
        ...new Set(
          parsed.error.issues.map((i) =>
            i.message === "Required" || (i.code === "too_small" && i.message.startsWith("String"))
              ? EMPTY[String(i.path[0])] ?? i.message
              : i.message
          )
        ),
      ]);
      return;
    }
    onSave(parsed.data);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mini quiz"
        className="nq-pop-in my-8 w-full max-w-xl rounded-[14px] border border-[var(--color-line)] bg-[var(--color-deep)] p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display-src)] text-lg font-bold">Mini quiz</h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="text-[var(--color-muted)] hover:text-[var(--color-text)]">
            <X size={18} />
          </button>
        </div>

        {/* type */}
        <span className={labelCx}>Question type</span>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CHECK_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => switchKind(k)}
              className={cn(
                "rounded-[10px] border px-2 py-2 text-[.8rem] transition-colors",
                spec.kind === k
                  ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)] text-[var(--color-signal)]"
                  : "border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
              )}
            >
              {CHECK_KIND_LABEL[k]}
            </button>
          ))}
        </div>

        <label className={labelCx} htmlFor="qb-prompt">Question</label>
        <textarea
          id="qb-prompt"
          rows={2}
          className={inputCx}
          value={spec.prompt}
          maxLength={600}
          placeholder={spec.kind === "match" ? "Match each device to its OSI layer." : "What does a router use to forward packets?"}
          onChange={(e) => patch({ prompt: e.target.value })}
        />

        <div className="mt-4">
          {spec.kind === "mc" && (
            <>
              <span className={labelCx}>Choices: select the correct one</span>
              <div className="space-y-2">
                {spec.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => patch({ correct: i })}
                      aria-label={`Mark choice ${i + 1} correct`}
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                        spec.correct === i
                          ? "border-[var(--color-signal)] bg-[var(--color-signal)] text-black"
                          : "border-[var(--color-line)] text-transparent hover:border-[var(--color-signal)]"
                      )}
                    >
                      <Check size={14} />
                    </button>
                    <input
                      className={inputCx}
                      value={o}
                      maxLength={200}
                      placeholder={`Choice ${i + 1}`}
                      onChange={(e) => patch({ options: spec.options.map((x, j) => (j === i ? e.target.value : x)) })}
                    />
                    <RemoveBtn
                      disabled={spec.options.length <= 2}
                      onClick={() =>
                        patch({
                          options: spec.options.filter((_, j) => j !== i),
                          correct: spec.correct === i ? 0 : spec.correct > i ? spec.correct - 1 : spec.correct,
                        })
                      }
                    />
                  </div>
                ))}
              </div>
              {spec.options.length < 6 && (
                <AddBtn onClick={() => patch({ options: [...spec.options, ""] })}>Add choice</AddBtn>
              )}
              <p className={helpCx}>Students see the choices in a random order.</p>
            </>
          )}

          {spec.kind === "tf" && (
            <>
              <span className={labelCx}>Correct answer</span>
              <div className="flex gap-2">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    onClick={() => patch({ answer: v })}
                    className={cn(
                      "flex-1 rounded-[10px] border py-2.5 text-sm",
                      spec.answer === v
                        ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)] text-[var(--color-signal)]"
                        : "border-[var(--color-line)] text-[var(--color-muted)]"
                    )}
                  >
                    {v ? "True" : "False"}
                  </button>
                ))}
              </div>
            </>
          )}

          {spec.kind === "id" && (
            <>
              <span className={labelCx}>Accepted answers</span>
              <div className="space-y-2">
                {spec.accepted.map((a, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className={inputCx}
                      value={a}
                      maxLength={120}
                      placeholder={i === 0 ? "e.g. IP address" : "another way to write it"}
                      onChange={(e) => patch({ accepted: spec.accepted.map((x, j) => (j === i ? e.target.value : x)) })}
                    />
                    <RemoveBtn
                      disabled={spec.accepted.length <= 1}
                      onClick={() => patch({ accepted: spec.accepted.filter((_, j) => j !== i) })}
                    />
                  </div>
                ))}
              </div>
              {spec.accepted.length < 8 && (
                <AddBtn onClick={() => patch({ accepted: [...spec.accepted, ""] })}>Add another accepted answer</AddBtn>
              )}
              <p className={helpCx}>
                Capital letters, extra spaces and a trailing period don&apos;t matter. Add spellings and
                abbreviations you&apos;d accept (e.g. &quot;IP address&quot; and &quot;IP&quot;).
              </p>
            </>
          )}

          {spec.kind === "match" && (
            <>
              <span className={labelCx}>Pairs (left matches right)</span>
              <div className="space-y-2">
                {spec.pairs.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className={inputCx}
                      value={p.l}
                      maxLength={120}
                      placeholder="Router"
                      onChange={(e) => patch({ pairs: spec.pairs.map((x, j) => (j === i ? { ...x, l: e.target.value } : x)) })}
                    />
                    <span className="text-[var(--color-muted)]">→</span>
                    <input
                      className={inputCx}
                      value={p.r}
                      maxLength={120}
                      placeholder="Network layer"
                      onChange={(e) => patch({ pairs: spec.pairs.map((x, j) => (j === i ? { ...x, r: e.target.value } : x)) })}
                    />
                    <RemoveBtn
                      disabled={spec.pairs.length <= 2}
                      onClick={() => patch({ pairs: spec.pairs.filter((_, j) => j !== i) })}
                    />
                  </div>
                ))}
              </div>
              {spec.pairs.length < 6 && (
                <AddBtn onClick={() => patch({ pairs: [...spec.pairs, { l: "", r: "" }] })}>Add pair</AddBtn>
              )}
              <p className={helpCx}>Students see the right-hand side shuffled.</p>
            </>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCx} htmlFor="qb-hint">Hint (optional)</label>
            <textarea
              id="qb-hint" rows={2} className={inputCx} maxLength={300} value={spec.hint}
              placeholder="Shown after 2 wrong tries"
              onChange={(e) => patch({ hint: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCx} htmlFor="qb-explain">Explanation (optional)</label>
            <textarea
              id="qb-explain" rows={2} className={inputCx} maxLength={600} value={spec.explain}
              placeholder="Shown once they get it right"
              onChange={(e) => patch({ explain: e.target.value })}
            />
          </div>
        </div>

        {errors.length > 0 && (
          <ul className="mt-4 list-disc rounded-[10px] border border-[rgba(255,77,109,.35)] bg-[rgba(255,77,109,.08)] py-2.5 pl-8 pr-4 text-sm text-[var(--color-alert)]">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}

        <p className={cn(helpCx, "mt-4")}>
          Students must answer correctly before they can go to the next page. Tries are unlimited.
          Remember to save the lesson afterwards.
        </p>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn btn-ghost">Cancel</button>
          <button type="button" onClick={save} className="btn btn-primary">Done</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function AddBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2 inline-flex items-center gap-1.5 text-sm text-[var(--color-signal)] hover:underline"
    >
      <Plus size={14} /> {children}
    </button>
  );
}

function RemoveBtn({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="Remove"
      className="shrink-0 rounded-md p-1.5 text-[var(--color-muted)] hover:text-[var(--color-alert)] disabled:opacity-30"
    >
      <Trash2 size={15} />
    </button>
  );
}
