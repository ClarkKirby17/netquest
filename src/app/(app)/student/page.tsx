import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  ArrowRight, Award, BookOpen, Check, Flame, Gamepad2, Lock, Play, Trophy,
} from "lucide-react";
import { db, lessonProgress, lessons, notifications } from "@/db";
import { requireRole } from "@/lib/guard";
import { visible } from "@/lib/notify";
import { modulesForStudent, overallStats } from "@/lib/learning";
import { badgeCatalog, LEVEL_TITLES, stateFor } from "@/lib/gamification";
import { initials, standings } from "@/lib/standings";
import { moduleGameCard } from "@/lib/game-assessments/student";
import { cn } from "@/lib/utils";
import BadgeIcon from "@/components/app/BadgeIcon";
import type { LucideIcon } from "lucide-react";

export default async function StudentDashboard() {
  const me = await requireRole("student");

  /* One query at a time on purpose. Many queries in parallel on
     Supabase's pooled connection (max 3, see db/index.ts) can stall the
     page forever; this page is fast enough sequential. */
  const stats = await overallStats(me.userId);
  const cards = await modulesForStudent(me.userId);
  const game = await stateFor(me.userId);
  const catalog = await badgeCatalog(me.userId);
  const board = await standings(me.userId, "class");
  const recent = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, me.userId), visible()))
    .orderBy(desc(notifications.createdAt))
    .limit(4);

  const current = stats.current;

  /* The next lesson to open in the current module, and its game once the
     lessons are done. */
  let nextLesson: { id: number; title: string; order: number } | null = null;
  let gameCard: Awaited<ReturnType<typeof moduleGameCard>> = null;
  if (current) {
    const ls = await db
      .select({ id: lessons.id, title: lessons.title, order: lessons.lessonOrder, completed: lessonProgress.completed })
      .from(lessons)
      .leftJoin(lessonProgress, and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, me.userId)))
      .where(eq(lessons.moduleId, current.id))
      .orderBy(asc(lessons.lessonOrder));
    const n = ls.find((l) => l.completed !== true);
    if (n) nextLesson = { id: n.id, title: n.title, order: ls.indexOf(n) + 1 };
    if (current.lessonsComplete && current.hasGame) gameCard = await moduleGameCard(me.userId, current.id);
  }

  const earned = catalog.filter((b) => b.earnedAt).sort((a, b) => +b.earnedAt! - +a.earnedAt!);
  const firstName = me.name.split(" ")[0];
  const top = board.rows.slice(0, 3);
  const meOutsideTop = board.me && !top.some((r) => r.userId === me.userId);

  return (
    <>
      {/* hero */}
      <section className="nq-dash-hero">
        <div className="nq-dash-hero-grid" aria-hidden />
        <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[1fr_minmax(0,420px)]">
          <div className="min-w-0">
            <p className="text-[var(--color-muted)]">Welcome back,</p>
            <h1 className="font-[family-name:var(--font-display-src)] text-4xl font-bold tracking-tight sm:text-5xl">{firstName}</h1>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-[var(--color-signal)] px-3 py-1 text-sm font-bold text-[var(--color-void)]">
                Level {game.level}
              </span>
              <span className="font-semibold">{game.title}</span>
            </div>
            <div className="mt-4 max-w-md">
              <div className="h-2.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.08)]">
                <div className="h-full rounded-full bg-[var(--color-signal)]" style={{ width: `${Math.max(2, game.levelPercent)}%` }} />
              </div>
              <p className="mt-2 text-sm text-[var(--color-muted)]">
                {game.xp.toLocaleString()} XP
                {game.level < LEVEL_TITLES.length && <> · {Math.max(0, game.ceilingXp - game.xp)} more to reach {LEVEL_TITLES[game.level]}</>}
              </p>
            </div>
          </div>

          {/* continue */}
          <div className="rounded-[16px] border border-[var(--color-line)] bg-[rgba(7,13,22,.55)] p-5 backdrop-blur-sm">
            {current ? (
              <>
                <p className="text-sm text-[var(--color-muted)]">
                  Module {current.moduleNumber} · {current.lessonsDone} of {current.lessonCount} lessons
                </p>
                <h2 className="mt-1 font-[family-name:var(--font-display-src)] text-xl font-bold leading-snug">{current.title}</h2>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.08)]">
                  <div className="h-full rounded-full bg-[var(--color-signal)]" style={{ width: `${current.percent}%` }} />
                </div>
                {nextLesson ? (
                  <Link href={`/student/lessons/${nextLesson.id}`} className="btn btn-primary mt-5 w-full justify-center whitespace-normal py-3 text-center leading-snug">
                    <Play size={16} className="shrink-0" /> Lesson {nextLesson.order}: {nextLesson.title}
                  </Link>
                ) : gameCard && gameCard.status !== "passed" ? (
                  <Link href={gameCard.href} className="btn btn-primary mt-5 w-full justify-center whitespace-normal py-3 text-center leading-snug">
                    <Gamepad2 size={16} className="shrink-0" /> Play {gameCard.gameName} to finish the module
                  </Link>
                ) : (
                  <Link href={`/student/modules/${current.id}`} className="btn btn-primary mt-5 w-full justify-center whitespace-normal py-3 text-center leading-snug">
                    Open module <ArrowRight size={16} />
                  </Link>
                )}
              </>
            ) : stats.modulesTotal > 0 && stats.modulesDone === stats.modulesTotal ? (
              <div className="py-2">
                <h2 className="font-[family-name:var(--font-display-src)] text-xl font-bold">Course complete</h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">Every module is done. Play arcade games for more points.</p>
                <Link href="/student/arcade" className="btn btn-primary mt-5 w-full justify-center whitespace-normal py-3 text-center leading-snug">
                  <Gamepad2 size={16} /> Arcade games
                </Link>
              </div>
            ) : (
              <div className="py-2">
                <h2 className="font-[family-name:var(--font-display-src)] text-xl font-bold">Nothing to start yet</h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">Your professor hasn&apos;t released a module yet.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* stats */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Trophy} tone="wire" value={board.me ? `#${board.me.rank}` : "—"} label={`in your class · ${board.me?.points ?? 0} pts`} href="/student/leaderboard" />
        <Stat icon={Flame} tone="warn" value={String(game.streakDays)} label={`day streak · best ${game.bestStreak}`} />
        <Stat icon={Award} tone="signal" value={`${earned.length}/${catalog.length}`} label="badges" href="/student/achievements" />
        <Stat icon={BookOpen} tone="plain" value={`${stats.percent}%`} label={`${stats.lessonsDone}/${stats.lessonsTotal} lessons`} href="/student/modules" />
      </div>

      {/* route */}
      {cards.length > 0 && (
        <section className="nq-card mt-4 p-5">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="font-semibold">Your route</h2>
            <Link href="/student/modules" className="-my-2 py-2 text-sm text-[var(--color-muted)] hover:text-[var(--color-signal)]">
              All modules
            </Link>
          </div>
          <ol className="nq-route" aria-label="Modules in order">
            {cards.map((m) => {
              const state = m.state === "completed" ? "done" : m.state === "locked" ? "locked" : "now";
              const node = (
                <>
                  <span className="nq-route-node">
                    {state === "done" ? <Check size={15} strokeWidth={3} /> : state === "locked" ? <Lock size={12} /> : m.moduleNumber}
                  </span>
                  <span className="nq-route-label">
                    <span className="block text-xs text-[var(--color-faint)]">M{m.moduleNumber}</span>
                    {m.title}
                  </span>
                </>
              );
              return (
                <li key={m.id} data-state={state}>
                  {state === "locked" ? (
                    <span className="nq-route-hop" aria-label={`Module ${m.moduleNumber}, ${m.title}, locked`}>{node}</span>
                  ) : (
                    <Link href={`/student/modules/${m.id}`} className="nq-route-hop" aria-label={`Module ${m.moduleNumber}, ${m.title}${state === "done" ? ", complete" : ", in progress"}`}>
                      {node}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* class */}
        <section className="nq-card p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Class standings</h2>
            <Link href="/student/leaderboard" className="-my-2 py-2 text-sm text-[var(--color-muted)] hover:text-[var(--color-signal)]">See all</Link>
          </div>
          {board.rows.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">No classmates yet.</p>
          ) : (
            <ul className="space-y-1">
              {top.map((r) => <MiniRow key={r.userId} r={r} isMe={r.userId === me.userId} />)}
              {meOutsideTop && board.me && (
                <>
                  <li className="py-0.5 text-center text-xs text-[var(--color-faint)]" aria-hidden>⋯</li>
                  <MiniRow r={board.me} isMe />
                </>
              )}
            </ul>
          )}
          {board.ahead && (
            <p className="mt-3 text-xs text-[var(--color-muted)]">
              {board.ahead.points - (board.me?.points ?? 0)} points to pass {board.ahead.name.split(" ")[0]}.
            </p>
          )}
        </section>

        {/* badges */}
        <section className="nq-card p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Latest badges</h2>
            <Link href="/student/achievements" className="-my-2 py-2 text-sm text-[var(--color-muted)] hover:text-[var(--color-signal)]">Trophy case</Link>
          </div>
          {earned.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">Finish your first lesson to earn First Steps.</p>
          ) : (
            <ul className="space-y-3">
              {earned.slice(0, 3).map((b) => (
                <li key={b.id} className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-signal)] text-[var(--color-void)] shadow-[0_0_16px_rgba(0,245,160,.3)]">
                    <BadgeIcon name={b.icon} size={18} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{b.name}</p>
                    <p className="truncate text-xs text-[var(--color-muted)]">{b.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* activity */}
        <section className="nq-card p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Recent activity</h2>
            <Link href="/account/notifications" className="-my-2 py-2 text-sm text-[var(--color-muted)] hover:text-[var(--color-signal)]">All</Link>
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">Nothing yet. Your badges and level-ups will show here.</p>
          ) : (
            <ul className="space-y-3">
              {recent.map((n) => (
                <li key={n.id} className="flex gap-3">
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.isRead ? "bg-[var(--color-line)]" : "bg-[var(--color-signal)]")} aria-hidden />
                  <div className="min-w-0">
                    <p className={cn("text-sm leading-snug", !n.isRead && "font-medium")}>{n.title}</p>
                    <p className="text-xs text-[var(--color-faint)]">{n.createdAt.toLocaleDateString([], { month: "short", day: "numeric" })}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* games */}
      <Link href="/student/arcade" className="nq-card nq-card-hover mt-4 flex items-center gap-5 p-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-wire-soft)] text-[var(--color-wire)]">
          <Gamepad2 size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Arcade games</p>
          <p className="text-sm text-[var(--color-muted)]">Play networking games. Your first 3 runs of each game every day earn leaderboard points.</p>
        </div>
        <ArrowRight size={18} className="text-[var(--color-muted)]" />
      </Link>
    </>
  );
}

function Stat({
  icon: Icon, value, label, tone, href,
}: { icon: LucideIcon; value: string; label: string; tone: "signal" | "wire" | "warn" | "plain"; href?: string }) {
  const tones = {
    signal: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]",
    wire: "text-[var(--color-wire)] bg-[var(--color-wire-soft)]",
    warn: "text-[var(--color-warn)] bg-[rgba(255,184,77,.1)]",
    plain: "text-[var(--color-muted)] bg-[rgba(255,255,255,.05)]",
  };
  const body = (
    <>
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]", tones[tone])}>
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <div className="font-[family-name:var(--font-display-src)] text-2xl font-bold leading-tight">{value}</div>
        <div className="text-xs leading-snug text-[var(--color-muted)]">{label}</div>
      </div>
    </>
  );
  return href ? (
    <Link href={href} className="nq-card nq-card-hover flex items-center gap-3 p-4">{body}</Link>
  ) : (
    <div className="nq-card flex items-center gap-3 p-4">{body}</div>
  );
}

function MiniRow({ r, isMe }: { r: { rank: number; name: string; points: number }; isMe: boolean }) {
  return (
    <li className={cn("flex items-center gap-3 rounded-[10px] px-2 py-1.5", isMe && "bg-[var(--color-signal-soft)]")}>
      <span className="w-6 text-center font-[family-name:var(--font-mono-src)] text-sm text-[var(--color-muted)]">{r.rank}</span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--color-line)] text-xs font-bold">
        {initials(r.name)}
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-sm", isMe ? "font-semibold text-[var(--color-signal)]" : "font-medium")}>
        {isMe ? "You" : r.name}
      </span>
      <span className="font-[family-name:var(--font-mono-src)] text-sm font-bold">{r.points}</span>
    </li>
  );
}
