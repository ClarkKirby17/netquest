import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, limb, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx } from "../core/paint";
import { MEDIA, MEDIUM_INFO, PLACES, PLACE_INFO, type Medium, type Place } from "@/lib/skill/signal-racer";

/* ══════════════════════════════════════════════════════════════
   SIGNAL RACER ART (painted; the scene scales sprites with distance)

   Cars from behind, gantry signs with a picture of each medium (cable
   cross-sections, radio waves), a billboard per place, and roadside
   scenery that shows where you are: factories with sparking motors,
   houses with cable boxes, offices, a campus, radio towers.
   ══════════════════════════════════════════════════════════════ */

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 900, align: CanvasTextAlign = "center") {
  c.fillStyle = color;
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(s, x, y);
}

/* ─────────────────────────── cars ─────────────────────────── */

function car(c: Ctx, ox: number, turn: number, body: string, dark: string, glowCol: string) {
  const cx = ox + 80 + turn * 4;
  oval(c, ox + 80, 88, 66, 8, 0, "rgba(0,0,0,.45)", null);
  /* Tyres. */
  for (const d of [-1, 1]) rrect(c, cx + d * 52 - 12, 62, 24, 26, 6, lin(c, 0, 62, 0, 88, [[0, "#3a3f4e"], [1, "#0b0d14"]]), OUT, 2.5);
  /* Body. */
  shape(c, [[cx - 66, 70], [cx - 62, 44], [cx - 40, 38], [cx + 40, 38], [cx + 62, 44], [cx + 66, 70], [cx + 58, 78], [cx - 58, 78]], lin(c, 0, 38, 0, 78, [[0, rgba("#ffffff", 0.9)], [0.12, body], [0.7, dark], [1, "#05070c"]]));
  /* Cabin + rear window. */
  shape(c, [[cx - 38, 40], [cx - 28 + turn * 3, 14], [cx + 28 + turn * 3, 14], [cx + 38, 40]], lin(c, 0, 14, 0, 40, [[0, body], [1, dark]]));
  shape(c, [[cx - 30, 38], [cx - 22 + turn * 3, 18], [cx + 22 + turn * 3, 18], [cx + 30, 38]], lin(c, 0, 18, 0, 38, [[0, "#9fd8ff"], [1, "#16324e"]]), OUT, 2);
  /* Spoiler. */
  rrect(c, cx - 58, 30, 116, 7, 3, lin(c, 0, 30, 0, 37, [[0, body], [1, dark]]), OUT, 2);
  /* Tail lights (glow) + number plate. */
  glow(c, glowCol, 14, () => {
    rrect(c, cx - 58, 50, 30, 8, 3, glowCol, OUT, 1.5);
    rrect(c, cx + 28, 50, 30, 8, 3, glowCol, OUT, 1.5);
  });
  rrect(c, cx - 14, 58, 28, 10, 2, "#e9fbff", OUT, 1.5);
  glint(c, cx - 30, 44, 4, 0.6);
}

/* ─────────────────────────── media pictures (for the gate signs) ─────────────────────────── */

