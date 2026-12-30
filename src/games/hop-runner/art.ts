import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, OUT, oval, rad, rrect, type Ctx } from "../core/paint";
import { makeArt as makeBotArt } from "../collision-course/art";

/* ══════════════════════════════════════════════════════════════
   HOP RUNNER ART, painted at 2× (shown at scale 0.5)

   A neon network highway at night: a sky with a data-center skyline on
   the horizon (the road itself is drawn per frame in perspective), the
   runner (Collision Course's bot, carrying its packet), a noise canister
   to jump, a collision bar to slide under, other packets' crates to
   dodge, and the light posts along the road.
   ══════════════════════════════════════════════════════════════ */

export const W = 1280;
export const H = 760;
export const HY = 300;
export const BOT = 700;
const S = 2;

function sky(c: Ctx) {
  const w = W * S;
  const h = HY * S + 40;
  c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#06061a"], [0.6, "#1a0f3a"], [1, "#3a1a5a"]]);
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 140; k++) {
    c.fillStyle = `rgba(255,255,255,${0.15 + ((k * 37) % 60) / 100})`;
    c.fillRect((k * 197) % w, (k * 113) % (h * 0.6), 2, 2);
  }
  /* A glowing horizon sun, striped like an old synth poster. */
  glow(c, "#ff6bd8", 60, () => ball(c, w / 2, h - 30, 200, rad(c, w / 2, h - 160, 260, [[0, "#ffe27a"], [0.6, "#ff8a5a"], [1, "#ff3d9a"]]), null));
  for (let i = 0; i < 6; i++) {
    c.fillStyle = "#1a0f3a";
    c.fillRect(w / 2 - 220, h - 120 + i * 18, 440, 4 + i * 2);
  }
  /* Data-center skyline. */
  let x = 0;
  let i = 0;
  while (x < w) {
    const bw = 60 + ((i * 53) % 90);
    const bh = 70 + ((i * 97) % 170);
    const by = h - bh;
    c.fillStyle = i % 2 ? "#120c2a" : "#181236";
    c.fillRect(x, by, bw, bh);
    for (let wy = by + 10; wy < h - 8; wy += 16) for (let wx = x + 8; wx < x + bw - 8; wx += 14) if ((wx * 3 + wy * 7 + i) % 4 === 0) {
      c.fillStyle = (wx + wy) % 3 ? "#7dfcff" : "#ff8fd8";
      c.globalAlpha = 0.7;
      c.fillRect(wx, wy, 5, 7);
      c.globalAlpha = 1;
    }
    if (i % 5 === 2) {
      c.strokeStyle = "#ff6b8e";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x + bw / 2, by);
      c.lineTo(x + bw / 2, by - 30);
      c.stroke();
      ball(c, x + bw / 2, by - 32, 5, "#ff3d71", null);
    }
    x += bw + 4;
    i++;
  }
}

function canister(c: Ctx) {
  oval(c, 48, 88, 30, 7, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 20, 18, 56, 70, 10, lin(c, 20, 0, 76, 0, [[0, "#ffd23d"], [1, "#a87a10"]]), OUT, 4);
  for (const y of [30, 70]) {
    c.fillStyle = "#1a1200";
    c.fillRect(20, y, 56, 6);
  }
  glow(c, "#fff6c4", 10, () => {
    c.fillStyle = "#1a1200";
    c.beginPath();
    c.moveTo(52, 38);
    c.lineTo(40, 56);
    c.lineTo(50, 56);
    c.lineTo(44, 70);
    c.lineTo(58, 50);
    c.lineTo(48, 50);
    c.closePath();
    c.fill();
  });
  glint(c, 28, 24, 4);
}

function bar(c: Ctx) {
  rrect(c, 6, 10, 180, 26, 6, "#1a1a1a", OUT, 4);
  for (let x = 10; x < 182; x += 22) {
    c.fillStyle = "#ff3d71";
    c.beginPath();
    c.moveTo(x, 12);
    c.lineTo(x + 11, 12);
    c.lineTo(x, 34);
    c.closePath();
    c.fill();
  }
  rrect(c, 14, 36, 12, 60, 3, "#3a3a4a", OUT, 3);
  rrect(c, 166, 36, 12, 60, 3, "#3a3a4a", OUT, 3);
  glow(c, "#ff3d71", 16, () => ball(c, 96, 22, 6, "#ffffff", null));
}

function crate(c: Ctx) {
  oval(c, 64, 116, 50, 9, 0, "rgba(0,0,0,.45)", null);
  rrect(c, 14, 20, 100, 94, 12, lin(c, 0, 20, 0, 114, [[0, "#c8a8e8"], [1, "#5a3a7a"]]), OUT, 4);
  rrect(c, 24, 30, 80, 24, 5, "#1a1030", OUT, 2);
  c.fillStyle = "#ff8fd8";
  c.fillRect(30, 38, 50, 4);
  c.fillRect(30, 46, 30, 4);
  glow(c, "#ff6b8e", 10, () => {
    ball(c, 48, 78, 7, "#ff6b8e", null);
    ball(c, 80, 78, 7, "#ff6b8e", null);
  });
  glint(c, 24, 26, 4);
}

function post(c: Ctx) {
  rrect(c, 26, 20, 12, 170, 4, lin(c, 26, 0, 38, 0, [[0, "#5a6680"], [1, "#2a3248"]]), OUT, 3);
  glow(c, "#7dfcff", 20, () => rrect(c, 12, 8, 40, 16, 6, "#7dfcff", OUT, 3));
}

export function makeArt(scene: Phaser.Scene) {
  makeBotArt(scene);
  canvasTexture(scene, "hr-sky", W * S, HY * S + 40, sky);
  canvasTexture(scene, "hr-canister", 96, 96, canister);
  canvasTexture(scene, "hr-bar", 192, 100, bar);
  canvasTexture(scene, "hr-crate", 128, 128, crate);
  canvasTexture(scene, "hr-post", 64, 200, post);
  canvasTexture(scene, "hr-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
