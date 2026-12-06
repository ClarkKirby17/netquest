import Link from "next/link";
import { Award, Check, Clock, Lock, Play, Terminal } from "lucide-react";
import { requireRole } from "@/lib/guard";
import { certificateFor, finalTasksFor, finalUnlocked } from "@/lib/game-assessments/final";
import { Card, Empty, PageHead, Pill, Progress } from "@/components/ui";

/* The course's final assessment: the Net CLI tasks. They open once every
   module is complete. Points: 0 below the pass mark, otherwise the score's
   percent of the task's points (best run counts). */
export default async function FinalAssessmentPage() {
  const me = await requireRole("student");
  /* Sequential on purpose (small database pool, see db/index.ts). */
  const gate = await finalUnlocked(me.userId);
  const tasks = await finalTasksFor(me.userId);
  const cert = gate.unlocked ? await certificateFor(me.userId) : null;

  return (
    <>
      <PageHead
        eyebrow="final assessment"
        title="Assessment task"
        sub="Configure real network devices from the command line. Each run gives you a different scenario."
      />

      {!gate.unlocked && (
        <Card className="mb-4 p-5">
          <div className="flex items-start gap-3">
            <Lock size={18} className="mt-0.5 shrink-0 text-[var(--color-muted)]" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">Finish every module to open the final assessment</h2>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                Complete each module&apos;s lessons and pass its game. The tasks below open when all {gate.total} are done.
              </p>
              <div className="mt-3 max-w-sm">
                <Progress value={gate.total ? (gate.done / gate.total) * 100 : 0} label={`${gate.done} of ${gate.total} modules complete`} />
              </div>
            </div>
          </div>
        </Card>
      )}

      {cert?.earned && (
        <Card className="mb-4 border-[rgba(0,245,160,.35)] p-5">
          <div className="flex flex-wrap items-center gap-4">
            <Award size={26} className="text-[var(--color-signal)]" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">You passed every level. Your certificate is ready.</h2>
              <p className="mt-0.5 text-sm text-[var(--color-muted)]">Open it to print it or save it as a PDF.</p>
            </div>
            <Link href="/certificate" className="btn btn-primary">View certificate</Link>
          </div>
        </Card>
      )}
      {cert && !cert.earned && tasks.length > 0 && (
        <p className="mb-4 text-sm text-[var(--color-muted)]">
          Pass all {tasks.length} levels to earn your printable Net CLI certificate ({cert.tasks.filter((t) => t.passed).length} of {tasks.length} passed).
        </p>
      )}

      {tasks.length === 0 ? (
        <Card>
          <Empty icon={Terminal} title="No assessment tasks yet" body="Your instructor hasn't published the final assessment yet. Check back soon." />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-3">
          {tasks.map((t) => {
            const body = (
              <Card hover={gate.unlocked} className={gate.unlocked ? "flex h-full flex-col p-5" : "flex h-full flex-col p-5 opacity-55"}>
                <div className="flex items-center gap-2">
                  <Terminal size={16} className="text-[var(--color-signal)]" />
                  {t.passed && <Pill tone="signal"><Check size={11} />passed</Pill>}
                  {!gate.unlocked && <Pill><Lock size={11} />locked</Pill>}
                  {t.inProgress && gate.unlocked && <Pill tone="warn">in progress</Pill>}
                </div>
                <h3 className="mt-2 font-[family-name:var(--font-display-src)] text-lg font-bold">{t.title}</h3>
                <p className="mt-1 text-sm text-[var(--color-muted)]">{t.description}</p>

                <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                  <dt className="text-[var(--color-muted)]">Objectives</dt><dd className="text-right">{t.objectives}</dd>
                  <dt className="text-[var(--color-muted)]">Time</dt>
                  <dd className="text-right">{t.timeLimitSeconds ? <><Clock size={12} className="mr-1 inline" />{Math.round(t.timeLimitSeconds / 60)} min</> : "No limit"}</dd>
                  <dt className="text-[var(--color-muted)]">Pass at</dt><dd className="text-right">{t.passingScore}%</dd>
                  <dt className="text-[var(--color-muted)]">Best score</dt><dd className="text-right">{t.runs ? `${t.bestPercent}%` : "Not tried"}</dd>
                  <dt className="text-[var(--color-muted)]">Points</dt><dd className="text-right font-semibold text-[var(--color-signal)]">{t.points} / {t.maxPoints}</dd>
                </dl>

                {gate.unlocked && (
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium text-[var(--color-signal)]">
                    <Play size={14} /> {t.inProgress ? "Continue" : t.runs ? "Try another scenario" : "Start"}
                  </span>
                )}
              </Card>
            );
            return (
              <li key={t.id}>
                {gate.unlocked ? (
                  <Link href={t.href} className="block h-full">{body}</Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-6 max-w-2xl text-sm text-[var(--color-muted)]">
        Points: below the pass mark earns 0; at or above it you earn your score&apos;s percent of the task&apos;s points (80% of 100 = 80).
        Playing again only adds points if you beat your best score.
      </p>
    </>
  );
}
