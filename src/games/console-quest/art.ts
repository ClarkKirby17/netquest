import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, limb, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx, type Pt } from "../core/paint";
import { MODES, MODE_INFO, type JobKind } from "@/lib/skill/console-quest";
import { icon } from "./icons";
import { FLOOR_LOOK } from "./rooms";

/* ══════════════════════════════════════════════════════════════
   CONSOLE QUEST ART: painted, top-down (seen from above and a bit
   in front, like classic dungeon games)

   Painted at 2× and shown at scale 0.5 (ART_SCALE). Tiles are 64×64
   here, 32×32 in the game.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const JOB_KINDS: JobKind[] = ["ping", "trace", "locked", "unsaved", "showrun", "reload", "noname", "nosecret", "nobanner", "plaintext", "portdown", "noip", "console", "vty"];
export const HERO_FRAMES = ["down-0", "down-1", "up-0", "up-1", "side-0", "side-1", "atk-down", "atk-up", "atk-side"] as const;

const frames = (prefix: string, n: number, w: number, h: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}-${i}`, x: i * w, y: 0, w, h }));

/* ─────────────────────────── the technician ─────────────────────────── */

const SKIN = "#f2c29a";
const SKIN_D = "#b07650";
const CAP = "#1fbf7a";
const CAP_D = "#0b5a38";
const SHIRT = "#2c6ad0";
const SHIRT_D = "#122e66";
const PANTS = "#3a3f4e";

function tech(c: Ctx, ox: number, frame: string) {
  const [dir, step] = frame.split("-");
  const atk = dir === "atk";
  const face = atk ? step : dir;
  const cx = ox + 32;
  const k = step === "1" ? 1 : 0;
  const shirt = (x0: number, y0: number, x1: number, y1: number) => lin(c, x0, y0, x1, y1, [[0, "#6aa0ff"], [0.45, SHIRT], [1, SHIRT_D]]);
  /* Shadow. */
  oval(c, cx, 58, 14, 4, 0, "rgba(0,0,0,.35)", null);
  if (face === "side") {
    /* Facing right. */
    limb(c, [[cx - 2, 44], [cx - 6 + k * 8, 58]], 6, PANTS, "#6a7086");
    limb(c, [[cx + 3, 44], [cx + 6 - k * 8, 58]], 6, PANTS, "#6a7086");
    rrect(c, cx - 11, 26, 20, 20, 6, shirt(cx - 11, 26, cx + 9, 46));
    rrect(c, cx - 16, 28, 7, 14, 3, lin(c, 0, 28, 0, 42, [[0, "#8a6a3a"], [1, "#3a2a14"]]), OUT, 2);
    line(c, [[cx - 10, 42], [cx + 8, 42]], "#3a2a14", 3);
    if (atk) limb(c, [[cx + 4, 32], [cx + 18, 34]], 6, SKIN, "#ffe0c8");
    else limb(c, [[cx + 2, 32], [cx + 4 + k * 3, 42]], 6, SKIN, "#ffe0c8");
    ball(c, cx, 17, 11, rad(c, cx, 17, 12, [[0, "#ffe0c8"], [1, SKIN_D]], cx + 3, 14));
    shape(c, [[cx - 12, 14], [cx - 8, 4], [cx + 8, 4], [cx + 12, 12], [cx + 20, 13], [cx + 18, 16], [cx - 12, 17]], lin(c, 0, 4, 0, 17, [[0, "#6affc0"], [0.5, CAP], [1, CAP_D]]), OUT, 2.5);
    ball(c, cx + 6, 19, 1.8, "#1a1020", null);
    glint(c, cx - 2, 8, 2, 0.6);
    return;
  }
  const back = face === "up";
  /* Legs. */
  limb(c, [[cx - 5, 44], [cx - 6, 56 - (k ? 3 : 0)]], 7, PANTS, "#6a7086");
  limb(c, [[cx + 5, 44], [cx + 6, 56 - (k ? 0 : 3)]], 7, PANTS, "#6a7086");
  /* Arms (one raised forward when striking). */
  const armDown = (d: number) => limb(c, [[cx + d * 12, 30], [cx + d * 14, 42 + (k && d > 0 ? -2 : 0)]], 6, SKIN, "#ffe0c8");
  if (atk && !back) {
    armDown(-1);
    limb(c, [[cx + 12, 30], [cx + 10, 46]], 6, SKIN, "#ffe0c8");
  } else if (atk && back) {
    armDown(-1);
    limb(c, [[cx + 12, 30], [cx + 10, 18]], 6, SKIN, "#ffe0c8");
  } else {
    armDown(-1);
    armDown(1);
  }
  /* Body: hoodie, tool belt; a backpack seen from behind. */
  rrect(c, cx - 13, 26, 26, 20, 7, shirt(cx - 13, 26, cx + 13, 46));
  if (back) {
    rrect(c, cx - 9, 27, 18, 16, 5, lin(c, 0, 27, 0, 43, [[0, "#5a4a2a"], [1, "#2a1e0c"]]), OUT, 2);
    line(c, [[cx - 6, 33], [cx + 6, 33]], "#8a6a3a", 2);
  } else {
    line(c, [[cx - 12, 41], [cx + 12, 41]], "#3a2a14", 4);
    for (const x of [-7, 0, 7]) rrect(c, cx + x - 2, 39, 4, 5, 1, "#c8a24a", OUT, 1);
    glow(c, "#00f5a0", 6, () => ball(c, cx, 31, 2, "#a8ffe0", null));
  }
  /* Head + cap. */
  ball(c, cx, 17, 12, rad(c, cx, 17, 13, [[0, "#ffe0c8"], [1, SKIN_D]], cx - 3, 13));
  if (back) {
    shape(c, [[cx - 13, 18], [cx - 10, 4], [cx + 10, 4], [cx + 13, 18]], lin(c, 0, 4, 0, 18, [[0, "#6affc0"], [0.5, CAP], [1, CAP_D]]), OUT, 2.5);
    line(c, [[cx - 4, 18], [cx + 4, 18]], CAP_D, 3);
  } else {
    shape(c, [[cx - 13, 12], [cx - 10, 3], [cx + 10, 3], [cx + 13, 12]], lin(c, 0, 3, 0, 12, [[0, "#6affc0"], [0.5, CAP], [1, CAP_D]]), OUT, 2.5);
    shape(c, [[cx - 14, 12], [cx + 14, 12], [cx + 11, 16], [cx - 11, 16]], CAP_D, OUT, 2);
    ball(c, cx - 4, 20, 1.9, "#1a1020", null);
    ball(c, cx + 4, 20, 1.9, "#1a1020", null);
    line(c, [[cx - 2, 25], [cx + 2, 25]], "#8a4a3a", 1.4);
  }
  glint(c, cx - 4, 7, 2.2, 0.6);
}

