import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX, marker, setMarkerDone } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   PACKET RUN: THE WIRE

   An endless runner in the spirit of the offline dinosaur game. The
   packet runs right on its own and keeps speeding up. Jump (Up / W /
   Space; hold for a higher jump) over towers of crashed packets, duck
   (Down / S) under the drones that fly in at head height, and read the
   broadcast storms: duck the middle ones, jump the low ones, run under
   the high ones. Hitting anything slows the packet for a moment and
   costs a heart in arcade runs.

   The run doesn't stop for questions. Every minute or so of play (the
   pacing setting) a router appears ahead. At the router the packet
   runs in place while lettered packets come along the wire at jump
   height: jump to grab the right answer. The pick goes to the server,
   which grades it. A right answer gives a few seconds of shield.
   After the last question: a 20-second final sprint, then the run ends.
   ══════════════════════════════════════════════════════════════ */

const GROUND = 300; // y of the wire's top
const WORLD_H = 380;
const START_X = 140;
const GRAVITY = 1900;
const JUMP_V = -700;
const SHORT_HOP_V = -430; // releasing jump early cuts the rise to this
const PLAYER_W = 26;

type StormLevel = "low" | "duck" | "high";
type Token = { choiceId: number; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; x: number; alive: boolean };
const TOKEN_Y = GROUND - 78; // centre: only a jump reaches it
const TOKEN_GAP = 190;

type Obstacle = {
  kind: "block" | "storm" | "drone";
  x: number;
  w: number;
  top: number;
  bottom: number;
  img: Phaser.GameObjects.Image;
  label?: Phaser.GameObjects.Text;
  drift?: number; // px a storm may still fly toward the packet
  fly?: number; // drones: px/s toward the packet
};
/* Tower sizes: [texture, width, height]. */
const TOWERS = {
  s: ["pr-block-s", 20, 36],
  m: ["pr-block-m", 24, 48],
  l: ["pr-block-l", 30, 60],
} as const;
/* Storm heights: y of the storm's top edge (it is 22 px tall). */
const STORM_TOP: Record<StormLevel, number> = { low: GROUND - 24, duck: GROUND - 40, high: GROUND - 72 };
const HINT: Record<string, string> = { block: "JUMP ↑", low: "JUMP ↑", duck: "DUCK ↓", high: "RUN UNDER", drone: "DUCK ↓" };
/* Drones fly at head height: standing hits them, ducking slips under. */
const DRONE_TOP = GROUND - 36;
const DRONE_H = 18;

type Router = { anchor: string; x: number; gate: Phaser.GameObjects.Image; post: Phaser.GameObjects.Image; marker: Phaser.GameObjects.Text; done: boolean; askedAt: number };

const DIFF = {
  easy: { speed: 210, gap: [380, 620], cluster: 2, towers: "sm", storms: ["duck"], drones: 0.25 },
  medium: { speed: 240, gap: [320, 520], cluster: 3, towers: "sml", storms: ["duck", "low"], drones: 0.3 },
  hard: { speed: 270, gap: [270, 450], cluster: 3, towers: "sml", storms: ["duck", "low", "high"], drones: 0.35 },
} as const;

