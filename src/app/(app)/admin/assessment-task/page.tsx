import Link from "next/link";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { Pencil, Play, Plus, Settings2, Terminal, Users } from "lucide-react";
import { db, gameSessions } from "@/db";
import { requireRole } from "@/lib/guard";
import { listAssessments } from "@/lib/game-assessments/admin";
import { cliVariants, hasLevels } from "@/lib/game-assessments/cli";
import { CLI_LEVEL_KEYS, isCliLevel } from "@/lib/cli-levels";
import NetCliManager from "./NetCliManager";
import { GAMES } from "@/lib/game-assessments/games";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import { Pill } from "@/components/ui";

/* Admin: the final assessment's levels (Net CLI games outside modules).
   Students see them on their Assessment task page once every module is
   complete; passing every level earns the certificate. */
export default async function AdminAssessmentTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; level?: string }>;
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

  /* The levelled NET CLI game gets the per-level manager; any other Net CLI
     task (one fixed list of objectives) is a card below it. */
  const main = rows.find((r) => hasLevels(r.a)) ?? null;
  const others = rows.filter((r) => r !== main);
  const level = isCliLevel(sp.level) ? sp.level : CLI_LEVEL_KEYS[0];

  return (
    <>
      <div className="mb-6">
        <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">Assessment task</h1>
        <p className="mt-1.5 max-w-3xl text-[var(--color-muted)]">
          The final assessment. Students open it once they&apos;ve completed every module, pick a topology, then Easy, Medium or Hard,
          and get one of that pair&apos;s sites at random. Passing every level earns the printable certificate.
        </p>
      </div>

      <FlashBanner saved={sp.saved} error={sp.error} />

      {main ? (
        <NetCliManager
          a={main.a}
          level={level}
          players={Number(byId.get(main.a.id)?.players ?? 0)}
          passers={Number(byId.get(main.a.id)?.passers ?? 0)}
        />
      ) : (
        <div className="nq-card flex flex-col items-center px-6 py-14 text-center">
          <Terminal size={26} className="text-[var(--color-muted)]" />
          <p className="mt-3 font-semibold">NET CLI isn&apos;t set up yet</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Run <code>sql/net-cli-one-game.sql</code> once to create NET CLI with its three topologies and levels.
          </p>
        </div>
      )}

      {others.length > 0 && (
        <section className="mt-12">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-semibold">Other Net CLI tasks</h2>
              <p className="text-sm text-[var(--color-muted)]">
                Separate tasks with one fixed list of objectives. Published ones also count toward the certificate.
              </p>
            </div>
            <Link href="/admin/game-assessments/new?kind=arcade&game=net-cli" className="btn btn-ghost">
              <Plus size={16} /> Add a separate task
            </Link>
          </div>
        <ul className="grid gap-4 lg:grid-cols-3">
          {others.map(({ a, questionCount }) => {
            const s = byId.get(a.id);
            const live = a.status === "published";
            const scen = scenarios.get(a.id) ?? 0;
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
                      <dt className="text-[var(--color-muted)]">Objectives per run</dt><dd className="text-right">{questionCount}</dd>
                      <dt className="text-[var(--color-muted)]">Scenarios</dt><dd className="text-right">{scen > 0 ? `${scen} (random)` : "1 (fixed)"}</dd>
                      <dt className="text-[var(--color-muted)]">Time limit</dt><dd className="text-right">{a.timeLimitSeconds ? `${Math.round(a.timeLimitSeconds / 60)} min` : "None"}</dd>
                      <dt className="text-[var(--color-muted)]">Points for 100%</dt><dd className="text-right">{a.pointsPerRun}</dd>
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
        </section>
      )}
    </>
  );
}
