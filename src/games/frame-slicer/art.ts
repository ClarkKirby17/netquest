import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glow, lin, rad, rrect, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   FRAME SLICER ART, painted at 2× (shown at scale 0.5)

   The inside of a switch at night: a deep circuit board with glowing
   traces and ASIC chips under the arena, the six port sockets along the
   bottom (frames come in) and the six OUT tubes along the top, the
   FLOOD ring and the discard bin.
   ══════════════════════════════════════════════════════════════ */

export const W = 1280;
export const H = 760;
export const ARENA = { x: 262, y: 86, w: 756, h: 664 };
export const BOARD = { x: 10, y: 86, w: 244, h: 664 };
export const SIDE = { x: 1026, y: 86, w: 244, h: 664 };
export const PORT_X = [330, 454, 578, 702, 826, 950];
export const TUBE_Y = 128;
export const SOCKET_Y = 724;
export const FLOOD = { x: 640, y: 250, r: 50 };
export const BIN = { x: 1148, y: 640, w: 150, h: 120 };
const S = 2;

function arena(c: Ctx) {
  const w = ARENA.w * S;
  const h = ARENA.h * S;
  c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#06121c"], [0.5, "#0a1d24"], [1, "#071017"]]);
  c.fillRect(0, 0, w, h);
  /* Traces. */
  const r = (() => {
    let a = 7;
    return () => ((a = (a * 16807) % 2147483647) / 2147483647);
  })();
  for (let i = 0; i < 70; i++) {
    let x = r() * w;
    let y = r() * h;
    c.strokeStyle = r() < 0.3 ? "rgba(47,224,160,.28)" : "rgba(47,224,160,.12)";
    c.lineWidth = r() < 0.2 ? 5 : 3;
    c.beginPath();
    c.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      if (s % 2) y += (r() - 0.5) * 300;
      else x += (r() - 0.5) * 400;
      c.lineTo(x, y);
    }
    c.stroke();
    ball(c, x, y, 5, "rgba(125,255,200,.5)", null);
  }
  /* ASIC chips. */
  for (const [x, y, s] of [[0.5, 0.62, 170], [0.2, 0.4, 100], [0.82, 0.45, 110]] as [number, number, number][]) {
    const cx = x * w;
    const cy = y * h;
    c.fillStyle = "rgba(0,0,0,.35)";
    c.fillRect(cx - s / 2 + 10, cy - s / 2 + 12, s, s);
    rrect(c, cx - s / 2, cy - s / 2, s, s, 10, lin(c, cx, cy - s / 2, cx, cy + s / 2, [[0, "#1d2a36"], [1, "#0f1820"]]), "#04060c", 4);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = "#8a9aa8";
      const o = -s / 2 + 12 + (i * (s - 24)) / 7;
      c.fillRect(cx + o - 3, cy - s / 2 - 12, 6, 12);
      c.fillRect(cx + o - 3, cy + s / 2, 6, 12);
    }
    c.fillStyle = "rgba(125,255,200,.35)";
    c.font = `bold ${Math.round(s / 6)}px monospace`;
    c.textAlign = "center";
    c.fillText("ASIC", cx, cy + s / 16);
  }
  /* A soft light in the middle. */
  c.fillStyle = rad(c, w / 2, h * 0.45, w * 0.5, [[0, "rgba(80,200,255,.10)"], [1, "rgba(0,0,0,0)"]]);
  c.fillRect(0, 0, w, h);
}

function ring(c: Ctx) {
  const R = FLOOD.r * S;
  glow(c, "#ffb04a", 30, () => {
    c.strokeStyle = "#ffb04a";
    c.lineWidth = 14;
    c.beginPath();
    c.arc(R + 30, R + 30, R, 0, Math.PI * 2);
    c.stroke();
  });
  c.fillStyle = rad(c, R + 30, R + 30, R, [[0, "rgba(255,176,74,.35)"], [1, "rgba(255,176,74,.05)"]]);
  c.beginPath();
  c.arc(R + 30, R + 30, R - 6, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ball(c, R + 30 + Math.cos(a) * R, R + 30 + Math.sin(a) * R, 6, "#fff2c4", null);
  }
}

function bin(c: Ctx) {
  const w = BIN.w * S;
  const h = BIN.h * S;
  rrect(c, 20, 30, w - 40, h - 40, 18, lin(c, 0, 30, 0, h, [[0, "#3a1420"], [1, "#1a0810"]]), "#04060c", 6);
  for (let x = 50; x < w - 50; x += 26) {
    c.fillStyle = "rgba(255,107,142,.25)";
    c.fillRect(x, 60, 10, h - 100);
  }
  rrect(c, 8, 14, w - 16, 34, 10, "#ff6b8e", "#04060c", 6);
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "fs-arena", ARENA.w * S, ARENA.h * S, arena);
  canvasTexture(scene, "fs-ring", FLOOD.r * S * 2 + 60, FLOOD.r * S * 2 + 60, ring);
  canvasTexture(scene, "fs-bin", BIN.w * S, BIN.h * S, bin);
  canvasTexture(scene, "fs-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
