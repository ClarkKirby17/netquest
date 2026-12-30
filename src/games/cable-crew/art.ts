import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, limb, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx } from "../core/paint";
import { MEDIA, MEDIUM_INFO, type Medium } from "@/lib/skill/cable-crew";

/* ══════════════════════════════════════════════════════════════
   CABLE CREW ART: top-down office floor, painted at 2× (scale 0.5)

   Floors per room (server room raised floor, office carpet, corridor
   tiles, motor-room diamond plate, warehouse concrete, lobby marble),
   walls with a lit top edge, and props: spool shelf, server racks with
   the patch panel, desks with PCs, industrial motors with spinning
   fans, the elevator, the lobby TV, the street box, the ISP conduit,
   pallets, an access point. The tech (4 directions, walking), a rat,
   warehouse workers with handheld scanners, and the crimp tool.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const T = 80; // painted tile size (40 in the world)

const frames = (prefix: string, n: number, w: number, h: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}-${i}`, x: i * w, y: 0, w, h }));

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 900) {
  c.fillStyle = color;
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(s, x, y);
}

/* Small seeded noise so textures look hand-made but stay the same each load. */
function noise(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
}

/* ─────────────────────────── floors ─────────────────────────── */

function floorServer(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, lin(c, 0, 0, T, T, [[0, "#3a4458"], [1, "#2a3244"]]), null);
  /* Raised-floor panels with corner pedestal bolts and a vent panel. */
  rrect(c, 3, 3, T - 6, T - 6, 4, lin(c, 0, 0, 0, T, [[0, "#4a566e"], [1, "#323b50"]]), "#1c2230", 2);
  for (const [x, y] of [[9, 9], [T - 9, 9], [9, T - 9], [T - 9, T - 9]]) ball(c, x, y, 3, "#8a96ae", OUT, 1);
  for (let i = 0; i < 5; i++) line(c, [[24, 28 + i * 6], [56, 28 + i * 6]], "#20283a", 2.5);
}

function floorCarpet(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, "#33465e", null);
  const r = noise(11);
  for (let i = 0; i < 220; i++) {
    c.fillStyle = r() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)";
    c.fillRect(r() * T, r() * T, 2, 2);
  }
  c.strokeStyle = "rgba(120,170,220,.12)";
  c.lineWidth = 2;
  c.strokeRect(1, 1, T - 2, T - 2);
}

function floorCorridor(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, lin(c, 0, 0, T, T, [[0, "#c9ced8"], [1, "#a9b0bd"]]), null);
  c.strokeStyle = "#8a92a2";
  c.lineWidth = 2;
  c.strokeRect(1, 1, T - 2, T - 2);
  c.fillStyle = "rgba(255,255,255,.25)";
  c.fillRect(6, 6, 30, 4);
}

function floorPlate(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, lin(c, 0, 0, T, T, [[0, "#5d6470"], [1, "#3d434e"]]), null);
  for (let y = 6; y < T; y += 14) for (let x = (y / 14) % 2 ? 6 : 13; x < T; x += 14) {
    c.save();
    c.translate(x, y);
    c.rotate(Math.PI / 4);
    rrect(c, -5, -1.5, 10, 3, 1.5, "#7b8492", null);
    c.restore();
  }
  c.strokeStyle = "#2a2f38";
  c.lineWidth = 2;
  c.strokeRect(1, 1, T - 2, T - 2);
}

function floorConcrete(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, "#7c7a74", null);
  const r = noise(5);
  for (let i = 0; i < 160; i++) {
    c.fillStyle = r() < 0.5 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.09)";
    c.fillRect(r() * T, r() * T, 2 + r() * 2, 2);
  }
  c.strokeStyle = "rgba(0,0,0,.18)";
  c.lineWidth = 1.5;
  c.strokeRect(0.5, 0.5, T - 1, T - 1);
}

