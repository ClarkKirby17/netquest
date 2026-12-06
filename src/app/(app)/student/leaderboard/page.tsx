import Link from "next/link";
import { Award, Crown, Trophy, TrendingUp } from "lucide-react";
import { requireRole } from "@/lib/guard";
import { initials, SCOPES, standings, type Scope, type Standing } from "@/lib/standings";
import { cn } from "@/lib/utils";
import TimeBoards from "./TimeBoards";

const SCOPE_LABEL: Record<Scope, string> = { class: "My class", section: "My section", all: "Everyone" };

/* Podium metals: used only here, for the top three. */
const METAL = [
  { ring: "#f5c451", glow: "rgba(245,196,81,.35)", label: "1st" },
  { ring: "#c9d4e3", glow: "rgba(201,212,227,.28)", label: "2nd" },
  { ring: "#d6905c", glow: "rgba(214,144,92,.3)", label: "3rd" },
];

const BOARDS = [
  { key: "points", label: "Points" },
  { key: "finish", label: "Fastest finish" },
  { key: "runs", label: "Fastest runs" },
] as const;
type Board = (typeof BOARDS)[number]["key"];

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; board?: string; game?: string }>;
}) {
  const me = await requireRole("student");
  const { scope: raw, board: rawBoard, game } = await searchParams;
  const scope: Scope = SCOPES.includes(raw as Scope) ? (raw as Scope) : "class";
  const board: Board = BOARDS.some((b) => b.key === rawBoard) ? (rawBoard as Board) : "points";
  const { rows, me: mine, ahead } = await standings(me.userId, scope);

  const leader = rows[0]?.points ?? 0;
  const podium = rows.filter((r) => r.rank <= 3).slice(0, 3);
  const rest = rows.slice(podium.length, 100);
  const meInRest = mine && !podium.some((p) => p.userId === mine.userId) && !rest.some((r) => r.userId === mine.userId);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">Leaderboard</h1>
          <p className="mt-1.5 text-[var(--color-muted)]">
            {board === "points"
              ? "Points come from your module game scores, the final assessment and arcade runs."
              : board === "finish"
                ? "Who finished every module the fastest."
                : "The fastest passing run on each game."}
          </p>
        </div>
        <nav className="inline-flex rounded-[12px] border border-[var(--color-line)] bg-[var(--color-deep)] p-1" aria-label="Who to compare with">
          {SCOPES.map((s) => (
            <Link
              key={s}
              href={`/student/leaderboard?scope=${s}${board !== "points" ? `&board=${board}` : ""}${board === "runs" && game ? `&game=${game}` : ""}`}
              aria-current={scope === s ? "page" : undefined}
              className={cn(
                "rounded-[9px] px-4 py-2 text-sm transition-colors",
                scope === s
                  ? "bg-[var(--color-signal)] font-semibold text-[var(--color-void)]"
                  : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
              )}
            >
              {SCOPE_LABEL[s]}
            </Link>
          ))}
        </nav>
      </div>

      <nav className="mb-6 flex gap-1 border-b border-[var(--color-line)]" aria-label="Leaderboard">
        {BOARDS.map((b) => (
          <Link
            key={b.key}
            href={`/student/leaderboard?scope=${scope}${b.key === "points" ? "" : `&board=${b.key}`}`}
            aria-current={board === b.key ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors",
              board === b.key
                ? "border-[var(--color-signal)] font-semibold text-[var(--color-text)]"
                : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]"
            )}
          >
            {b.label}
          </Link>
        ))}
      </nav>

      {board !== "points" ? (
        <TimeBoards userId={me.userId} scope={scope} board={board} gameId={Number(game) || null} />
      ) : rows.length === 0 ? (
        <div className="nq-card flex flex-col items-center px-6 py-16 text-center">
          <Trophy size={28} className="text-[var(--color-muted)]" />
          <p className="mt-3 font-semibold">Nobody here yet</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">Once classmates start earning points, they&apos;ll show up.</p>
        </div>
      ) : (
        <>
          {mine && <YourStanding me={mine} ahead={ahead} total={rows.length} />}

          <section aria-label="Top three" className="nq-podium mb-6">
            {[podium[1], podium[0], podium[2]].map((p, slot) =>
              p ? <PodiumSpot key={p.userId} p={p} place={[1, 0, 2][slot]} isMe={p.userId === me.userId} /> : <div key={slot} />
            )}
          </section>

          {rest.length > 0 && (
            <ol className="nq-card divide-y divide-[var(--color-line)] overflow-hidden" aria-label="Everyone else">
              {rest.map((r) => (
                <Row key={r.userId} r={r} leader={leader} isMe={r.userId === me.userId} />
              ))}
              {meInRest && mine && (
                <>
                  <li className="px-5 py-1.5 text-center text-xs text-[var(--color-faint)]" aria-hidden>
                    ⋯
                  </li>
                  <Row r={mine} leader={leader} isMe />
                </>
              )}
            </ol>
          )}
        </>
      )}
    </>
  );
}