/* ─────────────────────────── monsters ─────────────────────────── */

function beetle(c: Ctx, ox: number, f: number) {
  const cx = ox + 28;
  const cy = 30;
  /* Legs (alternating), mandibles toward the bottom (its front). */
  for (let i = 0; i < 3; i++) {
    const s = (i + f) % 2 ? 3 : -3;
    for (const d of [-1, 1]) limb(c, [[cx + d * 10, cy - 8 + i * 8], [cx + d * 20, cy - 10 + i * 8 + s], [cx + d * 24, cy - 4 + i * 8 + s]], 3, "#3a0a14", "#a03040");
  }
  for (const d of [-1, 1]) limb(c, [[cx + d * 5, cy + 14], [cx + d * 9, cy + 22], [cx + d * 4, cy + 26]], 3.5, "#3a0a14", "#ff8f9f");
  oval(c, cx, cy, 15, 17, 0, rad(c, cx, cy, 18, [[0, "#ffb3a0"], [0.35, "#e03a2a"], [1, "#4a0806"]], cx - 5, cy - 7));
  line(c, [[cx, cy - 16], [cx, cy + 14]], "rgba(40,0,0,.7)", 2);
  for (const [dx, dy] of [[-7, -5], [7, -5], [-6, 6], [6, 6]] as const) ball(c, cx + dx, cy + dy, 2.4, "rgba(40,0,0,.5)", null);
  ball(c, cx, cy + 15, 7, rad(c, cx, cy + 15, 7, [[0, "#6a1a1a"], [1, "#200404"]]), OUT, 2);
  glow(c, "#ffe36e", 8, () => {
    ball(c, cx - 3, cy + 17, 1.6, "#fff3a8", null);
    ball(c, cx + 3, cy + 17, 1.6, "#fff3a8", null);
  });
  glint(c, cx - 6, cy - 9, 3, 0.6);
}

