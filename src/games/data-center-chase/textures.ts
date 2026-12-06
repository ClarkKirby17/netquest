import type * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Data Center Heist art (top-down, 24 px tiles): floor, wall, server
   rack, cable closet (hiding spot), terminal, exit door, the thief,
   a guard bot, a security camera and the lettered drive bay.
   Things that turn are drawn facing right. */
export const T = 24;

export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  canvasTexture(scene, "dh-floor", T, T, (c) => {
    rect(c, 0, 0, T, T, "#0a1018");
    rect(c, 0, 0, T, 1, "#111b27");
    rect(c, 0, 0, 1, T, "#111b27");
    rect(c, 11, 11, 2, 2, "#142233");
  });
  canvasTexture(scene, "dh-wall", T, T, (c) => {
    rect(c, 0, 0, T, T, "#1c2636");
    rect(c, 0, 0, T, 3, "#2b3a52");
    rect(c, 0, T - 2, T, 2, "#101722");
  });
  /* A server rack seen from above: dark case, blinking LEDs. */
  canvasTexture(scene, "dh-rack", T, T, (c) => {
    rect(c, 1, 1, T - 2, T - 2, "#141c2a");
    rect(c, 3, 3, T - 6, T - 6, "#222e42");
    for (let y = 5; y < T - 5; y += 4) {
      rect(c, 5, y, 10, 2, "#0b111b");
      rect(c, 17, y, 2, 2, (y / 4) % 2 ? PAL.signal : "#00c9ff");
    }
  });
  /* Cable closet: a hatch you can hide in. */
  canvasTexture(scene, "dh-closet", T, T, (c) => {
    rect(c, 2, 2, T - 4, T - 4, "#2a1f12");
    rect(c, 4, 4, T - 8, T - 8, "#3d2c16");
    for (let x = 6; x < T - 6; x += 4) rect(c, x, 6, 2, T - 12, "#2a1f12");
    rect(c, T - 8, 10, 2, 4, "#ffd166");
  });
  canvasTexture(scene, "dh-terminal", T, T, (c) => {
    rect(c, 2, 4, T - 4, T - 8, "#0d2233");
    rect(c, 4, 6, T - 8, T - 14, "#00c9ff");
    rect(c, 6, 8, 6, 2, "#e8f4ff");
    rect(c, 6, 11, 9, 1, "#7fe4ff");
    rect(c, 8, T - 6, 8, 3, "#1c2636");
  });
  canvasTexture(scene, "dh-exit", T, T, (c) => {
    rect(c, 0, 0, T, T, "#1c2636");
    rect(c, 3, 2, T - 6, T - 4, "#0b111b");
    rect(c, 5, 4, T - 10, T - 8, "#ffffff");
    rect(c, T - 9, 11, 2, 2, "#1c2636");
  });

  /* The thief: hooded, with a small lamp pointing right. */
  canvasTexture(scene, "dh-thief", 18, 18, (c) => {
    rect(c, 3, 2, 12, 14, "#2b2140");
    rect(c, 2, 4, 14, 10, "#2b2140");
    rect(c, 6, 5, 7, 8, "#d9b38c");
    rect(c, 10, 6, 2, 2, "#1a1020");
    rect(c, 10, 10, 2, 2, "#1a1020");
    rect(c, 14, 8, 4, 2, PAL.signal);
  });
  /* Guard bot: a round body with a lamp to the right. */
  canvasTexture(scene, "dh-guard", 22, 22, (c) => {
    rect(c, 3, 3, 16, 16, "#3a4a63");
    rect(c, 1, 6, 20, 10, "#3a4a63");
    rect(c, 5, 5, 12, 12, "#5b6f8f");
    rect(c, 8, 8, 6, 6, "#ff4d6d");
    rect(c, 18, 8, 4, 6, "#ffd166");
  });
  canvasTexture(scene, "dh-camera", 16, 12, (c) => {
    rect(c, 0, 3, 10, 6, "#5b6f8f");
    rect(c, 10, 2, 6, 8, "#3a4a63");
    rect(c, 13, 5, 2, 2, "#ff4d6d");
  });
  /* A gold data drive (floor loot). */
  canvasTexture(scene, "dh-loot", 14, 14, (c) => {
    rect(c, 1, 3, 12, 8, "#ffd166");
    rect(c, 2, 4, 10, 6, "#b8860b");
    rect(c, 3, 5, 3, 1, "#fff2c4");
    rect(c, 10, 6, 2, 2, "#00f5a0");
  });

  /* A drive bay that lights up with a letter during a hack. */
  canvasTexture(scene, "dh-drive", T, T, (c) => {
    rect(c, 1, 1, T - 2, T - 2, "#00c9ff");
    rect(c, 3, 3, T - 6, T - 6, "#08202e");
  });
}