function mediumIcon(c: Ctx, m: Medium, x: number, y: number) {
  const r = 34;
  switch (m) {
    case "UTP":
    case "STP": {
      /* Cable cross-section: four twisted pairs (and a foil shield for STP). */
      ball(c, x, y, r, "#2a3346", OUT, 3);
      if (m === "STP") {
        c.save();
        c.setLineDash([5, 3]);
        c.lineWidth = 5;
        c.strokeStyle = "#d8dee8";
        c.beginPath();
        c.arc(x, y, r - 5, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
      const pairs = [["#ff9a3d", "#fff0e0"], ["#3ddc84", "#e0ffe8"], ["#3d7bff", "#e0e8ff"], ["#8a5a3a", "#f0e0d0"]];
      pairs.forEach(([a, b], i) => {
        const px = x + (i % 2 ? 12 : -12);
        const py = y + (i < 2 ? -12 : 12);
        ball(c, px - 4, py, 6, a, OUT, 1.5);
        ball(c, px + 4, py, 6, b, OUT, 1.5);
      });
      break;
    }
    case "COAX": {
      ball(c, x, y, r, "#1a1a1a", OUT, 3);
      ball(c, x, y, r - 7, "#c8d2e6", null);
      ball(c, x, y, r - 12, "#f4f4f4", null);
      ball(c, x, y, 6, "#d8a040", OUT, 1.5);
      break;
    }
    case "SMF":
    case "MMF": {
      ball(c, x, y, r, "#ffd23d", OUT, 3);
      ball(c, x, y, r - 9, "#e8eef8", null);
      glow(c, "#ff4d6a", 12, () => ball(c, x, y, m === "SMF" ? 4 : 11, m === "SMF" ? "#ff4d6a" : "#ffb84d", null));
      text(c, m === "SMF" ? "laser" : "LED", x, y + r - 9, 10, "#3a4458", 800);
      break;
    }
    default: {
      /* Wireless: an antenna with waves; a small badge picture per kind. */
      const wave = (n: number) => {
        for (let i = 1; i <= n; i++) {
          c.beginPath();
          c.arc(x, y + 6, i * 10, -Math.PI * 0.8, -Math.PI * 0.2);
          c.lineWidth = 4;
          c.strokeStyle = "#2fd6ff";
          c.stroke();
        }
      };
      glow(c, "#2fd6ff", 8, () => wave(m === "BT" || m === "ZIGBEE" ? 2 : m === "WIMAX" ? 4 : 3));
      ball(c, x, y + 6, 5, "#e9fbff", OUT, 1.5);
      if (m === "BT") shape(c, [[x - 6, y + 14], [x + 6, y + 24], [x, y + 30], [x, y + 12], [x + 6, y + 18], [x - 6, y + 28]], "rgba(0,0,0,0)", "#3d7bff", 3);
      if (m === "ZIGBEE") shape(c, [[x - 8, y + 14], [x + 8, y + 14], [x - 8, y + 30], [x + 8, y + 30]], "rgba(0,0,0,0)", "#ffd23d", 3);
      if (m === "WIMAX") line(c, [[x - 18, y + 30], [x, y + 12], [x + 18, y + 30]], "#c8d2e6", 4);
      if (m === "WIFI") line(c, [[x, y + 12], [x, y + 30]], "#c8d2e6", 4);
    }
  }
}

function sign(c: Ctx, m: Medium) {
  rrect(c, 4, 4, 248, 152, 12, lin(c, 0, 4, 0, 156, [[0, "#1e5a3a"], [1, "#0c2a1a"]]), "#e9fbff", 5);
  rrect(c, 12, 12, 232, 136, 8, "rgba(0,0,0,0)", rgba("#e9fbff", 0.5), 2);
  mediumIcon(c, m, 128, 66);
  text(c, MEDIUM_INFO[m].short, 128, 128, MEDIUM_INFO[m].short.length > 10 ? 20 : 26, "#ffffff", 900);
}

/* ─────────────────────────── billboards: a picture of each place ─────────────────────────── */

function placeArt(c: Ctx, p: Place, x: number, y: number) {
  switch (p) {
    case "factory": {
      rrect(c, x - 60, y - 20, 120, 60, 4, metal(c, x - 60, 120, "#4a5470"));
      for (const d of [-40, -10]) rrect(c, x + d, y - 60, 16, 44, 2, "#3a4458", OUT, 2);
      ball(c, x + 30, y + 10, 22, rad(c, x + 30, y + 10, 22, [[0, "#c8d2e6"], [1, "#3a4458"]]), OUT, 3);
      glow(c, "#ffe36e", 12, () => line(c, [[x + 30, y - 30], [x + 20, y - 14], [x + 34, y - 12], [x + 22, y + 4]], "#ffe36e", 4));
      break;
    }
    case "longhaul": {
      line(c, [[x - 70, y + 40], [x - 10, y - 20], [x + 10, y - 20], [x + 70, y + 40]], "#e9fbff", 3);
      for (let i = 0; i < 5; i++) rrect(c, x + 30 + i * 9, y - 40 - (i % 3) * 10, 8, 30 + (i % 3) * 10, 1, "#8a96ae", OUT, 1.5);
      for (let i = 0; i < 4; i++) rrect(c, x - 74 + i * 9, y - 30 - (i % 2) * 8, 8, 20 + (i % 2) * 8, 1, "#8a96ae", OUT, 1.5);
      text(c, "40 km", x, y + 30, 18, "#ffd23d");
      break;
    }
    case "cabletv": {
      house(c, x - 20, y + 30, 0.9);
      rrect(c, x + 40, y + 4, 30, 22, 3, "#2a3346", OUT, 2);
      glow(c, "#3ddc84", 6, () => ball(c, x + 64, y + 10, 2.5, "#a8ffd0", null));
      line(c, [[x + 55, y + 26], [x + 55, y + 40], [x + 80, y + 40]], "#1a1a1a", 4);
      break;
    }
    case "desk": {
      rrect(c, x - 70, y + 14, 140, 8, 2, "#8a5a3a", OUT, 2);
      rrect(c, x - 40, y - 36, 64, 44, 4, "#c8d2e6", OUT, 2.5);
      rrect(c, x - 34, y - 30, 52, 32, 2, "#16324e", null);
      line(c, [[x + 40, y + 22], [x + 50, y + 40], [x + 76, y + 40]], "#3d7bff", 4);
      rrect(c, x + 70, y + 30, 14, 18, 2, "#e9fbff", OUT, 2);
      break;
    }
    case "roam": {
      for (const [dx, k] of [[-40, 0], [10, 1], [55, 2]] as const) person(c, x + dx, y + 40, 0.75, k, true);
      line(c, [[x - 70, y - 20], [x - 50, y - 20]], "#e9fbff", 3);
      break;
    }
    case "earbuds": {
      person(c, x - 10, y + 44, 1, 1, false);
      rrect(c, x + 20, y - 8, 16, 28, 3, "#1a2030", OUT, 2);
      glow(c, "#3d7bff", 8, () => {
        ball(c, x - 22, y - 30, 4, "#e9fbff", OUT, 1.5);
        ball(c, x + 2, y - 30, 4, "#e9fbff", OUT, 1.5);
      });
      break;
    }
    case "campus": {
      for (const d of [-1, 1]) {
        rrect(c, x + d * 48 - 30, y - 34, 60, 74, 3, lin(c, 0, y - 34, 0, y + 40, [[0, "#c8a080"], [1, "#6a4a30"]]), OUT, 2.5);
        for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) rrect(c, x + d * 48 - 24 + k * 18, y - 26 + r * 16, 10, 10, 1, "#9fd8ff", null);
      }
      glow(c, "#ffb84d", 10, () => line(c, [[x - 18, y], [x + 18, y]], "#ffb84d", 4));
      break;
    }
    case "sensors": {
      house(c, x, y + 30, 0.9);
      for (const [dx, dy] of [[-40, -20], [36, -10], [0, -50]] as const) {
        rrect(c, x + dx - 6, y + dy - 6, 12, 12, 3, "#e9fbff", OUT, 2);
        glow(c, "#ffd23d", 6, () => ball(c, x + dx, y + dy, 2.5, "#ffd23d", null));
      }
      break;
    }
    case "metro": {
      tower(c, x - 30, y + 40, 0.5);
      for (let i = 0; i < 6; i++) rrect(c, x + 10 + i * 11, y - 10 - (i % 3) * 12, 10, 50 + (i % 3) * 12, 1, "#8a96ae", OUT, 1.5);
      break;
    }
  }
}

function board(c: Ctx, p: Place) {
  const info = PLACE_INFO[p];
  for (const d of [-1, 1]) rrect(c, 160 + d * 110 - 8, 210, 16, 110, 2, metal(c, 160 + d * 110 - 8, 16), OUT, 2.5);
  rrect(c, 6, 6, 308, 210, 10, lin(c, 0, 6, 0, 216, [[0, "#14204a"], [1, "#070c20"]]), "#ffd23d", 6);
  rrect(c, 16, 16, 288, 128, 6, lin(c, 0, 16, 0, 144, [[0, "#2a3a6a"], [1, "#101a3a"]]), null);
  placeArt(c, p, 160, 80);
  text(c, info.title.toUpperCase(), 160, 166, 22, "#ffd23d");
  text(c, info.sign, 160, 194, info.sign.length > 30 ? 13 : 15, "#e9fbff", 700);
}

/* ─────────────────────────── scenery ─────────────────────────── */

function house(c: Ctx, x: number, base: number, s: number) {
  rrect(c, x - 44 * s, base - 50 * s, 88 * s, 50 * s, 3, lin(c, 0, base - 50 * s, 0, base, [[0, "#e8d8c0"], [1, "#a08868"]]), OUT, 2.5);
  shape(c, [[x - 52 * s, base - 48 * s], [x, base - 86 * s], [x + 52 * s, base - 48 * s]], lin(c, 0, base - 86 * s, 0, base - 48 * s, [[0, "#d05a4a"], [1, "#7a2a20"]]), OUT, 2.5);
  rrect(c, x - 10 * s, base - 30 * s, 20 * s, 30 * s, 2, "#6a4a30", OUT, 2);
  for (const d of [-1, 1]) rrect(c, x + d * 28 * s - 9 * s, base - 40 * s, 18 * s, 16 * s, 2, "#9fd8ff", OUT, 2);
}

function person(c: Ctx, x: number, base: number, s: number, k: number, laptop: boolean) {
  const shirt = ["#3d7bff", "#ff6f8a", "#3ddc84"][k];
  limb(c, [[x - 4 * s, base - 24 * s], [x - 6 * s, base]], 6 * s, "#2a3142", "#6a7086");
  limb(c, [[x + 4 * s, base - 24 * s], [x + 6 * s, base]], 6 * s, "#2a3142", "#6a7086");
  rrect(c, x - 10 * s, base - 50 * s, 20 * s, 28 * s, 6 * s, lin(c, 0, base - 50 * s, 0, base - 22 * s, [[0, shirt], [1, "#1a2030"]]), OUT, 2);
  ball(c, x, base - 60 * s, 9 * s, rad(c, x, base - 60 * s, 10 * s, [[0, "#ffe0c8"], [1, "#b07650"]]), OUT, 2);
  if (laptop) {
    rrect(c, x + 2 * s, base - 42 * s, 22 * s, 4 * s, 1, "#c8d2e6", OUT, 1.5);
    shape(c, [[x + 4 * s, base - 42 * s], [x + 8 * s, base - 58 * s], [x + 26 * s, base - 58 * s], [x + 22 * s, base - 42 * s]], "#16324e", OUT, 1.5);
  }
}

function tower(c: Ctx, x: number, base: number, s: number) {
  line(c, [[x - 30 * s, base], [x, base - 220 * s], [x + 30 * s, base]], "#c8d2e6", 4);
  for (let i = 1; i < 6; i++) {
    const y = base - i * 36 * s;
    const w = 30 * s * (1 - (i * 36) / 220);
    line(c, [[x - w, y], [x + w, y]], "#8a96ae", 2.5);
  }
  glow(c, "#ff4d6a", 10, () => ball(c, x, base - 224 * s, 5, "#ff8fb1", null));
  glow(c, "#2fd6ff", 8, () => {
    for (let i = 1; i <= 3; i++) {
      c.beginPath();
      c.arc(x, base - 200 * s, i * 18, -Math.PI * 0.35, Math.PI * 0.35);
      c.lineWidth = 3;
      c.strokeStyle = "#2fd6ff";
      c.stroke();
    }
  });
}

export function makeArt(scene: Phaser.Scene) {
  const carFrames = (k: string) => ["left", "straight", "right"].map((n, i) => ({ name: `${k}-${n}`, x: i * 160, y: 0, w: 160, h: 96 }));
  canvasTexture(scene, "sr-player", 480, 96, (c) => [-1, 0, 1].forEach((t, i) => car(c, i * 160, t, "#2fd6ff", "#0a4a6a", "#ff4d6a")), carFrames("player"));
  const rivals: [string, string][] = [["#ff4d6a", "#5a0a1a"], ["#ffd23d", "#6a4a08"], ["#b06aff", "#2a0a4a"], ["#3ddc84", "#0a4a2a"]];
  rivals.forEach(([b, d], k) => canvasTexture(scene, `sr-rival-${k}`, 160, 96, (c) => car(c, 0, 0, b, d, "#ff4d6a")));
  for (const m of MEDIA) canvasTexture(scene, `sr-sign-${m}`, 256, 160, (c) => sign(c, m));
  for (const p of PLACES) canvasTexture(scene, `sr-board-${p}`, 320, 320, (c) => board(c, p));
  canvasTexture(scene, "sr-post", 32, 256, (c) => rrect(c, 4, 0, 24, 256, 3, metal(c, 4, 24), OUT, 2.5));
  canvasTexture(scene, "sr-beam", 256, 24, (c) => {
    rrect(c, 0, 2, 256, 20, 2, lin(c, 0, 2, 0, 22, [[0, "#c8d2e6"], [1, "#3a4458"]]), OUT, 2);
    for (let x = 8; x < 256; x += 24) line(c, [[x, 4], [x + 12, 20]], "rgba(10,14,24,.5)", 2);
  });
  canvasTexture(scene, "sr-finish", 512, 64, (c) => {
    for (let r = 0; r < 2; r++) for (let k = 0; k < 16; k++) {
      c.fillStyle = (r + k) % 2 ? "#ffffff" : "#05070c";
      c.fillRect(k * 32, 8 + r * 24, 32, 24);
    }
    c.strokeStyle = OUT;
    c.lineWidth = 4;
    c.strokeRect(2, 6, 508, 52);
  });
  /* Scenery. */
  canvasTexture(scene, "sr-tree", 160, 220, (c) => {
    rrect(c, 72, 140, 16, 76, 3, lin(c, 72, 0, 88, 0, [[0, "#8a5a3a"], [1, "#3a2010"]]), OUT, 2);
    for (const [x, y, r] of [[80, 70, 50], [50, 100, 40], [110, 100, 40], [80, 120, 42]] as const) ball(c, x, y, r, rad(c, x, y, r, [[0, "#7aff9a"], [0.5, "#1f9a4a"], [1, "#0a3a1a"]], x - 14, y - 14), OUT, 2.5);
  });
  canvasTexture(scene, "sr-pole", 120, 320, (c) => {
    rrect(c, 52, 20, 16, 300, 3, lin(c, 52, 0, 68, 0, [[0, "#a07a50"], [1, "#4a2e14"]]), OUT, 2);
    rrect(c, 10, 34, 100, 10, 2, "#6a4a2a", OUT, 2);
    for (const x of [16, 50, 70, 104]) ball(c, x, 30, 5, "#e9fbff", OUT, 1.5);
    rrect(c, 40, 80, 40, 30, 4, "#3a4458", OUT, 2);
  });
  canvasTexture(scene, "sr-factory", 360, 260, (c) => {
    for (const x of [60, 110]) {
      rrect(c, x, 20, 30, 130, 3, metal(c, x, 30, "#5a6478"), OUT, 2.5);
      glow(c, "#ff4d6a", 8, () => ball(c, x + 15, 26, 3, "#ff8fb1", null));
    }
    shape(c, [[10, 256], [10, 120], [100, 80], [100, 120], [190, 80], [190, 120], [280, 80], [280, 120], [350, 120], [350, 256]], lin(c, 0, 80, 0, 256, [[0, "#8a96ae"], [1, "#2a3346"]]), OUT, 3);
    for (let k = 0; k < 5; k++) rrect(c, 30 + k * 62, 160, 44, 30, 2, "#ffd23d", OUT, 2);
    rrect(c, 140, 200, 60, 56, 2, "#3a4458", OUT, 2);
  });
  canvasTexture(scene, "sr-motor", 200, 200, (c) => {
    rrect(c, 20, 130, 160, 60, 6, metal(c, 20, 160, "#4a5470"), OUT, 3);
    ball(c, 100, 110, 60, rad(c, 100, 110, 60, [[0, "#e8eef8"], [0.5, "#6a768e"], [1, "#1a2030"]], 80, 90), OUT, 3);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(c, [[100 + Math.cos(a) * 30, 110 + Math.sin(a) * 30], [100 + Math.cos(a) * 54, 110 + Math.sin(a) * 54]], "#2a3142", 4);
    }
    glow(c, "#ffe36e", 16, () => {
      line(c, [[150, 40], [132, 70], [156, 74], [134, 106]], "#ffe36e", 5);
      line(c, [[40, 30], [58, 60], [36, 66], [56, 96]], "#ffe36e", 4);
    });
  });
  canvasTexture(scene, "sr-office", 300, 400, (c) => {
    rrect(c, 20, 20, 260, 380, 6, lin(c, 20, 0, 280, 0, [[0, "#6a8ab0"], [0.4, "#2a4060"], [1, "#0d1a2e"]]), OUT, 3);
    for (let r = 0; r < 12; r++) for (let k = 0; k < 6; k++) {
      const on = (r * 5 + k * 3) % 7 < 3;
      rrect(c, 36 + k * 40, 36 + r * 30, 28, 18, 2, on ? "#ffe9a8" : "#16324e", null);
    }
    glint(c, 40, 40, 8, 0.3);
  });
  canvasTexture(scene, "sr-house", 240, 200, (c) => {
    house(c, 120, 196, 2);
    rrect(c, 196, 120, 30, 26, 3, "#2a3346", OUT, 2);
  });
  canvasTexture(scene, "sr-campus", 360, 300, (c) => {
    rrect(c, 20, 60, 320, 236, 4, lin(c, 0, 60, 0, 296, [[0, "#d0a880"], [1, "#6a4a30"]]), OUT, 3);
    shape(c, [[10, 64], [180, 10], [350, 64]], "#7a2a20", OUT, 3);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) rrect(c, 36 + k * 44, 84 + r * 46, 24, 28, 2, "#9fd8ff", OUT, 1.5);
    rrect(c, 150, 236, 60, 60, 2, "#3a2010", OUT, 2);
  });
  canvasTexture(scene, "sr-tower", 160, 460, (c) => tower(c, 80, 456, 2));
  canvasTexture(scene, "sr-people", 160, 140, (c) => {
    person(c, 40, 136, 1.5, 0, true);
    person(c, 110, 136, 1.5, 2, true);
  });
  canvasTexture(scene, "sr-park", 160, 140, (c) => {
    rrect(c, 10, 96, 140, 12, 3, "#8a5a3a", OUT, 2);
    person(c, 80, 136, 1.5, 1, false);
    rrect(c, 104, 50, 12, 20, 2, "#1a2030", OUT, 1.5);
  });
  canvasTexture(scene, "sr-kmsign", 160, 200, (c) => {
    rrect(c, 72, 90, 16, 110, 2, metal(c, 72, 16), OUT, 2);
    rrect(c, 8, 10, 144, 84, 8, "#1e5a3a", "#e9fbff", 4);
    text(c, "CITY", 80, 36, 22, "#ffffff");
    text(c, "40 km", 80, 68, 24, "#ffd23d");
  });
  /* Sky, far skyline, TV static. */
  canvasTexture(scene, "sr-sky", 8, 256, (c) => {
    c.fillStyle = lin(c, 0, 0, 0, 256, [[0, "#0a0a3a"], [0.5, "#5a2a8a"], [0.85, "#ff7a5a"], [1, "#ffd08a"]]);
    c.fillRect(0, 0, 8, 256);
  });
  canvasTexture(scene, "sr-far", 1024, 200, (c) => {
    for (let i = 0; i < 40; i++) {
      const x = i * 26;
      const h = 40 + ((i * 37) % 90);
      c.fillStyle = "#1a1040";
      c.fillRect(x, 200 - h, 24, h);
      for (let y = 200 - h + 6; y < 196; y += 10) {
        c.fillStyle = (i + y) % 3 ? "rgba(255,210,120,.25)" : "rgba(255,210,120,.7)";
        c.fillRect(x + 5, y, 4, 3);
        c.fillRect(x + 14, y, 4, 3);
      }
    }
  });
  canvasTexture(scene, "sr-static", 256, 256, (c) => {
    const img = c.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
  canvasTexture(scene, "sr-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
