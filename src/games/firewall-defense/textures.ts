import type * as Phaser from "phaser";
import { PAL, canvasTexture, makeCommon, rect, type Ctx } from "../core/art";

/* Firewall Defense art: a brick firewall, five kinds of threat, a scanner
   reticle, servers, the internet cloud and the rule console. */

export const THREATS = ["virus", "worm", "phish", "scan", "ddos"] as const;
const S = 28;

function threat(c: Ctx, ox: number, kind: (typeof THREATS)[number]) {
  const cx = ox + 14;
  if (kind === "virus") {
    c.fillStyle = "#ff4d6d";
    c.beginPath();
    c.arc(cx, 14, 8, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      rect(c, Math.round(cx + Math.cos(a) * 11) - 1, Math.round(14 + Math.sin(a) * 11) - 1, 3, 3, "#ff8098");
    }
    rect(c, cx - 4, 11, 3, 3, "#fff");
    rect(c, cx + 1, 11, 3, 3, "#fff");
  } else if (kind === "worm") {
    for (let i = 0; i < 5; i++) rect(c, ox + 2 + i * 5, 12 + (i % 2 ? -2 : 2), 6, 6, i === 4 ? "#ffb84d" : "#f59e0b");
    rect(c, ox + 23, 12, 2, 2, "#10151d");
  } else if (kind === "phish") {
    rect(c, ox + 3, 7, 22, 15, "#dfeaf7");
    for (let i = 0; i < 11; i++) {
      rect(c, ox + 3 + i, 7 + Math.floor(i * 0.6), 1, 1, "#ff4d6d");
      rect(c, ox + 24 - i, 7 + Math.floor(i * 0.6), 1, 1, "#ff4d6d");
    }
    rect(c, ox + 20, 18, 2, 8, "#c0c8d4");
    rect(c, ox + 16, 24, 6, 2, "#c0c8d4");
    rect(c, ox + 16, 21, 2, 3, "#c0c8d4");
  } else if (kind === "scan") {
    c.strokeStyle = "#a78bfa";
    c.lineWidth = 2;
    for (const r of [4, 8, 12]) {
      c.beginPath();
      c.arc(cx, 14, r, 0, Math.PI * 2);
      c.stroke();
    }
    rect(c, cx, 13, 12, 2, "#c4b5fd");
  } else {
    for (const [x, y] of [[4, 6], [14, 4], [8, 15], [18, 14], [12, 22], [3, 20], [20, 22]]) {
      rect(c, ox + x, y, 5, 4, "#ff4d6d");
      rect(c, ox + x, y, 5, 1, "#ff8098");
    }
  }
}

/* Harmless traffic: it should be let through, not inspected. */
export const SAFE = ["https", "dns", "mail"] as const;

function safe(c: Ctx, ox: number, kind: (typeof SAFE)[number]) {
  if (kind === "https") {
    rect(c, ox + 7, 12, 14, 11, "#16a34a");
    rect(c, ox + 7, 12, 14, 2, "#4ade80");
    c.strokeStyle = "#4ade80";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(ox + 14, 12, 5, Math.PI, 0);
    c.stroke();
    rect(c, ox + 13, 16, 2, 4, "#052e16");
  } else if (kind === "dns") {
    c.fillStyle = "#0ea5e9";
    c.beginPath();
    c.arc(ox + 14, 14, 9, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#bae6fd";
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(ox + 14, 14, 4, 9, 0, 0, Math.PI * 2);
    c.moveTo(ox + 5, 14);
    c.lineTo(ox + 23, 14);
    c.stroke();
  } else {
    rect(c, ox + 4, 8, 20, 13, "#38bdf8");
    for (let i = 0; i < 10; i++) {
      rect(c, ox + 4 + i, 8 + Math.floor(i * 0.6), 1, 1, "#0c4a6e");
      rect(c, ox + 23 - i, 8 + Math.floor(i * 0.6), 1, 1, "#0c4a6e");
    }
  }
}

export function makeTextures(scene: Phaser.Scene) {
  makeCommon(scene);

  canvasTexture(
    scene,
    "fd-safe",
    S * SAFE.length,
    S,
    (c) => SAFE.forEach((k, i) => safe(c, i * S, k)),
    SAFE.map((name, i) => ({ name, x: i * S, y: 0, w: S, h: S }))
  );

  canvasTexture(
    scene,
    "fd-threats",
    S * THREATS.length,
    S,
    (c) => THREATS.forEach((k, i) => threat(c, i * S, k)),
    THREATS.map((name, i) => ({ name, x: i * S, y: 0, w: S, h: S }))
  );

  canvasTexture(scene, "fd-wall", 32, 32, (c) => {
    rect(c, 0, 0, 32, 32, "#3a0f1a");
    for (let row = 0; row < 4; row++) {
      const y = row * 8;
      const shift = row % 2 ? 8 : 0;
      for (let x = -8 + shift; x < 32; x += 16) {
        const bx = Math.max(0, x);
        const bw = Math.min(15, 32 - bx, x + 15 - bx);
        if (bw > 0) rect(c, bx, y + 1, bw, 6, row % 2 ? "#a83246" : "#c23b52");
      }
    }
  });

  canvasTexture(scene, "fd-scanner", 44, 44, (c) => {
    c.strokeStyle = PAL.signal;
    c.lineWidth = 2;
    c.strokeRect(3, 3, 38, 38);
    for (const [x, y] of [[0, 0], [34, 0], [0, 34], [34, 34]]) rect(c, x, y, 10, 10, "rgba(0,245,160,.0)");
    rect(c, 0, 0, 12, 3, PAL.signal);
    rect(c, 0, 0, 3, 12, PAL.signal);
    rect(c, 32, 0, 12, 3, PAL.signal);
    rect(c, 41, 0, 3, 12, PAL.signal);
    rect(c, 0, 41, 12, 3, PAL.signal);
    rect(c, 0, 32, 3, 12, PAL.signal);
    rect(c, 32, 41, 12, 3, PAL.signal);
    rect(c, 41, 32, 3, 12, PAL.signal);
    rect(c, 21, 10, 2, 8, PAL.signal);
    rect(c, 21, 26, 2, 8, PAL.signal);
    rect(c, 10, 21, 8, 2, PAL.signal);
    rect(c, 26, 21, 8, 2, PAL.signal);
  });

  canvasTexture(scene, "fd-server", 40, 58, (c) => {
    rect(c, 4, 0, 32, 58, "#1b2840");
    rect(c, 4, 0, 32, 3, PAL.steelHi);
    for (let y = 7; y < 54; y += 7) {
      rect(c, 8, y, 24, 4, "#24344f");
      rect(c, 28, y + 1, 2, 2, PAL.signal);
    }
  });

  canvasTexture(scene, "fd-cloud", 128, 84, (c) => {
    c.fillStyle = "#1d2c48";
    for (const [x, y, r] of [[40, 50, 26], [70, 38, 32], [98, 52, 24], [60, 60, 24]]) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#8fa7c4";
    c.font = "bold 12px monospace";
    c.textAlign = "center";
    c.fillText("INTERNET", 66, 56);
  });

  canvasTexture(scene, "fd-console", 56, 40, (c) => {
    rect(c, 0, 8, 56, 32, "#1b2840");
    rect(c, 4, 0, 48, 26, PAL.steel);
    rect(c, 7, 3, 42, 20, "#06261d");
    rect(c, 10, 7, 20, 2, PAL.signal);
    rect(c, 10, 12, 30, 2, PAL.signal);
    rect(c, 10, 17, 14, 2, PAL.signal);
  });
}
