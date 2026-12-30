import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import {
  ball, glint, glow, limb, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, smooth,
  type Ctx, type Pt,
} from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   NET STRIKE ENEMIES: painted, Contra-style detail

   All painted at 2× (the scene shows them at scale 0.5). Malware is
   drawn as creatures and machines, never as text. Colours stay away
   from each threat's counter gun so the colour never gives it away.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;

const frames = (prefix: string, n: number, w: number, h: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}-${i}`, x: i * w, y: 0, w, h }));

/* ─────────────────────────── soldiers (96×128) ─────────────────────────── */

type Kit = { light: string; mid: string; dark: string; accent: string; skin: string };
const GRUNT: Kit = { light: "#7b879e", mid: "#3c475e", dark: "#161c2a", accent: "#ff3d71", skin: "#c98f6b" };
const HACKER: Kit = { light: "#9a7cc0", mid: "#4e3a6a", dark: "#1c1228", accent: "#ff4fd8", skin: "#1a1020" };

/* Leg poses (knee, foot) relative to the hip, for a 4-frame run to the left. */
const RUN: [Pt, Pt, Pt, Pt][] = [
  [[-14, 22], [-24, 48], [8, 22], [24, 38]],
  [[-6, 24], [-6, 50], [6, 20], [14, 42]],
  [[8, 22], [24, 38], [-14, 22], [-24, 48]],
  [[6, 20], [14, 42], [-6, 24], [-6, 50]],
];

function boot(c: Ctx, x: number, y: number, k: Kit) {
  rrect(c, x - 9, y - 4, 16, 9, 3, lin(c, 0, y - 4, 0, y + 5, [[0, k.mid], [1, k.dark]]), OUT, 2.5);
}

function soldier(c: Ctx, ox: number, f: number, k: Kit, hood: boolean) {
  const bob = f % 2 ? -2 : 0;
  const hx = ox + 48;
  const hy = 74 + bob;
  const [fk, ff, bk, bf] = RUN[f];
  /* Coat tails (hacker) fly behind. */
  if (hood) {
    const flap = f % 2 ? 6 : 0;
    shape(c, [[hx - 12, hy - 30], [hx + 14, hy - 30], [hx + 30 + flap, hy + 30], [hx + 4, hy + 22], [hx - 10, hy + 26]], lin(c, hx, hy - 30, hx + 30, hy + 30, [[0, k.mid], [1, k.dark]]));
  }
  /* Back leg (darker), back arm. */
  limb(c, [[hx + 4, hy], [hx + 4 + bk[0], hy + bk[1]], [hx + 4 + bf[0], hy + bf[1]]], 10, k.dark, k.mid);
  boot(c, hx + 4 + bf[0], hy + bf[1], k);
  limb(c, [[hx + 10, hy - 30], [hx + 8, hy - 14], [hx - 8, hy - 18]], 8, k.dark, k.mid);
  /* Backpack. */
  if (!hood) rrect(c, hx + 10, hy - 34, 13, 28, 4, lin(c, hx + 10, 0, hx + 23, 0, [[0, k.mid], [1, k.dark]]), OUT, 2.5);
  /* Torso + armour. */
  shape(c, [[hx - 14, hy - 34], [hx + 14, hy - 34], [hx + 12, hy + 2], [hx - 10, hy + 2]], lin(c, hx - 14, hy - 34, hx + 14, hy + 2, [[0, k.light], [0.45, k.mid], [1, k.dark]]));
  if (!hood) {
    shape(c, [[hx - 12, hy - 30], [hx + 8, hy - 30], [hx + 6, hy - 12], [hx - 10, hy - 12]], lin(c, 0, hy - 30, 0, hy - 12, [[0, k.light], [1, k.mid]]), OUT, 2);
    glow(c, k.accent, 8, () => line(c, [[hx - 9, hy - 21], [hx + 5, hy - 21]], k.accent, 2.5));
    rrect(c, hx - 11, hy - 4, 24, 7, 2, k.dark, OUT, 2);
    rrect(c, hx - 3, hy - 4, 6, 7, 1, k.accent, null);
  } else {
    glow(c, k.accent, 8, () => line(c, [[hx - 2, hy - 32], [hx - 6, hy]], rgba(k.accent, 0.8), 2));
  }
  /* Front leg. */
  limb(c, [[hx - 2, hy], [hx - 2 + fk[0], hy + fk[1]], [hx - 2 + ff[0], hy + ff[1]]], 11, k.mid, k.light);
  boot(c, hx - 2 + ff[0], hy + ff[1], k);
  /* Weapon. */
  if (hood) {
    rrect(c, hx - 34, hy - 26, 22, 8, 3, lin(c, 0, hy - 26, 0, hy - 18, [[0, "#5a4a6a"], [1, "#1a1222"]]), OUT, 2);
    glow(c, k.accent, 10, () => ball(c, hx - 36, hy - 22, 3.5, "#ffd3f4", null));
  } else {
    rrect(c, hx - 40, hy - 26, 50, 9, 3, lin(c, 0, hy - 26, 0, hy - 17, [[0, "#8a96ae"], [0.5, "#3a4458"], [1, "#151a26"]]), OUT, 2.5);
    rrect(c, hx - 16, hy - 18, 8, 13, 2, "#1d2333", OUT, 2);
    line(c, [[hx - 40, hy - 22], [hx - 50, hy - 22]], "#2a3142", 4);
    glow(c, k.accent, 10, () => ball(c, hx - 51, hy - 22, 2.5, "#ffe0ea", null));
    glint(c, hx - 20, hy - 24, 2, 0.6);
  }
  /* Front arm over the weapon. */
  limb(c, [[hx - 8, hy - 30], [hx - 18, hy - 16], [hx - 28, hy - 20]], 8, k.mid, k.light);
  /* Head. */
  if (hood) {
    shape(c, [[hx - 18, hy - 32], [hx - 16, hy - 52], [hx - 2, hy - 66], [hx + 14, hy - 56], [hx + 16, hy - 32]], lin(c, hx - 18, hy - 66, hx + 16, hy - 32, [[0, k.light], [1, k.dark]]));
    oval(c, hx - 8, hy - 46, 8, 10, 0, "#05030a", null);
    glow(c, k.accent, 12, () => {
      oval(c, hx - 12, hy - 47, 2.6, 1.6, 0, "#ffd6f6", null);
      oval(c, hx - 5, hy - 47, 2.6, 1.6, 0, "#ffd6f6", null);
    });
  } else {
    shape(c, [[hx - 13, hy - 40], [hx + 3, hy - 40], [hx + 2, hy - 32], [hx - 11, hy - 32]], k.skin, OUT, 2);
    ball(c, hx - 2, hy - 50, 15, rad(c, hx - 2, hy - 50, 16, [[0, k.light], [0.6, k.mid], [1, k.dark]], hx - 8, hy - 58));
    glow(c, k.accent, 12, () => shape(c, [[hx - 17, hy - 52], [hx, hy - 54], [hx, hy - 45], [hx - 16, hy - 43]], k.accent, OUT, 2));
    glint(c, hx - 12, hy - 51, 1.8, 0.9);
    glint(c, hx - 6, hy - 60, 3, 0.4);
  }
}

/* ─────────────────────────── malware ─────────────────────────── */

function virus(c: Ctx, ox: number, f: number) {
  const cx = ox + 56;
  const cy = 56;
  const p = [0, 2, 4, 2][f];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + f * 0.04;
    const r1 = 36 + p + (i % 2) * 3;
    limb(c, [[cx + Math.cos(a) * 22, cy + Math.sin(a) * 22], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]], 4, "#8a1032", "#ff6f93");
    const bx = cx + Math.cos(a) * (r1 + 3);
    const by = cy + Math.sin(a) * (r1 + 3);
    ball(c, bx, by, 5, rad(c, bx, by, 6, [[0, "#ffe0e8"], [0.4, "#ff4f7e"], [1, "#6a0a26"]], bx - 2, by - 2), OUT, 2);
  }
  glow(c, "#ff2d6f", 18, () => ball(c, cx, cy, 26 + p / 2, rad(c, cx, cy, 28, [[0, "#ffc2d2"], [0.3, "#ff4f7e"], [0.78, "#a0103a"], [1, "#3e0414"]], cx - 9, cy - 10)));
  for (const [dx, dy, r] of [[12, -12, 4], [14, 10, 3], [-4, 16, 3.5], [-16, -6, 2.5]] as const) oval(c, cx + dx, cy + dy, r, r * 0.7, 0.4, "rgba(70,0,20,.55)", null);
  /* A single eye that tracks you. */
  oval(c, cx - 6, cy + 2, 11, 9, 0, rad(c, cx - 6, cy + 2, 11, [[0, "#ffffff"], [1, "#ffc9d6"]]), OUT, 2.5);
  ball(c, cx - 10, cy + 2, 6, rad(c, cx - 10, cy + 2, 6, [[0, "#ffd24d"], [1, "#ff5a1a"]]), null);
  oval(c, cx - 10, cy + 2, 1.8, 5, 0, "#120004", null);
  glint(c, cx - 12, cy - 1, 1.8);
  glint(c, cx - 10, cy - 14, 5, 0.35);
}

function worm(c: Ctx, ox: number, f: number) {
  const seg = 7;
  for (let i = seg - 1; i >= 0; i--) {
    const x = ox + 26 + i * 17;
    const y = 38 + Math.sin(i * 0.9 + f * Math.PI) * 8;
    const r = i === 0 ? 19 : 16 - i * 1.2;
    ball(c, x, y, r, rad(c, x, y, r, [[0, "#ffb3ec"], [0.45, "#d0249f"], [1, "#3a0634"]], x - r * 0.35, y - r * 0.4), OUT, 2.5);
    if (i > 0) {
      line(c, [[x - r * 0.5, y - r * 0.8], [x - r * 0.5, y + r * 0.8]], "rgba(40,0,36,.7)", 2);
      glow(c, "#ff4fd8", 6, () => ball(c, x, y - r * 0.55, 1.8, "#ffd6f6", null));
    }
  }
  /* Head: mandibles and three eyes. */
  const hx = ox + 26;
  const hy = 38 + Math.sin(f * Math.PI) * 8;
  const open = f ? 5 : 0;
  limb(c, [[hx - 12, hy - 6], [hx - 24, hy - 12 - open], [hx - 30, hy - 4 - open]], 4, "#5a0a4a", "#ff9ad9");
  limb(c, [[hx - 12, hy + 6], [hx - 24, hy + 12 + open], [hx - 30, hy + 4 + open]], 4, "#5a0a4a", "#ff9ad9");
  glow(c, "#ffe36e", 10, () => {
    for (const [dx, dy] of [[-9, -7], [-12, 0], [-9, 7]] as const) ball(c, hx + dx, hy + dy, 2.6, "#fff3a8", null);
  });
  glint(c, hx - 2, hy - 12, 3, 0.45);
}

function trojan(c: Ctx, ox: number, f: number) {
  const bronze = (x0: number, y0: number, x1: number, y1: number) => lin(c, x0, y0, x1, y1, [[0, "#ffe2a0"], [0.35, "#c8922f"], [1, "#4a2e0c"]]);
  /* Wheels. */
  for (const wx of [ox + 38, ox + 94]) {
    ball(c, wx, 110, 14, rad(c, wx, 110, 14, [[0, "#6a4a22"], [1, "#2a1a08"]]), OUT, 3);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI + f * 0.4;
      line(c, [[wx - Math.cos(a) * 12, 110 - Math.sin(a) * 12], [wx + Math.cos(a) * 12, 110 + Math.sin(a) * 12]], "#c8922f", 2.5);
    }
    ball(c, wx, 110, 3, "#ffe2a0", OUT, 1.5);
  }
  rrect(c, ox + 18, 90, 96, 10, 3, bronze(0, 90, 0, 100), OUT, 2.5);
  /* Legs. */
  for (const [x, d] of [[44, -4], [58, 4], [80, -4], [94, 4]] as const) limb(c, [[ox + x, 66], [ox + x + d, 78], [ox + x, 90]], 7, "#7a5218", "#ffd98a");
  /* Tail, body, armour plates. */
  limb(c, [[ox + 100, 56], [ox + 114, 64], [ox + 116, 80]], 5, "#5a3a10", "#c8922f");
  smooth(c, [[ox + 36, 50], [ox + 70, 42], [ox + 104, 50], [ox + 104, 72], [ox + 70, 80], [ox + 38, 72]], bronze(ox + 30, 40, ox + 90, 82));
  for (const x of [52, 66, 80, 94]) line(c, [[ox + x, 46], [ox + x - 2, 76]], "rgba(60,36,8,.6)", 2);
  for (const x of [50, 64, 78, 92]) glint(c, ox + x, 52, 1.6, 0.7);
  /* The hatch: malware glow leaking out. */
  rrect(c, ox + 58, 66, 22, 10, 2, "#1a0a04", OUT, 2);
  glow(c, "#ff2d6f", 14, () => rrect(c, ox + 60, 68, 18, 6, 1, "#ff4f7e", null));
  /* Neck, head, mane. */
  shape(c, [[ox + 36, 58], [ox + 48, 50], [ox + 38, 22], [ox + 26, 24]], bronze(ox + 26, 22, ox + 48, 58));
  shape(c, [[ox + 8, 34], [ox + 22, 18], [ox + 40, 16], [ox + 44, 30], [ox + 30, 40], [ox + 12, 44]], bronze(ox + 8, 16, ox + 44, 44));
  shape(c, [[ox + 34, 18], [ox + 38, 6], [ox + 42, 18]], "#8a5a1a", OUT, 2);
  for (let i = 0; i < 5; i++) shape(c, [[ox + 42 + i * 2, 22 + i * 7], [ox + 52 + i * 2, 18 + i * 7], [ox + 46 + i * 2, 28 + i * 7]], "#3a2408", OUT, 1.5);
  glow(c, "#ff2d6f", 12, () => oval(c, ox + 24, 26, 4, 2.5, -0.3, "#ffb3c7", null));
  line(c, [[ox + 10, 38], [ox + 20, 40]], OUT, 2);
}

function spyware(c: Ctx, ox: number, f: number) {
  const cx = ox + 58;
  const cy = 44;
  /* Fins and antenna. */
  shape(c, [[cx + 6, cy - 22], [cx + 28, cy - 36], [cx + 22, cy - 18]], metal(c, cx, 28), OUT, 2.5);
  shape(c, [[cx + 6, cy + 22], [cx + 28, cy + 36], [cx + 22, cy + 18]], metal(c, cx, 28), OUT, 2.5);
  line(c, [[cx + 10, cy - 24], [cx + 18, cy - 40]], "#5a6680", 2.5);
  glow(c, "#ff2d6f", f ? 14 : 4, () => ball(c, cx + 18, cy - 41, 3, f ? "#ff8fb1" : "#7a1030", null));
  ball(c, cx, cy, 27, rad(c, cx, cy, 28, [[0, "#f4f7fc"], [0.35, "#9aa6bd"], [0.8, "#2a3346"], [1, "#0d121c"]], cx - 10, cy - 12));
  /* The lens: rings around a red iris that looks for you. */
  const lx = cx - 8 - (f ? 2 : 0);
  ball(c, lx, cy + 2, 16, "#05070c", OUT, 2.5);
  for (const [r, col] of [[14, "#3a0b18"], [11, "#a0163e"], [7, "#ff3d71"]] as const) ball(c, lx, cy + 2, r, col, null);
  glow(c, "#ff2d6f", 10, () => ball(c, lx - 1, cy + 2, 3.5, "#ffe0ea", null));
  c.strokeStyle = "rgba(255,255,255,.25)";
  c.lineWidth = 1;
  for (const r of [9, 12.5]) {
    c.beginPath();
    c.arc(lx, cy + 2, r, 0, Math.PI * 2);
    c.stroke();
  }
  glint(c, lx - 6, cy - 4, 2.5);
  glint(c, cx - 12, cy - 16, 5, 0.5);
}

function bat(c: Ctx, ox: number, f: number) {
  const cx = ox + 22;
  const cy = 22;
  const wing = (dir: 1 | -1) => {
    const up = f === 0;
    const pts: Pt[] = [[cx + dir * 6, cy - 2], [cx + dir * 20, up ? cy - 16 : cy + 2], [cx + dir * 16, up ? cy - 4 : cy + 10], [cx + dir * 12, up ? cy - 2 : cy + 12], [cx + dir * 6, cy + 4]];
    shape(c, pts, lin(c, cx, cy - 16, cx, cy + 12, [[0, "#ff9a3d"], [1, "#5a1a00"]]), OUT, 2);
  };
  wing(-1);
  wing(1);
  ball(c, cx, cy, 9, rad(c, cx, cy, 10, [[0, "#ffe0a8"], [0.5, "#ff7a1a"], [1, "#5a1e00"]], cx - 3, cy - 4), OUT, 2.5);
  glow(c, "#ffef8a", 8, () => {
    ball(c, cx - 3, cy, 1.8, "#fffbe0", null);
    ball(c, cx + 3, cy, 1.8, "#fffbe0", null);
  });
}

function zeroday(c: Ctx, ox: number, f: number) {
  const cx = ox + 56;
  const cy = 56;
  const pts: Pt[] = [[cx, 10], [cx + 36, cy], [cx, 102], [cx - 36, cy]];
  /* RGB split ghosts. */
  c.save();
  c.globalCompositeOperation = "lighter";
  shape(c, pts.map(([x, y]) => [x - 4, y] as Pt), "rgba(0,255,255,.35)", null);
  shape(c, pts.map(([x, y]) => [x + 4, y] as Pt), "rgba(255,0,200,.35)", null);
  c.restore();
  /* Facets. */
  shape(c, [[cx, 10], [cx - 36, cy], [cx, cy]], lin(c, cx - 36, 10, cx, cy, [[0, "#3a2a55"], [1, "#120a1e"]]), OUT, 2.5);
  shape(c, [[cx, 10], [cx + 36, cy], [cx, cy]], lin(c, cx, 10, cx + 36, cy, [[0, "#1e1430"], [1, "#07040c"]]), OUT, 2.5);
  shape(c, [[cx, 102], [cx - 36, cy], [cx, cy]], lin(c, cx - 36, cy, cx, 102, [[0, "#22163a"], [1, "#0a0612"]]), OUT, 2.5);
  shape(c, [[cx, 102], [cx + 36, cy], [cx, cy]], "#05030a", OUT, 2.5);
  /* Rim light on the edges. */
  glow(c, "#ff4fd8", 10, () => {
    line(c, [[cx - 36, cy], [cx, 10], [cx + 36, cy]], "rgba(255,120,230,.9)", 2);
    line(c, [[cx - 36, cy], [cx, 102], [cx + 36, cy]], "rgba(80,240,255,.8)", 2);
    line(c, [[cx, 10], [cx, 102]], "rgba(255,255,255,.35)", 1.5);
  });
  /* Cracks of light and the 0 core. */
  glow(c, "#ffffff", 12, () => {
    line(c, [[cx - 20, 34], [cx - 8, 46], [cx - 12, 58]], "rgba(220,240,255,.8)", 1.5);
    line(c, [[cx + 18, 70], [cx + 6, 64], [cx + 10, 82]], "rgba(255,200,250,.8)", 1.5);
    c.lineWidth = 4;
    c.strokeStyle = "#ffffff";
    c.beginPath();
    c.ellipse(cx, cy, 7, 11, 0, 0, Math.PI * 2);
    c.stroke();
  });
  glint(c, cx - 14, 28, 3, 0.7);
  /* Frame 1: the picture glitches (rows slide sideways). */
  if (f) {
    for (const [y, h, dx] of [[30, 6, 8], [58, 4, -10], [80, 5, 6]] as const) {
      const img = c.getImageData(ox, y, 112, h);
      c.clearRect(ox, y, 112, h);
      c.putImageData(img, ox + dx, y);
    }
  }
}

function spider(c: Ctx, ox: number, f: number) {
  const cx = ox + 60;
  const cy = 54;
  /* The tap line it hangs from. */
  line(c, [[cx + 4, 0], [cx + 4, cy - 12]], "#9aa6bd", 2);
  glow(c, "#ff2d6f", 6, () => line(c, [[cx + 4, 0], [cx + 4, cy - 12]], "rgba(255,61,113,.5)", 1));
  /* Legs: 4 a side. */
  for (let i = 0; i < 4; i++) {
    const s = (i + f) % 2 ? 4 : -4;
    const by = cy + 2 + i * 3;
    limb(c, [[cx - 8, by], [cx - 28 - i * 4, by - 16 + s], [cx - 40 - i * 3, by + 18 + s]], 3.5, "#2a3142", "#8a96ae");
    limb(c, [[cx + 8, by], [cx + 28 + i * 4, by - 16 - s], [cx + 40 + i * 3, by + 18 - s]], 3.5, "#2a3142", "#8a96ae");
  }
  /* Ear dish on its back. */
  oval(c, cx + 10, cy - 22, 16, 8, -0.4, lin(c, cx - 6, cy - 30, cx + 26, cy - 14, [[0, "#c8d2e6"], [1, "#2a3346"]]), OUT, 2.5);
  line(c, [[cx + 10, cy - 22], [cx + 18, cy - 34]], "#c8d2e6", 2);
  glow(c, "#ff2d6f", 8, () => ball(c, cx + 18, cy - 35, 2.5, "#ff8fb1", null));
  oval(c, cx, cy, 22, 15, 0, rad(c, cx, cy, 22, [[0, "#9aa6bd"], [0.5, "#3a4458"], [1, "#0d121c"]], cx - 6, cy - 8));
  ball(c, cx - 22, cy + 4, 11, rad(c, cx - 22, cy + 4, 11, [[0, "#6a768e"], [1, "#151a26"]], cx - 25, cy), OUT, 2.5);
  glow(c, "#ff2d6f", 10, () => {
    for (const [dx, dy] of [[-28, 2], [-24, -2], [-23, 7]] as const) ball(c, cx + dx, cy + dy, 2.2, "#ffd3e2", null);
  });
  /* The probe it listens with. */
  line(c, [[cx - 30, cy + 10], [cx - 44, cy + 18]], "#c8d2e6", 2.5);
  glint(c, cx - 4, cy - 8, 3, 0.5);
}


/* ─────────────────────────── the commandos (players) ─────────────────────────── */

type Commando = { pants: string; pantsDark: string; vest: string; vestDark: string; band: string; skin: string; skinDark: string };
const P1: Commando = { pants: "#3a6aa8", pantsDark: "#16294a", vest: "#4a5a52", vestDark: "#1a221e", band: "#00f5a0", skin: "#e0a27a", skinDark: "#8a5638" };
const P2: Commando = { pants: "#a83a4e", pantsDark: "#4a1622", vest: "#5a544a", vestDark: "#221e1a", band: "#ff9a3d", skin: "#d79870", skinDark: "#7e4a30" };

/* Drawn facing left (like the enemies), then mirrored so heroes face right. */
function commando(c: Ctx, ox: number, frame: string, k: Commando) {
  c.save();
  c.translate(ox * 2 + 96, 0);
  c.scale(-1, 1);
  const hx = ox + 48;
  if (frame === "jump") {
    /* Contra somersault: a tucked ball (the scene spins it). */
    const cy = 80;
    ball(c, hx, cy, 24, rad(c, hx, cy, 24, [[0, k.pants], [1, k.pantsDark]], hx - 8, cy - 8));
    limb(c, [[hx - 6, cy + 4], [hx - 18, cy - 8], [hx - 10, cy - 18]], 10, k.pants, "#9ac0ff");
    ball(c, hx + 8, cy - 14, 11, rad(c, hx + 8, cy - 14, 11, [[0, k.skin], [1, k.skinDark]]));
    glow(c, k.band, 10, () => line(c, [[hx - 2, cy - 18], [hx + 18, cy - 20]], k.band, 4));
    limb(c, [[hx + 14, cy + 6], [hx + 2, cy + 14]], 8, k.skin, "#ffd8bc");
    c.restore();
    return;
  }
  if (frame === "prone") {
    const y = 112;
    limb(c, [[hx + 6, y], [hx + 40, y + 2]], 12, k.pants, "#9ac0ff");
    boot(c, hx + 44, y + 4, { light: "#555", mid: "#3a3a3a", dark: "#111", accent: "", skin: "" });
    rrect(c, hx - 22, y - 10, 30, 20, 6, lin(c, 0, y - 10, 0, y + 10, [[0, k.vest], [1, k.vestDark]]));
    ball(c, hx - 30, y - 4, 11, rad(c, hx - 30, y - 4, 11, [[0, k.skin], [1, k.skinDark]], hx - 34, y - 8));
    glow(c, k.band, 10, () => line(c, [[hx - 40, y - 8], [hx - 20, y - 10]], k.band, 4));
    limb(c, [[hx - 18, y + 2], [hx - 40, y + 8]], 8, k.skin, "#ffd8bc");
    c.restore();
    return;
  }
  const f = frame === "stand" ? -1 : Number(frame.slice(3));
  const bob = f % 2 ? -2 : 0;
  const hy = 74 + bob;
  const pose: [Pt, Pt, Pt, Pt] = f < 0 ? [[-6, 24], [-10, 50], [6, 24], [10, 50]] : RUN[f];
  const [fk, ff, bk, bf] = pose;
  const shoe = { light: "#666", mid: "#3a3a3a", dark: "#111", accent: "", skin: "" };
  limb(c, [[hx + 4, hy], [hx + 4 + bk[0], hy + bk[1]], [hx + 4 + bf[0], hy + bf[1]]], 11, k.pantsDark, k.pants);
  boot(c, hx + 4 + bf[0], hy + bf[1], shoe);
  /* Back arm reaches for the gun (the gun is its own sprite). */
  limb(c, [[hx + 8, hy - 30], [hx + 2, hy - 16], [hx - 14, hy - 16]], 8, k.skinDark, k.skin);
  /* Torso: a bare-armed commando in a vest with ammo straps. */
  shape(c, [[hx - 14, hy - 34], [hx + 14, hy - 34], [hx + 12, hy + 2], [hx - 10, hy + 2]], lin(c, hx - 14, hy - 34, hx + 14, hy + 2, [[0, k.skin], [0.5, k.skinDark], [1, "#4a2a18"]]));
  shape(c, [[hx - 12, hy - 30], [hx + 12, hy - 30], [hx + 10, hy - 2], [hx - 8, hy - 2]], lin(c, hx - 12, hy - 30, hx + 12, hy, [[0, k.vest], [1, k.vestDark]]), OUT, 2.5);
  line(c, [[hx - 10, hy - 30], [hx + 8, hy - 6]], "#2a2418", 4);
  for (let i = 0; i < 4; i++) rrect(c, hx - 8 + i * 4.5, hy - 26 + i * 6, 4, 6, 1, "#c8a24a", OUT, 1);
  rrect(c, hx - 11, hy - 4, 24, 7, 2, "#2a2418", OUT, 2);
  rrect(c, hx - 2, hy - 4, 6, 7, 1, "#c8a24a", null);
  limb(c, [[hx - 2, hy], [hx - 2 + fk[0], hy + fk[1]], [hx - 2 + ff[0], hy + ff[1]]], 12, k.pants, "#9ac0ff");
  boot(c, hx - 2 + ff[0], hy + ff[1], shoe);
  /* Front arm. */
  limb(c, [[hx - 8, hy - 30], [hx - 18, hy - 16], [hx - 28, hy - 18]], 9, k.skin, "#ffd8bc");
  /* Head: hair, headband, jaw. */
  ball(c, hx - 2, hy - 48, 13, rad(c, hx - 2, hy - 48, 14, [[0, k.skin], [1, k.skinDark]], hx - 8, hy - 52));
  shape(c, [[hx - 14, hy - 54], [hx - 4, hy - 64], [hx + 12, hy - 60], [hx + 12, hy - 46], [hx + 4, hy - 52]], "#2a1a10", OUT, 2);
  glow(c, k.band, 12, () => {
    line(c, [[hx - 15, hy - 52], [hx + 12, hy - 54]], k.band, 4.5);
    line(c, [[hx + 12, hy - 54], [hx + 24, hy - 50 + (f % 2 ? 4 : 0)]], k.band, 3);
  });
  ball(c, hx - 10, hy - 47, 1.8, "#1a0a04", null);
  glint(c, hx - 6, hy - 55, 2, 0.5);
  c.restore();
}

function heroGun(c: Ctx) {
  /* Light metal so the scene's tint shows the defense colour. */
  rrect(c, 2, 7, 52, 10, 3, lin(c, 0, 7, 0, 17, [[0, "#ffffff"], [0.5, "#c8d0dc"], [1, "#6a7486"]]), OUT, 2.5);
  rrect(c, 14, 14, 9, 9, 2, "#9aa4b4", OUT, 2);
  rrect(c, 52, 9, 14, 6, 2, "#e8eef8", OUT, 2);
  line(c, [[6, 10], [48, 10]], "rgba(255,255,255,.9)", 1.5);
  glow(c, "#ffffff", 8, () => ball(c, 64, 12, 2.5, "#ffffff", null));
}

/* Contra power-up: a winged falcon badge with the letter. */
function badge(c: Ctx, text: string, col: string) {
  for (const d of [-1, 1] as const) {
    shape(c, [[40 + d * 12, 24], [40 + d * 38, 10], [40 + d * 34, 22], [40 + d * 38, 28], [40 + d * 30, 34], [40 + d * 14, 40]], lin(c, 0, 10, 0, 40, [[0, "#ffe9a8"], [0.5, "#d0a040"], [1, "#6a4a10"]]), OUT, 2.5);
  }
  ball(c, 40, 30, 18, rad(c, 40, 30, 18, [[0, "#3a4458"], [1, "#0d121c"]], 34, 24), OUT, 3);
  glow(c, col, 12, () => {
    c.fillStyle = col;
    c.font = `900 ${text.length > 1 ? 15 : 24}px Inter, Arial, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 40, 31);
  });
  glint(c, 32, 20, 3, 0.6);
}

