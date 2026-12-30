import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, limb, lin, line, metal, OUT, oval, rad, rrect, shape, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   BROADCAST BOMBER ART: a LAN floor seen from above, painted at 2×
   (scale 0.5): 80 px tiles, 40 in the game.

   Floor, rack pillars, cable crates, the ARP bomb (FF:FF broadcast),
   the blast, the courier bot (4 directions, walking, carrying a frame),
   storm bugs, the devices (router, switch, PCs, printer, server),
   power-ups.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
const S = 80;

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 900) {
  c.fillStyle = color;
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(s, x, y);
}

function floor(c: Ctx, alt: boolean) {
  rrect(c, 0, 0, S, S, 0, alt ? "#16233a" : "#142036", null);
  c.strokeStyle = "rgba(47,214,255,.08)";
  c.lineWidth = 2;
  c.strokeRect(1, 1, S - 2, S - 2);
  /* Circuit traces. */
  line(c, alt ? [[8, 20], [30, 20], [38, 28], [72, 28]] : [[10, 60], [44, 60], [52, 52], [70, 52]], "rgba(0,245,160,.12)", 3);
  ball(c, alt ? 72 : 70, alt ? 28 : 52, 3, "rgba(0,245,160,.25)", null);
}

function pillar(c: Ctx) {
  rrect(c, 2, 2, S - 4, S - 4, 8, lin(c, 0, 0, S, S, [[0, "#3a4660"], [1, "#151c2c"]]), OUT, 3);
  rrect(c, 8, 8, S - 16, 12, 4, "#4a5a7a", null);
  for (let i = 0; i < 4; i++) {
    rrect(c, 12, 26 + i * 12, S - 24, 8, 2, "#0a0e18", "#2a3650", 1.5);
    for (let k = 0; k < 3; k++) glow(c, k === 1 ? "#ffb84d" : "#00f5a0", 4, () => ball(c, 18 + k * 7, 30 + i * 12, 1.5, k === 1 ? "#ffd08a" : "#80ffd0", null));
  }
}

function crate(c: Ctx) {
  rrect(c, 4, 6, S - 8, S - 10, 6, lin(c, 0, 6, 0, S, [[0, "#c89a5a"], [1, "#7a5226"]]), OUT, 3);
  line(c, [[4, 40], [S - 4, 40]], "#5a3a14", 3);
  line(c, [[40, 6], [40, S - 4]], "#5a3a14", 3);
  rrect(c, 14, 14, 20, 14, 2, "#e8d8b0", OUT, 1.5);
  text(c, "Cat6", 24, 21, 8, "#3a2a10");
  /* A cable coil poking out. */
  c.save();
  c.strokeStyle = "#3d8bff";
  c.lineWidth = 4;
  c.beginPath();
  c.arc(58, 58, 9, 0, Math.PI * 1.6);
  c.stroke();
  c.restore();
  glint(c, 12, 12, 4, 0.4);
}

function bomb(c: Ctx, ox: number, f: number) {
  const cx = ox + 40;
  oval(c, cx, 68, 20, 6, 0, "rgba(0,0,0,.4)", null);
  ball(c, cx, 44, 24 + f, rad(c, cx, 44, 26, [[0, "#5a6a8a"], [0.6, "#1a2236"], [1, "#05070c"]], cx - 8, 36), OUT, 3);
  rrect(c, cx - 18, 38, 36, 14, 4, "#ffd23d", OUT, 2);
  text(c, "FF:FF", cx, 45, 10, "#1a1208");
  line(c, [[cx + 8, 22], [cx + 16, 12], [cx + 22, 10]], "#c8a06a", 3);
  glow(c, "#ffb84d", 10, () => ball(c, cx + 23, 9, 3 + f * 2, f ? "#fff27a" : "#ffb84d", null));
  glint(c, cx - 10, 34, 5, 0.6);
}

function courier(c: Ctx, ox: number, dir: number, step: number) {
  /* A little courier bot with a frame envelope on its back. dir 0 down 1 up 2 side. */
  const cx = ox + 40;
  const k = step ? 3 : -3;
  oval(c, cx, 70, 18, 5, 0, "rgba(0,0,0,.35)", null);
  for (const d of [-1, 1]) limb(c, [[cx + d * 8, 54], [cx + d * 8 + (dir === 2 ? d * k : 0), 66 + (dir !== 2 ? d * k * 0.5 : 0)]], 7, "#2a3346", "#4a5468");
  rrect(c, cx - 17, 30, 34, 28, 10, lin(c, cx - 17, 0, cx + 17, 0, [[0, "#9ff0ff"], [0.5, "#2fd6ff"], [1, "#0a6a8a"]]), OUT, 2.5);
  if (dir !== 1) rrect(c, cx - 9, 40, 18, 10, 3, "#0a1a2a", null);
  ball(c, cx, 22, 15, lin(c, 0, 8, 0, 36, [[0, "#e9fbff"], [1, "#8aa6c4"]]), OUT, 2.5);
  if (dir === 0) {
    rrect(c, cx - 10, 17, 20, 9, 4, "#0a1a2a", null);
    glow(c, "#00f5a0", 6, () => {
      ball(c, cx - 4, 21, 2, "#80ffd0", null);
      ball(c, cx + 4, 21, 2, "#80ffd0", null);
    });
  } else if (dir === 2) {
    rrect(c, cx + 2, 17, 11, 9, 4, "#0a1a2a", null);
    glow(c, "#00f5a0", 6, () => ball(c, cx + 8, 21, 2, "#80ffd0", null));
  }
  line(c, [[cx, 7], [cx, 1]], "#8a96ae", 2);
  glow(c, "#ff3d71", 6, () => ball(c, cx, 1, 2.5, "#ff8fb1", null));
  glint(c, cx - 6, 14, 3, 0.7);
}