function bat(c: Ctx, ox: number, f: number) {
  const cx = ox + 32;
  const cy = 20;
  for (const d of [-1, 1] as const) {
    const up = f === 0;
    const pts: Pt[] = [[cx + d * 6, cy - 2], [cx + d * 30, up ? cy - 16 : cy + 4], [cx + d * 24, up ? cy - 2 : cy + 12], [cx + d * 18, up ? cy + 2 : cy + 14], [cx + d * 12, up ? cy + 2 : cy + 12], [cx + d * 6, cy + 6]];
    shape(c, pts, lin(c, cx, cy - 16, cx, cy + 14, [[0, "#9a6ad0"], [1, "#2a0a4a"]]), OUT, 2);
  }
  ball(c, cx, cy + 2, 9, rad(c, cx, cy + 2, 10, [[0, "#c8a0ff"], [0.5, "#5a2a9a"], [1, "#1a0630"]], cx - 3, cy - 2));
  for (const d of [-1, 1]) shape(c, [[cx + d * 4, cy - 6], [cx + d * 8, cy - 14], [cx + d * 8, cy - 4]], "#5a2a9a", OUT, 1.5);
  glow(c, "#ff3d71", 8, () => {
    ball(c, cx - 3.5, cy + 1, 2, "#ffd3e2", null);
    ball(c, cx + 3.5, cy + 1, 2, "#ffd3e2", null);
  });
}

function rogueBot(c: Ctx, ox: number, f: number) {
  const cx = ox + 28;
  oval(c, cx, 60, 14, 4, 0, "rgba(0,0,0,.35)", null);
  const k = f ? 4 : -4;
  limb(c, [[cx - 6, 40], [cx - 7 - k / 2, 50], [cx - 6, 59 + (f ? -2 : 0)]], 5, "#3a4458", "#c8d2e6");
  limb(c, [[cx + 6, 40], [cx + 7 + k / 2, 50], [cx + 6, 59 + (f ? 0 : -2)]], 5, "#3a4458", "#c8d2e6");
  /* Ribcage chassis. */
  rrect(c, cx - 12, 22, 24, 20, 5, metal(c, cx - 12, 24, "#4a5470"));
  for (const y of [27, 32, 37]) line(c, [[cx - 9, y], [cx + 9, y]], "#0b0f1a", 2);
  limb(c, [[cx - 12, 25], [cx - 18, 34 + k / 2], [cx - 16, 42]], 4.5, "#3a4458", "#c8d2e6");
  limb(c, [[cx + 12, 25], [cx + 18, 34 - k / 2], [cx + 22, 30]], 4.5, "#3a4458", "#c8d2e6");
  /* A shield and a short blade. */
  rrect(c, cx + 18, 22, 10, 16, 3, lin(c, 0, 22, 0, 38, [[0, "#c8d2e6"], [1, "#3a4458"]]), OUT, 2);
  line(c, [[cx - 16, 42], [cx - 18, 54]], "#e8eef8", 3);
  /* Skull head with a red visor. */
  ball(c, cx, 13, 11, rad(c, cx, 13, 12, [[0, "#e8eef8"], [0.6, "#8a96ae"], [1, "#2a3346"]], cx - 4, 8));
  glow(c, "#ff2d6f", 10, () => rrect(c, cx - 8, 11, 16, 5, 2, "#ff3d71", null));
  line(c, [[cx - 4, 20], [cx + 4, 20]], "#0b0f1a", 2);
  glint(c, cx - 5, 7, 2.5, 0.7);
}

function admin(c: Ctx, ox: number, f: number) {
  const cx = ox + 96;
  oval(c, cx, 176, 46, 10, 0, "rgba(0,0,0,.35)", null);
  /* Orbiting rack blades. */
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + f * 0.4;
    const x = cx + Math.cos(a) * 70;
    const y = 96 + Math.sin(a) * 30;
    rrect(c, x - 14, y - 7, 28, 14, 3, metal(c, x - 14, 28), OUT, 2.5);
    glow(c, i % 2 ? "#ff3d71" : "#00f5a0", 6, () => ball(c, x - 7, y, 2, i % 2 ? "#ff8fb1" : "#80ffd0", null));
  }
  /* Robe. */
  shape(c, [[cx - 40, 150], [cx - 30, 70], [cx, 30], [cx + 30, 70], [cx + 40, 150], [cx + 20, 160], [cx, 150], [cx - 20, 160]], lin(c, cx - 40, 30, cx + 40, 160, [[0, "#b088e8"], [0.45, "#4a2a6a"], [1, "#12081e"]]));
  line(c, [[cx, 70], [cx, 148]], rgba("#ff4fd8", 0.6), 2);
  /* Hood + glowing face. */
  shape(c, [[cx - 26, 82], [cx - 22, 44], [cx, 20], [cx + 22, 44], [cx + 26, 82]], lin(c, cx - 26, 20, cx + 26, 82, [[0, "#9a6ad0"], [1, "#1c0e2c"]]));
  oval(c, cx, 58, 14, 17, 0, "#05030a", null);
  glow(c, "#ff3d71", 14, () => {
    oval(c, cx - 6, 56, 3.5, 2.2, 0.2, "#ffd3e2", null);
    oval(c, cx + 6, 56, 3.5, 2.2, -0.2, "#ffd3e2", null);
  });
  /* Hands holding a cracked console. */
  rrect(c, cx - 22, 96, 44, 28, 4, lin(c, 0, 96, 0, 124, [[0, "#3a4458"], [1, "#0d121c"]]));
  glow(c, "#ff3d71", 10, () => rrect(c, cx - 17, 100, 34, 16, 2, rgba("#ff3d71", f ? 0.9 : 0.6), null));
  line(c, [[cx - 10, 102], [cx - 2, 110], [cx - 6, 114]], "#05030a", 1.5);
  for (const d of [-1, 1]) ball(c, cx + d * 24, 112, 6, SKIN_D, OUT, 2);
  glint(c, cx - 14, 34, 4, 0.4);
}

