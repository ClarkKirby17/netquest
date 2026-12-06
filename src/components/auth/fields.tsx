"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info } from "lucide-react";
import { cn } from "@/lib/utils";

/* Shared pieces for the sign-in, sign-up and password pages, so every
   form has the same labels, focus ring, error line and alerts. */

export const labelCx = "mb-1.5 block text-sm font-medium text-[var(--color-text)]";

type Common = {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  /* Something on the label's right, e.g. "Forgot password?". */
  aside?: React.ReactNode;
};

export function AuthField({
  label, name, error, hint, aside, className, ...input
}: Common & React.InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={name} className={labelCx}>{label}</label>
        {aside}
      </div>
      <input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn("nq-field", className)}
        {...input}
      />
      <FieldNote name={name} error={error} hint={hint} />
    </div>
  );
}

/** Password with a show/hide toggle. */
export function PasswordField({
  label, name, error, hint, aside, ...input
}: Common & Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={name} className={labelCx}>{label}</label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={shown ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="nq-field pr-11"
          {...input}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-[var(--color-muted)] transition-colors hover:text-[var(--color-text)]"
        >
          {shown ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
        </button>
      </div>
      <FieldNote name={name} error={error} hint={hint} />
    </div>
  );
}

export function AuthSelect({
  label, name, error, hint, children, className, ...select
}: Common & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div>
      <label htmlFor={name} className={labelCx}>{label}</label>
      <select
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : hint ? `${name}-hint` : undefined}
        className={cn("nq-field cursor-pointer", className)}
        {...select}
      >
        {children}
      </select>
      <FieldNote name={name} error={error} hint={hint} />
    </div>
  );
}

function FieldNote({ name, error, hint }: { name: string; error?: string; hint?: string }) {
  if (error) {
    return (
      <p id={`${name}-error`} className="mt-1.5 flex items-center gap-1.5 text-[.8rem] text-[var(--color-alert)]">
        <AlertCircle size={13} aria-hidden /> {error}
      </p>
    );
  }
  if (hint) return <p id={`${name}-hint`} className="mt-1.5 text-[.8rem] text-[var(--color-muted)]">{hint}</p>;
  return null;
}

/** Page-level message above or inside a form. */
export function AuthAlert({ tone, children }: { tone: "error" | "success" | "info" | "warn"; children: React.ReactNode }) {
  const styles = {
    error: "border-[rgba(255,77,109,.35)] bg-[rgba(255,77,109,.08)] text-[#ffc2cd]",
    success: "border-[rgba(0,245,160,.3)] bg-[var(--color-signal-soft)] text-[#b6ffe3]",
    info: "border-[var(--color-line)] bg-[rgba(255,255,255,.02)] text-[var(--color-muted)]",
    warn: "border-[rgba(255,184,77,.35)] bg-[rgba(255,184,77,.08)] text-[#ffe2b3]",
  }[tone];
  const Icon = tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 text-sm leading-relaxed", styles)}>
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The page title block every auth page opens with. */
export function AuthHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div>
      <h1 className="font-[family-name:var(--font-display-src)] text-[2rem] font-bold leading-tight tracking-tight">{title}</h1>
      {children && <p className="mt-2 text-[.95rem] leading-relaxed text-[var(--color-muted)]">{children}</p>}
    </div>
  );
}
