import type { JobKind } from "@/lib/skill/console-quest";

/* ══════════════════════════════════════════════════════════════
   CONSOLE QUEST: the job icons (what's wrong with each device),
   small pictures with no answer in them. Drawn on a 28×28 grid;
   art.ts paints them at 2× for sharpness.
   ══════════════════════════════════════════════════════════════ */

type Ctx = CanvasRenderingContext2D;

function glow(c: Ctx, color: string, blur: number, draw: () => void) {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = blur;
  draw();
  c.restore();
}

function line(c: Ctx, color: string, w: number, pts: [number, number][], close = false) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  if (close) c.closePath();
  c.stroke();
}

function poly(c: Ctx, color: string, pts: [number, number][]) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.closePath();
  c.fill();
}

function circle(c: Ctx, x: number, y: number, r: number, fill: string | null, strokeCol: string | null, w = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (strokeCol) {
    c.lineWidth = w;
    c.strokeStyle = strokeCol;
    c.stroke();
  }
}

function box(c: Ctx, x: number, y: number, w: number, h: number, col: string, fillA = 0.22, lw = 2) {
  c.fillStyle = alpha(col, fillA);
  c.fillRect(x, y, w, h);
  c.lineWidth = lw;
  c.strokeStyle = col;
  c.strokeRect(x, y, w, h);
}

const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/* ─────────────────────────── job problem icons (28×28, drawn at 2×) ─────────────────────────── */

const ICON_COL = "#e9fbff";
const BAD = "#ff3d71";

