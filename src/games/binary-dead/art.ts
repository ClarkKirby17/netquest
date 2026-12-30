import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, limb, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   BINARY OF THE DEAD ART, painted at 2×

   The server-room corridor at night (racks down both sides, a
   flickering exit sign, a vanishing point), three kinds of zombie
   process (a hoodie student, an IT tech with a lanyard, a suit with a
   tie), each with two shamble frames, glowing glitch eyes and no gore:
   they dissolve into bits. The player's blaster at the bottom, a
   muzzle flash, hearts.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const BG_W = 1920;
export const BG_H = 1200;

function corridor(c: Ctx) {
  const W = BG_W;
  const H = BG_H;
  const vx = W / 2;
  const vy = 460;
  rrect(c, 0, 0, W, H, 0, lin(c, 0, 0, 0, H, [[0, "#05070f"], [0.4, "#0a1020"], [1, "#04060c"]]), null);
  /* Ceiling and floor planes. */
  shape(c, [[0, 0], [W, 0], [vx + 180, vy - 120], [vx - 180, vy - 120]], lin(c, 0, 0, 0, vy, [[0, "#0e1528"], [1, "#060a14"]]), null);
  shape(c, [[0, H], [W, H], [vx + 180, vy + 80], [vx - 180, vy + 80]], lin(c, 0, vy, 0, H, [[0, "#060a14"], [1, "#141c30"]]), null);
  /* Floor tiles converging. */
  c.strokeStyle = "rgba(47,214,255,.10)";
  c.lineWidth = 2;
  for (let i = -8; i <= 8; i++) {
    c.beginPath();
    c.moveTo(vx + i * 22, vy + 80);
    c.lineTo(vx + i * 260, H);
    c.stroke();
  }
  for (let k = 1; k < 10; k++) {
    const t = Math.pow(k / 10, 1.8);
    const y = vy + 80 + t * (H - vy - 80);
    const half = 180 + t * (W / 2 - 180);
    c.beginPath();
    c.moveTo(vx - half, y);
    c.lineTo(vx + half, y);
    c.stroke();
  }
  /* Ceiling lights. */
  for (let k = 1; k < 7; k++) {
    const t = Math.pow(k / 7, 1.7);
    const y = vy - 120 - t * (vy - 120);
    const w = 30 + t * 240;
    glow(c, "#9fe8ff", 8 + t * 20, () => rrect(c, vx - w / 2, y - 4 - t * 8, w, 6 + t * 14, 4, rgba("#cff6ff", 0.5 + t * 0.4), null));
  }
  /* Server racks down both walls. */
  for (const side of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const t0 = Math.pow(k / 7, 1.6);
      const t1 = Math.pow((k + 0.85) / 7, 1.6);
      const x0 = vx + side * (180 + t0 * (W / 2 - 180));
      const x1 = vx + side * (180 + t1 * (W / 2 - 180));
      const top0 = vy - 120 - t0 * (vy - 120) * 0.9;
      const top1 = vy - 120 - t1 * (vy - 120) * 0.9;
      const bot0 = vy + 80 + t0 * (H - vy - 80);
      const bot1 = vy + 80 + t1 * (H - vy - 80);
      shape(c, [[x0, top0], [x1, top1], [x1, bot1], [x0, bot0]], lin(c, x0, 0, x1, 0, [[0, "#1a2236"], [1, "#0c111e"]]), "#04060c", 2);
      const rows = 9;
      for (let r = 1; r < rows; r++) {
        const f = r / rows;
        const ya = top0 + (bot0 - top0) * f;
        const yb = top1 + (bot1 - top1) * f;
        c.strokeStyle = "rgba(0,0,0,.5)";
        c.lineWidth = 1 + t1 * 3;
        c.beginPath();
        c.moveTo(x0, ya);
        c.lineTo(x1, yb);
        c.stroke();
        const lx = x0 + (x1 - x0) * 0.2;
        const ly = ya + (yb - ya) * 0.2 + 4 + t1 * 8;
        const col = (k + r) % 5 === 0 ? "#ff3d71" : (k * r) % 3 === 0 ? "#ffb84d" : "#00f5a0";
        glow(c, col, 4 + t1 * 8, () => ball(c, lx, ly, 1 + t1 * 3, col, null));
      }
    }
  }
  /* The far door with an exit sign. */
  rrect(c, vx - 70, vy - 110, 140, 190, 4, lin(c, 0, vy - 110, 0, vy + 80, [[0, "#141c30"], [1, "#05070f"]]), "#2a3650", 3);
  glow(c, "#3ddc84", 14, () => rrect(c, vx - 40, vy - 140, 80, 22, 3, "#0a3a1a", "#3ddc84", 2));
  c.fillStyle = "#7dffb0";
  c.font = "900 15px Inter, Arial, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("EXIT", vx, vy - 129);
  /* A fog glow at the far end. */
  c.fillStyle = rad(c, vx, vy, 520, [[0, "rgba(47,214,255,.14)"], [1, "rgba(47,214,255,0)"]]);
  c.fillRect(0, 0, W, H);
}

