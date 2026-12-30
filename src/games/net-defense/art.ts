import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, OUT, oval, rad, rgba, rrect, shape, smooth, type Ctx } from "../core/paint";
import type { Kind, Tower } from "@/lib/skill/net-defense";

/* ══════════════════════════════════════════════════════════════
   NET DEFENSE ART, painted at 2×

   A lane tower defense map (1280×760): a glowing cable path from THE
   INTERNET (left) winding through the company network to the SERVERS
   (right), build spots beside it, a dashed second link to the servers
   for the backup link, the 6 defenses (each a painted badge) and the
   threats (virus, spyware's eye, a hooded threat actor, a flood block,
   a zero-day bolt and an eavesdropping spider).
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const W = 1280;
export const H = 760;
export const BOARD_TOP = 104;
export const TOOL_Y = 664;

/** The threats' path, from the internet gate to the servers. */
export const PATH: [number, number][] = [
  [30, 190], [300, 190], [300, 520], [560, 520], [560, 250], [840, 250], [840, 560], [1060, 560], [1060, 330], [1190, 330],
];
/** Where on the path (0..1) zero-day attacks appear: a hole nobody knew about. */
export const ZERO_AT = 0.42;
/** Build spots beside the path. The last one is the 2nd-link spot (backup link only). */
export const SPOTS: { x: number; y: number }[] = [
  { x: 170, y: 132 }, { x: 170, y: 252 }, { x: 236, y: 400 }, { x: 370, y: 300 }, { x: 370, y: 440 }, { x: 430, y: 592 },
  { x: 480, y: 360 }, { x: 640, y: 330 }, { x: 640, y: 450 }, { x: 760, y: 360 }, { x: 920, y: 330 },
  { x: 920, y: 470 }, { x: 760, y: 610 }, { x: 980, y: 630 }, { x: 980, y: 420 }, { x: 1140, y: 450 }, { x: 1140, y: 240 },
  { x: 1220, y: 470 },
];
export const BACKUP_SPOT = SPOTS.length - 1;
/** The point on the path where zero-days appear. */
export function zeroPoint() {
  const seg = PATH.slice(1).map((p, i) => Math.hypot(p[0] - PATH[i][0], p[1] - PATH[i][1]));
  let left = seg.reduce((a, b) => a + b, 0) * ZERO_AT;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) {
      const t = left / seg[i];
      return { x: PATH[i][0] + (PATH[i + 1][0] - PATH[i][0]) * t, y: PATH[i][1] + (PATH[i + 1][1] - PATH[i][1]) * t };
    }
    left -= seg[i];
  }
  return { x: PATH[0][0], y: PATH[0][1] };
}
export const SERVERS = { x: 1220, y: 330 };
export const GATE = { x: 54, y: 190 };

const S = 2;

