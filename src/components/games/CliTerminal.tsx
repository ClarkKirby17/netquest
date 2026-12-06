"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Flag, Square } from "lucide-react";
import { isObjectiveMet, type PlayableObjective } from "@/lib/cli-types";
import { freshSim, promptFor, step, MAX_COMMANDS, MAX_COMMAND_LENGTH, type CliLine, type SimState } from "@/lib/cli-sim";
import { cn } from "@/lib/utils";
import { sfx } from "./sfx";

/* ══════════════════════════════════════════════════════════════
   NET CLI TERMINAL

   Replaces the Phaser canvas for the Net CLI game. Runs the shared
   simulator (lib/cli-sim) locally so the console feels instant, and
   reports the command log upward; the server replays that log to
   grade, so what's ticked here is exactly what gets scored.
   ══════════════════════════════════════════════════════════════ */

const BOOT: CliLine[] = [
  { text: "System Bootstrap, Version 15.0", tone: "dim" },
  { text: "NetQuest IOS — Educational Build", tone: "dim" },
  { text: "Initializing hardware... done", tone: "dim" },
  { text: "Reading configuration... done", tone: "dim" },
  { text: "", tone: "dim" },
  { text: "Type ? for help. Your objectives are on the right.", tone: "dim" },
  { text: "", tone: "dim" },
];
const MAX_LINES = 800; // scrollback kept on screen

/** Rebuild the screen and device from a saved log (after a reload). */
function rebuild(log: readonly string[]) {
  let st = freshSim();
  const lines: CliLine[] = [...BOOT];
  for (const c of log) {
    const r = step(st, c);
    st = r.state;
    lines.push(...r.out);
  }
  return { st, lines: lines.slice(-MAX_LINES) };
}

