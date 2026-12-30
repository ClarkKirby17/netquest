import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, OUT, oval, rad, rrect, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   COLLISION COURSE ART, painted at 2× (shown at scale 0.5)

   The frame (a little courier bot whose body color is its link
   protocol: Ethernet blue, 802.11 teal, PPP orange, plain grey when it
   isn't dressed yet) and the cars of its disguise trailing behind it,
   other frames (grey-violet bots), the wardrobe, devices (PC, router,
   hub, switch, access point), the line-activity lamp, noise sparks.
   Floors and walls are drawn per level with Graphics in the scene.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const W = 1280;
export const H = 760;
export const TOP = 108;
export const FLOOR_Y = 398;

export const PART_COLOR: Record<string, [string, string]> = {
  ETH: ["#4aa8ff", "#1a4c9a"], WIFI: ["#2fe0c8", "#0f7a6c"], PPP: ["#ffb04a", "#a8601a"],
  TO: ["#ffe27a", "#a8840a"], FROM: ["#ffb48a", "#a8541a"], V4: ["#7dff9a", "#1f8a3a"], V6: ["#c9a2ff", "#5a2ab0"],
  DATA: ["#e0c08a", "#7a5a2a"], FCS: ["#ff7aa2", "#a82a52"],
};
export const PART_LABEL: Record<string, string> = { ETH: "ETH", WIFI: "802.11", PPP: "PPP", TO: "TO", FROM: "FROM", V4: "IPv4", V6: "IPv6", DATA: "PACKET", FCS: "FCS" };
export const PARTS = ["ETH", "WIFI", "PPP", "TO", "FROM", "V4", "V6", "DATA", "FCS"] as const;

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string) {
  c.font = `900 ${size}px Inter, Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = Math.max(3, size / 4);
  c.strokeStyle = OUT;
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

function bot(c: Ctx, light: string, dark: string, visor: string) {
  oval(c, 48, 82, 26, 7, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 18, 20, 60, 58, 16, lin(c, 0, 20, 0, 78, [[0, light], [1, dark]]), OUT, 4);
  rrect(c, 26, 32, 44, 22, 9, lin(c, 0, 32, 0, 54, [[0, "#0b1424"], [1, "#1c2c48"]]), OUT, 3);
  glow(c, visor, 10, () => {
    ball(c, 39, 43, 5, visor, null);
    ball(c, 57, 43, 5, visor, null);
  });
  rrect(c, 30, 62, 36, 6, 3, "rgba(0,0,0,.25)", null);
  glint(c, 28, 28, 4);
  ball(c, 48, 14, 5, light, OUT, 3);
  c.strokeStyle = OUT;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(48, 18);
  c.lineTo(48, 22);
  c.stroke();
}

function car(c: Ctx, k: string) {
  const [l, d] = PART_COLOR[k];
  rrect(c, 4, 6, 72, 36, 8, lin(c, 0, 6, 0, 42, [[0, l], [1, d]]), OUT, 3);
  glint(c, 12, 12, 3, 0.7);
  text(c, PART_LABEL[k], 40, 25, k === "WIFI" || k === "DATA" ? 15 : 17, "#ffffff");
}

function wardrobe(c: Ctx) {
  oval(c, 48, 90, 34, 6, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 14, 8, 68, 80, 8, lin(c, 14, 0, 82, 0, [[0, "#6a4a8a"], [1, "#3a2458"]]), OUT, 4);
  c.fillStyle = OUT;
  c.fillRect(47, 12, 2, 72);
  ball(c, 42, 48, 3, "#ffe27a", OUT, 2);
  ball(c, 54, 48, 3, "#ffe27a", OUT, 2);
  c.strokeStyle = "#ffe27a";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(48, 20);
  c.lineTo(34, 32);
  c.lineTo(62, 32);
  c.closePath();
  c.moveTo(48, 20);
  c.lineTo(48, 15);
  c.stroke();
  glint(c, 20, 14, 4);
}

function pc(c: Ctx) {
  oval(c, 48, 86, 30, 6, 0, "rgba(0,0,0,.4)", null);
  rrect(c, 14, 14, 68, 48, 6, "#1a2030", OUT, 4);
  rrect(c, 20, 20, 56, 36, 3, lin(c, 0, 20, 0, 56, [[0, "#4aa8ff"], [1, "#1a4c9a"]]), null);
  rrect(c, 40, 62, 16, 12, 2, "#3a4256", OUT, 3);
  rrect(c, 26, 72, 44, 8, 3, "#3a4256", OUT, 3);
}

function router(c: Ctx) {
  oval(c, 48, 76, 38, 9, 0, "rgba(0,0,0,.45)", null);
  oval(c, 48, 58, 38, 14, 0, "#1a4c9a", OUT, 4);
  rrect(c, 10, 36, 76, 22, 0, lin(c, 0, 36, 0, 58, [[0, "#4aa8ff"], [1, "#2a6ad0"]]), null);
  c.strokeStyle = OUT;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(10, 36);
  c.lineTo(10, 58);
  c.moveTo(86, 36);
  c.lineTo(86, 58);
  c.stroke();
  oval(c, 48, 36, 38, 14, 0, lin(c, 0, 22, 0, 50, [[0, "#bfe4ff"], [1, "#4aa8ff"]]), OUT, 4);
  text(c, "⇄", 48, 36, 20, "#0b1e40");
}

function box(c: Ctx, label: string, l: string, d: string, ports: number) {
  oval(c, 48, 72, 42, 7, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 4, 22, 88, 44, 8, lin(c, 0, 22, 0, 66, [[0, l], [1, d]]), OUT, 4);
  for (let i = 0; i < ports; i++) rrect(c, 12 + i * (72 / ports), 46, 72 / ports - 4, 12, 2, "#0b1424", null);
  text(c, label, 48, 34, 15, "#ffffff");
}

function ap(c: Ctx) {
  ball(c, 48, 50, 30, rad(c, 48, 42, 34, [[0, "#f4f8ff"], [1, "#8aa0c0"]]), OUT, 4);
  ball(c, 48, 50, 8, "#2fe0c8", OUT, 3);
  c.strokeStyle = "#2fe0c8";
  c.lineWidth = 4;
  for (const r of [16, 24]) {
    c.beginPath();
    c.arc(48, 50, r, -2.4, -0.7);
    c.stroke();
  }
}

function spark(c: Ctx) {
  glow(c, "#ffe27a", 14, () => {
    c.fillStyle = "#fff6c4";
    c.beginPath();
    const pts: [number, number][] = [[32, 2], [38, 24], [62, 20], [42, 34], [56, 60], [32, 42], [10, 60], [22, 34], [2, 20], [26, 24]];
    c.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
    c.closePath();
    c.fill();
  });
  ball(c, 32, 32, 7, "#ff8a4a", null);
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "cc-me-NONE", 96, 96, (c) => bot(c, "#b8c4d8", "#5a6680", "#ffffff"));
  canvasTexture(scene, "cc-me-ETH", 96, 96, (c) => bot(c, "#6ab8ff", "#1a4c9a", "#7dfcff"));
  canvasTexture(scene, "cc-me-WIFI", 96, 96, (c) => bot(c, "#4af0d8", "#0f7a6c", "#ffffff"));
  canvasTexture(scene, "cc-me-PPP", 96, 96, (c) => bot(c, "#ffc06a", "#a8601a", "#fff6c4"));
  canvasTexture(scene, "cc-npc", 96, 96, (c) => bot(c, "#c8a8e8", "#5a3a7a", "#ff6b8e"));
  for (const k of PARTS) canvasTexture(scene, `cc-car-${k}`, 80, 48, (c) => car(c, k));
  canvasTexture(scene, "cc-wardrobe", 96, 96, wardrobe);
  canvasTexture(scene, "cc-pc", 96, 96, pc);
  canvasTexture(scene, "cc-router", 96, 96, router);
  canvasTexture(scene, "cc-hub", 96, 80, (c) => box(c, "HUB", "#8a96b0", "#3a4256", 4));
  canvasTexture(scene, "cc-switch", 96, 80, (c) => box(c, "SWITCH", "#4aa8ff", "#1a4c9a", 6));
  canvasTexture(scene, "cc-ap", 96, 96, ap);
  canvasTexture(scene, "cc-spark", 64, 64, spark);
  canvasTexture(scene, "cc-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}

/* ─────────────────────────── the level, painted per order ─────────────────────────── */

export type LevelSpec = {
  rooms: { x: number; y: number; w: number; h: number; kind: "start" | "router" | "dest" }[];
  segs: { line: "HUB" | "WIFI" | "SWITCH" | "SERIAL"; a: number; b: number; walk: { x: number; y: number; w: number; h: number } }[];
  top: number;
  bottom: number;
  floorY: number;
};

const S2 = 2;

function wallBox(c: Ctx, x: number, y: number, w: number, h: number, gaps: { side: "L" | "R"; y0: number; y1: number }[]) {
  const t = 12 * S2;
  const face = 10 * S2;
  const top = "#3a4462";
  const edge = "#5a6a90";
  const run = (x0: number, y0: number, x1: number, y1: number) => {
    rrect(c, x0, y0, x1 - x0, y1 - y0, 3, top, OUT, 3);
    c.fillStyle = edge;
    c.fillRect(x0 + 3, y0 + 3, x1 - x0 - 6, 4);
  };
  /* North wall with a lit face below it (a 3/4 view). */
  run(x, y - t, x + w, y);
  c.fillStyle = lin(c, 0, y, 0, y + face, [[0, "#2a3248"], [1, "#1a2032"]]);
  c.fillRect(x, y, w, face);
  run(x, y + h, x + w, y + h + t);
  for (const side of ["L", "R"] as const) {
    const sx = side === "L" ? x - t : x + w;
    const gs = gaps.filter((g) => g.side === side).sort((p, q) => p.y0 - q.y0);
    let cur = y - t;
    for (const g of gs) {
      if (g.y0 > cur) run(sx, cur, sx + t, g.y0);
      cur = g.y1;
    }
    if (cur < y + h + t) run(sx, cur, sx + t, y + h + t);
  }
}

export function lightPool(c: Ctx, x: number, y: number, r: number, col = "rgba(255,236,190,0.16)") {
  c.fillStyle = rad(c, x, y, r, [[0, col], [1, "rgba(0,0,0,0)"]]);
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

export function plant(c: Ctx, x: number, y: number, s = 1) {
  oval(c, x, y + 14 * s, 16 * s, 5 * s, 0, "rgba(0,0,0,.4)", null);
  rrect(c, x - 11 * s, y, 22 * s, 16 * s, 4 * s, lin(c, 0, y, 0, y + 16 * s, [[0, "#c8784a"], [1, "#8a4a2a"]]), OUT, 3);
  for (const [dx, dy, r] of [[-8, -6, 11], [8, -8, 11], [0, -16, 12], [-2, -4, 10]] as const) ball(c, x + dx * s, y + dy * s, r * s, rad(c, x + dx * s - 3, y + dy * s - 4, r * s * 1.4, [[0, "#7ee07a"], [1, "#2a7a3a"]]), OUT, 3);
}

export function desk(c: Ctx, x: number, y: number, w: number, h: number) {
  oval(c, x + w / 2, y + h + 6, w / 2, 8, 0, "rgba(0,0,0,.35)", null);
  rrect(c, x, y, w, h, 6, lin(c, 0, y, 0, y + h, [[0, "#b8865a"], [1, "#7a5232"]]), OUT, 4);
  c.fillStyle = "rgba(255,255,255,.15)";
  c.fillRect(x + 6, y + 5, w - 12, 4);
}

export function chair(c: Ctx, x: number, y: number) {
  ball(c, x, y, 15, lin(c, 0, y - 15, 0, y + 15, [[0, "#4a5470"], [1, "#262c40"]]), OUT, 3);
  rrect(c, x - 14, y + 8, 28, 10, 4, "#2a3048", OUT, 3);
}

export function rack(c: Ctx, x: number, y: number, w: number, h: number, seed: number) {
  oval(c, x + w / 2, y + h + 4, w / 2, 6, 0, "rgba(0,0,0,.4)", null);
  rrect(c, x, y, w, h, 4, lin(c, x, 0, x + w, 0, [[0, "#2c3446"], [1, "#141a26"]]), OUT, 4);
  for (let i = 0; i < Math.floor((h - 12) / 14); i++) {
    const yy = y + 8 + i * 14;
    c.fillStyle = "#0a0e16";
    c.fillRect(x + 6, yy, w - 12, 9);
    const on = (seed * 7 + i * 13) % 5;
    c.fillStyle = on === 0 ? "#ff6b8e" : on < 3 ? "#7dff9a" : "#2fd6ff";
    c.fillRect(x + w - 14, yy + 3, 4, 4);
    c.fillStyle = "#ffe27a";
    if (on === 4) c.fillRect(x + w - 22, yy + 3, 4, 4);
  }
}

function couch(c: Ctx, x: number, y: number, w: number) {
  oval(c, x + w / 2, y + 40, w / 2, 7, 0, "rgba(0,0,0,.35)", null);
  rrect(c, x, y, w, 34, 10, lin(c, 0, y, 0, y + 34, [[0, "#e06a8a"], [1, "#9a3a5a"]]), OUT, 4);
  rrect(c, x + 8, y + 10, w - 16, 18, 6, "#c85476", OUT, 2);
}

function cafeTable(c: Ctx, x: number, y: number) {
  oval(c, x, y + 20, 26, 7, 0, "rgba(0,0,0,.35)", null);
  ball(c, x, y, 24, lin(c, 0, y - 24, 0, y + 24, [[0, "#f4ead8"], [1, "#c8b898"]]), OUT, 3);
  rrect(c, x - 12, y - 9, 24, 15, 3, "#2a3448", OUT, 2);
  c.fillStyle = "#7dfcff";
  c.fillRect(x - 9, y - 6, 18, 8);
  ball(c, x + 14, y + 10, 5, "#ffffff", OUT, 2);
}

function skyline(c: Ctx, x0: number, x1: number, yTop: number, yBot: number, seed: number) {
  c.fillStyle = lin(c, 0, yTop, 0, yBot, [[0, "#0a1030"], [1, "#2a1a40"]]);
  c.fillRect(x0, yTop, x1 - x0, yBot - yTop);
  for (let k = 0; k < 60; k++) {
    c.fillStyle = `rgba(255,255,255,${0.2 + ((k * 37) % 50) / 100})`;
    c.fillRect(x0 + ((k * 151 + seed) % (x1 - x0)), yTop + ((k * 89) % ((yBot - yTop) * 0.4)), 2, 2);
  }
  let x = x0;
  let i = seed;
  while (x < x1) {
    const bw = 40 + ((i * 53) % 70);
    const bh = 120 + ((i * 97) % 260);
    const by = yBot - bh;
    c.fillStyle = i % 2 ? "#141a34" : "#1a2240";
    c.fillRect(x, by, bw, bh);
    for (let wy = by + 10; wy < yBot - 10; wy += 18) for (let wx = x + 8; wx < x + bw - 10; wx += 14) if ((wx * 3 + wy * 7 + i) % 5 === 0) {
      c.fillStyle = (wx + wy) % 3 ? "#ffd86a" : "#7dfcff";
      c.fillRect(wx, wy, 6, 8);
    }
    x += bw + 6;
    i++;
  }
}

export function paintLevel(c: Ctx, L: LevelSpec) {
  const w = W * S2;
  const h = H * S2;
  c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#070a16"], [1, "#04060c"]]);
  c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 48) {
    c.fillStyle = "rgba(47,214,255,.035)";
    c.fillRect(x, 0, 2, h);
  }
  const T = L.top * S2;
  const B = L.bottom * S2;
  const FY = L.floorY * S2;

  /* The links. */
  L.segs.forEach((sg, i) => {
    const a = sg.a * S2;
    const b = sg.b * S2;
    const mid = (a + b) / 2;
    const wy = sg.walk.y * S2;
    const wh = sg.walk.h * S2;
    if (sg.line === "HUB") {
      /* Side corridors up and down to other offices: the hub's other ports. */
      for (const [y0, y1] of [[T, wy], [wy + wh, B]]) {
        c.fillStyle = "#2a2c36";
        c.fillRect(mid - 56, y0, 112, y1 - y0);
        for (let y = y0; y < y1; y += 40) {
          c.fillStyle = "rgba(255,255,255,.04)";
          c.fillRect(mid - 56, y, 112, 2);
        }
        c.fillStyle = "#3a4462";
        c.fillRect(mid - 70, y0, 14, y1 - y0);
        c.fillRect(mid + 56, y0, 14, y1 - y0);
      }
      for (const yy of [T + 30, B - 90]) {
        desk(c, mid - 46, yy, 92, 44);
        plant(c, mid - 40, yy + (yy < FY ? 80 : -20), 0.8);
      }
      /* The corridor: concrete tiles, cable trays along both walls, hazard edges at the doors. */
      c.fillStyle = lin(c, 0, wy, 0, wy + wh, [[0, "#3c3e4a"], [1, "#2e3040"]]);
      c.fillRect(a, wy, b - a, wh);
      for (let x = a; x < b; x += 64) for (let y = wy; y < wy + wh; y += 64) {
        c.strokeStyle = "rgba(0,0,0,.35)";
        c.lineWidth = 2;
        c.strokeRect(x, y, 64, 64);
      }
      for (const [y, col] of [[wy + 6, "#ff6b8e"], [wy + 12, "#2fd6ff"], [wy + wh - 12, "#ffd23d"], [wy + wh - 6, "#7dff9a"]] as const) {
        c.strokeStyle = col;
        c.globalAlpha = 0.55;
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(a, y);
        for (let x = a; x <= b; x += 40) c.lineTo(x, y + Math.sin(x / 50) * 3);
        c.stroke();
        c.globalAlpha = 1;
      }
      for (const x of [a, b - 24]) for (let y = wy; y < wy + wh; y += 24) {
        c.fillStyle = Math.floor((y - wy) / 24) % 2 ? "#ffd23d" : "#141414";
        c.fillRect(x, y, 24, 24);
      }
      c.fillStyle = "#3a4462";
      c.fillRect(a, wy - 24, mid - 70 - a, 24);
      c.fillRect(mid + 70, wy - 24, b - mid - 70, 24);
      c.fillRect(a, wy + wh, mid - 70 - a, 24);
      c.fillRect(mid + 70, wy + wh, b - mid - 70, 24);
      lightPool(c, mid, FY, 220, "rgba(255,220,160,.12)");
    } else if (sg.line === "WIFI") {
      /* A café-style open floor. */
      c.fillStyle = lin(c, 0, T, 0, B, [[0, "#12424a"], [1, "#0c2e36"]]);
      c.fillRect(a, T, b - a, B - T);
      for (let x = a; x < b; x += 56) for (let y = T; y < B; y += 56) if (((x - a) / 56 + (y - T) / 56) % 2 === 0) {
        c.fillStyle = "rgba(47,224,200,.05)";
        c.fillRect(x, y, 56, 56);
      }
      c.fillStyle = "#3a4462";
      c.fillRect(a, T - 24, b - a, 24);
      c.fillRect(a, B, b - a, 24);
      const cw = b - a;
      const tables: [number, number][] = [[0.2, 0.3], [0.8, 0.28], [0.25, 0.78], [0.78, 0.8]];
      for (const [fx, fy] of tables) cafeTable(c, a + cw * fx, T + (B - T) * fy);
      couch(c, mid - 110, B - 70, 220);
      plant(c, a + 40, T + 50, 1.1);
      plant(c, b - 40, T + 50, 1.1);
      plant(c, a + 40, B - 50, 1.1);
      plant(c, b - 40, B - 50, 1.1);
      lightPool(c, mid, T + 90, 300, "rgba(47,224,200,.10)");
    } else if (sg.line === "SWITCH") {
      /* A data-center aisle: racks above and below, two glowing lanes. */
      c.fillStyle = "#0e1626";
      c.fillRect(a, T, b - a, B - T);
      const n = Math.max(1, Math.floor((b - a - 20) / 80));
      for (let k = 0; k < n; k++) {
        rack(c, a + 14 + k * 80, wy - 230, 66, 190, k + i);
        rack(c, a + 14 + k * 80, wy + 290, 66, 190, k + i + 3);
      }
      c.fillStyle = lin(c, 0, wy - 20, 0, wy + 260, [[0, "#1c2c48"], [1, "#122038"]]);
      c.fillRect(a, wy - 20, b - a, 260);
      c.fillStyle = "rgba(255,255,255,.05)";
      c.fillRect(a, wy - 10, b - a, 12);
      c.fillStyle = "#ffd23d";
      c.fillRect(a, wy + 116, b - a, 6);
      for (let x = a + 30; x < b - 30; x += 110) {
        glow(c, "#7dfcff", 12, () => {
          c.fillStyle = "#7dfcff";
          c.beginPath();
          c.moveTo(x, wy + 44);
          c.lineTo(x + 30, wy + 58);
          c.lineTo(x, wy + 72);
          c.closePath();
          c.fill();
        });
        glow(c, "#ff8fb1", 12, () => {
          c.fillStyle = "#ff8fb1";
          c.beginPath();
          c.moveTo(x + 30, wy + 166);
          c.lineTo(x, wy + 180);
          c.lineTo(x + 30, wy + 194);
          c.closePath();
          c.fill();
        });
      }
      c.fillStyle = "#3a4462";
      c.fillRect(a, wy - 24, b - a, 8);
      c.fillRect(a, wy + 240, b - a, 8);
    } else {
      /* The WAN: a catwalk over the city at night. */
      skyline(c, a, b, T, B, i * 31);
      c.fillStyle = "rgba(0,0,0,.35)";
      c.fillRect(a, wy - 10, b - a, wh + 120);
      c.fillStyle = lin(c, 0, wy, 0, wy + wh + 100, [[0, "#5a5040"], [1, "#3a3020"]]);
      c.fillRect(a, wy - 4, b - a, wh + 108);
      c.strokeStyle = "rgba(0,0,0,.45)";
      c.lineWidth = 2;
      for (let x = a; x < b; x += 16) {
        c.beginPath();
        c.moveTo(x, wy - 4);
        c.lineTo(x, wy + wh + 104);
        c.stroke();
      }
      c.fillStyle = "#ffb04a";
      c.fillRect(a, wy + wh + 10, b - a, 4);
      for (const y of [wy - 14, wy + wh + 108]) {
        c.fillStyle = "#8a7a5a";
        c.fillRect(a, y, b - a, 8);
        for (let x = a; x < b; x += 40) {
          c.fillStyle = "#6a5a3a";
          c.fillRect(x, y - 10, 6, 26);
        }
      }
    }
  });

  /* The rooms. */
  L.rooms.forEach((r, i) => {
    const x = r.x * S2;
    const y = r.y * S2;
    const rw = r.w * S2;
    const rh = r.h * S2;
    const gaps: { side: "L" | "R"; y0: number; y1: number }[] = [];
    const left = L.segs[i - 1];
    const right = L.segs[i];
    if (left) gaps.push({ side: "L", y0: left.walk.y * S2 - 4, y1: (left.walk.y + left.walk.h) * S2 + 4 });
    if (right) gaps.push({ side: "R", y0: right.walk.y * S2 - 4, y1: (right.walk.y + right.walk.h) * S2 + 4 });
    if (r.kind === "router") {
      c.fillStyle = "#16233a";
      c.fillRect(x, y, rw, rh);
      for (let xx = x; xx < x + rw; xx += 40) for (let yy = y; yy < y + rh; yy += 40) {
        c.strokeStyle = "rgba(74,168,255,.12)";
        c.lineWidth = 2;
        c.strokeRect(xx, yy, 40, 40);
      }
      rack(c, x + 16, y + 190, 60, 150, i);
      rack(c, x + rw - 76, y + 190, 60, 150, i + 2);
      rack(c, x + rw - 76, y + rh - 260, 60, 150, i + 4);
      lightPool(c, x + rw / 2, y + 120, 200, "rgba(74,168,255,.16)");
    } else {
      c.fillStyle = r.kind === "dest" ? "#3a2a2a" : "#3a2c22";
      c.fillRect(x, y, rw, rh);
      for (let yy = y; yy < y + rh; yy += 26) {
        c.fillStyle = (yy - y) / 26 % 2 ? "rgba(255,220,180,.05)" : "rgba(0,0,0,.08)";
        c.fillRect(x, yy, rw, 26);
        c.fillStyle = "rgba(0,0,0,.25)";
        c.fillRect(x + (((yy - y) / 26) % 3) * 70, yy, 2, 26);
      }
      rrect(c, x + 30, y + rh * 0.45, rw - 60, rh * 0.3, 18, r.kind === "dest" ? "rgba(125,255,154,.10)" : "rgba(255,170,120,.12)", "rgba(255,255,255,.08)", 3);
      plant(c, x + rw - 40, y + rh - 60, 1);
      plant(c, x + rw - 40, y + 70, 0.9);
      lightPool(c, x + rw / 2, y + 140, 220);
    }
    desk(c, x + rw / 2 - 70, y + 70, 140, 64);
    chair(c, x + rw / 2, y + 160);
    wallBox(c, x, y, rw, rh, gaps);
  });

  /* Vignette. */
  c.fillStyle = rad(c, w / 2, h / 2, w * 0.62, [[0.55, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.55)"]]);
  c.fillRect(0, 0, w, h);
}
