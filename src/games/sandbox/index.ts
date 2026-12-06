import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";

/* ══════════════════════════════════════════════════════════════
   FOUNDATION TEST SCENE

   Not one of the five games. A plain room with one object per
   question, used by every game until its real scenes ship, so the
   shared flow (session, fullscreen guard, questions, grading, results)
   can be tested through admin Preview. Replaced per game in Phase 5/7.
   ══════════════════════════════════════════════════════════════ */

const C = {
  bg: 0x070d16,
  floor: 0x0a1220,
  grid: 0x1e2c44,
  object: 0x00c9ff,
  player: 0x00f5a0,
  right: 0x00f5a0,
  wrong: 0xffb84d,
};
const SPEED: Record<string, number> = { slow: 150, normal: 210, fast: 270 };
const CELL = 190;
const REACH = 78;

type Obj = {
  anchor: string;
  questionId: number;
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  done: boolean;
};

class SandboxScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Rectangle;
  private pBody!: Phaser.Physics.Arcade.Body;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private objects: Obj[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private nearest: Obj | null = null;
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "sandbox" });
  }

  create() {
    const n = Math.max(1, this.cfg.slots.length);
    const cols = Math.ceil(Math.sqrt(n * 1.5));
    const rows = Math.ceil(n / cols);
    const W = Math.max(900, cols * CELL + 260);
    const H = Math.max(640, rows * CELL + 260);

    this.physics.world.setBounds(0, 0, W, H);
    this.cameras.main.setBackgroundColor(C.bg);
    this.cameras.main.setBounds(0, 0, W, H);

    const g = this.add.graphics();
    g.fillStyle(C.floor, 1).fillRect(0, 0, W, H);
    g.lineStyle(1, C.grid, 0.55);
    for (let x = 0; x <= W; x += 40) g.lineBetween(x, 0, x, H);
    for (let y = 0; y <= H; y += 40) g.lineBetween(0, y, W, y);
    g.lineStyle(3, C.object, 0.35).strokeRect(2, 2, W - 4, H - 4);

    this.add
      .text(24, 20, `${this.cfg.gameName} · foundation test scene`, {
        fontFamily: "monospace",
        fontSize: "13px",
        color: "#5c718f",
      })
      .setDepth(1);

    const solids: Phaser.GameObjects.Rectangle[] = [];
    this.cfg.slots.forEach((slot, i) => {
      const x = 180 + (i % cols) * CELL;
      const y = 200 + Math.floor(i / cols) * CELL;
      const rect = this.add.rectangle(x, y, 60, 60, C.object, 0.9).setStrokeStyle(2, 0xffffff, 0.35);
      this.physics.add.existing(rect, true);
      solids.push(rect);
      const label = this.add
        .text(x, y + 44, slot.label, { fontFamily: "monospace", fontSize: "12px", color: "#8fa7c4", align: "center" })
        .setOrigin(0.5, 0);
      this.tweens.add({ targets: rect, alpha: 0.55, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.objects.push({ anchor: slot.anchor, questionId: slot.questionId, rect, label, done: false });
    });

    this.player = this.add.rectangle(70, 70, 26, 26, C.player).setStrokeStyle(2, 0xffffff, 0.6).setDepth(5);
    this.physics.add.existing(this.player);
    this.pBody = this.player.body as Phaser.Physics.Arcade.Body;
    this.pBody.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, solids);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    this.prompt = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        color: "#070d16",
        backgroundColor: "#00f5a0",
        padding: { x: 7, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(10)
      .setVisible(false);

    this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE") as Record<string, Phaser.Input.Keyboard.Key>;

    for (const d of this.cfg.done) this.markDone(d.anchor, d.correct);

    this.unsubs.push(
      this.bridge.on("mark-done", ({ anchor, correct }) => this.markDone(anchor, correct)),
      this.bridge.on("set-input", ({ enabled }) => this.setInputEnabled(enabled)),
      this.bridge.on("set-ready", ({ ready }) => {
        this.ready = ready;
      })
    );

    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    this.bridge.emit("ready", undefined);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
  }

  private cleanup() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.scale.off("resize", this.onResize, this);
  }

  private setInputEnabled(enabled: boolean) {
    this.inputOn = enabled;
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.enabled = enabled;
    kb.resetKeys(); // no keys stuck "down" after a pause
    if (enabled) kb.enableGlobalCapture();
    else kb.disableGlobalCapture(); // let the question overlay use Space/arrows
    this.pBody?.setVelocity(0, 0);
  }

  private markDone(anchor: string, correct: boolean) {
    const o = this.objects.find((x) => x.anchor === anchor);
    if (!o || o.done) return;
    o.done = true;
    this.tweens.killTweensOf(o.rect);
    o.rect.setAlpha(1).setFillStyle(correct ? C.right : C.wrong, 0.9);
    /* Not colour alone: a mark and a word too. */
    o.label.setText(`${o.label.text}\n${correct ? "✓ correct" : "✗ answered"}`);
  }

  update() {
    if (!this.inputOn) {
      this.pBody.setVelocity(0, 0);
      this.prompt.setVisible(false);
      return;
    }

    const k = this.keys;
    let vx = (k.LEFT.isDown || k.A.isDown ? -1 : 0) + (k.RIGHT.isDown || k.D.isDown ? 1 : 0);
    let vy = (k.UP.isDown || k.W.isDown ? -1 : 0) + (k.DOWN.isDown || k.S.isDown ? 1 : 0);
    vx += this.bridge.input.x;
    vy += this.bridge.input.y;
    const len = Math.hypot(vx, vy);
    const speed = SPEED[String(this.cfg.settings.moveSpeed ?? "normal")] ?? SPEED.normal;
    if (len > 0.05) {
      const scale = Math.min(1, len) / len;
      this.pBody.setVelocity(vx * scale * speed, vy * scale * speed);
    } else {
      this.pBody.setVelocity(0, 0);
    }

    /* Nearest unfinished object within reach. */
    let best: Obj | null = null;
    let bestD = Infinity;
    for (const o of this.objects) {
      if (o.done) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, o.rect.x, o.rect.y);
      if (d < REACH && d < bestD) {
        best = o;
        bestD = d;
      }
    }
    this.nearest = best;

    if (best) {
      this.prompt
        .setText(!this.ready ? "Starting…" : this.cfg.touch ? "Tap Interact" : "Press E to interact")
        .setPosition(best.rect.x, best.rect.y - 40)
        .setVisible(true);
    } else {
      this.prompt.setVisible(false);
    }

    const pressed =
      Phaser.Input.Keyboard.JustDown(k.E) || Phaser.Input.Keyboard.JustDown(k.SPACE) || this.bridge.consumeInteract();
    if (pressed && this.nearest && this.ready) {
      this.bridge.emit("interact", { anchor: this.nearest.anchor, questionId: this.nearest.questionId });
    }
  }
}

export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#070d16",
    banner: false,
    audio: { noAudio: true },
    render: { antialias: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    physics: { default: "arcade", arcade: { debug: false } },
    scene: [new SandboxScene(bridge, cfg)],
  });
