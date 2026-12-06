"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { resetPassword, type ActionState } from "../actions";
import { AuthAlert, AuthField, AuthHeading, PasswordField } from "@/components/auth/fields";
import { DevCode } from "@/components/auth/DevCode";

const initial: ActionState = {};

export default function ResetForm({ email, devCode }: { email: string; devCode?: string }) {
  const [state, action, pending] = useActionState(resetPassword, initial);

  return (
    <>
      <AuthHeading title="Set a new password">
        If <span className="font-medium text-[var(--color-text)]">{email || "that email"}</span> has an account, a 6-digit
        code is on its way. It expires in 15 minutes.
      </AuthHeading>

      {devCode && <DevCode code={devCode} />}

      <form action={action} className="mt-7 space-y-5" aria-busy={pending}>
        <input type="hidden" name="email" value={email} />

        <AuthField
          label="Code from the email"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder="000000"
          required
          autoFocus
          className="text-center font-[family-name:var(--font-mono-src)] text-2xl font-bold tracking-[.45em]"
        />
        <PasswordField label="New password" name="password" minLength={8} required autoComplete="new-password" hint="At least 8 characters." />
        <PasswordField label="Type it again" name="confirmPassword" minLength={8} required autoComplete="new-password" />

        {state.error && <AuthAlert tone="error">{state.error}</AuthAlert>}

        <button type="submit" disabled={pending} className="btn btn-primary w-full py-3 disabled:cursor-wait disabled:opacity-70">
          {pending ? (
            <>
              <Loader2 size={16} className="animate-spin" aria-hidden /> Saving…
            </>
          ) : (
            "Save new password"
          )}
        </button>
      </form>

      <p className="mt-8 text-sm text-[var(--color-muted)]">
        No code?{" "}
        <Link href="/forgot-password" className="font-medium text-[var(--color-signal)] hover:underline">
          Send another
        </Link>
      </p>
    </>
  );
}
