import * as Phaser from "phaser";
import { canvasTexture, makeCharacter, makeCommon, PAL, rect } from "../core/art";

/* Door Challenge art: a server-room corridor, sealed doors, patrol
   drones, and the data vault at the end. All drawn on canvas. */
export const T = 32;

export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  /* An answer pad on the floor: a lit square; its letter is a text on top. */
  canvasTexture(scene, "dc-pad", 26, 26, (c) => {
    rect(c, 0, 0, 26, 26, "#0a6f8f");
    rect(c, 2, 2, 22, 22, "#06202b");
    rect(c, 2, 2, 22, 2, PAL.wire);
    rect(c, 2, 22, 22, 2, PAL.wire);
    rect(c, 2, 2, 2, 22, PAL.wire);
    rect(c, 22, 2, 2, 22, PAL.wire);
  });

  /* A keycard: grab it to unlock the room's door. */
  canvasTexture(scene, "dc-key", 22, 16, (c) => {
    rect(c, 0, 0, 22, 16, "#ffd166");
    rect(c, 2, 2, 18, 12, "#b8860b");
    rect(c, 4, 4, 6, 8, "#fff2c4");
    rect(c, 12, 5, 6, 2, "#3a2400");
    rect(c, 12, 9, 4, 2, "#3a2400");
  });
  /* The ? console: a question waits here. */
  canvasTexture(scene, "dc-console", 26, 30, (c) => {
    rect(c, 3, 14, 20, 16, "#1c2636");
    rect(c, 0, 0, 26, 16, "#ffb84d");
    rect(c, 2, 2, 22, 12, "#3a2400");
    rect(c, 10, 4, 6, 2, "#ffb84d");
    rect(c, 14, 6, 2, 3, "#ffb84d");
    rect(c, 12, 9, 2, 2, "#ffb84d");
    rect(c, 12, 12, 2, 1, "#ffb84d");
  });
  /* A wall turret (fires straight across the room). */
  canvasTexture(scene, "dc-turret", 24, 20, (c) => {
    rect(c, 0, 0, 24, 12, "#3a4a63");
    rect(c, 2, 2, 20, 8, "#5b6f8f");
    rect(c, 9, 10, 6, 10, "#3a4a63");
    rect(c, 10, 4, 4, 4, PAL.alert);
  });
  canvasTexture(scene, "dc-bolt", 6, 12, (c) => {
    rect(c, 1, 0, 4, 12, PAL.alert);
    rect(c, 2, 1, 2, 4, "#ffc2cd");
  });
  /* A crusher block (slides up and down a column). */
  canvasTexture(scene, "dc-crusher", 28, 40, (c) => {
    rect(c, 0, 0, 28, 40, "#5b2b3a");
    rect(c, 2, 2, 24, 36, "#8a3a52");
    for (let y = 6; y < 36; y += 8) rect(c, 4, y, 20, 2, "#ffd166");
  });

  canvasTexture(scene, "dc-floor", T, T, (c) => {
    rect(c, 0, 0, T, T, "#0c1526");
    rect(c, 0, 0, T, 1, "#14223a");
    rect(c, 0, 0, 1, T, "#14223a");
    rect(c, 14, 14, 4, 4, "#101c31");
  });

  canvasTexture(scene, "dc-wall", T, T, (c) => {
    rect(c, 0, 0, T, T, PAL.steel);
    rect(c, 0, 0, T, 4, PAL.steelHi);
    rect(c, 0, T - 3, T, 3, "#1b2840");
    for (let x = 3; x < T; x += 8) rect(c, x, 10, 3, 3, "#22c4ff55");
  });

  /* A door is 1 tile wide and 2 tiles tall. */
  const door = (key: string, body: string, glow: string, open: boolean) =>
    canvasTexture(scene, key, T, T * 2, (c) => {
      rect(c, 0, 0, T, T * 2, "#0a111e");
      if (open) {
        rect(c, 0, 0, 5, T * 2, body);
        rect(c, T - 5, 0, 5, T * 2, body);
        rect(c, 5, 0, T - 10, T * 2, "#0c1526");
        rect(c, 5, 0, 2, T * 2, glow);
        rect(c, T - 7, 0, 2, T * 2, glow);
      } else {
        rect(c, 2, 0, T - 4, T * 2, body);
        rect(c, 2, 0, T - 4, 3, glow);
        rect(c, T / 2 - 1, 4, 2, T * 2 - 8, "#0a111e");
        rect(c, T / 2 - 6, T - 6, 12, 12, "#0a111e");
        rect(c, T / 2 - 4, T - 4, 8, 8, glow);
      }
    });
  door("dc-door", "#2a3f73", PAL.wire, false);
  door("dc-door-ok", "#1c5c48", PAL.signal, true);
  door("dc-door-miss", "#6b4a1f", PAL.warn, true);

  canvasTexture(scene, "dc-drone", 22, 22, (c) => {
    c.fillStyle = "#1a2236";
    c.beginPath();
    c.arc(11, 11, 10, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#3b4d70";
    c.beginPath();
    c.arc(11, 11, 7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = PAL.alert;
    c.beginPath();
    c.arc(11, 11, 3.5, 0, Math.PI * 2);
    c.fill();
    rect(c, 0, 10, 3, 2, "#5a6d92");
    rect(c, 19, 10, 3, 2, "#5a6d92");
  });

  canvasTexture(scene, "dc-vault", 48, 64, (c) => {
    rect(c, 0, 0, 48, 64, "#101a2c");
    rect(c, 2, 2, 44, 60, "#162540");
    for (let y = 8; y < 60; y += 8) {
      rect(c, 8, y, 32, 3, "#0a111e");
      rect(c, 10, y, (y * 7) % 26, 3, PAL.signal);
    }
    rect(c, 0, 0, 48, 3, PAL.signal);
  });

  makeCharacter(scene, "dc-hero", {
    skin: "#f1c9a5", hair: "#2b2033", shirt: "#00c08a", shirtHi: "#00f5a0",
    pants: "#26324a", shoe: "#10151d", accent: "#e8f4ff",
  });
}
