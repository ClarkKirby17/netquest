import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, OUT, oval, rad, rrect, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   ROUTE ARCHITECT ART, painted at 2× (shown at scale 0.5)

   A network operations table at night: a blueprint map with a fine grid
   and soft light pools, Cisco-style round routers (the four arrows),
   switches and PCs on the LAN pads, the ISP cloud, and the packet (a
   glowing envelope).
   ══════════════════════════════════════════════════════════════ */

export const W = 1280;
export const H = 760;
export const MAP = { x: 10, y: 86, w: 860, h: 664 };
export const SIDE = { x: 880, y: 86, w: 390, h: 664 };
const S = 2;

function board(c: Ctx) {
  const w = MAP.w * S;
  const h = MAP.h * S;
  c.fillStyle = lin(c, 0, 0, w, h, [[0, "#0a1830"], [1, "#071022"]]);
  c.fillRect(0, 0, w, h);
  for (const [x, y, r, col] of [[0.3, 0.45, 700, "rgba(60,140,255,.16)"], [0.78, 0.3, 520, "rgba(120,90,255,.12)"], [0.7, 0.85, 560, "rgba(40,220,200,.10)"]] as [number, number, number, string][]) {
    c.fillStyle = rad(c, x * w, y * h, r, [[0, col], [1, "rgba(0,0,0,0)"]]);
    c.fillRect(0, 0, w, h);
  }
  c.strokeStyle = "rgba(120,170,255,.07)";
  c.lineWidth = 2;
  for (let x = 0; x < w; x += 40) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  for (let y = 0; y < h; y += 40) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  c.strokeStyle = "rgba(120,170,255,.16)";
  for (let x = 0; x < w; x += 200) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  for (let y = 0; y < h; y += 200) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  /* Corner marks like a drafting sheet. */
  c.strokeStyle = "rgba(255,210,61,.35)";
  c.lineWidth = 4;
  for (const [x, y, sx, sy] of [[20, 20, 1, 1], [w - 20, 20, -1, 1], [20, h - 20, 1, -1], [w - 20, h - 20, -1, -1]]) {
    c.beginPath();
    c.moveTo(x, y + 50 * sy);
    c.lineTo(x, y);
    c.lineTo(x + 50 * sx, y);
    c.stroke();
  }
}

function router(c: Ctx) {
  oval(c, 100, 122, 78, 16, 0, "rgba(0,0,0,.45)", null);
  /* Cylinder: side then top. */
  rrect(c, 22, 54, 156, 62, 30, lin(c, 22, 0, 178, 0, [[0, "#1d5fa8"], [0.5, "#3a8ae0"], [1, "#163f78"]]), OUT, 5);
  oval(c, 100, 58, 78, 30, 0, lin(c, 0, 28, 0, 88, [[0, "#7cc4ff"], [1, "#3a8ae0"]]), OUT, 5);
  /* The four arrows (two in, two out). */
  c.fillStyle = "#ffffff";
  const arrow = (x: number, y: number, ang: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.beginPath();
    c.moveTo(-14, -4);
    c.lineTo(2, -4);
    c.lineTo(2, -10);
    c.lineTo(14, 0);
    c.lineTo(2, 10);
    c.lineTo(2, 4);
    c.lineTo(-14, 4);
    c.closePath();
    c.fill();
    c.restore();
  };
  arrow(70, 50, 0.35);
  arrow(130, 66, 0.35 + Math.PI);
  arrow(130, 50, -0.35);
  arrow(70, 66, -0.35 + Math.PI);
  for (let i = 0; i < 5; i++) ball(c, 52 + i * 24, 98, 4, i % 2 ? "#7dff9a" : "#ffd23d", null);
  glint(c, 44, 48, 5);
}

function sw(c: Ctx) {
  oval(c, 64, 52, 56, 8, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 8, 10, 112, 38, 8, lin(c, 0, 10, 0, 48, [[0, "#3a4a66"], [1, "#1c2638"]]), OUT, 4);
  for (let i = 0; i < 8; i++) {
    rrect(c, 18 + i * 12, 26, 9, 9, 2, "#0b1220", null);
    ball(c, 22 + i * 12, 20, 2, i % 3 ? "#7dff9a" : "#ffb04a", null);
  }
}

function pc(c: Ctx) {
  oval(c, 48, 88, 36, 7, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 8, 8, 80, 58, 8, "#1a2236", OUT, 4);
  rrect(c, 15, 15, 66, 44, 4, lin(c, 0, 15, 0, 59, [[0, "#6fd3ff"], [1, "#2a6fd0"]]), null);
  c.fillStyle = "rgba(255,255,255,.35)";
  c.fillRect(20, 22, 30, 4);
  c.fillRect(20, 30, 44, 4);
  rrect(c, 40, 66, 16, 12, 2, "#3a4462", OUT, 3);
  rrect(c, 24, 76, 48, 8, 4, "#3a4462", OUT, 3);
}

function cloud(c: Ctx) {
  glow(c, "#7dc8ff", 24, () => {
    const g = lin(c, 0, 20, 0, 150, [[0, "#ffffff"], [1, "#b8d4f0"]]);
    c.fillStyle = g;
    c.beginPath();
    for (const [x, y, r] of [[60, 100, 44], [110, 70, 58], [170, 76, 50], [210, 104, 40], [140, 110, 46]] as [number, number, number][]) {
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, Math.PI * 2);
    }
    c.fill();
  });
  c.strokeStyle = OUT;
  c.lineWidth = 0;
}

function packet(c: Ctx) {
  glow(c, "#ffd23d", 18, () => rrect(c, 10, 14, 44, 32, 5, lin(c, 0, 14, 0, 46, [[0, "#fff6c4"], [1, "#ffd23d"]]), OUT, 4));
  c.strokeStyle = OUT;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(12, 16);
  c.lineTo(32, 32);
  c.lineTo(52, 16);
  c.stroke();
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "ra-board", MAP.w * S, MAP.h * S, board);
  canvasTexture(scene, "ra-router", 200, 140, router);
  canvasTexture(scene, "ra-switch", 128, 64, sw);
  canvasTexture(scene, "ra-pc", 96, 96, pc);
  canvasTexture(scene, "ra-cloud", 260, 170, cloud);
  canvasTexture(scene, "ra-packet", 64, 60, packet);
  canvasTexture(scene, "ra-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