export function icon(c: Ctx, kind: JobKind) {
  const w = ICON_COL;
  glow(c, kind === "portdown" ? "#000" : BAD, 6, () => {
    switch (kind) {
      case "ping": {
        /* Sonar rings from a dot, nobody answering (a red X). */
        circle(c, 6, 14, 3, w, null);
        for (const r of [7, 12, 17]) {
          c.beginPath();
          c.arc(6, 14, r, -0.7, 0.7);
          c.strokeStyle = w;
          c.lineWidth = 1.8;
          c.stroke();
        }
        line(c, BAD, 2.4, [[19, 9], [25, 15]]);
        line(c, BAD, 2.4, [[25, 9], [19, 15]]);
        break;
      }
      case "trace": {
        /* A dotted path of hops that breaks off. */
        const pts: [number, number][] = [[3, 22], [10, 15], [16, 19], [22, 9]];
        pts.forEach(([x, y], i) => circle(c, x, y, 2.4, i < 3 ? w : null, i < 3 ? null : BAD, 2));
        c.setLineDash([2, 3]);
        line(c, w, 1.6, pts.slice(0, 3));
        c.setLineDash([]);
        c.fillStyle = BAD;
        c.font = "bold 10px monospace";
        c.fillText("?", 18, 26);
        break;
      }
      case "locked": {
        /* A crown behind a padlock. */
        poly(c, alpha(w, 0.3), [[4, 14], [8, 6], [14, 12], [20, 6], [24, 14]]);
        line(c, w, 1.8, [[4, 14], [8, 6], [14, 12], [20, 6], [24, 14]], true);
        box(c, 9, 15, 10, 9, BAD, 0.4, 1.8);
        c.beginPath();
        c.arc(14, 15, 4, Math.PI, 0);
        c.strokeStyle = BAD;
        c.stroke();
        break;
      }
      case "unsaved": {
        /* A floppy disk with a warning dot: RAM only. */
        box(c, 5, 4, 18, 20, w, 0.2, 1.8);
        box(c, 9, 4, 10, 6, w, 0.5, 1.2);
        box(c, 8, 15, 12, 9, w, 0.1, 1.2);
        circle(c, 22, 22, 4, BAD, null);
        break;
      }
      case "showrun": {
        /* Config lines and a magnifier with a question mark. */
        for (let i = 0; i < 4; i++) line(c, alpha(w, 0.6), 1.6, [[3, 5 + i * 5], [14 - (i % 2) * 4, 5 + i * 5]]);
        circle(c, 17, 15, 6, alpha(BAD, 0.2), w, 2);
        line(c, w, 2.6, [[21, 19], [26, 25]]);
        c.fillStyle = BAD;
        c.font = "bold 9px monospace";
        c.fillText("?", 15, 18);
        break;
      }
      case "reload": {
        /* A frozen power button (ice shards). */
        c.beginPath();
        c.arc(14, 15, 8, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6 + Math.PI * 2);
        c.strokeStyle = w;
        c.lineWidth = 2.2;
        c.stroke();
        line(c, w, 2.2, [[14, 4], [14, 13]]);
        for (const [x, y] of [[4, 4], [24, 6], [6, 25], [24, 24]]) line(c, "#9fe8ff", 1.6, [[x - 2, y], [x + 2, y], [x, y], [x, y - 2], [x, y + 2]]);
        break;
      }
      case "noname": {
        /* A blank name tag. */
        box(c, 3, 8, 22, 14, w, 0.15, 1.8);
        line(c, alpha(w, 0.4), 1.4, [[7, 17], [21, 17]]);
        c.fillStyle = BAD;
        c.font = "bold 9px monospace";
        c.fillText("?", 12, 15);
        circle(c, 14, 6, 2, null, w, 1.4);
        break;
      }
      case "nosecret": {
        /* An open padlock with a key next to it. */
        box(c, 4, 13, 12, 11, w, 0.2, 1.8);
        c.beginPath();
        c.arc(10, 10, 4, Math.PI, Math.PI * 2);
        c.strokeStyle = w;
        c.stroke();
        line(c, w, 1.8, [[14, 10], [14, 6]]);
        circle(c, 21, 9, 3, null, BAD, 1.8);
        line(c, BAD, 1.8, [[21, 12], [21, 23], [24, 23]]);
        break;
      }
      case "nobanner": {
        /* An empty warning sign. */
        poly(c, alpha(w, 0.15), [[14, 3], [26, 24], [2, 24]]);
        line(c, w, 1.8, [[14, 3], [26, 24], [2, 24]], true);
        line(c, alpha(BAD, 0.8), 1.6, [[9, 19], [19, 19]]);
        break;
      }
      case "plaintext": {
        /* A scroll with a readable password on it. */
        box(c, 4, 5, 20, 18, w, 0.15, 1.6);
        c.fillStyle = BAD;
        c.font = "bold 8px monospace";
        c.fillText("pass", 6, 13);
        c.fillText("1234", 6, 21);
        break;
      }
      case "portdown": {
        /* An RJ-45 port with its LED dark. */
        box(c, 4, 7, 20, 15, "#5a6b80", 0.3, 1.8);
        poly(c, "#03050f", [[8, 10], [20, 10], [20, 17], [17, 17], [17, 20], [11, 20], [11, 17], [8, 17]]);
        circle(c, 7, 4, 2.5, "#2a3340", "#5a6b80", 1.2);
        circle(c, 21, 4, 2.5, "#2a3340", "#5a6b80", 1.2);
        break;
      }
      case "noip": {
        /* An address plate full of question marks. */
        box(c, 2, 8, 24, 12, w, 0.15, 1.6);
        c.fillStyle = BAD;
        c.font = "bold 8px monospace";
        c.fillText("?.?.?", 4, 17);
        break;
      }
      case "console": {
        /* A console cable with an open lock. */
        line(c, "#00d9ff", 2.4, [[2, 24], [8, 18], [8, 10], [14, 6]]);
        box(c, 13, 3, 6, 7, "#00d9ff", 0.4, 1.4);
        box(c, 16, 15, 10, 9, w, 0.2, 1.6);
        c.beginPath();
        c.arc(21, 13, 3, Math.PI, Math.PI * 1.9);
        c.strokeStyle = w;
        c.stroke();
        break;
      }
      case "vty": {
        /* A remote terminal (globe + open door). */
        circle(c, 10, 14, 8, alpha(w, 0.12), w, 1.6);
        line(c, w, 1.2, [[2, 14], [18, 14]]);
        c.beginPath();
        c.ellipse(10, 14, 4, 8, 0, 0, Math.PI * 2);
        c.stroke();
        box(c, 19, 8, 7, 14, BAD, 0.2, 1.6);
        line(c, BAD, 1.6, [[19, 8], [24, 11], [24, 25], [19, 22]]);
        break;
      }
    }
  });
}
