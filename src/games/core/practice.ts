import * as Phaser from "phaser";

/* ══════════════════════════════════════════════════════════════
   PRACTICE ROUND (shared by the module games)

   A first run starts with one sample task that is never graded or
   logged. Each step dims the screen except a spotlight on the thing to
   use (with a pulsing gold frame), and a large panel beside it says
   what to do. Each step finishes itself when the player has done it
   (its `done` check). "Skip practice" ends it at any time. The scene
   owns the sample task: it builds it in its own setup, keeps its log
   quiet while `practice.active`, and starts the real run in `onFinish`.

   The spotlight is a step's `focus` rectangle (world coordinates), or,
   for older steps, a box around its `at` point sized by the `spot`
   option. A step with neither has no dimming (free movement steps).
   Clicks always go through the dim to the game underneath.
   ══════════════════════════════════════════════════════════════ */

export type Rect = { x: number; y: number; w: number; h: number };

export type PracticeStep = {
  /** What to do, in plain words. */
  text: string;
  /** The spotlight: the thing to use, in world coordinates. */
  focus?: () => Rect | null;
  /** Older form: a point just above the thing to use (see the `spot` option). */
  at?: () => { x: number; y: number } | null;
  /** True once the player has done it. */
  done: () => boolean;
  /** Called when the step starts. */
  enter?: () => void;
  /** Pin the panel here for this step (world coordinates) instead of beside the spotlight. */
  panel?: () => { x: number; y: number; w: number } | null;
};

type Opts = {
  depth?: number;
  doneText?: string;
  /** World-space box for the panel when a step has no spotlight (default: the top of the view). */
  box?: () => { x: number; y: number; w: number } | null;
  /** How an `at` point becomes a spotlight: the box size and how far below the point its centre is (world units). */
  spot?: { w: number; h: number; dy: number };
  /** How dark the dim is (0–1). */
  dim?: number;
};

export class Practice {
  active = true;
  private i = 0;
  private root: Phaser.GameObjects.Container;
  private shade: Phaser.GameObjects.Graphics;
  private panel: Phaser.GameObjects.Graphics;
  private head: Phaser.GameObjects.Text;
  private body: Phaser.GameObjects.Text;
  private skip: Phaser.GameObjects.Text;
  private ending = false;

  constructor(
    private scene: Phaser.Scene,
    private steps: PracticeStep[],
    private onFinish: () => void,
    private opts: Opts = {},
  ) {
    const depth = opts.depth ?? 9000;
    this.shade = scene.add.graphics().setDepth(depth - 1);
    this.root = scene.add.container(0, 0).setDepth(depth);
    this.panel = scene.add.graphics();
    const f = { fontFamily: "Inter, sans-serif" };
    this.head = scene.add.text(0, 0, "", { ...f, fontSize: "14px", fontStyle: "900", color: "#ffd23d" }).setResolution(2);
    this.body = scene.add.text(0, 0, "", { ...f, fontSize: "19px", fontStyle: "700", color: "#ffffff", wordWrap: { width: 700 }, lineSpacing: 6 }).setResolution(2);
    this.skip = scene.add.text(0, 0, "Skip practice ▶", { ...f, fontSize: "14px", fontStyle: "900", color: "#ffd23d", backgroundColor: "#1a2236", padding: { x: 10, y: 6 } })
      .setResolution(2)
      .setInteractive({ useHandCursor: true });
    this.skip.on("pointerdown", () => this.finish(true));
    this.root.add([this.panel, this.head, this.body, this.skip]);
    this.steps[0]?.enter?.();
    this.draw();
  }

  /** Call every frame from the scene's update. */
  update() {
    if (!this.active) return;
    const step = this.steps[this.i];
    if (!this.ending && step && step.done()) {
      this.i++;
      if (this.i >= this.steps.length) {
        this.ending = true;
        this.scene.time.delayedCall(2600, () => this.finish(false));
      } else this.steps[this.i].enter?.();
    }
    this.draw();
  }

  /** The step the player is on (0-based). */
  get step() {
    return this.i;
  }

  private spotlight(step: PracticeStep | undefined): Rect | null {
    if (!step) return null;
    const f = step.focus?.();
    if (f) return f;
    const at = step.at?.();
    if (!at) return null;
    const sp = this.opts.spot ?? { w: 130, h: 120, dy: 50 };
    return { x: at.x - sp.w / 2, y: at.y + sp.dy - sp.h / 2, w: sp.w, h: sp.h };
  }