function label(c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 900, align: CanvasTextAlign = "center") {
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.lineWidth = Math.max(3, size / 4);
  c.strokeStyle = OUT;
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

function server(c: Ctx, x: number, y: number) {
  oval(c, x, y + 36, 26, 7, 0, "rgba(0,0,0,.4)", null);
  rrect(c, x - 24, y - 36, 48, 72, 6, lin(c, x - 24, 0, x + 24, 0, [[0, "#3a4256"], [1, "#1a2030"]]), OUT, 4);
  for (let i = 0; i < 4; i++) {
    rrect(c, x - 18, y - 28 + i * 16, 36, 10, 2, "#0a0e18", null);
    glow(c, "#3ddc84", 5, () => ball(c, x + 12, y - 23 + i * 16, 2.5, "#7dff9a", null));
  }
}

function cloudShape(c: Ctx, x: number, y: number, w: number, fill: string | CanvasGradient) {
  const r = w / 4;
  c.beginPath();
  c.arc(x - r * 1.2, y + r * 0.2, r * 0.9, 0, Math.PI * 2);
  c.arc(x - r * 0.3, y - r * 0.5, r * 1.15, 0, Math.PI * 2);
  c.arc(x + r * 0.8, y - r * 0.2, r, 0, Math.PI * 2);
  c.arc(x + r * 1.5, y + r * 0.35, r * 0.75, 0, Math.PI * 2);
  c.rect(x - r * 1.9, y + r * 0.1, r * 3.7, r * 0.9);
  c.fillStyle = fill;
  c.fill();
}

function board(c: Ctx) {
  const w = W * S;
  const h = H * S;
  rrect(c, 0, 0, w, h, 0, lin(c, 0, 0, 0, h, [[0, "#0a1428"], [1, "#050912"]]), null);
  for (let x = 0; x < w; x += 40) line(c, [[x, 0], [x, h]], "rgba(47,214,255,.05)", 2);
  for (let y = 0; y < h; y += 40) line(c, [[0, y], [w, y]], "rgba(47,214,255,.05)", 2);
  /* Soft areas: the internet (left) and the company (right of it). */
  rrect(c, 8 * S, 112 * S, 250 * S, 540 * S, 24, rgba("#b48cff", 0.06), rgba("#b48cff", 0.35), 3);
  label(c, "THE INTERNET", 22 * S, 126 * S, 18, "#b48cff", 900, "left");
  rrect(c, 272 * S, 112 * S, 1000 * S, 540 * S, 24, rgba("#2fd6ff", 0.04), rgba("#2fd6ff", 0.3), 3);
  label(c, "YOUR COMPANY NETWORK", 286 * S, 126 * S, 18, "#7fe6ff", 900, "left");
  /* The 2nd link (dashed) from the core to the servers. */
  c.save();
  c.setLineDash([18, 14]);
  line(c, [[1060 * S, 560 * S], [1220 * S, 560 * S], [1220 * S, 380 * S]], "rgba(159,208,255,.5)", 8);
  c.restore();
  label(c, "2nd link", 1220 * S, 506 * S, 16, "#9fd0ff");
  /* The path: a fat glowing cable road. */
  const pts = PATH.map(([x, y]) => [x * S, y * S] as [number, number]);
  c.lineJoin = "round";
  c.lineCap = "round";
  line(c, pts, "rgba(0,0,0,.45)", 74);
  line(c, pts, "#1a2a48", 64);
  glow(c, "#2fd6ff", 18, () => line(c, pts, "rgba(47,214,255,.55)", 6));
  c.save();
  c.setLineDash([10, 22]);
  line(c, pts, "rgba(233,251,255,.35)", 3);
  c.restore();
  /* Zero-day hole: where attacks nobody knew about pop out. */
  const z = zeroPoint();
  glow(c, "#ffd23d", 16, () => ball(c, z.x * S, z.y * S, 22, "#1a1200", "#ffd23d", 4));
  label(c, "?", z.x * S, (z.y + 1) * S, 26, "#ffd23d");
  label(c, "unknown hole", (z.x - 34) * S, z.y * S, 22, "#ffd23d", 900, "right");
  /* The gate and the servers. */
  glow(c, "#b48cff", 26, () => cloudShape(c, GATE.x * S, (GATE.y - 4) * S, 150, rad(c, GATE.x * S, GATE.y * S, 90, [[0, "#e9dcff"], [1, "#8a6ad8"]])));
  label(c, "INTERNET", GATE.x * S, (GATE.y + 2) * S, 16, "#2a1a5a");
  for (const dx of [-30, 0, 30]) server(c, (SERVERS.x + dx) * S, SERVERS.y * S);
  label(c, "SERVERS", SERVERS.x * S, (SERVERS.y - 52) * S, 20, "#7dff9a");
}

/* ─────────────────────────── spots and towers ─────────────────────────── */

function pad(c: Ctx, on: boolean) {
  const x = 48;
  const y = 48;
  shape(c, [0, 1, 2, 3, 4, 5].map((i) => [x + Math.cos((i / 6) * Math.PI * 2 + Math.PI / 6) * 42, y + Math.sin((i / 6) * Math.PI * 2 + Math.PI / 6) * 42] as [number, number]),
    on ? rad(c, x, y, 42, [[0, "rgba(255,226,122,.55)"], [1, "rgba(255,210,61,.15)"]]) : rad(c, x, y, 42, [[0, "rgba(47,214,255,.25)"], [1, "rgba(47,214,255,.05)"]]), on ? "#ffe27a" : "#2fd6ff", 4);
}

const TOWER_COLOR: Record<Tower, [string, string]> = {
  AV: ["#7dff9a", "#1f8a3a"], FW: ["#ff8a6a", "#a8302a"], IPS: ["#ffd23d", "#a87a10"], VPN: ["#c9a2ff", "#5a2ab0"],
  BKP: ["#9fd0ff", "#2f6aa8"], QOS: ["#ffb04a", "#a8601a"],
};

function tower(c: Ctx, t: Tower) {
  const [l, d] = TOWER_COLOR[t];
  const x = 48;
  const y = 48;
  oval(c, x, y + 34, 32, 8, 0, "rgba(0,0,0,.45)", null);
  ball(c, x, y, 38, rad(c, x, y, 38, [[0, l], [1, d]], x - 12, y - 14), OUT, 4);
  ball(c, x, y, 28, rgba("#000000", 0.25), null);
  c.save();
  c.translate(x, y);
  c.strokeStyle = "#ffffff";
  c.fillStyle = "#ffffff";
  c.lineWidth = 5;
  c.lineCap = "round";
  c.lineJoin = "round";
  switch (t) {
    case "AV":
      shape(c, [[-14, -16], [14, -16], [14, 2], [0, 18], [-14, 2]], "rgba(255,255,255,.95)", null);
      line(c, [[-6, 0], [-1, 6], [8, -6]], d, 5);
      break;
    case "FW":
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) rrect(c, -16 + k * 11 - (r % 2) * 5, -14 + r * 10, 10, 8, 1, "#ffffff", null);
      break;
    case "IPS":
      oval(c, 0, 0, 18, 10, 0, "rgba(255,255,255,.95)", null);
      ball(c, 0, 0, 6, d, null);
      break;
    case "VPN":
      rrect(c, -12, -2, 24, 18, 3, "#ffffff", null);
      c.beginPath();
      c.arc(0, -4, 8, Math.PI, 0);
      c.stroke();
      break;
    case "BKP":
      line(c, [[-16, -6], [16, -6]], "#ffffff", 5);
      c.setLineDash([5, 5]);
      line(c, [[-16, 8], [16, 8]], "#ffffff", 5);
      c.setLineDash([]);
      break;
    case "QOS":
      c.beginPath();
      c.arc(0, 6, 16, Math.PI, 0);
      c.stroke();
      line(c, [[0, 6], [10, -6]], "#ffffff", 5);
      break;
    default:
      break;
  }
  c.restore();
  glint(c, x - 16, y - 20, 5, 0.7);
}

