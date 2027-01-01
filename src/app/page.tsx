import Link from "next/link";
import { ArrowRight, Mail, MapPin } from "lucide-react";
import TraceHero from "@/components/landing/TraceHero";
import TeamGrid from "@/components/landing/TeamGrid";
import GameArt from "@/components/arcade/GameArt";
import { GAMES } from "@/lib/game-assessments/games";
import type { AssessmentGame } from "@/db/schema";
import { PANEL_GAMES, gameCountWord } from "@/components/auth/PatchPanel";

/* Drop photos into public/team/ using these filenames. Square images
   look best — around 400x400. Any card without a photo falls back to
   initials, so the section never looks broken while you gather them. */
const TEAM = [
  { name: "Jed Neo Mirabueno", photo: "/team/jed.jpg", role: "UX/UI Designer" },
  { name: "Jorence Perualila", photo: "/team/jorence.jpg", role: "Web Developer" },
  { name: "Clark Kirby Normor", photo: "/team/clark.jpg", role: "Full Stack Developer" },
  { name: "MJ Quinones", photo: "/team/michael.jpg", role: "Backend Developer" },
  { name: "John Michael Dela Cruz", photo: "/team/john.jpg", role: "Front-end Developer" },
];

/* What one module looks like, start to finish: a real sequence, drawn
   as hops on a path like the traceroute above it. */
const PATH = [
  { title: "Read the lessons", body: "Pages mark themselves read as you go. Diagrams, videos and examples sit inside the text." },
  { title: "Answer the checks", body: "Short questions inside a lesson make sure the idea landed before you move on." },
  { title: "Pass the module game", body: `Every module ends in one of the ${gameCountWord()} games, with questions along the way as you play.` },
  { title: "Open the next module", body: "Passing unlocks what comes next and earns XP. Failing just means another go." },
];

const STUDENTS = [
  ["Levels", "Climb from Cable Apprentice to Network Legend as XP comes in from lessons and games."],
  ["Badges and streaks", "Collect badges for milestones and keep a daily streak going."],
  ["Class leaderboard", "Arcade points put you on your section's board, next to the people you sit with."],
];
const TEACHERS = [
  ["Approvals", "Students register into a real section and their instructor approves them, so rosters stay right."],
  ["Progress at a glance", "See which lesson a class stalls on and which module game it struggles with."],
  ["Your own questions", "Admins write the questions for every game, and Net CLI's router objectives, without touching code."],
];

/* The eight shown first; the rest open with "Show all". */
const FIRST: AssessmentGame[] = [
  "net-defense", "console-quest", "cable-crew", "packet-courier",
  "night-shift", "collision-course", "route-architect", "frame-slicer",
];
const SHOWN = PANEL_GAMES.filter((g) => FIRST.includes(g));
const REST = PANEL_GAMES.filter((g) => !FIRST.includes(g));

const SECTIONS = [["#path", "How it works"], ["#arcade", "Games"], ["#classes", "For classes"], ["#team", "Team"]];