function floorMarble(c: Ctx) {
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * 40;
    const y = Math.floor(i / 2) * 40;
    rrect(c, x, y, 40, 40, 0, (i === 0 || i === 3) ? lin(c, x, y, x + 40, y + 40, [[0, "#f1ece2"], [1, "#d8d1c4"]]) : lin(c, x, y, x + 40, y + 40, [[0, "#4a4f5c"], [1, "#2e323c"]]), null);
  }
  line(c, [[6, 14], [22, 30], [30, 26]], "rgba(150,140,120,.35)", 1.5);
  line(c, [[48, 52], [70, 70]], "rgba(255,255,255,.18)", 1.5);
}

function wall(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, lin(c, 0, 0, 0, T, [[0, "#1d2535"], [1, "#111723"]]), null);
  /* Lit top edge + brick lines. */
  rrect(c, 0, 0, T, 12, 0, lin(c, 0, 0, 0, 12, [[0, "#6f86a8"], [1, "#3a4a66"]]), null);
  c.strokeStyle = "rgba(255,255,255,.06)";
  c.lineWidth = 2;
  for (let y = 26; y < T; y += 16) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(T, y);
    c.stroke();
  }
}

function door(c: Ctx) {
  floorCorridor(c);
  rrect(c, 0, 30, T, 20, 2, lin(c, 0, 30, 0, 50, [[0, "#9aa3b4"], [1, "#6b7486"]]), OUT, 2);
  line(c, [[8, 40], [T - 8, 40]], "rgba(255,255,255,.3)", 2);
}

/* ─────────────────────────── props ─────────────────────────── */

function spool(c: Ctx, x: number, y: number, m: Medium) {
  const col = "#" + MEDIUM_INFO[m].color.toString(16).padStart(6, "0");
  ball(c, x, y, 30, metal(c, x - 30, 60, "#5a6478"), OUT, 3);
  ball(c, x, y, 24, rad(c, x, y, 24, [[0, rgba(col, 1)], [0.7, col], [1, "#000000"]], x - 8, y - 8), OUT, 2);
  for (let i = 0; i < 4; i++) {
    c.strokeStyle = "rgba(0,0,0,.35)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, 10 + i * 4, 0, Math.PI * 2);
    c.stroke();
  }
  ball(c, x, y, 7, "#c8d2e6", OUT, 2);
  glint(c, x - 10, y - 12, 4, 0.6);
}

function shelf(c: Ctx, m: Medium) {
  rrect(c, 4, 10, T - 8, T - 14, 6, lin(c, 0, 10, 0, T, [[0, "#8a6a42"], [1, "#4a3620"]]), OUT, 3);
  rrect(c, 10, 14, T - 20, 8, 2, "#b89060", null);
  spool(c, T / 2, 44, m);
  rrect(c, 14, T - 16, T - 28, 12, 3, "#f4f1ea", OUT, 1.5);
  text(c, MEDIUM_INFO[m].short.toUpperCase(), T / 2, T - 10, 9, "#1a1a1a");
}

function rack(c: Ctx, withPanel: boolean) {
  rrect(c, 8, 2, T - 16, T - 6, 6, lin(c, 8, 0, T - 8, 0, [[0, "#3a4256"], [0.5, "#222838"], [1, "#12161f"]]), OUT, 3);
  for (let i = 0; i < 6; i++) {
    const y = 10 + i * 11;
    rrect(c, 14, y, T - 28, 8, 2, "#0c1018", "#3a4660", 1);
    for (let k = 0; k < 4; k++) {
      const on = (i * 7 + k * 3) % 5 !== 0;
      glow(c, on ? "#3ddc84" : "#ff9a3d", 4, () => ball(c, 20 + k * 6, y + 4, 1.6, on ? "#7dffb0" : "#ffbf7a", null));
    }
  }
  if (withPanel) {
    /* The patch panel: a row of RJ-45 ports with a blue label. */
    rrect(c, 10, 52, T - 20, 18, 3, "#d8dee8", OUT, 2);
    for (let k = 0; k < 8; k++) rrect(c, 14 + k * 7, 58, 5, 6, 1, "#1a1f2a", null);
    rrect(c, 10, 46, T - 20, 6, 2, "#3d8bff", null);
  }
}

