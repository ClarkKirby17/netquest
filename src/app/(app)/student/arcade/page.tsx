import Link from "next/link";
import { Gamepad2, Play, Star, Users } from "lucide-react";
import { requireRole } from "@/lib/guard";
import { arcadeGamesFor, dailyScoringRuns, type ArcadeGameCard } from "@/lib/game-assessments/arcade";
import GameArt from "@/components/arcade/GameArt";
import ArcadeBrowser from "@/components/arcade/ArcadeBrowser";
import { cn } from "@/lib/utils";


export default async function ArcadeGamesPage() {
  const me = await requireRole("student");

  /* Sequential on purpose (small database pool, see db/index.ts). */
  const games = await arcadeGamesFor(me.userId);
  const limit = await dailyScoringRuns();

  /* Featured: the newest game that still has point runs today, else the newest. */
  const featured = games.find((g) => g.scoringRunsLeft > 0) ?? games[0] ?? null;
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
                  {featured.gameName === featured.title ? "Featured" : `Featured · ${featured.gameName}`}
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

          <ArcadeBrowser
            games={games.map((g) => ({
              id: g.id,
              text: `${g.title} ${g.gameName}`.toLowerCase(),
              pointsLeft: g.scoringRunsLeft > 0,
              played: g.plays > 0,
              tile: <Tile g={g} />,
            }))}
          />
        </>
      )}

    </>
  );
}

function Tile({ g }: { g: ArcadeGameCard }) {
  return (
    <Link href={g.href} className="nq-arcade-tile group flex h-full flex-col">
      <div className="relative aspect-[16/10] overflow-hidden">
        <GameArt game={g.game} coverUrl={g.coverUrl} className="absolute inset-0 transition-transform duration-300 group-hover:scale-105" />
        <span className="nq-arcade-play" aria-hidden>
          <Play size={22} fill="currentColor" />
        </span>
        {g.gameName !== g.title && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-[rgba(0,0,0,.7)] px-2.5 py-0.5 text-xs font-medium">{g.gameName}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        <h3 className="font-semibold leading-snug">{g.title}</h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--color-muted)]">
          <span className="inline-flex items-center gap-1">
            <Star size={12} aria-hidden /> {g.plays ? `Best ${g.bestPercent}%` : "Not played yet"}
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <Users size={12} aria-hidden /> {g.players} player{g.players === 1 ? "" : "s"}
          </span>
        </p>
        <p className={cn("mt-auto pt-2.5 text-xs", g.scoringRunsLeft > 0 ? "text-[var(--color-signal)]" : "text-[var(--color-muted)]")}>
          {g.scoringRunsLeft > 0
            ? `Up to ${g.pointsPerRun} pts, ${g.scoringRunsLeft} run${g.scoringRunsLeft === 1 ? "" : "s"} left`
            : "Practice only until tomorrow"}
        </p>
      </div>
    </Link>
  );
}

function RunsPill({ g }: { g: ArcadeGameCard }) {
  const left = g.scoringRunsLeft;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        "px-3 py-1 text-xs backdrop-blur-sm",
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
