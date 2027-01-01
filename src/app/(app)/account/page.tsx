import Link from "next/link";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Bell, ChevronRight, LogOut, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { auth } from "@/auth";
import { db, courses, sections, studentProfiles, users } from "@/db";
import { redirect } from "next/navigation";
import { Card, CardHead, Pill } from "@/components/ui";
import SignOutButton from "@/components/app/SignOutButton";
import ProfileForm from "./ProfileForm";
import PasswordForm from "./PasswordForm";
import PreferencesForm from "./PreferencesForm";

const fmt = (d: Date | null | undefined) =>
  d ? d.toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" }) : "—";

export default async function AccountPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const me = await db.query.users.findFirst({ where: eq(users.id, Number(session.user.id)) });
  if (!me) redirect("/login");

  /* Students also see where they belong. */
  let school: { course: string; section: string; professor: string | null } | null = null;
  if (me.role === "student") {
    const prof = alias(users, "prof");
    const [row] = await db
      .select({ course: courses.name, section: sections.name, professor: prof.fullName })
      .from(studentProfiles)
      .innerJoin(courses, eq(courses.id, studentProfiles.courseId))
      .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
      .leftJoin(prof, eq(prof.id, studentProfiles.instructorId))
      .where(eq(studentProfiles.userId, me.id))
      .limit(1);
    school = row ?? null;
  }

  const initials = me.fullName.split(" ").slice(0, 2).map((w) => w[0]).join("");

  return (
    <>
      {/* identity */}
      <section className="nq-card relative mb-6 overflow-hidden p-6 sm:p-8">
        <div className="nq-ach-glow" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-5">
          <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[rgba(0,245,160,.45)] bg-[var(--color-signal-soft)] font-[family-name:var(--font-display-src)] text-2xl font-bold text-[var(--color-signal)]">
            {initials}
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">{me.fullName}</h1>
            <p className="break-words text-[var(--color-muted)]">{me.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill tone="wire">{me.role}</Pill>
              {me.emailVerifiedAt ? <Pill tone="signal">verified</Pill> : <Pill tone="warn">not verified</Pill>}
            </div>
          </div>
          <Link href="/account/notifications" className="btn btn-ghost w-full sm:w-auto">
            <Bell size={16} /> Notifications
          </Link>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHead title="Profile" sub="How your name appears across NetQuest." action={<UserRound size={16} className="text-[var(--color-muted)]" />} />
            <div className="p-5">
              <ProfileForm fullName={me.fullName} email={me.email} />
            </div>
          </Card>

          <Card>
            <CardHead title="Account" sub="Details only an admin can change." />
            <dl className="divide-y divide-[var(--color-line)] text-sm">
              {[
                ...(school
                  ? [
                      ["Course", school.course],
                      ["Section", school.section],
                      ["Professor", school.professor ?? "Not assigned yet"],
                    ]
                  : []),
                ["Member since", fmt(me.createdAt)],
                ["Last signed in", fmt(me.lastLoginAt)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-5 py-3">
                  <dt className="text-[var(--color-muted)]">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHead
              title="Preferences"
              sub="Saved on this device as soon as you change them."
              action={<SlidersHorizontal size={16} className="text-[var(--color-muted)]" />}
            />
            <PreferencesForm />
          </Card>

          <Card>
            <CardHead
              title="Password"
              sub="Changing it needs a code sent to your email."
              action={<ShieldCheck size={16} className="text-[var(--color-signal)]" />}
            />
            <div className="p-5">
              <PasswordForm />
            </div>
          </Card>

          <Card className="flex flex-wrap items-center gap-4 p-5">
            <div className="min-w-0 flex-1">
              <p className="font-medium">Sign out</p>
              <p className="text-sm text-[var(--color-muted)]">End your session on this device.</p>
            </div>
            <SignOutButton className="btn border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] text-[var(--color-alert)] hover:bg-[rgba(255,77,109,.15)]">
              <LogOut size={16} /> Sign out <ChevronRight size={15} />
            </SignOutButton>
          </Card>
        </div>
      </div>
    </>
  );
}
