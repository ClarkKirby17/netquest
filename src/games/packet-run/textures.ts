import * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Packet Run art: the packet, the wire it rides, collisions to jump,
   broadcast storms to duck, and router checkpoints. */
export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* The packet: a little envelope with a header stripe. 2 frames (run / duck). */
  canvasTexture(
    scene,
    "pr-packet",
    56,
    24,
    (c) => {
      const draw = (ox: number, h: number) => {
        const y = 24 - h;
        rect(c, ox + 2, y, 24, h, PAL.signal);
        rect(c, ox + 2, y, 24, 4, "#7dffd0");
        rect(c, ox + 4, y + 6, 8, 2, "#04130d");
        rect(c, ox + 4, y + 10, 14, 2, "#04130d");
        rect(c, ox + 20, y + 6, 3, 3, "#04130d");
        rect(c, ox + 0, y + h - 2, 28, 2, "#00a878");
      };
      draw(0, 22);
      draw(28, 13);
    },
    [
      { name: "run", x: 0, y: 0, w: 28, h: 24 },
      { name: "duck", x: 28, y: 0, w: 28, h: 24 },
    ]
  );

  canvasTexture(scene, "pr-wire", 64, 20, (c) => {
    rect(c, 0, 0, 64, 20, "#0b1424");
    rect(c, 0, 0, 64, 3, PAL.wire);
    rect(c, 0, 3, 64, 2, "#0a6f8f");
    for (let x = 4; x < 64; x += 16) rect(c, x, 9, 8, 2, "#13233b");
  });

  /* Collisions: tall, cactus-like towers of crashed packets, in three
     sizes (like the dinosaur game's small and big cacti). */
  const tower = (key: string, w: number, h: number) =>
    canvasTexture(scene, key, w, h, (c) => {
      rect(c, 0, 0, w, h, "#7a1f33");
      rect(c, 2, 2, w - 4, h - 4, PAL.alert);
      rect(c, 2, 2, w - 4, 4, "#ff8aa0");
      for (let y = 12; y < h - 6; y += 12) rect(c, 2, y, w - 4, 2, "#b02a45");
      const mx = Math.floor(w / 2);
      rect(c, mx - 2, 8, 4, 10, "#3a0a16");
      rect(c, mx - 2, 21, 4, 4, "#3a0a16");
    });
  tower("pr-block-s", 20, 36);
  tower("pr-block-m", 24, 48);
  tower("pr-block-l", 30, 60);

  /* Broadcast storm: a crackling cloud that flies in, 2 frames. */
  canvasTexture(
    scene,
    "pr-storm",
    96,
    22,
    (c) => {
      const draw = (ox: number, phase: number) => {
        rect(c, ox + 4, 4, 40, 14, "rgba(255,184,77,.22)");
        rect(c, ox + 10, 0, 26, 22, "rgba(255,184,77,.12)");
        c.strokeStyle = PAL.warn;
        c.lineWidth = 2;
        c.beginPath();
        for (let x = 0; x <= 48; x += 6) c.lineTo(ox + x, (x / 6 + phase) % 2 === 0 ? 4 : 18);
        c.stroke();
        rect(c, ox + 20, 9, 8, 4, "#fff1d6");
      };
      draw(0, 0);
      draw(48, 1);
    },
    [
      { name: "a", x: 0, y: 0, w: 48, h: 22 },
      { name: "b", x: 48, y: 0, w: 48, h: 22 },
    ]
  );

  /* A flying drone (the "bird"): flaps toward the packet, 2 frames. */
  canvasTexture(
    scene,
    "pr-drone",
    64,
    18,
    (c) => {
      const draw = (ox: number, up: boolean) => {
        rect(c, ox + 10, 7, 14, 8, "#5b6f8f");
        rect(c, ox + 6, 9, 4, 4, "#3a4a63");
        rect(c, ox + 11, 9, 4, 3, PAL.alert);
        rect(c, ox + 24, 10, 6, 2, "#3a4a63");
        if (up) {
          rect(c, ox + 12, 0, 10, 3, "#8fa3bb");
          rect(c, ox + 16, 3, 2, 4, "#8fa3bb");
        } else {
          rect(c, ox + 4, 5, 26, 2, "#8fa3bb");
        }
      };
      draw(0, true);
      draw(32, false);
    },
    [
      { name: "a", x: 0, y: 0, w: 32, h: 18 },
      { name: "b", x: 32, y: 0, w: 32, h: 18 },
    ]
  );

  /* An answer packet on the wire: a bright envelope; its letter is a text on top. */
  canvasTexture(scene, "pr-token", 30, 24, (c) => {
    rect(c, 0, 2, 30, 20, "#0a6f8f");
    rect(c, 2, 4, 26, 16, PAL.wire);
    rect(c, 2, 4, 26, 3, "#bdf3ff");
    rect(c, 0, 0, 30, 2, "#bdf3ff");
  });

  canvasTexture(scene, "pr-router", 40, 96, (c) => {
    rect(c, 14, 30, 12, 66, PAL.steel);
    rect(c, 14, 30, 3, 66, PAL.steelHi);
    rect(c, 2, 8, 36, 24, "#1b2a45");
    rect(c, 2, 8, 36, 4, PAL.wire);
    for (let i = 0; i < 4; i++) rect(c, 7 + i * 8, 20, 4, 4, i % 2 ? PAL.signal : PAL.wire);
    rect(c, 8, 0, 2, 8, PAL.steelHi);
    rect(c, 30, 0, 2, 8, PAL.steelHi);
  });

  canvasTexture(scene, "pr-gate", 8, 96, (c) => {
    for (let y = 0; y < 96; y += 6) rect(c, 2, y, 4, 4, PAL.wire);
  });

  canvasTexture(scene, "pr-host", 72, 80, (c) => {
    rect(c, 0, 0, 72, 80, "#101a2c");
    rect(c, 4, 4, 64, 44, "#0a1220");
    rect(c, 4, 4, 64, 3, PAL.signal);
    rect(c, 30, 48, 12, 18, PAL.steel);
    rect(c, 14, 66, 44, 6, PAL.steelHi);
    rect(c, 12, 16, 48, 4, "#00f5a055");
    rect(c, 12, 26, 30, 4, "#00f5a055");
  });
}
