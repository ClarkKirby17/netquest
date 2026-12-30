import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, limb, metal, OUT, oval, rad, rgba, rrect, shape, smooth, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   NIGHT SHIFT ART

   The network room seen from the chair (a 1800×720 panorama, painted
   at 2×): the hallway door on the left with its button panel, the desk
   with the laptop, fan, mug and the camera tablet, the server rack
   with R1 and S1, and the cable-duct vent on the right. The shutters.
   Four CCTV rooms (painted at 1×: they're grainy feeds anyway). Four
   gremlins (each painted at 2× once, shown small on camera, big in the
   doorway and full-screen for the scare): Linkless (a knot of
   unplugged cables), the Port Crawler (a spider with a console-cable
   tail), the Phantom (a hooded ghost with a terminal for a face) and
   the Auditor (a tall suit with a clipboard and one eye). PG only.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;
export const PANO_W = 1800;
export const VIEW_H = 720;

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 900, align: CanvasTextAlign = "center") {
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/* ─────────────────────────── the room (2×) ─────────────────────────── */

function room(c: Ctx) {
  const W = PANO_W * 2;
  const H = VIEW_H * 2;
  /* Walls: dim teal-grey, darker at the edges and top (a lamp on the desk). */
  rrect(c, 0, 0, W, H, 0, lin(c, 0, 0, 0, H, [[0, "#0b1016"], [0.5, "#1a242c"], [1, "#0a0e12"]]), null);
  for (let x = 0; x < W; x += 120) {
    c.fillStyle = x % 240 ? "rgba(255,255,255,.015)" : "rgba(0,0,0,.12)";
    c.fillRect(x, 0, 120, H * 0.72);
  }
  /* Ceiling pipes and a hanging bulb. */
  rrect(c, 0, 40, W, 26, 13, metal(c, 0, 26, "#2a3340"), OUT, 3);
  rrect(c, 0, 90, W, 14, 7, metal(c, 0, 14, "#3a2a20"), OUT, 3);
  line(c, [[1800, 0], [1800, 150]], "#05070a", 5);
  glow(c, "#ffd890", 60, () => ball(c, 1800, 170, 24, rad(c, 1800, 170, 24, [[0, "#fffbe8"], [1, "#ffc860"]]), OUT, 3));
  /* Floor. */
  rrect(c, 0, H * 0.78, W, H * 0.22, 0, lin(c, 0, H * 0.78, 0, H, [[0, "#141a20"], [1, "#05070a"]]), null);
  for (let x = -200; x < W + 200; x += 160) line(c, [[x, H * 0.78], [x + (x - W / 2) * 0.5, H]], "rgba(255,255,255,.04)", 3);

  /* ── Left: the hallway door ── */
  rrect(c, 220, 260, 520, 860, 8, lin(c, 0, 260, 0, 1120, [[0, "#3a4450"], [1, "#1a2028"]]), OUT, 6);
  rrect(c, 250, 290, 460, 830, 4, rad(c, 480, 700, 520, [[0, "#06080b"], [1, "#000000"]]), null);
  /* The hall beyond: a floor going away. */
  shape(c, [[250, 1120], [710, 1120], [560, 760], [400, 760]], "rgba(40,48,56,.35)", null);
  text(c, "HALL", 480, 330, 26, "rgba(160,176,190,.25)");
  /* Button panel. */
  rrect(c, 70, 560, 110, 260, 14, metal(c, 70, 110, "#3a4450"), OUT, 4);
  /* (buttons are sprites) */
  /* Hazard tape on the floor at the door. */
  for (let x = 250; x < 710; x += 40) {
    c.fillStyle = (x / 40) % 2 ? "#ffd23d" : "#141414";
    c.fillRect(x, 1112, 40, 16);
  }

  /* ── Centre: posters ── */
  rrect(c, 920, 260, 300, 380, 8, "#e9e2c8", OUT, 4);
  text(c, "NIGHT SHIFT", 1070, 300, 30, "#a8203a");
  text(c, "1. Keep the network up", 1070, 370, 20, "#2a2014", 800);
  text(c, "2. Keep the routers locked", 1070, 410, 20, "#2a2014", 800);
  text(c, "3. Don't let them in", 1070, 450, 20, "#2a2014", 800);
  text(c, "4. Survive until 6 AM", 1070, 490, 20, "#2a2014", 800);
  text(c, "— Management", 1110, 580, 18, "#6a5a40", 700);
  rrect(c, 2380, 300, 240, 300, 8, "#c8d8e8", OUT, 4);
  text(c, "R1", 2500, 360, 36, "#1a3a66");
  text(c, "192.168.1.1  G0/0  Floor 1", 2500, 430, 15, "#1a2a3a", 800);
  text(c, "192.168.2.1  G0/1  Floor 2", 2500, 462, 15, "#1a2a3a", 800);
  text(c, "209.165.200.226  S0/0/0", 2500, 494, 15, "#1a2a3a", 800);
  text(c, "S1  192.168.1.2  VLAN 1", 2500, 540, 15, "#1a2a3a", 800);

  /* ── Right: the server rack ── */
  rrect(c, 2700, 300, 300, 820, 12, lin(c, 2700, 0, 3000, 0, [[0, "#141820"], [0.5, "#262c38"], [1, "#0c0f14"]]), OUT, 5);
  for (let i = 0; i < 9; i++) {
    const y = 340 + i * 84;
    rrect(c, 2726, y, 248, 70, 6, lin(c, 0, y, 0, y + 70, [[0, "#2a3240"], [1, "#161a22"]]), OUT, 3);
    for (let k = 0; k < 10; k++) rrect(c, 2746 + k * 20, y + 40, 12, 12, 2, "#05070a", null);
  }
  text(c, "R1", 2770, 376, 18, "#7fe6ff");
  text(c, "S1", 2770, 460, 18, "#7fe6ff");
  /* The console cable from R1 to the desk. */
  c.strokeStyle = "#3d8bff";
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(2750, 400);
  c.bezierCurveTo(2620, 700, 2300, 980, 2050, 960);
  c.stroke();

  /* ── Right: the cable-duct vent ── */
  rrect(c, 3060, 700, 340, 400, 10, metal(c, 3060, 340, "#3a4450"), OUT, 6);
  rrect(c, 3090, 730, 280, 340, 6, rad(c, 3230, 900, 260, [[0, "#06080b"], [1, "#000000"]]), null);
  text(c, "DUCT", 3230, 770, 22, "rgba(160,176,190,.25)");
  for (let i = 0; i < 6; i++) line(c, [[3110 + i * 46, 1070], [3140 + i * 40, 1000]], "rgba(61,139,255,.35)", 6);
  rrect(c, 3440, 760, 110, 260, 14, metal(c, 3440, 110, "#3a4450"), OUT, 4);

  /* ── The desk ── */
  const dy = 980;
  rrect(c, 1100, dy, 1600, 70, 10, lin(c, 0, dy, 0, dy + 70, [[0, "#6a4a30"], [1, "#3a2414"]]), OUT, 5);
  shape(c, [[1060, dy + 60], [2740, dy + 60], [2800, H], [1000, H]], lin(c, 0, dy + 60, 0, H, [[0, "#3a2414"], [1, "#1a0e06"]]), OUT, 5);
  /* Lamp glow on the desk. */
  c.fillStyle = rad(c, 1800, dy, 700, [[0, "rgba(255,216,144,.18)"], [1, "rgba(255,216,144,0)"]]);
  c.fillRect(1100, 600, 1400, 500);
  /* Fan. */
  const fx = 1260;
  rrect(c, fx - 14, dy - 120, 28, 120, 6, metal(c, fx - 14, 28, "#3a4450"), OUT, 3);
  oval(c, fx, dy - 10, 70, 16, 0, metal(c, fx - 70, 140, "#3a4450"), OUT, 3);
  ball(c, fx, dy - 200, 100, rgba("#202830", 0.6), OUT, 5);
  for (let a = 0; a < 3; a++) {
    c.save();
    c.translate(fx, dy - 200);
    c.rotate((a / 3) * Math.PI * 2);
    oval(c, 0, -46, 26, 46, 0, rgba("#8a96ae", 0.7), OUT, 3);
    c.restore();
  }
  for (let r = 40; r < 100; r += 18) {
    c.strokeStyle = "rgba(160,176,190,.5)";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(fx, dy - 200, r, 0, Math.PI * 2);
    c.stroke();
  }
  ball(c, fx, dy - 200, 16, "#5a6478", OUT, 3);
  /* Mug. */
  rrect(c, 2400, dy - 90, 70, 90, 10, lin(c, 2400, 0, 2470, 0, [[0, "#e9e2c8"], [1, "#a8a08a"]]), OUT, 4);
  c.strokeStyle = OUT;
  c.lineWidth = 10;
  c.beginPath();
  c.arc(2478, dy - 50, 22, -1.2, 1.2);
  c.stroke();
  text(c, "#1", 2435, dy - 46, 26, "#a8203a");
  /* Papers. */
  rrect(c, 2520, dy - 16, 160, 18, 3, "#e9eef8", OUT, 2);
  rrect(c, 2540, dy - 30, 140, 18, 3, "#dfe6f0", OUT, 2);
}

function laptop(c: Ctx, on: boolean) {
  /* 560×360 at 2×. */
  shape(c, [[40, 300], [520, 300], [560, 350], [0, 350]], lin(c, 0, 300, 0, 350, [[0, "#3a4250"], [1, "#141820"]]), OUT, 4);
  rrect(c, 60, 20, 440, 290, 16, lin(c, 0, 20, 0, 310, [[0, "#2a3240"], [1, "#141820"]]), OUT, 5);
  rrect(c, 80, 40, 400, 248, 8, on ? lin(c, 0, 40, 0, 288, [[0, "#06281a"], [1, "#021208"]]) : "#030507", null);
  if (on) {
    glow(c, "#3ddc84", 12, () => {
      text(c, "R1#", 110, 80, 20, "#7dff9a", 800, "left");
      text(c, "_", 160, 80, 20, "#7dff9a", 800, "left");
    });
    for (let i = 0; i < 6; i++) rrect(c, 110, 110 + i * 26, 120 + ((i * 97) % 220), 10, 3, "rgba(125,255,154,.35)", null);
    text(c, "CONSOLE  [T]", 280, 268, 18, "#7dff9a", 900);
  }
}

function tabletTab(c: Ctx) {
  rrect(c, 0, 0, 640, 70, 14, lin(c, 0, 0, 0, 70, [[0, "#3a4450"], [1, "#1a2028"]]), OUT, 4);
  text(c, "▲  CAMERAS  [SPACE]", 320, 36, 26, "#e9fbff");
}

function shutter(c: Ctx, w: number, h: number) {
  rrect(c, 0, 0, w, h, 6, lin(c, 0, 0, w, 0, [[0, "#4a5462"], [0.5, "#7a8496"], [1, "#3a4450"]]), OUT, 5);
  for (let y = 30; y < h; y += 44) {
    line(c, [[8, y], [w - 8, y]], "rgba(0,0,0,.45)", 6);
    line(c, [[8, y + 4], [w - 8, y + 4]], "rgba(255,255,255,.12)", 3);
  }
  for (let x = 0; x < w; x += 80) {
    c.fillStyle = "rgba(255,210,61,.9)";
    c.beginPath();
    c.moveTo(x, h - 50);
    c.lineTo(x + 40, h - 50);
    c.lineTo(x + 60, h);
    c.lineTo(x + 20, h);
    c.closePath();
    c.fill();
  }
}

function button(c: Ctx, color: string, label: string, lit: boolean) {
  rrect(c, 4, 4, 152, 92, 14, "#141820", OUT, 4);
  ball(c, 50, 50, 30, lit ? rad(c, 50, 50, 30, [[0, "#ffffff"], [0.4, color], [1, rgba(color, 0.6)]]) : rad(c, 50, 50, 30, [[0, rgba(color, 0.6)], [1, "#202020"]]), OUT, 4);
  if (lit) glow(c, color, 20, () => ball(c, 50, 50, 14, "rgba(255,255,255,.6)", null));
  text(c, label, 112, 50, 20, lit ? "#ffffff" : "#8a96ae");
}

/* ─────────────────────────── CCTV rooms (1×) ─────────────────────────── */

const FEED_W = 960;
const FEED_H = 540;

function feedBase(c: Ctx, top: string, bottom: string) {
  rrect(c, 0, 0, FEED_W, FEED_H, 0, lin(c, 0, 0, 0, FEED_H, [[0, top], [1, bottom]]), null);
}

function camLobby(c: Ctx) {
  feedBase(c, "#1a2024", "#0a0c0e");
  shape(c, [[0, 400], [960, 400], [960, 540], [0, 540]], "#14181c", null);
  rrect(c, 80, 260, 260, 150, 8, "#2a3036", OUT, 2);
  rrect(c, 110, 210, 100, 70, 4, "#0a1016", "#3a4450", 2);
  text(c, "PC", 160, 245, 16, "#3a5060");
  rrect(c, 600, 120, 200, 280, 6, "#20262c", OUT, 2);
  text(c, "EXIT", 700, 100, 18, "rgba(61,220,132,.6)");
  for (let i = 0; i < 3; i++) rrect(c, 400 + i * 50, 340, 30, 70, 6, "#1a2024", OUT, 2);
  text(c, "LOBBY", 860, 470, 16, "rgba(255,255,255,.25)");
}

function camHall(c: Ctx) {
  feedBase(c, "#161c20", "#080a0c");
  shape(c, [[0, 540], [960, 540], [620, 300], [340, 300]], "#12161a", null);
  shape(c, [[0, 0], [340, 300], [340, 300], [0, 540]], "#1c2228", null);
  shape(c, [[960, 0], [620, 300], [620, 300], [960, 540]], "#1a2026", null);
  rrect(c, 340, 160, 280, 140, 0, "#050607", null);
  for (let i = 0; i < 4; i++) rrect(c, 380 + i * 60, 120 - i * 4, 20, 6, 3, "rgba(255,240,200,.25)", null);
  text(c, "WEST HALL", 860, 470, 16, "rgba(255,255,255,.25)");
}

function camCloset(c: Ctx) {
  feedBase(c, "#141a1e", "#06080a");
  for (let k = 0; k < 2; k++) {
    rrect(c, 120 + k * 260, 80, 200, 400, 6, "#1a1e24", OUT, 2);
    for (let i = 0; i < 8; i++) {
      rrect(c, 135 + k * 260, 100 + i * 46, 170, 34, 3, "#22282e", null);
      ball(c, 290 + k * 260, 117 + i * 46, 3, i % 3 ? "rgba(61,220,132,.7)" : "rgba(255,180,60,.6)", null);
    }
  }
  for (let i = 0; i < 6; i++) line(c, [[640, 60 + i * 20], [900, 120 + i * 40]], ["#3d8bff", "#ffd23d", "#3ddc84"][i % 3] + "88", 5);
  text(c, "WIRING CLOSET", 840, 470, 16, "rgba(255,255,255,.25)");
}

function camDuct(c: Ctx) {
  feedBase(c, "#0e1216", "#040506");
  for (let i = 0; i < 6; i++) {
    const s = 1 - i * 0.14;
    c.strokeStyle = `rgba(120,140,160,${0.35 - i * 0.04})`;
    c.lineWidth = 6 * s;
    c.strokeRect(480 - 420 * s, 270 - 240 * s, 840 * s, 480 * s);
  }
  for (let i = 0; i < 5; i++) line(c, [[60, 500 - i * 12], [470, 330 - i * 3]], ["#3d8bff", "#ffd23d", "#3ddc84"][i % 3] + "77", 5);
  text(c, "CABLE DUCT", 860, 470, 16, "rgba(255,255,255,.25)");
}

/* ─────────────────────────── gremlins (2×, 400×520) ─────────────────────────── */

function eyes(c: Ctx, x: number, y: number, gap: number, color: string, r = 12) {
  glow(c, color, 24, () => {
    ball(c, x - gap, y, r, color, null);
    ball(c, x + gap, y, r, color, null);
  });
  ball(c, x - gap, y, r * 0.35, "#ffffff", null);
  ball(c, x + gap, y, r * 0.35, "#ffffff", null);
}

/** Linkless: a hunched knot of unplugged cables, an RJ45 plug for a head. */
function linkless(c: Ctx) {
  oval(c, 200, 500, 140, 18, 0, "rgba(0,0,0,.5)", null);
  const cols = ["#3d8bff", "#ffd23d", "#3ddc84", "#ff8a3d", "#b48cff"];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = 90 + (i % 5) * 12;
    c.strokeStyle = OUT;
    c.lineWidth = 16;
    c.beginPath();
    c.moveTo(200 + Math.cos(a) * 20, 300 + Math.sin(a) * 30);
    c.bezierCurveTo(200 + Math.cos(a + 1) * r, 300 + Math.sin(a + 1) * r, 200 + Math.cos(a - 1) * r, 320 + Math.sin(a - 1) * r * 1.2, 200 + Math.cos(a) * r * 1.1, 330 + Math.sin(a) * r * 1.3);
    c.stroke();
    c.strokeStyle = cols[i % 5];
    c.lineWidth = 10;
    c.stroke();
  }
  /* Arms ending in dangling plugs. */
  for (const s of [-1, 1]) {
    limb(c, [[200 + s * 80, 270], [200 + s * 150, 360], [200 + s * 140, 460]], 16, "#2a5ab0", "#5a9aff");
    rrect(c, 200 + s * 140 - 16, 456, 32, 40, 4, "#d8e6f0", OUT, 3);
  }
  /* Head: a big clear RJ45 plug. */
  rrect(c, 120, 80, 160, 150, 18, lin(c, 0, 80, 0, 230, [[0, "rgba(220,240,255,.9)"], [1, "rgba(140,170,200,.8)"]]), OUT, 5);
  for (let i = 0; i < 8; i++) rrect(c, 134 + i * 17, 90, 10, 34, 2, "#ffd23d", OUT, 1.5);
  rrect(c, 170, 220, 60, 40, 6, "#b8c8d8", OUT, 4);
  eyes(c, 200, 170, 34, "#ff3d71", 14);
  line(c, [[160, 210], [180, 200], [200, 212], [220, 200], [240, 210]], OUT, 4);
}

