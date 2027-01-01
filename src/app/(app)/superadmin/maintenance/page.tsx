import { and, count, eq, lt } from "drizzle-orm";
import { Database, RotateCcw, Trash2 } from "lucide-react";
import {
  db, users, studentProfiles, modules, lessons, gameSessions, gameScores,
  notifications, auditLogs, verificationCodes, passwordResets, cliMissions } from "@/db";
import { requireRole } from "@/lib/guard";
import { Card, CardHead, PageHead, StatTile, Table, Th, Td } from "@/components/ui";
import { resetAllProgress, runPurge } from "../actions";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import { inputCx, labelCx } from "@/components/game-assessments/styles";
import SubmitButton from "@/components/ui/SubmitButton";

export default async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireRole("superadmin");
  const sp = await searchParams;

  /* Sequential on purpose — see the note in lib/reports.ts. These are
     count(*) over small tables, so the total cost is a rounding error
     next to the risk of pipelining parameterised queries. */
  const now = new Date();
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
  const one = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);

  const userCount = await one(db.select({ n: count() }).from(users));
  const attemptCount = await one(db.select({ n: count() }).from(gameSessions));
  const runCount = await one(db.select({ n: count() }).from(gameScores));
  const auditCount = await one(db.select({ n: count() }).from(auditLogs));

  const studentCount = await one(db.select({ n: count() }).from(studentProfiles));
  const moduleCount = await one(db.select({ n: count() }).from(modules));
  const lessonCount = await one(db.select({ n: count() }).from(lessons));
  const missionCount = await one(db.select({ n: count() }).from(cliMissions));
  const notifCount = await one(db.select({ n: count() }).from(notifications));

  const staleCodes = await one(
    db.select({ n: count() }).from(verificationCodes).where(lt(verificationCodes.expiresAt, now))
  );
  const staleResets = await one(
    db.select({ n: count() }).from(passwordResets).where(lt(passwordResets.expiresAt, now))
  );
  const oldNotifs = await one(
    db.select({ n: count() }).from(notifications)
      .where(and(eq(notifications.isRead, true), lt(notifications.createdAt, daysAgo(30))))
  );
  const oldAudits = await one(
    db.select({ n: count() }).from(auditLogs).where(lt(auditLogs.createdAt, daysAgo(90)))
  );

  const tables = [
    ["users", userCount],
    ["student_profiles", studentCount],
    ["modules", moduleCount],
    ["lessons", lessonCount],
    ["game_sessions", attemptCount],
    ["game_scores", runCount],
    ["cli_missions", missionCount],
    ["notifications", notifCount],
    ["audit_logs", auditCount],
  ] as const;

  const purges = [
    { key: "codes", label: "Expired verification codes", eligible: staleCodes },
    { key: "resets", label: "Expired password-reset tokens", eligible: staleResets },
    { key: "notifications", label: "Read notifications older than 30 days", eligible: oldNotifs },
    { key: "audits", label: "Audit entries older than 90 days", eligible: oldAudits },
  ];

  return (
    <>
      <PageHead
        eyebrow="system"
        title="Database maintenance"
        sub="Row counts and safe cleanups. Only the reset at the bottom touches learning progress or scores."
      />

      <FlashBanner saved={sp.saved} error={sp.error} />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile icon={Database} label="Total users" value={userCount} />
        <StatTile icon={Database} label="Game sessions" value={attemptCount} tone="wire" />
        <StatTile icon={Database} label="Arcade runs" value={runCount} tone="warn" />
        <StatTile icon={Database} label="Audit entries" value={auditCount} tone="plain" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Table sizes" sub="Live row counts." />
          <Table>
            <thead><tr><Th>Table</Th><Th className="text-right">Rows</Th></tr></thead>
            <tbody>
              {tables.map(([name, rows]) => (
                <tr key={name}>
                  <Td>
                    <code className="font-[family-name:var(--font-mono-src)] text-sm text-[var(--color-muted)]">
                      {name}
                    </code>
                  </Td>
                  <Td className="text-right font-[family-name:var(--font-mono-src)]">{rows}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <Card>
          <CardHead title="Housekeeping" sub="Each purge only removes expired or long-read rows." />
          <div className="divide-y divide-[var(--color-line)]">
            {purges.map((p) => (
              <div key={p.key} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{p.label}</div>
                  <div className="text-xs text-[var(--color-muted)]">
                    {p.eligible} row{p.eligible === 1 ? "" : "s"} eligible
                  </div>
                </div>
                <form action={runPurge}>
                  <input type="hidden" name="key" value={p.key} />
                  <SubmitButton
                    className="btn btn-ghost px-3 py-1.5 text-[.82rem] disabled:opacity-40"
                    disabled={p.eligible === 0}
                  >
                    <Trash2 size={14} /> Purge
                  </SubmitButton>
                </form>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <h2 className="text-[.95rem] font-semibold text-[var(--color-alert)]">Reset all student progress</h2>
        <p className="mt-1 max-w-2xl text-sm text-[var(--color-muted)]">
          Puts all {studentCount} student{studentCount === 1 ? "" : "s"} back to a fresh account: lessons and modules start over
          (only module 1 is open), game attempts and arcade runs are erased, XP goes to 0 (level 1), and badges, streaks,
          leaderboard points and notifications are cleared. Accounts, sections and everything admins made (modules, lessons,
          games, questions) are kept. This can&apos;t be undone.
        </p>
        <form action={resetAllProgress} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="reset-confirm" className={labelCx}>Type RESET to confirm</label>
            <input
              id="reset-confirm"
              name="confirm"
              autoComplete="off"
              required
              pattern="RESET"
              className={inputCx}
            />
          </div>
          <SubmitButton className="btn border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] text-[var(--color-alert)] hover:bg-[rgba(255,77,109,.16)]">
            <RotateCcw size={14} /> Reset everyone&apos;s progress
          </SubmitButton>
        </form>
      </Card>
    </>
  );
}
