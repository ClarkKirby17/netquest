import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import {
  db, modules, lessons, lessonProgress, moduleProgress, notifications, auditLogs,
  gameAssessments, gameAssessmentProgress,
} from "@/db";
import { onLessonCompleted, onModuleCompleted } from "./gamification";
import { renderEmbeds } from "./embeds";
import { extractChecks, passedCheckKeys } from "./lesson-checks/reader";
import { checkSpeedrunner } from "./speed";
import { instructorOf, nameOf, notify } from "./notify";

/* ══════════════════════════════════════════════════════════════
   LEARNING ENGINE

   The one rule that matters: unlocking is decided here, on the
   server. The client never gets to say which page it may read.
   ══════════════════════════════════════════════════════════════ */

/**
 * Each module's FINAL ASSESSMENT for this student, and whether it's passed.
 *
 *   published game assessment → the game must be passed
 *   no published game yet     → the module can't be completed yet, so the
 *                               next module stays locked until a game is
 *                               published for it and passed
 *
 * (Module quizzes were removed from NetQuest; game assessments replace them.)
 * A module the student already completed stays complete (grandfathered),
 * whether a game is added, unpublished or deleted later. The module list,
 * the reader's unlock check and the completion check all use this, so they
 * can never disagree.
 */
export async function finalAssessments(userId: number, moduleIds: number[]) {
  const result = new Map<number, { kind: "game" | "none"; id?: number; passed: boolean }>();
  if (moduleIds.length === 0) return result;

  const games = await db
    .select({ id: gameAssessments.id, moduleId: gameAssessments.moduleId })
    .from(gameAssessments)
    .where(and(inArray(gameAssessments.moduleId, moduleIds), eq(gameAssessments.status, "published")));

  const gamePassed = new Set<number>();
  /* Modules this student already completed stay complete. */
  const alreadyComplete = new Set<number>(
    (
      await db
        .select({ id: moduleProgress.moduleId })
        .from(moduleProgress)
        .where(
          and(
            eq(moduleProgress.userId, userId),
            eq(moduleProgress.completed, true),
            inArray(moduleProgress.moduleId, moduleIds)
          )
        )
    ).map((r) => r.id)
  );
  if (games.length) {
    const passed = await db
      .select({ id: gameAssessmentProgress.assessmentId })
      .from(gameAssessmentProgress)
      .where(
        and(
          eq(gameAssessmentProgress.userId, userId),
          eq(gameAssessmentProgress.passed, true),
          inArray(gameAssessmentProgress.assessmentId, games.map((g) => g.id))
        )
      );
    passed.forEach((r) => gamePassed.add(r.id));
  }

  for (const m of moduleIds) {
    const game = games.find((g) => g.moduleId === m);
    result.set(
      m,
      game
        ? { kind: "game", id: game.id, passed: gamePassed.has(game.id) || alreadyComplete.has(m) }
        : { kind: "none", passed: alreadyComplete.has(m) }
    );
  }
  return result;
}

export const PAGE_MARKER = "[[page]]";

/** Split lesson HTML on a paragraph containing exactly [[page]]. */
export function splitPages(html: string): string[] {
  if (!html?.trim()) return ["<p></p>"];
  const parts = html
    .split(/<p>\s*\[\[page\]\]\s*<\/p>/gi)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  return parts.length > 0 ? parts : [html];
}

export type ModuleState = "locked" | "available" | "completed";

export type ModuleCard = {
  id: number;
  moduleNumber: number;
  title: string;
  description: string;
  lessonCount: number;
  lessonsDone: number;
  state: ModuleState;
  percent: number;
  lessonsComplete: boolean;
  /* A published game assessment is this module's final assessment. */
  hasGame: boolean;
  gamePassed: boolean;
};

/**
 * Published modules in order, each tagged with its unlock state.
 * Module n unlocks only when module n-1 is complete.
 */
