import { describe, expect, it } from "vitest";
import { SONGS, bassBar, midi, parseLead } from "@/components/games/music";
import { ASSESSMENT_GAMES } from "@/lib/game-assessments/games";

describe("game music", () => {
  it("every game has a tune", () => {
    for (const g of ASSESSMENT_GAMES) expect(Boolean(SONGS[g])).toBe(true);
  });

  it("each tune is 4 bars of 16th notes, with valid notes and drums", () => {
    for (const [g, s] of Object.entries(SONGS)) {
      const tokens = s.lead.split(/\s+/).filter((t) => t && t !== "|");
      expect([g, parseLead(s.lead).steps]).toEqual([g, 64]);
      for (const t of tokens) if (t !== "-" && t !== ".") expect([g, t, midi(t) !== null]).toEqual([g, t, true]);
      expect([g, s.drums.length]).toEqual([g, 16]);
      expect([g, /^[kssh.]+$/.test(s.drums)]).toEqual([g, true]);
      for (const c of s.chords) expect([g, c, midi(c) !== null]).toEqual([g, c, true]);
    }
  });

  it("notes map to the right pitches", () => {
    expect(midi("C4")).toBe(60);
    expect(midi("A4")).toBe(69);
    expect(midi("A#1")).toBe(34);
    expect(midi("Bb5")).toBe(82);
    expect(midi("H2")).toBe(null);
  });

  it("held notes extend, rests don't", () => {
    expect(parseLead("C5 - - . E5 . . .").events).toEqual([
      { step: 0, note: 72, len: 3 },
      { step: 4, note: 76, len: 1 },
    ]);
  });

  it("bass lines fill a bar", () => {
    for (const style of ["octaves", "pulse", "drive", "drone", "walk"] as const) {
      const bar = bassBar("A2", style);
      expect(bar.every((e) => e.step >= 0 && e.step + e.len <= 16)).toBe(true);
    }
  });
});