/** Port Crawler: a spider with a console-cable tail. */
function crawler(c: Ctx) {
  oval(c, 200, 490, 150, 18, 0, "rgba(0,0,0,.5)", null);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = 300 + i * 34;
      limb(c, [[200 + s * 60, y], [200 + s * (140 + i * 10), y - 80 + i * 10], [200 + s * (180 + i * 6), 470]], 12, "#2a2a3a", "#5a5a7a");
    }
  }
  /* Tail: a blue rollover cable with an RJ45 + DB9. */
  c.strokeStyle = OUT;
  c.lineWidth = 20;
  c.beginPath();
  c.moveTo(200, 400);
  c.bezierCurveTo(260, 480, 360, 420, 380, 300);
  c.stroke();
  c.strokeStyle = "#3d8bff";
  c.lineWidth = 13;
  c.stroke();
  rrect(c, 360, 250, 40, 56, 6, "#3d8bff", OUT, 4);
  for (let i = 0; i < 5; i++) ball(c, 372 + (i % 3) * 8, 266 + Math.floor(i / 3) * 12, 3, "#d8e6f0", null);
  /* Body. */
  smooth(c, [[120, 320], [200, 220], [280, 320], [250, 420], [150, 420]], rad(c, 200, 300, 140, [[0, "#4a4a66"], [1, "#16161f"]], 180, 260), OUT, 5);
  ball(c, 200, 230, 62, rad(c, 200, 230, 62, [[0, "#5a5a7a"], [1, "#1a1a26"]], 186, 210), OUT, 5);
  eyes(c, 200, 222, 22, "#3dd6ff", 10);
  ball(c, 176, 252, 6, "#3dd6ff", null);
  ball(c, 224, 252, 6, "#3dd6ff", null);
  line(c, [[180, 274], [190, 266], [200, 276], [210, 266], [220, 274]], "#d8e6f0", 4);
}

