import { and, desc, eq } from "drizzle-orm";
import { AlertTriangle, Trophy } from "lucide-react";
import { db, users, studentProfiles, sections, gamification } from "@/db";
import { requireRole } from "@/lib/guard";
import { Card, CardHead, PageHead, Table, Th, Td, Empty } from "@/components/ui";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import { inputCx, labelCx } from "@/components/game-assessments/styles";
import { resetClassLeaderboard } from "../actions";
import SubmitButton from "@/components/ui/SubmitButton";

/* The professor's own class ranking, with the reset in a danger zone. */
export default async function InstructorLeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const me = await requireRole("instructor");
  const sp = await searchParams;

  const rows = await db
    .select({
      id: users.id,
      name: users.fullName,
      section: sections.name,
      points: studentProfiles.totalPoints,
      badges: studentProfiles.badgeCount,
      level: gamification.level,
    })
    .from(studentProfiles)
    .innerJoin(users, eq(users.id, studentProfiles.userId))
    .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
    .leftJoin(gamification, eq(gamification.userId, studentProfiles.userId))
    .where(and(eq(studentProfiles.instructorId, me.userId), eq(users.status, "active")))
    .orderBy(desc(studentProfiles.totalPoints), users.fullName);

  const totalPoints = rows.reduce((n, r) => n + r.points, 0);

  return (
    <>
      <PageHead
        eyebrow="your class"
        title="Class leaderboard"
        sub="Ranked by points. Students see this ranking on their own Leaderboard page."
      />

      <FlashBanner saved={sp.saved} error={sp.error} />

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHead title="Standings" sub={`${rows.length} active student${rows.length === 1 ? "" : "s"} · ${totalPoints} points in total`} />
          {rows.length === 0 ? (
            <Empty icon={Trophy} title="No students yet" body="Approved students appear here as they earn points." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th className="w-14">Rank</Th>
                  <Th>Student</Th>
                  <Th>Section</Th>
                  <Th className="text-right">Level</Th>
                  <Th className="text-right">Badges</Th>
                  <Th className="text-right">Points</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <Td className="font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">#{i + 1}</Td>
                    <Td className="font-medium">{r.name}</Td>
                    <Td className="text-[var(--color-muted)]">{r.section}</Td>
                    <Td className="text-right">{r.level ?? 1}</Td>
                    <Td className="text-right">{r.badges}</Td>
                    <Td className="text-right font-semibold text-[var(--color-signal)]">{r.points}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="h-fit p-5">
          <h2 className="flex items-center gap-2 text-[.95rem] font-semibold text-[var(--color-alert)]">
            <AlertTriangle size={16} aria-hidden /> Reset leaderboard
          </h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Sets every one of <strong className="text-[var(--color-text)]">your</strong> students&apos; points back to 0, for
            example at the start of a new term. Other professors&apos; classes aren&apos;t affected.
          </p>
          <ul className="mt-3 space-y-1 text-sm text-[var(--color-muted)]">
            <li>• <strong className="text-[var(--color-alert)]">Permanent:</strong> erased points can&apos;t be restored.</li>
            <li>• Kept: levels, XP, badges, lesson and module progress, game attempts.</li>
            <li>• Your students get a notification, and the reset is recorded in the audit log.</li>
          </ul>

          <form action={resetClassLeaderboard} className="mt-5 space-y-3">
            <div>
              <label htmlFor="reason" className={labelCx}>
                Reason <span className="normal-case tracking-normal">(optional, shown to students)</span>
              </label>
              <input id="reason" name="reason" maxLength={200} placeholder="New semester" className={inputCx} />
            </div>
            <div>
              <label htmlFor="confirm" className={labelCx}>Type RESET to confirm</label>
              <input id="confirm" name="confirm" required pattern="RESET" autoComplete="off" className={inputCx} />
            </div>
            <SubmitButton
              disabled={rows.length === 0}
              className="btn w-full justify-center border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] text-[var(--color-alert)] hover:bg-[rgba(255,77,109,.16)] disabled:opacity-50"
            >
              Erase all points for my class
            </SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
