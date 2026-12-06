import type * as Phaser from "phaser";
import { PAL, canvasTexture, makeCommon, rect, type Ctx } from "../core/art";

/* Packet Jumper art: a data-packet hero, circuit-board platforms,
   collision blobs, laser checkpoint gates, data coins, the destination host. */

export const HERO = { w: 24, h: 24 };
export const HERO_FRAMES = ["idle", "run-0", "run-1", "jump"] as const;

function hero(c: Ctx, ox: number, frame: (typeof HERO_FRAMES)[number]) {
  // legs
  const legs: Record<string, [number, number]> = { idle: [0, 0], "run-0": [-2, 2], "run-1": [2, -2], jump: [-1, -1] };
  const [l, r] = legs[frame];
  const legY = frame === "jump" ? 17 : 18;
  rect(c, ox + 7 + l, legY, 2, 5, PAL.steelHi);
  rect(c, ox + 15 + r, legY, 2, 5, PAL.steelHi);
  rect(c, ox + 6 + l, legY + 5, 4, 1, PAL.deep);
  rect(c, ox + 14 + r, legY + 5, 4, 1, PAL.deep);
  // envelope body
  rect(c, ox + 3, 4, 18, 14, "#dfeaf7");
  rect(c, ox + 3, 4, 18, 1, "#ffffff");
  rect(c, ox + 3, 17, 18, 1, "#9fb3cc");
  // flap (V)
  for (let i = 0; i < 9; i++) {
    rect(c, ox + 3 + i, 4 + Math.floor(i * 0.6), 1, 1, PAL.wire);
    rect(c, ox + 20 - i, 4 + Math.floor(i * 0.6), 1, 1, PAL.wire);
  }
  // header stripe + eyes
  rect(c, ox + 3, 13, 18, 2, PAL.signal);
  rect(c, ox + 14, 9, 2, 2, "#10151d");
  rect(c, ox + 18, 9, 2, 2, "#10151d");
  if (frame === "jump") rect(c, ox + 1, 8, 2, 2, PAL.wire); // speed spark
}

