"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { completePage, readerContext } from "@/lib/learning";
import { db, lessonCheckResults } from "@/db";
import { answerSchema, gradeCheck } from "@/lib/lesson-checks/spec";
import { requireRole } from "@/lib/guard";

/** Called by the reader when a page scrolls into completion. */
export async function markPageRead(lessonId: number, pageIndex: number) {
  const me = await requireRole("student");
  const result = await completePage(me.userId, lessonId, pageIndex);
  if (result.ok && result.lessonCompleted) {
    revalidatePath("/student/modules");
    revalidatePath("/student");
  }
  return result;
}

/* ── Lesson mini quizzes ─────────────────────────────────────────
   The browser sends only what the student picked. The question and
   its answer are read from the lesson on the server, after the same
   access check the reader uses. Unlimited tries; the hint appears
   after the second wrong one. */

export type CheckResult =
  | { ok: true; correct: boolean; attempts: number; hint: string | null; explain: string | null }
  | { ok: false; error: string };

const MIN_GAP_MS = 1200;

export async function answerLessonCheck(lessonId: number, key: string, raw: unknown): Promise<CheckResult> {
  const me = await requireRole("student");
  if (!Number.isInteger(lessonId) || typeof key !== "string" || !/^[A-Za-z0-9]{6,16}$/.test(key)) {
    return { ok: false, error: "That question couldn't be found." };
  }
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Pick an answer first." };

  const ctx = await readerContext(me.userId, lessonId);
  const spec = ctx?.checkSpecs.get(key);
  if (!ctx || !spec) return { ok: false, error: "That question couldn't be found. Reload the page." };

  const where = and(
    eq(lessonCheckResults.userId, me.userId),
    eq(lessonCheckResults.lessonId, lessonId),
    eq(lessonCheckResults.checkKey, key)
  );
  const existing = await db.query.lessonCheckResults.findFirst({ where });
  if (existing?.passedAt) {
    return { ok: true, correct: true, attempts: existing.attempts, hint: null, explain: spec.explain || null };
  }
  if (existing?.lastAnswerAt && Date.now() - existing.lastAnswerAt.getTime() < MIN_GAP_MS) {
    return { ok: false, error: "Take a second to think it over, then try again." };
  }

  const correct = gradeCheck(spec, parsed.data);
  const now = new Date();
  const [row] = await db
    .insert(lessonCheckResults)
    .values({
      userId: me.userId,
      lessonId,
      checkKey: key,
      attempts: 1,
      lastAnswerAt: now,
      passedAt: correct ? now : null,
    })
    .onConflictDoUpdate({
      target: [lessonCheckResults.userId, lessonCheckResults.lessonId, lessonCheckResults.checkKey],
      set: {
        attempts: sql`${lessonCheckResults.attempts} + 1`,
        lastAnswerAt: now,
        ...(correct ? { passedAt: sql`COALESCE(${lessonCheckResults.passedAt}, NOW())` } : {}),
      },
    })
    .returning({ attempts: lessonCheckResults.attempts });

  const attempts = row?.attempts ?? 1;
  return {
    ok: true,
    correct,
    attempts,
    hint: !correct && attempts >= 2 && spec.hint ? spec.hint : null,
    explain: correct && spec.explain ? spec.explain : null,
  };
}
