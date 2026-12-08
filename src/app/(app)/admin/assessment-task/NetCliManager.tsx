import Link from "next/link";
import { eq } from "drizzle-orm";
import { Copy, Pencil, Play, Plus, Settings2, Trash2, Users } from "lucide-react";
import { db, gameCliObjectives } from "@/db";
import type { GameAssessment } from "@/db/schema";
import { describeObjective, type PlayableObjective } from "@/lib/cli-types";
import {
  CLI_LEVELS, CLI_LEVEL_KEYS, CLI_TOPOLOGIES, CLI_TOPOLOGY_KEYS, levelConfig, scenarioList, type CliLevel,
} from "@/lib/cli-levels";
import CliDiagram from "@/components/games/CliDiagram";
import { Pill } from "@/components/ui";
import SubmitButton from "@/components/ui/SubmitButton";
import { inputCx, labelCx } from "@/components/game-assessments/styles";
import { cn } from "@/lib/utils";
import { deleteScenario, duplicateScenario, saveLevelSettings } from "./actions";

/* NET CLI, managed per level: Easy | Medium | Hard tabs, each with its own
   time limit and points, and its sites grouped by topology. */
export default async function NetCliManager({
  a, level, players, passers,
}: {
  a: GameAssessment;
  level: CliLevel;
  players: number;
  passers: number;
}) {
  const scen = scenarioList(a.cliScenarios);
  const rows = await db
    .select()
    .from(gameCliObjectives)
    .where(eq(gameCliObjectives.assessmentId, a.id));
  /* Each scenario's tasks (shared variant-0 tasks, if any, are part of every scenario). */
  const tasksOf = (v: number): PlayableObjective[] =>
    rows
      .filter((r) => r.variant === v || r.variant === 0)
      .sort((x, y) => x.sortOrder - y.sortOrder || x.id - y.id)
      .map((r) => ({ id: r.id, kind: r.kind, iface: r.iface, value: r.value, value2: r.value2, label: describeObjective(r) }));
  const shared = rows.filter((r) => r.variant === 0).length;
  const cfg = levelConfig(a.cliLevels, level);
  const countIn = (l: CliLevel) => scen.filter((s) => s?.level === l).length;
  const base = `/admin/assessment-task/${a.id}`;

  return (
    <section className="nq-card overflow-hidden">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-line)] p-5 sm:p-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-[family-name:var(--font-display-src)] text-2xl font-bold">{a.title}</h2>
            {a.status === "published" ? <Pill tone="signal">published</Pill> : <Pill>draft</Pill>}
          </div>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Pass at {a.passingScore}% · <Users size={12} className="inline" /> {players} played · {passers} passed a level
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}?tab=details`} className="btn btn-ghost px-3 py-1.5 text-[.85rem]">
            <Settings2 size={14} /> Details &amp; publishing
          </Link>
          <Link href={`${base}?tab=settings`} className="btn btn-ghost px-3 py-1.5 text-[.85rem]">
            <Settings2 size={14} /> Pass mark &amp; rules
          </Link>
          <Link href={`${base}?tab=preview`} className="btn btn-ghost px-3 py-1.5 text-[.85rem]">
            <Play size={14} /> Preview
          </Link>
        </div>
      </div>

      {/* level tabs */}
      <nav className="flex gap-1 border-b border-[var(--color-line)] px-3 sm:px-5" aria-label="Level">
        {CLI_LEVEL_KEYS.map((l) => (
          <Link
            key={l}
            href={`/admin/assessment-task?level=${l}`}
            scroll={false}
            aria-current={l === level ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-5 py-3.5 text-[.95rem] transition-colors",
              l === level
                ? "border-[var(--color-signal)] font-semibold text-[var(--color-text)]"
                : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]"
            )}
          >
            {CLI_LEVELS[l].label}
            <span className="ml-2 font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">{countIn(l)}</span>
          </Link>
        ))}
      </nav>

      <div className="space-y-8 p-5 sm:p-6">
        {/* level settings */}
        <form action={saveLevelSettings} className="flex flex-wrap items-end gap-4 rounded-[12px] border border-[var(--color-line)] p-4">
          <input type="hidden" name="assessmentId" value={a.id} />
          <input type="hidden" name="level" value={level} />
          <div>
            <label htmlFor="lv-min" className={labelCx}>{cfg.label}: time limit (minutes)</label>
            <input id="lv-min" name="minutes" type="number" min={1} max={180} required defaultValue={cfg.minutes} className={cn(inputCx, "w-36")} />
          </div>
          <div>
            <label htmlFor="lv-pts" className={labelCx}>Points for 100%</label>
            <input id="lv-pts" name="points" type="number" min={0} max={1000} required defaultValue={cfg.points} className={cn(inputCx, "w-36")} />
          </div>
          <SubmitButton className="btn btn-primary">Save {cfg.label} settings</SubmitButton>
          <p className="basis-full text-xs text-[var(--color-muted)]">
            Students earn their score&apos;s percent of these points once they pass (best run on any topology counts).
          </p>
        </form>

        {shared > 0 && (
          <p className="rounded-[10px] border border-[rgba(255,184,77,.3)] bg-[rgba(255,184,77,.08)] px-4 py-3 text-sm text-[var(--color-warn)]">
            {shared} task{shared === 1 ? " applies" : "s apply"} to every site (added on the old Objectives tab). They show in each site below.
          </p>
        )}

        {/* topologies and their sites */}
        {CLI_TOPOLOGY_KEYS.map((t) => {
          const sites = scen.flatMap((s, i) => (s && s.level === level && s.topology === t ? [{ ...s, v: i + 1 }] : []));
          return (
            <div key={t}>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3 className="font-[family-name:var(--font-display-src)] text-lg font-bold">{CLI_TOPOLOGIES[t].label}</h3>
                  <p className="text-sm text-[var(--color-muted)]">
                    Students configure {CLI_TOPOLOGIES[t].device}. {sites.length} site{sites.length === 1 ? "" : "s"}: each {cfg.label} run picks one at random.
                  </p>
                </div>
                <Link href={`${base}/scenario?level=${level}&topology=${t}`} className="btn btn-ghost px-3 py-1.5 text-[.85rem]">
                  <Plus size={14} /> Add site
                </Link>
              </div>

              {sites.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-[var(--color-line)] px-4 py-6 text-center text-sm text-[var(--color-muted)]">
                  No {cfg.label} sites yet. Students can&apos;t pick {CLI_TOPOLOGIES[t].label} at {cfg.label} until you add one.
                </p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {sites.map((s) => {
                    const tasks = tasksOf(s.v);
                    return (
                      <li key={s.v} className="rounded-[12px] border border-[var(--color-line)] p-3">
                        <div className="overflow-hidden rounded-[8px] border border-[var(--color-line)]">
                          <CliDiagram objectives={tasks} topology={t} className="block h-auto w-full" />
                        </div>
                        <div className="mt-3 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{s.title}</p>
                            <p className="text-xs text-[var(--color-muted)]">{tasks.length} tasks</p>
                          </div>
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs text-[var(--color-muted)]">{s.briefing}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Link href={`${base}/scenario?v=${s.v}`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                            <Pencil size={13} /> Edit
                          </Link>
                          <form action={duplicateScenario}>
                            <input type="hidden" name="assessmentId" value={a.id} />
                            <input type="hidden" name="variant" value={s.v} />
                            <SubmitButton className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                              <Copy size={13} /> Duplicate
                            </SubmitButton>
                          </form>
                          <details className="group relative">
                            <summary className="btn btn-ghost list-none px-3 py-1.5 text-[.82rem] text-[var(--color-alert)] [&::-webkit-details-marker]:hidden">
                              <Trash2 size={13} /> Delete
                            </summary>
                            <form action={deleteScenario} className="absolute right-0 z-10 mt-2 w-56 rounded-[10px] border border-[var(--color-line)] bg-[var(--color-raised)] p-3 shadow-lg">
                              <input type="hidden" name="assessmentId" value={a.id} />
                              <input type="hidden" name="variant" value={s.v} />
                              <p className="text-xs text-[var(--color-muted)]">Delete &ldquo;{s.title}&rdquo; and its tasks? Students&apos; past runs keep their scores.</p>
                              <SubmitButton className="btn mt-2 w-full justify-center border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] text-[var(--color-alert)]">
                                Delete site
                              </SubmitButton>
                            </form>
                          </details>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
