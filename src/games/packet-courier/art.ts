import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   PACKET COURIER ART: a little town seen from above, painted at 2×.

   The whole ground (grass, a ring road with sidewalks and lane
   markings, a park, trees, the highway out of town) is one painted
   texture. Houses (top-down roofs in different colours, chimneys,
   porches), the depot, the post office, the delivery van, traffic
   cars, a parcel and the megaphone are separate.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const WORLD_W = 1280;
export const WORLD_H = 760;

/* The road loop (world coordinates). */
export const ROAD = { top: 250, bottom: 560, left: 110, right: 1050, w: 72 };

function tree(c: Ctx, x: number, y: number, r: number) {
  oval(c, x + r * 0.25, y + r * 0.35, r, r * 0.6, 0, "rgba(0,0,0,.28)", null);
  ball(c, x, y, r, rad(c, x, y, r, [[0, "#7ee07a"], [0.6, "#2f9a4a"], [1, "#165a2a"]], x - r / 3, y - r / 3), OUT, 3);
  ball(c, x - r * 0.35, y - r * 0.2, r * 0.45, "rgba(160,255,150,.25)", null);
}

function ground(c: Ctx) {
  const S = 2;
  const W = WORLD_W * S;
  const H = WORLD_H * S;
  rrect(c, 0, 0, W, H, 0, lin(c, 0, 0, W, H, [[0, "#4f9a4a"], [1, "#3c7d3a"]]), null);
  /* Grass texture. */
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 4000; i++) {
    c.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.06)";
    c.fillRect(rnd() * W, rnd() * H, 3, 3);
  }
  const R = ROAD;
  const road = (x: number, y: number, w: number, h: number) => {
    rrect(c, (x - 10) * S, (y - 10) * S, (w + 20) * S, (h + 20) * S, 6, "#c8c2b4", null); // sidewalk
    rrect(c, x * S, y * S, w * S, h * S, 0, "#3a3e48", null);
  };
  /* Ring road + the highway out east, under the post office. */
  road(R.left - R.w / 2, R.top - R.w / 2, R.right - R.left + R.w, R.w);
  road(R.left - R.w / 2, R.bottom - R.w / 2, R.right - R.left + R.w, R.w);
  road(R.left - R.w / 2, R.top - R.w / 2, R.w, R.bottom - R.top + R.w);
  road(R.right - R.w / 2, R.top - R.w / 2, R.w, R.bottom - R.top + R.w);
  road(R.right, 405 - R.w / 2, WORLD_W - R.right, R.w);
  /* Asphalt noise and lane markings. */
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    c.fillStyle = "rgba(255,255,255,.04)";
    c.fillRect(x, y, 2, 2);
  }
  c.strokeStyle = "#f4e27a";
  c.lineWidth = 4;
  c.setLineDash([26, 22]);
  const dash = (x0: number, y0: number, x1: number, y1: number) => {
    c.beginPath();
    c.moveTo(x0 * S, y0 * S);
    c.lineTo(x1 * S, y1 * S);
    c.stroke();
  };
  dash(R.left + R.w / 2, R.top, R.right - R.w / 2, R.top);
  dash(R.left + R.w / 2, R.bottom, R.right - R.w / 2, R.bottom);
  dash(R.left, R.top + R.w / 2, R.left, R.bottom - R.w / 2);
  dash(R.right, R.top + R.w / 2, R.right, R.bottom - R.w / 2);
  dash(R.right + R.w / 2, 405, WORLD_W, 405);
  c.setLineDash([]);
  /* Crosswalks at the corners. */
  for (const [x, y] of [[R.left, R.top], [R.right, R.top], [R.left, R.bottom], [R.right, R.bottom]]) {
    for (let k = -3; k <= 3; k++) rrect(c, (x + k * 9 - 3) * S, (y + R.w / 2 + 4) * S, 6 * S, 14 * S, 2, "rgba(255,255,255,.75)", null);
  }
  /* The park in the middle block. */
  rrect(c, 230 * S, 310 * S, 260 * S, 190 * S, 30, lin(c, 0, 310 * S, 0, 500 * S, [[0, "#6fc06a"], [1, "#4c9a48"]]), "#2f6a2c", 4);
  c.strokeStyle = "#d8cfa8";
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(240 * S, 470 * S);
  c.quadraticCurveTo(360 * S, 330 * S, 480 * S, 420 * S);
  c.stroke();
  rrect(c, 690 * S, 310 * S, 280 * S, 190 * S, 30, lin(c, 0, 310 * S, 0, 500 * S, [[0, "#6fc06a"], [1, "#4c9a48"]]), "#2f6a2c", 4);
  ball(c, 830 * S, 405 * S, 44 * S, rad(c, 830 * S, 405 * S, 44 * S, [[0, "#9ff0ff"], [1, "#2f7ab8"]]), OUT, 4); // pond
  for (const [x, y, r] of [[270, 340, 16], [450, 350, 14], [300, 470, 15], [720, 340, 15], [940, 470, 16], [930, 340, 13], [60, 120, 18], [60, 680, 17], [1220, 120, 18], [1240, 690, 16], [40, 400, 15]]) tree(c, x * S, y * S, r * S);
  /* "To other networks" sign at the end of the highway. */
  rrect(c, 1190 * S, 448 * S, 84 * S, 26 * S, 4, "#1f6a3a", "#ffffff", 3);
  c.fillStyle = "#ffffff";
  c.font = `900 ${11 * S}px Inter, Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("OTHER TOWNS →", 1232 * S, 461 * S);
}

const ROOFS: [string, string][] = [["#e86a5a", "#8a2a20"], ["#5a8ae8", "#1f3a8a"], ["#e8b85a", "#8a5a10"], ["#9a6ae8", "#4a2a8a"], ["#5ac8a8", "#1f6a5a"], ["#e87aa8", "#8a2a5a"]];

/** A house seen from above: 120×110 at 2× (60×55 in the world), porch facing down (or up). */
function house(c: Ctx, k: number) {
  const [l, d] = ROOFS[k % ROOFS.length];
  oval(c, 64, 104, 54, 8, 0, "rgba(0,0,0,.3)", null);
  rrect(c, 8, 10, 104, 84, 8, lin(c, 0, 10, 0, 94, [[0, "#f4ecd8"], [1, "#c8b89a"]]), OUT, 3);
  /* Roof: two slopes and a ridge. */
  shape(c, [[4, 6], [116, 6], [116, 52], [4, 52]], lin(c, 0, 6, 0, 52, [[0, l], [1, d]]), OUT, 3);
  shape(c, [[4, 52], [116, 52], [116, 78], [4, 78]], lin(c, 0, 52, 0, 78, [[0, d], [1, "#2a1410"]]), OUT, 3);
  line(c, [[4, 52], [116, 52]], rgba("#ffffff", 0.35), 3);
  for (let i = 0; i < 6; i++) line(c, [[12 + i * 18, 10], [12 + i * 18, 50]], "rgba(0,0,0,.15)", 2);
  rrect(c, 86, 14, 14, 18, 2, "#8a5a3a", OUT, 2);
  /* Porch and door. */
  rrect(c, 44, 78, 32, 22, 3, "#a87a4a", OUT, 2.5);
  rrect(c, 52, 80, 16, 16, 2, "#5a3a1a", OUT, 2);
  ball(c, 64, 100, 5, "#ffd23d", OUT, 1.5); // porch light
  glint(c, 16, 14, 5, 0.5);
}

function depot(c: Ctx) {
  oval(c, 80, 128, 74, 10, 0, "rgba(0,0,0,.3)", null);
  rrect(c, 6, 10, 148, 112, 10, lin(c, 0, 10, 0, 122, [[0, "#3ddc84"], [1, "#1a6a3a"]]), OUT, 4);
  rrect(c, 20, 20, 120, 60, 6, lin(c, 0, 20, 0, 80, [[0, "#2a3346"], [1, "#141c2c"]]), OUT, 3);
  for (let i = 0; i < 4; i++) {
    rrect(c, 28 + i * 28, 30, 20, 40, 3, "#0a1a2a", "#2fd6ff", 1.5);
    glow(c, "#00f5a0", 4, () => ball(c, 38 + i * 28, 36, 2, "#80ffd0", null));
  }
  rrect(c, 54, 90, 52, 30, 4, "#c8a46a", OUT, 3);
  c.fillStyle = "#04060c";
  c.font = "900 15px Inter, Arial, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("PC-A", 80, 105);
}

function postOffice(c: Ctx) {
  oval(c, 120, 300, 110, 12, 0, "rgba(0,0,0,.3)", null);
  rrect(c, 8, 8, 224, 284, 12, lin(c, 0, 8, 0, 292, [[0, "#e8ecf4"], [1, "#9aa6bd"]]), OUT, 4);
  rrect(c, 20, 20, 200, 100, 8, lin(c, 0, 20, 0, 120, [[0, "#c83a3a"], [1, "#6a1414"]]), OUT, 3);
  c.fillStyle = "#ffffff";
  c.font = "900 26px Inter, Arial, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("POST", 120, 56);
  c.font = "900 18px Inter, Arial, sans-serif";
  c.fillText("OFFICE · R1", 120, 88);
  /* A router logo on the wall. */
  ball(c, 120, 176, 36, rad(c, 120, 176, 36, [[0, "#5ad1ff"], [1, "#1f5c9a"]], 110, 166), OUT, 3);
  line(c, [[96, 176], [144, 176]], "#ffffff", 5);
  line(c, [[120, 152], [120, 200]], "#ffffff", 5);
  /* The loading door on the west side (toward the avenue). */
  rrect(c, 8, 220, 46, 60, 4, metal(c, 8, 46, "#5a6478"), OUT, 3);
  for (let i = 0; i < 5; i++) line(c, [[12, 228 + i * 10], [50, 228 + i * 10]], "rgba(0,0,0,.35)", 2);
  /* Flag. */
  line(c, [[208, 140], [208, 250]], "#8a96ae", 5);
  shape(c, [[208, 142], [232, 150], [208, 158]], "#ffd23d", OUT, 2);
}

/** The delivery van, facing right: 96×56 at 2×. */
function van(c: Ctx) {
  oval(c, 48, 50, 44, 6, 0, "rgba(0,0,0,.35)", null);
  rrect(c, 4, 6, 88, 42, 10, lin(c, 0, 6, 0, 48, [[0, "#ffe27a"], [0.6, "#f0b41a"], [1, "#8a5a0a"]]), OUT, 3);
  rrect(c, 62, 10, 24, 34, 6, lin(c, 62, 0, 86, 0, [[0, "#2a3346"], [1, "#9ff0ff"]]), OUT, 2.5); // windshield
  rrect(c, 12, 14, 40, 26, 4, "#c8902a", "#8a5a0a", 2);
  /* A parcel logo. */
  rrect(c, 22, 18, 20, 18, 2, "#c8a46a", OUT, 2);
  line(c, [[22, 27], [42, 27]], "#8a5a1a", 2);
  for (const [x, y] of [[20, 6], [70, 6], [20, 48], [70, 48]]) rrect(c, x - 8, y - 4, 16, 8, 3, "#141418", OUT, 1.5);
  glow(c, "#fff6c0", 6, () => {
    ball(c, 90, 14, 3, "#fff6c0", null);
    ball(c, 90, 40, 3, "#fff6c0", null);
  });
}

function car(c: Ctx, body: string, dark: string) {
  oval(c, 48, 50, 42, 6, 0, "rgba(0,0,0,.35)", null);
  rrect(c, 6, 8, 84, 40, 14, lin(c, 0, 8, 0, 48, [[0, body], [1, dark]]), OUT, 3);
  rrect(c, 26, 12, 40, 32, 8, lin(c, 26, 0, 66, 0, [[0, "#2a3346"], [0.5, "#5a6a8a"], [1, "#2a3346"]]), OUT, 2);
  for (const [x, y] of [[22, 8], [72, 8], [22, 48], [72, 48]]) rrect(c, x - 8, y - 4, 16, 8, 3, "#141418", OUT, 1.5);
  glint(c, 30, 14, 4, 0.5);
}

function parcel(c: Ctx) {
  rrect(c, 4, 8, 40, 32, 4, lin(c, 0, 8, 0, 40, [[0, "#e8c88a"], [1, "#a8783a"]]), OUT, 2.5);
  line(c, [[4, 22], [44, 22]], "#8a5a1a", 3);
  line(c, [[24, 8], [24, 40]], "#8a5a1a", 3);
  rrect(c, 28, 26, 12, 9, 1, "#f4f8ff", OUT, 1.5);
}

function megaphone(c: Ctx) {
  shape(c, [[8, 22], [30, 10], [44, 4], [44, 44], [30, 38], [8, 30]], lin(c, 8, 0, 44, 0, [[0, "#e8ecf4"], [1, "#ff6b4a"]]), OUT, 3);
  rrect(c, 2, 20, 10, 12, 3, "#2a3346", OUT, 2);
  for (let i = 0; i < 3; i++) {
    c.strokeStyle = "#ffd23d";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(44, 24, 8 + i * 6, -0.8, 0.8);
    c.stroke();
  }
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "pc-ground", WORLD_W * 2, WORLD_H * 2, ground);
  for (let k = 0; k < ROOFS.length; k++) canvasTexture(scene, `pc-house-${k}`, 120, 110, (c) => house(c, k));
  canvasTexture(scene, "pc-depot", 160, 136, depot);
  canvasTexture(scene, "pc-post", 240, 304, postOffice);
  canvasTexture(scene, "pc-van", 96, 56, van);
  const colors: [string, string][] = [["#5ad1ff", "#1f5c9a"], ["#ff8f8f", "#8a2a2a"], ["#c8d2e6", "#4a5470"], ["#9aff9a", "#2a8a3a"]];
  colors.forEach(([b, d], i) => canvasTexture(scene, `pc-car-${i}`, 96, 56, (c) => car(c, b, d)));
  canvasTexture(scene, "pc-parcel", 48, 44, parcel);
  canvasTexture(scene, "pc-megaphone", 52, 48, megaphone);
}