function patchPanel(c: Ctx) {
  /* The spot the tech stands on, with a floor arrow toward the rack. */
  floorServer(c);
  glow(c, "#2fd6ff", 10, () => rrect(c, 12, 12, T - 24, T - 24, 10, "rgba(47,214,255,.15)", "#2fd6ff", 3));
  text(c, "PANEL", T / 2, T / 2, 13, "#bff6ff");
}

function desk(c: Ctx) {
  /* Desk top with a monitor, keyboard and a wall-plate jack, chair below. */
  rrect(c, 6, 8, T - 12, 34, 4, lin(c, 0, 8, 0, 42, [[0, "#d2b48a"], [1, "#9c7a50"]]), OUT, 2.5);
  rrect(c, 22, 10, 36, 18, 3, lin(c, 0, 10, 0, 28, [[0, "#253248"], [1, "#0e1420"]]), OUT, 2);
  rrect(c, 25, 13, 30, 12, 2, lin(c, 0, 13, 0, 25, [[0, "#5ad1ff"], [1, "#1f5c9a"]]), null);
  rrect(c, 26, 31, 28, 7, 2, "#e4e7ee", OUT, 1.5);
  rrect(c, 60, 28, 10, 10, 2, "#f4f4f4", OUT, 1.5);
  rrect(c, 62, 31, 6, 5, 1, "#2a3040", null);
  ball(c, 40, 58, 12, lin(c, 0, 46, 0, 70, [[0, "#3a4458"], [1, "#1a2030"]]), OUT, 2.5);
  rrect(c, 30, 62, 20, 8, 3, "#2a3346", OUT, 2);
}

function motor(c: Ctx, f: number) {
  /* An industrial motor, top-down: finned housing, a spinning fan cover. */
  oval(c, 40, 46, 34, 30, 0, "rgba(0,0,0,.35)", null);
  rrect(c, 6, 8, 68, 62, 14, lin(c, 6, 0, 74, 0, [[0, "#3f6fb0"], [0.45, "#2a4f88"], [1, "#132848"]]), OUT, 3);
  for (let i = 0; i < 7; i++) line(c, [[12, 16 + i * 8], [68, 16 + i * 8]], "rgba(0,0,0,.35)", 2.5);
  ball(c, 40, 39, 20, metal(c, 20, 40, "#4a5468"), OUT, 2.5);
  c.save();
  c.translate(40, 39);
  c.rotate((f * Math.PI) / 6);
  for (let i = 0; i < 3; i++) {
    c.rotate((Math.PI * 2) / 3);
    oval(c, 0, -9, 5, 9, 0, "#c8d2e6", OUT, 1.5);
  }
  c.restore();
  ball(c, 40, 39, 4, "#ffd23d", OUT, 1.5);
  /* Hazard tag. */
  shape(c, [[60, 60], [72, 60], [66, 50]], "#ffd23d", OUT, 1.5);
  text(c, "!", 66, 57, 9, "#1a1a1a");
}

function controller(c: Ctx) {
  rrect(c, 10, 6, T - 20, T - 16, 6, lin(c, 0, 6, 0, T, [[0, "#ffd23d"], [1, "#b8901a"]]), OUT, 3);
  rrect(c, 18, 14, T - 36, 26, 3, lin(c, 0, 14, 0, 40, [[0, "#0e2a1a"], [1, "#04120a"]]), OUT, 2);
  line(c, [[22, 30], [30, 22], [38, 32], [46, 20], [56, 28]], "#3ddc84", 2.5);
  for (let k = 0; k < 3; k++) ball(c, 26 + k * 14, 52, 5, ["#ff3d71", "#3ddc84", "#2fd6ff"][k], OUT, 1.5);
  rrect(c, 52, 58, 10, 8, 2, "#f4f4f4", OUT, 1.5);
}

