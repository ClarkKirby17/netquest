import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { GameAssessment, GameSession } from "@/db/schema";
import { dayKey, instructorOf, nameOf, notify, notifyGrouped } from "@/lib/notify";
import { CLI_LEVELS } from "@/lib/cli-levels";
import { levelOf } from "./cli";
import { certificateFor, isFinalTask } from "./final";

/* ══════════════════════════════════════════════════════════════
   BELL NOTICES AFTER A GRADED RUN (module games and the final task)

   Called once, by the request that closed a real session. Arcade runs
   don't notify anyone. Nothing here may throw into the grading path.
   ══════════════════════════════════════════════════════════════ */

/* Focus losses / full-screen exits in one attempt before the instructor
   is told (restarts of the same attempt count together). */
export const FLAG_AFTER = 3;

type State = { status: string; retryAt: Date | null };

export async function afterGradedRun(s: GameSession, a: GameAssessment, state: State | null) {
  if (s.isPreview || (a.kind === "arcade" && !isFinalTask(a))) return;
  try {
    const instructor = await instructorOf(s.userId);
    const name = await nameOf(s.userId);
    const final = isFinalTask(a);
    const level = final ? levelOf(a, s.cliVariant) : null;
    const gameName = level ? `${a.title} · ${CLI_LEVELS[level].label}` : a.title;
    const studentPage = `/instructor/students/${s.userId}`;

    /* Passed the final task (once per level). */
    if (final && s.passed && instructor) {
      await notify([instructor], {
        kind: "final-passed",
        key: `final:${s.userId}:${a.id}:${level ?? "all"}`,
        subjectUserId: s.userId,
        title: `${name} passed ${gameName}`,
        body: `Scored ${s.percent}% on the final assessment.`,
        link: studentPage,
      });
      if ((await certificateFor(s.userId)).earned) {
        await notify([instructor], {
          kind: "certificate",
          key: `cert:${s.userId}`,
          subjectUserId: s.userId,
          title: `${name} earned the NET CLI certificate`,
          body: "Every level of the final assessment is passed.",
          link: studentPage,
        });
      }
    }

    /* Used every attempt without passing: grouped per day. */
    if (state?.status === "failed" && !s.passed && instructor) {
      await notifyGrouped(
        instructor,
        `stuck:${dayKey()}`,
        {
          kind: "stuck",
          subjectUserId: s.userId,
          title: `${name} used all attempts on ${gameName}`,
          body: `Their best score is below the ${a.passingScore}% pass mark. You can reset their attempts from their student page.`,
          link: studentPage,
        },
        (n) => ({
          title: `${n} students used all attempts today`,
          body: "They can't continue until their attempts are reset.",
          link: "/instructor/students?filter=stuck",
        })
      );
    }

    /* Cooldown: a notice for the student that appears when it ends. */
    if (state?.status === "cooldown" && state.retryAt && !s.passed) {
      await notify([s.userId], {
        kind: "retry",
        key: `retry:${s.id}`,
        at: state.retryAt,
        title: `You can try ${gameName} again`,
        body: "Your wait is over. Review the lesson first if you need to.",
        link: final ? "/student/assessment" : a.moduleId ? `/student/modules/${a.moduleId}` : "/student/modules",
      });
    }

    /* Many focus losses in this attempt: possible cheating. */
    const [row] = Array.from(
      await db.execute<{ n: number }>(sql`
        SELECT count(*)::int AS n
        FROM game_interruptions gi
        JOIN game_sessions gs ON gs.id = gi.session_id
        WHERE gs.user_id = ${s.userId} AND gs.assessment_id = ${a.id}
          AND gs.attempt_number = ${s.attemptNumber} AND gs.is_preview = false
      `)
    ) as { n: number }[];
    const left = Number(row?.n ?? 0);
    if (left >= FLAG_AFTER && instructor) {
      await notify([instructor], {
        kind: "flag",
        key: `flag:${s.userId}:${a.id}:${s.attemptNumber}`,
        subjectUserId: s.userId,
        title: `Check ${name}'s run on ${gameName}`,
        body: `They left the game ${left} times (switched tabs or exited full screen) during attempt ${s.attemptNumber}. Score: ${s.percent}%.`,
        link: studentPage,
      });
    }
  } catch (e) {
    console.error("afterGradedRun", e);
  }
}