/** The Phantom: a hooded ghost whose face is a terminal prompt. */
function phantom(c: Ctx) {
  oval(c, 200, 500, 120, 16, 0, "rgba(0,0,0,.45)", null);
  smooth(c, [[200, 40], [310, 120], [330, 300], [350, 470], [300, 440], [260, 480], [220, 440], [180, 490], [140, 440], [100, 480], [60, 450], [80, 300], [90, 120]], lin(c, 0, 40, 0, 490, [[0, "#3a3a52"], [0.6, "#1a1a2a"], [1, "rgba(20,20,36,.4)"]]), OUT, 5);
  /* Hood opening with a CRT face. */
  smooth(c, [[200, 100], [270, 150], [270, 250], [200, 290], [130, 250], [130, 150]], "#030507", OUT, 4);
  rrect(c, 150, 150, 100, 90, 10, lin(c, 0, 150, 0, 240, [[0, "#06281a"], [1, "#021208"]]), null);
  glow(c, "#3ddc84", 18, () => {
    text(c, ">", 172, 180, 32, "#7dff9a", 900);
    rrect(c, 196, 192, 30, 8, 2, "#7dff9a", null);
    text(c, "PW?", 200, 222, 18, "#7dff9a", 900);
  });
  /* Hands reaching. */
  for (const s of [-1, 1]) {
    limb(c, [[200 + s * 100, 300], [200 + s * 170, 340]], 22, "#2a2a42", "#4a4a6a");
    for (let f = 0; f < 3; f++) line(c, [[200 + s * 176, 336], [200 + s * (196 + f * 4), 320 + f * 14]], "#c8d0e0", 5);
  }
}

