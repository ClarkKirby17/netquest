"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { GameQuestionType } from "@/db/schema";
import { saveQuestion } from "@/app/(app)/admin/game-assessments/actions";
import { inputCx, labelCx, helpCx } from "./styles";
import SubmitButton from "@/components/ui/SubmitButton";

const TYPE_LABEL: Record<GameQuestionType, string> = {
  multiple_choice: "Multiple choice",
  true_false: "True / false",
  matching: "Matching",
  ordering: "Ordering",
  scenario: "Scenario",
  route_selection: "Route selection",
  decision: "Configuration / decision",
};

const TYPE_HELP: Record<GameQuestionType, string> = {
  multiple_choice: "One correct answer among 2–6.",
  true_false: "A statement that is true or false.",
  matching: "Students connect each item on the left with its partner on the right.",
  ordering: "Students put the items in order. Enter them in the CORRECT order; they're shuffled in the game.",
  scenario: "A situation (log line, topology, symptom) followed by one correct answer.",
  route_selection: "Give a destination and a routing table in the scenario; the answers are routes.",
  decision: "A configuration or policy choice with one correct option.",
};

const MAX = 6;

export type BuilderInitial = {
  id: number;
  type: GameQuestionType;
  prompt: string;
  scenario: string | null;
  explanation: string;
  points: number;
  anchor: string | null;
  choices: {
    label: string;
    isCorrect: boolean;
    side: string | null;
    pairKey: string | null;
    correctPosition: number | null;
  }[];
};

function initialState(q?: BuilderInitial) {
  const options = ["", "", "", ""];
  let correctIndex = 0;
  let pairs = [{ left: "", right: "" }, { left: "", right: "" }, { left: "", right: "" }];
  let items = ["", "", "", ""];

  if (q) {
    if (q.type === "matching") {
      const lefts = q.choices.filter((c) => c.side === "left");
      pairs = lefts.map((l) => ({
        left: l.label,
        right: q.choices.find((c) => c.side === "right" && c.pairKey === l.pairKey)?.label ?? "",
      }));
    } else if (q.type === "ordering") {
      items = [...q.choices]
        .sort((a, b) => (a.correctPosition ?? 0) - (b.correctPosition ?? 0))
        .map((c) => c.label);
    } else {
      const labels = q.choices.map((c) => c.label);
      options.splice(0, options.length, ...labels);
      correctIndex = Math.max(0, q.choices.findIndex((c) => c.isCorrect));
    }
  }
  return { options, correctIndex, pairs, items };
}