type Look = { skin: string; shirt: [string, string]; pants: string; hair: string; extra: "hood" | "lanyard" | "tie" };
const LOOKS: Look[] = [
  { skin: "#9fd8a0", shirt: ["#8a5ad8", "#3a1a6a"], pants: "#2a3346", hair: "#1a1208", extra: "hood" },
  { skin: "#a8e0c0", shirt: ["#3d8bff", "#12306a"], pants: "#3a3f4e", hair: "#4a2a10", extra: "lanyard" },
  { skin: "#b8e0a8", shirt: ["#5a6478", "#1a2030"], pants: "#141824", hair: "#2a2a2a", extra: "tie" },
];

/** A zombie process, 200 × 320 at 2×. Arms out, shambling; no gore: glitchy and green. */
function zombie(c: Ctx, ox: number, look: Look, f: number) {
  const cx = ox + 100;
  const sway = f ? 6 : -6;
  oval(c, cx, 308, 60, 10, 0, "rgba(0,0,0,.45)", null);
  /* Legs. */
  limb(c, [[cx - 18, 200], [cx - 22 + sway, 250], [cx - 20 + sway, 298]], 26, look.pants, rgba("#ffffff", 0.15));
  limb(c, [[cx + 18, 200], [cx + 22 - sway, 250], [cx + 22 - sway, 298]], 26, look.pants, rgba("#ffffff", 0.15));
  for (const [x, d] of [[cx - 20 + sway, -1], [cx + 22 - sway, 1]] as const) rrect(c, x - 16 + d * 4, 290, 32, 14, 6, "#120c08", OUT, 3);
  /* Torso. */
  shape(c, [[cx - 46, 112], [cx + 46, 112], [cx + 40, 210], [cx - 40, 210]], lin(c, cx - 46, 0, cx + 46, 0, [[0, look.shirt[0]], [0.6, look.shirt[1]], [1, "#05070c"]]), OUT, 4);
  /* A torn sleeve and some glitch pixels instead of wounds. */
  for (let i = 0; i < 7; i++) rrect(c, cx - 34 + ((i * 37) % 68), 128 + ((i * 23) % 70), 8, 8, 1, i % 2 ? "#00f5a0" : "#ff3d9a", null);
  if (look.extra === "hood") shape(c, [[cx - 40, 116], [cx - 30, 70], [cx, 56], [cx + 30, 70], [cx + 40, 116], [cx + 18, 104], [cx - 18, 104]], lin(c, 0, 56, 0, 116, [[0, look.shirt[0]], [1, look.shirt[1]]]), OUT, 4);
  if (look.extra === "lanyard") {
    line(c, [[cx - 18, 114], [cx, 158], [cx + 18, 114]], "#ffb84d", 4);
    rrect(c, cx - 12, 156, 24, 30, 3, "#f4f8ff", OUT, 2.5);
    rrect(c, cx - 9, 160, 18, 8, 2, "#2fd6ff", null);
  }
  if (look.extra === "tie") {
    shape(c, [[cx - 8, 114], [cx + 8, 114], [cx + 6, 124], [cx + 12, 176], [cx, 190], [cx - 12, 176], [cx - 6, 124]], "#c8202a", OUT, 2.5);
  }
  /* Arms reaching forward (toward the player: down and out). */
  limb(c, [[cx - 42, 124], [cx - 70, 150 + sway], [cx - 78, 186 + sway]], 22, look.shirt[1], look.skin);
  limb(c, [[cx + 42, 124], [cx + 70, 150 - sway], [cx + 78, 186 - sway]], 22, look.shirt[1], look.skin);
  for (const [x, y] of [[cx - 78, 190 + sway], [cx + 78, 190 - sway]]) ball(c, x, y, 13, lin(c, 0, y - 13, 0, y + 13, [[0, look.skin], [1, "#4a7a50"]]), OUT, 3);
  /* Head. */
  ball(c, cx, 76, 40, lin(c, 0, 36, 0, 116, [[0, look.skin], [1, "#4a8a5a"]]), OUT, 4);
  if (look.extra !== "hood") shape(c, [[cx - 40, 70], [cx - 34, 40], [cx, 30], [cx + 34, 40], [cx + 40, 70], [cx + 20, 52], [cx - 20, 52]], look.hair, OUT, 3);
  /* Glowing glitch eyes, a slack mouth, dark circles. */
  for (const d of [-1, 1]) {
    oval(c, cx + d * 15, 78, 11, 9, 0, "#1a2a1a", null);
    glow(c, "#fff27a", 14, () => ball(c, cx + d * 15, 78, 5, "#fff6c0", null));
  }
  rrect(c, cx - 14, 98, 28, 10, 5, "#1a0a10", OUT, 2.5);
  for (let i = 0; i < 3; i++) rrect(c, cx - 10 + i * 8, 98, 5, 4, 1, "#e8ecd0", null);
  /* A process tag. */
  rrect(c, cx + 22, 46, 44, 18, 4, "#0a0e18", "#00f5a0", 2);
  c.fillStyle = "#00f5a0";
  c.font = "900 11px ui-monospace, monospace";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("PID ✗", cx + 44, 55);
  glint(c, cx - 18, 52, 7, 0.35);
}