/* ─────────────────────────── the quest giver ─────────────────────────── */

/** Ma'am Lia, the senior network admin: headset, glasses, lanyard, a clipboard of tickets. 64×72, 2 idle frames. */
function mentor(c: Ctx, ox: number, f: number) {
  const cx = ox + 32;
  const bob = f ? 1 : 0;
  oval(c, cx, 66, 18, 5, 0, "rgba(0,0,0,.35)", null);
  /* Legs and shoes. */
  for (const d of [-1, 1]) {
    rrect(c, cx + d * 6 - 4, 50, 8, 14, 3, "#2a2f3e", OUT, 2);
    rrect(c, cx + d * 6 - 5, 61, 10, 5, 2, "#120c08", OUT, 1.5);
  }
  /* Blazer over a teal top. */
  rrect(c, cx - 15, 28 + bob, 30, 26, 8, lin(c, cx - 15, 0, cx + 15, 0, [[0, "#6a5aa8"], [0.5, "#3e3278"], [1, "#1c1640"]]), OUT, 2.5);
  shape(c, [[cx - 6, 29 + bob], [cx + 6, 29 + bob], [cx, 42 + bob]], "#1fbfb0", OUT, 1.5);
  /* Lanyard + ID. */
  line(c, [[cx - 6, 30 + bob], [cx, 44 + bob], [cx + 6, 30 + bob]], "#ffb84d", 1.8);
  rrect(c, cx - 4, 43 + bob, 8, 9, 1.5, "#f4f8ff", OUT, 1.5);
  rrect(c, cx - 3, 44 + bob, 6, 3, 1, "#00a8d0", null);
  /* Arms: one holds a clipboard of tickets. */
  limb(c, [[cx - 14, 32 + bob], [cx - 17, 44 + bob], [cx - 10, 48 + bob]], 6, "#3e3278", SKIN);
  rrect(c, cx - 22, 38 + bob, 14, 17, 2, "#a8763a", OUT, 2);
  rrect(c, cx - 20, 41 + bob, 10, 12, 1, "#f4f8ff", null);
  for (let i = 0; i < 3; i++) line(c, [[cx - 19, 44 + i * 3 + bob], [cx - 12, 44 + i * 3 + bob]], "#8a96ae", 1);
  limb(c, [[cx + 14, 32 + bob], [cx + 17, 44 + bob]], 6, "#3e3278", SKIN);
  /* Head, hair bun, glasses, headset. */
  ball(c, cx, 18 + bob, 11, lin(c, 0, 8, 0, 30, [[0, SKIN], [1, SKIN_D]]), OUT, 2);
  shape(c, [[cx - 12, 18 + bob], [cx - 11, 8 + bob], [cx, 4 + bob], [cx + 11, 8 + bob], [cx + 12, 18 + bob], [cx + 7, 11 + bob], [cx - 7, 11 + bob]], lin(c, 0, 4, 0, 18, [[0, "#3a2418"], [1, "#160c06"]]), OUT, 2);
  ball(c, cx, 3 + bob, 5, "#2a1810", OUT, 2);
  for (const d of [-1, 1]) {
    c.strokeStyle = "#0a0e18";
    c.lineWidth = 1.6;
    c.strokeRect(cx + d * 5 - 3.5, 16 + bob, 7, 5);
    ball(c, cx + d * 5, 18.5 + bob, 1.2, "#0a0e18", null);
  }
  line(c, [[cx - 1.5, 18.5 + bob], [cx + 1.5, 18.5 + bob]], "#0a0e18", 1.2);
  line(c, [[cx - 3, 24 + bob], [cx + 3, 24 + bob]], "#a04a3a", 1.4);
  c.save();
  c.lineWidth = 2.5;
  c.strokeStyle = "#1a1f2a";
  c.beginPath();
  c.arc(cx, 17 + bob, 13, Math.PI * 1.05, Math.PI * 1.95);
  c.stroke();
  c.restore();
  rrect(c, cx + 11, 15 + bob, 5, 8, 2, "#1a1f2a", OUT, 1.2);
  line(c, [[cx + 14, 22 + bob], [cx + 6, 26 + bob]], "#1a1f2a", 1.6);
  glow(c, "#00f5a0", 5, () => ball(c, cx + 6, 26 + bob, 1.5, "#80ffd0", null));
}