/* ─────────────────────────── threats (96×96) ─────────────────────────── */

function virus(c: Ctx) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    line(c, [[48 + Math.cos(a) * 24, 48 + Math.sin(a) * 24], [48 + Math.cos(a) * 38, 48 + Math.sin(a) * 38]], "#3ddc84", 6);
    ball(c, 48 + Math.cos(a) * 40, 48 + Math.sin(a) * 40, 5, "#7dff9a", OUT, 2);
  }
  ball(c, 48, 48, 26, rad(c, 48, 48, 26, [[0, "#b8ffcc"], [1, "#1f8a3a"]], 40, 40), OUT, 3);
  ball(c, 40, 44, 5, "#05070c", null);
  ball(c, 56, 44, 5, "#05070c", null);
  line(c, [[38, 58], [48, 54], [58, 58]], "#05070c", 3);
}
function spyware(c: Ctx) {
  oval(c, 48, 48, 40, 24, 0, rad(c, 48, 48, 40, [[0, "#ffffff"], [1, "#c8c8e0"]]), OUT, 4);
  ball(c, 48, 48, 16, rad(c, 48, 48, 16, [[0, "#b48cff"], [1, "#3a1a7a"]]), OUT, 3);
  ball(c, 48, 48, 7, "#05070c", null);
  glint(c, 42, 42, 4);
}
function hacker(c: Ctx) {
  smooth(c, [[48, 6], [80, 30], [84, 90], [12, 90], [16, 30]], lin(c, 0, 6, 0, 90, [[0, "#3a3a52"], [1, "#12121e"]]), OUT, 4);
  oval(c, 48, 44, 18, 20, 0, "#05070c", null);
  glow(c, "#ff3d71", 10, () => {
    ball(c, 41, 42, 4, "#ff6b8e", null);
    ball(c, 55, 42, 4, "#ff6b8e", null);
  });
}
function flood(c: Ctx) {
  for (let i = 0; i < 7; i++) {
    const x = 20 + (i % 3) * 28;
    const y = 22 + Math.floor(i / 3) * 26;
    rrect(c, x - 12, y - 9, 24, 18, 4, lin(c, 0, y - 9, 0, y + 9, [[0, "#ff8a6a"], [1, "#a8302a"]]), OUT, 2);
  }
}
function zeroday(c: Ctx) {
  glow(c, "#ffd23d", 14, () => shape(c, [[56, 4], [22, 54], [44, 54], [34, 92], [76, 36], [52, 36], [64, 4]], lin(c, 0, 4, 0, 92, [[0, "#fff6a0"], [1, "#ffb000"]]), OUT, 4));
  label(c, "0", 48, 50, 22, "#a83000");
}
function eaves(c: Ctx) {
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(c, [[48 + s * 14, 50 + i * 8], [48 + s * 38, 34 + i * 16], [48 + s * 44, 70 + i * 6]], "#3a3a52", 5);
  ball(c, 48, 52, 20, rad(c, 48, 52, 20, [[0, "#6a6a8a"], [1, "#1a1a2a"]]), OUT, 3);
  glow(c, "#2fd6ff", 8, () => {
    ball(c, 42, 48, 4, "#7fe6ff", null);
    ball(c, 54, 48, 4, "#7fe6ff", null);
  });
  /* Headphones. */
  c.strokeStyle = OUT;
  c.lineWidth = 5;
  c.beginPath();
  c.arc(48, 46, 20, Math.PI * 1.1, Math.PI * 1.9);
  c.stroke();
}

export const THREAT_TEX: Record<Kind, string> = { VIRUS: "nd-virus", SPYWARE: "nd-spy", HACKER: "nd-hacker", DOS: "nd-flood", ZERODAY: "nd-zero", SNOOP: "nd-eaves" };

export function makeArt(scene: Phaser.Scene, towers: readonly Tower[]) {
  canvasTexture(scene, "nd-board", W * S, H * S, board);
  canvasTexture(scene, "nd-pad", 96, 96, (c) => pad(c, false));
  canvasTexture(scene, "nd-pad-on", 96, 96, (c) => pad(c, true));
  for (const t of towers) canvasTexture(scene, `nd-t-${t}`, 96, 96, (c) => tower(c, t));
  canvasTexture(scene, "nd-virus", 96, 96, virus);
  canvasTexture(scene, "nd-spy", 96, 96, spyware);
  canvasTexture(scene, "nd-hacker", 96, 96, hacker);
  canvasTexture(scene, "nd-flood", 96, 96, flood);
  canvasTexture(scene, "nd-zero", 96, 96, zeroday);
  canvasTexture(scene, "nd-eaves", 96, 96, eaves);
  canvasTexture(scene, "nd-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