function elevator(c: Ctx) {
  rrect(c, 0, 0, T * 2, T, 0, lin(c, 0, 0, 0, T, [[0, "#2a3040"], [1, "#151a24"]]), null);
  for (const x of [8, T + 2]) rrect(c, x, 10, T - 10, T - 18, 4, lin(c, x, 0, x + T - 10, 0, [[0, "#d8dee8"], [0.5, "#9aa3b4"], [1, "#6b7486"]]), OUT, 2.5);
  line(c, [[T, 10], [T, T - 8]], OUT, 3);
  glow(c, "#ffd23d", 8, () => {
    rrect(c, T - 14, 2, 28, 7, 2, "#ffd23d", OUT, 1);
  });
  text(c, "LIFT", T, 6, 7, "#1a1a1a");
}

function tv(c: Ctx) {
  floorMarble(c);
  rrect(c, 6, 4, T - 12, 40, 4, lin(c, 0, 4, 0, 44, [[0, "#1a1f2a"], [1, "#05070c"]]), OUT, 3);
  rrect(c, 10, 8, T - 20, 32, 2, lin(c, 0, 8, T, 40, [[0, "#2a3a6a"], [0.6, "#0e1830"], [1, "#05070c"]]), null);
  line(c, [[14, 36], [62, 12]], "rgba(255,255,255,.08)", 6);
  rrect(c, 26, 50, 28, 14, 3, "#2a3040", OUT, 2);
  ball(c, 40, 57, 4, "#d8a040", OUT, 1.5); // F-connector
}

function streetBox(c: Ctx) {
  rrect(c, 8, 8, T - 16, T - 16, 6, lin(c, 0, 8, 0, T, [[0, "#6fa070"], [1, "#3a6040"]]), OUT, 3);
  rrect(c, 16, 16, T - 32, 14, 2, "#2a4a30", null);
  text(c, "CATV", T / 2, 23, 10, "#d8ffd8");
  for (let k = 0; k < 3; k++) ball(c, 26 + k * 14, 50, 5, "#d8a040", OUT, 1.5);
}

function conduit(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, lin(c, 0, 0, 0, T, [[0, "#1d2535"], [1, "#111723"]]), null);
  ball(c, 40, 40, 26, metal(c, 14, 52, "#5a6478"), OUT, 3);
  ball(c, 40, 40, 16, "#05070c", OUT, 2);
  text(c, "ISP", 40, 72, 12, "#ffe14d");
}

function exitDoor(c: Ctx) {
  rrect(c, 0, 0, T, T, 0, lin(c, 0, 0, T, 0, [[0, "#2a3346"], [1, "#151a24"]]), null);
  rrect(c, 10, 6, T - 20, T - 12, 4, lin(c, 0, 0, 0, T, [[0, "#3a8a5a"], [1, "#1f5a38"]]), OUT, 3);
  text(c, "BLDG", 40, 30, 11, "#d8ffe8");
  text(c, "B →", 40, 48, 14, "#ffffff");
}

function apCrate(c: Ctx) {
  rrect(c, 10, 14, T - 20, T - 24, 4, lin(c, 0, 14, 0, T, [[0, "#c8a46a"], [1, "#8a6a3a"]]), OUT, 3);
  line(c, [[10, 30], [T - 10, 30]], "#6a4a20", 3);
  ball(c, 40, 50, 13, rad(c, 40, 50, 13, [[0, "#ffffff"], [1, "#c8d2e6"]], 36, 46), OUT, 2);
  glow(c, "#2fd6ff", 6, () => ball(c, 40, 50, 3, "#2fd6ff", null));
  text(c, "AP", 40, 22, 9, "#3a2a10");
}

export function accessPoint(c: Ctx, cx: number, cy: number, r: number) {
  ball(c, cx, cy, r, rad(c, cx, cy, r, [[0, "#ffffff"], [0.8, "#dfe6f0"], [1, "#9aa3b4"]], cx - r / 3, cy - r / 3), OUT, 2.5);
  glow(c, "#2fd6ff", 8, () => ball(c, cx, cy, r * 0.22, "#2fd6ff", null));
}

