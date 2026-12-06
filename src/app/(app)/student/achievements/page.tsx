import { and, count, eq } from "drizzle-orm";
import { Flame, Lock, Sparkles, Target } from "lucide-react";
import { db, gameScores, lessonProgress, moduleProgress, modules, userBadges, users } from "@/db";
import { requireRole } from "@/lib/guard";
import { badgeCatalog, LEVEL_TITLES, stateFor, xpForLevel } from "@/lib/gamification";
import { cn } from "@/lib/utils";
import BadgeIcon from "@/components/app/BadgeIcon";

const GROUPS: { title: string; blurb: string; slugs: string[] }[] = [
  { title: "Learning", blurb: "Lessons and modules", slugs: ["first-lesson", "first-module", "module-x3", "course-complete"] },
  { title: "Assessment games", blurb: "How you pass module games", slugs: ["quiz-first-try", "perfect-score"] },
  { title: "Habits", blurb: "Showing up and levelling up", slugs: ["streak-3", "streak-7", "level-5"] },
  { title: "Arcade", blurb: "Runs and high scores", slugs: ["first-game", "arcade-regular", "high-roller"] },
  { title: "Speed and certification", blurb: "Time leaderboards and the final assessment", slugs: ["speedrunner", "speed-record", "cli-certified"] },
];

