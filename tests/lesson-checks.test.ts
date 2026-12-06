import { describe, expect, it } from "vitest";
import {
  blankCheck, checkSchema, decodeCheck, encodeCheck, gradeCheck, normalizeText, publicCheck,
  type CheckSpec,
} from "@/lib/lesson-checks/spec";

const mc: CheckSpec = {
  v: 1, key: "mcKey12345", kind: "mc", prompt: "Which layer do routers work at? ñ 日本",
  hint: "Think IP.", explain: "Routers forward by IP address.", options: ["Physical", "Network", "Session"], correct: 1,
};
const id: CheckSpec = { v: 1, key: "idKey12345", kind: "id", prompt: "p", hint: "", explain: "", accepted: ["IP address", "IP"] };
const tf: CheckSpec = { v: 1, key: "tfKey12345", kind: "tf", prompt: "p", hint: "", explain: "", answer: false };
const match: CheckSpec = {
  v: 1, key: "mtKey12345", kind: "match", prompt: "p", hint: "", explain: "",
  pairs: [{ l: "Router", r: "Network" }, { l: "Switch", r: "Data link" }, { l: "Hub", r: "Physical" }],
};

describe("encode / decode", () => {
  it("round-trips, including non-ASCII text", () => {
    expect(decodeCheck(encodeCheck(mc))).toEqual(mc);
  });

  it("rejects junk and invalid specs", () => {
    expect(decodeCheck("")).toBeNull();
    expect(decodeCheck("not base64!")).toBeNull();
    expect(decodeCheck(encodeCheck({ ...mc, correct: 7 } as CheckSpec))).toBeNull();
    expect(decodeCheck(encodeCheck({ ...mc, options: ["a", "A"] } as CheckSpec))).toBeNull();
  });

  it("a blank check isn't valid until filled in", () => {
    for (const k of ["mc", "tf", "id", "match"] as const) {
      const ok = checkSchema.safeParse(blankCheck(k)).success;
      expect(ok).toBe(false);
    }
  });
});

describe("publicCheck never carries the answer", () => {
  for (const c of [mc, id, tf, match]) {
    it(c.kind, () => {
      const json = JSON.stringify(publicCheck(c));
      for (const secret of ["correct", "answer", "accepted", "explain", "hint", "pairs"]) {
        expect(json).not.toContain(`"${secret}"`);
      }
    });
  }

  it("matching keeps every right-hand item", () => {
    const p = publicCheck(match);
    if (p.kind !== "match") throw new Error("kind");
    expect(p.right.map((r) => r.id).sort()).toEqual([0, 1, 2]);
  });
});

describe("gradeCheck", () => {
  it("multiple choice", () => {
    expect(gradeCheck(mc, { kind: "mc", choice: 1 })).toBe(true);
    expect(gradeCheck(mc, { kind: "mc", choice: 0 })).toBe(false);
  });
  it("true / false", () => {
    expect(gradeCheck(tf, { kind: "tf", value: false })).toBe(true);
    expect(gradeCheck(tf, { kind: "tf", value: true })).toBe(false);
  });
  it("identification ignores case, spacing and a final period", () => {
    expect(gradeCheck(id, { kind: "id", text: "  ip   ADDRESS. " })).toBe(true);
    expect(gradeCheck(id, { kind: "id", text: "ip" })).toBe(true);
    expect(gradeCheck(id, { kind: "id", text: "mac address" })).toBe(false);
    expect(gradeCheck(id, { kind: "id", text: "   " })).toBe(false);
  });
  it("matching needs every pair right", () => {
    expect(gradeCheck(match, { kind: "match", pairs: [0, 1, 2] })).toBe(true);
    expect(gradeCheck(match, { kind: "match", pairs: [1, 0, 2] })).toBe(false);
    expect(gradeCheck(match, { kind: "match", pairs: [0, 1] })).toBe(false);
  });
  it("an answer of the wrong kind is wrong", () => {
    expect(gradeCheck(mc, { kind: "tf", value: true })).toBe(false);
  });
  it("normalizeText", () => {
    expect(normalizeText("  Hello   World!! ")).toBe("hello world");
  });
});