/** Quest markers: "!" (new quest), "?" grey (in progress), "?" gold (turn in). 40×56. */
function marker(c: Ctx, ch: "!" | "?", gold: boolean) {
  const col = gold ? "#ffd23d" : "#9aa6bd";
  glow(c, gold ? "#ffb84d" : "#5a6478", gold ? 12 : 4, () => {
    c.font = "900 46px Inter, Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 7;
    c.strokeStyle = OUT;
    c.strokeText(ch, 20, 26);
    c.fillStyle = col;
    c.fillText(ch, 20, 26);
  });
}

/* ─────────────────────────── devices and fixtures ─────────────────────────── */

function device(c: Ctx, kind: number) {
  oval(c, 36, 64, 26, 5, 0, "rgba(0,0,0,.35)", null);
  if (kind === 0) {
    /* PC: monitor + tower. */
    rrect(c, 4, 8, 44, 32, 4, lin(c, 0, 8, 0, 40, [[0, "#c8d2e6"], [1, "#4a5470"]]));
    rrect(c, 8, 12, 36, 24, 2, "#05070c", OUT, 1.5);
    rrect(c, 20, 40, 12, 8, 1, "#4a5470", OUT, 2);
    rrect(c, 12, 48, 28, 6, 2, "#6a768e", OUT, 2);
    rrect(c, 52, 14, 16, 44, 3, metal(c, 52, 16, "#3a4458"));
    glow(c, "#00f5a0", 6, () => ball(c, 60, 20, 2, "#80ffd0", null));
  } else if (kind === 1) {
    /* Laptop. */
    shape(c, [[12, 12], [60, 12], [58, 44], [14, 44]], lin(c, 0, 12, 0, 44, [[0, "#c8d2e6"], [1, "#4a5470"]]));
    shape(c, [[16, 16], [56, 16], [54, 40], [18, 40]], "#05070c", OUT, 1.5);
    shape(c, [[8, 46], [64, 46], [68, 58], [4, 58]], lin(c, 0, 46, 0, 58, [[0, "#9aa6bd"], [1, "#3a4458"]]));
    for (let i = 0; i < 3; i++) line(c, [[14, 50 + i * 3], [58, 50 + i * 3]], "rgba(10,14,24,.5)", 1.2);
  } else if (kind === 2) {
    /* Switch on a little cart. */
    rrect(c, 4, 22, 64, 22, 4, lin(c, 0, 22, 0, 44, [[0, "#c8d2e6"], [0.2, "#6a768e"], [1, "#1a2030"]]));
    for (let i = 0; i < 8; i++) {
      rrect(c, 10 + i * 7, 32, 5, 5, 1, "#0b0f1a", null);
      glow(c, i % 3 ? "#ffb84d" : "#00f5a0", 5, () => ball(c, 12.5 + i * 7, 28, 1.2, i % 3 ? "#ffcf80" : "#80ffd0", null));
    }
    rrect(c, 8, 44, 56, 8, 2, "#3a4458", OUT, 2);
    for (const x of [14, 58]) ball(c, x, 56, 4, "#1a2030", OUT, 2);
  } else {
    /* Server tower. */
    rrect(c, 18, 4, 36, 56, 4, lin(c, 18, 0, 54, 0, [[0, "#8a96ae"], [0.3, "#3a4458"], [1, "#0d121c"]]));
    for (let i = 0; i < 5; i++) {
      rrect(c, 22, 9 + i * 10, 28, 7, 1, "#0b0f1a", null);
      glow(c, "#00d9ff", 5, () => ball(c, 26, 12.5 + i * 10, 1.3, "#9ff0ff", null));
    }
  }
  glint(c, 12, 12, 3, 0.4);
}