export async function modulesForStudent(userId: number): Promise<ModuleCard[]> {
  const published = await db
    .select()
    .from(modules)
    .where(eq(modules.isPublished, true))
    .orderBy(asc(modules.moduleNumber));

  if (published.length === 0) return [];
  const ids = published.map((m) => m.id);

  const lessonRows = await db
    .select({ id: lessons.id, moduleId: lessons.moduleId })
    .from(lessons)
    .where(inArray(lessons.moduleId, ids));

  const doneRows = await db
    .select({ lessonId: lessonProgress.lessonId })
    .from(lessonProgress)
    .where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.completed, true)));
  const doneSet = new Set(doneRows.map((r) => r.lessonId));

  /* The final assessment per module: its published game, if any. */
  const finals = await finalAssessments(userId, ids);

  const cards: ModuleCard[] = [];
  let previousComplete = true; // module 1 is always reachable

  for (const m of published) {
    const inModule = lessonRows.filter((l) => l.moduleId === m.id);
    const lessonCount = inModule.length;
    const lessonsDone = inModule.filter((l) => doneSet.has(l.id)).length;
    const lessonsComplete = lessonCount > 0 && lessonsDone === lessonCount;

    const final = finals.get(m.id) ?? { kind: "none" as const, passed: false };
    const hasGame = final.kind === "game";
    const gamePassed = hasGame && final.passed;

    /* Lessons + a passed game finish a module; no game yet = not finished. */
    const complete = lessonsComplete && final.passed;

    const state: ModuleState = complete
      ? "completed"
      : previousComplete
        ? "available"
        : "locked";

    cards.push({
      id: m.id,
      moduleNumber: m.moduleNumber,
      title: m.title,
      description: m.description,
      lessonCount,
      lessonsDone,
      state,
      percent: lessonCount ? Math.round((lessonsDone / lessonCount) * 100) : 0,
      lessonsComplete,
      hasGame,
      gamePassed,
    });

    previousComplete = complete;
  }

  return cards;
}

/** Lessons in a module with their completion + unlock state. */
export async function lessonsForStudent(userId: number, moduleId: number) {
  const rows = await db
    .select()
    .from(lessons)
    .where(eq(lessons.moduleId, moduleId))
    .orderBy(asc(lessons.lessonOrder));

  const progress = await db
    .select()
    .from(lessonProgress)
    .where(eq(lessonProgress.userId, userId));
  const byLesson = new Map(progress.map((p) => [p.lessonId, p]));

  let previousComplete = true;
  return rows.map((l) => {
    const p = byLesson.get(l.id);
    const completed = p?.completed ?? false;
    const state: ModuleState = completed
      ? "completed"
      : previousComplete
        ? "available"
        : "locked";
    previousComplete = completed;
    return {
      id: l.id,
      order: l.lessonOrder,
      title: l.title,
      state,
      furthestPage: p?.furthestPage ?? 0,
      completed,
    };
  });
}

/**
 * Everything the reader needs, with access already checked.
 * Returns null when the student may not open this lesson.
 */
export async function readerContext(userId: number, lessonId: number) {
  /* 1. the lesson and its module in one join */
  const rows = await db
    .select({
      lesson: lessons,
      module: modules,
    })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .where(eq(lessons.id, lessonId))
    .limit(1);

  if (rows.length === 0) return null;
  const { lesson, module: mod } = rows[0];
  if (!mod.isPublished) return null;

  /* 2. every published module, ordered — needed to know which ones
        come before this one in the unlock chain */
  const published = await db
    .select({ id: modules.id, moduleNumber: modules.moduleNumber })
    .from(modules)
    .where(eq(modules.isPublished, true))
    .orderBy(asc(modules.moduleNumber));

  const earlierIds = published
    .filter((m) => m.moduleNumber < mod.moduleNumber)
    .map((m) => m.id);

  /* 3. all lessons in this module plus every earlier one, in a single
        query, with this student's progress attached */
  const relevantModuleIds = [...earlierIds, mod.id];
  const lessonRows = await db
    .select({
      id: lessons.id,
      moduleId: lessons.moduleId,
      order: lessons.lessonOrder,
      title: lessons.title,
      completed: lessonProgress.completed,
      furthestPage: lessonProgress.furthestPage,
    })
    .from(lessons)
    .leftJoin(
      lessonProgress,
      and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, userId))
    )
    .where(inArray(lessons.moduleId, relevantModuleIds))
    .orderBy(asc(lessons.lessonOrder));

  /* Is every earlier module finished? Lessons first… */
  const earlierLessons = lessonRows.filter((l) => earlierIds.includes(l.moduleId));
  const earlierAllRead =
    earlierLessons.length > 0 ? earlierLessons.every((l) => l.completed === true) : true;

  /* …then each earlier module's final assessment (its game, if published). Same
     rule as modulesForStudent, so the module list and the reader never disagree. */
  let earlierAssessmentsPassed = true;
  if (earlierAllRead && earlierIds.length > 0) {
    const finals = await finalAssessments(userId, earlierIds);
    earlierAssessmentsPassed = earlierIds.every((id) => finals.get(id)?.passed ?? false);
  }

  /* The module is locked unless everything before it is done. */
  if (!earlierAllRead || !earlierAssessmentsPassed) return null;

  /* Within the module, a lesson unlocks once the previous one is read. */
  const siblings = lessonRows
    .filter((l) => l.moduleId === mod.id)
    .sort((a, b) => a.order - b.order);

  const index = siblings.findIndex((l) => l.id === lessonId);
  if (index === -1) return null;
  if (index > 0 && siblings[index - 1].completed !== true) return null;

  const me = siblings[index];
  /* Mini quizzes become empty slots; their answers stay on the server. */
  const { pages, specs: checkSpecs, pageKeys: checkKeysByPage } = extractChecks(
    splitPages(lesson.contentHtml).map(renderEmbeds)
  );

  return {
    lesson,
    module: mod,
    pages,
    /* WITH answers: never pass these to a client component. */
    checkSpecs,
    checkKeysByPage,
    furthestPage: Math.min(me.furthestPage ?? 0, pages.length - 1),
    completed: me.completed === true,
    prev: index > 0 ? siblings[index - 1] : null,
    next: index < siblings.length - 1 ? siblings[index + 1] : null,
    position: { index: index + 1, total: siblings.length },
  };
}

