import Link from "next/link";
import PatchPanel, { gameCountWord } from "@/components/auth/PatchPanel";

/* Sign-in, sign-up and password pages. The form sits on the left; the
   right side shows the games as ports on a patch panel, the one
   picture of what you're signing in to. Small screens get a slim strip
   of the same panel above the form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative z-10 grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <main className="flex flex-col px-6 py-8 sm:px-10 lg:px-16">
        <Link href="/" className="w-fit font-[family-name:var(--font-display-src)] text-lg font-bold tracking-tight">
          NET<span className="text-[var(--color-signal)]">QUEST</span>
        </Link>

        <div className="mt-6 max-w-xs lg:hidden">
          <PatchPanel compact />
        </div>

        <div className="flex flex-1 items-center py-10">
          <div className="w-full max-w-[25rem]">{children}</div>
        </div>

        <p className="text-xs text-[var(--color-faint)]">
          One sign-in for students, instructors and staff. Your account decides where you land.
        </p>
      </main>

      <aside className="relative hidden overflow-hidden border-l border-[var(--color-line)] bg-[#08101c] lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
        <div className="max-w-[34rem]">
          <h2 className="font-[family-name:var(--font-display-src)] text-[2.1rem] font-bold leading-[1.1] tracking-tight">
            {gameCountWord(true)} games, patched in and waiting.
          </h2>
          <p className="mt-4 max-w-md leading-relaxed text-[var(--color-muted)]">
            Every module ends in one of them, the arcade keeps all {gameCountWord()} open between lessons, and a Net CLI final
            assessment closes out the course.
          </p>
        </div>

        <div className="mt-12">
          <PatchPanel />
        </div>

        <dl className="mt-12 grid max-w-[34rem] gap-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="font-semibold">Modules in order</dt>
            <dd className="mt-1 leading-relaxed text-[var(--color-muted)]">Read the lessons, then pass the module&apos;s game to open the next one.</dd>
          </div>
          <div>
            <dt className="font-semibold">Arcade for points</dt>
            <dd className="mt-1 leading-relaxed text-[var(--color-muted)]">Your first runs of each game every day count toward the leaderboard.</dd>
          </div>
          <div>
            <dt className="font-semibold">Your class</dt>
            <dd className="mt-1 leading-relaxed text-[var(--color-muted)]">Join your section; your instructor approves you and follows your progress.</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
