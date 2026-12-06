"use client";

import type { ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";

/* A form's submit button that shows it's working.

   While the form's server action runs, every submit button in that form
   is disabled (no double saves), and the one that was pressed shows a
   spinner in place of its label (CSS: [data-pending] in globals.css).
   The label stays in the DOM so the button keeps its size.

   Works in server components: drop it in wherever a plain <button>
   submitted a form. */
export default function SubmitButton({
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const status = useFormStatus();

  /* Which button was pressed? A form can have several (Approve / Reject).
     Match on formAction, or on name+value, else assume it's this one. */
  let mine = status.pending;
  if (mine && typeof props.formAction === "function") {
    mine = status.action === props.formAction;
  } else if (mine && props.name && props.value !== undefined && status.data) {
    mine = status.data.get(props.name) === String(props.value);
  }

  return (
    <button
      type="submit"
      {...props}
      disabled={disabled || status.pending}
      data-pending={mine || undefined}
      aria-busy={mine || undefined}
    >
      {children}
    </button>
  );
}
