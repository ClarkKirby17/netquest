import * as Phaser from "phaser";
import { canvasTexture, type Ctx } from "../core/art";

/* ══════════════════════════════════════════════════════════════
   NET STRIKE ART: the neon stage (bullets, floors, skylines, sky)

   Drawn once at boot on canvases with a baked glow (shadowBlur), so it
   looks the same on WebGL and canvas renderers. The commandos, enemies,
   power-ups and the boss are painted in detail in enemies.ts.
   ══════════════════════════════════════════════════════════════ */

export const NEON = {
  p1: "#00f5a0",
  p2: "#ff9a3d",
  grunt: "#ff3d71",
  hacker: "#ff5ec8",
  threat: "#ff2d6f",
  cyan: "#00d9ff",
  violet: "#a970ff",
  amber: "#ffb84d",
  white: "#e9fbff",
};

function glow(c: Ctx, color: string, blur: number, draw: () => void) {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = blur;
  draw();
  c.restore();
}

function stroke(c: Ctx, color: string, w: number, pts: [number, number][], close = false) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineJoin = "round";
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  if (close) c.closePath();
  c.stroke();
}


const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export function makeTextures(scene: Phaser.Scene) {
  /* Bullets: one look per defense, plus enemy shots. */
  canvasTexture(scene, "ns-b-AV", 16, 16, (c) =>
    glow(c, "#00f5a0", 10, () => {
      c.beginPath();
      c.arc(8, 8, 4.5, 0, Math.PI * 2);
      c.fillStyle = "#c9ffe9";
      c.fill();
    })
  );
  canvasTexture(scene, "ns-b-FW", 14, 34, (c) =>
    glow(c, "#00d9ff", 10, () => {
      c.fillStyle = "#c8f6ff";
      c.fillRect(5, 4, 4, 26);
    })
  );
  canvasTexture(scene, "ns-b-IPS", 18, 10, (c) =>
    glow(c, "#ffb84d", 8, () => {
      c.fillStyle = "#fff1d2";
      c.fillRect(3, 3, 12, 4);
    })
  );
  canvasTexture(scene, "ns-b-VPN", 54, 10, (c) =>
    glow(c, "#c58bff", 10, () => {
      const g = c.createLinearGradient(2, 0, 52, 0);
      g.addColorStop(0, "rgba(197,139,255,0)");
      g.addColorStop(1, "#f0e2ff");
      c.fillStyle = g;
      c.fillRect(2, 3, 50, 4);
    })
  );
  canvasTexture(scene, "ns-eb", 16, 16, (c) =>
    glow(c, NEON.threat, 10, () => {
      c.beginPath();
      c.arc(8, 8, 5, 0, Math.PI * 2);
      c.fillStyle = "#ffd3e2";
      c.fill();
    })
  );
  canvasTexture(scene, "ns-px", 6, 6, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 6, 6);
  });

  /* Floors per zone: a glowing edge, a gradient and a perspective grid. */
  ZONE_LOOK.forEach((z, i) =>
    canvasTexture(scene, `ns-floor-${i}`, 256, 150, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 150);
      g.addColorStop(0, z.floor);
      g.addColorStop(1, "#05030c");
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 150);
      c.strokeStyle = alpha(z.line, 0.35);
      c.lineWidth = 1;
      for (let k = 1; k < 7; k++) {
        const y = 6 + k * k * 3;
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(256, y);
        c.stroke();
      }
      for (let k = 0; k < 8; k++) {
        c.beginPath();
        c.moveTo(k * 32 + 16, 6);
        c.lineTo(k * 32 + 16 + (k - 3.5) * 10, 150);
        c.stroke();
      }
      glow(c, z.line, 12, () => {
        c.fillStyle = z.line;
        c.fillRect(0, 0, 256, 3);
      });
    })
  );
  canvasTexture(scene, "ns-bridge", 64, 18, (c) =>
    glow(c, NEON.cyan, 8, () => {
      c.fillStyle = "rgba(0,217,255,.12)";
      c.fillRect(0, 2, 64, 12);
      c.strokeStyle = NEON.cyan;
      c.lineWidth = 2;
      c.strokeRect(1, 2, 62, 12);
      stroke(c, NEON.cyan, 1.5, [[2, 14], [16, 2], [32, 14], [48, 2], [62, 14]]);
    })
  );
  canvasTexture(scene, "ns-ledge", 64, 16, (c) =>
    glow(c, NEON.violet, 8, () => {
      c.fillStyle = "rgba(169,112,255,.14)";
      c.fillRect(0, 2, 64, 10);
      c.fillStyle = NEON.violet;
      c.fillRect(0, 2, 64, 2);
    })
  );

  /* Skies and skylines per zone. */
  ZONE_LOOK.forEach((z, i) => {
    canvasTexture(scene, `ns-sky-${i}`, 8, 540, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 540);
      g.addColorStop(0, "#03050f");
      g.addColorStop(0.65, z.sky);
      g.addColorStop(1, "#05030c");
      c.fillStyle = g;
      c.fillRect(0, 0, 8, 540);
    });
    canvasTexture(scene, `ns-city-${i}`, 960, 320, (c) => skyline(c, i, z));
  });
  /* The network: drawn once, slides slowly behind everything. */
  canvasTexture(scene, "ns-net", 960, 360, (c) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 46; i++) pts.push([(i * 211) % 960, 16 + ((i * 89) % 320)]);
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        if (d < 130) stroke(c, `rgba(0,217,255,${0.22 - d / 700})`, 1, [pts[i], pts[j]]);
      }
    for (const [x, y] of pts) glow(c, NEON.cyan, 8, () => {
      c.fillStyle = "#9ff4ff";
      c.beginPath();
      c.arc(x, y, 1.8, 0, Math.PI * 2);
      c.fill();
    });
  });
}

