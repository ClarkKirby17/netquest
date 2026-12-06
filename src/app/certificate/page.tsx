import Link from "next/link";
import { eq } from "drizzle-orm";
import { ArrowLeft, Lock } from "lucide-react";
import { db, courses, studentProfiles, users } from "@/db";
import { requireRole } from "@/lib/guard";
import { certificateFor } from "@/lib/game-assessments/final";
import PrintButton from "./PrintButton";

export const metadata = { title: "Net CLI certificate · NetQuest" };

/* The Net CLI certificate. Outside the app layout (no sidebar) so it
   prints as a clean landscape page. Earned by passing every final
   assessment task (Easy, Medium and Hard). */
export default async function CertificatePage() {
  const me = await requireRole("student");
  const cert = await certificateFor(me.userId);
  const user = await db.query.users.findFirst({ where: eq(users.id, me.userId) });
  const profile = await db.query.studentProfiles.findFirst({ where: eq(studentProfiles.userId, me.userId) });
  const course = profile ? await db.query.courses.findFirst({ where: eq(courses.id, profile.courseId) }) : null;

  if (!cert.earned) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
        <Lock size={28} className="text-[var(--color-muted)]" />
        <h1 className="mt-4 font-[family-name:var(--font-display-src)] text-2xl font-bold">Certificate not earned yet</h1>
        <p className="mt-2 text-[var(--color-muted)]">Pass every final assessment task to earn it:</p>
        <ul className="mt-4 w-full space-y-2 text-left text-sm">
          {cert.tasks.map((t) => (
            <li key={t.title} className="flex justify-between rounded-[10px] border border-[var(--color-line)] px-4 py-2.5">
              <span>{t.title}</span>
              <span className={t.passed ? "text-[var(--color-signal)]" : "text-[var(--color-muted)]"}>
                {t.passed ? `Passed (${t.bestPercent}%)` : t.bestPercent ? `Best ${t.bestPercent}% (need ${t.passingScore}%)` : "Not passed yet"}
              </span>
            </li>
          ))}
        </ul>
        <Link href="/student/assessment" className="btn btn-ghost mt-6"><ArrowLeft size={16} /> Back to the final assessment</Link>
      </main>
    );
  }

  const date = cert.completedAt ?? new Date();
  const dateText = date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const certId = `NQ-CLI-${me.userId.toString(36).toUpperCase()}-${date.getTime().toString(36).toUpperCase().slice(-6)}`;

  return (
    <main className="nq-cert-screen">
      <style>{CSS}</style>
      <div className="nq-cert-actions">
        <Link href="/student/assessment" className="btn btn-ghost"><ArrowLeft size={16} /> Back</Link>
        <PrintButton />
      </div>

      <article className="nq-cert" aria-label="Certificate">
        <div className="nq-cert-border">
          <p className="nq-cert-brand">NetQuest</p>
          <h1 className="nq-cert-title">Certificate of Completion</h1>
          <p className="nq-cert-small">This certifies that</p>
          <p className="nq-cert-name">{user?.fullName ?? me.name}</p>
          <p className="nq-cert-body">
            has completed every module{course ? ` of ${course.name}` : ""} and passed the Net CLI final assessment, configuring
            network devices from the command line at every level:
          </p>
          <table className="nq-cert-scores">
            <tbody>
              <tr>
                {cert.tasks.map((t) => (
                  <td key={t.title}>
                    <span className="nq-cert-level">{t.title.replace(/^NET CLI\s*-\s*/i, "")}</span>
                    <span className="nq-cert-pct">{t.bestPercent}%</span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <div className="nq-cert-foot">
            <div>
              <span className="nq-cert-line">{dateText}</span>
              <span className="nq-cert-cap">Date completed</span>
            </div>
            <div>
              <span className="nq-cert-line nq-cert-mono">{certId}</span>
              <span className="nq-cert-cap">Certificate ID</span>
            </div>
          </div>
        </div>
      </article>
    </main>
  );
}

/* Print: A4 landscape, paper colors, no buttons. Screen: the same sheet
   centered on the app's dark background. */
const CSS = `
.nq-cert-screen { min-height: 100vh; padding: 24px; display: flex; flex-direction: column; align-items: center; gap: 20px; }
.nq-cert-actions { display: flex; gap: 12px; width: min(1040px, 100%); justify-content: space-between; }
.nq-cert { box-sizing: border-box; width: min(1040px, 100%); aspect-ratio: 297 / 210; background: #fbfaf6; color: #10202b; padding: 3.2%; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
.nq-cert-border { box-sizing: border-box; height: 100%; border: 2px solid #0b7a5c; outline: 1px solid #0b7a5c; outline-offset: 5px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 4% 8%; }
.nq-cert-brand { font-family: var(--font-mono-src), monospace; letter-spacing: .3em; font-size: clamp(10px, 1.2vw, 14px); color: #0b7a5c; }
.nq-cert-title { font-family: var(--font-display-src), sans-serif; font-weight: 700; font-size: clamp(22px, 4vw, 46px); margin-top: .4em; }
.nq-cert-small { margin-top: 1.4em; font-size: clamp(11px, 1.3vw, 15px); color: #4a5a66; }
.nq-cert-name { font-family: var(--font-display-src), sans-serif; font-size: clamp(24px, 4.4vw, 52px); font-weight: 700; margin-top: .2em; padding: 0 .6em .1em; border-bottom: 1px solid #c9d2d6; }
.nq-cert-body { margin-top: 1.1em; max-width: 46em; font-size: clamp(11px, 1.35vw, 16px); line-height: 1.55; color: #24343f; }
.nq-cert-scores { margin-top: 1.4em; border-collapse: separate; border-spacing: clamp(8px, 1.6vw, 18px) 0; }
.nq-cert-scores td { border: 1px solid #cfe3dc; background: #f1f8f5; padding: .55em 1.4em; }
.nq-cert-level { display: block; font-size: clamp(10px, 1.1vw, 13px); color: #4a5a66; }
.nq-cert-pct { display: block; font-family: var(--font-display-src), sans-serif; font-weight: 700; font-size: clamp(16px, 2.2vw, 26px); color: #0b7a5c; }
.nq-cert-foot { margin-top: auto; width: 100%; display: flex; justify-content: space-between; gap: 2em; padding-top: 1.5em; }
.nq-cert-foot > div { display: flex; flex-direction: column; align-items: center; min-width: 30%; }
.nq-cert-line { border-bottom: 1px solid #9fb0b8; padding: 0 1em .2em; font-size: clamp(11px, 1.3vw, 15px); }
.nq-cert-mono { font-family: var(--font-mono-src), monospace; letter-spacing: .05em; }
.nq-cert-cap { margin-top: .35em; font-size: clamp(9px, 1vw, 12px); color: #6b7a84; }
@page { size: A4 landscape; margin: 0; }
@media print {
  html, body { background: #fbfaf6 !important; margin: 0 !important; }
  .nq-cert-actions { display: none !important; }
  .nq-cert-screen { padding: 0; min-height: 0; }
  .nq-cert { width: 297mm; height: 209mm; aspect-ratio: auto; box-shadow: none; padding: 10mm; overflow: hidden; break-inside: avoid; }
  .nq-cert * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
