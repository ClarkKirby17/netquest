import type * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Ping Pong art: your paddle (a switch port), the router's paddle and
   the ball (an ICMP echo). Goals are drawn as shapes by the scene. */
export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  canvasTexture(scene, "pp-paddle", 12, 72, (c) => {
    rect(c, 0, 2, 12, 68, "#0a6b4b");
    rect(c, 2, 0, 8, 72, PAL.signal);
    rect(c, 4, 4, 2, 64, "#7dffd0");
    for (let y = 10; y < 64; y += 10) rect(c, 7, y, 2, 4, "#04130d");
  });

  canvasTexture(scene, "pp-router", 14, 72, (c) => {
    rect(c, 0, 2, 14, 68, "#3e1322");
    rect(c, 2, 0, 10, 72, "#ff4d6d");
    for (let y = 8; y < 66; y += 9) rect(c, 5, y, 4, 3, (y / 9) % 2 ? "#ffd166" : "#1a0710");
  });

  canvasTexture(scene, "pp-ball", 10, 10, (c) => {
    rect(c, 3, 0, 4, 10, "#e8f4ff");
    rect(c, 0, 3, 10, 4, "#e8f4ff");
    rect(c, 1, 1, 8, 8, "#e8f4ff");
    rect(c, 3, 3, 2, 2, "#ffffff");
  });
}
