"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { requestPasswordReset, type ActionState } from "../actions";
import { AuthAlert, AuthField } from "@/components/auth/fields";

const initial: ActionState = {};

export default function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initial);

  return (
    <form action={action} className="mt-7 space-y-5" aria-busy={pending}>
      <AuthField label="Email" name="email" type="email" placeholder="you@school.edu" autoComplete="email" required autoFocus />

      {state.error && <AuthAlert tone="error">{state.error}</AuthAlert>}

      <button type="submit" disabled={pending} className="btn btn-primary w-full py-3 disabled:cursor-wait disabled:opacity-70">
        {pending ? (
          <>
            <Loader2 size={16} className="animate-spin" aria-hidden /> Sending the code…
          </>
        ) : (
          "Send reset code"
        )}
      </button>
    </form>
  );
}
