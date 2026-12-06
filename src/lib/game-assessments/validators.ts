import { z } from "zod";
import { ASSESSMENT_GAMES } from "./games";

/* Inputs for the admin actions. Every action parses with these before
   touching the database; the forms' own `required` attributes are a
   convenience, not a check. */

const intish = z.coerce.number().int();

/* Module games need a module; arcade games have points and an optional
   cover instead. `kind` is fixed after creation (the actions ignore a
   posted change). */
export const assessmentDetailsSchema = z
  .object({
    kind: z.enum(["module", "arcade"]).default("module"),
    moduleId: z.union([intish, z.literal("")]).optional(),
    game: z.enum(ASSESSMENT_GAMES),
    title: z.string().trim().min(2, "Give it a title.").max(160),
    description: z.string().trim().max(2000).default(""),
    instructions: z.string().trim().max(4000).default(""),
    pointsPerRun: intish.min(1, "Points per run must be at least 1.").max(500, "Points per run can be at most 500.").default(50),
    coverUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//i.test(v), "Upload the cover picture with the Upload button.")
      .default(""),
  })
  .superRefine((d, ctx) => {
    if (d.kind === "module" && !(typeof d.moduleId === "number" && d.moduleId > 0)) {
      ctx.addIssue({ code: "custom", path: ["moduleId"], message: "Choose a module." });
    }
  });

export const assessmentRulesSchema = z.object({
  passingScore: intish.min(1).max(100),
  maxAttempts: intish.min(0).max(50), // 0 = unlimited
  cooldownMinutes: intish.min(0).max(10080),
  timeLimitMinutes: intish.min(0).max(240), // 0 = none
  freeRestarts: intish.min(0).max(3),
  wrongAnswerPolicy: z.enum(["move_on", "retry_with_penalty"]),
  retryPenaltyPercent: intish.min(0).max(100),
  requireFullscreen: z
    .union([z.literal("on"), z.literal("1"), z.literal("")])
    .optional()
    .transform((v) => v === "on" || v === "1"),
});

const label = z.string().trim().min(1, "Every answer needs text.").max(300);

/* The question builder posts its answers as JSON in one hidden field.
   Each shape is checked against the question type below. */
export const choicesSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("single"),
    options: z.array(label).min(2).max(6),
    correctIndex: intish.min(0),
  }),
  z.object({
    kind: z.literal("matching"),
    pairs: z.array(z.object({ left: label, right: label })).min(2).max(6),
  }),
  z.object({
    kind: z.literal("ordering"),
    items: z.array(label).min(2).max(6), // in the correct order
  }),
]);
export type ChoicesInput = z.infer<typeof choicesSchema>;

export const questionSchema = z.object({
  type: z.enum([
    "multiple_choice", "true_false", "matching", "ordering",
    "scenario", "route_selection", "decision",
  ]),
  prompt: z.string().trim().min(4, "Write the question.").max(2000),
  scenario: z.string().trim().max(4000).default(""),
  explanation: z.string().trim().max(2000).default(""),
  points: intish.min(1).max(100),
  anchor: z.string().trim().max(60).default(""),
  choices: z
    .string()
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Answers are missing." });
        return z.NEVER;
      }
    })
    .pipe(choicesSchema),
}).superRefine((q, ctx) => {
  const c = q.choices;
  const single = ["multiple_choice", "true_false", "scenario", "route_selection", "decision"];
  if (single.includes(q.type) && c.kind !== "single") {
    ctx.addIssue({ code: "custom", message: "This question type needs one correct answer." });
  }
  if (q.type === "matching" && c.kind !== "matching") {
    ctx.addIssue({ code: "custom", message: "Matching questions need pairs." });
  }
  if (q.type === "ordering" && c.kind !== "ordering") {
    ctx.addIssue({ code: "custom", message: "Ordering questions need items in order." });
  }
  if (c.kind === "single" && c.correctIndex >= c.options.length) {
    ctx.addIssue({ code: "custom", message: "Pick the correct answer." });
  }
  if (q.type === "true_false" && c.kind === "single" && c.options.length !== 2) {
    ctx.addIssue({ code: "custom", message: "True / false has exactly two answers." });
  }
});

export type QuestionInput = z.infer<typeof questionSchema>;

/** First error message, for the ?error= banner. */
export function firstIssue(e: z.ZodError) {
  return e.issues[0]?.message ?? "Check the form and try again.";
}
