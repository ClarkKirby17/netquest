import type * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Signal Snake art: the snake's head and body (a cable carrying signal),
   data packets, the ? packet and the lettered answer packets. */
export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* Head: drawn facing right; the scene rotates it. */
  canvasTexture(scene, "ss-head", 18, 18, (c) => {
    rect(c, 0, 2, 14, 14, PAL.signal);
    rect(c, 2, 0, 12, 18, PAL.signal);
    rect(c, 14, 4, 4, 10, "#00c07d");
    rect(c, 9, 4, 3, 3, "#04130d");
    rect(c, 9, 11, 3, 3, "#04130d");
    rect(c, 16, 7, 2, 4, "#ffd166");
  });

  canvasTexture(scene, "ss-body", 18, 18, (c) => {
    rect(c, 1, 1, 16, 16, "#00c07d");
    rect(c, 3, 3, 12, 12, PAL.signal);
    rect(c, 7, 7, 4, 4, "#7dffd0");
  });

  /* A data packet: a small envelope. */
  canvasTexture(scene, "ss-food", 16, 12, (c) => {
    rect(c, 0, 0, 16, 12, "#00c9ff");
    rect(c, 1, 1, 14, 10, "#0b3a52");
    rect(c, 2, 2, 3, 2, "#7fe4ff");
    rect(c, 5, 4, 3, 2, "#7fe4ff");
    rect(c, 8, 4, 3, 2, "#7fe4ff");
    rect(c, 11, 2, 3, 2, "#7fe4ff");
  });

  /* The ? packet. */
  canvasTexture(scene, "ss-q", 18, 18, (c) => {
    rect(c, 0, 0, 18, 18, "#ffb84d");
    rect(c, 2, 2, 14, 14, "#3a2400");
    rect(c, 6, 4, 6, 2, "#ffb84d");
    rect(c, 10, 6, 2, 3, "#ffb84d");
    rect(c, 8, 9, 2, 2, "#ffb84d");
    rect(c, 8, 13, 2, 2, "#ffb84d");
  });

  /* A firewall block: hit it and you crash. */
  canvasTexture(scene, "ss-block", 18, 18, (c) => {
    rect(c, 0, 0, 18, 18, "#7a1f3a");
    rect(c, 1, 1, 16, 16, "#ff4d6d");
    for (const y of [5, 11]) rect(c, 1, y, 16, 1, "#7a1f3a");
    rect(c, 9, 1, 1, 4, "#7a1f3a");
    rect(c, 5, 6, 1, 5, "#7a1f3a");
    rect(c, 13, 6, 1, 5, "#7a1f3a");
    rect(c, 9, 12, 1, 5, "#7a1f3a");
  });

  /* Arena wall segment. */
  canvasTexture(scene, "ss-wall", 20, 20, (c) => {
    rect(c, 0, 0, 20, 20, "#123a2c");
    rect(c, 1, 1, 18, 18, "#1d5a44");
    rect(c, 3, 3, 14, 2, "#2c7a5e");
  });
  /* Portal (a ring). */
  canvasTexture(scene, "ss-portal", 20, 20, (c) => {
    rect(c, 4, 0, 12, 20, "#b38cff");
    rect(c, 0, 4, 20, 12, "#b38cff");
    rect(c, 4, 4, 12, 12, "#1a0b33");
    rect(c, 8, 8, 4, 4, "#d4bcff");
  });
  /* Golden packet (bonus, expires). */
  canvasTexture(scene, "ss-gold", 16, 12, (c) => {
    rect(c, 0, 0, 16, 12, "#ffd166");
    rect(c, 1, 1, 14, 10, "#b8860b");
    rect(c, 3, 3, 10, 2, "#fff2c4");
    rect(c, 3, 7, 6, 2, "#fff2c4");
  });
  /* Power-ups: slow-mo (blue), ghost (white), shrink (pink). */
  const pow = (key: string, color: string, icon: (c: CanvasRenderingContext2D) => void) =>
    canvasTexture(scene, key, 18, 18, (c) => {
      rect(c, 2, 0, 14, 18, color);
      rect(c, 0, 2, 18, 14, color);
      rect(c, 3, 3, 12, 12, "#071018");
      icon(c);
    });
  pow("ss-pow-slow", "#00c9ff", (c) => {
    rect(c, 8, 5, 2, 5, "#7fe4ff");
    rect(c, 8, 9, 4, 2, "#7fe4ff");
  });
  pow("ss-pow-ghost", "#e8f4ff", (c) => {
    rect(c, 5, 5, 8, 7, "#e8f4ff");
    rect(c, 6, 7, 2, 2, "#071018");
    rect(c, 10, 7, 2, 2, "#071018");
  });
  pow("ss-pow-shrink", "#ff8aa0", (c) => {
    rect(c, 5, 8, 8, 2, "#ffc2cd");
  });
  /* The rival snake (a worm). */
  canvasTexture(scene, "ss-rival", 18, 18, (c) => {
    rect(c, 1, 1, 16, 16, "#7a1f3a");
    rect(c, 3, 3, 12, 12, "#ff4d6d");
    rect(c, 7, 7, 4, 4, "#ffc2cd");
  });

  /* An answer packet (the letter sits on top). */
  canvasTexture(scene, "ss-letter", 20, 20, (c) => {
    rect(c, 0, 0, 20, 20, "#00c9ff");
    rect(c, 2, 2, 16, 16, "#08202e");
  });
}
