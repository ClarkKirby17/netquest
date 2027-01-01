import Link from "next/link";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { Pencil, Play, Plus, Users } from "lucide-react";
import { db, gameSessions } from "@/db";
import { requireRole } from "@/lib/guard";
import { listAssessments } from "@/lib/game-assessments/admin";
import { ASSESSMENT_GAMES, GAMES } from "@/lib/game-assessments/games";
import GameArt from "@/components/arcade/GameArt";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import { Pill } from "@/components/ui";
import { cn } from "@/lib/utils";

/* Arcade games: standalone games students play for leaderboard points.
   Pick a game, then write its questions. */
export default async function AdminArcadePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireRole("admin", "superadmin");
  const sp = await searchParams;
  /* Net CLI games are the final assessment: they live on the Assessment task page. */
  const rows = (await listAssessments()).filter((r) => r.a.kind === "arcade" && !GAMES[r.a.game].terminal);

  const ids = rows.map((r) => r.a.id);
  const stats = ids.length
    ? await db
        .select({
          id: gameSessions.assessmentId,
          plays: count(),
          players: sql<number>`count(distinct ${gameSessions.userId})`,
        })
        .from(gameSessions)
        .where(and(inArray(gameSessions.assessmentId, ids), eq(gameSessions.isPreview, false)))
        .groupBy(gameSessions.assessmentId)
    : [];
  const byId = new Map(stats.map((s) => [s.id, s]));

  return (
    <>
      <div className="mb-6">
        <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">Arcade games</h1>
        <p className="mt-1.5 max-w-2xl text-[var(--color-muted)]">
          Standalone games students play for leaderboard points. Only published games show on the students&apos; Arcade page;
          make a new one from any game type. The Net CLI levels are the final assessment: edit them under Assessment task.
        </p>
      </div>

      <FlashBanner saved={sp.saved} error={sp.error} />


      <section>
        <h2 className="mb-3 font-semibold">
          Games on the Arcade page <span className="font-normal text-[var(--color-muted)]">({rows.length})</span>
        </h2>
        {rows.length === 0 ? (
          <div className="nq-card px-6 py-12 text-center text-sm text-[var(--color-muted)]">
            No arcade games yet. Make one to put it on the students&apos; Arcade page.
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map(({ a, questionCount }) => {
              const s = byId.get(a.id);
              const live = a.status === "published";
              return (
                <li key={a.id} className="nq-arcade-tile">
                  <Link href={`/admin/arcade/${a.id}`} className="group block">
                    <div className="relative aspect-[16/6] overflow-hidden sm:aspect-[16/9]">
                      <GameArt game={a.game} coverUrl={a.coverUrl} className={cn("absolute inset-0", !live && "opacity-60 grayscale-[.4]")} />
                      <span className="absolute left-2.5 top-2.5 rounded-full bg-[rgba(7,13,22,.88)]">
                        {live ? <Pill tone="signal">published</Pill> : <Pill>draft</Pill>}
                        {a.isBuiltin && <span className="ml-1.5"><Pill tone="wire">built in</Pill></span>}
                      </span>
                    </div>
                  </Link>
                  <div className="p-4">
                    {GAMES[a.game].name !== a.title && <p className="text-xs text-[var(--color-muted)]">{GAMES[a.game].name}</p>}
                    <Link href={`/admin/arcade/${a.id}`} className="block truncate font-semibold hover:text-[var(--color-signal)]">
                      {a.title}
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-muted)]">
                      <span>{GAMES[a.game].skill ? `${questionCount} ${GAMES[a.game].skill!.noun} per run` : `${questionCount} ${GAMES[a.game].terminal ? "objective" : "question"}${questionCount === 1 ? "" : "s"}`}</span>
                      <span>up to {a.pointsPerRun} pts</span>
                      <span className="inline-flex items-center gap-1"><Users size={12} /> {Number(s?.players ?? 0)} players</span>
                      <span>{Number(s?.plays ?? 0)} plays</span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Link href={`/admin/arcade/${a.id}?tab=questions`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                        <Pencil size={14} /> {GAMES[a.game].terminal ? "Objectives" : "Questions"}
                      </Link>
                      <Link href={`/admin/arcade/${a.id}?tab=preview`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                        <Play size={14} /> Preview
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {/* create: choose a game first */}
      <section className="mt-10">
        <h2 className="mb-3 font-semibold">Make a game</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {ASSESSMENT_GAMES.filter((g) => !GAMES[g].terminal).map((g) => (
            <li key={g}>
              <Link
                href={`/admin/game-assessments/new?kind=arcade&game=${g}`}
                className="nq-arcade-tile group block"
                title={`New ${GAMES[g].name} game`}
              >
                <div className="relative aspect-[16/10] overflow-hidden">
                  <GameArt game={g} className="absolute inset-0 transition-transform duration-300 group-hover:scale-105" />
                  <span className="nq-arcade-play" aria-hidden><Plus size={24} /></span>
                </div>
                <div className="p-3">
                  <p className="font-semibold">{GAMES[g].name}</p>
                  <p className="line-clamp-2 text-xs text-[var(--color-muted)]">{GAMES[g].tagline}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
