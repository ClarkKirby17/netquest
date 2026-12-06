import * as Phaser from "phaser";

/* ══════════════════════════════════════════════════════════════
   NETWORK EXPLORER PIXEL ART

   Every tile, device and the player are drawn here into canvas
   textures when the game boots: no image files to download, crisp
   at any zoom (pixelArt mode), and coloured with the NetQuest palette.
   ══════════════════════════════════════════════════════════════ */

export const T = 32; // tile size

export const TILE = {
  floor: 0,
  wall: 1,
  desk: 2,
  rack: 3,
  tray: 4,
  carpet: 5,
  door: 6,
  raised: 7,
} as const;
export const TILE_COUNT = 8;

export const DEVICE_FRAMES = ["router", "switch", "server", "pc", "modem", "firewall", "ap", "cable"] as const;
export const DIRS = ["down", "up", "left", "right"] as const;
export const PLAYER = { w: 20, h: 28 };

const P = {
  void: "#070d16",
  deep: "#0a1220",
  surface: "#0f1826",
  raised: "#151f31",
  line: "#1e2c44",
  steel: "#2b3d5c",
  steelHi: "#3d5378",
  signal: "#00f5a0",
  wire: "#00c9ff",
  warn: "#ffb84d",
  alert: "#ff4d6d",
  text: "#e8f4ff",
};

type Ctx = CanvasRenderingContext2D;

function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

/* ─────────────────────────── tiles ─────────────────────────── */

function floorTile(c: Ctx, ox: number, base: string, line: string) {
  rect(c, ox, 0, T, T, base);
  rect(c, ox, 0, T, 1, line);
  rect(c, ox, 0, 1, T, line);
  rect(c, ox + 9, 11, 1, 1, line);
  rect(c, ox + 22, 25, 1, 1, line);
}

function drawTiles(c: Ctx) {
  // 0 floor: lab tiles
  floorTile(c, TILE.floor * T, "#16213a", "#1c2a46");

  // 1 wall: dark block with a lit top edge
  let o = TILE.wall * T;
  rect(c, o, 0, T, T, P.deep);
  rect(c, o, 0, T, 5, "#26344f");
  rect(c, o, 5, T, 2, "#1a263c");
  rect(c, o, T - 3, T, 3, "#05090f");
  for (let x = 0; x < T; x += 8) rect(c, o + x, 10, 1, T - 13, "#0e1729");

  // 2 desk
  o = TILE.desk * T;
  floorTile(c, o, "#16213a", "#1c2a46");
  rect(c, o + 1, 6, T - 2, 20, "#2a3a55");
  rect(c, o + 1, 6, T - 2, 3, P.steelHi);
  rect(c, o + 1, 26, T - 2, 2, "#0b1220");

  // 3 rack cabinet
  o = TILE.rack * T;
  rect(c, o, 0, T, T, "#0b111b");
  rect(c, o + 2, 1, T - 4, T - 3, "#111a29");
  rect(c, o + 2, 1, T - 4, 2, P.steel);
  for (let y = 6; y < T - 4; y += 5) {
    rect(c, o + 5, y, T - 10, 3, "#1a263c");
    rect(c, o + T - 9, y + 1, 2, 1, y % 10 === 1 ? P.signal : P.wire);
  }

  // 4 cable tray
  o = TILE.tray * T;
  floorTile(c, o, "#16213a", "#1c2a46");
  rect(c, o + 10, 0, 12, T, "#1b2840");
  rect(c, o + 10, 0, 1, T, P.steel);
  rect(c, o + 21, 0, 1, T, P.steel);
  rect(c, o + 13, 0, 2, T, "#0f6c85");
  rect(c, o + 17, 0, 2, T, "#0c7a5a");

  // 5 carpet
  o = TILE.carpet * T;
  rect(c, o, 0, T, T, "#141f36");
  for (let y = 0; y < T; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < T; x += 4) rect(c, o + x, y, 1, 1, "#18263f");

  // 6 doorway
  o = TILE.door * T;
  floorTile(c, o, "#16213a", "#1c2a46");
  rect(c, o + 2, 14, T - 4, 4, "rgba(255,184,77,.55)");

  // 7 raised floor (data center): perforated panels
  o = TILE.raised * T;
  rect(c, o, 0, T, T, "#18223a");
  rect(c, o, 0, T, 1, "#24324f");
  rect(c, o, 0, 1, T, "#24324f");
  for (let y = 6; y < T; y += 6) for (let x = 6; x < T; x += 6) rect(c, o + x, y, 2, 2, "#101828");
}

/* ─────────────────────────── devices ─────────────────────────── */

function leds(c: Ctx, x: number, y: number, n: number, gap = 3) {
  const colors = [P.signal, P.wire, P.signal, P.warn];
  for (let i = 0; i < n; i++) rect(c, x + i * gap, y, 2, 2, colors[i % colors.length]);
}

