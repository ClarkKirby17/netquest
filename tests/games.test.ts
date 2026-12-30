import { describe, expect, it } from "vitest";
import { GAMES, defaultSettings, normalizeSettings, placeQuestions } from "@/lib/game-assessments/games";

const ids = Object.keys(GAMES) as (keyof typeof GAMES)[];

describe("game catalogue", () => {
  it("has every game, all playable", () => {
    expect([...ids].sort()).toEqual(["arp-bomber", "binary-dead", "bit-blaster", "bit-breaker", "botnet-boss", "cable-crew", "collision-course", "console-quest", "data-center-chase", "door-challenge", "firewall-defense", "frame-express", "frame-forge", "frame-hero", "frame-slicer", "hop-runner", "mac-table-rush", "net-cli", "net-defense", "net-strike", "network-explorer", "night-shift", "packet-courier", "packet-invaders", "packet-jumper", "packet-run", "packet-storm", "ping-pong", "route-architect", "router-racing", "signal-racer", "signal-snake", "stack-drop", "subnet-maze", "switch-rush"]);
    for (const g of ids) expect(GAMES[g].playable).toBe(true);
  });

  it("anchor keys are unique per game", () => {
    /* Skill games are graded on play: no question slots. */
    for (const g of ids.filter((x) => !GAMES[x].terminal && !GAMES[x].skill)) {
      const keys = GAMES[g].anchors(defaultSettings(g)).map((a) => a.key);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.length).toBeGreaterThan(0);
    }
  });

  it("every game can be a module game or an arcade game", () => {
    for (const g of ids) expect(GAMES[g].arcadeOnly).toBeFalsy();
  });

  it("Net CLI is a terminal with no question slots", () => {
    expect(GAMES["net-cli"].terminal).toBe(true);
    expect(GAMES["net-cli"].anchors({})).toEqual([]);
  });
});

describe("normalizeSettings", () => {
  it("fills defaults and replaces invalid values", () => {
    for (const g of ids) {
      expect(normalizeSettings(g, null)).toEqual(defaultSettings(g));
      const junk = Object.fromEntries(GAMES[g].settings.map((f) => [f.key, "<script>"]));
      const n = normalizeSettings(g, junk);
      for (const f of GAMES[g].settings) {
        if (f.kind === "boolean") expect(typeof n[f.key]).toBe("boolean");
        else expect(n[f.key]).toEqual(f.default);
      }
    }
  });

  it("drops unknown keys", () => {
    expect(normalizeSettings("network-explorer", { hacked: true })).not.toHaveProperty("hacked");
  });

  it("seconds between questions: typed in, kept in range, old choices carried over", () => {
    expect(normalizeSettings("ping-pong", { questionGap: 11 }).questionGap).toBe(11);
    expect(normalizeSettings("ping-pong", { questionGap: "25" }).questionGap).toBe(25);
    expect(normalizeSettings("ping-pong", { questionGap: 2 }).questionGap).toBe(60); // below 5 s → default
    expect(normalizeSettings("ping-pong", { pacing: "intense" }).questionGap).toBe(40);
    expect(normalizeSettings("ping-pong", { pacing: "relaxed" }).questionGap).toBe(90);
    expect(normalizeSettings("ping-pong", {}).questionGap).toBe(60);
  });
});

describe("placeQuestions", () => {
  const g = "router-racing" as const;
  const s = defaultSettings(g);
  const slots = GAMES[g].anchors(s);

  it("honours a chosen anchor and fills the rest in order", () => {
    const placed = placeQuestions(g, s, [
      { id: 1, anchor: null },
      { id: 2, anchor: slots[3].key },
      { id: 3, anchor: "not-a-slot" },
    ]);
    expect(placed.map((p) => p.questionId)).toEqual([1, 2, 3]);
    expect(placed.find((p) => p.questionId === 2)!.anchor).toBe(slots[3].key);
    expect(new Set(placed.map((p) => p.anchor)).size).toBe(3);
  });

  it("two questions can't share an anchor", () => {
    const placed = placeQuestions(g, s, [{ id: 1, anchor: slots[0].key }, { id: 2, anchor: slots[0].key }]);
    expect(placed[0].anchor).not.toBe(placed[1].anchor);
  });

  it("never places more questions than there are slots", () => {
    const many = Array.from({ length: slots.length + 5 }, (_, i) => ({ id: i + 1, anchor: null }));
    expect(placeQuestions(g, s, many)).toHaveLength(slots.length);
  });
});
