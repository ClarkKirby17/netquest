import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db, gameAssessments, gameCliObjectives } from "@/db";
import { requireRole } from "@/lib/guard";
import { GAMES } from "@/lib/game-assessments/games";
import { CLI_LEVELS, CLI_TOPOLOGIES, isCliLevel, isCliTopology, scenarioList } from "@/lib/cli-levels";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import ScenarioForm from "./ScenarioForm";

/* Add or edit one NET CLI site (a topology × level scenario).
   ?v=N edits scenario N; ?level=…&topology=… adds a new one. */
export default async function ScenarioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string; level?: string; topology?: string; error?: string; saved?: string }>;
}) {
  await requireRole("admin", "superadmin");
  const { id: raw } = await params;
  const sp = await searchParams;
  const id = Number(raw);
  const a = id ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) }) : null;
  if (!a || a.kind !== "arcade" || !GAMES[a.game].terminal) notFound();

  const v = Number(sp.v) || null;
  const existing = v ? scenarioList(a.cliScenarios)[v - 1] : null;
  if (v && !existing) notFound();

  const level = existing?.level ?? (isCliLevel(sp.level) ? sp.level : "easy");
  const topology = existing?.topology ?? (isCliTopology(sp.topology) ? sp.topology : "inter-switch");
  const tasks = v
    ? (
        await db
          .select()
          .from(gameCliObjectives)
          .where(and(eq(gameCliObjectives.assessmentId, id), eq(gameCliObjectives.variant, v)))
          .orderBy(asc(gameCliObjectives.sortOrder), asc(gameCliObjectives.id))
      )
        .filter((t) => t.kind !== "saved")
        .map((t) => ({ kind: t.kind as string, iface: t.iface ?? "", value: t.value ?? "", value2: t.value2 ?? "" }))
    : [];

  return (
    <>
      <Link
        href={`/admin/assessment-task?level=${level}`}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] transition-colors hover:text-[var(--color-signal)]"
      >
        <ArrowLeft size={14} /> {a.title} · {CLI_LEVELS[level].label}
      </Link>
      <h1 className="font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">
        {existing ? `Edit "${existing.title}"` : "Add a site"}
      </h1>
      <p className="mt-1.5 max-w-3xl text-[var(--color-muted)]">
        {topology ? CLI_TOPOLOGIES[topology].label : "Topology"} · {CLI_LEVELS[level].label}. Write what students read in the terminal, then
        list the tasks that are graded. The diagram on the right is drawn from your tasks, exactly as students will see it.
      </p>

      <div className="mt-5">
        <FlashBanner saved={sp.saved} error={sp.error} />
      </div>

      <ScenarioForm
        assessmentId={id}
        variant={v}
        initial={{
          level,
          topology: topology ?? "inter-switch",
          title: existing?.title ?? "",
          briefing: existing?.briefing ?? "",
          tasks: tasks.length ? tasks : [{ kind: "hostname", iface: "", value: "", value2: "" }],
        }}
      />
    </>
  );
}