/* ─────────────────────────── machines and effects ─────────────────────────── */

function pod(c: Ctx, trojan: boolean) {
  const cx = 52;
  const cy = 28;
  shape(c, [[cx - 30, cy - 4], [cx - 50, cy - 18], [cx - 44, cy + 2]], metal(c, cx - 50, 20), OUT, 2.5);
  shape(c, [[cx + 30, cy - 4], [cx + 50, cy - 18], [cx + 44, cy + 2]], metal(c, cx + 30, 20), OUT, 2.5);
  oval(c, cx, cy, 34, 16, 0, lin(c, 0, cy - 16, 0, cy + 16, [[0, "#e8eef8"], [0.4, "#8894ac"], [1, "#1a2030"]]));
  line(c, [[cx - 30, cy + 2], [cx + 30, cy + 2]], "rgba(10,14,24,.6)", 2);
  oval(c, cx, cy - 2, 12, 8, 0, "#2a0610", OUT, 2);
  glow(c, "#ff3d71", 12, () => oval(c, cx, cy - 2, 9, 5.5, 0, rad(c, cx, cy - 2, 9, [[0, "#ffe0ea"], [1, "#ff3d71"]]), null));
  if (trojan) shape(c, [[cx - 4, cy + 2], [cx - 3, cy - 5], [cx + 3, cy - 6], [cx + 5, cy - 3], [cx + 1, cy - 3], [cx + 1, cy + 2]], "#4a0a1a", null);
  glint(c, cx - 14, cy - 9, 3, 0.8);
}