function GameGrid({ games, className }: { games: AssessmentGame[]; className?: string }) {
  return (
    <ul className={"grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 " + (className ?? "")}>
      {games.map((g) => (
        <li key={g} className="overflow-hidden rounded-[14px] border border-[var(--color-line)] bg-[var(--color-surface)]">
          <GameArt game={g} className="aspect-[16/9]" />
          <div className="p-3 sm:p-4">
            <h3 className="font-semibold">{GAMES[g].name}</h3>
            <p className="mt-1 text-sm leading-snug text-[var(--color-muted)] sm:leading-relaxed">{GAMES[g].tagline}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function LandingPage() {
  return (
    <div className="relative z-10">
      {/* ─────────────── nav ─────────────── */}
      <header className="sticky top-0 z-30 border-b border-[var(--color-line)] bg-[rgba(7,13,22,.85)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5">
          <Link href="/" className="font-[family-name:var(--font-display-src)] text-lg font-bold tracking-tight">
            NET<span className="text-[var(--color-signal)]">QUEST</span>
          </Link>
          <nav aria-label="Sections" className="hidden items-center gap-7 text-sm text-[var(--color-muted)] md:flex">
            {SECTIONS.map(([href, label]) => (
              <a key={href} href={href} className="py-3 transition-colors hover:text-[var(--color-text)]">{label}</a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2.5">
            <Link href="/login" className="btn btn-ghost">Sign in</Link>
            <Link href="/register" className="btn btn-primary hidden sm:inline-flex">Create account</Link>
          </div>
        </div>
      </header>

      {/* ─────────────── hero ─────────────── */}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-12 sm:pb-24 sm:pt-20">
        <div className="grid items-center gap-14 lg:grid-cols-[1fr_1.08fr]">
          <div>
            <h1 className="font-[family-name:var(--font-display-src)] text-[2.75rem] font-bold leading-[1.04] tracking-tight sm:text-6xl">
              Learn networking by playing it.
            </h1>
            <p className="mt-6 max-w-[34rem] text-[1.08rem] leading-relaxed text-[var(--color-muted)]">
              NetQuest is your networking course as a game. Read a module, then prove it inside one: route a
              packet, defend a firewall, configure a router from a real command line. Pass, and the next module opens.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/register" className="btn btn-primary px-5 py-3">
                Create your account <ArrowRight size={16} aria-hidden />
              </Link>
              <Link href="/login" className="btn btn-ghost px-5 py-3">I already have one</Link>
            </div>
            <p className="mt-5 text-sm text-[var(--color-faint)]">For students and instructors in a NetQuest class.</p>
          </div>
          <TraceHero />
        </div>
      </section>

      {/* ─────────────── one module, start to finish ─────────────── */}
      <section id="path" className="scroll-mt-16 border-t border-[var(--color-line)] bg-[var(--color-deep)]">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
          <h2 className="max-w-xl font-[family-name:var(--font-display-src)] text-4xl font-bold tracking-tight">
            One module, start to finish
          </h2>
          <p className="mt-3 max-w-xl text-[var(--color-muted)]">Modules open in order. Here is the route through each one.</p>

          <ol className="relative mt-14 grid gap-10 md:grid-cols-4 md:gap-6">
            {/* the wire between hops */}
            <span aria-hidden className="absolute left-[15px] top-4 h-[calc(100%-2rem)] w-px bg-[var(--color-line)] md:left-4 md:right-4 md:top-[15px] md:h-px md:w-auto" />
            {PATH.map((step, i) => (
              <li key={step.title} className="relative pl-12 md:pl-0">
                <span
                  className={
                    "absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full border-2 bg-[var(--color-deep)] font-[family-name:var(--font-mono-src)] text-xs font-bold md:relative " +
                    (i === PATH.length - 1
                      ? "border-[var(--color-signal)] text-[var(--color-signal)]"
                      : "border-[#2b3f60] text-[var(--color-muted)]")
                  }
                >
                  {i + 1}
                </span>
                <h3 className="text-[1.05rem] font-semibold md:mt-5">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─────────────── the arcade ─────────────── */}
      <section id="arcade" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-16 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="font-[family-name:var(--font-display-src)] text-4xl font-bold tracking-tight">{gameCountWord(true)} games, always open</h2>
            <p className="mt-3 max-w-xl text-[var(--color-muted)]">
              The same games that end each module also live in the arcade. Your first runs of each one every day earn
              leaderboard points; after that, play for practice as much as you like. Finish every module to unlock the
              Net CLI final assessment and its certificate.
            </p>
          </div>
        </div>

        <GameGrid games={SHOWN} className="mt-10 sm:mt-12" />
        <details className="group mt-6">
          <summary className="btn btn-ghost w-full list-none sm:w-auto [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show all {PANEL_GAMES.length} games</span>
            <span className="hidden group-open:inline">Show fewer games</span>
          </summary>
          <GameGrid games={REST} className="mt-6" />
        </details>
      </section>

      {/* ─────────────── for students / for classes ─────────────── */}
      <section id="classes" className="scroll-mt-16 border-y border-[var(--color-line)] bg-[var(--color-deep)]">
        <div className="mx-auto grid max-w-6xl gap-16 px-5 py-16 sm:py-24 md:grid-cols-2">
          <div>
            <h2 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">For students</h2>
            <dl className="mt-8 divide-y divide-[var(--color-line)] border-y border-[var(--color-line)]">
              {STUDENTS.map(([t, b]) => (
                <div key={t} className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
                  <dt className="font-semibold">{t}</dt>
                  <dd className="text-sm leading-relaxed text-[var(--color-muted)]">{b}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">For instructors</h2>
            <dl className="mt-8 divide-y divide-[var(--color-line)] border-y border-[var(--color-line)]">
              {TEACHERS.map(([t, b]) => (
                <div key={t} className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
                  <dt className="font-semibold">{t}</dt>
                  <dd className="text-sm leading-relaxed text-[var(--color-muted)]">{b}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ─────────────── team ─────────────── */}
      <section id="team" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-16 sm:py-24">
        <h2 className="font-[family-name:var(--font-display-src)] text-4xl font-bold tracking-tight">The team behind NetQuest</h2>
        <p className="mt-3 max-w-xl text-[var(--color-muted)]">Five students who thought networking class deserved better than slides.</p>
        <TeamGrid team={TEAM} />
      </section>

      {/* ─────────────── sign up ─────────────── */}
      <section className="border-t border-[var(--color-line)] bg-[var(--color-deep)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-20 md:flex-row md:items-center">
          <div>
            <h2 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">Ready for module one?</h2>
            <p className="mt-2 text-[var(--color-muted)]">Register with your course and section. Your instructor approves you and you&apos;re in.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/register" className="btn btn-primary px-5 py-3">
              Create your account <ArrowRight size={16} aria-hidden />
            </Link>
            <Link href="/login" className="btn btn-ghost px-5 py-3">Sign in</Link>
          </div>
        </div>
      </section>

      {/* ─────────────── footer ─────────────── */}
      <footer className="border-t border-[var(--color-line)] bg-[var(--color-void)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-8 text-sm text-[var(--color-muted)]">
          <span className="font-[family-name:var(--font-display-src)] font-bold text-[var(--color-text)]">
            NET<span className="text-[var(--color-signal)]">QUEST</span>
          </span>
          <nav aria-label="Page sections" className="flex w-full flex-wrap gap-x-6 md:hidden">
            {SECTIONS.map(([href, label]) => (
              <a key={href} href={href} className="py-2.5 hover:text-[var(--color-text)]">{label}</a>
            ))}
          </nav>
          <span className="flex items-center gap-2">
            <Mail size={14} aria-hidden /> team@netquest.academy
          </span>
          <span className="flex items-center gap-2">
            <MapPin size={14} aria-hidden /> Caloocan, Philippines
          </span>
          <span>© {new Date().getFullYear()} Mirabueno, Perualila, Normor, Quinones, Dela Cruz</span>
        </div>
      </footer>
    </div>
  );
}