function bug(c: Ctx, ox: number, f: number) {
  const cx = ox + 40;
  oval(c, cx, 66, 18, 5, 0, "rgba(0,0,0,.35)", null);
  for (let i = 0; i < 3; i++) for (const d of [-1, 1]) line(c, [[cx + d * 10, 40 + i * 8], [cx + d * (22 + (f ? 3 : 0)), 34 + i * 10]], "#2a0a1a", 3);
  ball(c, cx, 44, 18, rad(c, cx, 44, 18, [[0, "#ff9ad0"], [0.6, "#ff3d71"], [1, "#6a0a2a"]], cx - 6, 38), OUT, 2.5);
  for (const d of [-1, 1]) glow(c, "#fff27a", 6, () => ball(c, cx + d * 7, 38, 3.5, "#fff6c0", OUT, 1.5));
  /* Little broadcast waves on its back. */
  for (let i = 0; i < 2; i++) {
    c.strokeStyle = "rgba(255,255,255,.6)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, 52, 6 + i * 5 + f * 2, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  }
}

function router(c: Ctx) {
  rrect(c, 6, 14, S - 12, S - 26, 10, lin(c, 0, 14, 0, S, [[0, "#5ad1ff"], [1, "#1f5c9a"]]), OUT, 3);
  for (let i = 0; i < 4; i++) rrect(c, 14 + i * 14, 50, 10, 8, 2, "#0a1a2a", null);
  line(c, [[20, 32], [60, 32]], "#ffffff", 4);
  line(c, [[40, 20], [40, 44]], "#ffffff", 4);
  for (const [x, y, dx, dy] of [[60, 32, -6, -5], [60, 32, -6, 5], [20, 32, 6, -5], [20, 32, 6, 5]]) line(c, [[x, y], [x + dx, y + dy]], "#ffffff", 4);
  for (const x of [16, 64]) line(c, [[x, 14], [x, 2]], "#8a96ae", 3);
  glow(c, "#00f5a0", 6, () => ball(c, 64, 2, 3, "#80ffd0", null));
}

function sw(c: Ctx) {
  rrect(c, 4, 22, S - 8, 36, 8, lin(c, 0, 22, 0, 58, [[0, "#c8d2e6"], [0.3, "#5a6a8a"], [1, "#1a2236"]]), OUT, 3);
  for (let i = 0; i < 8; i++) {
    rrect(c, 10 + i * 8, 40, 6, 6, 1, "#05070c", null);
    glow(c, "#00f5a0", 4, () => ball(c, 13 + i * 8, 34, 1.5, "#80ffd0", null));
  }
  line(c, [[24, 30], [56, 30]], "#ffffff", 2.5);
}

function pc(c: Ctx, tint: string) {
  rrect(c, 8, 8, 50, 38, 5, lin(c, 0, 8, 0, 46, [[0, "#c8d2e6"], [1, "#4a5470"]]), OUT, 2.5);
  rrect(c, 13, 13, 40, 28, 2, lin(c, 0, 13, 0, 41, [[0, tint], [1, "#05070c"]]), OUT, 1.5);
  rrect(c, 26, 46, 14, 8, 1, "#4a5470", OUT, 2);
  rrect(c, 16, 54, 34, 7, 2, "#6a768e", OUT, 2);
  rrect(c, 60, 14, 14, 46, 3, metal(c, 60, 14, "#3a4458"), OUT, 2);
  glow(c, "#00f5a0", 5, () => ball(c, 67, 20, 2, "#80ffd0", null));
}

function printer(c: Ctx) {
  rrect(c, 8, 26, S - 16, 34, 6, lin(c, 0, 26, 0, 60, [[0, "#e8ecf4"], [1, "#8a96ae"]]), OUT, 3);
  rrect(c, 18, 10, S - 36, 18, 2, "#f4f8ff", OUT, 2);
  rrect(c, 16, 56, S - 32, 12, 2, "#f4f8ff", OUT, 2);
  for (let i = 0; i < 3; i++) line(c, [[22, 60 + i * 3], [56, 60 + i * 3]], "#8a96ae", 1);
  glow(c, "#00f5a0", 5, () => ball(c, 60, 34, 2.5, "#80ffd0", null));
}

function server(c: Ctx) {
  rrect(c, 20, 4, 40, 70, 5, lin(c, 20, 0, 60, 0, [[0, "#8a96ae"], [0.3, "#3a4458"], [1, "#0d121c"]]), OUT, 3);
  for (let i = 0; i < 6; i++) {
    rrect(c, 25, 10 + i * 10, 30, 7, 1, "#0b0f1a", null);
    glow(c, "#00d9ff", 5, () => ball(c, 30, 13.5 + i * 10, 1.4, "#9ff0ff", null));
  }
}

function power(c: Ctx, kind: "bomb" | "fire" | "speed") {
  rrect(c, 4, 4, 56, 56, 10, lin(c, 0, 4, 0, 60, [[0, "#3a4a6a"], [1, "#141c2c"]]), "#ffd23d", 3);
  if (kind === "bomb") {
    ball(c, 30, 34, 14, "#1a2236", OUT, 2);
    text(c, "+", 46, 18, 18, "#ffd23d");
  } else if (kind === "fire") {
    glow(c, "#2fd6ff", 10, () => shape(c, [[32, 10], [44, 34], [36, 30], [38, 52], [22, 30], [30, 32]], "#9ff0ff", OUT, 2));
  } else {
    shape(c, [[14, 36], [34, 14], [32, 28], [48, 28], [28, 52], [30, 38]], "#ffd23d", OUT, 2);
  }
}

function frameIcon(c: Ctx) {
  rrect(c, 4, 10, 56, 40, 6, lin(c, 0, 10, 0, 50, [[0, "#8ab8ff"], [1, "#1f4aa8"]]), OUT, 3);
  line(c, [[4, 12], [32, 34], [60, 12]], "#e9fbff", 3);
  text(c, "FRAME", 32, 42, 9, "#ffffff");
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "ab-floor", S * 2, S, (c) => {
    floor(c, false);
    c.save();
    c.translate(S, 0);
    floor(c, true);
    c.restore();
  }, [{ name: "a", x: 0, y: 0, w: S, h: S }, { name: "b", x: S, y: 0, w: S, h: S }]);
  canvasTexture(scene, "ab-pillar", S, S, pillar);
  canvasTexture(scene, "ab-crate", S, S, crate);
  canvasTexture(scene, "ab-bomb", S * 2, S, (c) => [0, 1].forEach((f) => bomb(c, f * S, f)), [0, 1].map((f) => ({ name: `bomb-${f}`, x: f * S, y: 0, w: S, h: S })));
  /* Courier: down 0/1, up 0/1, side 0/1. */
  const cf = ["down-0", "down-1", "up-0", "up-1", "side-0", "side-1"];
  canvasTexture(scene, "ab-courier", S * cf.length, S, (c) => cf.forEach((n, i) => {
    const [d, s] = n.split("-");
    courier(c, i * S, d === "down" ? 0 : d === "up" ? 1 : 2, Number(s));
  }), cf.map((n, i) => ({ name: n, x: i * S, y: 0, w: S, h: S })));
  canvasTexture(scene, "ab-bug", S * 2, S, (c) => [0, 1].forEach((f) => bug(c, f * S, f)), [0, 1].map((f) => ({ name: `bug-${f}`, x: f * S, y: 0, w: S, h: S })));
  canvasTexture(scene, "ab-router", S, S, router);
  canvasTexture(scene, "ab-switch", S, S, sw);
  canvasTexture(scene, "ab-pc", S, S, (c) => pc(c, "#5ad1ff"));
  canvasTexture(scene, "ab-pc-a", S, S, (c) => pc(c, "#7dffb0"));
  canvasTexture(scene, "ab-printer", S, S, printer);
  canvasTexture(scene, "ab-server", S, S, server);
  canvasTexture(scene, "ab-pw-bomb", 64, 64, (c) => power(c, "bomb"));
  canvasTexture(scene, "ab-pw-fire", 64, 64, (c) => power(c, "fire"));
  canvasTexture(scene, "ab-pw-speed", 64, 64, (c) => power(c, "speed"));
  canvasTexture(scene, "ab-frame", 64, 60, frameIcon);
  canvasTexture(scene, "ab-blast", S, S, (c) => glow(c, "#2fd6ff", 16, () => rrect(c, 10, 10, S - 20, S - 20, 18, rad(c, 40, 40, 34, [[0, "#ffffff"], [0.5, "#9ff0ff"], [1, "rgba(47,214,255,.2)"]]), null)));
  canvasTexture(scene, "ab-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