function fire(c: Ctx, ox: number, f: number) {
  const cx = ox + 48;
  const cy = 48;
  const blobs: [number, number, number][] = [[0, 0, 1], [-14, -8, 0.7], [12, -10, 0.65], [-8, 12, 0.6], [14, 8, 0.6]];
  const size = [14, 30, 38, 42][f];
  const col: [number, string][][] = [
    [[0, "#ffffff"], [0.5, "#fff4b0"], [1, "rgba(255,180,60,0)"]],
    [[0, "#fff8d0"], [0.35, "#ffd04d"], [0.7, "#ff7a1a"], [1, "rgba(200,40,0,0)"]],
    [[0, "#ffd04d"], [0.3, "#ff7a1a"], [0.65, "#b02a08"], [1, "rgba(40,20,20,0)"]],
    [[0, "rgba(90,80,90,.8)"], [0.6, "rgba(50,45,55,.5)"], [1, "rgba(20,20,25,0)"]],
  ];
  for (const [dx, dy, s] of blobs) {
    const r = size * s;
    ball(c, cx + dx * (f + 1) * 0.5, cy + dy * (f + 1) * 0.5, r, rad(c, cx + dx * (f + 1) * 0.5, cy + dy * (f + 1) * 0.5, r, col[f]), null);
  }
}

