import Link from "next/link";
import { AuthHeading } from "@/components/auth/fields";
import ForgotForm from "./ForgotForm";

export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Reset your password">
        Enter the email you signed up with. If it has an account, we&apos;ll send a 6-digit code to set a new password.
      </AuthHeading>

      <ForgotForm />

      <p className="mt-8 text-sm text-[var(--color-muted)]">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-[var(--color-signal)] hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
