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

  /* An answer packet (the letter sits on top). */
  canvasTexture(scene, "ss-letter", 20, 20, (c) => {
    rect(c, 0, 0, 20, 20, "#00c9ff");
    rect(c, 2, 2, 16, 16, "#08202e");
  });
}