export const HERO_FRAMES = ["stand", "run0", "run1", "run2", "run3", "jump", "prone"] as const;

export function makeEnemyTextures(scene: Phaser.Scene) {
  for (const [key, kit] of [["p1", P1], ["p2", P2]] as const) {
    canvasTexture(scene, `ns-${key}`, 96 * HERO_FRAMES.length, 128, (c) => HERO_FRAMES.forEach((f, i) => commando(c, i * 96, f, kit)),
      HERO_FRAMES.map((f, i) => ({ name: `${key}-${f}`, x: i * 96, y: 0, w: 96, h: 128 })));
    canvasTexture(scene, `ns-gun-${key}`, 68, 24, (c) => heroGun(c));
  }
  for (const [k, col] of [["R", "#ffb84d"], ["S", "#00d9ff"], ["B", "#c58bff"], ["1UP", "#00f5a0"]] as const) {
    canvasTexture(scene, `ns-item-${k}`, 80, 60, (c) => badge(c, k, col));
  }
  canvasTexture(scene, "ns-grunt", 96 * 4, 128, (c) => [0, 1, 2, 3].forEach((f) => soldier(c, f * 96, f, GRUNT, false)), frames("grunt", 4, 96, 128));
  canvasTexture(scene, "ns-hacker", 96 * 4, 128, (c) => [0, 1, 2, 3].forEach((f) => soldier(c, f * 96, f, HACKER, true)), frames("hacker", 4, 96, 128));
  canvasTexture(scene, "ns-virus", 112 * 4, 112, (c) => [0, 1, 2, 3].forEach((f) => virus(c, f * 112, f)), frames("virus", 4, 112, 112));
  canvasTexture(scene, "ns-worm", 144 * 2, 76, (c) => [0, 1].forEach((f) => worm(c, f * 144, f)), frames("worm", 2, 144, 76));
  canvasTexture(scene, "ns-trojan", 128 * 2, 128, (c) => [0, 1].forEach((f) => trojan(c, f * 128, f)), frames("trojan", 2, 128, 128));
  canvasTexture(scene, "ns-spyware", 112 * 2, 88, (c) => [0, 1].forEach((f) => spyware(c, f * 112, f)), frames("spyware", 2, 112, 88));
  canvasTexture(scene, "ns-dos", 44 * 2, 40, (c) => [0, 1].forEach((f) => bat(c, f * 44, f)), frames("dos", 2, 44, 40));
  canvasTexture(scene, "ns-zeroday", 112 * 2, 112, (c) => [0, 1].forEach((f) => zeroday(c, f * 112, f)), frames("zeroday", 2, 112, 112));
  canvasTexture(scene, "ns-eaves", 120 * 2, 100, (c) => [0, 1].forEach((f) => spider(c, f * 120, f)), frames("eaves", 2, 120, 100));
  canvasTexture(scene, "ns-pod", 104, 56, (c) => pod(c, false));
  canvasTexture(scene, "ns-pod-trojan", 104, 56, (c) => pod(c, true));
  canvasTexture(scene, "ns-fire", 96 * 4, 96, (c) => [0, 1, 2, 3].forEach((f) => fire(c, f * 96, f)), frames("fire", 4, 96, 96));

  /* Wall turret: armoured hexagon with a red sensor; the barrel turns. */
  canvasTexture(scene, "ns-turret", 88, 88, (c) => {
    const hex: Pt[] = Array.from({ length: 6 }, (_, i) => [44 + Math.cos((i / 6) * Math.PI * 2) * 38, 44 + Math.sin((i / 6) * Math.PI * 2) * 38]);
    shape(c, hex, lin(c, 6, 6, 82, 82, [[0, "#8a96ae"], [0.4, "#3a4458"], [1, "#0d121c"]]), OUT, 3);
    for (const [x, y] of hex) ball(c, 44 + (x - 44) * 0.8, 44 + (y - 44) * 0.8, 2.5, "#c8d2e6", OUT, 1);
    ball(c, 44, 44, 20, rad(c, 44, 44, 20, [[0, "#3a4458"], [1, "#0d121c"]]), OUT, 3);
    glow(c, "#ff2d6f", 14, () => ball(c, 44, 44, 8, rad(c, 44, 44, 8, [[0, "#ffe0ea"], [0.5, "#ff3d71"], [1, "#6a0a26"]]), null));
    glint(c, 30, 26, 4, 0.5);
  });
  canvasTexture(scene, "ns-barrel", 64, 22, (c) => {
    rrect(c, 4, 5, 50, 12, 3, lin(c, 0, 5, 0, 17, [[0, "#c8d2e6"], [0.4, "#5a6680"], [1, "#151a26"]]), OUT, 2.5);
    rrect(c, 50, 2, 12, 18, 3, lin(c, 0, 2, 0, 20, [[0, "#8a96ae"], [1, "#151a26"]]), OUT, 2.5);
    glow(c, "#ff2d6f", 8, () => ball(c, 60, 11, 2.5, "#ff8fb1", null));
  });

  /* The botnet gate boss: a fortress wall (1×), and its core (2×). */
  canvasTexture(scene, "ns-gate", 260, 380, (c) => {
    shape(c, [[14, 30], [246, 6], [250, 380], [10, 380]], lin(c, 0, 0, 260, 0, [[0, "#4a5470"], [0.3, "#232a3c"], [1, "#0a0d16"]]), OUT, 3);
    /* Armour panels with rivets and warning stripes. */
    for (let r = 0; r < 6; r++) {
      for (let k = 0; k < 2; k++) {
        const x = 26 + k * 110;
        const y = 46 + r * 54;
        rrect(c, x, y, 98, 44, 4, lin(c, x, y, x + 98, y + 44, [[0, "#3a4458"], [1, "#12161f"]]), OUT, 2);
        for (const [rx, ry] of [[6, 6], [92, 6], [6, 38], [92, 38]]) ball(c, x + rx, y + ry, 2.2, "#8a96ae", OUT, 1);
        if ((r + k) % 3 === 0) {
          c.save();
          c.beginPath();
          c.rect(x + 12, y + 30, 74, 8);
          c.clip();
          for (let s = -2; s < 12; s++) shape(c, [[x + 12 + s * 10, y + 38], [x + 17 + s * 10, y + 30], [x + 22 + s * 10, y + 30], [x + 17 + s * 10, y + 38]], "#ffb84d", null);
          c.restore();
        } else {
          glow(c, "#ff2d6f", 8, () => {
            for (let s = 0; s < 4; s++) ball(c, x + 18 + s * 18, y + 22, 3, s % 2 ? "#ff3d71" : "#6a0a26", null);
          });
        }
      }
    }
    /* Pipes. */
    for (const x of [18, 242]) limb(c, [[x, 20], [x, 380]], 8, "#2a3142", "#8a96ae");
    limb(c, [[20, 200], [60, 200], [60, 240]], 6, "#2a3142", "#8a96ae");
    glint(c, 40, 50, 6, 0.25);
  });
  canvasTexture(scene, "ns-core", 160, 160, (c) => {
    const hex: Pt[] = Array.from({ length: 6 }, (_, i) => [80 + Math.cos((i / 6) * Math.PI * 2 + Math.PI / 6) * 70, 80 + Math.sin((i / 6) * Math.PI * 2 + Math.PI / 6) * 70]);
    shape(c, hex, lin(c, 10, 10, 150, 150, [[0, "#8a96ae"], [0.4, "#3a4458"], [1, "#0d121c"]]), OUT, 4);
    ball(c, 80, 80, 46, "#05070c", OUT, 3);
    glow(c, "#ff2d6f", 26, () => ball(c, 80, 80, 38, rad(c, 80, 80, 38, [[0, "#ffe9a8"], [0.25, "#ff7a1a"], [0.6, "#ff2d6f"], [1, "#4a0414"]], 70, 70), null));
    oval(c, 80, 80, 6, 22, 0, "#1a0006", null);
    glint(c, 64, 62, 6, 0.8);
    for (const [x, y] of hex) ball(c, 80 + (x - 80) * 0.82, 80 + (y - 80) * 0.82, 4, "#c8d2e6", OUT, 1.5);
  });
}