const DRAW_DEVICE: Record<(typeof DEVICE_FRAMES)[number], (c: Ctx, o: number) => void> = {
  router(c, o) {
    rect(c, o + 8, 3, 2, 12, P.steelHi); // antennas
    rect(c, o + 22, 3, 2, 12, P.steelHi);
    rect(c, o + 7, 2, 4, 2, P.wire);
    rect(c, o + 21, 2, 4, 2, P.wire);
    rect(c, o + 3, 14, 26, 12, P.steel);
    rect(c, o + 3, 14, 26, 3, P.steelHi);
    rect(c, o + 3, 26, 26, 2, "#0b1220");
    leds(c, o + 7, 20, 5, 4);
  },
  switch(c, o) {
    rect(c, o + 1, 15, 30, 10, "#22324c");
    rect(c, o + 1, 15, 30, 2, P.steelHi);
    for (let i = 0; i < 6; i++) {
      rect(c, o + 4 + i * 4, 19, 3, 3, "#070d16");
      rect(c, o + 4 + i * 4, 18, 1, 1, i % 2 ? P.wire : P.signal);
    }
    rect(c, o + 1, 25, 30, 2, "#0b1220");
  },
  server(c, o) {
    rect(c, o + 7, 2, 18, 28, "#1b2840");
    rect(c, o + 7, 2, 18, 2, P.steelHi);
    for (let y = 6; y < 28; y += 4) {
      rect(c, o + 9, y, 14, 2, "#24344f");
      rect(c, o + 20, y, 2, 1, y % 8 === 2 ? P.signal : P.wire);
    }
    rect(c, o + 7, 29, 18, 2, "#05090f");
  },
  pc(c, o) {
    rect(c, o + 5, 3, 22, 15, P.steel);
    rect(c, o + 7, 5, 18, 11, "#0c2c44");
    rect(c, o + 9, 7, 9, 1, P.wire);
    rect(c, o + 9, 10, 12, 1, P.signal);
    rect(c, o + 9, 13, 6, 1, P.wire);
    rect(c, o + 14, 18, 4, 4, P.steelHi);
    rect(c, o + 10, 22, 12, 2, P.steel);
    rect(c, o + 5, 25, 22, 4, "#26344f");
    for (let x = 7; x < 26; x += 3) rect(c, o + x, 26, 2, 1, "#3b4d6b");
  },
  modem(c, o) {
    rect(c, o + 20, 6, 2, 10, P.steelHi);
    rect(c, o + 19, 5, 4, 2, P.wire);
    rect(c, o + 7, 15, 18, 12, P.steel);
    rect(c, o + 7, 15, 18, 3, P.steelHi);
    leds(c, o + 10, 21, 4, 3);
    rect(c, o + 7, 27, 18, 2, "#0b1220");
  },
  firewall(c, o) {
    rect(c, o + 3, 6, 26, 22, "#5a1b28");
    for (let row = 0; row < 5; row++) {
      const y = 7 + row * 4;
      const shift = row % 2 ? 4 : 0;
      for (let x = -4 + shift; x < 26; x += 8) {
        const bx = Math.max(0, x);
        const bw = Math.min(7, 26 - bx, x + 7 - bx);
        if (bw > 0) rect(c, o + 3 + bx, y, bw, 3, row % 2 ? "#a83246" : "#c23b52");
      }
    }
    rect(c, o + 3, 28, 26, 2, "#2a0b12");
    rect(c, o + 13, 1, 6, 4, P.warn); // small flame cap
    rect(c, o + 15, 0, 2, 2, "#ffe1a8");
  },
  ap(c, o) {
    c.strokeStyle = P.wire;
    c.lineWidth = 1;
    for (const r of [5, 9, 13]) {
      c.beginPath();
      c.arc(o + 16, 18, r, Math.PI * 1.2, Math.PI * 1.8);
      c.stroke();
    }
    c.fillStyle = "#c8d6e8";
    c.beginPath();
    c.ellipse(o + 16, 22, 11, 5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#8ea3bf";
    c.beginPath();
    c.ellipse(o + 16, 24, 11, 3, 0, 0, Math.PI);
    c.fill();
    rect(c, o + 15, 21, 3, 2, P.wire);
  },
  cable(c, o) {
    rect(c, o + 2, 6, 28, 12, "#1b2840");
    rect(c, o + 2, 6, 28, 2, P.steelHi);
    const cols = [P.wire, P.signal, P.warn, P.alert, "#a78bfa", P.wire];
    for (let i = 0; i < 6; i++) {
      rect(c, o + 4 + i * 4, 11, 3, 3, "#070d16");
      rect(c, o + 5 + i * 4, 14, 1, 10 + (i % 3) * 3, cols[i]);
    }
    rect(c, o + 2, 18, 28, 1, "#0b1220");
  },
};

/* ─────────────────────────── player ─────────────────────────── */

function drawPlayer(c: Ctx, ox: number, dir: (typeof DIRS)[number], frame: number) {
  const skin = "#f1c7a0";
  const hair = "#2a1d14";
  const shirt = "#00c08a";
  const shirtHi = "#2fe0aa";
  const pants = "#22324c";
  const shoe = "#0a1220";
  const step = frame === 0 ? 0 : frame === 1 ? 1 : -1;

  // shadow
  c.fillStyle = "rgba(0,0,0,.35)";
  c.beginPath();
  c.ellipse(ox + 10, 26, 7, 2.5, 0, 0, Math.PI * 2);
  c.fill();

  // legs
  if (dir === "left" || dir === "right") {
    rect(c, ox + 7 + step, 19, 3, 6, pants);
    rect(c, ox + 10 - step, 19, 3, 6, pants);
    rect(c, ox + 6 + step + (dir === "right" ? 1 : 0), 25, 4, 2, shoe);
    rect(c, ox + 9 - step + (dir === "right" ? 1 : 0), 25, 4, 2, shoe);
  } else {
    rect(c, ox + 6, 19 + (step > 0 ? -1 : 0), 3, 6, pants);
    rect(c, ox + 11, 19 + (step < 0 ? -1 : 0), 3, 6, pants);
    rect(c, ox + 6, 25 + (step > 0 ? -1 : 0), 3, 2, shoe);
    rect(c, ox + 11, 25 + (step < 0 ? -1 : 0), 3, 2, shoe);
  }

  // body
  rect(c, ox + 5, 11, 10, 9, shirt);
  rect(c, ox + 5, 11, 10, 2, shirtHi);
  // arms swing
  const swing = dir === "up" || dir === "down" ? step : 0;
  rect(c, ox + 3, 12 + swing, 2, 6, shirt);
  rect(c, ox + 15, 12 - swing, 2, 6, shirt);
  rect(c, ox + 3, 18 + swing, 2, 2, skin);
  rect(c, ox + 15, 18 - swing, 2, 2, skin);
  // lanyard badge (front only)
  if (dir === "down") rect(c, ox + 9, 14, 2, 3, P.wire);

  // head
  rect(c, ox + 5, 2, 10, 9, skin);
  if (dir === "up") {
    rect(c, ox + 5, 1, 10, 9, hair);
  } else {
    rect(c, ox + 5, 1, 10, 3, hair);
    if (dir === "down") {
      rect(c, ox + 4, 2, 1, 5, hair);
      rect(c, ox + 15, 2, 1, 5, hair);
      rect(c, ox + 7, 6, 2, 2, "#10151d");
      rect(c, ox + 11, 6, 2, 2, "#10151d");
    } else if (dir === "left") {
      rect(c, ox + 12, 2, 4, 6, hair);
      rect(c, ox + 6, 6, 2, 2, "#10151d");
    } else {
      rect(c, ox + 4, 2, 4, 6, hair);
      rect(c, ox + 12, 6, 2, 2, "#10151d");
    }
  }
}

/** Create every texture once per game. Safe to call again (skips existing). */
export function makeTextures(scene: Phaser.Scene) {
  const tex = scene.textures;

  if (!tex.exists("nx-tiles")) {
    const t = tex.createCanvas("nx-tiles", T * TILE_COUNT, T)!;
    drawTiles(t.getContext());
    t.refresh();
  }

  if (!tex.exists("nx-devices")) {
    const t = tex.createCanvas("nx-devices", T * DEVICE_FRAMES.length, T)!;
    const c = t.getContext();
    DEVICE_FRAMES.forEach((name, i) => {
      DRAW_DEVICE[name](c, i * T);
      t.add(name, 0, i * T, 0, T, T);
    });
    t.refresh();
  }

  if (!tex.exists("nx-player")) {
    const t = tex.createCanvas("nx-player", PLAYER.w * 3 * DIRS.length, PLAYER.h)!;
    const c = t.getContext();
    DIRS.forEach((dir, d) => {
      for (let f = 0; f < 3; f++) {
        const ox = (d * 3 + f) * PLAYER.w;
        drawPlayer(c, ox, dir, f);
        t.add(`${dir}-${f}`, 0, ox, 0, PLAYER.w, PLAYER.h);
      }
    });
    t.refresh();
  }

  if (!tex.exists("nx-spark")) {
    const t = tex.createCanvas("nx-spark", 4, 4)!;
    rect(t.getContext(), 0, 0, 4, 4, "#ffffff");
    t.refresh();
  }

  if (!tex.exists("nx-glow")) {
    const t = tex.createCanvas("nx-glow", 64, 64)!;
    const c = t.getContext();
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(0,201,255,.55)");
    g.addColorStop(1, "rgba(0,201,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    t.refresh();
  }
}
