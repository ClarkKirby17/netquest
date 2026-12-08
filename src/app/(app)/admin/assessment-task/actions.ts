"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, gameAssessments, gameCliObjectives, auditLogs } from "@/db";
import { requireRole } from "@/lib/guard";
import { GAMES } from "@/lib/game-assessments/games";
import { CLI_LEVELS, isCliLevel, isCliTopology, levelConfig, scenarioList, type CliLevel } from "@/lib/cli-levels";
import { checkScenario, type TaskInput } from "@/lib/cli-scenario-rules";

/* ══════════════════════════════════════════════════════════════
   NET CLI scenarios, managed per level on the admin Assessment task page.
   A scenario (one site of a topology × level) lives in two places:
   game_assessments.cli_scenarios[n - 1] (topology, level, name, briefing)
   and game_cli_objectives rows with variant = n (its tasks). Deleting
   leaves null in cli_scenarios so later scenario numbers never shift
   (students' runs refer to them).
   ══════════════════════════════════════════════════════════════ */

const HOME = "/admin/assessment-task";
type Me = { userId: number; role: string };

function back(level: string | null, msg: { saved?: string; error?: string }): never {
  const qs = new URLSearchParams();
  if (level) qs.set("level", level);
  if (msg.saved) qs.set("saved", msg.saved);
  if (msg.error) qs.set("error", msg.error);
  redirect(`${HOME}?${qs.toString()}`);
}

async function audit(me: Me, event: string, details: string) {
  await db.insert(auditLogs).values({ event, userId: me.userId, userRole: me.role, details: details.slice(0, 500) });
}

async function loadCli(id: number) {
  const a = id ? await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) }) : null;
  if (!a || a.kind !== "arcade" || !GAMES[a.game].terminal) back(null, { error: "That NET CLI game no longer exists." });
  return a;
}

function refresh(id: number) {
  revalidatePath(HOME);
  revalidatePath(`${HOME}/${id}`);
  revalidatePath("/student/assessment");
}

/** Raw stored list (keeps nulls, so positions = scenario numbers). */
function rawList(a: { cliScenarios: unknown }) {
  return Array.isArray(a.cliScenarios) ? [...(a.cliScenarios as unknown[])] : [];
}

/* ───────────────────────────── save (add / edit) ───────────────────────────── */

export async function saveScenario(formData: FormData) {
  const me = await requireRole("admin", "superadmin");
  const id = Number(formData.get("assessmentId"));
  const a = await loadCli(id);
  const level = String(formData.get("level") ?? "");
  const topology = String(formData.get("topology") ?? "");
  const variantRaw = Number(formData.get("variant"));
  const editUrl = `${HOME}/${id}/scenario?${variantRaw ? `v=${variantRaw}` : `level=${level}&topology=${topology}`}`;
  const fail = (error: string): never => redirect(`${editUrl}&error=${encodeURIComponent(error)}`);

  if (!isCliLevel(level)) fail("Pick a level.");
  if (!isCliTopology(topology)) fail("Pick a topology.");

  let tasks: TaskInput[] = [];
  try {
    const parsed = JSON.parse(String(formData.get("tasks") ?? "[]"));
    tasks = Array.isArray(parsed) ? parsed.slice(0, 60) : [];
  } catch {
    fail("The task list couldn't be read. Try again.");
  }
  const checked = checkScenario({
    title: String(formData.get("title") ?? ""),
    briefing: String(formData.get("briefing") ?? ""),
    tasks,
  });
  if (checked.errors.length) fail(checked.errors.join(" "));

  const list = rawList(a);
  const editing = variantRaw > 0 && variantRaw <= list.length && list[variantRaw - 1] ? variantRaw : null;
  const variant = editing ?? list.length + 1;
  list[variant - 1] = { topology, level, title: checked.title, briefing: checked.briefing };

  await db.transaction(async (tx) => {
    await tx.delete(gameCliObjectives).where(and(eq(gameCliObjectives.assessmentId, id), eq(gameCliObjectives.variant, variant)));
    await tx.insert(gameCliObjectives).values(
      checked.tasks.map((t, i) => ({
        assessmentId: id,
        variant,
        kind: t.kind,
        iface: t.iface,
        value: t.value,
        value2: t.value2,
        sortOrder: t.kind === "saved" ? 99 : i + 1,
      }))
    );
    await tx.update(gameAssessments).set({ cliScenarios: list as never, updatedAt: new Date() }).where(eq(gameAssessments.id, id));
  });

  await audit(me, editing ? "net_cli.scenario_edited" : "net_cli.scenario_added", `game:${id} #${variant} ${topology}/${level} ${checked.title}`);
  refresh(id);
  back(level, { saved: `${editing ? "Saved" : "Added"} "${checked.title}" (${CLI_LEVELS[level as CliLevel].label}).` });
}