export class RunScene extends BaseAssessmentScene {
  private packet!: Phaser.GameObjects.Image;
  private x = START_X;
  private y = GROUND; // feet
  private vy = 0;
  private ducking = false;
  private slowUntil = 0;
  private safeUntil = 0;
  private shieldUntil = 0;
  private obstacles: Obstacle[] = [];
  private routers: Router[] = [];
  private genX = START_X + 520; // where the next obstacle goes
  private baseSpeed = 230;
  private runSec = 0;
  private hintUntil = 0;
  private hinted = new Set<string>();
  private touchJumpArmed = true;
  private bg!: Phaser.GameObjects.TileSprite;
  private wire!: Phaser.GameObjects.TileSprite;
  private tokens: Token[] = [];
  private treadmill = 0; // how far the packet has "run in place" at a router
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;
  private hudAt = 0;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("pr-run", bridge, cfg);
  }

  create() {
    this.timed = true;
    this.diff = DIFF[this.difficulty];
    this.baseSpeed = this.speedFor(this.diff.speed);

    /* ── backdrop: a faint grid that drifts slower than the wire ── */
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x050b14).fillRect(0, 0, 64, 64);
    g.lineStyle(1, 0x0f1d33).strokeRect(0, 0, 64, 64);
    g.fillStyle(0x12233d).fillRect(30, 30, 3, 3);
    g.generateTexture("pr-grid", 64, 64);
    g.destroy();
    this.bg = this.add.tileSprite(0, 0, 4000, WORLD_H, "pr-grid").setOrigin(0).setScrollFactor(0).setDepth(-10);
    /* the wire and the ground under it follow the camera sideways (endless) */
    this.wire = this.add.tileSprite(-2000, GROUND, 8000, 20, "pr-wire").setOrigin(0).setScrollFactor(0, 1).setDepth(1);
    this.add.rectangle(-2000, GROUND + 20, 8000, WORLD_H - GROUND - 20, 0x070d16).setOrigin(0).setScrollFactor(0, 1).setDepth(1);

    /* ── the packet ── */
    this.packet = this.add.image(this.x, this.y, "pr-packet", "run").setOrigin(0, 1).setDepth(10);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    this.fillAhead();
    this.hintUntil = this.time.now + 5000;
    this.setStatus("Jump: Up / W / Space (hold = higher). Duck: Down / S");
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(this.scale.height / WORLD_H, 1, 4));
    this.follow();
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  /* Keep the packet about a quarter of the way across the screen. */
  private follow() {
    const cam = this.cameras.main;
    const viewW = cam.width / cam.zoom;
    cam.centerOn(this.x + viewW * 0.22, WORLD_H / 2);
  }

  private updateHud() {
    if (this.time.now < this.hintUntil) return;
    const n = this.questionOrder.length;
    const auto = this.autoOpenIn;
    const q = this.allAnswered
      ? "final sprint!"
      : this.routers.some((r) => !r.done)
        ? `router ahead${auto !== null ? ` (${auto}s)` : ""}`
        : `next router in ${this.secondsToQuestion}s`;
    this.setStatus(`${Math.round(this.x / 40)} m · questions ${this.answeredCount}/${n} · ${q} · threat ${Math.floor(this.threat)}`);
    this.setProgress(n ? this.answeredCount / n : 1, "Questions");
  }

  protected onThreatUp(level: number) {
    if (level < 2) return;
    this.hintUntil = this.time.now + 1800;
    this.setStatus(`Threat level ${level}: faster, more in the way`);
  }

  protected onAllAnswered() {
    this.hintUntil = this.time.now + 2500;
    this.setStatus("All routers done! Final sprint: 20 seconds");
  }

  /* ─────────────── the track (generated ahead, endless) ─────────────── */

  private hint(key: string, x: number, y: number) {
    if (this.hinted.has(key)) return undefined;
    this.hinted.add(key);
    return this.add
      .text(x, y, HINT[key], { fontFamily: "monospace", fontSize: "11px", color: key === "block" ? "#ff8aa0" : "#ffd9a0" })
      .setOrigin(0.5, 1)
      .setResolution(3)
      .setDepth(6);
  }

  private addStorm(x: number, level: StormLevel, drift: number) {
    const top = STORM_TOP[level];
    const img = this.add.image(x, top, "pr-storm", "a").setOrigin(0).setDepth(3);
    this.obstacles.push({ kind: "storm", x, w: 48, top, bottom: top + 22, img, label: this.hint(level, x + 24, top - 4), drift });
  }

  private addDrone(x: number, high: boolean) {
    const top = high ? STORM_TOP.high : DRONE_TOP;
    const img = this.add.image(x, top, "pr-drone", "a").setOrigin(0).setDepth(4);
    this.obstacles.push({ kind: "drone", x, w: 30, top, bottom: top + DRONE_H, img, label: high ? undefined : this.hint("drone", x + 15, top - 4), fly: 60 + this.threat * 10 + Math.random() * 40 });
  }

  private addTowers(x: number, size: keyof typeof TOWERS, count: number) {
    let tallest = 0;
    const left = x;
    let label: Phaser.GameObjects.Text | undefined;
    for (let j = 0; j < count; j++) {
      const [key, w, h] = TOWERS[size];
      const img = this.add.image(x, GROUND, key).setOrigin(0, 1).setDepth(3);
      this.obstacles.push({ kind: "block", x, w, top: GROUND - h, bottom: GROUND, img });
      tallest = Math.max(tallest, h);
      x += w + 2;
    }
    label = this.hint("block", (left + x) / 2, GROUND - tallest - 6);
    if (label) this.obstacles[this.obstacles.length - 1].label = label;
    return x - left;
  }

  /** Keep the stretch just out of view filled with obstacles. */
  private fillAhead() {
    const th = this.threat;
    while (this.genX < this.x + 1100) {
      const x = this.genX;
      const router = this.routers.find((r) => !r.done && x > r.x - 300 && x < r.x + 220);
      if (router) {
        this.genX = router.x + 240;
        continue;
      }
      const r = Math.random();
      let w = 48;
      if (r < this.diff.drones + th * 0.02) {
        this.addDrone(x, th >= 3 && Math.random() < 0.25);
        w = 30;
      } else if (r < this.diff.drones + 0.25 + th * 0.02) {
        const levels: StormLevel[] = th >= 5 ? ["duck", "low", "high"] : th >= 2.5 ? [...new Set([...this.diff.storms, "low" as StormLevel])] : [...this.diff.storms];
        this.addStorm(x, levels[Phaser.Math.Between(0, levels.length - 1)], th >= 6 ? 300 : 180);
      } else if (th >= 5 && r < 0.8) {
        /* a combo: a tower, then a drone to duck right after landing */
        w = this.addTowers(x, "m", 1);
        this.addDrone(x + 220, false);
        w = 250;
      } else {
        const sizes = this.diff.towers + (th >= 4 ? "l" : "");
        const size = sizes[Phaser.Math.Between(0, sizes.length - 1)] as keyof typeof TOWERS;
        const n = Phaser.Math.Between(1, size === "l" ? Math.min(2, this.diff.cluster) : this.diff.cluster + (th >= 3.5 ? 1 : 0));
        w = this.addTowers(x, size, n);
      }
      const gap = Phaser.Math.Between(this.diff.gap[0], this.diff.gap[1]) * Math.max(0.6, 1 - th * 0.04);
      this.genX = x + w + gap;
    }
    /* clean up what's well behind */
    this.obstacles = this.obstacles.filter((o) => {
      if (o.x + o.w > this.x - 400) return true;
      o.img.destroy();
      o.label?.destroy();
      return false;
    });
  }

  /** A question is due: a router appears ahead, with a clear run-up. */
  private placeRouter(anchor: string) {
    const x = Math.max(this.x + 760, 0);
    /* clear anything in the router's way */
    this.obstacles = this.obstacles.filter((o) => {
      if (o.x + o.w < x - 300 || o.x > x + 220) return true;
      o.img.destroy();
      o.label?.destroy();
      return false;
    });
    const post = this.add.image(x + 12, GROUND, "pr-router").setOrigin(0, 1).setDepth(2);
    const gate = this.add.image(x, GROUND, "pr-gate").setOrigin(0, 1).setDepth(4);
    this.tweens.add({ targets: gate, alpha: 0.5, duration: 420, yoyo: true, repeat: -1 });
    const m = marker(this, x + 32, GROUND - 112);
    this.tweens.add({ targets: m, y: m.y - 5, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.routers.push({ anchor, x, gate, post, marker: m, done: false, askedAt: -9999 });
    this.hintUntil = this.time.now + 1800;
    this.setStatus("A router ahead: jump into the right answer there");
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const r = this.routers.find((c) => c.anchor === anchor);
    if (!r || r.done) return;
    r.done = true;
    this.tweens.killTweensOf(r.gate);
    r.gate.setVisible(false);
    setMarkerDone(r.marker, correct);
    if (animate) burst(this, r.x, GROUND - 48, correct ? HEX.signal : HEX.warn, 22);
    this.updateHud();
  }

  /* ─────────────── answering on the wire ─────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearTokens();
    q.choices.forEach((c, i) => {
      const x = this.x + 300 + i * TOKEN_GAP;
      const img = this.add.image(x, TOKEN_Y, "pr-token").setDepth(9);
      const label = this.add
        .text(x, TOKEN_Y, c.letter, { fontFamily: "monospace", fontSize: "15px", color: "#04202b", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(10)
        .setResolution(3);
      this.tokens.push({ choiceId: c.id, img, label, x, alive: true });
    });
    this.hintUntil = this.time.now + 4000;
    this.setStatus("Jump to grab the right answer");
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.tokens.find((t) => t.choiceId === r.choiceId);
    const router = this.routers.find((c) => !c.done);
    if (r.correct) {
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 26);
      for (const t of this.tokens) this.popToken(t, t === picked ? HEX.signal : HEX.wire, router?.x);
      /* the reward: a few seconds of shield */
      this.shieldUntil = this.time.now + 6000;
      this.hintUntil = this.time.now + 2000;
      this.setStatus("Correct! Shield up for 6 seconds");
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 18);
      this.popToken(picked, HEX.alert);
    }
    this.cameras.main.shake(120, 0.005);
    if (r.final) {
      for (const t of this.tokens) {
        if (!t.alive) continue;
        if (r.revealIds.includes(t.choiceId)) {
          t.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [t.img, t.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popToken(t, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearTokens();
  }

  private popToken(t: Token, tint: number, flyToX?: number) {
    if (!t.alive) return;
    t.alive = false;
    this.tweens.add({
      targets: [t.img, t.label],
      ...(flyToX !== undefined ? { x: flyToX + 20, y: GROUND - 48 } : { scale: 1.6 }),
      alpha: 0,
      duration: flyToX !== undefined ? 420 : 260,
      onComplete: () => {
        if (flyToX === undefined) burst(this, t.img.x, t.img.y, tint, 8);
        t.img.destroy();
        t.label.destroy();
      },
    });
  }

  private clearTokens() {
    for (const t of this.tokens) {
      this.tweens.killTweensOf([t.img, t.label]);
      t.img.destroy();
      t.label.destroy();
    }
    this.tokens = [];
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(_t: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    const now = this.time.now;
    const running = this.ready && this.inputOn;

    /* ── input ── */
    const k = this.keys;
    const touchY = this.bridge.input.y;
    const jumpTouch = touchY < -0.5 && this.touchJumpArmed;
    if (touchY > -0.3) this.touchJumpArmed = true;
    const jump =
      Phaser.Input.Keyboard.JustDown(k.UP) || Phaser.Input.Keyboard.JustDown(k.W) ||
      Phaser.Input.Keyboard.JustDown(k.SPACE) || this.bridge.consumeInteract() || jumpTouch;
    if (jumpTouch) this.touchJumpArmed = false;
    const onGround = this.y >= GROUND;
    this.ducking = running && onGround && (k.DOWN.isDown || k.S.isDown || touchY > 0.5);
    if (running && jump && onGround) {
      this.vy = JUMP_V;
      this.sfx("jump");
    }
    const holding = k.UP.isDown || k.W.isDown || k.SPACE.isDown || touchY < -0.5;
    if (!holding && this.vy < SHORT_HOP_V) this.vy = SHORT_HOP_V;

    /* ── a question is due: a router appears ahead ── */
    const due = this.dueAnchor;
    if (running && due && !this.routers.some((r) => r.anchor === due)) this.placeRouter(due);

    /* ── the next unanswered router holds the packet ── */
    const next = this.routers.find((c) => !c.done);
    const stopX = next ? next.x - PLAYER_W - 6 : Infinity;

    const prevX = this.x;
    if (running) {
      this.runSec += dt;
      const speed = this.baseSpeed * (1 + Math.min(0.5, this.runSec * 0.003) + this.threat * 0.045) * (now < this.slowUntil ? 0.35 : 1);
      this.x = Math.min(this.x + speed * dt, stopX);
    }
    const moving = this.x > prevX;
    if (running) this.fillAhead();

    /* storms drift in; drones fly at you */
    const frame = Math.floor(now / 140) % 2 ? "b" : "a";
    for (const o of this.obstacles) {
      if (o.kind === "block") continue;
      o.img.setFrame(frame);
      const ahead = o.x - this.x;
      let step = 0;
      if (o.kind === "storm" && moving && o.drift! > 0 && ahead > 40 && ahead < 720) {
        step = Math.min(o.drift!, (80 + this.threat * 14) * dt);
        o.drift! -= step;
      } else if (o.kind === "drone" && running && !next && ahead < 900) step = o.fly! * dt;
      if (step) {
        o.x -= step;
        o.img.x = o.x;
        if (o.label) o.label.x -= step;
      }
    }

    /* hints fade once passed */
    for (const o of this.obstacles) {
      if (o.label && this.x > o.x + o.w + 30) {
        const l = o.label;
        o.label = undefined;
        this.tweens.add({ targets: l, alpha: 0, duration: 400, onComplete: () => l.destroy() });
      }
    }
    if (this.hintUntil && now >= this.hintUntil) {
      this.hintUntil = 0;
      this.updateHud();
    }
    if (now - this.hudAt > 500) {
      this.hudAt = now;
      this.updateHud();
    }
    this.vy += GRAVITY * dt;
    this.y = Math.min(GROUND, this.y + this.vy * dt);
    if (this.y >= GROUND) this.vy = 0;

    /* at the router: ask its question (again after a pause, if it was refused) */
    const answering = Boolean(this.worldQuestion) || this.tokens.length > 0;
    if (next && this.x >= stopX - 1 && onGround && running && !answering && now - next.askedAt > 1500) {
      next.askedAt = now;
      this.requestQuestion(next.anchor);
    }

    /* ── collisions (slow down; a heart in arcade runs) ── */
    const h = this.ducking ? 13 : 22;
    const top = this.y - h;
    if (running && now > this.safeUntil) {
      for (const o of this.obstacles) {
        const inset = o.kind === "block" ? 3 : 5;
        if (this.x + PLAYER_W - 4 > o.x + inset && this.x + 4 < o.x + o.w - inset && top < o.bottom - 2 && this.y > o.top + 2) {
          this.safeUntil = now + 1100;
          if (now < this.shieldUntil) {
            /* the shield takes it: the obstacle is knocked away */
            burst(this, o.x, (o.top + o.bottom) / 2, HEX.wire, 12);
            o.img.setVisible(false);
            o.top = o.bottom = -999;
            break;
          }
          this.slowUntil = now + 900;
          this.loseLife(o.kind);
          burst(this, this.x + 14, this.y - 10, o.kind === "block" ? HEX.alert : HEX.warn, 14);
          this.cameras.main.shake(140, 0.005);
          this.tweens.add({ targets: this.packet, alpha: 0.35, duration: 100, yoyo: true, repeat: 4 });
          this.hintUntil = now + 1300;
          this.setStatus(
            o.kind === "block"
              ? "Collision! Jump the red towers (hold jump for the tall ones)."
              : o.kind === "drone"
                ? o.top <= GROUND - 60
                  ? "High drone! Stay on the wire and run under it."
                  : "Drone! Duck under it."
                : o.top >= GROUND - 26
                  ? "Low storm! Jump over it."
                  : o.top <= GROUND - 60
                    ? "High storm! Stay on the wire and run under it."
                    : "Broadcast storm! Duck under it."
          );
          break;
        }
      }
    }

    /* ── answers on the wire: they stream in, the packet runs in place ── */
    if (this.tokens.length && running) {
      const speed = this.baseSpeed * 0.8;
      this.treadmill += speed * dt;
      const alive = this.tokens.filter((t) => t.alive);
      for (const t of alive) {
        t.x -= speed * dt;
        /* passed it without grabbing: it comes round again, behind the others */
        if (t.x < this.x - 40) t.x = Math.max(...alive.map((o) => o.x)) + TOKEN_GAP;
        t.img.setPosition(t.x, TOKEN_Y + Math.sin((now + t.choiceId * 300) / 260) * 4);
        t.label.setPosition(t.img.x, t.img.y);
        const hit =
          this.x + PLAYER_W - 2 > t.x - 14 && this.x + 2 < t.x + 14 && this.y - (this.ducking ? 13 : 22) < t.img.y + 12 && this.y > t.img.y - 12;
        if (hit && this.worldQuestion && this.pickAnswer(t.choiceId)) {
          t.img.setTint(0xffffff);
          this.tweens.add({ targets: t.img, scale: 1.3, duration: 120, yoyo: true });
        }
      }
    }

    /* ── draw ── */
    this.packet.setPosition(this.x, this.y).setFrame(this.ducking ? "duck" : "run");
    this.packet.setTint(now < this.shieldUntil ? 0x7fe4ff : 0xffffff);
    this.follow();
    const scrollX = this.cameras.main.scrollX;
    this.bg.tilePositionX = scrollX * 0.4 + this.treadmill * 0.4;
    this.wire.tilePositionX = scrollX + this.treadmill;
  }
}