/* Each zone's colours: Home, Office LAN, ISP/WAN, Internet, Data center. */
export const ZONE_LOOK = [
  { name: "Home network (SOHO)", sky: "#0b1a33", floor: "#0b1f2a", line: "#00f5a0", city: "#00f5a0" },
  { name: "Office LAN", sky: "#140f3a", floor: "#150f33", line: "#a970ff", city: "#a970ff" },
  { name: "ISP · WAN link", sky: "#2a1430", floor: "#231225", line: "#ffb84d", city: "#ffb84d" },
  { name: "The Internet", sky: "#06213a", floor: "#071a2c", line: "#00d9ff", city: "#00d9ff" },
  { name: "Data center", sky: "#2a0718", floor: "#1d0712", line: "#ff2d6f", city: "#ff2d6f" },
];

function skyline(c: Ctx, i: number, z: (typeof ZONE_LOOK)[number]) {
  const H = 320;
  const col = z.city;
  const line = (pts: [number, number][], close = false) => glow(c, col, 10, () => stroke(c, alpha(col, 0.75), 1.6, pts, close));
  const win = (x: number, y: number, on: boolean) => {
    c.fillStyle = on ? alpha(col, 0.55) : alpha(col, 0.12);
    c.fillRect(x, y, 7, 5);
  };
  if (i === 0) {
    /* Houses with roofs, a router antenna here and there. */
    for (let k = 0; k < 9; k++) {
      const x = k * 108 + 10, h = 60 + ((k * 23) % 30);
      c.fillStyle = alpha(col, 0.06);
      c.fillRect(x, H - h, 78, h);
      line([[x, H], [x, H - h], [x + 39, H - h - 34], [x + 78, H - h], [x + 78, H]]);
      win(x + 14, H - h + 18, k % 2 === 0);
      win(x + 54, H - h + 18, k % 3 === 0);
      if (k % 3 === 1) line([[x + 60, H - h - 20], [x + 60, H - h - 50]]);
    }
  } else if (i === 1 || i === 4) {
    /* Office towers / server racks: tall boxes full of windows or LEDs. */
    for (let k = 0; k < 11; k++) {
      const x = k * 88 + 4, h = i === 4 ? 250 : 130 + ((k * 61) % 150), w = 66;
      c.fillStyle = alpha(col, 0.07);
      c.fillRect(x, H - h, w, h);
      line([[x, H], [x, H - h], [x + w, H - h], [x + w, H]]);
      for (let r = 0; r < h / 16 - 1; r++) for (let q = 0; q < 4; q++) win(x + 6 + q * 15, H - h + 10 + r * 16, (r * 4 + q + k) % 5 === 0);
    }
  } else if (i === 2) {
    /* Lattice towers with long cables. */
    for (let k = 0; k < 5; k++) {
      const x = k * 200 + 60;
      line([[x - 30, H], [x, H - 230], [x + 30, H]]);
      for (let r = 0; r < 6; r++) line([[x - 25 + r * 4, H - 30 - r * 34], [x + 25 - r * 4, H - 30 - r * 34]]);
      glow(c, col, 12, () => {
        c.fillStyle = col;
        c.beginPath();
        c.arc(x, H - 236, 4, 0, Math.PI * 2);
        c.fill();
      });
    }
    for (let r = 0; r < 3; r++) {
      glow(c, col, 6, () => {
        c.strokeStyle = alpha(col, 0.45);
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(0, H - 200 + r * 16);
        for (let k = 0; k < 5; k++) c.quadraticCurveTo(k * 200 + 160, H - 150 + r * 16, k * 200 + 260, H - 200 + r * 16);
        c.stroke();
      });
    }
  } else {
    /* The internet: a glowing globe and data streams. */
    glow(c, col, 14, () => {
      c.strokeStyle = alpha(col, 0.7);
      c.lineWidth = 1.6;
      for (const gx of [220, 740]) {
        c.beginPath();
        c.arc(gx, H - 140, 110, 0, Math.PI * 2);
        c.stroke();
        for (const rx of [40, 80]) {
          c.beginPath();
          c.ellipse(gx, H - 140, rx, 110, 0, 0, Math.PI * 2);
          c.stroke();
        }
        for (const dy of [-60, 0, 60]) {
          c.beginPath();
          c.moveTo(gx - Math.sqrt(110 * 110 - dy * dy), H - 140 + dy);
          c.lineTo(gx + Math.sqrt(110 * 110 - dy * dy), H - 140 + dy);
          c.stroke();
        }
      }
    });
    for (let k = 0; k < 30; k++) {
      c.fillStyle = alpha(col, 0.5);
      c.fillRect((k * 97) % 960, (k * 53) % 200 + 20, 18, 2);
    }
  }
}
