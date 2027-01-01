"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { id: number; text: string; pointsLeft: boolean; played: boolean; tile: React.ReactNode };

const FILTERS = [
  { key: "all", label: "All games", test: () => true },
  { key: "points", label: "Points left", test: (g: Item) => g.pointsLeft },
  { key: "new", label: "Not played", test: (g: Item) => !g.played },
] as const;

/* Find a game by name, or narrow the list to what's worth playing now. */
export default function ArcadeBrowser({ games }: { games: Item[] }) {
  const [words, setWords] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const active = FILTERS.find((f) => f.key === filter)!;
  const shown = games.filter((g) => active.test(g) && g.text.includes(words.trim().toLowerCase()));

  return (
    <section aria-label="All games">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="relative w-full sm:w-64">
          <span className="sr-only">Search games</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
          <input type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Search games" className="nq-field !pl-10" />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter games">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "min-h-10 cursor-pointer rounded-full border px-3.5 text-sm transition-colors",
                filter === f.key
                  ? "border-[var(--color-signal)] bg-[var(--color-signal)] font-semibold text-[var(--color-void)]"
                  : "border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {shown.length > 0 ? (
        <ul className="mb-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((g) => <li key={g.id}>{g.tile}</li>)}
        </ul>
      ) : (
        <div className="nq-card mb-10 px-6 py-12 text-center">
          <p className="font-semibold">No games match</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">Try another name or filter.</p>
          <button type="button" className="btn btn-ghost mt-4" onClick={() => { setWords(""); setFilter("all"); }}>Show all games</button>
        </div>
      )}
    </section>
  );
}
