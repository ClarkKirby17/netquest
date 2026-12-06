import type * as Phaser from "phaser";
import { PAL, canvasTexture, makeCommon, rect, type Ctx } from "../core/art";

/* Router Racing art: the road, the player's packet-car, traffic,
   cones, a toll barrier, traffic lights, and roadside scenery. */

export const LANE_W = 64;
export const ROAD_W = LANE_W * 3;

function car(c: Ctx, body: string, hi: string, ox = 0) {
  rect(c, ox + 3, 4, 22, 36, body);
  rect(c, ox + 3, 4, 22, 3, hi);
  rect(c, ox + 6, 9, 16, 8, "#0c2c44"); // windscreen
  rect(c, ox + 6, 28, 16, 6, "#0c2c44"); // rear window
  rect(c, ox + 1, 8, 3, 8, "#10151d"); // wheels
  rect(c, ox + 24, 8, 3, 8, "#10151d");
  rect(c, ox + 1, 28, 3, 8, "#10151d");
  rect(c, ox + 24, 28, 3, 8, "#10151d");
  rect(c, ox + 5, 3, 4, 2, "#fff6c2"); // headlights
  rect(c, ox + 19, 3, 4, 2, "#fff6c2");
  rect(c, ox + 5, 40, 4, 2, PAL.alert); // tail lights
  rect(c, ox + 19, 40, 4, 2, PAL.alert);
}

