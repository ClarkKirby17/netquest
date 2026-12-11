"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { eq, inArray } from "drizzle-orm";
import { db, users, studentProfiles, instructorProfiles, sections, courses, gamification, auditLogs } from "@/db";
import { requireRole } from "@/lib/guard";
import { MAX_ROWS, parseRoster, tempPassword } from "@/lib/enroll";
import { notify } from "@/lib/notify";

/* ══════════════════════════════════════════════════════════════
   MANUAL ENROLLMENT

   An instructor adds students to their own section; an admin picks the
   section (it must have an instructor). Accounts are created ready to
   use: role student, active, email marked verified. Each row succeeds
   or fails on its own, so one bad line never blocks the rest.
   ══════════════════════════════════════════════════════════════ */

export type EnrollRow = {
  line: number;
  name: string;
  email: string;
  ok: boolean;
  /* Shown once, only when this row was created with its own password. */
  password?: string;
  message: string;
};

export type EnrollResult = {
  error?: string;
  rows?: EnrollRow[];
  added?: number;
  section?: string;
  sharedPassword?: boolean;
};

export async function enrollStudents(_prev: EnrollResult, formData: FormData): Promise<EnrollResult> {
  const me = await requireRole("instructor", "admin", "superadmin");

  /* Where they go: the instructor's own section, or the admin's pick. */
  let sectionId: number;
  if (me.role === "instructor") {
    const p = await db.query.instructorProfiles.findFirst({ where: eq(instructorProfiles.userId, me.userId) });
    if (!p) return { error: "Your account isn't linked to a section yet. Ask an admin to set it up." };
    sectionId = p.sectionId;
  } else {
    sectionId = Number(formData.get("sectionId"));
    if (!Number.isInteger(sectionId) || sectionId <= 0) return { error: "Choose the section these students belong to." };
  }
  const section = await db.query.sections.findFirst({ where: eq(sections.id, sectionId) });
  if (!section) return { error: "That section doesn't exist." };
  const owner = await db.query.instructorProfiles.findFirst({ where: eq(instructorProfiles.sectionId, sectionId) });
  if (!owner) return { error: `${section.name} has no instructor yet. Approve its instructor first, then add students.` };
  const course = await db.query.courses.findFirst({ where: eq(courses.id, section.courseId) });
  const sectionLabel = `${course?.name ?? "Course"} · ${section.name}`;

  /* The password: one the teacher chose for everyone, or one each. */
  const shared = String(formData.get("password") ?? "");
  if (shared && (shared.length < 8 || shared.length > 100)) {
    return { error: "The temporary password needs at least 8 characters." };
  }

  const parsed = parseRoster(String(formData.get("list") ?? ""));
  if (parsed.length === 0) return { error: "Add at least one student: their full name and email." };
  if (parsed.length > MAX_ROWS) return { error: `Add up to ${MAX_ROWS} students at a time (you have ${parsed.length}).` };

  /* Emails that already have an account, in one query. */
  const emails = parsed.filter((r) => !r.error).map((r) => r.email);
  const taken = new Set(
    emails.length
      ? (await db.select({ email: users.email }).from(users).where(inArray(users.email, emails))).map((u) => u.email)
      : []
  );

  /* Cost 10 (not 12) keeps a class of 30 well inside a request's time
     limit; these passwords are temporary anyway. */
  const sharedHash = shared ? await bcrypt.hash(shared, 10) : null;
  const now = new Date();
  const rows: EnrollRow[] = [];

  for (const r of parsed) {
    if (r.error) {
      rows.push({ line: r.line, name: r.name, email: r.email, ok: false, message: r.error });
      continue;
    }
    if (taken.has(r.email)) {
      rows.push({ line: r.line, name: r.name, email: r.email, ok: false, message: "Already has an account. Skipped." });
      continue;
    }
    const own = sharedHash ? null : tempPassword();
    try {
      const created = await db.transaction(async (tx) => {
        const [u] = await tx
          .insert(users)
          .values({
            email: r.email,
            fullName: r.name,
            passwordHash: sharedHash ?? (await bcrypt.hash(own!, 10)),
            role: "student",
            status: "active",
            emailVerifiedAt: now,
          })
          .onConflictDoNothing({ target: users.email })
          .returning({ id: users.id });
        if (!u) return null; // registered a moment ago by someone else
        await tx.insert(studentProfiles).values({
          userId: u.id,
          courseId: section.courseId,
          sectionId,
          instructorId: owner.userId,
        });
        await tx.insert(gamification).values({ userId: u.id }).onConflictDoNothing();
        await tx.insert(auditLogs).values({
          event: "student.enrolled",
          userId: me.userId,
          userRole: me.role,
          details: `${r.email} → ${sectionLabel}`,
        });
        return u.id;
      });
      if (created === null) {
        rows.push({ line: r.line, name: r.name, email: r.email, ok: false, message: "Already has an account. Skipped." });
      } else {
        taken.add(r.email);
        rows.push({ line: r.line, name: r.name, email: r.email, ok: true, message: "Added", ...(own ? { password: own } : {}) });
      }
    } catch (e) {
      console.error("enroll", r.email, e);
      rows.push({ line: r.line, name: r.name, email: r.email, ok: false, message: "Couldn't be saved. Try this one again." });
    }
  }

  const added = rows.filter((r) => r.ok).length;

  /* One notice for the whole batch, and only when someone else (an
     admin) enrolled students into this instructor's section. */
  if (added > 0 && owner.userId !== me.userId) {
    await notify([owner.userId], {
      kind: "enrollment",
      title: added === 1 ? `1 student was added to ${section.name}` : `${added} students were added to ${section.name}`,
      body: `${me.name} enrolled them in ${sectionLabel}. They're active and can sign in now.`,
      link: "/instructor/students",
    });
  }

  revalidatePath("/instructor/students");
  revalidatePath("/instructor");
  revalidatePath("/admin/users");
  return { rows, added, section: sectionLabel, sharedPassword: Boolean(sharedHash) };
}