function pallet(c: Ctx) {
  rrect(c, 6, 10, T - 12, T - 18, 3, lin(c, 0, 10, 0, T, [[0, "#b8915a"], [1, "#7a5a30"]]), OUT, 2.5);
  for (let k = 0; k < 2; k++) rrect(c, 12 + k * 30, 14, 26, 26, 3, lin(c, 0, 14, 0, 40, [[0, "#d9b98a"], [1, "#a8865a"]]), OUT, 2);
  rrect(c, 22, 40, 34, 26, 3, lin(c, 0, 40, 0, 66, [[0, "#d9b98a"], [1, "#a8865a"]]), OUT, 2);
  line(c, [[22, 52], [56, 52]], "#c84a3a", 2);
}

function plant(c: Ctx) {
  ball(c, 40, 54, 14, lin(c, 0, 40, 0, 68, [[0, "#c86a3a"], [1, "#7a3a1a"]]), OUT, 2.5);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    oval(c, 40 + Math.cos(a) * 14, 36 + Math.sin(a) * 12, 10, 5, a, lin(c, 0, 20, 0, 50, [[0, "#6fdc7a"], [1, "#1f7a3a"]]), OUT, 1.5);
  }
}

/* ─────────────────────────── characters ─────────────────────────── */

/** The tech, top-down 3/4: hard hat, hi-vis vest, tool belt. dir 0 down, 1 left, 2 right, 3 up. */
function tech(c: Ctx, ox: number, dir: number, step: number) {
  const cx = ox + 40;
  const sw = step === 0 ? 0 : step === 1 ? 5 : -5;
  oval(c, cx, 70, 18, 6, 0, "rgba(0,0,0,.35)", null);
  /* Legs. */
  if (dir === 1 || dir === 2) {
    limb(c, [[cx - 3, 52], [cx - 3 + sw, 68]], 8, "#2a3a5a", "#4a5a7a");
    limb(c, [[cx + 3, 52], [cx + 3 - sw, 68]], 8, "#22304a", "#3a4a6a");
  } else {
    limb(c, [[cx - 7, 52], [cx - 7, 66 + sw / 2]], 8, "#2a3a5a", "#4a5a7a");
    limb(c, [[cx + 7, 52], [cx + 7, 66 - sw / 2]], 8, "#2a3a5a", "#4a5a7a");
  }
  /* Body + vest. */
  rrect(c, cx - 15, 30, 30, 26, 9, lin(c, cx - 15, 0, cx + 15, 0, [[0, "#ff9a2e"], [0.6, "#ff7a1a"], [1, "#c8500a"]]), OUT, 2.5);
  line(c, [[cx - 13, 44], [cx + 13, 44]], "#e9fbff", 3);
  if (dir !== 3) line(c, [[cx, 31], [cx, 55]], "#7a3a0a", 2);
  rrect(c, cx - 15, 52, 30, 5, 2, "#3a2a1a", OUT, 1.5);
  /* Arms. */
  const ax = dir === 1 ? -4 : dir === 2 ? 4 : 0;
  limb(c, [[cx - 15, 34], [cx - 18 + ax, 48 - sw / 2]], 7, "#ff8a2e", "#ffc07a");
  limb(c, [[cx + 15, 34], [cx + 18 + ax, 48 + sw / 2]], 7, "#ff8a2e", "#ffc07a");
  /* Head + hard hat. */
  const hx = cx + (dir === 1 ? -3 : dir === 2 ? 3 : 0);
  ball(c, hx, 22, 10, lin(c, 0, 12, 0, 32, [[0, "#f2c9a0"], [1, "#c8946a"]]), OUT, 2);
  if (dir === 0) {
    ball(c, hx - 4, 24, 1.8, OUT, null);
    ball(c, hx + 4, 24, 1.8, OUT, null);
  }
  oval(c, hx, 16, 13, 9, 0, lin(c, 0, 7, 0, 25, [[0, "#fff27a"], [0.5, "#ffd23d"], [1, "#c89a10"]]), OUT, 2.5);
  rrect(c, hx - 14, 18, 28, 4, 2, "#e8b820", OUT, 1.5);
  glint(c, hx - 4, 11, 3, 0.8);
}