function blaster(c: Ctx) {
  /* A chunky sci-fi blaster seen from behind the player's right shoulder. */
  shape(c, [[140, 400], [210, 240], [300, 230], [340, 260], [300, 420]], lin(c, 140, 0, 340, 0, [[0, "#f2c29a"], [1, "#b07650"]]), OUT, 4);
  shape(c, [[120, 260], [260, 120], [360, 150], [400, 220], [270, 330]], metal(c, 120, 280, "#3a4660"), OUT, 5);
  shape(c, [[250, 130], [330, 70], [380, 90], [360, 150]], metal(c, 250, 130, "#5a6a8a"), OUT, 4);
  for (let i = 0; i < 4; i++) glow(c, "#2fd6ff", 8, () => rrect(c, 200 + i * 30, 230 - i * 26, 20, 8, 3, "#9ff0ff", null));
  glow(c, "#00f5a0", 12, () => ball(c, 352, 92, 10, "#80ffd0", OUT, 2));
  rrect(c, 150, 200, 70, 30, 6, "#0a0e18", "#2fd6ff", 2);
  c.fillStyle = "#2fd6ff";
  c.font = "900 16px ui-monospace, monospace";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("0101", 185, 215);
}

function heart(c: Ctx, full: boolean) {
  const p = new Path2D("M20 34 L5 19 A9 9 0 0 1 20 8 A9 9 0 0 1 35 19 Z");
  c.fillStyle = full ? lin(c, 0, 6, 0, 34, [[0, "#ff8fb1"], [1, "#c81e50"]]) : "#2a3346";
  c.fill(p);
  c.strokeStyle = OUT;
  c.lineWidth = 3;
  c.stroke(p);
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "bd-corridor", BG_W, BG_H, corridor);
  LOOKS.forEach((look, k) => canvasTexture(scene, `bd-z${k}`, 400, 320, (c) => [0, 1].forEach((f) => zombie(c, f * 200, look, f)),
    [0, 1].map((f) => ({ name: `walk-${f}`, x: f * 200, y: 0, w: 200, h: 320 }))));
  canvasTexture(scene, "bd-blaster", 420, 420, blaster);
  canvasTexture(scene, "bd-heart-on", 40, 40, (c) => heart(c, true));
  canvasTexture(scene, "bd-heart-off", 40, 40, (c) => heart(c, false));
  canvasTexture(scene, "bd-flash", 128, 128, (c) => glow(c, "#9ff0ff", 30, () => ball(c, 64, 64, 30, rad(c, 64, 64, 34, [[0, "#ffffff"], [0.5, "#9ff0ff"], [1, "rgba(47,214,255,0)"]]), null)));
  canvasTexture(scene, "bd-bit0", 24, 28, (c) => {
    c.fillStyle = "#00f5a0";
    c.font = "900 24px ui-monospace, monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("0", 12, 14);
  });
  canvasTexture(scene, "bd-bit1", 24, 28, (c) => {
    c.fillStyle = "#9ff0ff";
    c.font = "900 24px ui-monospace, monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("1", 12, 14);
  });
}