/** The Auditor: a tall suit with a clipboard and one big eye. */
function auditor(c: Ctx) {
  oval(c, 200, 506, 110, 14, 0, "rgba(0,0,0,.5)", null);
  limb(c, [[180, 360], [174, 500]], 26, "#1a1e2a", "#3a4050");
  limb(c, [[220, 360], [226, 500]], 26, "#1a1e2a", "#3a4050");
  shape(c, [[130, 160], [270, 160], [290, 380], [110, 380]], lin(c, 0, 160, 0, 380, [[0, "#2a3040"], [1, "#141820"]]), OUT, 5);
  shape(c, [[185, 160], [215, 160], [210, 260], [200, 280], [190, 260]], "#e9eef8", OUT, 3);
  shape(c, [[196, 170], [204, 170], [208, 250], [200, 262], [192, 250]], "#a8203a", OUT, 2);
  limb(c, [[130, 180], [100, 280], [140, 330]], 20, "#1a1e2a", "#3a4050");
  limb(c, [[270, 180], [300, 260], [280, 320]], 20, "#1a1e2a", "#3a4050");
  rrect(c, 230, 250, 90, 120, 6, "#a87a4a", OUT, 4);
  rrect(c, 240, 268, 70, 92, 3, "#f4f0e4", null);
  for (let i = 0; i < 5; i++) line(c, [[248, 284 + i * 16], [298, 284 + i * 16]], "#8a96ae", 3);
  text(c, "✗", 300, 340, 26, "#ff3d71");
  /* Head: pale, smooth, one eye. */
  oval(c, 200, 100, 56, 70, 0, rad(c, 200, 90, 70, [[0, "#e8e4dc"], [1, "#9a9488"]], 186, 76), OUT, 5);
  glow(c, "#ffd23d", 20, () => ball(c, 200, 96, 20, "#ffd23d", OUT, 3));
  ball(c, 200, 96, 8, "#1a1008", null);
  glint(c, 194, 90, 4);
  line(c, [[176, 140], [224, 140]], OUT, 4);
}