function rat(c: Ctx, ox: number, f: number) {
  const cx = ox + 30;
  line(c, [[cx + 14, 20], [cx + 26, 16 + f * 6], [cx + 30, 22]], "#c88a8a", 3);
  oval(c, cx, 20, 16, 10, 0, lin(c, 0, 10, 0, 30, [[0, "#9a8a80"], [1, "#4a3e38"]]), OUT, 2);
  ball(c, cx - 14, 18, 7, "#8a7a70", OUT, 2);
  ball(c, cx - 10, 11, 4, "#d8a0a0", OUT, 1.5);
  ball(c, cx - 18, 16, 1.6, "#ff3d71", null);
  ball(c, cx - 21, 19, 2, "#ff9aaa", null);
  for (const d of [-1, 1]) line(c, [[cx - 4 + d * 6, 28], [cx - 4 + d * 8, 32 + f * 2]], "#6a5a50", 2.5);
}

function worker(c: Ctx, ox: number, f: number) {
  const cx = ox + 30;
  oval(c, cx, 54, 14, 5, 0, "rgba(0,0,0,.3)", null);
  limb(c, [[cx - 5, 40], [cx - 5 + (f ? 3 : -3), 52]], 7, "#2a3346", "#4a5468");
  limb(c, [[cx + 5, 40], [cx + 5 - (f ? 3 : -3), 52]], 7, "#2a3346", "#4a5468");
  rrect(c, cx - 12, 20, 24, 24, 8, lin(c, 0, 20, 0, 44, [[0, "#3ddc84"], [1, "#1f8a4a"]]), OUT, 2);
  ball(c, cx, 14, 9, lin(c, 0, 5, 0, 23, [[0, "#c8946a"], [1, "#8a5a3a"]]), OUT, 2);
  oval(c, cx, 9, 9, 5, 0, "#2a2a2a", null);
  /* The handheld scanner, beaming. */
  rrect(c, cx + 10, 26, 10, 14, 2, "#1a1f2a", OUT, 1.5);
  glow(c, "#ff3d71", 6, () => line(c, [[cx + 15, 26], [cx + 18, 18]], "#ff3d71", 2));
}

/* ─────────────────────────── crimp view ─────────────────────────── */

export const WIRE_COLORS: Record<string, [string, string]> = {
  "white-orange": ["#ffffff", "#ff8a1a"],
  orange: ["#ff8a1a", "#ff8a1a"],
  "white-green": ["#ffffff", "#2fbf5a"],
  blue: ["#2f6fff", "#2f6fff"],
  "white-blue": ["#ffffff", "#2f6fff"],
  green: ["#2fbf5a", "#2fbf5a"],
  "white-brown": ["#ffffff", "#8a5a2a"],
  brown: ["#8a5a2a", "#8a5a2a"],
};

/** One wire, vertical, 36×200 (painted): a striped white or a solid colour. */
function wire(c: Ctx, ox: number, name: string) {
  const [base, stripe] = WIRE_COLORS[name];
  const x = ox + 6;
  rrect(c, x, 0, 24, 200, 10, base, OUT, 3);
  if (base !== stripe) {
    c.save();
    c.beginPath();
    c.roundRect(x, 0, 24, 200, 10);
    c.clip();
    c.fillStyle = stripe;
    for (let y = -20; y < 220; y += 26) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 24, y + 12);
      c.lineTo(x + 24, y + 22);
      c.lineTo(x, y + 10);
      c.closePath();
      c.fill();
    }
    c.restore();
    c.strokeStyle = OUT;
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(x, 0, 24, 200, 10);
    c.stroke();
  }
  rrect(c, x + 4, 4, 5, 192, 3, "rgba(255,255,255,.35)", null);
  rrect(c, x + 6, 186, 12, 14, 2, lin(c, 0, 186, 0, 200, [[0, "#ffe8a0"], [1, "#c8901a"]]), null);
}

