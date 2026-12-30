import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, metal, OUT, oval, rad, rrect, shape, type Ctx } from "../core/paint";

/* ══════════════════════════════════════════════════════════════
   NET STRIKE DEFENSE STATIONS, painted at 2× (scale 0.5): 120 × 168

   The four defenses of Module 1 as machines that drop into the fight:
     AV   antivirus scanner: a kiosk with a scanning dish and a shield
     FW   firewall: a brick-wall gate with a big lever
     IPS  intrusion prevention: a sensor mast with a radar eye
     VPN  tunnel generator: an arch with a padlock core
   Plus the beam each one fires.
   ══════════════════════════════════════════════════════════════ */

const SW = 120;
const SH = 168;

function base(c: Ctx, col: string) {
  oval(c, SW / 2, SH - 8, 50, 9, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 10, SH - 34, SW - 20, 26, 8, lin(c, 0, SH - 34, 0, SH - 8, [[0, "#4a566e"], [1, "#141c2c"]]), OUT, 3);
  for (let i = 0; i < 5; i++) glow(c, col, 6, () => ball(c, 26 + i * 17, SH - 21, 3, col, null));
}

function av(c: Ctx) {
  base(c, "#00f5a0");
  rrect(c, 28, 40, 64, 96, 12, lin(c, 28, 0, 92, 0, [[0, "#3a7a5a"], [0.5, "#1f5a3a"], [1, "#0a2a18"]]), OUT, 3);
  rrect(c, 36, 62, 48, 36, 6, lin(c, 0, 62, 0, 98, [[0, "#0e2a1a"], [1, "#04120a"]]), OUT, 2);
  /* Shield with a check mark on the screen. */
  shape(c, [[60, 66], [76, 72], [74, 86], [60, 94], [46, 86], [44, 72]], lin(c, 0, 66, 0, 94, [[0, "#7dffb0"], [1, "#00b870"]]), OUT, 2);
  line(c, [[53, 80], [58, 86], [68, 74]], "#04120a", 3);
  /* Scanning dish on top. */
  line(c, [[60, 40], [60, 22]], "#8a96ae", 5);
  oval(c, 60, 18, 26, 10, 0, rad(c, 60, 18, 26, [[0, "#e9fff4"], [1, "#3a7a5a"]], 54, 14), OUT, 3);
  glow(c, "#00f5a0", 12, () => ball(c, 60, 16, 5, "#bfffe0", null));
  for (let i = 0; i < 3; i++) rrect(c, 38 + i * 16, 106, 12, 6, 2, ["#00f5a0", "#ffd23d", "#ff3d71"][i], OUT, 1.5);
  glint(c, 36, 48, 5, 0.6);
}

function fw(c: Ctx) {
  base(c, "#00d9ff");
  /* A wall of bricks in a steel frame. */
  rrect(c, 16, 30, 88, 106, 8, metal(c, 16, 88, "#2a3348"), OUT, 3);
  for (let r = 0; r < 6; r++) {
    for (let k = 0; k < 4; k++) {
      const x = 22 + k * 20 + (r % 2 ? 10 : 0);
      if (x + 18 > 100) continue;
      rrect(c, x, 36 + r * 16, 18, 13, 2, lin(c, 0, 36 + r * 16, 0, 49 + r * 16, [[0, "#ff8a5a"], [1, "#a83a1a"]]), OUT, 1.5);
    }
  }
  /* Flame emblem (a "fire wall") and the lever. */
  glow(c, "#00d9ff", 10, () => shape(c, [[60, 54], [70, 74], [64, 72], [66, 86], [54, 70], [60, 72]], "#bff6ff", OUT, 2));
  line(c, [[100, 110], [112, 70]], "#c8d2e6", 6);
  ball(c, 112, 66, 8, "#ff3d71", OUT, 2.5);
}

function ips(c: Ctx) {
  base(c, "#ffb84d");
  /* Mast with a radar eye and inspection bands. */
  rrect(c, 52, 46, 16, 90, 5, metal(c, 52, 16, "#5a4a2a"), OUT, 3);
  for (let i = 0; i < 4; i++) rrect(c, 46, 70 + i * 16, 28, 6, 3, "#ffb84d", OUT, 1.5);
  ball(c, 60, 32, 24, lin(c, 36, 8, 84, 56, [[0, "#ffe0a0"], [1, "#a86a0a"]]), OUT, 3);
  ball(c, 60, 32, 14, "#1a1208", OUT, 2);
  glow(c, "#ff3d3d", 12, () => ball(c, 60, 32, 6, "#ff6b6b", null));
  for (const a of [-0.6, 0, 0.6]) line(c, [[60 + Math.sin(a) * 30, 32 - Math.cos(a) * 30], [60 + Math.sin(a) * 40, 32 - Math.cos(a) * 40]], "#ffb84d", 3);
  glint(c, 52, 22, 4, 0.7);
}

function vpn(c: Ctx) {
  base(c, "#c58bff");
  /* An arch (the tunnel) with a padlock in the middle. */
  c.save();
  c.lineCap = "round";
  for (const [w, col] of [[22, OUT], [16, "#6a3ab8"], [6, "#e8d0ff"]] as const) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.beginPath();
    c.arc(60, 92, 40, Math.PI, 0);
    c.stroke();
  }
  c.restore();
  rrect(c, 16, 90, 16, 46, 4, metal(c, 16, 16, "#4a3a6a"), OUT, 2.5);
  rrect(c, 88, 90, 16, 46, 4, metal(c, 88, 16, "#4a3a6a"), OUT, 2.5);
  c.save();
  c.lineWidth = 6;
  c.strokeStyle = OUT;
  c.beginPath();
  c.arc(60, 88, 11, Math.PI, 0);
  c.stroke();
  c.lineWidth = 3;
  c.strokeStyle = "#ffd23d";
  c.beginPath();
  c.arc(60, 88, 11, Math.PI, 0);
  c.stroke();
  c.restore();
  rrect(c, 46, 88, 28, 24, 4, lin(c, 0, 88, 0, 112, [[0, "#ffe27a"], [1, "#b8901a"]]), OUT, 2.5);
  glow(c, "#c58bff", 8, () => ball(c, 60, 100, 3.5, "#ffffff", null));
}

export function makeStationTextures(scene: Phaser.Scene) {
  canvasTexture(scene, "ns-st-AV", SW, SH, av);
  canvasTexture(scene, "ns-st-FW", SW, SH, fw);
  canvasTexture(scene, "ns-st-IPS", SW, SH, ips);
  canvasTexture(scene, "ns-st-VPN", SW, SH, vpn);
  /* A tall beam (tinted per defense when fired). */
  canvasTexture(scene, "ns-beam", 64, 256, (c) => {
    rrect(c, 0, 0, 64, 256, 20, lin(c, 0, 0, 64, 0, [[0, "rgba(255,255,255,0)"], [0.3, "rgba(255,255,255,.55)"], [0.5, "rgba(255,255,255,.95)"], [0.7, "rgba(255,255,255,.55)"], [1, "rgba(255,255,255,0)"]]), null);
  });
}
