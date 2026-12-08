"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/guard";
import {
  GameError, answerQuestion, finishSession, openQuestion, pauseSession, restartSession,
  resumeSession, saveCliLog, startSession, timeUp, type Actor, type InterruptionKind,
} from "@/lib/game-assessments/engine";

/* Thin wrappers around the session engine. Each one checks the role
   itself (an action can be called without the page), then returns
   { ok, data } or { ok: false, error } so the game can show a message
   instead of crashing. Scores are never accepted from the browser. */

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; code: string };

async function actor(): Promise<Actor> {
  const me = await requireRole("student", "admin", "superadmin");
  return { userId: me.userId, role: me.role };
}

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof GameError) return { ok: false, error: e.message, code: e.code };
    console.error("[games]", e);
    return { ok: false, error: "Something went wrong on the server. Try again.", code: "server" };
  }
}

/* Session ids are UUIDs. Anything else is rejected here, before it
   reaches a query (where it would surface as a database error). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function sid(sessionId: unknown): string {
  const v = String(sessionId ?? "");
  if (!UUID.test(v)) throw new GameError("not_found", "Session not found.");
  return v;
}

const KINDS: InterruptionKind[] = ["fullscreen_exit", "visibility_hidden", "window_blur"];

export async function startGameSession(
  assessmentId: number,
  preview: boolean,
  /* Net CLI: the topology (scenario number) or level the student picked. */
  cli?: { variant?: unknown; level?: unknown; topology?: unknown }
) {
  const me = await actor();
  const variant = Number(cli?.variant);
  const level = typeof cli?.level === "string" ? cli.level.slice(0, 20) : null;
  const topology = typeof cli?.topology === "string" ? cli.topology.slice(0, 30) : null;
  return run(async () =>
    startSession(me, Number(assessmentId), Boolean(preview), {
      variant: Number.isInteger(variant) && variant > 0 && variant < 10000 ? variant : null,
      level,
      topology,
    })
  );
}

export async function openGameQuestion(sessionId: string, questionId: number) {
  const me = await actor();
  return run(async () => openQuestion(me, sid(sessionId), Number(questionId)));
}

export async function answerGameQuestion(sessionId: string, questionId: number, response: unknown) {
  const me = await actor();
  return run(async () => answerQuestion(me, sid(sessionId), Number(questionId), response));
}

export async function pauseGameSession(sessionId: string, kind: string) {
  const me = await actor();
  const k = KINDS.includes(kind as InterruptionKind) ? (kind as InterruptionKind) : "window_blur";
  return run(async () => pauseSession(me, sid(sessionId), k));
}

export async function resumeGameSession(sessionId: string) {
  const me = await actor();
  return run(async () => resumeSession(me, sid(sessionId)));
}

export async function restartGameSession(sessionId: string) {
  const me = await actor();
  return run(async () => restartSession(me, sid(sessionId)));
}

/* cliLog: Net CLI only, the commands typed (the server replays them to grade). */
export async function finishGameSession(sessionId: string, cliLog?: string[]) {
  const me = await actor();
  const res = await run(async () => finishSession(me, sid(sessionId), cliLog));
  if (res.ok && !res.data.isPreview) {
    revalidatePath("/student");
    revalidatePath("/student/modules");
  }
  return res;
}

export async function gameTimeUp(sessionId: string, cliLog?: string[]) {
  const me = await actor();
  return run(async () => timeUp(me, sid(sessionId), cliLog));
}

export async function saveGameCliLog(sessionId: string, cliLog: string[]) {
  const me = await actor();
  return run(async () => saveCliLog(me, sid(sessionId), cliLog));
}
