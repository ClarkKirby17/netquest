import type * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Packet Storm art (top-down): your firewall drone, bullets, five kinds
   of malware, power-ups, the lettered answer target and a crosshair.
   Things that turn are drawn facing right. */
export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* You: a small armored drone with a gun barrel to the right. */
  canvasTexture(scene, "ps-player", 26, 22, (c) => {
    rect(c, 2, 3, 16, 16, "#0a6b4b");
    rect(c, 4, 1, 12, 20, PAL.signal);
    rect(c, 0, 6, 20, 10, PAL.signal);
    rect(c, 7, 7, 6, 8, "#04130d");
    rect(c, 9, 9, 2, 4, "#7dffd0");
    rect(c, 18, 9, 8, 4, "#7dffd0");
  });

  canvasTexture(scene, "ps-bullet", 10, 4, (c) => {
    rect(c, 0, 1, 10, 2, "#7dffd0");
    rect(c, 6, 0, 4, 4, "#e8fff6");
  });
  canvasTexture(scene, "ps-ebullet", 8, 8, (c) => {
    rect(c, 2, 0, 4, 8, PAL.alert);
    rect(c, 0, 2, 8, 4, PAL.alert);
    rect(c, 3, 3, 2, 2, "#ffc2cd");
  });

  /* Rusher: a worm that charges straight at you. */
  canvasTexture(scene, "ps-rusher", 20, 16, (c) => {
    for (let i = 0; i < 4; i++) rect(c, i * 4, 5 + (i % 2) * 2, 5, 6, "#ff7aa0");
    rect(c, 14, 3, 6, 10, PAL.alert);
    rect(c, 17, 5, 2, 2, "#1b0710");
    rect(c, 17, 9, 2, 2, "#1b0710");
  });
  /* Shooter: a spam bot that keeps its distance and fires. */
  canvasTexture(scene, "ps-shooter", 22, 22, (c) => {
    rect(c, 2, 4, 18, 14, "#ffb84d");
    rect(c, 4, 2, 14, 18, "#ffb84d");
    rect(c, 7, 7, 8, 8, "#5a3300");
    rect(c, 9, 9, 4, 4, PAL.alert);
    rect(c, 18, 9, 4, 4, "#5a3300");
  });
  /* Splitter: a DDoS bug that bursts into two minis. */
  canvasTexture(scene, "ps-splitter", 22, 18, (c) => {
    rect(c, 5, 3, 12, 12, "#b38cff");
    rect(c, 7, 6, 3, 3, "#1a0b33");
    rect(c, 12, 6, 3, 3, "#1a0b33");
    for (const [x, y] of [[1, 2], [1, 8], [1, 14], [19, 2], [19, 8], [19, 14]]) rect(c, x, y, 3, 2, "#b38cff");
  });
  canvasTexture(scene, "ps-mini", 12, 10, (c) => {
    rect(c, 2, 1, 8, 8, "#d4bcff");
    rect(c, 4, 3, 2, 2, "#1a0b33");
    rect(c, 7, 3, 2, 2, "#1a0b33");
  });
  /* Armored: a steel trojan, slow and tough. */
  canvasTexture(scene, "ps-armor", 26, 26, (c) => {
    rect(c, 2, 2, 22, 22, "#5b6b80");
    rect(c, 4, 4, 18, 18, "#8fa3bb");
    rect(c, 8, 8, 10, 10, "#5b6b80");
    rect(c, 11, 11, 4, 4, PAL.alert);
    rect(c, 22, 10, 4, 6, "#5b6b80");
  });
  /* Carrier: the big one at the end of each wave. */
  canvasTexture(scene, "ps-carrier", 56, 48, (c) => {
    rect(c, 6, 4, 44, 40, "#3e1322");
    rect(c, 10, 8, 36, 32, "#7a1f3a");
    rect(c, 18, 14, 20, 20, "#120408");
    rect(c, 23, 19, 10, 10, PAL.alert);
    rect(c, 0, 16, 6, 16, "#7a1f3a");
    rect(c, 50, 20, 6, 8, "#ffd166");
    for (let y = 8; y < 40; y += 8) rect(c, 46, y, 4, 3, "#ffd166");
  });

  /* Power-ups: a coloured chip with an icon. */
  const chip = (key: string, color: string, icon: (c: CanvasRenderingContext2D) => void) =>
    canvasTexture(scene, key, 18, 18, (c) => {
      rect(c, 0, 0, 18, 18, color);
      rect(c, 2, 2, 14, 14, "#071018");
      icon(c);
    });
  chip("ps-pick-spread", "#00c9ff", (c) => {
    rect(c, 4, 8, 10, 2, "#7fe4ff");
    rect(c, 4, 4, 2, 2, "#7fe4ff");
    rect(c, 4, 12, 2, 2, "#7fe4ff");
  });
  chip("ps-pick-rapid", "#ffd166", (c) => {
    for (const y of [4, 8, 12]) rect(c, 4, y, 10, 2, "#ffe7a3");
  });
  chip("ps-pick-pierce", "#b38cff", (c) => {
    rect(c, 3, 8, 12, 2, "#d4bcff");
    rect(c, 12, 6, 2, 6, "#d4bcff");
  });
  chip("ps-pick-shield", "#00f5a0", (c) => {
    rect(c, 5, 4, 8, 8, "#7dffd0");
    rect(c, 7, 12, 4, 2, "#7dffd0");
  });

  /* The answer target: a data node with a ring (the letter sits on top). */
  canvasTexture(scene, "ps-target", 40, 40, (c) => {
    rect(c, 8, 0, 24, 40, "#00c9ff");
    rect(c, 0, 8, 40, 24, "#00c9ff");
    rect(c, 4, 4, 32, 32, "#00c9ff");
    rect(c, 7, 7, 26, 26, "#08202e");
  });

  /* Crosshair. */
  canvasTexture(scene, "ps-cross", 20, 20, (c) => {
    rect(c, 9, 0, 2, 7, "#e8f4ff");
    rect(c, 9, 13, 2, 7, "#e8f4ff");
    rect(c, 0, 9, 7, 2, "#e8f4ff");
    rect(c, 13, 9, 7, 2, "#e8f4ff");
    rect(c, 9, 9, 2, 2, PAL.alert);
  });
}
