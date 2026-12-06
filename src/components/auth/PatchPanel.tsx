import type React from "react";
import { ASSESSMENT_GAMES, GAMES } from "@/lib/game-assessments/games";

/* The question games (Net CLI is the final assessment, not one of them). */
export const PANEL_GAMES = ASSESSMENT_GAMES.filter((g) => !GAMES[g].terminal);

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
/** "Fourteen" for headings; digits past twenty. */
export const gameCountWord = (capital = false) => {
  const w = WORDS[PANEL_GAMES.length] ?? String(PANEL_GAMES.length);
  return capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
};

/* A 1U patch panel with one port per game. The link lights come up
   once on load (CSS in globals.css), which is the only motion on the
   sign-in pages. The names are a numbered list under the panel (one
   short row per port didn't fit once there were more than ~8 games). */
export default function PatchPanel({ compact = false }: { compact?: boolean }) {
  const games = PANEL_GAMES;
  return (
    <div className={compact ? "" : "w-full max-w-[34rem]"} aria-hidden>
      <div className={"nq-rack flex items-center gap-3 " + (compact ? "px-3 py-2.5" : "px-4 py-4 sm:px-5")}>
        <span className="nq-rack-ear shrink-0" />
        <div className={"grid flex-1 " + (compact ? "gap-1.5" : "gap-2")} style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}>
          {games.map((g, i) => (
            <div key={g} className="flex flex-col items-center gap-1.5">
              <div className="flex w-full justify-between px-[8%]">
                <span className="nq-led" style={{ "--i": i } as React.CSSProperties} />
                <span className="nq-led-act nq-led" style={{ "--i": i } as React.CSSProperties} />
              </div>
              <div className="nq-port w-full" />
              {!compact && (
                <span className="font-[family-name:var(--font-mono-src)] text-[.6rem] text-[#6f86a6]">{String(i + 1).padStart(2, "0")}</span>
              )}
            </div>
          ))}
        </div>
        <span className="nq-rack-ear shrink-0" />
      </div>
      {!compact && (
        <ol className="mt-5 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[.8rem] text-[var(--color-muted)] sm:grid-cols-3">
          {games.map((g, i) => (
            <li key={g} className="flex items-baseline gap-2">
              <span className="font-[family-name:var(--font-mono-src)] text-[.68rem] text-[#6f86a6]">{String(i + 1).padStart(2, "0")}</span>
              <span className="truncate">{GAMES[g].name}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
