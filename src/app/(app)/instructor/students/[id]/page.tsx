import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { db, users, studentProfiles, courses, sections, gameAssessments, modules } from "@/db";
import { requireRole } from "@/lib/guard";
import { Card, CardHead, Table, Th, Td, Pill, Progress } from "@/components/ui";
import SubmitButton from "@/components/ui/SubmitButton";
import { overallStats } from "@/lib/learning";
import { studentState, type GameStatus } from "@/lib/game-assessments/engine";
import { stamp } from "@/lib/when";
import { approveStudent, rejectStudent, resetGameAttempts, verifyStudentEmail } from "../../actions";

const STATUS: Record<GameStatus, { label: string; tone: "signal" | "wire" | "warn" | "alert" | "muted" }> = {
  locked: { label: "Locked", tone: "muted" },
  not_started: { label: "Not started", tone: "muted" },
  available: { label: "Can retry", tone: "wire" },
  in_progress: { label: "Playing now", tone: "wire" },
  interrupted: { label: "Paused", tone: "warn" },
  passed: { label: "Passed", tone: "signal" },
  failed: { label: "Out of attempts", tone: "alert" },
  cooldown: { label: "Waiting to retry", tone: "warn" },
};

/* One student, as their instructor sees them: who they are, where they
   are in the course, and how each graded game is going. Opened from the
   roster and from the bell. */
export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRole("instructor");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [s] = await db
    .select({
      id: users.id,
      name: users.fullName,
      email: users.email,
      status: users.status,
      verified: users.emailVerifiedAt,
      createdAt: users.createdAt,
      lastLogin: users.lastLoginAt,
      course: courses.name,
      section: sections.name,
      points: studentProfiles.totalPoints,
      badges: studentProfiles.badgeCount,
    })
    .from(users)
    .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .innerJoin(courses, eq(courses.id, studentProfiles.courseId))
    .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
    .where(and(eq(users.id, id), eq(studentProfiles.instructorId, me.userId)));
  if (!s) notFound();

  const back = `/instructor/students/${id}`;
  const pending = s.status === "pending";

  /* Progress and games only mean something once the account is active. */
  const stats = pending ? null : await overallStats(id);
  const games = pending
    ? []
    : await db
        .select({ a: gameAssessments, moduleNumber: modules.moduleNumber })
        .from(gameAssessments)
        .leftJoin(modules, eq(modules.id, gameAssessments.moduleId))
        .where(
          and(
            eq(gameAssessments.status, "published"),
            or(eq(gameAssessments.kind, "module"), and(eq(gameAssessments.kind, "arcade"), inArray(gameAssessments.game, ["net-cli"])))
          )
        )
        .orderBy(asc(modules.moduleNumber), asc(gameAssessments.id));
  /* Sequential on purpose: the database pool is small. */
  const rows: { title: string; where: string; state: Awaited<ReturnType<typeof studentState>>; id: number; max: number }[] = [];
  for (const g of games) {
    rows.push({
      id: g.a.id,
      title: g.a.title,
      where: g.moduleNumber ? `Module ${g.moduleNumber}` : "Final assessment",
      max: g.a.maxAttempts,
      state: await studentState(id, g.a),
    });
  }

  return (
    <>
      <Link href="/instructor/students" className="mb-4 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] hover:text-[var(--color-signal)]">
        <ArrowLeft size={14} /> Students
      </Link>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">{s.name}</h1>
          <p className="mt-1 text-[var(--color-muted)]">{s.email}</p>
        </div>
        <Pill tone={pending ? "warn" : s.status === "active" ? "signal" : "muted"}>{pending ? "waiting for approval" : s.status}</Pill>
      </div>

      <Card className="mb-4">
        <CardHead title="Details" />
        <dl className="grid gap-x-8 gap-y-3 p-5 text-sm sm:grid-cols-2">
          <Detail label="Course and section" value={`${s.course} · ${s.section}`} />
          <Detail label="Registered" value={stamp(s.createdAt)} />
          <Detail label="Email" value={s.verified ? "Verified" : "Not verified yet"} />
          <Detail label="Last signed in" value={s.lastLogin ? stamp(s.lastLogin) : "Never"} />
          {!pending && <Detail label="Points" value={String(s.points)} />}
          {!pending && <Detail label="Badges" value={String(s.badges)} />}
        </dl>

        {pending && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-line)] p-5">
            <p className="mr-auto text-sm text-[var(--color-muted)]">This student registered for your section and needs your approval to sign in.</p>
            {!s.verified && (
              <form action={verifyStudentEmail}>
                <input type="hidden" name="userId" value={s.id} />
                <SubmitButton className="btn btn-ghost px-3 py-1.5 text-[.82rem]">Verify email manually</SubmitButton>
              </form>
            )}
            <form action={approveStudent}>
              <input type="hidden" name="userId" value={s.id} />
              <input type="hidden" name="then" value={back} />
              <SubmitButton className="btn btn-primary px-3 py-1.5 text-[.82rem]">Approve</SubmitButton>
            </form>
            <form action={rejectStudent}>
              <input type="hidden" name="userId" value={s.id} />
              <input type="hidden" name="then" value="/instructor/approvals" />
              <SubmitButton className="btn border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] px-3 py-1.5 text-[.82rem] text-[var(--color-alert)] hover:bg-[rgba(255,77,109,.16)]">
                Reject
              </SubmitButton>
            </form>
          </div>
        )}
      </Card>

      {stats && (
        <Card className="mb-4">
          <CardHead title="Course progress" sub={`${stats.modulesDone} of ${stats.modulesTotal} modules complete`} />
          <div className="p-5">
            <Progress value={stats.percent} label={`${stats.lessonsDone} of ${stats.lessonsTotal} lessons`} />
          </div>
        </Card>
      )}

      {!pending && (
        <Card>
          <CardHead title="Graded games" sub="Module games and the final assessment" />
          {rows.length === 0 ? (
            <p className="p-5 text-sm text-[var(--color-muted)]">No graded games are published yet.</p>
          ) : (
            <Table>
              <thead>
                <tr><Th>Game</Th><Th>Status</Th><Th>Best</Th><Th>Attempts</Th><Th className="text-right">Action</Th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <Td>
                      <div className="font-medium">{r.title}</div>
                      <div className="text-xs text-[var(--color-muted)]">{r.where}</div>
                    </Td>
                    <Td>
                      <Pill tone={STATUS[r.state.status].tone}>{STATUS[r.state.status].label}</Pill>
                      {r.state.retryAt && <div className="mt-1 text-xs text-[var(--color-muted)]">from {stamp(r.state.retryAt)}</div>}
                    </Td>
                    <Td className="font-[family-name:var(--font-mono-src)]">{r.state.attemptsUsed ? `${r.state.bestPercent}%` : "—"}</Td>
                    <Td className="text-[var(--color-muted)]">{r.state.attemptsUsed}{r.max > 0 ? ` of ${r.max}` : ""}</Td>
                    <Td className="text-right">
                      {r.state.status === "failed" || r.state.status === "cooldown" ? (
                        <form action={resetGameAttempts}>
                          <input type="hidden" name="userId" value={s.id} />
                          <input type="hidden" name="assessmentId" value={r.id} />
                          <SubmitButton className="btn btn-ghost px-2.5 py-1 text-[.75rem]" title="Their failed attempts stop counting, so they can play again now">
                            <RotateCcw size={13} /> Reset attempts
                          </SubmitButton>
                        </form>
                      ) : null}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}
