import { z } from "zod";

/* ══════════════════════════════════════════════════════════════
   LESSON MINI QUIZZES ("checks")

   A check lives inside the lesson content as one placeholder:

     <div data-quiz="BASE64URL(JSON)"></div>

   The JSON holds the question AND its answer, so lesson HTML must never
   reach a student as-is. The reader (lib/lesson-checks/reader.ts) swaps
   each placeholder for an empty slot and sends only `publicCheck(spec)`;
   answers are graded on the server by `gradeCheck`.

   No DOM or Node-only imports: shared by the editor and the server.
   ══════════════════════════════════════════════════════════════ */

export const CHECK_KINDS = ["mc", "tf", "id", "match"] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

export const CHECK_KIND_LABEL: Record<CheckKind, string> = {
  mc: "Multiple choice",
  tf: "True or false",
  id: "Identification",
  match: "Matching",
};

const text = (max: number) => z.string().trim().min(1, "Required").max(max);
const optional = (max: number) => z.string().trim().max(max).optional().default("");
const key = z.string().regex(/^[A-Za-z0-9]{6,16}$/);

const base = {
  v: z.literal(1),
  key,
  prompt: text(600),
  hint: optional(300),
  explain: optional(600),
};

export const checkSchema = z
  .discriminatedUnion("kind", [
    z.object({
      ...base,
      kind: z.literal("mc"),
      options: z.array(text(200)).min(2, "Add at least 2 choices").max(6, "At most 6 choices"),
      correct: z.number().int().min(0),
    }),
    z.object({
      ...base,
      kind: z.literal("tf"),
      answer: z.boolean(),
    }),
    z.object({
      ...base,
      kind: z.literal("id"),
      accepted: z.array(text(120)).min(1, "Add at least one accepted answer").max(8),
    }),
    z.object({
      ...base,
      kind: z.literal("match"),
      pairs: z.array(z.object({ l: text(120), r: text(120) })).min(2, "Add at least 2 pairs").max(6, "At most 6 pairs"),
    }),
  ])
  .superRefine((c, ctx) => {
    const distinct = (xs: string[]) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length;
    if (c.kind === "mc") {
      if (c.correct >= c.options.length) ctx.addIssue({ code: "custom", message: "Pick the correct choice", path: ["correct"] });
      if (!distinct(c.options)) ctx.addIssue({ code: "custom", message: "Choices must be different", path: ["options"] });
    }
    if (c.kind === "match" && !distinct(c.pairs.map((p) => p.r))) {
      ctx.addIssue({ code: "custom", message: "Each right-hand item must be different", path: ["pairs"] });
    }
  });

export type CheckSpec = z.infer<typeof checkSchema>;

export function newCheckKey() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function blankCheck(kind: CheckKind = "mc"): CheckSpec {
  const common = { v: 1 as const, key: newCheckKey(), prompt: "", hint: "", explain: "" };
  switch (kind) {
    case "mc": return { ...common, kind, options: ["", ""], correct: 0 };
    case "tf": return { ...common, kind, answer: true };
    case "id": return { ...common, kind, accepted: [""] };
    case "match": return { ...common, kind, pairs: [{ l: "", r: "" }, { l: "", r: "" }] };
  }
}

/* ── encoding (UTF-8 safe base64url, works in browser and Node) ── */

export function encodeCheck(spec: CheckSpec): string {
  const bytes = new TextEncoder().encode(JSON.stringify(spec));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCheck(encoded: string): CheckSpec | null {
  if (!encoded || encoded.length > 20000 || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    const b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const parsed = checkSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The placeholder regex. Group 1 = the encoded spec. */
export const CHECK_PLACEHOLDER = /<div data-quiz="([A-Za-z0-9_-]*)"><\/div>/g;

/* ── what the student's browser receives (no answers) ── */

export type PublicCheck =
  | { key: string; kind: "mc"; prompt: string; options: { id: number; text: string }[] }
  | { key: string; kind: "tf"; prompt: string }
  | { key: string; kind: "id"; prompt: string }
  | { key: string; kind: "match"; prompt: string; left: string[]; right: { id: number; text: string }[] };

function shuffled<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function publicCheck(spec: CheckSpec): PublicCheck {
  switch (spec.kind) {
    case "mc":
      return {
        key: spec.key, kind: "mc", prompt: spec.prompt,
        options: shuffled(spec.options.map((text, id) => ({ id, text }))),
      };
    case "tf":
      return { key: spec.key, kind: "tf", prompt: spec.prompt };
    case "id":
      return { key: spec.key, kind: "id", prompt: spec.prompt };
    case "match": {
      /* Shuffle until the order differs from the answer (when it can). */
      const right = spec.pairs.map((p, id) => ({ id, text: p.r }));
      let mixed = shuffled(right);
      for (let i = 0; i < 5 && mixed.every((r: { id: number }, idx: number) => r.id === idx); i++) mixed = shuffled(right);
      return { key: spec.key, kind: "match", prompt: spec.prompt, left: spec.pairs.map((p) => p.l), right: mixed };
    }
  }
}

/* ── grading (server only calls this) ── */

export const answerSchema = z.union([
  z.object({ kind: z.literal("mc"), choice: z.number().int().min(0).max(5) }),
  z.object({ kind: z.literal("tf"), value: z.boolean() }),
  z.object({ kind: z.literal("id"), text: z.string().max(200) }),
  z.object({ kind: z.literal("match"), pairs: z.array(z.number().int().min(0).max(5)).max(6) }),
]);
export type CheckAnswer = z.infer<typeof answerSchema>;

/** Case, spacing and trailing punctuation don't matter. */
export function normalizeText(s: string) {
  return s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ").replace(/[.!?;,]+$/, "").trim();
}

export function gradeCheck(spec: CheckSpec, answer: CheckAnswer): boolean {
  if (answer.kind !== spec.kind) return false;
  switch (spec.kind) {
    case "mc":
      return answer.kind === "mc" && answer.choice === spec.correct;
    case "tf":
      return answer.kind === "tf" && answer.value === spec.answer;
    case "id": {
      if (answer.kind !== "id") return false;
      const given = normalizeText(answer.text);
      return given.length > 0 && spec.accepted.some((a) => normalizeText(a) === given);
    }
    case "match":
      return (
        answer.kind === "match" &&
        answer.pairs.length === spec.pairs.length &&
        answer.pairs.every((rightId, leftIdx) => rightId === leftIdx)
      );
  }
}
