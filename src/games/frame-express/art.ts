import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, lin, line, metal, OUT, oval, rad, rgba, rrect, shape, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   FRAME EXPRESS ART, painted at 2×

   A toy-railway look: meadow green, gravel beds, wooden ties and steel
   rails. The yard (where trains are built) with its siding and the
   arrivals track; every car of a frame (three engines: Ethernet blue,
   802.11 teal, PPP orange; the TO and FROM address cars; the IPv4 and
   IPv6 type cars; the cargo boxcar with the packet; the FCS caboose),
   station platforms, a hub junction box, a switch gantry, a Wi-Fi
   access-point mast and a WAN tunnel for the line map.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const W = 1280;
export const H = 760;
export const MAP_Y = 215;
export const YARD_TOP = 340;
export const SIDING_Y = 492;
export const ARRIVE_Y = 404;
export const CAR_W = 96;

const S = 2;

function label(c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 900) {
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = Math.max(3, size / 4);
  c.strokeStyle = OUT;
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/** Straight track from x0 to x1 at y (2× units). */
export function track(c: Ctx, x0: number, x1: number, y: number) {
  rrect(c, x0, y - 22, x1 - x0, 44, 10, lin(c, 0, y - 22, 0, y + 22, [[0, "#b8a890"], [1, "#8a7a60"]]), null);
  for (let x = x0 + 8; x < x1 - 8; x += 26) rrect(c, x, y - 18, 14, 36, 3, lin(c, x, 0, x + 14, 0, [[0, "#8a5a30"], [1, "#5a3a1a"]]), "rgba(0,0,0,.4)", 2);
  for (const dy of [-10, 10]) {
    rrect(c, x0, y + dy - 3, x1 - x0, 6, 3, metal(c, x0, 6, "#9aa4b8"), null);
    line(c, [[x0, y + dy - 2], [x1, y + dy - 2]], "rgba(255,255,255,.5)", 1.5);
  }
}

function meadow(c: Ctx, w: number, h: number) {
  rrect(c, 0, 0, w, h, 0, lin(c, 0, 0, 0, h, [[0, "#7cc46a"], [1, "#4f9a4a"]]), null);
  for (let i = 0; i < 260; i++) {
    const x = (i * 97) % w;
    const y = (i * 61) % h;
    line(c, [[x, y], [x + 3, y - 10]], "rgba(30,90,40,.35)", 3);
  }
  for (let i = 0; i < 26; i++) {
    const x = (i * 211) % w;
    const y = 40 + ((i * 131) % (h - 80));
    ball(c, x, y, 6, i % 3 ? "#fff6a0" : "#ffb0c8", null);
  }
}

function yard(c: Ctx) {
  const w = W * S;
  const h = (H - YARD_TOP) * S;
  meadow(c, w, h);
  rrect(c, 20, 20, 1990, h - 40, 30, "rgba(60,40,20,.18)", "rgba(60,40,20,.35)", 4);
  label(c, "THE YARD", 120, 50, 26, "#fff6d0");
  /* Arrivals track and the siding where trains are built. */
  track(c, 40, 1980, (ARRIVE_Y - YARD_TOP) * S);
  track(c, 40, 1980, (SIDING_Y - YARD_TOP) * S);
  label(c, "ARRIVALS", 120, (ARRIVE_Y - YARD_TOP) * S - 36, 20, "#fff6d0");
  label(c, "BUILD SIDING  (engine first →)", 220, (SIDING_Y - YARD_TOP) * S - 36, 20, "#fff6d0");
  /* Buffer stop. */
  rrect(c, 30, (SIDING_Y - YARD_TOP) * S - 30, 22, 60, 4, "#a8203a", OUT, 3);
  /* Control hut for the dispatch panel. */
  rrect(c, 2010, 20, 530, h - 40, 26, lin(c, 0, 20, 0, h, [[0, "#3a2a1a"], [1, "#241a10"]]), OUT, 5);
  label(c, "SIGNAL BOX", 2275, 54, 24, "#ffe27a");
}

function car(c: Ctx, kind: string) {
  const w = 184;
  const top = 18;
  const body = (fill: string, dark: string) => rrect(c, 4, top, w, 70, 12, lin(c, 0, top, 0, top + 70, [[0, fill], [1, dark]]), OUT, 4);
  const wheels = () => {
    for (const x of [36, 152]) {
      ball(c, x, 96, 14, metal(c, x - 14, 28, "#3a4256"), OUT, 3);
      ball(c, x, 96, 5, "#c8d2e6", null);
    }
    rrect(c, 0, 62, 8, 10, 2, "#3a4256", OUT, 2);
    rrect(c, w, 62, 8, 10, 2, "#3a4256", OUT, 2);
  };
  wheels();
  const engine = (fill: string, dark: string, name: string) => {
    body(fill, dark);
    rrect(c, 120, top - 14, 60, 84, 10, lin(c, 0, top - 14, 0, top + 70, [[0, fill], [1, dark]]), OUT, 4);
    rrect(c, 130, top - 4, 40, 26, 5, "#d8f6ff", OUT, 3);
    rrect(c, 24, top - 20, 22, 26, 4, "#2a2a2a", OUT, 3);
    shape(c, [[4, top + 70], [-6, top + 86], [30, top + 86], [30, top + 70]], "#3a4256", OUT, 3);
    label(c, name, 66, top + 36, name.length > 4 ? 22 : 26, "#ffffff");
    glint(c, 140, top + 2, 5);
  };
  switch (kind) {
    case "ETH": return engine("#5aa8ff", "#1f4aa8", "ETH");
    case "WIFI": return engine("#4fe0d0", "#127a70", "802.11");
    case "PPP": return engine("#ffb24d", "#a8601a", "PPP");
    case "TO":
    case "FROM": {
      body(kind === "TO" ? "#ffe27a" : "#ffd0a0", kind === "TO" ? "#b88a10" : "#b86a2a");
      rrect(c, 34, top + 12, 120, 44, 8, "#fffbe8", OUT, 3);
      label(c, kind, 94, top + 34, 26, "#3a2a10");
      return;
    }
    case "V4":
    case "V6": {
      body(kind === "V4" ? "#7dff9a" : "#c9a2ff", kind === "V4" ? "#1f8a3a" : "#5a2ab0");
      oval(c, 94, top + 34, 56, 24, 0, "rgba(255,255,255,.85)", OUT, 3);
      label(c, kind === "V4" ? "IPv4" : "IPv6", 94, top + 34, 24, "#1a2030");
      return;
    }
    case "DATA": {
      body("#d8b888", "#8a6a3a");
      for (let i = 0; i < 6; i++) line(c, [[20 + i * 30, top + 6], [20 + i * 30, top + 64]], "rgba(90,60,30,.4)", 3);
      rrect(c, 46, top + 14, 96, 40, 6, "#e9eef8", OUT, 3);
      label(c, "PACKET", 94, top + 34, 18, "#1a2030");
      return;
    }
    case "FCS": {
      body("#ff6b8e", "#a8203a");
      rrect(c, 60, top - 18, 68, 26, 6, lin(c, 0, top - 18, 0, top + 8, [[0, "#ff8fb1"], [1, "#a8203a"]]), OUT, 3);
      rrect(c, 32, top + 16, 34, 28, 4, "#ffe9a0", OUT, 3);
      label(c, "FCS", 128, top + 34, 26, "#ffffff");
      return;
    }
  }
}

function platform(c: Ctx) {
  rrect(c, 10, 40, 220, 60, 10, lin(c, 0, 40, 0, 100, [[0, "#d8d0c0"], [1, "#a89880"]]), OUT, 4);
  rrect(c, 40, 6, 160, 44, 8, lin(c, 0, 6, 0, 50, [[0, "#ff8a6a"], [1, "#b0402a"]]), OUT, 4);
  for (const x of [50, 190]) rrect(c, x - 6, 46, 12, 30, 3, "#5a4a3a", OUT, 2);
}

function hubBox(c: Ctx) {
  rrect(c, 8, 8, 112, 80, 12, lin(c, 0, 8, 0, 88, [[0, "#c8d2e6"], [1, "#6a768e"]]), OUT, 4);
  label(c, "HUB", 64, 36, 26, "#1a2030");
  for (let i = 0; i < 6; i++) rrect(c, 20 + i * 16, 58, 10, 10, 2, "#05070c", null);
}

function switchBox(c: Ctx) {
  rrect(c, 8, 8, 112, 80, 12, lin(c, 0, 8, 0, 88, [[0, "#5ad1ff"], [1, "#1f6a9a"]]), OUT, 4);
  label(c, "SWITCH", 64, 34, 20, "#ffffff");
  line(c, [[30, 64], [98, 64]], "#ffffff", 4);
  shape(c, [[98, 58], [110, 64], [98, 70]], "#ffffff", null);
  shape(c, [[30, 58], [18, 64], [30, 70]], "#ffffff", null);
}

function apMast(c: Ctx) {
  line(c, [[64, 120], [64, 40]], "#8a96ae", 8);
  ball(c, 64, 36, 16, rad(c, 64, 36, 16, [[0, "#ffffff"], [1, "#9aa4b8"]]), OUT, 3);
  for (let i = 0; i < 3; i++) {
    c.strokeStyle = rgba("#2fd6ff", 0.9 - i * 0.25);
    c.lineWidth = 6;
    c.beginPath();
    c.arc(64, 36, 26 + i * 18, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  }
  label(c, "AP", 64, 130, 20, "#bff6ff");
}

function tunnel(c: Ctx) {
  shape(c, [[0, 100], [0, 40], [30, 10], [98, 10], [128, 40], [128, 100]], lin(c, 0, 10, 0, 100, [[0, "#9a8a7a"], [1, "#5a4a3a"]]), OUT, 4);
  rrect(c, 30, 40, 68, 60, 30, "#141008", null);
  label(c, "WAN", 64, 26, 18, "#ffe27a");
}

export const CARS = ["ETH", "WIFI", "PPP", "TO", "FROM", "V4", "V6", "DATA", "FCS"] as const;

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "fx-yard", W * S, (H - YARD_TOP) * S, yard);
  canvasTexture(scene, "fx-meadow", W * S, (YARD_TOP - 100) * S, (c) => meadow(c, W * S, (YARD_TOP - 100) * S));
  for (const k of CARS) canvasTexture(scene, `fx-car-${k}`, 192, 116, (c) => car(c, k));
  canvasTexture(scene, "fx-platform", 240, 104, platform);
  canvasTexture(scene, "fx-hub", 128, 96, hubBox);
  canvasTexture(scene, "fx-switch", 128, 96, switchBox);
  canvasTexture(scene, "fx-ap", 128, 140, apMast);
  canvasTexture(scene, "fx-tunnel", 128, 104, tunnel);
  canvasTexture(scene, "fx-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });

}