export default function QuestionBuilder({
  assessmentId,
  types,
  anchorNoun,
  anchors,
  usedAnchors,
  initial,
}: {
  assessmentId: number;
  types: readonly GameQuestionType[];
  anchorNoun: string;
  anchors: { key: string; label: string }[];
  /* Anchors taken by OTHER questions. */
  usedAnchors: string[];
  initial?: BuilderInitial;
}) {
  const start = useMemo(() => initialState(initial), [initial]);
  const [type, setType] = useState<GameQuestionType>(initial?.type ?? types[0] ?? "multiple_choice");
  const [options, setOptions] = useState<string[]>(start.options);
  const [correctIndex, setCorrectIndex] = useState(start.correctIndex);
  const [pairs, setPairs] = useState(start.pairs);
  const [items, setItems] = useState(start.items);

  const isTF = type === "true_false";
  const kind = type === "matching" ? "matching" : type === "ordering" ? "ordering" : "single";

  /* Only filled rows are sent; the server re-checks counts. */
  const choicesJson = JSON.stringify(
    kind === "matching"
      ? { kind, pairs: pairs.filter((p) => p.left.trim() || p.right.trim()) }
      : kind === "ordering"
        ? { kind, items: items.filter((i) => i.trim()) }
        : isTF
          ? { kind, options: ["True", "False"], correctIndex: Math.min(correctIndex, 1) }
          : (() => {
              const filled = options.map((o, i) => ({ o, i })).filter((x) => x.o.trim());
              return {
                kind,
                options: filled.map((x) => x.o),
                correctIndex: Math.max(0, filled.findIndex((x) => x.i === correctIndex)),
              };
            })()
  );

  const showScenario = type === "scenario" || type === "route_selection" || type === "decision";
  const optionLetters = "ABCDEF";

  return (
    <form action={saveQuestion} className="space-y-4">
      <input type="hidden" name="assessmentId" value={assessmentId} />
      {initial && <input type="hidden" name="questionId" value={initial.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="choices" value={choicesJson} />

      <div>
        <span className={labelCx}>Question type</span>
        <div className="flex flex-wrap gap-2">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              aria-pressed={type === t}
              className={
                "rounded-[10px] border px-3 py-1.5 text-[.82rem] transition-colors " +
                (type === t
                  ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)] text-[var(--color-signal)]"
                  : "border-[var(--color-line)] text-[var(--color-muted)] hover:border-[var(--color-muted)]")
              }
            >
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <p className={helpCx}>{TYPE_HELP[type]}</p>
      </div>

      {showScenario && (
        <div>
          <label htmlFor="scenario" className={labelCx}>
            Scenario <span className="normal-case tracking-normal">(optional)</span>
          </label>
          <textarea
            id="scenario"
            name="scenario"
            rows={4}
            defaultValue={initial?.scenario ?? ""}
            placeholder={
              type === "route_selection"
                ? "Destination: 10.1.20.37\n\n10.1.0.0/16   via R1\n10.1.20.0/24  via R2\n0.0.0.0/0     via ISP"
                : "A user on VLAN 20 can't reach the file server at 10.0.5.10…"
            }
            className={inputCx + " font-[family-name:var(--font-mono-src)] text-[.82rem]"}
          />
          <p className={helpCx}>Shown above the question in a monospace box. Line breaks are kept.</p>
        </div>
      )}

      <div>
        <label htmlFor="prompt" className={labelCx}>Question</label>
        <textarea
          id="prompt"
          name="prompt"
          rows={2}
          required
          minLength={4}
          defaultValue={initial?.prompt}
          placeholder={
            type === "route_selection"
              ? "Which route does the router use for this packet?"
              : "Which device forwards data packets between different networks?"
          }
          className={inputCx}
        />
      </div>

      {/* ── answers ── */}
      {kind === "single" && (
        <fieldset>
          <legend className={labelCx}>Answers · select the correct one</legend>
          <div className="space-y-2">
            {(isTF ? ["True", "False"] : options).map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-[var(--color-muted)]">
                  <input
                    type="radio"
                    name="correctPick"
                    checked={correctIndex === i}
                    onChange={() => setCorrectIndex(i)}
                    className="accent-[var(--color-signal)]"
                    aria-label={`Mark answer ${optionLetters[i]} as correct`}
                  />
                  {optionLetters[i]}
                </label>
                {isTF ? (
                  <span className="flex-1 rounded-[10px] border border-[var(--color-line)] px-3.5 py-2.5 text-[.9rem]">{opt}</span>
                ) : (
                  <input
                    value={opt}
                    onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
                    required={i < 2}
                    placeholder={i < 2 ? "Required" : "Optional"}
                    className={inputCx}
                  />
                )}
                {correctIndex === i && (
                  <span className="shrink-0 font-[family-name:var(--font-mono-src)] text-[.68rem] uppercase text-[var(--color-signal)]">correct</span>
                )}
                {!isTF && options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOptions(options.filter((_, j) => j !== i));
                      if (correctIndex >= i && correctIndex > 0) setCorrectIndex(correctIndex - 1);
                    }}
                    className="shrink-0 p-1.5 text-[var(--color-muted)] hover:text-[var(--color-alert)]"
                    aria-label={`Remove answer ${optionLetters[i]}`}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {!isTF && options.length < MAX && (
            <button type="button" onClick={() => setOptions([...options, ""])} className="btn btn-ghost mt-2 px-3 py-1.5 text-[.82rem]">
              <Plus size={14} /> Add answer
            </button>
          )}
          <p className={helpCx}>Answers are shuffled in the game. Grading uses the answer itself, not its position.</p>
        </fieldset>
      )}

      {kind === "matching" && (
        <fieldset>
          <legend className={labelCx}>Pairs · left matches right</legend>
          <div className="space-y-2">
            {pairs.map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
                <input
                  value={p.left}
                  onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, left: e.target.value } : x)))}
                  required={i < 2}
                  placeholder={i === 0 ? "Layer 3" : "Item"}
                  className={inputCx}
                />
                <span className="text-[var(--color-muted)]">↔</span>
                <input
                  value={p.right}
                  onChange={(e) => setPairs(pairs.map((x, j) => (j === i ? { ...x, right: e.target.value } : x)))}
                  required={i < 2}
                  placeholder={i === 0 ? "Router" : "Partner"}
                  className={inputCx}
                />
                {pairs.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => setPairs(pairs.filter((_, j) => j !== i))}
                    className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-alert)]"
                    aria-label={`Remove pair ${i + 1}`}
                  >
                    <Trash2 size={14} />
                  </button>
                ) : <span />}
              </div>
            ))}
          </div>
          {pairs.length < MAX && (
            <button type="button" onClick={() => setPairs([...pairs, { left: "", right: "" }])} className="btn btn-ghost mt-2 px-3 py-1.5 text-[.82rem]">
              <Plus size={14} /> Add pair
            </button>
          )}
          <p className={helpCx}>Correct only when every pair is matched.</p>
        </fieldset>
      )}

      {kind === "ordering" && (
        <fieldset>
          <legend className={labelCx}>Items · in the correct order</legend>
          <ol className="space-y-2">
            {items.map((it, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 shrink-0 text-right font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">{i + 1}</span>
                <input
                  value={it}
                  onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))}
                  required={i < 2}
                  placeholder={i === 0 ? "Physical" : "Next"}
                  className={inputCx}
                />
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => setItems(items.map((x, j) => (j === i - 1 ? items[i] : j === i ? items[i - 1] : x)))}
                  className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"
                  aria-label={`Move item ${i + 1} up`}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  disabled={i === items.length - 1}
                  onClick={() => setItems(items.map((x, j) => (j === i + 1 ? items[i] : j === i ? items[i + 1] : x)))}
                  className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"
                  aria-label={`Move item ${i + 1} down`}
                >
                  <ArrowDown size={14} />
                </button>
                {items.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setItems(items.filter((_, j) => j !== i))}
                    className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-alert)]"
                    aria-label={`Remove item ${i + 1}`}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {items.length < MAX && (
            <button type="button" onClick={() => setItems([...items, ""])} className="btn btn-ghost mt-2 px-3 py-1.5 text-[.82rem]">
              <Plus size={14} /> Add item
            </button>
          )}
          <p className={helpCx}>Correct only when the whole order is right.</p>
        </fieldset>
      )}

      <div>
        <label htmlFor="explanation" className={labelCx}>Explanation</label>
        <textarea
          id="explanation"
          name="explanation"
          rows={2}
          defaultValue={initial?.explanation}
          placeholder="Shown after the student answers, right or wrong."
          className={inputCx}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <div>
          <label htmlFor="anchor" className={labelCx}>{anchorNoun}</label>
          <select id="anchor" name="anchor" defaultValue={initial?.anchor ?? ""} className={inputCx + " cursor-pointer"}>
            <option value="">Place automatically</option>
            {anchors.map((a) => (
              <option key={a.key} value={a.key} disabled={usedAnchors.includes(a.key)}>
                {a.label}
                {usedAnchors.includes(a.key) ? " (taken)" : ""}
              </option>
            ))}
          </select>
          <p className={helpCx}>Where this question appears in the game.</p>
        </div>
        <div>
          <label htmlFor="points" className={labelCx}>Points</label>
          <input id="points" name="points" type="number" min={1} max={100} defaultValue={initial?.points ?? 1} className={inputCx} />
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <SubmitButton className="btn btn-primary">{initial ? "Save question" : "Add question"}</SubmitButton>
        {initial && (
          <Link href={`/admin/game-assessments/${assessmentId}?tab=questions`} className="btn btn-ghost">
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
