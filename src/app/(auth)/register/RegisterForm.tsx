"use client";

import Link from "next/link";
import { useMemo, useState, useActionState } from "react";
import { GraduationCap, Loader2, Presentation } from "lucide-react";
import { cn } from "@/lib/utils";
import { registerAction, type ActionState } from "../actions";
import { AuthAlert, AuthField, AuthHeading, AuthSelect, PasswordField } from "@/components/auth/fields";

type Course = { id: number; name: string };
type Section = { id: number; name: string; courseId: number };

const initial: ActionState = {};

const ROLES = [
  { value: "student", label: "I'm a student", Icon: GraduationCap },
  { value: "instructor", label: "I'm an instructor", Icon: Presentation },
] as const;

export default function RegisterForm({
  courses,
  sections,
  instructorSectionIds,
}: {
  courses: Course[];
  sections: Section[];
  instructorSectionIds: number[];
}) {
  const [state, action, pending] = useActionState(registerAction, initial);
  const [role, setRole] = useState<"student" | "instructor">("student");
  const [courseId, setCourseId] = useState<number | "">("");
  const [sectionId, setSectionId] = useState<number | "">("");

  /* Students can only join a section that has an instructor (someone has
     to approve them); instructors can only take a section nobody teaches. */
  const sectionOptions = useMemo(() => {
    if (courseId === "") return [];
    const taken = new Set(instructorSectionIds);
    return sections
      .filter((s) => s.courseId === courseId)
      .map((s) => {
        const hasInstructor = taken.has(s.id);
        return role === "instructor"
          ? { value: s.id, label: hasInstructor ? `${s.name} (already has an instructor)` : s.name, disabled: hasInstructor }
          : { value: s.id, label: hasInstructor ? s.name : `${s.name} (no instructor yet)`, disabled: !hasInstructor };
      });
  }, [courseId, sections, role, instructorSectionIds]);

  const err = (k: string) => state.fieldErrors?.[k];

  return (
    <>
      <AuthHeading title="Create your account">
        {role === "student"
          ? "Join your class. Your instructor approves the request, then you can sign in."
          : "Take on a section. An admin approves the request, then you can sign in."}
      </AuthHeading>

      <div role="radiogroup" aria-label="Account type" className="mt-7 grid grid-cols-2 gap-1 rounded-[12px] border border-[var(--color-line)] bg-[#0b1423] p-1">
        {ROLES.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={role === value}
            onClick={() => {
              setRole(value);
              setSectionId("");
            }}
            className={cn(
              "flex items-center justify-center gap-2 rounded-[9px] px-3 py-2.5 text-sm font-medium transition-colors",
              role === value
                ? "bg-[var(--color-raised)] text-[var(--color-text)] shadow-[inset_0_0_0_1px_rgba(0,245,160,.45)]"
                : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
            )}
          >
            <Icon size={16} aria-hidden className={role === value ? "text-[var(--color-signal)]" : undefined} />
            {label}
          </button>
        ))}
      </div>

      <form action={action} className="mt-6 space-y-5" aria-busy={pending}>
        <input type="hidden" name="role" value={role} />

        <AuthField label="Full name" name="fullName" type="text" placeholder="Juan Dela Cruz" autoComplete="name" required error={err("fullName")} />
        <AuthField label="School email" name="email" type="email" placeholder="you@school.edu" autoComplete="email" required error={err("email")} />
        <PasswordField label="Password" name="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters." error={err("password")} />

        <div className="grid gap-5 sm:grid-cols-2">
          <AuthSelect
            label="Course"
            name="courseId"
            value={courseId}
            required
            onChange={(e) => {
              setCourseId(e.target.value === "" ? "" : Number(e.target.value));
              setSectionId("");
            }}
            error={err("courseId")}
          >
            <option value="">Choose…</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </AuthSelect>

          <AuthSelect
            label="Section"
            name="sectionId"
            value={sectionId}
            required
            disabled={courseId === ""}
            onChange={(e) => setSectionId(e.target.value === "" ? "" : Number(e.target.value))}
            error={err("sectionId")}
          >
            <option value="">{courseId === "" ? "Pick a course first" : "Choose…"}</option>
            {sectionOptions.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
            ))}
          </AuthSelect>
        </div>

        {state.error && <AuthAlert tone="error">{state.error}</AuthAlert>}

        <button type="submit" disabled={pending} className="btn btn-primary w-full py-3 disabled:cursor-wait disabled:opacity-70">
          {pending ? (
            <>
              <Loader2 size={16} className="animate-spin" aria-hidden /> Creating your account…
            </>
          ) : (
            "Create account"
          )}
        </button>
        <p className="text-center text-[.8rem] text-[var(--color-muted)]">We&apos;ll email you a 6-digit code to confirm your address.</p>
      </form>

      <p className="mt-8 text-sm text-[var(--color-muted)]">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-[var(--color-signal)] hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
