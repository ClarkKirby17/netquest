import Link from "next/link";
import { Check, Clock } from "lucide-react";
import { AuthHeading } from "@/components/auth/fields";

export default function PendingPage() {
  return (
    <>
      <AuthHeading title="Almost there">
        Your email is confirmed. The account now waits for approval: students by their instructor, instructors by an admin.
        You can sign in as soon as that happens.
      </AuthHeading>

      <ol className="mt-8 space-y-4">
        <li className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-signal-soft)] text-[var(--color-signal)]">
            <Check size={15} aria-hidden />
          </span>
          <span>Email confirmed</span>
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[rgba(255,184,77,.12)] text-[var(--color-warn)]">
            <Clock size={15} aria-hidden />
          </span>
          <span>Waiting for approval</span>
        </li>
      </ol>

      <Link href="/login" className="btn btn-ghost mt-9">
        Back to sign in
      </Link>
    </>
  );
}