export default async function AchievementsPage() {
  const me = await requireRole("student");

  /* One query at a time on purpose. Many queries in parallel on
     Supabase's pooled connection (max 3, see db/index.ts) can stall the
     page forever; this page is fast enough sequential. */
  const game = await stateFor(me.userId);
  const catalog = await badgeCatalog(me.userId);
  const [{ lessons }] = await db.select({ lessons: count() }).from(lessonProgress).where(and(eq(lessonProgress.userId, me.userId), eq(lessonProgress.completed, true)));
  const [{ done }] = await db.select({ done: count() }).from(moduleProgress).where(and(eq(moduleProgress.userId, me.userId), eq(moduleProgress.completed, true)));
  const [{ total }] = await db.select({ total: count() }).from(modules).where(eq(modules.isPublished, true));
  const [{ runs }] = await db.select({ runs: count() }).from(gameScores).where(eq(gameScores.userId, me.userId));
  const earners = await db.select({ badgeId: userBadges.badgeId, n: count() }).from(userBadges).groupBy(userBadges.badgeId);
  const [{ students }] = await db.select({ students: count() }).from(users).where(and(eq(users.role, "student"), eq(users.status, "active")));

  /* How far along each countable badge is: [have, need]. */
  const progress: Record<string, [number, number]> = {
    "first-lesson": [Number(lessons), 1],
    "first-module": [Number(done), 1],
    "module-x3": [Number(done), 3],
    "course-complete": [Number(done), Math.max(1, Number(total))],
    "streak-3": [game.streakDays, 3],
    "streak-7": [game.streakDays, 7],
    "first-game": [Number(runs), 1],
    "arcade-regular": [Number(runs), 10],
    "level-5": [game.level, 5],
  };
  const rarity = new Map(earners.map((e) => [e.badgeId, Number(e.n)]));
  const classSize = Math.max(1, Number(students));

  const earned = catalog.filter((b) => b.earnedAt);
  const nextUp = catalog
    .filter((b) => !b.earnedAt && progress[b.slug])
    .map((b) => {
      const [have, need] = progress[b.slug];
      return { b, have: Math.min(have, need), need, pct: Math.min(1, have / need) };
    })
    .sort((x, y) => y.pct - x.pct)[0];

  const known = new Set(GROUPS.flatMap((g) => g.slugs));
  const groups = [
    ...GROUPS,
    { title: "More", blurb: "", slugs: catalog.filter((b) => !known.has(b.slug)).map((b) => b.slug) },
  ].filter((g) => g.slugs.some((s) => catalog.some((b) => b.slug === s)));

  const ring = 2 * Math.PI * 52;

  return (
    <>
      <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">Achievements</h1>
      <p className="mt-1.5 text-[var(--color-muted)]">
        {earned.length} of {catalog.length} badges earned. Here&apos;s everything left to chase.
      </p>

      {/* level */}
      <section className="nq-card relative mt-6 overflow-hidden p-6 sm:p-8">
        <div className="nq-ach-glow" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-8">
          <div className="relative h-[124px] w-[124px] shrink-0">
            <svg viewBox="0 0 124 124" className="h-full w-full -rotate-90" aria-hidden>
              <circle cx="62" cy="62" r="52" fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="9" />
              <circle
                cx="62" cy="62" r="52" fill="none" stroke="var(--color-signal)" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={ring} strokeDashoffset={ring * (1 - game.levelPercent / 100)}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-[var(--color-muted)]">Level</span>
              <span className="font-[family-name:var(--font-display-src)] text-4xl font-bold leading-none">{game.level}</span>
            </div>
          </div>

          <div className="min-w-[220px] flex-1">
            <h2 className="font-[family-name:var(--font-display-src)] text-3xl font-bold">{game.title}</h2>
            <p className="mt-1 text-[var(--color-muted)]">
              <span className="font-[family-name:var(--font-mono-src)] text-[var(--color-signal)]">{game.xp.toLocaleString()}</span>
              {" / "}
              {game.ceilingXp.toLocaleString()} XP
              {game.level < LEVEL_TITLES.length && (
                <> · {Math.max(0, game.ceilingXp - game.xp)} XP to {LEVEL_TITLES[game.level]}</>
              )}
            </p>
            <ol className="nq-ladder mt-5" aria-label="Level ladder">
              {LEVEL_TITLES.map((t, i) => {
                const lvl = i + 1;
                const state = lvl < game.level ? "done" : lvl === game.level ? "now" : "next";
                return (
                  <li key={t} data-state={state} title={`Level ${lvl}: ${t} (${xpForLevel(lvl).toLocaleString()} XP)`}>
                    <span className="sr-only">
                      Level {lvl}, {t}
                      {state === "now" ? " (current)" : state === "done" ? " (reached)" : ""}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="flex gap-3">
            <div className="rounded-[14px] border border-[rgba(255,184,77,.25)] bg-[rgba(255,184,77,.07)] px-5 py-4 text-center">
              <Flame size={20} className="mx-auto text-[var(--color-warn)]" />
              <div className="mt-1 font-[family-name:var(--font-display-src)] text-3xl font-bold">{game.streakDays}</div>
              <div className="text-xs text-[var(--color-muted)]">day streak</div>
            </div>
            <div className="rounded-[14px] border border-[var(--color-line)] px-5 py-4 text-center">
              <Sparkles size={20} className="mx-auto text-[var(--color-muted)]" />
              <div className="mt-1 font-[family-name:var(--font-display-src)] text-3xl font-bold">{game.bestStreak}</div>
              <div className="text-xs text-[var(--color-muted)]">best streak</div>
            </div>
          </div>
        </div>
      </section>

      {/* next badge */}
      {nextUp && (
        <section className="nq-card mt-4 flex flex-wrap items-center gap-5 border-[rgba(0,201,255,.28)] p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-wire-soft)] text-[var(--color-wire)]">
            <Target size={22} />
          </span>
          <div className="min-w-[200px] flex-1">
            <p className="text-sm text-[var(--color-muted)]">Closest badge</p>
            <p className="font-semibold">
              {nextUp.b.name}: <span className="font-normal text-[var(--color-muted)]">{nextUp.b.description}</span>
            </p>
          </div>
          <div className="w-full sm:w-56">
            <div className="flex justify-between text-xs text-[var(--color-muted)]">
              <span>{nextUp.have} of {nextUp.need}</span>
              <span>{Math.round(nextUp.pct * 100)}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[rgba(255,255,255,.06)]">
              <div className="h-full rounded-full bg-[var(--color-wire)]" style={{ width: `${nextUp.pct * 100}%` }} />
            </div>
          </div>
        </section>
      )}

      {/* badges */}
      <div className="mt-8 space-y-8">
        {groups.map((g) => {
          const items = g.slugs.map((s) => catalog.find((b) => b.slug === s)).filter((b): b is NonNullable<typeof b> => Boolean(b));
          const got = items.filter((b) => b.earnedAt).length;
          return (
            <section key={g.title}>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="font-[family-name:var(--font-display-src)] text-lg font-bold">
                  {g.title} {g.blurb && <span className="ml-1 text-sm font-normal text-[var(--color-muted)]">{g.blurb}</span>}
                </h2>
                <span className="text-sm text-[var(--color-muted)]">{got}/{items.length}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((b) => {
                  const has = Boolean(b.earnedAt);
                  const p = progress[b.slug];
                  const pct = p ? Math.min(100, Math.round((p[0] / p[1]) * 100)) : null;
                  const share = Math.round(((rarity.get(b.id) ?? 0) / classSize) * 100);
                  return (
                    <article key={b.id} className={cn("nq-badge", has ? "nq-badge-on" : "nq-badge-off")}>
                      <div className="nq-badge-medal" aria-hidden>
                        <BadgeIcon name={b.icon} size={26} />
                        {!has && (
                          <span className="nq-badge-lock">
                            <Lock size={11} />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold">{b.name}</h3>
                        <p className="mt-0.5 text-sm leading-snug text-[var(--color-muted)]">{b.description}</p>
                        {has ? (
                          <p className="mt-2 text-xs text-[var(--color-signal)]">
                            Earned {new Date(b.earnedAt!).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
                            <span className="text-[var(--color-faint)]"> · {share}% of students have it</span>
                          </p>
                        ) : pct !== null ? (
                          <div className="mt-2.5">
                            <div className="h-1.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.06)]">
                              <div className="h-full rounded-full bg-[var(--color-muted)]" style={{ width: `${pct}%` }} />
                            </div>
                            <p className="mt-1 text-xs text-[var(--color-faint)]">
                              {Math.min(p![0], p![1])} of {p![1]}
                            </p>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-[var(--color-faint)]">{share}% of students have it</p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