function terminal(c: Ctx, col: string) {
  oval(c, 36, 66, 26, 5, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 10, 34, 52, 30, 5, metal(c, 10, 52, "#3a4458"));
  for (let i = 0; i < 6; i++) rrect(c, 16 + i * 7, 52, 5, 4, 1, "#0b0f1a", null);
  shape(c, [[6, 8], [66, 8], [62, 38], [10, 38]], lin(c, 0, 8, 0, 38, [[0, "#c8d2e6"], [1, "#3a4458"]]));
  shape(c, [[11, 12], [61, 12], [58, 34], [14, 34]], "#03060c", OUT, 1.5);
  glow(c, col, 12, () => {
    c.fillStyle = col;
    c.font = "bold 9px ui-monospace, monospace";
    c.fillText(">_", 16, 26);
    line(c, [[30, 22], [52, 22]], rgba(col, 0.6), 2);
    line(c, [[30, 28], [46, 28]], rgba(col, 0.6), 2);
  });
  glint(c, 14, 12, 3, 0.4);
}

function stairs(c: Ctx, down: boolean, col: string) {
  rrect(c, 2, 2, 60, 60, 6, "#05070c", OUT, 3);
  for (let i = 0; i < 5; i++) {
    const t = down ? i : 4 - i;
    const shade = down ? 0.75 - i * 0.14 : 0.2 + i * 0.14;
    rrect(c, 6 + (down ? i * 2 : 0), 6 + i * 11, 52 - (down ? i * 4 : 0), 10, 2, `rgba(150,170,200,${shade})`, OUT, 1.5);
    if (t === 0) line(c, [[8, 7 + i * 11], [56, 7 + i * 11]], rgba(col, 0.9), 2);
  }
  glow(c, col, 10, () => {
    const y = down ? 52 : 12;
    shape(c, down ? [[24, y - 8], [40, y - 8], [32, y + 2]] : [[24, y + 8], [40, y + 8], [32, y - 2]], col, null);
  });
}

function endPad(c: Ctx) {
  glow(c, "#00d9ff", 14, () => {
    ball(c, 32, 32, 26, rad(c, 32, 32, 26, [[0, "rgba(0,217,255,.5)"], [0.7, "rgba(0,217,255,.15)"], [1, "rgba(0,217,255,0)"]]), null);
    c.lineWidth = 3;
    c.strokeStyle = "#00d9ff";
    c.beginPath();
    c.arc(32, 32, 22, 0, Math.PI * 2);
    c.stroke();
  });
  c.fillStyle = "#e0fbff";
  c.font = "900 14px ui-monospace, monospace";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("end", 32, 33);
}

function heart(c: Ctx, fill: number) {
  const draw = (paint: string | CanvasGradient) => {
    c.beginPath();
    c.moveTo(16, 26);
    c.bezierCurveTo(2, 16, 2, 4, 9, 4);
    c.bezierCurveTo(13, 4, 16, 8, 16, 10);
    c.bezierCurveTo(16, 8, 19, 4, 23, 4);
    c.bezierCurveTo(30, 4, 30, 16, 16, 26);
    c.closePath();
    c.fillStyle = paint;
    c.fill();
  };
  draw("#2a0a14");
  if (fill > 0) {
    c.save();
    c.beginPath();
    c.rect(0, 0, fill >= 2 ? 32 : 16, 32);
    c.clip();
    draw(rad(c, 12, 10, 18, [[0, "#ffd3e2"], [0.4, "#ff3d71"], [1, "#8a0a2a"]]));
    c.restore();
  }
  c.lineWidth = 2.5;
  c.strokeStyle = OUT;
  c.beginPath();
  c.moveTo(16, 26);
  c.bezierCurveTo(2, 16, 2, 4, 9, 4);
  c.bezierCurveTo(13, 4, 16, 8, 16, 10);
  c.bezierCurveTo(16, 8, 19, 4, 23, 4);
  c.bezierCurveTo(30, 4, 30, 16, 16, 26);
  c.stroke();
  if (fill > 0) glint(c, 10, 10, 2.5, 0.7);
}

