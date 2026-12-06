import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { QUIZ_QUESTIONS } from "./content";

/* Seeds a published Network Explorer assessment for a module, built from
   the sample questions in content.ts (module quizzes were removed; the
   module game is now its final assessment). Used by both seed scripts so
   a fresh database has something playable straight away. */
export async function seedSampleGame(
  db: PostgresJsDatabase<typeof schema>,
  moduleId: number,
  createdBy: number | null
) {
  const [a] = await db
    .insert(schema.gameAssessments)
    .values({
      moduleId,
      game: "network-explorer",
      title: "Networking Today: Lab Walkthrough",
      description: "Explore the networking lab and answer the question on each device.",
      instructions:
        "Walk up to each glowing device and press E (or tap Interact) to answer its question.\nAnswer them all to finish. Wrong answers get one retry for half points.",
      status: "published",
      passingScore: 70,
      settings: { map: "lab", requiredInteractions: 0, moveSpeed: "normal" },
      createdBy,
      publishedAt: new Date(),
    })
    .returning();

  /* The lab map has 12 device slots; the sample set has 10 questions. */
  for (const [i, q] of QUIZ_QUESTIONS.entries()) {
    const isTF = q.type === "true_false";
    const [row] = await db
      .insert(schema.gameQuestions)
      .values({
        assessmentId: a.id,
        type: isTF ? "true_false" : "multiple_choice",
        prompt: q.question,
        explanation: q.explanation,
        points: 1,
        sortOrder: i + 1,
      })
      .returning();
    const options = (
      isTF
        ? [["A", "True"], ["B", "False"]]
        : [["A", q.optionA], ["B", q.optionB], ["C", q.optionC], ["D", q.optionD]]
    ).filter(([, label]) => Boolean(label)) as [string, string][];
    await db.insert(schema.gameQuestionChoices).values(
      options.map(([letter, label], j) => ({
        questionId: row.id,
        label,
        isCorrect: letter === q.correctOption.toUpperCase(),
        sortOrder: j,
      }))
    );
  }
  return a;
}
