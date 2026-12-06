"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { verifyAction, resendCodeAction, type ActionState } from "../actions";
import { AuthAlert, AuthField, AuthHeading } from "@/components/auth/fields";
import { DevCode } from "@/components/auth/DevCode";

const initial: ActionState = {};

export default function VerifyForm({ email, devCode }: { email: string; devCode?: string }) {
  const [state, action, pending] = useActionState(verifyAction, initial);
  const [resendState, resendAction, resending] = useActionState(resendCodeAction, initial);
  const shownDevCode = resendState.devCode ?? devCode;

  return (
    <>
      <AuthHeading title="Check your email">
        We sent a 6-digit code to <span className="font-medium text-[var(--color-text)]">{email}</span>. It expires in 15 minutes.
      </AuthHeading>

      {shownDevCode && <DevCode code={shownDevCode} />}

      <form action={action} className="mt-7 space-y-5" aria-busy={pending}>
        <input type="hidden" name="email" value={email} />
        <AuthField
          label="Verification code"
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

        {state.error && <AuthAlert tone="error">{state.error}</AuthAlert>}

        <button type="submit" disabled={pending} className="btn btn-primary w-full py-3 disabled:cursor-wait disabled:opacity-70">
          {pending ? (
            <>
              <Loader2 size={16} className="animate-spin" aria-hidden /> Checking…
            </>
          ) : (
            "Verify email"
          )}
        </button>
      </form>

      <form action={resendAction} className="mt-6">
        <input type="hidden" name="email" value={email} />
        <p className="text-sm text-[var(--color-muted)]">
          No email after a few minutes? Check spam, or{" "}
          <button type="submit" disabled={resending} className="font-medium text-[var(--color-signal)] hover:underline disabled:opacity-60">
            {resending ? "sending…" : "send a new code"}
          </button>
          .
        </p>
        {resendState.error && <p className="mt-2 text-xs text-[var(--color-muted)]">{resendState.error}</p>}
      </form>

      <div className="mt-6">
        <AuthAlert tone="info">If the email never arrives, your instructor or an admin can verify your account for you.</AuthAlert>
      </div>
    </>
  );
}
