import type * as Phaser from "phaser";
import { PAL, canvasTexture, makeCharacter, makeCommon, rect } from "../core/art";

/* Subnet Maze art: neon circuit walls, a dark floor, locked doors,
   keys, an exit portal, and a hooded netadmin. */

export const T = 32;
export const TILE = { floor: 0, wall: 1 } as const;

export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  canvasTexture(scene, "sm-tiles", T * 2, T, (c) => {
    // floor
    rect(c, 0, 0, T, T, "#0b1424");
    rect(c, 0, 0, T, 1, "#111d33");
    rect(c, 0, 0, 1, T, "#111d33");
    rect(c, 15, 15, 2, 2, "#16294a");
    // wall
    const o = T;
    rect(c, o, 0, T, T, "#120a26");
    rect(c, o + 2, 2, T - 4, T - 4, "#1c1038");
    rect(c, o, 0, T, 2, "#a855f7");
    rect(c, o, T - 2, T, 2, "#3b1d70");
    rect(c, o + 6, 10, 20, 1, "#2d1a58");
    rect(c, o + 6, 20, 12, 1, "#2d1a58");
    rect(c, o + 25, 9, 3, 3, "#00c9ff");
  });

  canvasTexture(scene, "sm-door", T, T, (c) => {
    rect(c, 2, 0, T - 4, T, "#3a2a10");
    rect(c, 4, 2, T - 8, T - 4, "#5a3f14");
    rect(c, 2, 0, T - 4, 2, PAL.warn);
    for (let y = 6; y < T - 4; y += 6) rect(c, 6, y, T - 12, 1, "#7a5a20");
    rect(c, 13, 12, 6, 8, "#ffd277");
    rect(c, 14, 9, 4, 4, "#ffd277");
    rect(c, 15, 10, 2, 2, "#5a3f14");
    rect(c, 15, 15, 2, 3, "#3a2a10");
  });
  canvasTexture(scene, "sm-door-open", T, T, (c) => {
    rect(c, 0, 0, 4, T, "#5a3f14");
    rect(c, T - 4, 0, 4, T, "#5a3f14");
    rect(c, 0, 0, T, 2, PAL.signal);
  });

  canvasTexture(scene, "sm-key", 22, 22, (c) => {
    rect(c, 3, 6, 8, 8, "#ffd277");
    rect(c, 5, 8, 4, 4, "#0b1424");
    rect(c, 11, 9, 9, 3, "#ffd277");
    rect(c, 16, 12, 2, 4, "#ffd277");
    rect(c, 19, 12, 2, 3, "#ffd277");
  });

  for (const [key, color, glow] of [
    ["sm-exit-locked", "#ff4d6d", "rgba(255,77,109,.35)"],
    ["sm-exit-open", "#00f5a0", "rgba(0,245,160,.4)"],
  ] as const) {
    canvasTexture(scene, key, T, T, (c) => {
      const g = c.createRadialGradient(16, 16, 2, 16, 16, 16);
      g.addColorStop(0, glow);
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, T, T);
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(16, 16, 11, 13, 0, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.ellipse(16, 16, 6, 8, 0, 0, Math.PI * 2);
      c.stroke();
    });
  }

  /* The packet-eater (Pac-Man style), facing right: mouth open / closed. */
  canvasTexture(
    scene,
    "sm-pac",
    40,
    20,
    (c) => {
      for (const [ox, open] of [[0, 0.32], [20, 0.04]] as const) {
        c.fillStyle = "#00f5a0";
        c.beginPath();
        c.moveTo(ox + 10, 10);
        c.arc(ox + 10, 10, 9, open * Math.PI, (2 - open) * Math.PI);
        c.closePath();
        c.fill();
        rect(c, ox + 9, 4, 2, 2, "#04130d");
      }
    },
    [
      { name: "open", x: 0, y: 0, w: 20, h: 20 },
      { name: "shut", x: 20, y: 0, w: 20, h: 20 },
    ]
  );
  /* The ? packet (a bonus "fruit"). */
  canvasTexture(scene, "sm-q", 18, 18, (c) => {
    rect(c, 0, 0, 18, 18, "#ffb84d");
    rect(c, 2, 2, 14, 14, "#3a2400");
    rect(c, 6, 4, 6, 2, "#ffb84d");
    rect(c, 10, 6, 2, 3, "#ffb84d");
    rect(c, 8, 9, 2, 2, "#ffb84d");
    rect(c, 8, 13, 2, 2, "#ffb84d");
  });
  /* An answer packet (the letter sits on top). */
  canvasTexture(scene, "sm-letter", 18, 18, (c) => {
    rect(c, 0, 0, 18, 18, "#00c9ff");
    rect(c, 2, 2, 14, 14, "#08202e");
  });

  // ghost: 2 wobble frames
  canvasTexture(
    scene,
    "sm-ghost",
    48,
    26,
    (c) => {
      for (const [ox, f] of [[0, 0], [24, 1]] as const) {
        c.fillStyle = "rgba(226,232,255,.92)";
        c.beginPath();
        c.arc(ox + 12, 11, 10, Math.PI, 0);
        c.lineTo(ox + 22, 22);
        for (let i = 0; i < 4; i++) {
          const x = ox + 22 - i * 5;
          c.lineTo(x - 2.5, (i + f) % 2 ? 19 : 24);
          c.lineTo(x - 5, 22);
        }
        c.closePath();
        c.fill();
        rect(c, ox + 7, 8, 3, 4, "#1b1230");
        rect(c, ox + 14, 8, 3, 4, "#1b1230");
        rect(c, ox + 10, 15, 4, 2, "#1b1230");
      }
    },
    [
      { name: "a", x: 0, y: 0, w: 24, h: 26 },
      { name: "b", x: 24, y: 0, w: 24, h: 26 },
    ]
  );

  makeCharacter(scene, "sm-hero", {
    skin: "#e9b98f",
    hair: "#1b1230",
    shirt: "#7c3aed",
    shirtHi: "#a78bfa",
    pants: "#1e293b",
    shoe: "#0a1220",
    accent: PAL.signal,
  });
}
