import { eq, sql } from "drizzle-orm";
import { db, auditLogs, moduleProgress, modules, notifications } from "@/db";
import { onModuleCompleted } from "@/lib/gamification";

/**
 * After a module's game assessment is unpublished, deleted or moved:
 * students who finished every lesson but were waiting on the game get
 * the module marked complete, so nobody stays stuck behind a game that
 * is no longer there.
 *
 * Set-based (Phase 6): one query finds everyone who qualifies and one
 * statement marks them complete, instead of several queries per student.
 * Only the students actually flipped get the XP/points/badge hook, which
 * keeps a large class well inside a serverless time limit.
 */
export async function onAssessmentUnpublished(moduleId: number) {
  /* Students with every lesson in this module complete and the module
     not yet complete. */
  const waiting = await db.execute<{ user_id: number }>(sql`
    SELECT lp.user_id
    FROM lesson_progress lp
    JOIN lessons l ON l.id = lp.lesson_id
    WHERE l.module_id = ${moduleId} AND lp.completed = true
    GROUP BY lp.user_id
    HAVING count(*) = (SELECT count(*) FROM lessons WHERE module_id = ${moduleId})
       AND count(*) > 0
    EXCEPT
    SELECT user_id FROM module_progress WHERE module_id = ${moduleId} AND completed = true
  `);
  const userIds = Array.from(waiting, (r: { user_id: number }) => Number(r.user_id)).filter(Boolean);
  if (userIds.length === 0) return { checked: 0, completed: 0 };

  /* Only rows that actually change are returned, so a concurrent
     completion (e.g. the student finishing right now) isn't counted
     or rewarded twice. */
  const now = new Date();
  const flipped = await db
    .insert(moduleProgress)
    .values(userIds.map((userId) => ({ userId, moduleId, completed: true, completedAt: now })))
    .onConflictDoUpdate({
      target: [moduleProgress.userId, moduleProgress.moduleId],
      set: { completed: true, completedAt: now },
      setWhere: eq(moduleProgress.completed, false),
    })
    .returning({ userId: moduleProgress.userId });

  const done = flipped.map((f) => f.userId);
  if (done.length === 0) return { checked: userIds.length, completed: 0 };

  const mod = await db.query.modules.findFirst({ where: eq(modules.id, moduleId) });
  await db.insert(notifications).values(
    done.map((userId) => ({
      userId,
      title: `Module complete: ${mod?.title ?? ""} 🎉`,
      body: "Nice work. The next module is unlocked.",
      link: "/student/modules",
    }))
  );
  await db.insert(auditLogs).values(
    done.map((userId) => ({
      event: "module.completed",
      userId,
      userRole: "student",
      details: `module:${moduleId} (game removed)`,
    }))
  );

  /* XP, class points and badges. Sequential: the pool is small (max 3). */
  for (const userId of done) await onModuleCompleted(userId);

  return { checked: userIds.length, completed: done.length };
}