function grain(c: Ctx, w: number, h: number) {
  for (let i = 0; i < 2400; i++) {
    c.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`;
    c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  for (let y = 0; y < h; y += 4) {
    c.fillStyle = "rgba(0,0,0,.18)";
    c.fillRect(0, y, w, 1);
  }
}

export const GREMLINS = ["linkless", "crawler", "phantom", "auditor"] as const;

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "ns-room", PANO_W * 2, VIEW_H * 2, room);
  canvasTexture(scene, "ns-laptop", 560, 360, (c) => laptop(c, true));
  canvasTexture(scene, "ns-tab", 640, 70, tabletTab);
  canvasTexture(scene, "ns-door", 460, 830, (c) => shutter(c, 460, 830));
  canvasTexture(scene, "ns-vent", 280, 340, (c) => shutter(c, 280, 340));
  for (const [k, col, lab] of [["door", "#ff3d71", "DOOR"], ["light", "#fff3c0", "LIGHT"]] as const) {
    canvasTexture(scene, `ns-btn-${k}`, 160, 100 * 2, (c) => {
      button(c, col, lab, false);
      c.save();
      c.translate(0, 100);
      button(c, col, lab, true);
      c.restore();
    }, [{ name: "off", x: 0, y: 0, w: 160, h: 100 }, { name: "on", x: 0, y: 100, w: 160, h: 100 }]);
  }
  canvasTexture(scene, "ns-cam-lobby", FEED_W, FEED_H, camLobby);
  canvasTexture(scene, "ns-cam-hall", FEED_W, FEED_H, camHall);
  canvasTexture(scene, "ns-cam-closet", FEED_W, FEED_H, camCloset);
  canvasTexture(scene, "ns-cam-duct", FEED_W, FEED_H, camDuct);
  canvasTexture(scene, "ns-grain", FEED_W, FEED_H, (c) => grain(c, FEED_W, FEED_H));
  canvasTexture(scene, "ns-g-linkless", 400, 520, linkless);
  canvasTexture(scene, "ns-g-crawler", 400, 520, crawler);
  canvasTexture(scene, "ns-g-phantom", 400, 520, phantom);
  canvasTexture(scene, "ns-g-auditor", 400, 520, auditor);
  canvasTexture(scene, "ns-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
