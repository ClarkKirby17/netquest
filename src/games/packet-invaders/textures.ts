import type * as Phaser from "phaser";
import { canvasTexture, makeCommon, PAL, rect } from "../core/art";

/* Packet Invaders art: the firewall ship, three kinds of malware, shots,
   the ? capsule and the lettered answer ship. Pixel art on canvases. */
export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* The firewall: a shield-shaped ship with a brick band. */
  canvasTexture(scene, "pi-ship", 30, 24, (c) => {
    rect(c, 13, 0, 4, 6, PAL.signal);
    rect(c, 8, 6, 14, 6, PAL.signal);
    rect(c, 2, 12, 26, 8, "#00c07d");
    rect(c, 0, 16, 30, 4, PAL.signal);
    for (let x = 3; x < 27; x += 6) rect(c, x, 13, 4, 2, "#04130d");
    rect(c, 6, 20, 5, 4, "#7dffd0");
    rect(c, 19, 20, 5, 4, "#7dffd0");
  });

  /* Malware: a worm, a spam envelope and a DDoS bug. */
  canvasTexture(scene, "pi-worm", 22, 16, (c) => {
    for (let i = 0; i < 5; i++) rect(c, 1 + i * 4, 6 + (i % 2) * 3, 5, 5, "#ff7aa0");
    rect(c, 17, 3, 5, 6, PAL.alert);
    rect(c, 19, 4, 2, 2, "#1b0710");
  });
  canvasTexture(scene, "pi-spam", 22, 16, (c) => {
    rect(c, 1, 2, 20, 13, "#ffb84d");
    c.strokeStyle = "#5a3300";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(2, 3);
    c.lineTo(11, 10);
    c.lineTo(20, 3);
    c.stroke();
    rect(c, 15, 0, 6, 6, PAL.alert);
  });
  canvasTexture(scene, "pi-ddos", 22, 16, (c) => {
    rect(c, 5, 3, 12, 10, "#b38cff");
    rect(c, 7, 5, 3, 3, "#1a0b33");
    rect(c, 12, 5, 3, 3, "#1a0b33");
    for (const [x, y] of [[1, 2], [1, 8], [1, 13], [19, 2], [19, 8], [19, 13]]) rect(c, x, y, 3, 2, "#b38cff");
  });

  /* Armored malware: a steel-plated trojan (takes several hits). */
  canvasTexture(scene, "pi-armor", 22, 16, (c) => {
    rect(c, 2, 2, 18, 12, "#5b6b80");
    rect(c, 4, 4, 14, 8, "#8fa3bb");
    rect(c, 6, 6, 3, 3, PAL.alert);
    rect(c, 13, 6, 3, 3, PAL.alert);
    rect(c, 0, 6, 2, 4, "#5b6b80");
    rect(c, 20, 6, 2, 4, "#5b6b80");
  });
  /* A spam fragment: what a split envelope leaves behind. */
  canvasTexture(scene, "pi-mini", 12, 10, (c) => {
    rect(c, 1, 1, 10, 8, "#ffb84d");
    rect(c, 8, 0, 4, 4, PAL.alert);
  });
  /* The mini-boss: a command-and-control bot. */
  canvasTexture(scene, "pi-boss", 64, 40, (c) => {
    rect(c, 6, 4, 52, 30, "#3e1322");
    rect(c, 10, 8, 44, 22, "#7a1f3a");
    rect(c, 22, 12, 20, 12, "#120408");
    rect(c, 27, 15, 10, 6, PAL.alert);
    rect(c, 0, 14, 6, 14, "#7a1f3a");
    rect(c, 58, 14, 6, 14, "#7a1f3a");
    for (let x = 12; x < 54; x += 8) rect(c, x, 34, 4, 6, "#7a1f3a");
  });

  canvasTexture(scene, "pi-shot", 3, 10, (c) => rect(c, 0, 0, 3, 10, "#7dffd0"));
  canvasTexture(scene, "pi-ebullet", 4, 8, (c) => {
    rect(c, 0, 0, 4, 8, PAL.alert);
    rect(c, 1, 1, 2, 3, "#ffc2cd");
  });

  /* The ? capsule: shoot it to call a question. */
  canvasTexture(scene, "pi-capsule", 34, 20, (c) => {
    rect(c, 2, 2, 30, 16, PAL.wire);
    rect(c, 0, 6, 34, 8, "#7fe4ff");
    rect(c, 4, 4, 26, 12, "#04202b");
  });

  /* An answer ship; its letter is a text object on top. */
  canvasTexture(scene, "pi-answer", 44, 36, (c) => {
    rect(c, 6, 0, 32, 36, "#0a3a4a");
    rect(c, 0, 8, 44, 20, "#0a3a4a");
    rect(c, 8, 2, 28, 32, "#06202b");
    rect(c, 2, 10, 40, 16, "#06202b");
    c.strokeStyle = PAL.wire;
    c.lineWidth = 2;
    c.strokeRect(7, 1, 30, 34);
    rect(c, 0, 16, 4, 4, PAL.wire);
    rect(c, 40, 16, 4, 4, PAL.wire);
  });

  canvasTexture(scene, "pi-star", 2, 2, (c) => rect(c, 0, 0, 2, 2, "#ffffff"));
}