function rj45(c: Ctx) {
  /* A clear RJ-45 plug seen from above, 8 gold contacts, latch down. */
  rrect(c, 6, 6, 388, 120, 16, "rgba(220,235,255,.22)", "#dfe8f4", 4);
  rrect(c, 140, 116, 120, 34, 6, "rgba(220,235,255,.22)", "#dfe8f4", 3);
  for (let k = 0; k < 8; k++) rrect(c, 30 + k * 44, 14, 28, 30, 3, lin(c, 0, 14, 0, 44, [[0, "#fff0b0"], [1, "#c8901a"]]), OUT, 2);
  glint(c, 40, 70, 8, 0.25);
}

/* ─────────────────────────── make everything ─────────────────────────── */

export function makeArt(scene: Phaser.Scene) {
  const tile = (key: string, draw: (c: Ctx) => void) => canvasTexture(scene, key, T, T, draw);
  tile("cc-f-server", floorServer);
  tile("cc-f-carpet", floorCarpet);
  tile("cc-f-corridor", floorCorridor);
  tile("cc-f-plate", floorPlate);
  tile("cc-f-concrete", floorConcrete);
  tile("cc-f-marble", floorMarble);
  tile("cc-wall", wall);
  tile("cc-door", door);
  for (const m of MEDIA) tile(`cc-shelf-${m}`, (c) => shelf(c, m));
  tile("cc-rack", (c) => rack(c, false));
  tile("cc-rack-panel", (c) => rack(c, true));
  tile("cc-panel", patchPanel);
  tile("cc-desk", desk);
  tile("cc-controller", controller);
  tile("cc-tv", tv);
  tile("cc-street", streetBox);
  tile("cc-conduit", conduit);
  tile("cc-exit", exitDoor);
  tile("cc-apcrate", apCrate);
  tile("cc-pallet", pallet);
  tile("cc-plant", plant);
  canvasTexture(scene, "cc-motor", T * 4, T, (c) => [0, 1, 2, 3].forEach((f) => {
    c.save();
    c.translate(f * T, 0);
    motor(c, f);
    c.restore();
  }), frames("motor", 4, T, T));
  canvasTexture(scene, "cc-elevator", T * 2, T, elevator);
  canvasTexture(scene, "cc-ap", 40, 40, (c) => accessPoint(c, 20, 20, 16));
  /* Tech: 4 directions × 3 steps (stand, left, right). */
  canvasTexture(scene, "cc-tech", T * 12, T, (c) => {
    for (let d = 0; d < 4; d++) for (let s = 0; s < 3; s++) tech(c, (d * 3 + s) * T, d, s);
  }, Array.from({ length: 12 }, (_, i) => ({ name: `tech-${Math.floor(i / 3)}-${i % 3}`, x: i * T, y: 0, w: T, h: T })));
  canvasTexture(scene, "cc-rat", 120, 40, (c) => [0, 1].forEach((f) => rat(c, f * 60, f)), frames("rat", 2, 60, 40));
  canvasTexture(scene, "cc-worker", 120, 64, (c) => [0, 1].forEach((f) => worker(c, f * 60, f)), frames("worker", 2, 60, 64));
  canvasTexture(scene, "cc-wires", 36 * 8, 200, (c) => Object.keys(WIRE_COLORS).forEach((n, i) => wire(c, i * 36, n)),
    Object.keys(WIRE_COLORS).map((n, i) => ({ name: n, x: i * 36, y: 0, w: 36, h: 200 })));
  canvasTexture(scene, "cc-rj45", 400, 160, rj45);
  canvasTexture(scene, "cc-spark", 24, 24, (c) => glow(c, "#9fd8ff", 6, () => line(c, [[4, 2], [12, 10], [8, 12], [20, 22]], "#e9fbff", 2.5)));
  canvasTexture(scene, "cc-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
  canvasTexture(scene, "cc-ring", 80, 80, (c) => glow(c, "#ffe14d", 10, () => {
    c.strokeStyle = "#ffe14d";
    c.lineWidth = 5;
    c.beginPath();
    c.arc(40, 40, 30, 0, Math.PI * 2);
    c.stroke();
  }));
  for (const m of MEDIA) canvasTexture(scene, `cc-spool-${m}`, 64, 64, (c) => spool(c, 32, 32, m));
}
