import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   FRAME HERO ART, painted at 2×

   A concert stage (truss lights, speaker stacks, a crowd of raised
   hands), the note highway in perspective, four fret buttons, frame
   gems in the four lane colours, a cracked "bad FCS" gem, and the link
   devices for each section: hub, switch, access point, two routers on
   a serial cable.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const LANE_COLORS: [string, string, number][] = [
  ["#7dff9a", "#1f8a3a", 0x3ddc84],
  ["#ff8f8f", "#a8202a", 0xff3d71],
  ["#ffe27a", "#b88a10", 0xffd23d],
  ["#8ab8ff", "#1f4aa8", 0x3d8bff],
];

/* Highway geometry (world px; painted at 2×). */
export const HW = { cx: 480, top: 96, hit: 506, topW: 150, hitW: 520 };

function stage(c: Ctx) {
  const W = 1920;
  const H = 1200;
  rrect(c, 0, 0, W, H, 0, lin(c, 0, 0, 0, H, [[0, "#0a0418"], [0.55, "#1a0a2e"], [1, "#05030a"]]), null);
  /* Spotlight beams. */
  for (const [x, col] of [[300, "#ff3d9a"], [760, "#2fd6ff"], [1160, "#ffd23d"], [1620, "#7dff9a"]] as const) {
    c.fillStyle = lin(c, 0, 0, 0, 900, [[0, rgba(col, 0.35)], [1, rgba(col, 0)]]);
    c.beginPath();
    c.moveTo(x - 20, 40);
    c.lineTo(x + 20, 40);
    c.lineTo(x + 260, 900);
    c.lineTo(x - 260, 900);
    c.closePath();
    c.fill();
  }
  /* Truss with lamps. */
  rrect(c, 0, 20, W, 30, 0, metal(c, 0, 30, "#3a4256"), OUT, 3);
  for (let x = 40; x < W; x += 80) line(c, [[x, 22], [x + 40, 48], [x + 80, 22]], "#5a6478", 3);
  for (const x of [300, 760, 1160, 1620]) glow(c, "#ffffff", 20, () => ball(c, x, 52, 14, "#fff6e0", OUT, 3));
  /* Speaker stacks. */
  for (const x of [40, 1640]) {
    for (let r = 0; r < 3; r++) {
      rrect(c, x, 420 + r * 170, 240, 160, 10, lin(c, 0, 0, 0, 160, [[0, "#1a1f2a"], [1, "#05070c"]]), OUT, 4);
      ball(c, x + 120, 500 + r * 170, 56, rad(c, x + 120, 500 + r * 170, 56, [[0, "#3a4256"], [0.7, "#141820"], [1, "#05070c"]]), OUT, 3);
      ball(c, x + 120, 500 + r * 170, 16, "#5a6478", OUT, 2);
    }
  }
  /* The crowd: heads and raised hands along the bottom. */
  for (let i = 0; i < 46; i++) {
    const x = 20 + i * 42 + (i % 2) * 10;
    const y = 1110 + (i % 3) * 18;
    ball(c, x, y, 26, "#0a0612", null);
    if (i % 3 === 0) {
      line(c, [[x + 10, y - 10], [x + 26, y - 90]], "#0a0612", 12);
      ball(c, x + 27, y - 96, 9, "#0a0612", null);
    }
  }
}

function highway(c: Ctx) {
  const S = 2;
  const { cx, top, hit, topW, hitW } = HW;
  const bottom = 600;
  const wAt = (y: number) => topW + ((y - top) / (hit - top)) * (hitW - topW);
  const xL = (y: number) => (cx - wAt(y) / 2) * S;
  const xR = (y: number) => (cx + wAt(y) / 2) * S;
  shape(c, [[xL(top), top * S], [xR(top), top * S], [xR(bottom), bottom * S], [xL(bottom), bottom * S]],
    lin(c, 0, top * S, 0, bottom * S, [[0, "rgba(10,14,28,.6)"], [0.5, "#0e1528"], [1, "#141c34"]]), "#2fd6ff", 4);
  /* Lane dividers. */
  for (let k = 1; k < 4; k++) {
    const f = k / 4;
    c.strokeStyle = "rgba(255,255,255,.18)";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(xL(top) + (xR(top) - xL(top)) * f, top * S);
    c.lineTo(xL(bottom) + (xR(bottom) - xL(bottom)) * f, bottom * S);
    c.stroke();
  }
  /* The hit line. */
  glow(c, "#ffffff", 16, () => {
    c.strokeStyle = "rgba(255,255,255,.85)";
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(xL(hit), hit * S);
    c.lineTo(xR(hit), hit * S);
    c.stroke();
  });
}

/** A frame gem: 120×80 at 2×, lane-coloured, with a tiny frame drawn on top. */
function gem(c: Ctx, k: number) {
  const [l, d] = LANE_COLORS[k];
  oval(c, 60, 52, 54, 22, 0, "rgba(0,0,0,.45)", null);
  oval(c, 60, 40, 54, 26, 0, lin(c, 0, 14, 0, 66, [[0, "#ffffff"], [0.25, l], [1, d]]), OUT, 4);
  oval(c, 60, 34, 38, 14, 0, rgba("#ffffff", 0.45), null);
  /* A tiny frame: header | data | FCS. */
  rrect(c, 32, 30, 56, 16, 3, "#0a0e18", "#ffffff", 2);
  rrect(c, 34, 32, 12, 12, 2, "#3d8bff", null);
  rrect(c, 48, 32, 24, 12, 2, "#b48cff", null);
  rrect(c, 74, 32, 12, 12, 2, "#3ddc84", null);
}

