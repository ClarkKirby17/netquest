import type * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Bit Breaker art: the paddle, the ball, bricks (white, tinted per row),
   the lettered answer bricks and the falling ? capsule. */
export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* The paddle: a network card with gold contacts. */
  canvasTexture(scene, "bk-paddle", 72, 12, (c) => {
    rect(c, 2, 0, 68, 12, "#0a6b4b");
    rect(c, 0, 2, 72, 8, PAL.signal);
    rect(c, 4, 3, 64, 2, "#7dffd0");
    for (let x = 8; x < 64; x += 6) rect(c, x, 8, 3, 2, "#ffd166");
  });

  /* The ball: a bright bit. */
  canvasTexture(scene, "bk-ball", 8, 8, (c) => {
    rect(c, 2, 0, 4, 8, "#e8f4ff");
    rect(c, 0, 2, 8, 4, "#e8f4ff");
    rect(c, 2, 2, 2, 2, "#ffffff");
  });

  /* A brick: white so each row can be tinted. */
  canvasTexture(scene, "bk-brick", 42, 14, (c) => {
    rect(c, 0, 0, 42, 14, "#9aa8b8");
    rect(c, 1, 1, 40, 12, "#ffffff");
    rect(c, 1, 10, 40, 3, "#c9d4e0");
    rect(c, 3, 3, 10, 2, "#ffffff");
  });

  /* An answer brick: dark glass with a cyan frame (the letter sits on top). */
  canvasTexture(scene, "bk-answer", 54, 26, (c) => {
    rect(c, 0, 0, 54, 26, "#00c9ff");
    rect(c, 2, 2, 50, 22, "#08202e");
    rect(c, 4, 4, 46, 3, "#123a4f");
  });

  /* The ? capsule. */
  canvasTexture(scene, "bk-capsule", 22, 12, (c) => {
    rect(c, 2, 0, 18, 12, "#ffb84d");
    rect(c, 0, 2, 22, 8, "#ffb84d");
    rect(c, 4, 2, 14, 2, "#ffe0a8");
    rect(c, 9, 3, 4, 2, "#3a2400");
    rect(c, 11, 5, 2, 2, "#3a2400");
    rect(c, 10, 8, 2, 2, "#3a2400");
  });
}
