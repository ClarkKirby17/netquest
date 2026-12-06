import Link from "next/link";
import { Megaphone } from "lucide-react";
import { getSetting } from "@/lib/settings";
import { AuthAlert, AuthHeading } from "@/components/auth/fields";
import LoginForm from "./LoginForm";

/* The announcement banner and the registration toggle are live settings,
   so this page must be rendered per request. */
export const dynamic = "force-dynamic";

/* ONE login for every role. The account's role decides where you
   land — there is no separate admin URL. */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ closed?: string; reset?: string }>;
}) {
  const { closed, reset } = await searchParams;
  const [announcement, registrationOpen] = await Promise.all([
    getSetting("announcement"),
    getSetting("registration_enabled"),
  ]);

  return (
    <>
      {announcement && (
        <div className="mb-7 flex items-start gap-3 rounded-[10px] border border-[rgba(255,184,77,.35)] bg-[rgba(255,184,77,.08)] px-4 py-3">
          <Megaphone size={16} className="mt-0.5 shrink-0 text-[var(--color-warn)]" aria-hidden />
          <p className="text-sm">{announcement}</p>
        </div>
      )}

      <AuthHeading title="Welcome back">Sign in to pick up where you left off.</AuthHeading>

      <div className="mt-6 space-y-3 empty:hidden">
        {reset && <AuthAlert tone="success">Password updated. Sign in with your new one.</AuthAlert>}
        {closed && (
          <AuthAlert tone="info">Registration is closed at the moment. Ask your instructor if you need an account.</AuthAlert>
        )}
      </div>

      <LoginForm />

      {registrationOpen === "1" && (
        <p className="mt-8 text-sm text-[var(--color-muted)]">
          New to NetQuest?{" "}
          <Link href="/register" className="font-medium text-[var(--color-signal)] hover:underline">
            Create an account
          </Link>
        </p>
      )}
    </>
  );
}
