"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { loginAction, type ActionState } from "../actions";
import { AuthAlert, AuthField, PasswordField } from "@/components/auth/fields";

const initial: ActionState = {};

export default function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initial);

  return (
    <form action={action} className="mt-7 space-y-5" aria-busy={pending}>
      <AuthField label="Email" name="email" type="email" placeholder="you@school.edu" autoComplete="email" required autoFocus />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        required
        aside={
          <Link href="/forgot-password" className="text-sm text-[var(--color-muted)] transition-colors hover:text-[var(--color-signal)]">
            Forgot password?
          </Link>
        }
      />

      {state.error && <AuthAlert tone="error">{state.error}</AuthAlert>}

      <button type="submit" disabled={pending} className="btn btn-primary w-full py-3 disabled:cursor-wait disabled:opacity-70">
        {pending ? (
          <>
            <Loader2 size={16} className="animate-spin" aria-hidden /> Signing in…
          </>
        ) : (
          "Sign in"
        )}
      </button>
    </form>
  );
}
