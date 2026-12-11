"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import {
  db, users, studentProfiles, instructorProfiles, sections, courses,
  verificationCodes, passwordResets, auditLogs, gamification,
} from "@/db";
import { loginSchema, registerSchema, verifySchema } from "@/lib/validations";
import { sendVerificationCode, sendPasswordResetCode } from "@/lib/mail";
import { HOME_FOR } from "@/lib/roles";
import { getSetting } from "@/lib/settings";
import { checkLimit } from "@/lib/ratelimit";
import { adminIds, notify } from "@/lib/notify";
import { stamp } from "@/lib/when";

export type ActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  devCode?: string; // shown on the verify page in dev when mail isn't configured
};

/* ────────────────────────────── register ────────────────────────────── */

export async function registerAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  if ((await getSetting("registration_enabled")) === "0") {
    return { error: "Registration is closed right now. Contact your instructor." };
  }

  const attempted = String(formData.get("email") ?? "").trim().toLowerCase();
  if (attempted) {
    const limited = await checkLimit("register", attempted);
    if (limited) return { error: limited };
  }

  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[String(issue.path[0] ?? "form")] = issue.message;
    }
    return { fieldErrors };
  }
  const data = parsed.data;

  const existing = await db.query.users.findFirst({ where: eq(users.email, data.email) });
  if (existing) {
    return { fieldErrors: { email: "That email is already registered." } };
  }

  const section = await db.query.sections.findFirst({ where: eq(sections.id, data.sectionId) });
  if (!section || section.courseId !== data.courseId) {
    return { fieldErrors: { sectionId: "That section belongs to a different course." } };
  }

  // Role-specific checks BEFORE creating anything
  const sectionInstructor = await db.query.instructorProfiles.findFirst({
    where: eq(instructorProfiles.sectionId, data.sectionId),
  });

  if (data.role === "instructor" && sectionInstructor) {
    return { fieldErrors: { sectionId: "This section already has an instructor." } };
  }
  if (data.role === "student" && !sectionInstructor) {
    return {
      fieldErrors: { sectionId: "This section does not have an instructor assigned yet." },
    };
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  let newUserId = 0;

  try {
    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email: data.email,
          passwordHash,
          fullName: data.fullName,
          role: data.role,
          status: "pending",
        })
        .returning({ id: users.id });
      newUserId = user.id;

      if (data.role === "student") {
        await tx.insert(studentProfiles).values({
          userId: user.id,
          courseId: data.courseId,
          sectionId: data.sectionId,
          instructorId: sectionInstructor!.userId,
        });
        await tx.insert(gamification).values({ userId: user.id }).onConflictDoNothing();
      } else {
        await tx.insert(instructorProfiles).values({
          userId: user.id,
          courseId: data.courseId,
          sectionId: data.sectionId,
        });
      }

      await tx.insert(auditLogs).values({
        event: "user.registered",
        userId: user.id,
        userRole: data.role,
        details: data.email,
      });
    });
  } catch (e) {
    const constraint = uniqueViolationOf(e);
    if (constraint !== null) {
      if (constraint.includes("users_email")) {
        return { fieldErrors: { email: "That email is already registered." } };
      }
      if (constraint.includes("instructor_profiles")) {
        return { fieldErrors: { sectionId: "This section already has an instructor." } };
      }
    }
    console.error("register failed:", e);
    throw e;
  }

  /* Tell whoever approves this account. Keyed by the new account, so a
     repeated request can't notify twice (and a duplicate email never
     got this far). */
  const course = await db.query.courses.findFirst({ where: eq(courses.id, data.courseId) });
  const where = `${course?.name ?? "their course"} · ${section.name}`;
  if (data.role === "student") {
    await notify([sectionInstructor!.userId], {
      kind: "registration",
      key: `register:${newUserId}`,
      subjectUserId: newUserId,
      title: `New student registered: ${data.fullName}`,
      body: `A new student has registered. ${data.fullName} (${data.email}) signed up for ${where} on ${stamp(new Date())} and is waiting for your approval.`,
      link: `/instructor/students/${newUserId}`,
    });
  } else {
    await notify(await adminIds(), {
      kind: "registration",
      key: `register:${newUserId}`,
      subjectUserId: newUserId,
      title: `New instructor registered: ${data.fullName}`,
      body: `${data.fullName} (${data.email}) registered as the instructor for ${where} on ${stamp(new Date())} and is waiting for approval.`,
      link: "/admin/approvals",
    });
  }

  // redirect() must stay OUTSIDE the try/catch, because it works by throwing.
  const devCode = await issueCode(data.email);
  redirect(`/verify?email=${encodeURIComponent(data.email)}${devCode ? `&dev=${devCode}` : ""}`);
}

function uniqueViolationOf(e: unknown): string | null {
  const err = e as any;
  const code = err?.code ?? err?.cause?.code;
  if (code !== "23505") return null;
  return (
    err?.constraint ??
    err?.constraint_name ??
    err?.cause?.constraint ??
    err?.cause?.constraint_name ??
    ""
  );
}
/* ─────────────────────────────── verify ─────────────────────────────── */

export async function verifyAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = verifySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Enter the 6-digit code from your email." };
  }
  const { email, code } = parsed.data;

  const limited = await checkLimit("verify", email);
  if (limited) return { error: limited };

  const record = await db.query.verificationCodes.findFirst({
    where: and(
      eq(verificationCodes.email, email),
      isNull(verificationCodes.consumedAt),
      gt(verificationCodes.expiresAt, new Date())
    ),
    orderBy: (t, { desc }) => [desc(t.id)],
  });

  if (!record) {
    return { error: "That code expired. Request a new one below." };
  }
  if (record.attempts >= 5) {
    return { error: "Too many tries for this code. Request a new one below." };
  }

  const ok = await bcrypt.compare(code, record.codeHash);
  if (!ok) {
    await db
      .update(verificationCodes)
      .set({ attempts: sql`${verificationCodes.attempts} + 1` })
      .where(eq(verificationCodes.id, record.id));
    return { error: "That code doesn't match. Check the email and try again." };
  }

  await db
    .update(verificationCodes)
    .set({ consumedAt: new Date() })
    .where(eq(verificationCodes.id, record.id));
  await db
    .update(users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(users.email, email));
  await db.insert(auditLogs).values({ event: "email.verified", details: email });

  redirect("/pending");
}