export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* A route sign rolling down a lane: a green highway board; its letter is a text on top. */
  canvasTexture(scene, "rr-sign", 40, 32, (c) => {
    rect(c, 0, 0, 40, 26, "#0a6f8f");
    rect(c, 2, 2, 36, 22, PAL.wire);
    rect(c, 2, 2, 36, 3, "#bdf3ff");
    rect(c, 8, 26, 3, 6, "#3d5378");
    rect(c, 29, 26, 3, 6, "#3d5378");
  });

  canvasTexture(scene, "rr-road", ROAD_W, 64, (c) => {
    rect(c, 0, 0, ROAD_W, 64, "#1a2233");
    rect(c, 0, 0, 4, 64, "#e8f4ff");
    rect(c, ROAD_W - 4, 0, 4, 64, "#e8f4ff");
    for (const x of [LANE_W, LANE_W * 2]) rect(c, x - 1, 8, 2, 28, "#c9d4e3");
    rect(c, 30, 50, 2, 2, "#222c3f");
    rect(c, 140, 20, 2, 2, "#222c3f");
  });

  canvasTexture(scene, "rr-car", 28, 44, (c) => {
    car(c, "#00c08a", "#2fe0aa");
    rect(c, 12, 18, 4, 8, "#e8f4ff"); // stripe
  });
  canvasTexture(scene, "rr-traffic", 28, 44, (c) => car(c, "#4b5b78", "#62748f"));
  canvasTexture(scene, "rr-cone", 16, 18, (c) => {
    rect(c, 2, 15, 12, 3, "#c2410c");
    rect(c, 5, 3, 6, 12, "#f97316");
    rect(c, 6, 0, 4, 3, "#f97316");
    rect(c, 5, 8, 6, 2, "#fff");
  });

  /* An oil slick: you spin and slow down. */
  canvasTexture(scene, "rr-oil", 34, 22, (c) => {
    rect(c, 4, 4, 26, 14, "#0b0b14");
    rect(c, 0, 8, 34, 6, "#0b0b14");
    rect(c, 8, 0, 14, 22, "#0b0b14");
    rect(c, 10, 6, 6, 2, "#3b3b6b");
    rect(c, 20, 12, 5, 2, "#5b2b6b");
  });
  /* Roadworks: a striped block that closes a lane (a crash if you hit it). */
  canvasTexture(scene, "rr-work", 44, 26, (c) => {
    rect(c, 0, 4, 44, 18, "#ffd166");
    for (let x = -18; x < 44; x += 12) {
      c.fillStyle = "#1a1a1a";
      c.beginPath();
      c.moveTo(x, 22);
      c.lineTo(x + 6, 22);
      c.lineTo(x + 24, 4);
      c.lineTo(x + 18, 4);
      c.fill();
    }
    rect(c, 2, 0, 4, 4, "#ff4d6d");
    rect(c, 38, 0, 4, 4, "#ff4d6d");
    rect(c, 2, 22, 4, 4, "#7a7a7a");
    rect(c, 38, 22, 4, 4, "#7a7a7a");
  });

  canvasTexture(scene, "rr-barrier", ROAD_W, 14, (c) => {
    for (let x = 0; x < ROAD_W; x += 16) {
      rect(c, x, 2, 8, 10, PAL.alert);
      rect(c, x + 8, 2, 8, 10, "#f8fafc");
    }
    rect(c, 0, 0, ROAD_W, 2, "#1b2840");
  });
  canvasTexture(scene, "rr-booth", 40, 40, (c) => {
    rect(c, 2, 6, 36, 32, "#1b2840");
    rect(c, 2, 6, 36, 3, PAL.steelHi);
    rect(c, 7, 12, 26, 12, "#0c2c44");
    rect(c, 0, 0, 40, 6, PAL.warn);
  });
  for (const [key, on] of [
    ["rr-light-red", PAL.alert],
    ["rr-light-green", PAL.signal],
  ] as const) {
    canvasTexture(scene, key, 14, 34, (c) => {
      rect(c, 0, 0, 14, 34, "#0b1220");
      rect(c, 3, 3, 8, 8, on === PAL.alert ? PAL.alert : "#3a1a22");
      rect(c, 3, 13, 8, 8, "#3a3214");
      rect(c, 3, 23, 8, 8, on === PAL.signal ? PAL.signal : "#103a2c");
    });
  }

  // power-ups: a glowing coin with an icon
  const coin = (c: Ctx, ring: string, draw: (c: Ctx) => void) => {
    const g = c.createRadialGradient(15, 15, 2, 15, 15, 15);
    g.addColorStop(0, ring + "66");
    g.addColorStop(1, ring + "00");
    c.fillStyle = g;
    c.fillRect(0, 0, 30, 30);
    c.strokeStyle = ring;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(15, 15, 11, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#0b1220";
    c.beginPath();
    c.arc(15, 15, 10, 0, Math.PI * 2);
    c.fill();
    draw(c);
  };
  canvasTexture(scene, "rr-pu-turbo", 30, 30, (c) =>
    coin(c, "#ffb84d", (c) => {
      c.fillStyle = "#ffd277";
      c.beginPath();
      c.moveTo(17, 6);
      c.lineTo(10, 16);
      c.lineTo(15, 16);
      c.lineTo(12, 24);
      c.lineTo(20, 13);
      c.lineTo(15, 13);
      c.closePath();
      c.fill();
    })
  );
  canvasTexture(scene, "rr-pu-shield", 30, 30, (c) =>
    coin(c, "#00c9ff", (c) => {
      c.fillStyle = "#7dd3fc";
      c.beginPath();
      c.moveTo(15, 7);
      c.lineTo(22, 10);
      c.lineTo(21, 17);
      c.lineTo(15, 23);
      c.lineTo(9, 17);
      c.lineTo(8, 10);
      c.closePath();
      c.fill();
    })
  );
  canvasTexture(scene, "rr-pu-clear", 30, 30, (c) =>
    coin(c, "#00f5a0", (c) => {
      c.strokeStyle = "#7dffd0";
      c.lineWidth = 2;
      for (const r of [3, 6, 9]) {
        c.beginPath();
        c.arc(15, 19, r, Math.PI * 1.2, Math.PI * 1.8);
        c.stroke();
      }
      rect(c, 14, 18, 3, 3, "#7dffd0");
    })
  );

  // scenery
  canvasTexture(scene, "rr-tree", 34, 34, (c) => {
    c.fillStyle = "#0f3d2e";
    c.beginPath();
    c.arc(17, 17, 15, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#16583f";
    c.beginPath();
    c.arc(13, 13, 8, 0, Math.PI * 2);
    c.fill();
  });
  canvasTexture(scene, "rr-building", 70, 90, (c) => {
    rect(c, 0, 0, 70, 90, "#1b2537");
    rect(c, 0, 0, 70, 4, "#2b3a55");
    for (let y = 10; y < 84; y += 12) for (let x = 8; x < 64; x += 14) rect(c, x, y, 8, 6, (x + y) % 3 ? "#2b3d5c" : "#ffd27744");
  });
  canvasTexture(scene, "rr-tower", 40, 96, (c) => {
    c.strokeStyle = "#5b6f8f";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(20, 2);
    c.lineTo(4, 94);
    c.moveTo(20, 2);
    c.lineTo(36, 94);
    for (let y = 16; y < 94; y += 14) {
      const half = 2 + (y / 94) * 16;
      c.moveTo(20 - half, y);
      c.lineTo(20 + half, y + 14);
      c.moveTo(20 + half, y);
      c.lineTo(20 - half, y + 14);
    }
    c.stroke();
    rect(c, 18, 0, 4, 4, PAL.alert);
  });
  canvasTexture(scene, "rr-cabinet", 30, 40, (c) => {
    rect(c, 0, 0, 30, 40, "#22324c");
    rect(c, 0, 0, 30, 3, PAL.steelHi);
    rect(c, 4, 8, 22, 1, "#3d5378");
    rect(c, 4, 14, 22, 1, "#3d5378");
    rect(c, 22, 24, 3, 3, PAL.wire);
  });
}
