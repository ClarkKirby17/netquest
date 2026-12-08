import Link from "next/link";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { Pencil, Play, Plus, Settings2, Terminal, Users } from "lucide-react";
import { db, gameSessions } from "@/db";
import { requireRole } from "@/lib/guard";
import { listAssessments } from "@/lib/game-assessments/admin";
import { cliVariants, hasLevels, variantsOfLevel } from "@/lib/game-assessments/cli";
import { CLI_LEVELS, CLI_LEVEL_KEYS } from "@/lib/cli-levels";
import { GAMES } from "@/lib/game-assessments/games";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import { Pill } from "@/components/ui";

/* Admin: the final assessment's levels (Net CLI games outside modules).
   Students see them on their Assessment task page once every module is
   complete; passing every level earns the certificate. */
export default async function AdminAssessmentTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireRole("admin", "superadmin");
  const sp = await searchParams;
  const rows = (await listAssessments())
    .filter((r) => r.a.kind === "arcade" && GAMES[r.a.game].terminal)
    .sort((x, y) => x.a.pointsPerRun - y.a.pointsPerRun || x.a.title.localeCompare(y.a.title));

  const ids = rows.map((r) => r.a.id);
  /* Sequential on purpose (small database pool, see db/index.ts). */
  const stats = ids.length
    ? await db
        .select({
          id: gameSessions.assessmentId,
          plays: count(),
          players: sql<number>`count(distinct ${gameSessions.userId})`,
          passers: sql<number>`count(distinct ${gameSessions.userId}) filter (where ${gameSessions.passed})`,
        })
        .from(gameSessions)
        .where(and(inArray(gameSessions.assessmentId, ids), eq(gameSessions.isPreview, false)))
        .groupBy(gameSessions.assessmentId)
    : [];
  const byId = new Map(stats.map((s) => [s.id, s]));
  const scenarios = new Map<number, number>();
  for (const id of ids) scenarios.set(id, (await cliVariants(id)).length);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">Assessment task</h1>
          <p className="mt-1.5 max-w-2xl text-[var(--color-muted)]">
            The final assessment: Net CLI games students configure from the command line. They open once a student has completed
            every module. In NET CLI students pick a topology (Inter-Switch Connectivity, Router-to-Switch Integration or Star), then
            Easy, Medium or Hard; passing every level (and any other task published here) earns the printable certificate.
          </p>
        </div>
        <Link href="/admin/game-assessments/new?kind=arcade&game=net-cli" className="btn btn-primary">
          <Plus size={16} /> Add a level
        </Link>
      </div>

      <FlashBanner saved={sp.saved} error={sp.error} />

      {rows.length === 0 ? (
        <div className="nq-card flex flex-col items-center px-6 py-14 text-center">
          <Terminal size={26} className="text-[var(--color-muted)]" />
          <p className="mt-3 font-semibold">No levels yet</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Add one, or run <code>sql/net-cli-one-game.sql</code> for NET CLI with Easy, Medium and Hard inside it.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-3">
          {rows.map(({ a, questionCount }) => {
            const s = byId.get(a.id);
            const live = a.status === "published";
            const scen = scenarios.get(a.id) ?? 0;
            const levelled = hasLevels(a);
            const perLevel = CLI_LEVEL_KEYS.map((k) => ({ k, n: variantsOfLevel(a, k).length })).filter((x) => x.n > 0);
            const base = `/admin/assessment-task/${a.id}`;
            return (
              <li key={a.id} className="nq-card flex flex-col p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Terminal size={16} className="text-[var(--color-signal)]" />
                  {live ? <Pill tone="signal">published</Pill> : <Pill>draft</Pill>}
                </div>
                <Link href={base} className="mt-2 font-[family-name:var(--font-display-src)] text-lg font-bold hover:text-[var(--color-signal)]">
                  {a.title}
                </Link>
                {a.description && <p className="mt-1 text-sm text-[var(--color-muted)]">{a.description}</p>}

                <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                  {levelled ? (
                    <>
                      {perLevel.map(({ k, n }) => (
                        <div key={k} className="contents">
                          <dt className="text-[var(--color-muted)]">{CLI_LEVELS[k].label}</dt>
                          <dd className="text-right">{n} scenarios · {CLI_LEVELS[k].minutes} min · {CLI_LEVELS[k].points} pts</dd>
                        </div>
                      ))}
                    </>
                  ) : (
                    <>
                      <dt className="text-[var(--color-muted)]">Objectives per run</dt><dd className="text-right">{questionCount}</dd>
                      <dt className="text-[var(--color-muted)]">Scenarios</dt><dd className="text-right">{scen > 0 ? `${scen} (random)` : "1 (fixed)"}</dd>
                      <dt className="text-[var(--color-muted)]">Time limit</dt><dd className="text-right">{a.timeLimitSeconds ? `${Math.round(a.timeLimitSeconds / 60)} min` : "None"}</dd>
                      <dt className="text-[var(--color-muted)]">Points for 100%</dt><dd className="text-right">{a.pointsPerRun}</dd>
                    </>
                  )}
                  <dt className="text-[var(--color-muted)]">Pass mark</dt><dd className="text-right">{a.passingScore}%</dd>
                  <dt className="text-[var(--color-muted)]">Students</dt>
                  <dd className="text-right">
                    <span className="inline-flex items-center gap-1"><Users size={12} /> {Number(s?.players ?? 0)}</span> · {Number(s?.passers ?? 0)} passed
                  </dd>
                </dl>

                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Link href={`${base}?tab=questions`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                    <Pencil size={14} /> Objectives
                  </Link>
                  <Link href={`${base}?tab=details`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                    <Settings2 size={14} /> Details
                  </Link>
                  <Link href={`${base}?tab=preview`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                    <Play size={14} /> Preview
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-6 max-w-2xl text-sm text-[var(--color-muted)]">
        Points: below the pass mark earns 0; at or above it, the student earns their score&apos;s percent of the level&apos;s points
        (best run counts). Levels with scenarios pick one at random for each run; their objectives are labelled &ldquo;Scenario n&rdquo; in the editor.
      </p>
    </>
  );
}