function badGem(c: Ctx) {
  oval(c, 60, 52, 54, 22, 0, "rgba(0,0,0,.45)", null);
  oval(c, 60, 40, 54, 26, 0, lin(c, 0, 14, 0, 66, [[0, "#ffd0d0"], [0.3, "#5a1a2a"], [1, "#1a0508"]]), "#ff3d71", 4);
  line(c, [[28, 30], [44, 42], [38, 52]], "#ff3d71", 3);
  line(c, [[86, 28], [74, 40], [84, 50]], "#ff3d71", 3);
  c.fillStyle = "#ff8fb1";
  c.font = "900 20px ui-monospace, monospace";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("CRC ✗", 60, 41);
}

function fret(c: Ctx, k: number, lit: boolean) {
  const [l, d, ] = LANE_COLORS[k];
  oval(c, 60, 50, 52, 22, 0, "rgba(0,0,0,.5)", null);
  oval(c, 60, 40, 52, 26, 0, metal(c, 8, 104, "#3a4256"), OUT, 4);
  oval(c, 60, 38, 38, 17, 0, lit ? lin(c, 0, 20, 0, 56, [[0, "#ffffff"], [0.4, l], [1, d]]) : lin(c, 0, 20, 0, 56, [[0, rgba(l, 0.5)], [1, rgba(d, 0.5)]]), OUT, 3);
  if (lit) glow(c, l, 20, () => oval(c, 60, 36, 26, 10, 0, rgba("#ffffff", 0.7), null));
}

function hub(c: Ctx) {
  rrect(c, 10, 60, 220, 70, 12, lin(c, 0, 60, 0, 130, [[0, "#c8d2e6"], [0.3, "#6a768e"], [1, "#1a2030"]]), OUT, 4);
  for (let i = 0; i < 8; i++) rrect(c, 24 + i * 25, 98, 16, 14, 2, "#05070c", null);
  c.fillStyle = "#0a0e18";
  c.font = "900 22px Inter, Arial, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("HUB", 120, 78);
}

function sw(c: Ctx) {
  rrect(c, 10, 60, 220, 70, 12, lin(c, 0, 60, 0, 130, [[0, "#5ad1ff"], [0.3, "#1f6a9a"], [1, "#0a1a2a"]]), OUT, 4);
  for (let i = 0; i < 8; i++) {
    rrect(c, 24 + i * 25, 98, 16, 14, 2, "#05070c", null);
    glow(c, "#00f5a0", 5, () => ball(c, 32 + i * 25, 90, 2.5, "#80ffd0", null));
  }
  line(c, [[80, 76], [160, 76]], "#ffffff", 4);
  shape(c, [[160, 70], [172, 76], [160, 82]], "#ffffff", null);
  shape(c, [[80, 70], [68, 76], [80, 82]], "#ffffff", null);
}

function ap(c: Ctx) {
  ball(c, 120, 110, 50, rad(c, 120, 110, 50, [[0, "#ffffff"], [0.8, "#dfe6f0"], [1, "#8a96ae"]], 104, 96), OUT, 4);
  glow(c, "#2fd6ff", 10, () => ball(c, 120, 110, 10, "#2fd6ff", null));
  for (let i = 0; i < 3; i++) {
    c.strokeStyle = rgba("#2fd6ff", 0.9 - i * 0.25);
    c.lineWidth = 6;
    c.beginPath();
    c.arc(120, 110, 66 + i * 22, Math.PI * 1.2, Math.PI * 1.8);
    c.stroke();
  }
}

function serial(c: Ctx) {
  for (const x of [50, 190]) {
    ball(c, x, 100, 40, rad(c, x, 100, 40, [[0, "#5ad1ff"], [1, "#1f5c9a"]], x - 10, 90), OUT, 4);
    line(c, [[x - 22, 100], [x + 22, 100]], "#ffffff", 4);
    line(c, [[x, 78], [x, 122]], "#ffffff", 4);
  }
  c.strokeStyle = "#ffb84d";
  c.lineWidth = 6;
  c.setLineDash([14, 8]);
  c.beginPath();
  c.moveTo(90, 100);
  c.bezierCurveTo(110, 60, 130, 140, 150, 100);
  c.stroke();
  c.setLineDash([]);
}

function star(c: Ctx) {
  glow(c, "#ffffff", 16, () => shape(c, Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 14 : 34;
    return [40 + Math.cos(a) * r, 40 + Math.sin(a) * r] as [number, number];
  }), "#ffffff", null));
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "fh-stage", 1920, 1200, stage);
  canvasTexture(scene, "fh-highway", 1920, 1200, highway);
  for (let k = 0; k < 4; k++) {
    canvasTexture(scene, `fh-gem-${k}`, 120, 80, (c) => gem(c, k));
    canvasTexture(scene, `fh-fret-${k}`, 240, 80, (c) => {
      fret(c, k, false);
      c.save();
      c.translate(120, 0);
      fret(c, k, true);
      c.restore();
    }, [{ name: "off", x: 0, y: 0, w: 120, h: 80 }, { name: "on", x: 120, y: 0, w: 120, h: 80 }]);
  }
  canvasTexture(scene, "fh-bad", 120, 80, badGem);
  canvasTexture(scene, "fh-hub", 240, 160, hub);
  canvasTexture(scene, "fh-switch", 240, 160, sw);
  canvasTexture(scene, "fh-wifi", 240, 160, ap);
  canvasTexture(scene, "fh-serial", 240, 160, serial);
  canvasTexture(scene, "fh-star", 80, 80, star);
  canvasTexture(scene, "fh-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
  void glint;
}