/**
 * Record that a page was read. Server decides what's legal:
 * you may only advance to a page you can already reach.
 */
export async function completePage(userId: number, lessonId: number, pageIndex: number) {
  const ctx = await readerContext(userId, lessonId);
  if (!ctx) return { ok: false as const };

  const maxIndex = ctx.pages.length - 1;
  if (pageIndex < 0 || pageIndex > maxIndex) return { ok: false as const };
  // No skipping: the requested page must be at most one beyond the furthest.
  if (pageIndex > ctx.furthestPage + 1) return { ok: false as const };

  /* A page with a mini quiz counts as read only once every quiz on it
     is answered correctly. Pages the student had already moved past
     before a quiz was added stay open. */
  const pageChecks = ctx.checkKeysByPage[pageIndex] ?? [];
  if (pageChecks.length > 0 && !ctx.completed && pageIndex >= ctx.furthestPage) {
    const passed = await passedCheckKeys(userId, lessonId);
    if (pageChecks.some((k) => !passed.has(k))) return { ok: false as const, reason: "checks" as const };
  }

  const isLast = pageIndex >= maxIndex;
  const furthest = Math.max(ctx.furthestPage, pageIndex);

  /* Reading the last page records the read; recomputeLessonCompletion
     then marks the lesson complete and lets the module catch up. */
  await db
    .insert(lessonProgress)
    .values({
      userId,
      lessonId,
      furthestPage: furthest,
      readCompletedAt: isLast ? new Date() : null,
    })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.lessonId],
      set: {
        furthestPage: furthest,
        ...(isLast
          ? { readCompletedAt: sql`COALESCE(${lessonProgress.readCompletedAt}, NOW())` }
          : {}),
      },
    });

  if (!isLast) {
    return { ok: true as const, lessonCompleted: false, justCompleted: false, readCompleted: false, moduleCompleted: false };
  }

  const r = await recomputeLessonCompletion(userId, lessonId, ctx.module.id);
  return {
    ok: true as const,
    lessonCompleted: r.completed,
    /* true only on the read that completed it, not on re-reads */
    justCompleted: r.changed,
    readCompleted: true,
    moduleCompleted: r.moduleCompleted,
  };
}

/**
 * The single rule for "is this lesson complete?": read to the end.
 * (Game assessments belong to modules, not lessons.) A lesson that is
 * already complete stays complete. Kept as one function so a future
 * lesson-level requirement has one place to go.
 */
export async function recomputeLessonCompletion(
  userId: number,
  lessonId: number,
  moduleId?: number
): Promise<{ completed: boolean; changed: boolean; moduleCompleted: boolean }> {
  const row = await db.query.lessonProgress.findFirst({
    where: and(eq(lessonProgress.userId, userId), eq(lessonProgress.lessonId, lessonId)),
  });
  if (!row || (!row.readCompletedAt && !row.completed)) {
    return { completed: false, changed: false, moduleCompleted: false };
  }

  const modId =
    moduleId ?? (await db.query.lessons.findFirst({ where: eq(lessons.id, lessonId) }))?.moduleId;

  let changed = false;
  if (!row.completed) {
    /* Conditional update: only one request makes the transition, so the
       XP and badge hooks can't fire twice. */
    const flipped = await db
      .update(lessonProgress)
      .set({ completed: true, completedAt: new Date() })
      .where(and(eq(lessonProgress.id, row.id), eq(lessonProgress.completed, false)))
      .returning({ id: lessonProgress.id });
    changed = flipped.length > 0;
    if (changed) await onLessonCompleted(userId);
  }

  const moduleCompleted = modId ? await checkModuleCompletion(userId, modId) : false;
  return { completed: true, changed, moduleCompleted };
}