/* ─────────────────────────── everything ─────────────────────────── */

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "cq-hero", 64 * HERO_FRAMES.length, 64, (c) => HERO_FRAMES.forEach((f, i) => tech(c, i * 64, f)),
    HERO_FRAMES.map((f, i) => ({ name: f, x: i * 64, y: 0, w: 64, h: 64 })));
  /* The sword: a light blade, drawn pointing up (origin at the hilt). */
  canvasTexture(scene, "cq-sword", 20, 60, (c) => {
    glow(c, "#9ff0ff", 12, () => shape(c, [[10, 2], [15, 10], [14, 42], [6, 42], [5, 10]], lin(c, 5, 0, 15, 0, [[0, "#e0fbff"], [0.5, "#ffffff"], [1, "#6ad8ff"]]), OUT, 2));
    rrect(c, 1, 42, 18, 5, 2, "#c8a24a", OUT, 2);
    rrect(c, 7, 47, 6, 11, 2, "#5a3a1a", OUT, 2);
  });
  canvasTexture(scene, "cq-beetle", 112, 64, (c) => [0, 1].forEach((f) => beetle(c, f * 56, f)), frames("beetle", 2, 56, 64));
  canvasTexture(scene, "cq-bat", 128, 44, (c) => [0, 1].forEach((f) => bat(c, f * 64, f)), frames("bat", 2, 64, 44));
  canvasTexture(scene, "cq-bot", 112, 64, (c) => [0, 1].forEach((f) => rogueBot(c, f * 56, f)), frames("bot", 2, 56, 64));
  canvasTexture(scene, "cq-admin", 384, 192, (c) => [0, 1].forEach((f) => admin(c, f * 192, f)), frames("admin", 2, 192, 192));
  canvasTexture(scene, "cq-spark", 24, 24, (c) => glow(c, "#ffe36e", 10, () => ball(c, 12, 12, 6, rad(c, 12, 12, 6, [[0, "#ffffff"], [1, "#ffb84d"]]), OUT, 2)));
  canvasTexture(scene, "cq-orb", 32, 32, (c) => glow(c, "#ff3d9a", 14, () => ball(c, 16, 16, 8, rad(c, 16, 16, 9, [[0, "#ffffff"], [0.5, "#ff9ad0"], [1, "#ff3d9a"]]), OUT, 2)));
  for (let k = 0; k < 4; k++) canvasTexture(scene, `cq-device-${k}`, 72, 72, (c) => device(c, k));
  for (const m of MODES) canvasTexture(scene, `cq-terminal-${m}`, 72, 72, (c) => terminal(c, MODE_INFO[m].css));
  FLOOR_LOOK.forEach((look, i) => {
    canvasTexture(scene, `cq-down-${i}`, 64, 64, (c) => stairs(c, true, look.accent));
    canvasTexture(scene, `cq-up-${i}`, 64, 64, (c) => stairs(c, false, look.accent));
    /* Floor tile (checker of two shades), wall, pillar. */
    canvasTexture(scene, `cq-floor-${i}`, 128, 64, (c) => {
      for (const [k, base] of [[0, look.floor], [1, look.floor2]] as const) {
        c.fillStyle = base;
        c.fillRect(k * 64, 0, 64, 64);
        c.strokeStyle = rgba(look.wall, 0.12);
        c.lineWidth = 2;
        c.strokeRect(k * 64 + 2, 2, 60, 60);
        line(c, [[k * 64 + 8, 20], [k * 64 + 24, 20], [k * 64 + 30, 28], [k * 64 + 50, 28]], rgba(look.wall, 0.12), 2);
        ball(c, k * 64 + 50, 28, 2.5, rgba(look.accent, 0.25), null);
      }
    }, [{ name: "a", x: 0, y: 0, w: 64, h: 64 }, { name: "b", x: 64, y: 0, w: 64, h: 64 }]);
    canvasTexture(scene, `cq-wall-${i}`, 64, 64, (c) => {
      c.fillStyle = lin(c, 0, 0, 0, 64, [[0, "#2a3346"], [1, "#0b0f1a"]]);
      c.fillRect(0, 0, 64, 64);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) {
        const x = (r % 2 ? -16 : 0) + k * 32;
        rrect(c, x + 2, r * 16 + 2, 28, 12, 2, lin(c, 0, r * 16, 0, r * 16 + 14, [[0, "#3a4458"], [1, "#151a26"]]), "#05070c", 1.5);
      }
      glow(c, look.wall, 8, () => line(c, [[0, 62], [64, 62]], rgba(look.wall, 0.6), 2));
    });
    canvasTexture(scene, `cq-pillar-${i}`, 64, 64, (c) => {
      oval(c, 32, 58, 26, 6, 0, "rgba(0,0,0,.4)", null);
      rrect(c, 8, 10, 48, 48, 6, lin(c, 8, 0, 56, 0, [[0, "#6a768e"], [0.3, "#3a4458"], [1, "#0d121c"]]));
      rrect(c, 4, 4, 56, 12, 3, lin(c, 0, 4, 0, 16, [[0, "#c8d2e6"], [1, "#4a5470"]]), OUT, 2.5);
      glow(c, look.wall, 8, () => line(c, [[14, 30], [50, 30]], rgba(look.wall, 0.8), 3));
      glint(c, 14, 8, 3, 0.6);
    });
  });
  canvasTexture(scene, "cq-endpad", 64, 64, (c) => endPad(c));
  canvasTexture(scene, "cq-hole", 64, 64, (c) => {
    oval(c, 32, 34, 24, 16, 0, rad(c, 32, 34, 24, [[0, "#000000"], [0.7, "#05070c"], [1, "rgba(60,70,90,.6)"]]), OUT, 2);
    for (const a of [0.3, 1.5, 2.6, 4.2, 5.4]) line(c, [[32 + Math.cos(a) * 18, 34 + Math.sin(a) * 12], [32 + Math.cos(a) * 26, 34 + Math.sin(a) * 18]], "#2a3142", 2.5);
  });
  /* Live-port floor: off and on. */
  canvasTexture(scene, "cq-zap", 128, 64, (c) => [0, 1].forEach((on) => {
    const ox = on * 64;
    rrect(c, ox + 2, 2, 60, 60, 4, "#120a1e", OUT, 2);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rrect(c, ox + 8 + i * 13, 8 + j * 13, 9, 9, 1, on ? "#ffe36e" : "#2a1e3a", null);
    if (on) glow(c, "#ffe36e", 14, () => line(c, [[ox + 6, 20], [ox + 26, 34], [ox + 20, 40], [ox + 58, 48]], "#ffffff", 2.5));
  }), [{ name: "off", x: 0, y: 0, w: 64, h: 64 }, { name: "on", x: 64, y: 0, w: 64, h: 64 }]);
  /* Lobby door. */
  canvasTexture(scene, "cq-door", 64, 64, (c) => {
    rrect(c, 4, 4, 56, 56, 6, lin(c, 0, 0, 64, 0, [[0, "#6a768e"], [1, "#1a2030"]]));
    rrect(c, 14, 10, 36, 50, 4, "#05070c", OUT, 2);
    glow(c, "#00f5a0", 10, () => line(c, [[18, 14], [46, 14]], "#00f5a0", 2.5));
  });
  /* Job bubbles and icons. */
  canvasTexture(scene, "cq-bubble", 76, 72, (c) => {
    shape(c, [[30, 58], [38, 70], [44, 58]], "#e9fbff", OUT, 2.5);
    rrect(c, 4, 4, 68, 56, 12, lin(c, 0, 4, 0, 60, [[0, "#1a2338"], [1, "#0a0f1c"]]), "#e9fbff", 2.5);
  });
  for (const k of JOB_KINDS) {
    canvasTexture(scene, `cq-ic-${k}`, 56, 56, (c) => {
      c.scale(2, 2);
      icon(c, k);
    });
  }
  canvasTexture(scene, "cq-ok", 56, 56, (c) => glow(c, "#00f5a0", 10, () => line(c, [[10, 30], [23, 42], [46, 14]], "#00f5a0", 6)));
  canvasTexture(scene, "cq-wait", 56, 56, (c) => glow(c, "#00d9ff", 8, () => {
    for (let i = 0; i < 3; i++) ball(c, 14 + i * 14, 28, 4.5, "#9ff0ff", null);
  }));
  for (const [k, fill] of [["full", 2], ["half", 1], ["empty", 0]] as const) canvasTexture(scene, `cq-heart-${k}`, 32, 30, (c) => heart(c, fill));
  canvasTexture(scene, "cq-bit", 24, 28, (c) => glow(c, "#00f5a0", 8, () => shape(c, [[12, 2], [22, 14], [12, 26], [2, 14]], lin(c, 2, 2, 22, 26, [[0, "#d0ffe8"], [0.5, "#00f5a0"], [1, "#00603a"]]), OUT, 2)));
  canvasTexture(scene, "cq-mentor", 128, 72, (c) => [0, 1].forEach((f) => mentor(c, f * 64, f)), frames("mentor", 2, 64, 72));
  canvasTexture(scene, "cq-mark-new", 40, 56, (c) => marker(c, "!", true));
  canvasTexture(scene, "cq-mark-busy", 40, 56, (c) => marker(c, "?", false));
  canvasTexture(scene, "cq-mark-done", 40, 56, (c) => marker(c, "?", true));
  canvasTexture(scene, "cq-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
