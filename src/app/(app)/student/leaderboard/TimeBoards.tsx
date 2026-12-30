import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { Flag, Timer } from "lucide-react";
import { db, gameAssessments, modules, studentProfiles } from "@/db";
import { GAMES } from "@/lib/game-assessments/games";
import { courseFinishers, fastestRuns, formatDuration } from "@/lib/speed";
import type { Scope } from "@/lib/standings";
import { initials } from "@/lib/standings";
import { cn } from "@/lib/utils";

type Who = { userId: number; name: string; section: string; sectionId: number; instructorId: number | null };

/** Keep the people in the viewer's scope and re-rank them 1..n. */
function inScope<T extends Who>(rows: T[], scope: Scope, mine: { sectionId: number; instructorId: number | null } | null) {
  return rows.filter((r) => {
    if (scope === "section") return r.sectionId === mine?.sectionId;
    if (scope === "class") return r.instructorId === mine?.instructorId;
    return true;
  });
}

/* The two time boards: fastest to finish every module, and fastest
   passing run per game. Rendered on the Leaderboard page. */
export default async function TimeBoards({
  userId, scope, board, gameId,
}: {
  userId: number;
  scope: Scope;
  board: "finish" | "runs";
  gameId: number | null;
}) {
  const mine = await db.query.studentProfiles.findFirst({ where: eq(studentProfiles.userId, userId) });
  const me = mine ? { sectionId: mine.sectionId, instructorId: mine.instructorId } : null;

  if (board === "finish") {
    const rows = inScope(await courseFinishers(), scope, me);
    return (
      <section>
        <p className="mb-4 text-sm text-[var(--color-muted)]">
          Students who completed every module, ranked by how long it took from their first finished lesson to their last module.
          The 3 fastest earn the <strong className="text-[var(--color-text)]">Speedrunner</strong> badge.
        </p>
        {rows.length === 0 ? (
          <Empty icon={Flag} text="Nobody has finished every module yet. Be the first." />
        ) : (
          <ol className="nq-card divide-y divide-[var(--color-line)] overflow-hidden">
            {rows.map((r, i) => (
              <TimeRow
                key={r.userId}
                rank={i + 1}
                name={r.name}
                sub={`${r.section} · finished ${r.finishedAt.toLocaleDateString("en", { month: "short", day: "numeric" })}`}
                value={formatDuration(r.durationMs)}
                isMe={r.userId === userId}
              />
            ))}
          </ol>
        )}
      </section>
    );
  }

  /* Fastest runs: module games in module order, then the final tasks. */
  const moduleGames = await db
    .select({ id: gameAssessments.id, title: gameAssessments.title, n: modules.moduleNumber })
    .from(gameAssessments)
    .innerJoin(modules, eq(modules.id, gameAssessments.moduleId))
    .where(and(eq(gameAssessments.kind, "module"), eq(gameAssessments.status, "published")))
    .orderBy(asc(modules.moduleNumber));
  const finals = (
    await db
      .select({ id: gameAssessments.id, title: gameAssessments.title, game: gameAssessments.game, pts: gameAssessments.pointsPerRun })
      .from(gameAssessments)
      .where(and(eq(gameAssessments.kind, "arcade"), eq(gameAssessments.status, "published")))
      .orderBy(asc(gameAssessments.pointsPerRun), asc(gameAssessments.title))
  ).filter((g) => GAMES[g.game]?.terminal);
  const choices = [
    ...moduleGames.map((g) => ({ id: g.id, label: `M${g.n}` , title: g.title })),
    ...finals.map((g) => ({ id: g.id, label: g.title.replace(/^NET CLI\s*-\s*/i, "CLI "), title: g.title })),
  ];
  if (choices.length === 0) return <Empty icon={Timer} text="No published module games yet." />;
  const current = choices.find((c) => c.id === gameId) ?? choices[0];
  const rows = inScope(await fastestRuns(current.id), scope, me);

  return (
    <section>
      <p className="mb-3 text-sm text-[var(--color-muted)]">
        Each student&apos;s fastest <em>passing</em> run (pauses don&apos;t count). Setting a game&apos;s fastest time earns the{" "}
        <strong className="text-[var(--color-text)]">Record Breaker</strong> badge.
      </p>
      <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Game">
        {choices.map((c) => (
          <Link
            key={c.id}
            href={`/student/leaderboard?board=runs&scope=${scope}&game=${c.id}`}
            title={c.title}
            aria-current={c.id === current.id ? "page" : undefined}
            className={cn(
              "rounded-[8px] border px-2.5 py-1 font-[family-name:var(--font-mono-src)] text-xs transition-colors",
              c.id === current.id
                ? "border-[var(--color-signal)] bg-[var(--color-signal)] font-bold text-[var(--color-void)]"
                : "border-[var(--color-line)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
            )}
          >
            {c.label}
          </Link>
        ))}
      </nav>
      <h2 className="mb-3 font-semibold">{current.title}</h2>
      {rows.length === 0 ? (
        <Empty icon={Timer} text="Nobody has passed this game yet." />
      ) : (
        <ol className="nq-card divide-y divide-[var(--color-line)] overflow-hidden">
          {rows.map((r, i) => (
            <TimeRow
              key={r.userId}
              rank={i + 1}
              name={r.name}
              sub={`${r.section} · ${r.percent}%`}
              value={formatDuration(r.ms, true)}
              isMe={r.userId === userId}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

function TimeRow({ rank, name, sub, value, isMe }: { rank: number; name: string; sub: string; value: string; isMe: boolean }) {
  const medal = ["#f5c451", "#c9d4e3", "#d6905c"][rank - 1];
  return (
    <li className={cn("flex items-center gap-4 px-5 py-3.5", isMe && "bg-[var(--color-signal-soft)]")}>
      <span className="w-9 shrink-0 text-right font-[family-name:var(--font-mono-src)] text-sm font-bold" style={{ color: medal ?? "var(--color-muted)" }}>
        {rank}
      </span>
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
          isMe ? "border-[var(--color-signal)] text-[var(--color-signal)]" : "border-[var(--color-line)] text-[var(--color-muted)]"
        )}
        style={medal && !isMe ? { borderColor: medal } : undefined}
      >
        {initials(name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate font-medium", isMe && "text-[var(--color-signal)]")}>
          {name}
          {isMe && <span className="ml-2 rounded-full bg-[var(--color-signal)] px-2 py-0.5 text-[.65rem] font-bold text-[var(--color-void)]">You</span>}
        </p>
        <p className="truncate text-xs text-[var(--color-muted)]">{sub}</p>
      </div>
      <span className="shrink-0 font-[family-name:var(--font-mono-src)] font-bold">{value}</span>
    </li>
  );
}

function Empty({ icon: Icon, text }: { icon: typeof Timer; text: string }) {
  return (
    <div className="nq-card flex flex-col items-center px-6 py-14 text-center">
      <Icon size={26} className="text-[var(--color-muted)]" />
      <p className="mt-3 text-sm text-[var(--color-muted)]">{text}</p>
    </div>
  );
}
