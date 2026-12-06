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

  /* ── Firewall Garden (lane defense) ── */
  /* Bandwidth node: the "sunflower", makes bandwidth. */
  canvasTexture(scene, "pi-node", 36, 36, (c) => {
    rect(c, 14, 20, 8, 14, "#3a4a63");
    rect(c, 6, 4, 24, 20, "#ffd166");
    rect(c, 9, 7, 18, 14, "#b8860b");
    for (let i = 0; i < 3; i++) rect(c, 11 + i * 5, 10, 3, 8, "#fff2c4");
    rect(c, 8, 32, 20, 4, "#1c2636");
  });
  /* Antivirus turret: shoots bolts down its lane. */
  canvasTexture(scene, "pi-turret", 36, 36, (c) => {
    rect(c, 6, 14, 18, 18, "#0a6b4b");
    rect(c, 8, 16, 14, 14, PAL.signal);
    rect(c, 22, 19, 14, 6, "#7dffd0");
    rect(c, 12, 20, 4, 4, "#04130d");
    rect(c, 4, 32, 24, 4, "#1c2636");
  });
  /* Honeypot: shoots sticky bolts that slow malware. */
  canvasTexture(scene, "pi-honey", 36, 36, (c) => {
    rect(c, 6, 12, 20, 20, "#8a5a00");
    rect(c, 8, 14, 16, 16, "#ffb84d");
    rect(c, 24, 19, 12, 6, "#ffe0a8");
    rect(c, 11, 18, 3, 3, "#3a2400");
    rect(c, 17, 22, 3, 3, "#3a2400");
    rect(c, 4, 32, 24, 4, "#1c2636");
  });
  /* Firewall block: a wall that soaks hits. */
  canvasTexture(scene, "pi-wall", 36, 40, (c) => {
    rect(c, 4, 0, 28, 40, "#7a1f33");
    for (let y = 2; y < 38; y += 8) {
      rect(c, 6, y, 11, 6, PAL.alert);
      rect(c, 19, y, 11, 6, "#ff7a93");
    }
  });
  /* Patch mine: arms after a while, then blows up what touches it. */
  canvasTexture(scene, "pi-mine", 28, 16, (c) => {
    rect(c, 2, 6, 24, 10, "#3a4a63");
    rect(c, 6, 2, 16, 6, "#5b6f8f");
    rect(c, 12, 0, 4, 3, PAL.alert);
  });
  canvasTexture(scene, "pi-bolt", 12, 4, (c) => {
    rect(c, 0, 1, 12, 2, "#7dffd0");
    rect(c, 8, 0, 4, 4, "#e8fff6");
  });
  canvasTexture(scene, "pi-sticky", 10, 6, (c) => {
    rect(c, 1, 1, 8, 4, "#ffb84d");
    rect(c, 3, 0, 4, 6, "#ffe0a8");
  });
  /* Ransomware: a locked padlock that eats defenses fast. */
  canvasTexture(scene, "pi-ransom", 22, 22, (c) => {
    rect(c, 6, 0, 10, 4, "#b38cff");
    rect(c, 4, 2, 3, 8, "#b38cff");
    rect(c, 15, 2, 3, 8, "#b38cff");
    rect(c, 2, 9, 18, 13, "#7c3aed");
    rect(c, 9, 13, 4, 5, "#1a0b33");
  });
  /* A server rack at the left edge of each lane (what you defend). */
  canvasTexture(scene, "pi-server", 26, 40, (c) => {
    rect(c, 0, 0, 26, 40, "#141c2a");
    rect(c, 2, 2, 22, 36, "#222e42");
    for (let y = 5; y < 36; y += 6) {
      rect(c, 4, y, 12, 3, "#0b111b");
      rect(c, 18, y, 3, 3, PAL.signal);
    }
  });
}
