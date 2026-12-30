import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   FRAME FORGE ART, painted at 2×

   A frame workshop: riveted steel floor with hazard stripes, the frame
   shell racks (Ethernet blue, 802.11 teal, PPP orange), the address-tag
   printer (TO / FROM), type-stamp bins (IPv4 / IPv6), the workbench,
   the CRC machine, the stripper press, the bin, the inbound belt and
   the ship chute; the worker (four directions, two walk frames) and
   every piece that can be carried.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const TILE = 64;
export const COLS = 12;
export const ROWS = 8;

/* The kitchen (Overcooked style, "option B"): a counter wall with the
   workbench splits the room; walk round the gap at the bottom.
   # counter (put anything down) · . floor · E W P frame-shell crates ·
   T F tag printers · 4 6 type stamps · B workbench · C CRC machine ·
   X stripper · D bin · I inbound hatch · S ship hatch */
export const MAP = [
  "#EWP##TF#46#",
  "#....#.....#",
  "I....B.....S",
  "I....B.....S",
  "#....#.....#",
  "#..........#",
  "#..........#",
  "#C##X####D##",
];

export const PART_COLOR: Record<string, [string, string]> = {
  ETH: ["#5aa8ff", "#1f4aa8"],
  WIFI: ["#4fe0d0", "#127a70"],
  PPP: ["#ffb24d", "#a8601a"],
  TO: ["#ffe27a", "#b88a10"],
  FROM: ["#ffd0a0", "#b86a2a"],
  V4: ["#7dff9a", "#1f8a3a"],
  V6: ["#c9a2ff", "#5a2ab0"],
  DATA: ["#e9eef8", "#6a768e"],
  FCS: ["#ff8fb1", "#a8203a"],
};

const S = 2;
const T = TILE * S;