  private draw() {
    const cam = this.scene.cameras.main;
    const v = cam.worldView;
    const z = cam.zoom || 1;
    const s = 1 / z;
    const doneNow = this.i >= this.steps.length;
    const step = doneNow ? undefined : this.steps[this.i];
    const hole = this.spotlight(step);

    /* The dim, with a hole over the spotlight. */
    this.shade.clear();
    if (hole) {
      const pad = 8 * s;
      const hx = hole.x - pad;
      const hy = hole.y - pad;
      const hw = hole.w + pad * 2;
      const hh = hole.h + pad * 2;
      const L = v.x - 50;
      const T = v.y - 50;
      const R = v.right + 50;
      const B = v.bottom + 50;
      this.shade.fillStyle(0x000000, this.opts.dim ?? 0.66);
      this.shade.fillRect(L, T, R - L, Math.max(0, hy - T));
      this.shade.fillRect(L, hy + hh, R - L, Math.max(0, B - hy - hh));
      this.shade.fillRect(L, hy, Math.max(0, hx - L), hh);
      this.shade.fillRect(hx + hw, hy, Math.max(0, R - hx - hw), hh);
      const pulse = 0.55 + 0.45 * Math.sin(this.scene.time.now / 180);
      this.shade.lineStyle(4 * s, 0xffd23d, pulse).strokeRoundedRect(hx, hy, hw, hh, 10 * s);
      this.shade.lineStyle(10 * s, 0xffd23d, pulse * 0.25).strokeRoundedRect(hx - 4 * s, hy - 4 * s, hw + 8 * s, hh + 8 * s, 14 * s);
    }

    /* The panel: beside the spotlight (the side with more room), else the box or the top of the view. */
    const w = Math.min(v.width - 40 * s, 760 * s);
    this.head.setText(doneNow ? "PRACTICE DONE" : `PRACTICE · NOT GRADED · STEP ${this.i + 1} OF ${this.steps.length}`).setScale(s);
    this.body
      .setText(doneNow ? this.opts.doneText ?? "Nice. The real run starts now, and from here it's graded." : step!.text)
      .setScale(s);
    const pinned = step?.panel?.() ?? null;
    const box = pinned ?? (hole ? null : this.opts.box?.() ?? null);
    const pw = box ? Math.max(box.w, Math.min(w, 520 * s)) : w;
    this.body.setWordWrapWidth((pw - 36 * s) / s);
    const h = 52 * s + this.body.height * s + 18 * s;
    let x0: number;
    let top: number;
    if (hole && !pinned) {
      x0 = Phaser.Math.Clamp(hole.x + hole.w / 2 - pw / 2, v.x + 12 * s, v.right - pw - 12 * s);
      const above = hole.y - v.y;
      const below = v.bottom - (hole.y + hole.h);
      top = above >= below ? hole.y - 24 * s - h : hole.y + hole.h + 24 * s;
      top = Phaser.Math.Clamp(top, v.y + 8 * s, v.bottom - h - 8 * s);
    } else if (box) {
      x0 = Phaser.Math.Clamp(box.x, v.x + 8 * s, v.right - pw - 8 * s);
      top = Phaser.Math.Clamp(box.y, v.y + 8 * s, v.bottom - h - 8 * s);
    } else {
      x0 = v.centerX - pw / 2;
      top = v.y + Math.min(96, cam.height * 0.12) / z + 6 * s;
    }
    this.head.setPosition(x0 + 18 * s, top + 14 * s);
    this.skip.setScale(s).setPosition(x0 + pw - this.skip.width * s - 12 * s, top + 8 * s).setVisible(!doneNow);
    this.body.setPosition(x0 + 18 * s, top + 44 * s);
    this.panel.clear().fillStyle(0x070b18, 0.97).fillRoundedRect(x0, top, pw, h, 14 * s).lineStyle(3 * s, 0xffd23d, 0.95).strokeRoundedRect(x0, top, pw, h, 14 * s);
  }

  finish(skipped: boolean) {
    if (!this.active) return;
    this.active = false;
    this.root.destroy();
    this.shade.destroy();
    this.onFinish();
    void skipped;
  }
}
