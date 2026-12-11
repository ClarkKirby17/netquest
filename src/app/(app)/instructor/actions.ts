"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  db, users, studentProfiles, notifications, auditLogs, gamification, gameAssessments, gameSessions,
} from "@/db";
import { notify } from "@/lib/notify";
import bcrypt from "bcryptjs";
import { requireRole } from "@/lib/guard";

/* ─────────────────────────── approvals ───────────────────────────
   Scoped hard to the signed-in instructor: the WHERE clause carries
   their id, so instructor A can never act on instructor B's student. */

export async function approveStudent(formData: FormData) {
  const me = await requireRole("instructor");
  const studentId = Number(formData.get("userId"));

  const profile = await db.query.studentProfiles.findFirst({
    where: and(
      eq(studentProfiles.userId, studentId),
      eq(studentProfiles.instructorId, me.userId)
    ),
  });
  if (!profile) return;

  await db
    .update(users)
    .set({ status: "active" })
    .where(and(eq(users.id, studentId), eq(users.status, "pending")));

  await db.insert(gamification).values({ userId: studentId }).onConflictDoNothing();
  await db.insert(notifications).values({
    userId: studentId,
    title: "Welcome to NetQuest 🎉",
    body: "Your account was approved. Module 1 is waiting for you.",
    link: "/student/modules",
  });
  await db.insert(auditLogs).values({
    event: "student.approved",
    userId: me.userId,
    userRole: "instructor",
    details: `student:${studentId}`,
  });

  revalidatePath("/instructor/approvals");
  revalidatePath("/instructor");
  revalidatePath(`/instructor/students/${studentId}`);
  goTo(formData);
}

export async function rejectStudent(formData: FormData) {
  const me = await requireRole("instructor");
  const studentId = Number(formData.get("userId"));

  const target = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .where(
      and(
        eq(users.id, studentId),
        eq(users.status, "pending"),
        eq(studentProfiles.instructorId, me.userId)
      )
    );
  if (target.length === 0) return;

  /* v1 lesson: deleting the row frees the email so they can register
     again; the audit entry keeps the record of the rejection. */
  await db.delete(users).where(eq(users.id, studentId));
  await db.insert(auditLogs).values({
    event: "student.rejected",
    userId: me.userId,
    userRole: "instructor",
    details: target[0].email,
  });

  revalidatePath("/instructor/approvals");
  revalidatePath("/instructor");
  goTo(formData);
}

/* Forms on a student's page send `then` to come back somewhere sensible. */
function goTo(formData: FormData) {
  const then = String(formData.get("then") ?? "");
  if (/^\/instructor\/[\w/?=&-]*$/.test(then)) redirect(then);
}

/* ─────────────────────────── attempts ───────────────────────────
   A student who used every attempt on a module game (or the final task)
   is stuck. Resetting sets their failed attempts aside: they stay in
   the history but no longer count, so the student can play again. */

export async function resetGameAttempts(formData: FormData) {
  const me = await requireRole("instructor");
  const studentId = Number(formData.get("userId"));
  const assessmentId = Number(formData.get("assessmentId"));
  if (!Number.isInteger(studentId) || !Number.isInteger(assessmentId)) return;

  const mine = await db.query.studentProfiles.findFirst({
    where: and(eq(studentProfiles.userId, studentId), eq(studentProfiles.instructorId, me.userId)),
  });
  const game = await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, assessmentId) });
  if (!mine || !game) return;

  const cleared = await db
    .update(gameSessions)
    .set({ countsAsAttempt: false })
    .where(
      and(
        eq(gameSessions.userId, studentId),
        eq(gameSessions.assessmentId, assessmentId),
        eq(gameSessions.isPreview, false),
        eq(gameSessions.countsAsAttempt, true),
        ne(gameSessions.status, "active"),
        eq(gameSessions.passed, false)
      )
    )
    .returning({ id: gameSessions.id });

  if (cleared.length) {
    await notify([studentId], {
      kind: "retry",
      title: `Your attempts on ${game.title} were reset`,
      body: "Your instructor gave you a fresh set of attempts. Good luck!",
      link: game.moduleId ? `/student/modules/${game.moduleId}` : "/student/assessment",
    });
    await db.insert(auditLogs).values({
      event: "game.attempts_reset",
      userId: me.userId,
      userRole: "instructor",
      details: `student:${studentId} game:${assessmentId} (${cleared.length} attempts)`,
    });
  }
  revalidatePath(`/instructor/students/${studentId}`);
  revalidatePath("/instructor/students");
}