/** Mark the module complete once every lesson in it is done. */
async function checkModuleCompletion(userId: number, moduleId: number): Promise<boolean> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(lessons)
    .where(eq(lessons.moduleId, moduleId));

  const rows = await db
    .select({ id: lessons.id })
    .from(lessons)
    .innerJoin(
      lessonProgress,
      and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, userId))
    )
    .where(and(eq(lessons.moduleId, moduleId), eq(lessonProgress.completed, true)));

  if (Number(total) === 0 || rows.length < Number(total)) return false;

  /* Lessons are done — the module completes once its published game
     assessment is passed. No published game yet = not complete yet. */
  const final = (await finalAssessments(userId, [moduleId])).get(moduleId);
  if (!final || !final.passed) return false;

  const existing = await db.query.moduleProgress.findFirst({
    where: and(eq(moduleProgress.userId, userId), eq(moduleProgress.moduleId, moduleId)),
  });
  if (existing?.completed) return true;

  await db
    .insert(moduleProgress)
    .values({ userId, moduleId, completed: true, completedAt: new Date() })
    .onConflictDoUpdate({
      target: [moduleProgress.userId, moduleProgress.moduleId],
      set: { completed: true, completedAt: new Date() },
    });

  const mod = await db.query.modules.findFirst({ where: eq(modules.id, moduleId) });
  await db.insert(notifications).values({
    userId,
    title: `Module complete: ${mod?.title ?? ""} 🎉`,
    body: "Nice work. The next module is unlocked.",
    link: "/student/modules",
  });
  await db.insert(auditLogs).values({
    event: "module.completed",
    userId,
    userRole: "student",
    details: `module:${moduleId}`,
  });

  await onModuleCompleted(userId);
  /* The whole course done: a top-3 finishing time earns "speedrunner". */
  const stats = await overallStats(userId);
  if (stats.modulesTotal > 0 && stats.modulesDone === stats.modulesTotal) {
    await checkSpeedrunner(userId);
    await onCourseFinished(userId);
  }

  return true;
}

/** Headline numbers for the student dashboard. */
export async function overallStats(userId: number) {
  const cards = await modulesForStudent(userId);
  const totalLessons = cards.reduce((n, c) => n + c.lessonCount, 0);
  const doneLessons = cards.reduce((n, c) => n + c.lessonsDone, 0);
  return {
    modulesTotal: cards.length,
    modulesDone: cards.filter((c) => c.state === "completed").length,
    lessonsTotal: totalLessons,
    lessonsDone: doneLessons,
    percent: totalLessons ? Math.round((doneLessons / totalLessons) * 100) : 0,
    current: cards.find((c) => c.state === "available") ?? null,
  };
}

/** Re-evaluate a module after a game pass (or unpublish), so completion + unlocking catch up. */
export async function refreshModuleCompletion(userId: number, moduleId: number) {
  return checkModuleCompletion(userId, moduleId);
}
/* Every module done: the final assessment opens for the student, and
   their instructor hears about it. Keyed, so it's said once. */
async function onCourseFinished(userId: number) {
  const final = await db.query.gameAssessments.findFirst({
    columns: { id: true, title: true },
    where: and(
      eq(gameAssessments.kind, "arcade"),
      eq(gameAssessments.game, "net-cli"),
      eq(gameAssessments.status, "published")
    ),
  });
  if (final) {
    await notify([userId], {
      kind: "unlocked",
      key: "final-unlocked",
      title: `${final.title} is unlocked 🎓`,
      body: "You finished every module. Your final assessment is open: pick a topology and a level to start.",
      link: "/student/assessment",
    });
  }
  const instructor = await instructorOf(userId);
  if (instructor) {
    await notify([instructor], {
      kind: "unlocked",
      key: `course-done:${userId}`,
      subjectUserId: userId,
      title: `${await nameOf(userId)} finished every module`,
      body: final ? `They can now take ${final.title}.` : "Every published module is complete.",
      link: `/instructor/students/${userId}`,
    });
  }
}