export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  canvasTexture(
    scene,
    "pj-hero",
    HERO.w * HERO_FRAMES.length,
    HERO.h,
    (c) => HERO_FRAMES.forEach((f, i) => hero(c, i * HERO.w, f)),
    HERO_FRAMES.map((name, i) => ({ name, x: i * HERO.w, y: 0, w: HERO.w, h: HERO.h }))
  );

  // ground: top row and fill
  canvasTexture(scene, "pj-top", 32, 32, (c) => {
    rect(c, 0, 0, 32, 32, "#0c2b2a");
    rect(c, 0, 0, 32, 4, PAL.signal);
    rect(c, 0, 4, 32, 2, "#08745a");
    rect(c, 6, 12, 10, 1, "#11524a");
    rect(c, 16, 12, 1, 10, "#11524a");
    rect(c, 16, 22, 10, 1, "#11524a");
    rect(c, 15, 11, 3, 3, "#c9a227");
    rect(c, 25, 21, 3, 3, "#c9a227");
  });
  canvasTexture(scene, "pj-fill", 32, 32, (c) => {
    rect(c, 0, 0, 32, 32, "#0a2120");
    rect(c, 4, 8, 12, 1, "#0f3a35");
    rect(c, 20, 20, 8, 1, "#0f3a35");
    rect(c, 3, 7, 3, 3, "#6b5a20");
  });
  canvasTexture(scene, "pj-plat", 32, 16, (c) => {
    rect(c, 0, 0, 32, 16, "#13304a");
    rect(c, 0, 0, 32, 3, PAL.wire);
    rect(c, 0, 13, 32, 3, "#0a1a2a");
    rect(c, 5, 7, 3, 2, PAL.signal);
    rect(c, 22, 7, 3, 2, PAL.warn);
  });

  // collision blob (2 frames)
  canvasTexture(
    scene,
    "pj-enemy",
    48,
    20,
    (c) => {
      for (const [ox, squish] of [[0, 0], [24, 1]] as const) {
        rect(c, ox + 3, 6 + squish, 18, 13 - squish, PAL.alert);
        rect(c, ox + 3, 6 + squish, 18, 2, "#ff8098");
        for (let i = 0; i < 4; i++) rect(c, ox + 4 + i * 5, 3 + squish, 3, 3, "#c22d4a");
        rect(c, ox + 7, 10, 3, 3, "#ffffff");
        rect(c, ox + 14, 10, 3, 3, "#ffffff");
        rect(c, ox + 8, 11, 2, 2, "#10151d");
        rect(c, ox + 15, 11, 2, 2, "#10151d");
        rect(c, ox + 6, 9, 4, 1, "#10151d");
        rect(c, ox + 14, 9, 4, 1, "#10151d");
      }
    },
    [
      { name: "a", x: 0, y: 0, w: 24, h: 20 },
      { name: "b", x: 24, y: 0, w: 24, h: 20 },
    ]
  );

  // checkpoint gate posts and laser
  /* A flier: a packet with wings, 2 frames (wings up / down). */
  canvasTexture(
    scene,
    "pj-bird",
    48,
    18,
    (c) => {
      for (const [ox, up] of [[0, true], [24, false]] as const) {
        rect(c, ox + 6, 7, 12, 8, "#ffb84d");
        rect(c, ox + 6, 7, 12, 2, "#ffe0a8");
        rect(c, ox + 9, 10, 2, 2, "#10151d");
        rect(c, ox + 14, 10, 2, 2, "#10151d");
        if (up) {
          rect(c, ox + 0, 2, 7, 3, "#ff8aa0");
          rect(c, ox + 17, 2, 7, 3, "#ff8aa0");
        } else {
          rect(c, ox + 0, 12, 7, 3, "#ff8aa0");
          rect(c, ox + 17, 12, 7, 3, "#ff8aa0");
        }
      }
    },
    [
      { name: "a", x: 0, y: 0, w: 24, h: 18 },
      { name: "b", x: 24, y: 0, w: 24, h: 18 },
    ]
  );

  canvasTexture(scene, "pj-posts", 28, 104, (c) => {
    for (const x of [0, 22]) {
      rect(c, x, 0, 6, 104, PAL.steel);
      rect(c, x, 0, 6, 3, PAL.steelHi);
      for (let y = 10; y < 100; y += 14) rect(c, x + 2, y, 2, 2, PAL.wire);
    }
    rect(c, 0, 0, 28, 6, PAL.steelHi);
  });
  canvasTexture(scene, "pj-laser", 16, 96, (c) => {
    for (let x = 0; x < 16; x += 4) {
      const g = c.createLinearGradient(x, 0, x + 2, 0);
      g.addColorStop(0, "rgba(255,77,109,.2)");
      g.addColorStop(0.5, "rgba(255,77,109,.95)");
      g.addColorStop(1, "rgba(255,77,109,.2)");
      c.fillStyle = g;
      c.fillRect(x, 0, 2, 96);
    }
  });
  canvasTexture(scene, "pj-flag", 18, 28, (c) => {
    rect(c, 0, 0, 2, 28, PAL.steelHi);
    rect(c, 2, 1, 14, 9, PAL.signal);
    rect(c, 2, 1, 14, 2, "#7dffd0");
  });

  // data coin
  canvasTexture(scene, "pj-coin", 22, 22, (c) => {
    c.fillStyle = PAL.wire;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const x = 11 + Math.cos(a) * 10;
      const y = 11 + Math.sin(a) * 10;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
    c.fillStyle = "#0b2a3a";
    c.font = "bold 10px monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("{}", 11, 12);
  });

  // destination host
  canvasTexture(scene, "pj-host", 52, 72, (c) => {
    rect(c, 8, 10, 36, 62, "#1b2840");
    rect(c, 8, 10, 36, 3, PAL.steelHi);
    for (let y = 18; y < 68; y += 7) {
      rect(c, 12, y, 28, 4, "#24344f");
      rect(c, 35, y + 1, 2, 2, PAL.signal);
    }
    rect(c, 24, 0, 2, 12, PAL.steelHi);
    rect(c, 26, 0, 14, 8, PAL.warn);
  });
}
