import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, OUT, oval, rad, rrect, shape, type Ctx, type Pt } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   BIT BLASTER ART: painted at 2× (shown at scale 0.5)

   A classic fighter, insect-like aliens with flapping wings (two kinds
   in formation, one diving drone), a two-layer starfield and starburst
   explosions.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;

const frames = (prefix: string, n: number, w: number, h: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}-${i}`, x: i * w, y: 0, w, h }));

function ship(c: Ctx) {
  const cx = 48;
  /* Wings. */
  for (const d of [-1, 1] as const) {
    shape(c, [[cx + d * 8, 50], [cx + d * 40, 70], [cx + d * 42, 84], [cx + d * 26, 82], [cx + d * 10, 74]], lin(c, cx, 50, cx + d * 42, 84, [[0, "#ffffff"], [0.6, "#c8d2e6"], [1, "#6a768e"]]));
    rrect(c, cx + d * 38 - 4, 58, 8, 28, 3, lin(c, 0, 58, 0, 86, [[0, "#ff6f8a"], [1, "#a01030"]]), OUT, 2);
    line(c, [[cx + d * 14, 70], [cx + d * 34, 78]], "#ff4d6a", 3);
  }
  /* Body + nose. */
  shape(c, [[cx, 6], [cx + 12, 40], [cx + 12, 82], [cx, 90], [cx - 12, 82], [cx - 12, 40]], lin(c, cx - 12, 0, cx + 12, 0, [[0, "#ffffff"], [0.5, "#e0e6f0"], [1, "#8a96ae"]]));
  rrect(c, cx - 3, 0, 6, 16, 2, "#c8d2e6", OUT, 2);
  /* Cockpit. */
  oval(c, cx, 44, 7, 13, 0, rad(c, cx, 40, 12, [[0, "#bfe8ff"], [0.5, "#2d8cff"], [1, "#0a2a6a"]], cx - 3, 38), OUT, 2);
  glint(c, cx - 2, 38, 2.5, 0.9);
  /* Engine glow. */
  glow(c, "#2fd6ff", 14, () => oval(c, cx, 92, 6, 4, 0, "#bff6ff", null));
}

function bee(c: Ctx, ox: number, f: number) {
  const cx = ox + 40;
  const up = f === 0;
  /* Wings. */
  for (const d of [-1, 1] as const) {
    const pts: Pt[] = up
      ? [[cx + d * 8, 26], [cx + d * 34, 8], [cx + d * 38, 24], [cx + d * 14, 36]]
      : [[cx + d * 8, 30], [cx + d * 36, 32], [cx + d * 30, 46], [cx + d * 12, 40]];
    shape(c, pts, lin(c, cx, 8, cx + d * 38, 46, [[0, "rgba(220,240,255,.95)"], [1, "rgba(120,170,255,.6)"]]), OUT, 2);
  }
  /* Striped body. */
  oval(c, cx, 38, 13, 20, 0, lin(c, 0, 18, 0, 58, [[0, "#ffe07a"], [1, "#b07a10"]]));
  for (const y of [32, 42, 50]) line(c, [[cx - 11, y], [cx + 11, y]], "#1a2a6a", 4);
  /* Head + eyes + feelers. */
  ball(c, cx, 18, 10, rad(c, cx, 18, 10, [[0, "#6a9aff"], [1, "#1a2a6a"]], cx - 3, 14));
  for (const d of [-1, 1]) {
    ball(c, cx + d * 4, 18, 3, "#ffffff", OUT, 1.2);
    ball(c, cx + d * 4, 19, 1.4, "#ff3d71", null);
    line(c, [[cx + d * 4, 9], [cx + d * 10, 1]], "#1a2a6a", 2);
    ball(c, cx + d * 10, 1.5, 2, "#ffe07a", null);
  }
  glint(c, cx - 5, 30, 3, 0.5);
}

function moth(c: Ctx, ox: number, f: number) {
  const cx = ox + 40;
  const open = f === 0;
  for (const d of [-1, 1] as const) {
    const w = open ? 36 : 26;
    shape(c, [[cx + d * 6, 20], [cx + d * w, 6], [cx + d * (w + 2), 26], [cx + d * (w - 6), 34], [cx + d * 6, 30]], lin(c, cx, 6, cx + d * w, 34, [[0, "#ff8fb1"], [0.6, "#d0244f"], [1, "#5a0820"]]));
    shape(c, [[cx + d * 6, 32], [cx + d * (w - 8), 38], [cx + d * (w - 12), 52], [cx + d * 6, 44]], lin(c, cx, 32, cx + d * w, 52, [[0, "#9fd0ff"], [1, "#1a4a9a"]]));
    ball(c, cx + d * (w - 12), 18, 4, "#ffe07a", OUT, 1.5);
  }
  oval(c, cx, 34, 8, 20, 0, lin(c, cx - 8, 0, cx + 8, 0, [[0, "#ffffff"], [1, "#8a96ae"]]));
  ball(c, cx, 14, 8, rad(c, cx, 14, 8, [[0, "#ff8fb1"], [1, "#7a0a2a"]], cx - 2, 11));
  for (const d of [-1, 1]) {
    ball(c, cx + d * 3.5, 14, 2.4, "#ffffff", OUT, 1);
    line(c, [[cx + d * 3, 6], [cx + d * 12, 0]], "#5a0820", 2);
  }
  glint(c, cx - 3, 26, 2.5, 0.6);
}

function drone(c: Ctx, ox: number, f: number) {
  const cx = ox + 32;
  for (const d of [-1, 1] as const) {
    shape(c, [[cx + d * 8, 22], [cx + d * 28, f ? 10 : 18], [cx + d * 30, 32], [cx + d * 10, 34]], lin(c, cx, 10, cx + d * 30, 34, [[0, "#a8ffd0"], [1, "#0a6a3a"]]), OUT, 2);
  }
  ball(c, cx, 28, 13, rad(c, cx, 28, 14, [[0, "#d0ffe8"], [0.5, "#3ddc84"], [1, "#0a4a2a"]], cx - 4, 22));
  ball(c, cx, 30, 5, "#05070c", OUT, 1.5);
  glow(c, "#ff3d71", 10, () => ball(c, cx, 30, 2.5, "#ff8fb1", null));
  for (const d of [-1, 1]) line(c, [[cx + d * 6, 40], [cx + d * 8, 50]], "#0a4a2a", 3);
}

function burst(c: Ctx, ox: number, f: number) {
  const cx = ox + 48;
  const cy = 48;
  const r = [12, 26, 36, 42][f];
  const a = [1, 0.9, 0.6, 0.25][f];
  glow(c, "#ffb84d", 16, () => {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + f * 0.2;
      const len = r * (i % 2 ? 0.6 : 1);
      line(c, [[cx + Math.cos(ang) * len * 0.3, cy + Math.sin(ang) * len * 0.3], [cx + Math.cos(ang) * len, cy + Math.sin(ang) * len]], `rgba(255,${180 + (i % 3) * 25},80,${a})`, 4 - f * 0.6);
    }
    ball(c, cx, cy, Math.max(3, r * 0.35), `rgba(255,255,220,${a})`, null);
  });
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "bb-ship", 96, 96, (c) => ship(c));
  canvasTexture(scene, "bb-bee", 160, 64, (c) => [0, 1].forEach((f) => bee(c, f * 80, f)), frames("bee", 2, 80, 64));
  canvasTexture(scene, "bb-moth", 160, 64, (c) => [0, 1].forEach((f) => moth(c, f * 80, f)), frames("moth", 2, 80, 64));
  canvasTexture(scene, "bb-drone", 128, 60, (c) => [0, 1].forEach((f) => drone(c, f * 64, f)), frames("drone", 2, 64, 60));
  canvasTexture(scene, "bb-burst", 384, 96, (c) => [0, 1, 2, 3].forEach((f) => burst(c, f * 96, f)), frames("burst", 4, 96, 96));
  canvasTexture(scene, "bb-shot", 10, 30, (c) => glow(c, "#bff6ff", 8, () => rrect(c, 2, 2, 6, 26, 3, lin(c, 0, 2, 0, 28, [[0, "#ffffff"], [1, "#2fd6ff"]]), null)));
  canvasTexture(scene, "bb-eshot", 16, 24, (c) => glow(c, "#ff3d71", 8, () => {
    oval(c, 8, 12, 4, 9, 0, lin(c, 0, 3, 0, 21, [[0, "#ffffff"], [1, "#ff3d71"]]), OUT, 1.5);
  }));
  canvasTexture(scene, "bb-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
  /* Two layers of stars (they tile, and scroll at different speeds). */
  for (const [key, n, big] of [["bb-stars-a", 90, false], ["bb-stars-b", 40, true]] as const) {
    canvasTexture(scene, key, 512, 512, (c) => {
      let s = big ? 99 : 7;
      const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
      for (let i = 0; i < n; i++) {
        const x = r() * 512;
        const y = r() * 512;
        const col = ["#ffffff", "#9fd0ff", "#ffd0a0", "#ff9ad0"][Math.floor(r() * 4)];
        if (big) glow(c, col, 6, () => ball(c, x, y, 1.6 + r(), col, null));
        else ball(c, x, y, 0.6 + r() * 0.8, col, null);
      }
    });
  }
  /* A planet low on the horizon. */
  canvasTexture(scene, "bb-planet", 400, 400, (c) => {
    ball(c, 200, 200, 190, rad(c, 200, 200, 190, [[0, "#3a2a7a"], [0.7, "#1a1040"], [1, "#0a0820"]], 150, 140), null);
    glow(c, "#6a5aff", 30, () => {
      c.lineWidth = 6;
      c.strokeStyle = "rgba(140,120,255,.5)";
      c.beginPath();
      c.arc(200, 200, 186, Math.PI * 1.05, Math.PI * 1.75);
      c.stroke();
    });
  });
}