export default function CliTerminal({
  objectives,
  briefing,
  imageUrl,
  initialLog,
  disabled,
  onLog,
  onProgress,
  onAllMet,
  onFinish,
}: {
  objectives: PlayableObjective[];
  briefing: string;
  /* Optional picture above the objectives (e.g. the lab topology). */
  imageUrl?: string | null;
  initialLog: string[];
  /* Paused, a question-free freeze, or finishing: no typing. */
  disabled: boolean;
  onLog: (log: string[]) => void;
  onProgress: (met: number, total: number) => void;
  onAllMet: () => void;
  onFinish: () => void;
}) {
  const start = useMemo(() => rebuild(initialLog), [initialLog]);
  const [sim, setSim] = useState<SimState>(start.st);
  const [lines, setLines] = useState<CliLine[]>(start.lines);
  const [input, setInput] = useState("");
  const [histIdx, setHistIdx] = useState(-1);
  const log = useRef<string[]>([...initialLog]);
  const screenRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const allMetSent = useRef(false);
  const [zoom, setZoom] = useState(false);

  const met = objectives.map((o) => isObjectiveMet(o, sim.device));
  const metCount = met.filter(Boolean).length;
  const full = log.current.length >= MAX_COMMANDS;

  useEffect(() => {
    onProgress(metCount, objectives.length);
    if (metCount === objectives.length && objectives.length > 0 && !allMetSent.current) {
      allMetSent.current = true;
      sfx.pass();
      const t = window.setTimeout(onAllMet, 900);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metCount, objectives.length]);

  useEffect(() => {
    screenRef.current?.scrollTo({ top: screenRef.current.scrollHeight });
  }, [lines]);

  useEffect(() => {
    if (!disabled) inputRef.current?.focus();
  }, [disabled]);

  function run(raw: string) {
    if (disabled || full) return;
    const before = metCount;
    const r = step(sim, raw);
    setSim(r.state);
    setLines((l) => [...l, ...r.out].slice(-MAX_LINES));
    if (raw.trim()) {
      log.current = [...log.current, raw.slice(0, MAX_COMMAND_LENGTH)];
      onLog(log.current);
    }
    const after = objectives.filter((o) => isObjectiveMet(o, r.state.device)).length;
    if (after > before) sfx.correct();
    else if (r.fx === "bad") sfx.wrong();
  }

  const history = log.current;
  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      run(input);
      setInput("");
      setHistIdx(-1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(history.length - 1, histIdx + 1);
      if (next >= 0 && history.length) {
        setHistIdx(next);
        setInput(history[history.length - 1 - next]);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = histIdx - 1;
      setHistIdx(next);
      setInput(next < 0 ? "" : history[history.length - 1 - next]);
    }
  }

  return (
    <div className="absolute inset-0 flex flex-col pt-16 sm:pt-[4.5rem]">
      <div className="grid min-h-0 flex-1 lg:grid-cols-[1.7fr_1fr]">
        <div
          ref={screenRef}
          onClick={() => inputRef.current?.focus()}
          className="cli-screen min-h-0 cursor-text overflow-y-auto px-4 py-3 sm:px-6"
          role="log"
          aria-label="Terminal output"
        >
          {lines.map((l, i) => (
            <div
              key={i}
              className="cli-line"
              style={{ color: l.tone === "err" ? "var(--color-alert)" : l.tone === "dim" ? "rgba(0,245,160,.55)" : undefined }}
            >
              {l.text}
            </div>
          ))}
          <div className="cli-line flex">
            <span>{promptFor(sim)}&nbsp;</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, MAX_COMMAND_LENGTH))}
              onKeyDown={onKey}
              disabled={disabled || full}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              className="cli-input"
              aria-label="Terminal input"
            />
          </div>
          {full && <div className="cli-line" style={{ color: "var(--color-warn)" }}>Command limit reached. Finish to score.</div>}
        </div>

        <aside className="max-h-[40vh] overflow-y-auto border-t border-[var(--color-line)] bg-[var(--color-deep)] p-5 lg:max-h-none lg:border-l lg:border-t-0">
          {imageUrl && (
            <button
              type="button"
              onClick={() => setZoom(true)}
              className="mb-4 block w-full overflow-hidden rounded-[10px] border border-[var(--color-line)] bg-[var(--color-void)]"
              aria-label="Enlarge the picture"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="Scenario diagram" className="max-h-56 w-full object-contain" />
            </button>
          )}
          <h2 className="font-[family-name:var(--font-display-src)] text-base font-bold">Objectives</h2>
          {briefing && <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[var(--color-muted)]">{briefing}</p>}
          <ul className="mt-4 space-y-2.5">
            {objectives.map((o, i) => (
              <li
                key={o.id}
                className={cn(
                  "flex items-start gap-2.5 text-sm transition-colors",
                  met[i] ? "text-[var(--color-signal)]" : "text-[var(--color-muted)]"
                )}
              >
                {met[i] ? <Check size={15} className="mt-0.5 shrink-0" aria-hidden /> : <Square size={15} className="mt-0.5 shrink-0" aria-hidden />}
                <span className={met[i] ? "line-through" : undefined}>{o.label}</span>
                <span className="sr-only">{met[i] ? "(done)" : "(not done)"}</span>
              </li>
            ))}
          </ul>

          <p className="mt-5 border-t border-[var(--color-line)] pt-4 text-xs leading-relaxed text-[var(--color-muted)]">
            Commands abbreviate: <code className="text-[var(--color-signal)]">conf t</code> works. Type{" "}
            <code className="text-[var(--color-signal)]">?</code> for the commands in this mode, or{" "}
            <code className="text-[var(--color-signal)]">show run</code> to review your config.
          </p>

          <button onClick={onFinish} disabled={disabled} className="btn btn-ghost mt-5 w-full disabled:opacity-50">
            <Flag size={15} aria-hidden /> Finish and score ({metCount}/{objectives.length})
          </button>
        </aside>
        {zoom && imageUrl && (
          <button
            type="button"
            onClick={() => setZoom(false)}
            className="absolute inset-0 z-40 grid cursor-zoom-out place-items-center bg-[rgba(3,6,12,.92)] p-6"
            aria-label="Close the picture"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt="Scenario diagram, enlarged" className="max-h-full max-w-full object-contain" />
          </button>
        )}
      </div>
    </div>
  );
}
