import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, OUT, oval, rad, rrect, type Ctx } from "../core/paint";
import { chair, desk, lightPool, makeArt as makeBotArt, plant } from "../collision-course/art";

/* ══════════════════════════════════════════════════════════════
   SWITCH RUSH ART, painted at 2× (shown at scale 0.5)

   The inside of a 6-port switch: a circuit-board floor with glowing
   traces, port doors (P1–P3 on the left, P4–P6 on the right) with each
   host's desk outside, the MAC address table board on the top wall, the
   FLOOD pad in the middle, and along the bottom the FCS scanner, the
   discard bin and the forwarding-method lever. Frames are little
   parcels. The player is Collision Course's bot (blue: an Ethernet
   switch's worker).
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const W = 1280;
export const H = 760;
export const ROOM = { x: 170, y: 112, w: 940, h: 570 };
export const PORT_Y = [228, 397, 566];
export const BOARD = { x: 450, y: 124, w: 380, h: 150 };
export const FLOOD = { x: 640, y: 420 };
export const SCANNER = { x: 470, y: 616 };
export const BIN = { x: 640, y: 620 };
export const LEVER = { x: 810, y: 616 };
const S = 2;

/** Where port p's door is (the inside edge of the wall). */
export function portDoor(p: number) {
  const left = p <= 3;
  return { x: left ? ROOM.x : ROOM.x + ROOM.w, y: PORT_Y[(p - 1) % 3], left };
}

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center") {
  c.font = `900 ${size}px Inter, Arial, sans-serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.lineWidth = Math.max(3, size / 4);
  c.strokeStyle = OUT;
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

function room(c: Ctx) {
  const w = W * S;
  const h = H * S;
  c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#070a16"], [1, "#04060c"]]);
  c.fillRect(0, 0, w, h);
  const R = { x: ROOM.x * S, y: ROOM.y * S, w: ROOM.w * S, h: ROOM.h * S };
  /* Host bays outside the ports. */
  for (let p = 1; p <= 6; p++) {
    const d = portDoor(p);
    const bx = d.left ? 16 * S : (ROOM.x + ROOM.w + 14) * S;
    const by = (d.y - 74) * S;
    rrect(c, bx, by, 140 * S, 148 * S, 20, lin(c, 0, by, 0, by + 148 * S, [[0, "#3a2c22"], [1, "#2a2018"]]), "#5a6a90", 6);
    for (let yy = by + 8; yy < by + 148 * S - 8; yy += 26) {
      c.fillStyle = "rgba(0,0,0,.12)";
      c.fillRect(bx + 6, yy, 140 * S - 12, 2);
    }
    desk(c, bx + 40, by + 34, 200, 70);
    chair(c, bx + 140, by + 128);
    plant(c, d.left ? bx + 34 : bx + 140 * S - 34, by + 148 * S - 46, 0.9);
    lightPool(c, bx + 140, by + 140, 180);
  }
  /* The switch floor: a circuit board. */
  c.fillStyle = lin(c, R.x, R.y, R.x + R.w, R.y + R.h, [[0, "#0c2a24"], [1, "#081c22"]]);
  c.fillRect(R.x, R.y, R.w, R.h);
  for (let x = R.x; x < R.x + R.w; x += 64) for (let y = R.y; y < R.y + R.h; y += 64) {
    c.strokeStyle = "rgba(47,224,160,.06)";
    c.lineWidth = 2;
    c.strokeRect(x, y, 64, 64);
  }
  /* Traces from every port to the middle. */
  for (let p = 1; p <= 6; p++) {
    const d = portDoor(p);
    const x0 = d.x * S;
    const y0 = d.y * S;
    const mx = (d.left ? ROOM.x + 160 : ROOM.x + ROOM.w - 160) * S;
    glow(c, "#2fe0a0", 10, () => {
      c.strokeStyle = "rgba(47,224,160,.45)";
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(mx, y0);
      c.lineTo(FLOOD.x * S, FLOOD.y * S);
      c.stroke();
    });
    for (const t of [0.3, 0.6]) ball(c, x0 + (mx - x0) * t, y0, 6, "#ffd23d", null);
  }
  /* Chips for decoration. */
  for (const [x, y] of [[330, 170], [950, 170], [330, 520], [950, 520]] as const) {
    rrect(c, (x - 40) * S, (y - 26) * S, 80 * S, 52 * S, 8, lin(c, 0, (y - 26) * S, 0, (y + 26) * S, [[0, "#2a3040"], [1, "#141820"]]), OUT, 4);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = "#b8b8c8";
      c.fillRect((x - 34 + i * 13) * S, (y - 32) * S, 6 * S, 6 * S);
      c.fillRect((x - 34 + i * 13) * S, (y + 26) * S, 6 * S, 6 * S);
    }
    text(c, "ASIC", x * S, y * S, 22, "#7dfcff");
  }
  /* Walls with port doors. */
  const t = 14 * S;
  const wall = (x: number, y: number, ww: number, hh: number) => {
    rrect(c, x, y, ww, hh, 4, "#3a4462", OUT, 3);
    c.fillStyle = "#5a6a90";
    c.fillRect(x + 3, y + 3, ww - 6, 5);
  };
  wall(R.x - t, R.y - t, R.w + 2 * t, t);
  c.fillStyle = lin(c, 0, R.y, 0, R.y + 22, [[0, "#2a3248"], [1, "rgba(26,32,50,0)"]]);
  c.fillRect(R.x, R.y, R.w, 22);
  wall(R.x - t, R.y + R.h, R.w + 2 * t, t);
  for (const left of [true, false]) {
    const x = left ? R.x - t : R.x + R.w;
    let cur = R.y - t;
    for (const py of PORT_Y) {
      const g0 = (py - 46) * S;
      wall(x, cur, t, g0 - cur);
      cur = (py + 46) * S;
    }
    wall(x, cur, t, R.y + R.h + t - cur);
  }
  /* Port plates. */
  for (let p = 1; p <= 6; p++) {
    const d = portDoor(p);
    const px = (d.left ? d.x + 26 : d.x - 26) * S;
    rrect(c, px - 34, (d.y - 70) * S, 68, 38, 8, "#1a2236", "#ffd23d", 4);
    text(c, `P${p}`, px, (d.y - 70) * S + 19, 24, "#ffd23d");
    for (const dy of [-46, 46]) {
      c.fillStyle = "#ffd23d";
      c.fillRect(d.left ? d.x * S - 4 : d.x * S - 4, (d.y + dy) * S - 4, 8, 8);
    }
  }
  /* The MAC address table board. */
  const B = { x: BOARD.x * S, y: BOARD.y * S, w: BOARD.w * S, h: BOARD.h * S };
  rrect(c, B.x - 10, B.y - 10, B.w + 20, B.h + 20, 18, "#5a3a1a", OUT, 5);
  rrect(c, B.x, B.y, B.w, B.h, 10, lin(c, 0, B.y, 0, B.y + B.h, [[0, "#102a1e"], [1, "#0a1c14"]]), OUT, 3);
  /* FLOOD pad. */
  const fx = FLOOD.x * S;
  const fy = FLOOD.y * S;
  glow(c, "#ffb04a", 30, () => ball(c, fx, fy, 74, rad(c, fx, fy - 20, 90, [[0, "#ffd86a"], [1, "#c86a1a"]]), OUT, 5));
  ball(c, fx, fy, 54, rad(c, fx, fy, 60, [[0, "#3a2010"], [1, "#1a0e06"]]), OUT, 3);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.strokeStyle = "#ffd23d";
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(fx + Math.cos(a) * 20, fy + Math.sin(a) * 20);
    c.lineTo(fx + Math.cos(a) * 44, fy + Math.sin(a) * 44);
    c.stroke();
  }
  text(c, "FLOOD", fx, fy + 108, 26, "#ffd86a");
  /* Scanner, bin, lever pads. */
  const pad = (x: number, y: number, col: string) => {
    oval(c, x * S, (y + 24) * S, 56, 14, 0, "rgba(0,0,0,.4)", null);
    rrect(c, (x - 40) * S, (y - 30) * S, 80 * S, 60 * S, 16, lin(c, 0, (y - 30) * S, 0, (y + 30) * S, [[0, col], [1, "#141a26"]]), OUT, 4);
  };
  pad(SCANNER.x, SCANNER.y, "#2a6a8a");
  c.fillStyle = "#7dfcff";
  c.fillRect((SCANNER.x - 28) * S, (SCANNER.y - 4) * S, 56 * S, 4 * S);
  text(c, "FCS SCANNER", SCANNER.x * S, (SCANNER.y + 44) * S, 20, "#7dfcff");
  pad(BIN.x, BIN.y, "#6a2a3a");
  rrect(c, (BIN.x - 22) * S, (BIN.y - 22) * S, 44 * S, 44 * S, 8, "#1a0a10", OUT, 3);
  text(c, "✕", BIN.x * S, BIN.y * S, 40, "#ff6b8e");
  text(c, "DISCARD", BIN.x * S, (BIN.y + 44) * S, 20, "#ff9fb4");
  pad(LEVER.x, LEVER.y, "#4a3a6a");
  text(c, "METHOD LEVER", LEVER.x * S, (LEVER.y + 44) * S, 20, "#d9c4ff");
  /* Vignette. */
  c.fillStyle = rad(c, w / 2, h / 2, w * 0.62, [[0.6, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.5)"]]);
  c.fillRect(0, 0, w, h);
}

function parcel(c: Ctx, body: string, dark: string) {
  oval(c, 32, 56, 22, 6, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 8, 14, 48, 40, 8, lin(c, 0, 14, 0, 54, [[0, body], [1, dark]]), OUT, 4);
  c.fillStyle = "rgba(0,0,0,.25)";
  c.fillRect(28, 14, 8, 40);
  rrect(c, 14, 20, 16, 10, 2, "#ffffff", OUT, 2);
  glint(c, 14, 18, 3);
}

function lever(c: Ctx, up: boolean) {
  rrect(c, 20, 52, 24, 12, 4, "#2a2a3a", OUT, 3);
  c.strokeStyle = OUT;
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(32, 56);
  c.lineTo(up ? 22 : 42, 14);
  c.stroke();
  c.strokeStyle = "#c8d6f0";
  c.lineWidth = 5;
  c.stroke();
  ball(c, up ? 22 : 42, 14, 9, up ? "#7dff9a" : "#ffb04a", OUT, 3);
}

export function makeArt(scene: Phaser.Scene) {
  makeBotArt(scene);
  canvasTexture(scene, "sr-room", W * S, H * S, room);
  canvasTexture(scene, "sr-frame", 64, 64, (c) => parcel(c, "#e0c08a", "#8a6a3a"));
  canvasTexture(scene, "sr-frame-bad", 64, 64, (c) => parcel(c, "#ff8a9a", "#8a2a3a"));
  canvasTexture(scene, "sr-lever-SF", 64, 72, (c) => lever(c, true));
  canvasTexture(scene, "sr-lever-CT", 64, 72, (c) => lever(c, false));
  canvasTexture(scene, "sr-pc", 96, 96, (c) => {
    rrect(c, 14, 14, 68, 48, 6, "#1a2030", OUT, 4);
    rrect(c, 20, 20, 56, 36, 3, lin(c, 0, 20, 0, 56, [[0, "#4aa8ff"], [1, "#1a4c9a"]]), null);
    rrect(c, 40, 62, 16, 12, 2, "#3a4256", OUT, 3);
    rrect(c, 26, 72, 44, 8, 3, "#3a4256", OUT, 3);
  });
}
