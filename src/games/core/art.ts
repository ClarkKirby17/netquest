import * as Phaser from "phaser";

/* ══════════════════════════════════════════════════════════════
   SHARED PIXEL-ART HELPERS

   Small drawing tools the games share: canvas textures with named
   frames, the NetQuest palette, sparks and glows, a top-down
   character in any colours, and a seeded random generator so a level
   looks the same every time the same assessment is played.
   ══════════════════════════════════════════════════════════════ */

export type Ctx = CanvasRenderingContext2D;

export const PAL = {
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
  muted: "#8fa7c4",
};

export const HEX = {
  signal: 0x00f5a0,
  wire: 0x00c9ff,
  warn: 0xffb84d,
  alert: 0xff4d6d,
  white: 0xffffff,
};

export function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

/**
 * Create a canvas texture once. `frames` names regions of it
 * (for sprite sheets); without frames the whole canvas is one image.
 */
export function canvasTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (c: Ctx) => void,
  frames?: { name: string; x: number; y: number; w: number; h: number }[]
) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h)!;
  draw(t.getContext());
  for (const f of frames ?? []) t.add(f.name, 0, f.x, f.y, f.w, f.h);
  t.refresh();
}

export function makeCommon(scene: Phaser.Scene) {
  canvasTexture(scene, "fx-spark", 4, 4, (c) => rect(c, 0, 0, 4, 4, "#ffffff"));
  canvasTexture(scene, "fx-glow", 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255,255,255,.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}

/** A burst of sparks, then cleanup. */
export function burst(scene: Phaser.Scene, x: number, y: number, tint: number, count = 18) {
  const p = scene.add.particles(x, y, "fx-spark", {
    speed: { min: 40, max: 160 },
    lifespan: 550,
    scale: { start: 1, end: 0 },
    tint,
    emitting: false,
  });
  p.setDepth(9100);
  p.explode(count);
  scene.time.delayedCall(800, () => p.destroy());
}

/** Floating "?" / "✓" / "✗" marker used by every game. */
export function marker(scene: Phaser.Scene, x: number, y: number) {
  return scene.add
    .text(x, y, "?", {
      fontFamily: "monospace",
      fontSize: "14px",
      fontStyle: "bold",
      color: "#070d16",
      backgroundColor: PAL.wire,
      padding: { x: 5, y: 1 },
    })
    .setOrigin(0.5)
    .setDepth(9000)
    .setResolution(3);
}

export function setMarkerDone(m: Phaser.GameObjects.Text, correct: boolean) {
  m.scene.tweens.killTweensOf(m);
  m.setText(correct ? "✓" : "✗").setBackgroundColor(correct ? PAL.signal : PAL.warn);
}

/** Prompt label ("Press E to …"). */
export function promptText(scene: Phaser.Scene) {
  return scene.add
    .text(0, 0, "", {
      fontFamily: "monospace",
      fontSize: "10px",
      color: "#070d16",
      backgroundColor: PAL.signal,
      padding: { x: 5, y: 3 },
    })
    .setOrigin(0.5, 1)
    .setDepth(9500)
    .setResolution(3)
    .setVisible(false);
}

/** Same layout every time for the same set of questions. */
export function seededRng(slots: { questionId: number }[], salt: string) {
  const seed = `${salt}:${slots.map((s) => s.questionId).join(",")}`;
  return new Phaser.Math.RandomDataGenerator([seed]);
}

/* ─────────────────────── top-down character ─────────────────────── */

export type CharPalette = { skin: string; hair: string; shirt: string; shirtHi: string; pants: string; shoe: string; accent: string };
export const CHAR_W = 20;
export const CHAR_H = 28;
export const DIRS4 = ["down", "up", "left", "right"] as const;

function drawChar(c: Ctx, ox: number, dir: (typeof DIRS4)[number], frame: number, p: CharPalette) {
  const step = frame === 0 ? 0 : frame === 1 ? 1 : -1;
  c.fillStyle = "rgba(0,0,0,.35)";
  c.beginPath();
  c.ellipse(ox + 10, 26, 7, 2.5, 0, 0, Math.PI * 2);
  c.fill();

  if (dir === "left" || dir === "right") {
    rect(c, ox + 7 + step, 19, 3, 6, p.pants);
    rect(c, ox + 10 - step, 19, 3, 6, p.pants);
    rect(c, ox + 6 + step, 25, 4, 2, p.shoe);
    rect(c, ox + 9 - step, 25, 4, 2, p.shoe);
  } else {
    rect(c, ox + 6, 19 + (step > 0 ? -1 : 0), 3, 6, p.pants);
    rect(c, ox + 11, 19 + (step < 0 ? -1 : 0), 3, 6, p.pants);
    rect(c, ox + 6, 25 + (step > 0 ? -1 : 0), 3, 2, p.shoe);
    rect(c, ox + 11, 25 + (step < 0 ? -1 : 0), 3, 2, p.shoe);
  }
  rect(c, ox + 5, 11, 10, 9, p.shirt);
  rect(c, ox + 5, 11, 10, 2, p.shirtHi);
  const swing = dir === "up" || dir === "down" ? step : 0;
  rect(c, ox + 3, 12 + swing, 2, 6, p.shirt);
  rect(c, ox + 15, 12 - swing, 2, 6, p.shirt);
  rect(c, ox + 3, 18 + swing, 2, 2, p.skin);
  rect(c, ox + 15, 18 - swing, 2, 2, p.skin);
  if (dir === "down") rect(c, ox + 9, 14, 2, 3, p.accent);

  rect(c, ox + 5, 2, 10, 9, p.skin);
  if (dir === "up") rect(c, ox + 5, 1, 10, 9, p.hair);
  else {
    rect(c, ox + 5, 1, 10, 3, p.hair);
    if (dir === "down") {
      rect(c, ox + 4, 2, 1, 5, p.hair);
      rect(c, ox + 15, 2, 1, 5, p.hair);
      rect(c, ox + 7, 6, 2, 2, "#10151d");
      rect(c, ox + 11, 6, 2, 2, "#10151d");
    } else if (dir === "left") {
      rect(c, ox + 12, 2, 4, 6, p.hair);
      rect(c, ox + 6, 6, 2, 2, "#10151d");
    } else {
      rect(c, ox + 4, 2, 4, 6, p.hair);
      rect(c, ox + 12, 6, 2, 2, "#10151d");
    }
  }
}

/** A 4-direction walking character sheet + walk animations "<key>-walk-<dir>". */
export function makeCharacter(scene: Phaser.Scene, key: string, p: CharPalette) {
  canvasTexture(
    scene,
    key,
    CHAR_W * 3 * DIRS4.length,
    CHAR_H,
    (c) =>
      DIRS4.forEach((dir, d) => {
        for (let f = 0; f < 3; f++) drawChar(c, (d * 3 + f) * CHAR_W, dir, f, p);
      }),
    DIRS4.flatMap((dir, d) =>
      [0, 1, 2].map((f) => ({ name: `${dir}-${f}`, x: (d * 3 + f) * CHAR_W, y: 0, w: CHAR_W, h: CHAR_H }))
    )
  );
  for (const dir of DIRS4) {
    const anim = `${key}-walk-${dir}`;
    if (scene.anims.exists(anim)) continue;
    scene.anims.create({
      key: anim,
      frames: [1, 0, 2, 0].map((f) => ({ key, frame: `${dir}-${f}` })),
      frameRate: 8,
      repeat: -1,
    });
  }
}
