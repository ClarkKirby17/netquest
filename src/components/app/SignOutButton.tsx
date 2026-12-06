"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/lib/auth-actions";
import SubmitButton from "@/components/ui/SubmitButton";

export const CONFIRM_SIGNOUT_KEY = "nq:confirm-signout";

/* Sign out, with an "are you sure?" step (on by default; it can be
   turned off in Settings → Preferences). The trigger is styled by the
   caller so it fits the sidebar, the profile menu and the settings page. */
export default function SignOutButton({
  className,
  title,
  role,
  children,
}: {
  className?: string;
  title?: string;
  role?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const ask = () => {
    let confirm = true;
    try {
      confirm = localStorage.getItem(CONFIRM_SIGNOUT_KEY) !== "0";
    } catch {
      /* storage unavailable: ask */
    }
    if (confirm) setOpen(true);
    else formRef.current?.requestSubmit();
  };

  return (
    <>
      <form ref={formRef} action={signOutAction} className="contents">
        <button type="button" onClick={ask} className={className} title={title} role={role}>
          {children}
        </button>
      </form>
      {open && <ConfirmDialog onCancel={() => setOpen(false)} />}
    </>
  );
}

function ConfirmDialog({ onCancel }: { onCancel: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="signout-title"
        aria-describedby="signout-body"
        className="nq-pop-in w-full max-w-sm rounded-[16px] border border-[var(--color-line)] bg-[var(--color-deep)] p-6 shadow-2xl"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[rgba(255,77,109,.12)] text-[var(--color-alert)]">
          <LogOut size={19} />
        </span>
        <h2 id="signout-title" className="mt-4 font-[family-name:var(--font-display-src)] text-lg font-bold">
          Sign out of NetQuest?
        </h2>
        <p id="signout-body" className="mt-1.5 text-sm text-[var(--color-muted)]">
          Your progress is saved. You&apos;ll need your email and password to sign back in.
        </p>
        <form action={signOutAction} className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} className="btn btn-ghost">
            Stay signed in
          </button>
          <SubmitButton className="btn border border-[rgba(255,77,109,.35)] bg-[rgba(255,77,109,.14)] text-[var(--color-alert)] hover:bg-[rgba(255,77,109,.22)]">
            Sign out
          </SubmitButton>
        </form>
      </div>
    </div>,
    document.body
  );
}
