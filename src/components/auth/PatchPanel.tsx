import type React from "react";
import { ASSESSMENT_GAMES, GAMES } from "@/lib/game-assessments/games";

/* A 1U patch panel with one port per game. The link lights come up
   once on load (CSS in globals.css), which is the only motion on the
   sign-in pages. Decorative: the game names are also listed as text. */
export default function PatchPanel({ compact = false }: { compact?: boolean }) {
  const games = ASSESSMENT_GAMES;
  return (
    <div className={compact ? "" : "w-full max-w-[34rem]"} aria-hidden>
      <div className={"nq-rack flex items-center gap-3 " + (compact ? "px-3 py-2.5" : "px-4 py-4 sm:px-5")}>
        <span className="nq-rack-ear shrink-0" />
        <div className="grid flex-1 gap-2.5" style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}>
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
        <ol className="mt-3 grid gap-x-2.5 px-4 text-center text-[.68rem] leading-tight text-[var(--color-muted)] sm:px-5" style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))`, marginLeft: 22, marginRight: 22 }}>
          {games.map((g) => (
            <li key={g}>{GAMES[g].name}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
