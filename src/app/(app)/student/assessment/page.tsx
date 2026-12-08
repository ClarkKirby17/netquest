import Link from "next/link";
import { Award, Check, Clock, Lock, Play, Terminal, Trophy } from "lucide-react";
import { requireRole } from "@/lib/guard";
import { certificateFor, finalTasksFor, finalUnlocked, type FinalTask, type LevelStanding } from "@/lib/game-assessments/final";
import { CLI_TOPOLOGIES, CLI_TOPOLOGY_KEYS, isCliLevel, isCliTopology, type CliTopology } from "@/lib/cli-levels";
import CliDiagram from "@/components/games/CliDiagram";
import { Card, Empty, Pill, Progress } from "@/components/ui";
import { cn } from "@/lib/utils";

/* The course's final assessment. One Net CLI game with every topology and
   level in it: the student picks a topology (Inter-Switch Connectivity,
   Router-to-Switch Integration, Star), then Easy, Medium or Hard; each run
   gets a random site of that pair. Opens once every module is complete.
   Points per level: 0 below the pass mark, else the score's percent of the
   level's points (best run counts). Passing all three earns the certificate. */
export default async function FinalAssessmentPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; topology?: string }>;
}) {
  const me = await requireRole("student");
  const sp = await searchParams;
  /* Sequential on purpose (small database pool, see db/index.ts). */
  const gate = await finalUnlocked(me.userId);
  const tasks = await finalTasksFor(me.userId);
  const cert = gate.unlocked ? await certificateFor(me.userId) : null;

  const main = tasks.find((t) => t.levels?.length) ?? null;
  const others = tasks.filter((t) => t !== main);

  return (
    <>
      {main ? (
        <Hero
          task={main}
          unlocked={gate.unlocked}
          gate={gate}
          topoKey={isCliTopology(sp.topology) ? sp.topology : null}
          levelKey={isCliLevel(sp.level) ? sp.level : null}
          certEarned={Boolean(cert?.earned)}
        />
      ) : tasks.length === 0 ? (
        <Card>
          <Empty icon={Terminal} title="No assessment tasks yet" body="Your instructor hasn't published the final assessment yet. Check back soon." />
        </Card>
      ) : null}

      {!main && !gate.unlocked && tasks.length > 0 && <LockedNote gate={gate} />}

      {others.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-semibold">{main ? "More assessment tasks" : "Assessment tasks"}</h2>
          <ul className="grid gap-4 md:grid-cols-3">
            {others.map((t) => (
              <li key={t.id}>
                <TaskCard t={t} unlocked={gate.unlocked} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!main && cert?.earned && <CertificateBanner />}
    </>
  );
}

/* ───────────────────────────── the hero ───────────────────────────── */

function Hero({
  task, unlocked, gate, topoKey, levelKey, certEarned,
}: {
  task: FinalTask;
  unlocked: boolean;
  gate: { done: number; total: number };
  topoKey: string | null;
  levelKey: string | null;
  certEarned: boolean;
}) {
  const levels = task.levels!;
  /* Topologies this game has (in the order of CLI_TOPOLOGIES); scenarios
     without a topology fall into one "Topology" group. */
  const all = levels.flatMap((l) => l.scenarios.map((s) => ({ ...s, level: l.key })));
  const topoKeys = [
    ...CLI_TOPOLOGY_KEYS.filter((k) => all.some((s) => s.topology === k)),
    ...(all.some((s) => !s.topology) ? [null] : []),
  ];
  const topo = topoKeys.includes(topoKey as CliTopology) ? (topoKey as CliTopology) : topoKeys[0] ?? null;
  const level = levels.find((l) => l.key === levelKey) ?? levels.find((l) => !l.passed) ?? levels[0];
  const inTopo = (l: LevelStanding) => l.scenarios.filter((s) => s.topology === topo);
  const preview = inTopo(level)[0] ?? level.scenarios[0];
  const passedCount = levels.filter((l) => l.passed).length;
  const topoLabel = (k: CliTopology | null) => (k ? CLI_TOPOLOGIES[k].label : "Topology");
  const startHref = (l: LevelStanding) => `${task.href}?level=${l.key}${topo ? `&topology=${topo}` : ""}`;

  return (
    <>
      <section className="relative -mx-1 overflow-hidden rounded-[22px] border border-[var(--color-line)] bg-[radial-gradient(120%_140%_at_85%_0%,rgba(0,201,255,.16),transparent_55%),radial-gradient(90%_120%_at_0%_100%,rgba(0,245,160,.12),transparent_60%),#07101b] px-6 py-10 sm:px-10 sm:py-14">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.07] [background-image:linear-gradient(var(--color-text)_1px,transparent_1px),linear-gradient(90deg,var(--color-text)_1px,transparent_1px)] [background-size:36px_36px]" />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="font-[family-name:var(--font-mono-src)] text-xs tracking-[.3em] text-[var(--color-signal)]">FINAL ASSESSMENT</p>
            <h1 className="mt-3 font-[family-name:var(--font-display-src)] text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl">
              {task.title}
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-[var(--color-muted)]">
              Configure real network devices from the command line. Pick a topology, choose how hard, and build it before the clock runs out.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <span className="inline-flex items-center gap-2">
                <Trophy size={16} className="text-[var(--color-signal)]" />
                <strong>{task.points}</strong>
                <span className="text-[var(--color-muted)]">/ {task.maxPoints} points</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Check size={16} className="text-[var(--color-signal)]" />
                <strong>{passedCount}</strong>
                <span className="text-[var(--color-muted)]">of {levels.length} levels passed</span>
              </span>
              <span className="text-[var(--color-muted)]">Pass at {task.passingScore}%</span>
            </div>

            {!unlocked && (
              <div className="mt-7 max-w-md rounded-[14px] border border-[var(--color-line)] bg-[rgba(5,9,16,.6)] p-4">
                <p className="flex items-center gap-2 font-semibold"><Lock size={16} /> Finish every module to open it</p>
                <div className="mt-3">
                  <Progress value={gate.total ? (gate.done / gate.total) * 100 : 0} label={`${gate.done} of ${gate.total} modules complete`} />
                </div>
              </div>
            )}
            {unlocked && certEarned && (
              <Link href="/certificate" className="btn btn-primary mt-7">
                <Award size={16} /> View your certificate
              </Link>
            )}
            {unlocked && !certEarned && (
              <p className="mt-7 text-sm text-[var(--color-muted)]">
                Pass Easy, Medium and Hard (on any topology) to earn your printable certificate.
              </p>
            )}
          </div>

          <div className="rounded-[16px] border border-[var(--color-line)] bg-[rgba(5,9,16,.55)] p-3 shadow-[0_30px_80px_rgba(0,0,0,.45)]">
            {preview && <CliDiagram objectives={preview.objectives} topology={preview.topology} className="block h-auto w-full rounded-[10px]" />}
            <p className="px-1 pt-2.5 text-xs text-[var(--color-muted)]">
              {topoLabel(topo)} · {level.label}. Each run gives you a different site with its own names and addresses.
            </p>
          </div>
        </div>
      </section>

      {/* 1. topology */}
      <section className="mt-8" aria-labelledby="topo-h">
        <h2 id="topo-h" className="mb-3 font-[family-name:var(--font-display-src)] text-xl font-bold">1. Pick a topology</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {topoKeys.map((k) => {
            const sample = levels.flatMap((l) => l.scenarios).find((s) => s.topology === k);
            const on = k === topo;
            return (
              <Link
                key={k ?? "none"}
                href={`/student/assessment?${k ? `topology=${k}&` : ""}level=${level.key}`}
                scroll={false}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "nq-card block p-3 transition-colors",
                  on ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)]" : "hover:border-[var(--color-muted)]"
                )}
              >
                <div className="overflow-hidden rounded-[10px] border border-[var(--color-line)]">
                  {sample && <CliDiagram objectives={sample.objectives} topology={sample.topology} className="block h-auto w-full" />}
                </div>
                <div className="px-1 pt-3 pb-1">
                  <h3 className="font-[family-name:var(--font-display-src)] text-lg font-bold">{topoLabel(k)}</h3>
                  {k && (
                    <>
                      <p className="mt-1 text-sm text-[var(--color-muted)]">{CLI_TOPOLOGIES[k].blurb}</p>
                      <p className="mt-1 text-xs text-[var(--color-muted)]">You configure {CLI_TOPOLOGIES[k].device}.</p>
                    </>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 2. level */}
      <section className="mt-10" aria-labelledby="levels-h">
        <h2 id="levels-h" className="font-[family-name:var(--font-display-src)] text-xl font-bold">2. Choose how hard</h2>
        <p className="mb-4 mt-1 text-sm text-[var(--color-muted)]">{topoLabel(topo)}: each level picks one of its sites at random.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {levels.map((l) => {
            const sites = inTopo(l);
            const on = l.key === level.key;
            return (
              <div
                key={l.key}
                className={cn("nq-card flex flex-col p-5", on && "border-[var(--color-signal)]")}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-[family-name:var(--font-display-src)] text-2xl font-bold">{l.label}</h3>
                  {l.passed ? <Pill tone="signal"><Check size={11} />passed</Pill> : l.runs ? <Pill tone="warn">best {l.bestPercent}%</Pill> : null}
                </div>
                <p className="mt-1.5 text-sm text-[var(--color-muted)]">{l.blurb}</p>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-[var(--color-muted)]">Time</dt>
                    <dd className="font-semibold"><Clock size={12} className="mr-1 inline" />{l.minutes} min</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--color-muted)]">Tasks</dt>
                    <dd className="font-semibold">{sites[0]?.objectives.length ?? "–"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--color-muted)]">Points</dt>
                    <dd className="font-semibold text-[var(--color-signal)]">{l.points} / {l.maxPoints}</dd>
                  </div>
                </dl>
                <div className="mt-auto pt-5">
                  {!unlocked ? (
                    <span className="btn btn-ghost pointer-events-none w-full justify-center opacity-60"><Lock size={16} /> Locked</span>
                  ) : sites.length ? (
                    <Link href={startHref(l)} className={cn("btn w-full justify-center", on ? "btn-primary" : "btn-ghost")}>
                      <Play size={16} /> Start {l.label}
                    </Link>
                  ) : (
                    <span className="block text-center text-sm text-[var(--color-muted)]">Not available for this topology yet.</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <p className="mt-8 max-w-2xl text-sm text-[var(--color-muted)]">
        Points: below the pass mark earns 0; at or above it you earn your score&apos;s percent of the level&apos;s points (80% of 100 = 80).
        Each level counts your best run on any topology, so playing again only adds points if you beat it.
      </p>
    </>
  );
}

/* ─────────────────────── other (single) tasks ─────────────────────── */

function TaskCard({ t, unlocked }: { t: FinalTask; unlocked: boolean }) {
  const body = (
    <Card hover={unlocked} className={unlocked ? "flex h-full flex-col p-5" : "flex h-full flex-col p-5 opacity-55"}>
      <div className="flex items-center gap-2">
        <Terminal size={16} className="text-[var(--color-signal)]" />
        {t.passed && <Pill tone="signal"><Check size={11} />passed</Pill>}
        {!unlocked && <Pill><Lock size={11} />locked</Pill>}
        {t.inProgress && unlocked && <Pill tone="warn">in progress</Pill>}
      </div>
      <h3 className="mt-2 font-[family-name:var(--font-display-src)] text-lg font-bold">{t.title}</h3>
      {t.description && <p className="mt-1 text-sm text-[var(--color-muted)]">{t.description}</p>}
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-[var(--color-muted)]">Objectives</dt><dd className="text-right">{t.objectives}</dd>
        <dt className="text-[var(--color-muted)]">Time</dt>
        <dd className="text-right">{t.timeLimitSeconds ? `${Math.round(t.timeLimitSeconds / 60)} min` : "No limit"}</dd>
        <dt className="text-[var(--color-muted)]">Best score</dt><dd className="text-right">{t.runs ? `${t.bestPercent}%` : "Not tried"}</dd>
        <dt className="text-[var(--color-muted)]">Points</dt><dd className="text-right font-semibold text-[var(--color-signal)]">{t.points} / {t.maxPoints}</dd>
      </dl>
      {unlocked && (
        <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium text-[var(--color-signal)]">
          <Play size={14} /> {t.inProgress ? "Continue" : t.runs ? "Play again" : "Start"}
        </span>
      )}
    </Card>
  );
  return unlocked ? <Link href={t.href} className="block h-full">{body}</Link> : body;
}

function LockedNote({ gate }: { gate: { done: number; total: number } }) {
  return (
    <Card className="mb-4 p-5">
      <p className="flex items-center gap-2 font-semibold"><Lock size={16} /> Finish every module to open the final assessment</p>
      <div className="mt-3 max-w-sm">
        <Progress value={gate.total ? (gate.done / gate.total) * 100 : 0} label={`${gate.done} of ${gate.total} modules complete`} />
      </div>
    </Card>
  );
}

function CertificateBanner() {
  return (
    <Card className="mt-6 p-5">
      <div className="flex flex-wrap items-center gap-4">
        <Award size={26} className="text-[var(--color-signal)]" />
        <p className="min-w-0 flex-1 font-semibold">You passed the final assessment. Your certificate is ready.</p>
        <Link href="/certificate" className="btn btn-primary">View certificate</Link>
      </div>
    </Card>
  );
}
