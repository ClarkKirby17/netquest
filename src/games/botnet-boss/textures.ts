import type * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Botnet Boss art: the player's ship, the command server (the boss),
   its ping bullets, the player's shots and the lettered shields. */
export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* The player: a small interceptor with a signal-green core. */
  canvasTexture(scene, "bb-ship", 26, 24, (c) => {
    rect(c, 11, 0, 4, 8, PAL.signal);
    rect(c, 7, 8, 12, 8, "#00c07d");
    rect(c, 0, 14, 26, 5, PAL.signal);
    rect(c, 10, 10, 6, 4, "#04130d");
    rect(c, 3, 19, 5, 5, "#7dffd0");
    rect(c, 18, 19, 5, 5, "#7dffd0");
  });

  /* The command server: a rack tower with a red eye and blinking ports. */
  canvasTexture(scene, "bb-boss", 96, 72, (c) => {
    rect(c, 8, 0, 80, 66, "#2a0d18");
    rect(c, 12, 4, 72, 58, "#3e1322");
    for (let y = 8; y < 56; y += 10) {
      rect(c, 16, y, 64, 6, "#1a0710");
      for (let x = 20; x < 76; x += 8) rect(c, x, y + 2, 3, 2, (x + y) % 3 ? "#ff4d6d" : "#ffb84d");
    }
    rect(c, 30, 22, 36, 20, "#120408");
    rect(c, 36, 26, 24, 12, PAL.alert);
    rect(c, 44, 28, 8, 8, "#ffe3e9");
    rect(c, 0, 20, 8, 30, "#3e1322");
    rect(c, 88, 20, 8, 30, "#3e1322");
    rect(c, 20, 66, 12, 6, "#2a0d18");
    rect(c, 64, 66, 12, 6, "#2a0d18");
  });

  /* A botnet drone: a small infected device on rotors. */
  canvasTexture(scene, "bb-drone", 22, 16, (c) => {
    rect(c, 0, 0, 8, 2, "#8fa3bb");
    rect(c, 14, 0, 8, 2, "#8fa3bb");
    rect(c, 3, 2, 2, 3, "#5b6b80");
    rect(c, 17, 2, 2, 3, "#5b6b80");
    rect(c, 4, 5, 14, 9, "#3e1322");
    rect(c, 8, 7, 6, 4, PAL.alert);
  });

  /* The ? capsule: fly into it to call a question. */
  canvasTexture(scene, "bb-q", 22, 22, (c) => {
    rect(c, 4, 0, 14, 22, "#ffb84d");
    rect(c, 0, 4, 22, 14, "#ffb84d");
    rect(c, 3, 3, 16, 16, "#3a2400");
    rect(c, 8, 5, 6, 2, "#ffb84d");
    rect(c, 13, 7, 2, 4, "#ffb84d");
    rect(c, 10, 11, 2, 3, "#ffb84d");
    rect(c, 10, 16, 2, 2, "#ffb84d");
  });

  canvasTexture(scene, "bb-shot", 3, 10, (c) => rect(c, 0, 0, 3, 10, "#7dffd0"));
  /* A ping: a small round packet. */
  canvasTexture(scene, "bb-ping", 8, 8, (c) => {
    rect(c, 2, 0, 4, 8, PAL.alert);
    rect(c, 0, 2, 8, 4, PAL.alert);
    rect(c, 2, 2, 4, 4, "#ffc2cd");
  });

  /* A lettered shield; its letter is a text object on top. */
  canvasTexture(scene, "bb-shield", 46, 38, (c) => {
    rect(c, 4, 0, 38, 38, "#0a3a4a");
    rect(c, 0, 6, 46, 26, "#0a3a4a");
    rect(c, 6, 2, 34, 34, "#06202b");
    rect(c, 2, 8, 42, 22, "#06202b");
    c.strokeStyle = PAL.wire;
    c.lineWidth = 2;
    c.strokeRect(5, 1, 36, 36);
  });
}
