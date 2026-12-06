import { and, eq } from "drizzle-orm";
import { db, lessonCheckResults } from "@/db";
import { CHECK_PLACEHOLDER, decodeCheck, publicCheck, type CheckSpec, type PublicCheck } from "./spec";

/**
 * Swap every check placeholder for an empty slot the reader fills in.
 * Returns the specs (WITH answers: server only) and which checks are on
 * which page. Placeholders that don't decode are dropped.
 */
export function extractChecks(pages: string[]) {
  const specs = new Map<string, CheckSpec>();
  const pageKeys: string[][] = [];
  const out = pages.map((html, i) => {
    pageKeys[i] = [];
    return html.replace(CHECK_PLACEHOLDER, (_m, enc: string) => {
      const spec = decodeCheck(enc);
      if (!spec || specs.has(spec.key)) return "";
      specs.set(spec.key, spec);
      pageKeys[i].push(spec.key);
      return `<div class="nq-check-slot" data-check-slot="${spec.key}"></div>`;
    });
  });
  return { pages: out, specs, pageKeys };
}

export async function passedCheckKeys(userId: number, lessonId: number): Promise<Set<string>> {
  const rows = await db
    .select({ key: lessonCheckResults.checkKey, passedAt: lessonCheckResults.passedAt })
    .from(lessonCheckResults)
    .where(and(eq(lessonCheckResults.userId, userId), eq(lessonCheckResults.lessonId, lessonId)));
  return new Set(rows.filter((r) => r.passedAt).map((r) => r.key));
}

export type ReaderCheck = PublicCheck & {
  passed: boolean;
  /* Only for checks already passed. */
  explain?: string;
};

/** What the browser gets: questions without answers. */
export function readerChecks(specs: Map<string, CheckSpec>, passed: Set<string>): Record<string, ReaderCheck> {
  const out: Record<string, ReaderCheck> = {};
  for (const [key, spec] of specs) {
    const ok = passed.has(key);
    out[key] = { ...publicCheck(spec), passed: ok, ...(ok && spec.explain ? { explain: spec.explain } : {}) };
  }
  return out;
}
