import Link from "next/link";
import { Gamepad2, Play, Star, Users } from "lucide-react";
import { requireRole } from "@/lib/guard";
import { GAMES } from "@/lib/game-assessments/games";
import { arcadeGamesFor, dailyScoringRuns, type ArcadeGameCard } from "@/lib/game-assessments/arcade";
import GameArt from "@/components/arcade/GameArt";
import type { AssessmentGame } from "@/db/schema";
import { cn } from "@/lib/utils";
import { ensureBuiltinArcadeGames } from "@/lib/game-assessments/starter";


export default async function ArcadeGamesPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const me = await requireRole("student");
  const { type } = await searchParams;

  /* Sequential on purpose (small database pool, see db/index.ts). */
  await ensureBuiltinArcadeGames(); // one game per type, from day one
  const games = await arcadeGamesFor(me.userId);
  const limit = await dailyScoringRuns();

  const types = [...new Set(games.map((g) => g.game))] as AssessmentGame[];
  const filter = types.includes(type as AssessmentGame) ? (type as AssessmentGame) : null;
  const shown = filter ? games.filter((g) => g.game === filter) : games;
  /* Featured: the newest game that still has point runs today, else the newest. */
  const featured = !filter ? games.find((g) => g.scoringRunsLeft > 0) ?? games[0] : null;
  /* The featured game stays in the grid too, so every game is always listed. */
  const grid = shown;
  const pointsToday = games.reduce((n, g) => n + (g.dailyLimit - g.scoringRunsLeft), 0);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">Arcade games</h1>
          <p className="mt-1.5 max-w-xl text-[var(--color-muted)]">
            Play as often as you like. Your first {limit} runs of each game every day earn leaderboard points.
          </p>
        </div>
        {games.length > 0 && (
          <div className="rounded-[12px] border border-[var(--color-line)] px-4 py-2.5 text-sm">
            <span className="font-[family-name:var(--font-mono-src)] font-bold text-[var(--color-signal)]">{pointsToday}</span>
            <span className="text-[var(--color-muted)]"> point run{pointsToday === 1 ? "" : "s"} used today</span>
          </div>
        )}
      </div>

      {games.length === 0 ? (
        <div className="nq-card mb-10 flex flex-col items-center px-6 py-14 text-center">
          <Gamepad2 size={30} className="text-[var(--color-muted)]" />
          <p className="mt-3 font-semibold">No arcade games yet</p>
          <p className="mt-1 max-w-sm text-sm text-[var(--color-muted)]">New games will show up here once they&apos;re published.</p>
        </div>
      ) : (
        <>
          {featured && (
            <Link href={featured.href} className="nq-arcade-feature group mb-6">
              <GameArt game={featured.game} coverUrl={featured.coverUrl} big className="absolute inset-0" />
              <div className="nq-arcade-feature-shade" aria-hidden />
              <div className="relative flex h-full flex-col justify-end p-6 sm:p-8">
                <span className="w-fit rounded-full bg-[rgba(0,0,0,.55)] px-3 py-1 text-xs font-semibold backdrop-blur-sm">
                  Featured · {featured.gameName}
                </span>
                <h2 className="mt-3 max-w-xl font-[family-name:var(--font-display-src)] text-3xl font-bold leading-tight sm:text-4xl">
                  {featured.title}
                </h2>
                {featured.description && <p className="mt-2 max-w-lg text-sm text-[rgba(232,244,255,.8)]">{featured.description}</p>}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <span className="btn btn-primary">
                    <Play size={16} fill="currentColor" /> Play now
                  </span>
                  <RunsPill g={featured} />
                </div>
              </div>
            </Link>
          )}

          {types.length > 1 && (
            <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filter by game">
              {[null, ...types].map((t) => (
                <Link
                  key={t ?? "all"}
                  href={t ? `/student/arcade?type=${t}` : "/student/arcade"}
                  aria-current={filter === t ? "page" : undefined}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                    filter === t
                      ? "border-[var(--color-signal)] bg-[var(--color-signal)] font-semibold text-[var(--color-void)]"
                      : "border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
                  )}
                >
                  {t ? GAMES[t].name : "All games"}
                </Link>
              ))}
            </nav>
          )}

          {grid.length > 0 && (
            <ul className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {grid.map((g) => (
                <li key={g.id}>
                  <Link href={g.href} className="nq-arcade-tile group">
                    <div className="relative aspect-[16/10] overflow-hidden">
                      <GameArt game={g.game} coverUrl={g.coverUrl} className="absolute inset-0 transition-transform duration-300 group-hover:scale-105" />
                      <span className="nq-arcade-play" aria-hidden>
                        <Play size={22} fill="currentColor" />
                      </span>
                      <span className="absolute left-2.5 top-2.5 rounded-full bg-[rgba(0,0,0,.6)] px-2.5 py-0.5 text-[.7rem] font-medium backdrop-blur-sm">
                        {g.gameName}
                      </span>
                    </div>
                    <div className="p-3.5">
                      <h3 className="truncate font-semibold" title={g.title}>{g.title}</h3>
                      <div className="mt-1.5 flex items-center gap-3 text-xs text-[var(--color-muted)]">
                        <span className="inline-flex items-center gap-1" title="Your best score">
                          <Star size={12} /> {g.plays ? `${g.bestPercent}%` : "—"}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Students who played">
                          <Users size={12} /> {g.players}
                        </span>
                        <span className="ml-auto">up to {g.pointsPerRun} pts</span>
                      </div>
                      <div className="mt-2.5"><RunsPill g={g} small /></div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

    </>
  );
}

function RunsPill({ g, small = false }: { g: ArcadeGameCard; small?: boolean }) {
  const left = g.scoringRunsLeft;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        small ? "px-2.5 py-0.5 text-[.72rem]" : "px-3 py-1 text-xs backdrop-blur-sm",
        left > 0
          ? "border-[rgba(0,245,160,.4)] bg-[rgba(0,245,160,.12)] text-[var(--color-signal)]"
          : "border-[var(--color-line)] bg-[rgba(0,0,0,.35)] text-[var(--color-muted)]"
      )}
    >
      {left > 0 ? (
        <>
          {Array.from({ length: g.dailyLimit }, (_, i) => (
            <span key={i} className={cn("h-1.5 w-1.5 rounded-full", i < left ? "bg-[var(--color-signal)]" : "bg-[rgba(255,255,255,.2)]")} />
          ))}
          {left} of {g.dailyLimit} point runs left
        </>
      ) : (
        "Practice only until tomorrow"
      )}
    </span>
  );
}