function YourStanding({ me, ahead, total }: { me: Standing; ahead: Standing | null; total: number }) {
  const gap = ahead ? ahead.points - me.points : 0;
  const toward = ahead ? Math.round((me.points / Math.max(1, ahead.points)) * 100) : 100;
  return (
    <div className="nq-card mb-6 flex flex-wrap items-center gap-x-8 gap-y-4 p-5 sm:p-6">
      <div className="flex items-baseline gap-2">
        <span className="font-[family-name:var(--font-display-src)] text-5xl font-bold text-[var(--color-signal)]">#{me.rank}</span>
        <span className="text-sm text-[var(--color-muted)]">of {total}</span>
      </div>
      <div className="min-w-[220px] flex-1">
        <p className="font-semibold">
          {me.rank === 1 ? "You're in first place." : ahead ? `${gap} point${gap === 1 ? "" : "s"} behind ${ahead.name.split(" ")[0]}` : "Keep going!"}
        </p>
        <p className="mt-0.5 text-sm text-[var(--color-muted)]">
          {me.rank === 1
            ? "Finish your next module to stay there."
            : "Passing a module's game assessment is the fastest way to climb."}
        </p>
        {ahead && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.06)]">
            <div className="h-full rounded-full bg-[var(--color-signal)]" style={{ width: `${toward}%` }} />
          </div>
        )}
      </div>
      <div className="flex gap-6 text-sm">
        <Fact icon={TrendingUp} value={me.points} label="points" />
        <Fact icon={Award} value={me.badges} label="badges" />
      </div>
    </div>
  );
}

function Fact({ icon: Icon, value, label }: { icon: typeof Award; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon size={16} className="text-[var(--color-muted)]" />
      <span className="font-[family-name:var(--font-mono-src)] font-bold">{value}</span>
      <span className="text-[var(--color-muted)]">{label}</span>
    </div>
  );
}

function PodiumSpot({ p, place, isMe }: { p: Standing; place: number; isMe: boolean }) {
  const metal = METAL[Math.min(p.rank, 3) - 1] ?? METAL[2];
  return (
    <div className="nq-podium-spot" data-place={place}>
      <div className="flex flex-col items-center px-2 text-center">
        {p.rank === 1 && <Crown size={22} className="mb-1.5" style={{ color: metal.ring }} aria-hidden />}
        <span
          className="nq-podium-avatar"
          style={{ borderColor: metal.ring, boxShadow: `0 0 0 4px var(--color-void), 0 0 26px ${metal.glow}` }}
        >
          {initials(p.name)}
        </span>
        <p className={cn("mt-3 max-w-full truncate font-semibold", isMe && "text-[var(--color-signal)]")} title={p.name}>
          {p.name}
          {isMe && <span className="sr-only"> (you)</span>}
        </p>
        <p className="text-xs text-[var(--color-muted)]">Level {p.level}</p>
        <p className="mt-1 font-[family-name:var(--font-mono-src)] text-xl font-bold">{p.points.toLocaleString()}</p>
      </div>
      <div className="nq-podium-block" style={{ borderTopColor: metal.ring }}>
        <span className="font-[family-name:var(--font-display-src)] text-3xl font-bold" style={{ color: metal.ring }}>
          {p.rank}
        </span>
        <span className="sr-only">{metal.label} place</span>
      </div>
    </div>
  );
}

function Row({ r, leader, isMe }: { r: Standing; leader: number; isMe: boolean }) {
  const pct = leader > 0 ? Math.round((r.points / leader) * 100) : 0;
  return (
    <li className={cn("flex items-center gap-4 px-5 py-3.5", isMe && "bg-[var(--color-signal-soft)]")}>
      <span className="w-9 shrink-0 text-right font-[family-name:var(--font-mono-src)] text-sm text-[var(--color-muted)]">{r.rank}</span>
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
          isMe ? "border-[var(--color-signal)] text-[var(--color-signal)]" : "border-[var(--color-line)] text-[var(--color-muted)]"
        )}
      >
        {initials(r.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate font-medium", isMe && "text-[var(--color-signal)]")}>
          {r.name}
          {isMe && <span className="ml-2 rounded-full bg-[var(--color-signal)] px-2 py-0.5 text-[.65rem] font-bold text-[var(--color-void)]">You</span>}
        </p>
        <p className="truncate text-xs text-[var(--color-muted)]">
          {r.section} · Level {r.level} · {r.badges} badge{r.badges === 1 ? "" : "s"}
        </p>
      </div>
      <div className="hidden w-40 sm:block" aria-hidden>
        <div className="h-1.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.05)]">
          <div className={cn("h-full rounded-full", isMe ? "bg-[var(--color-signal)]" : "bg-[var(--color-wire)]")} style={{ width: `${pct}%`, opacity: isMe ? 1 : 0.6 }} />
        </div>
      </div>
      <span className="w-16 shrink-0 text-right font-[family-name:var(--font-mono-src)] font-bold">{r.points.toLocaleString()}</span>
    </li>
  );
}