/** Same idea as the admin action, scoped to this instructor's students. */
export async function verifyStudentEmail(formData: FormData) {
  const me = await requireRole("instructor");
  const studentId = Number(formData.get("userId"));
  if (!studentId) return;

  const profile = await db.query.studentProfiles.findFirst({
    where: and(
      eq(studentProfiles.userId, studentId),
      eq(studentProfiles.instructorId, me.userId)
    ),
  });
  if (!profile) return;

  await db
    .update(users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(users.id, studentId));
  await db.insert(auditLogs).values({
    event: "email.verified_manually",
    userId: me.userId,
    userRole: "instructor",
    details: `student:${studentId}`,
  });

  revalidatePath("/instructor/approvals");
}

/**
 * Temporary password for one of this instructor's own students.
 * Scoped by instructorId, so it can only ever touch their own roster.
 */
export async function resetStudentPassword(
  _prev: { ok?: string; error?: string; tempPassword?: string },
  formData: FormData
): Promise<{ ok?: string; error?: string; tempPassword?: string }> {
  const me = await requireRole("instructor");
  const studentId = Number(formData.get("userId"));
  if (!studentId) return { error: "No student selected." };

  const profile = await db.query.studentProfiles.findFirst({
    where: and(
      eq(studentProfiles.userId, studentId),
      eq(studentProfiles.instructorId, me.userId)
    ),
  });
  if (!profile) return { error: "That student isn't on your roster." };

  const student = await db.query.users.findFirst({ where: eq(users.id, studentId) });
  if (!student) return { error: "Account not found." };

  const temp = "NQ-" + Math.random().toString(36).slice(2, 10);
  await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(temp, 12) })
    .where(eq(users.id, studentId));

  await db.insert(notifications).values({
    userId: studentId,
    title: "Your password was reset",
    body: "Your instructor issued you a temporary password. Change it in Account settings once you're in.",
    link: "/account",
  });
  await db.insert(auditLogs).values({
    event: "user.password_reset",
    userId: me.userId,
    userRole: "instructor",
    details: student.email,
  });

  return { ok: `Temporary password for ${student.fullName}:`, tempPassword: temp };
}


/* ─────────────────────────── leaderboard reset ───────────────────────────
   Erases leaderboard points (student_profiles.total_points → 0) for THIS
   professor's students only. Permanent by design: it needs the typed word
   RESET, is written to the audit log with what was erased, and every
   affected student gets a notification. Levels, XP, badges, lesson and
   module progress, and game attempts are not touched. */

export async function resetClassLeaderboard(formData: FormData) {
  const me = await requireRole("instructor");
  const confirm = String(formData.get("confirm") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 200);

  if (confirm !== "RESET") {
    redirect(`/instructor/leaderboard?error=${encodeURIComponent("Type RESET (in capitals) to confirm.")}`);
  }

  const [before] = await db
    .select({ students: sql<number>`count(*)::int`, points: sql<number>`coalesce(sum(${studentProfiles.totalPoints}), 0)::int` })
    .from(studentProfiles)
    .where(eq(studentProfiles.instructorId, me.userId));

  const affected = await db
    .update(studentProfiles)
    .set({ totalPoints: 0 })
    .where(eq(studentProfiles.instructorId, me.userId))
    .returning({ userId: studentProfiles.userId });

  if (affected.length) {
    await db.insert(notifications).values(
      affected.map((a) => ({
        userId: a.userId,
        title: "Your class leaderboard was reset",
        body: reason
          ? `Your instructor reset the class leaderboard: ${reason}. Your badges, level and progress are unchanged.`
          : "Your instructor started a fresh leaderboard. Your badges, level and progress are unchanged.",
        link: "/student/leaderboard",
      }))
    );
  }

  await db.insert(auditLogs).values({
    event: "leaderboard.reset",
    userId: me.userId,
    userRole: "instructor",
    details: `students:${affected.length} points_erased:${before?.points ?? 0}${reason ? ` reason:${reason}` : ""}`.slice(0, 500),
  });

  revalidatePath("/instructor/leaderboard");
  revalidatePath("/instructor/students");
  revalidatePath("/instructor");
  revalidatePath("/student/leaderboard");
  redirect(
    `/instructor/leaderboard?saved=${encodeURIComponent(
      `Leaderboard reset: ${before?.points ?? 0} points erased for ${affected.length} student${affected.length === 1 ? "" : "s"}.`
    )}`
  );
}