export async function resendCodeAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").toLowerCase().trim();
  if (!email) return { error: "Missing email." };

  const limited = await checkLimit("resendCode", email);
  if (limited) return { error: limited };

  const user = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!user || user.emailVerifiedAt) {
    // Don't reveal which emails exist.
    return { error: "If that address needs a code, a new one was sent." };
  }

  const devCode = await issueCode(email);
  return devCode
    ? { devCode, error: undefined }
    : { error: undefined };
}

/* ─────────────────────────────── login ──────────────────────────────── */

export async function loginAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Enter your email and password." };
  }
  const { email, password } = parsed.data;

  /* No lockout after failed attempts (removed on request); failures are
     still recorded in the audit log as login.failed. */

  // Friendly pre-checks so failures explain themselves.
  const user = await db.query.users.findFirst({ where: eq(users.email, email) });

  if (user && !user.emailVerifiedAt) {
    const devCode = await issueCode(email);
    redirect(`/verify?email=${encodeURIComponent(email)}${devCode ? `&dev=${devCode}` : ""}`);
  }
  if (user && user.status === "pending") {
    return { error: "Your account is waiting for approval. You'll be notified when it's ready." };
  }
  if (user && (user.status === "inactive" || user.status === "rejected")) {
    return { error: "This account is not active. Contact your instructor or admin." };
  }

  try {
    await signIn("credentials", { email, password, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) {
      await db.insert(auditLogs).values({ event: "login.failed", details: email });
      return { error: "Wrong email or password." };
    }
    throw e;
  }

  await db.insert(auditLogs).values({
    event: "login.success",
    userId: user?.id,
    userRole: user?.role,
    details: email,
  });
  redirect(user ? HOME_FOR[user.role] : "/login");
}

/* ────────────────────────────── helpers ─────────────────────────────── */

/** Unpredictable 6-digit code (Math.random isn't meant for secrets). */
function sixDigitCode() {
  return String(randomInt(100000, 1000000));
}

/** Create + store + send a 6-digit code. Returns the code only in dev
    when no mail provider is configured, so the UI can display it. */
async function issueCode(email: string): Promise<string | null> {
  const code = sixDigitCode();
  await db.insert(verificationCodes).values({
    email,
    codeHash: await bcrypt.hash(code, 10),
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
  });

  const { delivered } = await sendVerificationCode(email, code);

  /* Record failures so an admin can see, in the audit log, that the
     problem was delivery rather than the person mistyping a code. */
  if (!delivered) {
    await db.insert(auditLogs).values({
      event: "email.send_failed",
      details: email,
    });
  }

  const dev = !delivered && process.env.NODE_ENV !== "production";
  return dev ? code : null;
}

/* ────────────────────── forgot / reset password ──────────────────────
   A 6-digit code rather than a magic link: it matches the rest of the
   app, works if the mail lands on a different device, and cannot leak
   through a browser history or a copied URL. */

export async function requestPasswordReset(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }

  const limited = await checkLimit("passwordReset", email);
  if (limited) return { error: limited };

  const user = await db.query.users.findFirst({ where: eq(users.email, email) });

  /* Only real, active accounts get a code — but the response is the
     same either way, so this cannot be used to discover who has an
     account here. */
  let devCode: string | null = null;
  if (user && user.status === "active") {
    const code = sixDigitCode();
    await db.insert(passwordResets).values({
      email,
      tokenHash: await bcrypt.hash(code, 10),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });
    const { delivered } = await sendPasswordResetCode(email, code);
    if (!delivered && process.env.NODE_ENV !== "production") devCode = code;

    await db.insert(auditLogs).values({
      event: "password.reset_requested",
      userId: user.id,
      userRole: user.role,
      details: email,
    });
  }

  redirect(
    `/reset-password?email=${encodeURIComponent(email)}${devCode ? `&dev=${devCode}` : ""}`
  );
}

export async function resetPassword(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (!/^\d{6}$/.test(code)) return { error: "The code is 6 digits." };
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  /* Without a cap, a 6-digit code can be guessed by trying them all. */
  const limited = await checkLimit("resetCode", email);
  if (limited) return { error: limited };

  const record = await db.query.passwordResets.findFirst({
    where: and(
      eq(passwordResets.email, email),
      isNull(passwordResets.usedAt),
      gt(passwordResets.expiresAt, new Date())
    ),
    orderBy: (t, { desc }) => [desc(t.id)],
  });

  if (!record) {
    return { error: "That code expired or was already used. Request a new one." };
  }

  const match = await bcrypt.compare(code, record.tokenHash);
  if (!match) {
    return { error: "That code doesn't match. Check the email and try again." };
  }

  const user = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!user) return { error: "Something went wrong. Start again." };

  /* Single use: burn the token before changing anything. */
  await db
    .update(passwordResets)
    .set({ usedAt: new Date() })
    .where(eq(passwordResets.id, record.id));

  await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(password, 12) })
    .where(eq(users.id, user.id));

  await db.insert(auditLogs).values({
    event: "password.reset_completed",
    userId: user.id,
    userRole: user.role,
    details: email,
  });

  redirect("/login?reset=1");
}
