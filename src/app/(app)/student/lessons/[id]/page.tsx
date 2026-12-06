import { notFound } from "next/navigation";
import { requireRole } from "@/lib/guard";
import { readerContext } from "@/lib/learning";
import Reader from "./Reader";
import { moduleGameCard } from "@/lib/game-assessments/student";
import { passedCheckKeys, readerChecks } from "@/lib/lesson-checks/reader";

export default async function LessonReaderPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRole("student");
  const { id } = await params;
  const lessonId = Number(id);
  if (!lessonId) notFound();

  /* readerContext returns null when this student may not open it —
     the lock is enforced here, not in the browser. */
  const ctx = await readerContext(me.userId, lessonId);
  if (!ctx) notFound();

  /* The module's game appears at the end of the module's last lesson. */
  const game = ctx.next ? null : await moduleGameCard(me.userId, ctx.module.id);

  /* Mini quizzes go to the browser WITHOUT their answers. */
  const passed = ctx.checkSpecs.size > 0 ? await passedCheckKeys(me.userId, lessonId) : new Set<string>();
  const checks = readerChecks(ctx.checkSpecs, passed);

  return (
    <Reader
      lessonId={ctx.lesson.id}
      moduleId={ctx.module.id}
      moduleNumber={ctx.module.moduleNumber}
      moduleTitle={ctx.module.title}
      title={ctx.lesson.title}
      pages={ctx.pages}
      startPage={ctx.furthestPage}
      completed={ctx.completed}
      nextLessonId={ctx.next?.id ?? null}
      position={ctx.position}
      game={game}
      checks={checks}
      checkKeysByPage={ctx.checkKeysByPage}
    />
  );
}