/* ───────────────────────────── duplicate ───────────────────────────── */

export async function duplicateScenario(formData: FormData) {
  const me = await requireRole("admin", "superadmin");
  const id = Number(formData.get("assessmentId"));
  const from = Number(formData.get("variant"));
  const a = await loadCli(id);
  const list = rawList(a);
  const src = scenarioList(a.cliScenarios)[from - 1];
  if (!src) back(null, { error: "That site no longer exists." });

  const rows = await db
    .select()
    .from(gameCliObjectives)
    .where(and(eq(gameCliObjectives.assessmentId, id), eq(gameCliObjectives.variant, from)));
  const variant = list.length + 1;
  list[variant - 1] = { topology: src.topology, level: src.level, title: `Copy of ${src.title}`.slice(0, 80), briefing: src.briefing };

  await db.transaction(async (tx) => {
    if (rows.length) {
      await tx.insert(gameCliObjectives).values(
        rows.map((r) => ({ assessmentId: id, variant, kind: r.kind, iface: r.iface, value: r.value, value2: r.value2, sortOrder: r.sortOrder }))
      );
    }
    await tx.update(gameAssessments).set({ cliScenarios: list as never, updatedAt: new Date() }).where(eq(gameAssessments.id, id));
  });

  await audit(me, "net_cli.scenario_duplicated", `game:${id} #${from} -> #${variant}`);
  refresh(id);
  /* Straight into the copy, so the admin changes names, ports and VLANs. */
  redirect(`${HOME}/${id}/scenario?v=${variant}&saved=${encodeURIComponent("Copied. Change the names, ports and addresses, then save.")}`);
}

/* ───────────────────────────── delete ───────────────────────────── */

export async function deleteScenario(formData: FormData) {
  const me = await requireRole("admin", "superadmin");
  const id = Number(formData.get("assessmentId"));
  const v = Number(formData.get("variant"));
  const a = await loadCli(id);
  const list = rawList(a);
  const src = scenarioList(a.cliScenarios)[v - 1];
  if (!src) back(null, { error: "That site no longer exists." });

  list[v - 1] = null;
  await db.transaction(async (tx) => {
    await tx.delete(gameCliObjectives).where(and(eq(gameCliObjectives.assessmentId, id), eq(gameCliObjectives.variant, v)));
    await tx.update(gameAssessments).set({ cliScenarios: list as never, updatedAt: new Date() }).where(eq(gameAssessments.id, id));
  });

  await audit(me, "net_cli.scenario_deleted", `game:${id} #${v} ${src.title}`);
  refresh(id);
  back(src.level, { saved: `Deleted "${src.title}".` });
}

/* ───────────────────────────── level settings ───────────────────────────── */

export async function saveLevelSettings(formData: FormData) {
  const me = await requireRole("admin", "superadmin");
  const id = Number(formData.get("assessmentId"));
  const level = String(formData.get("level") ?? "");
  const a = await loadCli(id);
  if (!isCliLevel(level)) back(null, { error: "Pick a level." });

  const minutes = Number(formData.get("minutes"));
  const points = Number(formData.get("points"));
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) back(level, { error: "Time limit: a whole number of minutes, 1 to 180." });
  if (!Number.isInteger(points) || points < 0 || points > 1000) back(level, { error: "Points: a whole number, 0 to 1000." });

  const levels = { ...((a.cliLevels as Record<string, { minutes?: number; points?: number }> | null) ?? {}), [level]: { minutes, points } };
  await db.update(gameAssessments).set({ cliLevels: levels, updatedAt: new Date() }).where(eq(gameAssessments.id, id));

  const now = levelConfig(levels, level as CliLevel);
  await audit(me, "net_cli.level_settings", `game:${id} ${level} ${now.minutes}min ${now.points}pts`);
  refresh(id);
  back(level, { saved: `${now.label}: ${now.minutes} minutes, up to ${now.points} points.` });
}
