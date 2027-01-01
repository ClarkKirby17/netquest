"use client";

import { useActionState, useMemo, useState } from "react";
import { CheckCircle2, Copy, Download, UserPlus, XCircle } from "lucide-react";
import { enrollStudents, type EnrollResult } from "@/app/(app)/enroll/actions";
import { cn } from "@/lib/utils";

type SectionOption = { id: number; label: string };

const field =
  "w-full rounded-[8px] border border-[var(--color-line)] bg-[rgba(255,255,255,.03)] px-3 py-2 text-sm outline-none focus:border-[var(--color-signal)]";
const label = "mb-1.5 block text-sm font-medium";

/** Add one student, or paste a whole class list. */
export default function EnrollForm({ sections, sectionLabel }: { sections?: SectionOption[]; sectionLabel?: string }) {
  const [state, action, pending] = useActionState<EnrollResult, FormData>(enrollStudents, {});
  const [mode, setMode] = useState<"one" | "list">("list");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [list, setList] = useState("");
  const [copied, setCopied] = useState(false);

  const count = useMemo(() => list.split("\n").filter((l) => l.trim()).length, [list]);
  const rows = state.rows ?? [];
  const failed = rows.filter((r) => !r.ok);
  const withPasswords = rows.filter((r) => r.ok && r.password);

  /* Hand-out sheet for the new accounts. */
  const sheet = withPasswords.map((r) => `${r.name}\t${r.email}\t${r.password}`).join("\n");
  function copySheet() {
    navigator.clipboard?.writeText(`Name\tEmail\tTemporary password\n${sheet}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }
  function downloadSheet() {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = ["Name,Email,Temporary password", ...withPasswords.map((r) => [r.name, r.email, r.password ?? ""].map(esc).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "new-student-accounts.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  /* Put the failed lines back in the box so they can be fixed and resent. */
  function retryFailed() {
    setMode("list");
    setList(failed.filter((r) => r.message !== "Already has an account. Skipped.").map((r) => `${r.name}, ${r.email}`).join("\n"));
  }

  return (
    <div className="grid gap-4">
      <form
        action={(fd) => {
          if (mode === "one") fd.set("list", `${name}, ${email}`);
          action(fd);
        }}
        className="nq-card p-5"
      >
        {sections ? (
          <div className="mb-4">
            <label htmlFor="sectionId" className={label}>Section</label>
            <select id="sectionId" name="sectionId" required className={field} defaultValue="">
              <option value="" disabled>Choose a section</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            {sections.length === 0 && (
              <p className="mt-1.5 text-xs text-[var(--color-warn)]">No section has an instructor yet. Approve an instructor first.</p>
            )}
          </div>
        ) : (
          <p className="mb-4 text-sm text-[var(--color-muted)]">
            Students are added to your section, <span className="text-[var(--color-text)]">{sectionLabel}</span>, as active accounts. They don&apos;t need approval or an email code.
          </p>
        )}

        <div role="tablist" aria-label="How to add" className="mb-4 inline-flex rounded-full border border-[var(--color-line)] p-0.5 text-sm">
          {(["list", "one"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("min-h-10 rounded-full px-3.5", mode === m ? "bg-[var(--color-signal-soft)] text-[var(--color-signal)]" : "text-[var(--color-muted)] hover:text-[var(--color-text)]")}
            >
              {m === "list" ? "Paste a class list" : "One student"}
            </button>
          ))}
        </div>

        {mode === "list" ? (
          <div>
            <label htmlFor="list" className={label}>Students, one per line</label>
            <textarea
              id="list"
              name="list"
              rows={12}
              value={list}
              onChange={(e) => setList(e.target.value)}
              placeholder={"Juan dela Cruz, juan.delacruz@school.edu.ph\nMaria Santos, maria.santos@school.edu.ph"}
              className={cn(field, "font-[family-name:var(--font-mono-src)] text-[.82rem] leading-relaxed")}
            />
            <p className="mt-1.5 text-xs text-[var(--color-muted)]">
              Full name and email on each line, separated by a comma. You can also paste two columns straight from a spreadsheet. {count > 0 && <span className="text-[var(--color-text)]">{count} {count === 1 ? "line" : "lines"}.</span>}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="one-name" className={label}>Full name</label>
              <input id="one-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={150} className={field} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="one-email" className={label}>Email</label>
              <input id="one-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={190} className={field} autoComplete="off" />
            </div>
          </div>
        )}

        <div className="mt-4">
          <label htmlFor="password" className={label}>Temporary password <span className="font-normal text-[var(--color-muted)]">(optional)</span></label>
          <input id="password" name="password" type="text" minLength={8} maxLength={100} className={cn(field, "max-w-sm")} autoComplete="off" />
          <p className="mt-1.5 text-xs text-[var(--color-muted)]">
            Leave it empty to give each student their own password, shown once below. Students can change it in Account settings.
          </p>
        </div>

        {state.error && <p role="alert" className="mt-4 rounded-[8px] border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] px-3 py-2 text-sm text-[var(--color-alert)]">{state.error}</p>}

        <button type="submit" disabled={pending} className="btn btn-primary mt-5 px-4 py-2 text-sm">
          <UserPlus size={15} /> {pending ? "Adding…" : mode === "one" ? "Add student" : `Add ${count || ""} ${count === 1 ? "student" : "students"}`.replace("  ", " ")}
        </button>
      </form>

      {rows.length > 0 && (
        <div className="nq-card" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-line)] px-5 py-4">
            <div>
              <h2 className="text-[.95rem] font-semibold">
                {state.added ? `${state.added} ${state.added === 1 ? "student" : "students"} added to ${state.section}` : "No students were added"}
              </h2>
              <p className="mt-0.5 text-sm text-[var(--color-muted)]">
                {failed.length ? `${failed.length} ${failed.length === 1 ? "line needs" : "lines need"} attention.` : "Every line went through."}
                {state.sharedPassword && state.added ? " They all use the temporary password you typed." : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {withPasswords.length > 0 && (
                <>
                  <button type="button" onClick={copySheet} className="btn btn-ghost px-3 py-1.5 text-[.8rem]"><Copy size={13} /> {copied ? "Copied" : "Copy passwords"}</button>
                  <button type="button" onClick={downloadSheet} className="btn btn-ghost px-3 py-1.5 text-[.8rem]"><Download size={13} /> Download CSV</button>
                </>
              )}
              {failed.some((r) => r.message !== "Already has an account. Skipped.") && (
                <button type="button" onClick={retryFailed} className="btn btn-ghost px-3 py-1.5 text-[.8rem]">Fix the failed lines</button>
              )}
            </div>
          </div>
          {withPasswords.length > 0 && (
            <p className="border-b border-[var(--color-line)] bg-[rgba(255,184,77,.06)] px-5 py-2.5 text-xs text-[var(--color-warn)]">
              These passwords are shown only now. Copy or download them before you leave this page.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--color-muted)]">
                  <th className="px-5 py-2 font-medium">Line</th>
                  <th className="px-5 py-2 font-medium">Student</th>
                  <th className="px-5 py-2 font-medium">Result</th>
                  {withPasswords.length > 0 && <th className="px-5 py-2 font-medium">Temporary password</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className="border-t border-[var(--color-line)]">
                    <td className="px-5 py-2.5 font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">{r.line}</td>
                    <td className="px-5 py-2.5">
                      <div className="font-medium">{r.name || "—"}</div>
                      <div className="text-xs text-[var(--color-muted)]">{r.email || "no email"}</div>
                    </td>
                    <td className="px-5 py-2.5">
                      <span className={cn("inline-flex items-center gap-1.5", r.ok ? "text-[var(--color-signal)]" : "text-[var(--color-alert)]")}>
                        {r.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />} {r.message}
                      </span>
                    </td>
                    {withPasswords.length > 0 && (
                      <td className="px-5 py-2.5 font-[family-name:var(--font-mono-src)]">{r.password ?? ""}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
