import Link from "next/link";
import { and, count, eq, ilike, or } from "drizzle-orm";
import { Users, Search, UserPlus, AlertTriangle } from "lucide-react";
import { db, users, studentProfiles, sections, lessons, lessonProgress, modules } from "@/db";
import { requireRole } from "@/lib/guard";
import { Card, CardHead, PageHead, Table, Th, Td, Progress, Empty } from "@/components/ui";
import ResetPasswordInline from "@/components/app/ResetPasswordInline";
import { resetStudentPassword } from "../actions";
import SubmitButton from "@/components/ui/SubmitButton";
import { stuckGames } from "@/lib/game-assessments/roster";
import { cn } from "@/lib/utils";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const me = await requireRole("instructor");
  const { q: rawQ, filter } = await searchParams;
  const q = (rawQ ?? "").trim();
  const needsHelp = filter === "stuck";

  const [{ n: totalLessons }] = await db
    .select({ n: count() })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .where(eq(modules.isPublished, true));

  const roster = await db
    .select({
      id: users.id,
      name: users.fullName,
      email: users.email,
      section: sections.name,
      points: studentProfiles.totalPoints })
    .from(users)
    .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
    .where(
      and(
        eq(studentProfiles.instructorId, me.userId),
        eq(users.status, "active"),
        q ? or(ilike(users.fullName, `%${q}%`), ilike(users.email, `%${q}%`)) : undefined
      )
    )
    .orderBy(users.fullName);

  /* Students out of attempts on a graded game. */
  const stuck = await stuckGames(roster.map((s) => s.id));
  const stuckOf = (id: number) => stuck.filter((g) => g.userId === id);
  const shown = needsHelp ? roster.filter((s) => stuckOf(s.id).length > 0) : roster;

  const withProgress = await Promise.all(
    shown.map(async (s) => {
      const [{ n }] = await db
        .select({ n: count() })
        .from(lessonProgress)
        .where(and(eq(lessonProgress.userId, s.id), eq(lessonProgress.completed, true)));
      return { ...s, done: Number(n), pct: totalLessons ? Math.round((Number(n) / Number(totalLessons)) * 100) : 0 };
    })
  );

  return (
    <>
      <PageHead
        eyebrow="your class"
        title="Students"
        sub="Active students assigned to you."
        action={
          <Link href="/instructor/students/add" className="btn btn-primary px-4 py-2 text-sm">
            <UserPlus size={15} /> Add students
          </Link>
        }
      />

      <Card className="mb-4 p-4">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="q" className="mb-1.5 block font-[family-name:var(--font-mono-src)] text-xs uppercase tracking-[.14em] text-[var(--color-muted)]">
              Search your roster
            </label>
            <input
              id="q"
              name="q"
              defaultValue={q}
              placeholder="name or email"
              className="w-full rounded-[8px] border border-[var(--color-line)] bg-[rgba(255,255,255,.03)] px-3 py-2 text-sm outline-none focus:border-[var(--color-signal)]"
            />
          </div>
          <SubmitButton className="btn btn-primary px-4 py-2 text-sm"><Search size={14} /> Search</SubmitButton>
          <Link href="/instructor/students" className="btn btn-ghost px-4 py-2 text-sm">Reset</Link>
        </form>
        <div className="mt-3 flex gap-2 text-sm">
          <Link
            href="/instructor/students"
            className={cn("inline-flex min-h-10 items-center rounded-full px-3.5", !needsHelp ? "bg-[var(--color-signal-soft)] text-[var(--color-signal)]" : "text-[var(--color-muted)] hover:text-[var(--color-text)]")}
          >
            Everyone
          </Link>
          <Link
            href="/instructor/students?filter=stuck"
            className={cn("inline-flex min-h-10 items-center rounded-full px-3.5", needsHelp ? "bg-[rgba(255,184,77,.12)] text-[var(--color-warn)]" : "text-[var(--color-muted)] hover:text-[var(--color-text)]")}
          >
            Needs help ({new Set(stuck.map((g) => g.userId)).size})
          </Link>
        </div>
      </Card>
      <Card>
        <CardHead title={needsHelp ? "Needs help" : "Roster"} sub={needsHelp ? `${withProgress.length} out of attempts on a graded game` : `${withProgress.length} active`} />
        {withProgress.length === 0 ? (
          needsHelp ? (
            <Empty icon={Users} title="Nobody is stuck" body="Students who use every attempt on a module game show up here." />
          ) : (
            <Empty icon={Users} title="No active students yet" body="Approved students appear here. Use Add students to enroll your class yourself." />
          )
        ) : (
          <Table>
            <thead>
              <tr><Th>Student</Th><Th>Section</Th><Th>Points</Th><Th>Lessons</Th><Th className="w-52">Progress</Th><Th className="text-right">Password</Th></tr>
            </thead>
            <tbody>
              {withProgress.map((s) => (
                <tr key={s.id}>
                  <Td>
                    <Link href={`/instructor/students/${s.id}`} className="font-medium hover:text-[var(--color-signal)]">{s.name}</Link>
                    <div className="text-xs text-[var(--color-muted)]">{s.email}</div>
                    {stuckOf(s.id).map((g) => (
                      <div key={g.assessmentId} className="mt-1 flex items-center gap-1 text-xs text-[var(--color-warn)]">
                        <AlertTriangle size={12} /> Out of attempts: {g.title}
                      </div>
                    ))}
                  </Td>
                  <Td className="text-[var(--color-muted)]">{s.section}</Td>
                  <Td><span className="font-[family-name:var(--font-mono-src)] text-[var(--color-signal)]">{s.points}</span></Td>
                  <Td className="text-[var(--color-muted)]">{s.done}/{Number(totalLessons)}</Td>
                  <Td><Progress value={s.pct} /></Td>
                  <Td className="text-right">
                    <ResetPasswordInline
                      action={resetStudentPassword}
                      idName="userId"
                      id={s.id}
                      name={s.name}
                    />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