function label(c: Ctx, s: string, x: number, y: number, size: number, color = "#ffffff", weight = 900) {
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = Math.max(3, size / 5);
  c.strokeStyle = OUT;
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

function floor(c: Ctx) {
  const w = COLS * T;
  const h = ROWS * T;
  rrect(c, 0, 0, w, h, 0, "#3a2416", null);
  MAP.forEach((row, y) => [...row].forEach((v, x) => {
    const px = x * T;
    const py = y * T;
    if (v === ".") {
      /* Kitchen tiles: a cream / mint checker with grout and a soft sheen. */
      const light = (x + y) % 2 === 0;
      rrect(c, px, py, T, T, 0, "#c9b79a", null);
      rrect(c, px + 3, py + 3, T - 6, T - 6, 8, lin(c, 0, py, 0, py + T, light ? [[0, "#fff6e4"], [1, "#efe0c4"]] : [[0, "#bfe8da"], [1, "#9fd4c2"]]), null);
      rrect(c, px + 10, py + 10, T * 0.35, 8, 4, "rgba(255,255,255,.35)", null);
      return;
    }
    /* A counter: a chunky wooden block, light top, darker front lip. */
    rrect(c, px, py, T, T, 0, "#5a3a22", null);
    rrect(c, px + 2, py + 2, T - 4, T - 16, 10, lin(c, 0, py, 0, py + T, [[0, "#f2c98a"], [1, "#d9a35c"]]), OUT, 3);
    rrect(c, px + 2, py + T - 20, T - 4, 18, 6, lin(c, 0, py + T - 20, 0, py + T, [[0, "#a8693a"], [1, "#6a3e1e"]]), OUT, 3);
    for (let i = 0; i < 3; i++) line(c, [[px + 14, py + 22 + i * 22], [px + T - 14, py + 18 + i * 22]], "rgba(120,70,30,.25)", 3);
    glint(c, px + 18, py + 14, 4, 0.6);
  }));
  /* Shadow along the floor under the counters. */
  MAP.forEach((row, y) => [...row].forEach((v, x) => {
    if (v !== "." || y === 0 || MAP[y - 1][x] === ".") return;
    rrect(c, x * T, y * T, T, 14, 0, "rgba(60,30,10,.22)", null);
  }));
}

function crate(c: Ctx, key: "ETH" | "WIFI" | "PPP", txt: string) {
  const [l, d] = PART_COLOR[key];
  oval(c, 48, 86, 44, 10, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 6, 18, 84, 66, 10, lin(c, 0, 18, 0, 84, [[0, "#6a5030"], [1, "#3a2814"]]), OUT, 4);
  for (let i = 0; i < 3; i++) shell(c, 14 + i * 6, 6 + i * 8, 64, 30, l, d);
  rrect(c, 14, 56, 68, 24, 6, "#0a0e18", l, 3);
  label(c, txt, 48, 68, 16, l);
}

function shell(c: Ctx, x: number, y: number, w: number, h: number, l: string, d: string) {
  rrect(c, x, y, w, h, 6, lin(c, 0, y, 0, y + h, [[0, l], [1, d]]), OUT, 3);
  for (let i = 1; i < 5; i++) line(c, [[x + (w / 5) * i, y + 4], [x + (w / 5) * i, y + h - 4]], "rgba(0,0,0,.35)", 2);
}

function printer(c: Ctx, txt: string, l: string) {
  oval(c, 48, 86, 42, 10, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 8, 20, 80, 64, 12, metal(c, 8, 80, "#5a6478"), OUT, 4);
  rrect(c, 18, 30, 60, 22, 5, "#05070c", null);
  glow(c, l, 8, () => label(c, txt, 48, 41, 15, l));
  rrect(c, 22, 60, 52, 8, 3, "#05070c", null);
  rrect(c, 28, 56, 40, 26, 3, "#fffbe8", OUT, 2);
  line(c, [[34, 66], [62, 66]], "#8a96ae", 2);
  line(c, [[34, 72], [56, 72]], "#8a96ae", 2);
  glow(c, "#3ddc84", 6, () => ball(c, 80, 30, 4, "#7dff9a", null));
}

function stampBin(c: Ctx, key: "V4" | "V6", txt: string) {
  const [l, d] = PART_COLOR[key];
  oval(c, 48, 86, 40, 10, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 12, 40, 72, 44, 8, lin(c, 0, 40, 0, 84, [[0, "#3a4256"], [1, "#1a2030"]]), OUT, 4);
  for (let i = 0; i < 3; i++) {
    const x = 26 + i * 22;
    rrect(c, x - 8, 20, 16, 26, 4, "#6a4a2a", OUT, 2);
    rrect(c, x - 11, 42, 22, 8, 3, lin(c, 0, 42, 0, 50, [[0, l], [1, d]]), OUT, 2);
  }
  label(c, txt, 48, 66, 16, l);
}

function bench(c: Ctx) {
  /* Vertical, 2 tiles: 128×256 at 2×. A chopping-board workbench. */
  rrect(c, 4, 4, 120, 248, 14, lin(c, 0, 0, 128, 0, [[0, "#f6d39a"], [1, "#d9a35c"]]), OUT, 5);
  rrect(c, 16, 18, 96, 220, 12, lin(c, 0, 18, 0, 238, [[0, "#fff1d6"], [1, "#f0d7a8"]]), OUT, 4);
  for (let i = 0; i < 9; i++) line(c, [[24, 36 + i * 22], [104, 34 + i * 22]], "rgba(160,110,50,.22)", 3);
  rrect(c, 88, 26, 18, 30, 5, metal(c, 88, 18, "#5a6478"), OUT, 3);
  glint(c, 32, 30, 5, 0.7);
}

function crc(c: Ctx) {
  oval(c, 48, 88, 44, 9, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 6, 8, 84, 78, 12, lin(c, 0, 8, 0, 86, [[0, "#ff7aa8"], [0.2, "#a8203a"], [1, "#3a0a18"]]), OUT, 4);
  rrect(c, 16, 16, 64, 26, 6, "#05070c", null);
  glow(c, "#ff8fb1", 8, () => label(c, "CRC", 48, 29, 18, "#ffd0e0"));
  rrect(c, 18, 50, 60, 18, 5, "#05070c", "#ff8fb1", 2);
  line(c, [[22, 59], [74, 59]], "rgba(255,143,177,.5)", 2);
  for (let i = 0; i < 4; i++) glow(c, i % 2 ? "#7dff9a" : "#ff3d71", 5, () => ball(c, 24 + i * 16, 78, 4, i % 2 ? "#7dff9a" : "#ff6b8e", null));
}

function stripper(c: Ctx) {
  oval(c, 48, 88, 44, 9, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 8, 52, 80, 34, 8, metal(c, 8, 80, "#3a4256"), OUT, 4);
  rrect(c, 14, 6, 10, 50, 3, metal(c, 14, 10, "#6a768e"), OUT, 2);
  rrect(c, 72, 6, 10, 50, 3, metal(c, 72, 10, "#6a768e"), OUT, 2);
  rrect(c, 10, 18, 76, 18, 5, lin(c, 0, 18, 0, 36, [[0, "#ffd23d"], [1, "#b88a10"]]), OUT, 3);
  for (let x = 14; x < 84; x += 14) line(c, [[x, 20], [x + 8, 34]], "#0a0e18", 4);
  rrect(c, 22, 60, 52, 14, 4, "#05070c", null);
  label(c, "STRIP", 48, 67, 12, "#ffe27a");
}

function binArt(c: Ctx) {
  oval(c, 48, 88, 36, 8, 0, "rgba(0,0,0,.45)", null);
  shape(c, [[16, 24], [80, 24], [72, 86], [24, 86]], lin(c, 0, 24, 0, 86, [[0, "#5a6478"], [1, "#1a2030"]]), OUT, 4);
  rrect(c, 10, 16, 76, 12, 5, metal(c, 10, 76, "#6a768e"), OUT, 3);
  for (const x of [34, 48, 62]) line(c, [[x, 36], [x - 2, 78]], "rgba(0,0,0,.4)", 3);
  label(c, "BIN", 48, 56, 14, "#ffb0c0");
}

function belt(c: Ctx, frame: number) {
  rrect(c, 0, 10, 96, 76, 6, "#141820", OUT, 3);
  for (let i = 0; i < 6; i++) {
    const y = 16 + ((i * 14 + frame * 7) % 84);
    if (y < 82) rrect(c, 6, y, 84, 6, 3, "#3a4256", null);
  }
  rrect(c, 0, 10, 8, 76, 3, "#ffd23d", null);
  rrect(c, 88, 10, 8, 76, 3, "#ffd23d", null);
}

function chute(c: Ctx) {
  rrect(c, 4, 4, 88, 88, 10, metal(c, 4, 88, "#3a4256"), OUT, 4);
  rrect(c, 16, 16, 64, 64, 8, rad(c, 48, 48, 40, [[0, "#000000"], [1, "#1a2030"]]), "#3ddc84", 3);
  shape(c, [[36, 34], [62, 48], [36, 62]], "#7dff9a", OUT, 3);
  label(c, "SHIP", 48, 86, 12, "#7dff9a");
}

/** The worker: 4 directions × 2 frames, 72×96 each (36×48 world). */
function worker(c: Ctx, dir: number, step: number) {
  /* Chunky and round, Overcooked style: a big head, a bean body, stubby feet. */
  const cx = 36;
  const bob = step ? 2 : 0;
  oval(c, cx, 90, 22, 6, 0, "rgba(0,0,0,.35)", null);
  const sw = step ? 4 : -4;
  ball(c, cx - 9 + (dir === 2 ? sw : 0), 86 - (step ? 2 : 0), 7, "#2a3a5a", OUT, 3);
  ball(c, cx + 9 - (dir === 2 ? sw : 0), 86 - (step ? 0 : 2), 7, "#2a3a5a", OUT, 3);
  oval(c, cx, 66 + bob, 21, 19, 0, lin(c, 0, 48, 0, 86, [[0, "#ffb04a"], [1, "#d8681c"]]), OUT, 3);
  rrect(c, cx - 19, 66 + bob, 38, 5, 2, "#e9fbff", null);
  if (dir === 0) rrect(c, cx - 7, 56 + bob, 14, 10, 3, "#ffd23d", OUT, 2);
  ball(c, cx - 20, 66 + bob, 7, "#ffa040", OUT, 3);
  ball(c, cx + 20, 66 + bob, 7, "#ffa040", OUT, 3);
  ball(c, cx, 34 + bob, 18, rad(c, cx, 34, 18, [[0, "#f6d0a8"], [1, "#c08a5a"]], cx - 5, 28), OUT, 3);
  if (dir === 0) {
    ball(c, cx - 6, 37 + bob, 2.5, "#1a1008", null);
    ball(c, cx + 6, 37 + bob, 2.5, "#1a1008", null);
    oval(c, cx - 10, 43 + bob, 3, 2, 0, "rgba(255,120,120,.5)", null);
    oval(c, cx + 10, 43 + bob, 3, 2, 0, "rgba(255,120,120,.5)", null);
  } else if (dir === 2) {
    ball(c, cx + 9, 37 + bob, 2.5, "#1a1008", null);
  }
  oval(c, cx, 22 + bob, 20, 11, 0, lin(c, 0, 10, 0, 32, [[0, "#fff36a"], [1, "#d8a810"]]), OUT, 3);
  rrect(c, cx - 22, 25 + bob, 44, 5, 2, "#d8a810", OUT, 2);
  glint(c, cx - 7, 16 + bob, 3.5);
}

function piece(c: Ctx, key: string) {
  const [l, d] = PART_COLOR[key];
  if (key === "ETH" || key === "WIFI" || key === "PPP") {
    shell(c, 4, 16, 56, 32, l, d);
    label(c, key === "WIFI" ? "802.11" : key, 32, 32, 12);
    return;
  }
  if (key === "DATA") {
    rrect(c, 8, 10, 48, 44, 6, lin(c, 0, 10, 0, 54, [[0, "#d8b888"], [1, "#8a6a3a"]]), OUT, 3);
    line(c, [[8, 26], [56, 26]], "#6a4a2a", 3);
    rrect(c, 16, 32, 32, 14, 3, "#e9eef8", OUT, 2);
    label(c, "IP", 32, 39, 10, "#1a2030", 900);
    return;
  }
  if (key === "FCS") {
    rrect(c, 12, 14, 40, 36, 8, lin(c, 0, 14, 0, 50, [[0, l], [1, d]]), OUT, 3);
    label(c, "FCS", 32, 32, 12);
    return;
  }
  /* Tags and stamps. */
  if (key === "V4" || key === "V6") {
    rrect(c, 22, 6, 20, 26, 5, "#6a4a2a", OUT, 2);
    rrect(c, 10, 30, 44, 24, 6, lin(c, 0, 30, 0, 54, [[0, l], [1, d]]), OUT, 3);
    label(c, key === "V4" ? "IPv4" : "IPv6", 32, 42, 11);
    return;
  }
  shape(c, [[6, 18], [44, 18], [58, 32], [44, 46], [6, 46]], lin(c, 0, 18, 0, 46, [[0, l], [1, d]]), OUT, 3);
  ball(c, 46, 32, 4, "#05070c", null);
  label(c, key, 24, 32, key === "FROM" ? 10 : 12, "#1a1008", 900);
}

/** A built frame, carried: an envelope-like bundle in the shell's colour. */
function frameBundle(c: Ctx, key: "ETH" | "WIFI" | "PPP", sealed: boolean, state: "" | "ok" | "bad") {
  const [l, d] = PART_COLOR[key];
  shell(c, 4, 14, 56, 36, l, d);
  rrect(c, 20, 22, 24, 20, 4, lin(c, 0, 22, 0, 42, [[0, "#d8b888"], [1, "#8a6a3a"]]), OUT, 2);
  if (sealed) rrect(c, 48, 16, 10, 32, 3, PART_COLOR.FCS[0], OUT, 2);
  if (state === "ok") glow(c, "#3ddc84", 8, () => ball(c, 54, 12, 9, "#3ddc84", OUT, 2));
  if (state === "bad") {
    glow(c, "#ff3d71", 8, () => ball(c, 54, 12, 9, "#ff3d71", OUT, 2));
    line(c, [[10, 18], [22, 30], [16, 44]], "#ff3d71", 3);
  }
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "ff-floor", COLS * T, ROWS * T, floor);
  canvasTexture(scene, "ff-ETH", 96, 96, (c) => crate(c, "ETH", "ETHERNET"));
  canvasTexture(scene, "ff-WIFI", 96, 96, (c) => crate(c, "WIFI", "802.11"));
  canvasTexture(scene, "ff-PPP", 96, 96, (c) => crate(c, "PPP", "PPP"));
  canvasTexture(scene, "ff-TO", 96, 96, (c) => printer(c, "TO", "#ffe27a"));
  canvasTexture(scene, "ff-FROM", 96, 96, (c) => printer(c, "FROM", "#ffd0a0"));
  canvasTexture(scene, "ff-V4", 96, 96, (c) => stampBin(c, "V4", "IPv4"));
  canvasTexture(scene, "ff-V6", 96, 96, (c) => stampBin(c, "V6", "IPv6"));
  canvasTexture(scene, "ff-bench", 128, 256, bench);
  canvasTexture(scene, "ff-crc", 96, 96, crc);
  canvasTexture(scene, "ff-strip", 96, 96, stripper);
  canvasTexture(scene, "ff-bin", 96, 96, binArt);
  canvasTexture(scene, "ff-belt", 384, 96, (c) => {
    for (let f = 0; f < 4; f++) {
      c.save();
      c.translate(f * 96, 0);
      belt(c, f);
      c.restore();
    }
  }, [0, 1, 2, 3].map((f) => ({ name: `b${f}`, x: f * 96, y: 0, w: 96, h: 96 })));
  canvasTexture(scene, "ff-chute", 96, 96, chute);
  const frames: { name: string; x: number; y: number; w: number; h: number }[] = [];
  for (let d = 0; d < 4; d++) for (let s = 0; s < 2; s++) frames.push({ name: `w${d}${s}`, x: (d * 2 + s) * 72, y: 0, w: 72, h: 96 });
  canvasTexture(scene, "ff-worker", 72 * 8, 96, (c) => {
    for (let d = 0; d < 4; d++) for (let s = 0; s < 2; s++) {
      c.save();
      c.translate((d * 2 + s) * 72, 0);
      /* dirs: 0 down, 1 up, 2 side (left is flipped), 3 = side again for frame layout */
      worker(c, d === 3 ? 2 : d, s);
      c.restore();
    }
  }, frames);
  for (const k of Object.keys(PART_COLOR)) canvasTexture(scene, `ff-p-${k}`, 64, 64, (c) => piece(c, k));
  for (const k of ["ETH", "WIFI", "PPP"] as const) {
    for (const st of ["", "ok", "bad"] as const) {
      canvasTexture(scene, `ff-f-${k}-0${st}`, 64, 64, (c) => frameBundle(c, k, false, st));
      canvasTexture(scene, `ff-f-${k}-1${st}`, 64, 64, (c) => frameBundle(c, k, true, st));
    }
  }
  canvasTexture(scene, "ff-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
  void rgba;
}
