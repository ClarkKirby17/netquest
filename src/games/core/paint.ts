/* ══════════════════════════════════════════════════════════════
   PAINT: helpers for detailed, shaded sprites (canvas, drawn once)

   Sprites drawn with these are painted at 2× and shown at scale 0.5,
   so they stay sharp when the game is zoomed in or fullscreen.
   Style: dark metal and flesh with gradients, a dark outline for
   readability, a neon rim light and small white highlights.
   ══════════════════════════════════════════════════════════════ */

export type Ctx = CanvasRenderingContext2D;
export type Paint = string | CanvasGradient;
export type Pt = [number, number];

export const OUT = "#04060c";

export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export function lin(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

export function rad(c: Ctx, x: number, y: number, r: number, stops: [number, string][], fx = x, fy = y) {
  const g = c.createRadialGradient(fx, fy, 0, x, y, r);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

export function glow(c: Ctx, color: string, blur: number, draw: () => void) {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = blur;
  draw();
  c.restore();
}

function path(c: Ctx, pts: Pt[]) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.closePath();
}

/** A filled polygon with an outline. */
export function shape(c: Ctx, pts: Pt[], fill: Paint, outline: string | null = OUT, lw = 3) {
  path(c, pts);
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.lineJoin = "round";
    c.lineWidth = lw;
    c.strokeStyle = outline;
    c.stroke();
  }
}

/** A smooth closed shape through the points (quadratic midpoints). */
export function smooth(c: Ctx, pts: Pt[], fill: Paint, outline: string | null = OUT, lw = 3) {
  c.beginPath();
  const n = pts.length;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = mid(pts[n - 1], pts[0]);
  c.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    c.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.lineWidth = lw;
    c.strokeStyle = outline;
    c.stroke();
  }
}

export function ball(c: Ctx, x: number, y: number, r: number, fill: Paint, outline: string | null = OUT, lw = 3) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.lineWidth = lw;
    c.strokeStyle = outline;
    c.stroke();
  }
}

export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, rot: number, fill: Paint, outline: string | null = OUT, lw = 3) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.lineWidth = lw;
    c.strokeStyle = outline;
    c.stroke();
  }
}

export function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: Paint, outline: string | null = OUT, lw = 3) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.lineWidth = lw;
    c.strokeStyle = outline;
    c.stroke();
  }
}

export function line(c: Ctx, pts: Pt[], color: Paint, w: number) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}

/** A rounded limb or tube: outline, body colour, then a highlight down one side. */
export function limb(c: Ctx, pts: Pt[], w: number, mid: string, light: string) {
  line(c, pts, OUT, w + 4);
  line(c, pts, mid, w);
  const off = w * 0.22;
  line(c, pts.map(([x, y]) => [x - off, y - off] as Pt), light, Math.max(1.5, w * 0.3));
}

/** A small white glint. */
export function glint(c: Ctx, x: number, y: number, r = 3, a = 0.85) {
  ball(c, x, y, r, `rgba(255,255,255,${a})`, null);
}

/** Cylindrical metal shading, left to right. */
export const metal = (c: Ctx, x: number, w: number, base = "#2a3348") =>
  lin(c, x, 0, x + w, 0, [[0, "#6c7a96"], [0.25, base], [0.75, "#141a28"], [1, "#0a0e18"]]);
