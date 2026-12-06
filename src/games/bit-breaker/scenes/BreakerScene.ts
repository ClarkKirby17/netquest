import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   BIT BREAKER

   A brick-breaker, one question per level. Bounce the ball off your
   paddle to break bits; break enough and a ? capsule drops. Catch it
   and the answers appear as lettered bricks, and the ball docks on
   the paddle. Move under a letter and press Space: the ball flies
   straight up and hits that brick, nothing else, so a bounce can
   never answer by accident. The pick goes to the server, which grades
   it; the game never knows which brick is right.
   ══════════════════════════════════════════════════════════════ */

const W = 480;
const H = 480;
const PADDLE_Y = H - 30;
const PADDLE_W = 72;
const BALL_R = 4;
const BRICK_W = 42;
const BRICK_H = 14;
const COLS = 10;
const ROWS = 6;
const BRICK_X0 = (W - COLS * (BRICK_W + 3)) / 2 + BRICK_W / 2;
const BRICK_Y0 = 52;
const ANSWER_Y = 250; // clear of the question banner at the top
const ROW_TINT = [0xff4d6d, 0xff8a4d, 0xffd166, 0x00f5a0, 0x00c9ff, 0xa78bfa];
const DIFF = {
  easy: { speed: 250, need: 6 },
  medium: { speed: 290, need: 8 },
  hard: { speed: 330, need: 10 },
} as const;

/* Brick layouts, one per level (cycled). true = a brick. */
const LAYOUTS: ((r: number, c: number) => boolean)[] = [
  () => true,
  (r, c) => (r + c) % 2 === 0,
  (r, c) => c >= r && c < COLS - r,
  (r, c) => c !== 4 && c !== 5,
  (r, c) => r % 2 === 0 || c % 3 === 0,
  (r, c) => Math.abs(c - 4.5) + r < 7,
  (r, c) => r !== 2 && r !== 3,
];

/* hp: hits left (threat 2+ armors some bricks); sway: this brick's row slides (threat 4+). */
type Brick = { img: Phaser.GameObjects.Image; alive: boolean; hp: number; baseX: number; sway: boolean };
type Virus = { img: Phaser.GameObjects.Image; vy: number };
type AnswerBrick = { choiceId: number; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };
type Mode = "stuck" | "play" | "probe";

export class BreakerScene extends BaseAssessmentScene {
  private paddle!: Phaser.GameObjects.Image;
  private ball!: Phaser.GameObjects.Image;
  private vx = 0;
  private vy = 0;
  private mode: Mode = "stuck";
  private stuckAt = 0;
  private bricks: Brick[] = [];
  private viruses: Virus[] = [];
  private paddleW = PADDLE_W;
  private answers: AnswerBrick[] = [];
  private capsule: Phaser.GameObjects.Image | null = null;
  private capsuleAt = 0;
  private order: string[] = [];
  private done = new Set<string>();
  private level = 0;
  private broken = 0; // bricks broken this level
  private charged = false; // capsule caught: this level's question is due
  private askedAt = -99999;
  private finished = false;
  private t = 0;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("bk-play", bridge, cfg);
  }

  create() {
    this.diff = DIFF[String(this.cfg.settings.difficulty ?? "easy") as keyof typeof DIFF] ?? DIFF.easy;
    this.order = [...this.cfg.slots]
      .sort((a, b) => Number(a.anchor.split("-")[1]) - Number(b.anchor.split("-")[1]))
      .map((s) => s.anchor);

    /* the board: a dark circuit with faint traces */
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0x030812).fillRect(0, 0, W, H);
    g.lineStyle(1, 0x0b2233, 1);
    for (let x = 24; x < W; x += 48) g.lineBetween(x, 0, x, H);
    for (let y = 24; y < H; y += 48) g.lineBetween(0, y, W, y);
    g.lineStyle(2, 0x1d4a66, 1).strokeRect(1, 1, W - 2, H + 20);

    this.paddle = this.add.image(W / 2, PADDLE_Y, "bk-paddle").setDepth(10);
    this.ball = this.add.image(W / 2, PADDLE_Y - 10, "bk-ball").setDepth(11);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect(); // replays finished levels into this.done
    this.level = this.order.findIndex((a) => !this.done.has(a));
    if (this.level < 0) {
      this.level = this.order.length;
      this.finished = true;
      this.ball.setVisible(false);
    } else this.buildLevel(false);
    this.dock();
    this.hud();
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width / W, this.scale.height / H), 0.5, 3));
    cam.centerOn(W / 2, H / 2);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private get anchor() {
    return this.order[this.level] ?? null;
  }

  private hud() {
    const n = this.order.length;
    if (this.finished) return this.setStatus("All bits broken!");
    const lv = `Level ${Math.min(this.level + 1, n)}/${n} · threat ${Math.floor(this.threat)}`;
    const goal = this.charged || this.capsule ? "catch the ? capsule" : `bits ${Math.min(this.broken, this.diff.need)}/${this.diff.need}`;
    this.setStatus(this.worldQuestion ? `${lv} · aim under a letter, press Space` : `${lv} · ${goal}`);
  }

  private buildLevel(animate: boolean) {
    for (const b of this.bricks) b.img.destroy();
    this.bricks = [];
    const layout = LAYOUTS[this.level % LAYOUTS.length];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!layout(r, c)) continue;
        const x = BRICK_X0 + c * (BRICK_W + 3);
        const y = BRICK_Y0 + r * (BRICK_H + 3);
        const th = this.threat;
        /* armored bricks in the top rows as the threat rises */
        const hp = th >= 5 && r === 0 ? 3 : th >= 2 && r < Math.min(3, Math.floor(th / 2)) ? 2 : 1;
        const img = this.add.image(x, animate ? y - 160 : y, "bk-brick").setTint(hp > 1 ? 0x8fa3bb : ROW_TINT[r]).setDepth(5);
        if (hp > 1) img.setData("tint", ROW_TINT[r]);
        if (animate) this.tweens.add({ targets: img, y, duration: 420, delay: c * 25 + r * 40, ease: "Bounce.easeOut" });
        this.bricks.push({ img, alive: true, hp, baseX: x, sway: th >= 4 && r % 2 === 1 });
      }
    }
    this.broken = 0;
    this.charged = false;
  }

  /** Put the ball on the paddle; it launches on Space (or by itself after a moment). */
  private dock() {
    this.mode = "stuck";
    this.stuckAt = this.time.now;
    this.vx = 0;
    this.vy = 0;
    this.ball.setPosition(this.paddle.x, PADDLE_Y - 10).setAlpha(1);
  }

  private get ballSpeed() {
    return this.speedFor(this.diff.speed) * (1 + Math.min(this.level, 8) * 0.02 + this.threat * 0.045);
  }

  private launch() {
    const sp = this.ballSpeed;
    const a = Phaser.Math.DegToRad(Phaser.Math.Between(-30, 30));
    this.vx = Math.sin(a) * sp;
    this.vy = -Math.cos(a) * sp;
    this.mode = "play";
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    for (const v of this.viruses) v.img.destroy();
    this.viruses = [];
    if (this.capsule) {
      this.capsule.destroy();
      this.capsule = null;
    }
    this.dock();
    for (const b of this.bricks) if (b.alive) b.img.setAlpha(0.3);
    this.clearAnswers();
    const n = q.choices.length;
    const gap = Math.min(76, (W - 40) / Math.max(1, n));
    const x0 = W / 2 - (gap * (n - 1)) / 2;
    q.choices.forEach((c, i) => {
      const x = x0 + i * gap;
      const img = this.add.image(x, ANSWER_Y - 40, "bk-answer").setDepth(8).setAlpha(0);
      const label = this.add
        .text(x, ANSWER_Y - 40, c.letter, { fontFamily: "monospace", fontSize: "18px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(9)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: [img, label], y: ANSWER_Y, alpha: 1, duration: 380, delay: i * 70, ease: "Back.easeOut" });
      this.answers.push({ choiceId: c.id, img, label, alive: true });
    });
    this.floatText("Move under a letter, press Space", "#7fe4ff");
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    if (r.final) this.askedAt = Number.POSITIVE_INFINITY; // wait for mark-done; don't ask again
    const picked = this.answers.find((a) => a.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) {
        burst(this, picked.img.x, picked.img.y, HEX.signal, 30);
        picked.img.setTint(0x00f5a0);
      }
      this.cameras.main.shake(200, 0.01);
      this.floatText("Bit flipped!", "#00f5a0");
      for (const a of this.answers) this.popAnswer(a, a === picked ? HEX.signal : HEX.wire);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 18);
      this.popAnswer(picked, HEX.alert);
    }
    this.floatText(r.final ? "Out of tries" : "Wrong brick, try another", "#ff8aa0");
    if (r.final) {
      for (const a of this.answers) {
        if (!a.alive) continue;
        if (r.revealIds.includes(a.choiceId)) {
          a.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [a.img, a.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popAnswer(a, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearAnswers();
    for (const b of this.bricks) if (b.alive) b.img.setAlpha(1);
    if (this.mode === "probe") this.dock();
    this.hud();
  }

  private popAnswer(a: AnswerBrick, tint: number) {
    if (!a.alive) return;
    a.alive = false;
    burst(this, a.img.x, a.img.y, tint, 10);
    this.tweens.add({ targets: [a.img, a.label], alpha: 0, scale: 1.5, duration: 260, onComplete: () => { a.img.destroy(); a.label.destroy(); } });
  }

  private clearAnswers() {
    for (const a of this.answers) {
      this.tweens.killTweensOf([a.img, a.label]);
      a.img.destroy();
      a.label.destroy();
    }
    this.answers = [];
  }

  protected onMarkDone(anchor: string, _correct: boolean, animate: boolean) {
    this.done.add(anchor);
    if (!animate) return; // replay on resume
    if (anchor !== this.anchor) return;
    this.level += 1;
    this.askedAt = -99999;
    if (!this.anchor) {
      this.finished = true;
      for (const b of this.bricks) if (b.alive) burst(this, b.img.x, b.img.y, HEX.signal, 4);
      for (const b of this.bricks) b.img.destroy();
      this.bricks = [];
      this.ball.setVisible(false);
      this.floatText("ALL BITS BROKEN!", "#00f5a0");
    } else {
      this.buildLevel(true);
      this.dock();
      this.floatText(`Level ${this.level + 1}`, "#ffd9a0");
    }
    this.hud();
  }

  protected onThreatUp(level: number) {
    if (level >= 2) this.floatText(level === 3 ? "Threat 3: viruses drop" : level === 4 ? "Threat 4: bricks on the move" : `Threat level ${level}`, "#ffb84d", PADDLE_Y - 100);
    this.hud();
  }

  private floatText(msg: string, color: string, y = PADDLE_Y - 70) {
    const t = this.add
      .text(W / 2, y, msg, { fontFamily: "monospace", fontSize: "14px", color, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(20)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 1500, onComplete: () => t.destroy() });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.t += dt;
    if (!this.ready || !this.inputOn || this.finished) return;

    const mv = this.moveVector();
    this.paddle.x = Phaser.Math.Clamp(this.paddle.x + mv.x * this.speedFor(360) * dt, this.paddleW / 2, W - this.paddleW / 2);

    /* the paddle shrinks as the threat rises */
    this.paddleW = PADDLE_W * Math.max(0.62, 1 - this.threat * 0.04);
    this.paddle.setScale(this.paddleW / PADDLE_W, 1);
    const calm = Boolean(this.worldQuestion);
    if (!calm) {
      for (const br of this.bricks) if (br.alive && br.sway) br.img.x = br.baseX + Math.sin(this.t * 1.3) * 18;
      for (const v of this.viruses) {
        v.img.y += v.vy * dt;
        v.img.angle += 200 * dt;
        if (Math.abs(v.img.y - PADDLE_Y) < 8 && Math.abs(v.img.x - this.paddle.x) < this.paddleW / 2 + 8) {
          v.img.setData("dead", true);
          this.loseLife("virus");
          burst(this, v.img.x, v.img.y, HEX.alert, 12);
          this.cameras.main.shake(120, 0.006);
          this.floatText(this.hasLives ? "Virus! −1 heart" : "Virus hit!", "#ff8aa0");
        } else if (v.img.y > H + 20) v.img.setData("dead", true);
      }
    }
    this.viruses = this.viruses.filter((v) => (v.img.getData("dead") ? (v.img.destroy(), false) : true));

    const answering = Boolean(this.worldQuestion) && this.answers.some((a) => a.alive);
    const pressed = this.interactPressed();

    if (this.mode === "stuck") {
      this.ball.setPosition(this.paddle.x, PADDLE_Y - 10);
      if (answering) {
        if (pressed && !this.answerPending) {
          this.mode = "probe";
          this.vx = 0;
          this.vy = -460;
        }
      } else if (!this.worldQuestion && (pressed || this.time.now - this.stuckAt > 1500)) this.launch();
    } else {
      /* move in small steps so the ball can't skip through a brick */
      const steps = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt) / 5));
      for (let i = 0; i < steps && (this.mode as Mode) !== "stuck"; i++) this.step(dt / steps, time);
    }

    this.updateCapsule(dt, time);

    /* capsule caught: call this level's question (again after a pause if refused) */
    if (this.charged && !this.worldQuestion && this.anchor && !this.done.has(this.anchor) && time - this.askedAt > 2500) {
      this.askedAt = time;
      this.requestQuestion(this.anchor);
    }
  }

  private step(dt: number, time: number) {
    const b = this.ball;
    b.x += this.vx * dt;
    b.y += this.vy * dt;

    if (this.mode === "probe") {
      /* the probe flies straight up and only touches answer bricks */
      if (this.vy < 0) {
        for (const a of this.answers) {
          if (a.alive && Math.abs(a.img.x - b.x) < 27 + BALL_R && Math.abs(a.img.y - b.y) < 13 + BALL_R) {
            this.vy = 300;
            if (this.worldQuestion && this.pickAnswer(a.choiceId)) {
              a.img.setTint(0xffffff);
              this.tweens.add({ targets: a.img, scale: 1.15, duration: 110, yoyo: true });
            }
            return;
          }
        }
        if (b.y < ANSWER_Y - 70) this.vy = 300; // nothing above: come back down
      } else if (b.y >= PADDLE_Y - 10) this.dock(); // back on the paddle (no penalty in a question)
      return;
    }

    /* walls */
    if (b.x < BALL_R) { b.x = BALL_R; this.vx = Math.abs(this.vx); }
    if (b.x > W - BALL_R) { b.x = W - BALL_R; this.vx = -Math.abs(this.vx); }
    if (b.y < BALL_R) { b.y = BALL_R; this.vy = Math.abs(this.vy); }

    /* paddle: the bounce angle depends on where the ball lands */
    if (this.vy > 0 && b.y + BALL_R >= PADDLE_Y - 6 && b.y - BALL_R <= PADDLE_Y + 6 && Math.abs(b.x - this.paddle.x) < this.paddleW / 2 + BALL_R) {
      const off = Phaser.Math.Clamp((b.x - this.paddle.x) / (this.paddleW / 2), -1, 1);
      const sp = Math.max(Math.hypot(this.vx, this.vy), this.ballSpeed);
      const a = off * Phaser.Math.DegToRad(60);
      this.vx = Math.sin(a) * sp;
      this.vy = -Math.cos(a) * sp;
      b.y = PADDLE_Y - 6 - BALL_R;
      this.sfx("bounce");
      return;
    }

    /* bricks: one per step, bounce off the side we came in from */
    for (const br of this.bricks) {
      if (!br.alive) continue;
      const dx = b.x - br.img.x;
      const dy = b.y - br.img.y;
      const ox = BRICK_W / 2 + BALL_R - Math.abs(dx);
      const oy = BRICK_H / 2 + BALL_R - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) this.vx = Math.sign(dx || 1) * Math.abs(this.vx);
      else this.vy = Math.sign(dy || 1) * Math.abs(this.vy);
      this.breakBrick(br);
      break;
    }

    /* lost ball */
    if (b.y > H + 10) {
      this.loseLife("ball");
      burst(this, b.x, H - 6, HEX.alert, 12);
      this.floatText(this.hasLives ? "Ball lost!" : "Ball lost: new ball", "#ff8aa0");
      this.dock();
    }
  }

  private breakBrick(br: Brick) {
    this.sfx(br.hp > 1 ? "hit" : "break");
    if (br.hp > 1) {
      br.hp -= 1;
      br.img.setTintFill(0xffffff);
      this.time.delayedCall(60, () => {
        if (!br.img.active) return;
        br.img.clearTint().setTint(br.hp > 1 ? 0x8fa3bb : ((br.img.getData("tint") as number) ?? 0xffffff));
      });
      return;
    }
    br.alive = false;
    /* from threat 3, broken bits sometimes drop a virus: dodge it */
    if (this.threat >= 3 && Math.random() < 0.08 + this.threat * 0.02) {
      const v = this.add.image(br.img.x, br.img.y, "bk-capsule").setTint(0xff4d6d).setDepth(9);
      this.viruses.push({ img: v, vy: 110 + this.threat * 10 });
    }
    burst(this, br.img.x, br.img.y, br.img.tintTopLeft, 6);
    this.tweens.add({ targets: br.img, alpha: 0, scale: 1.3, duration: 160, onComplete: () => br.img.destroy() });
    this.broken += 1;
    if (this.broken === this.diff.need && !this.charged && this.anchor) this.dropCapsule(br.img.x, br.img.y);
    /* board cleared before the capsule? refill it */
    if (!this.bricks.some((b) => b.alive) && !this.charged) this.time.delayedCall(400, () => !this.charged && this.refill());
    this.hud();
  }

  private refill() {
    const kept = this.broken;
    this.buildLevel(true);
    this.broken = kept;
  }

  private dropCapsule(x: number, y: number) {
    this.capsule?.destroy();
    this.capsule = this.add.image(x, y, "bk-capsule").setDepth(9);
    this.tweens.add({ targets: this.capsule, angle: { from: -8, to: 8 }, duration: 300, yoyo: true, repeat: -1 });
    this.floatText("? capsule: catch it!", "#ffd166", y + 30);
  }

  private updateCapsule(dt: number, time: number) {
    const c = this.capsule;
    if (!c) {
      /* missed it: another one drops after a moment */
      if (!this.charged && this.anchor && this.broken >= this.diff.need && time >= this.capsuleAt && !this.worldQuestion)
        this.dropCapsule(Phaser.Math.Between(60, W - 60), BRICK_Y0 + 120);
      return;
    }
    c.y += 95 * dt;
    if (Math.abs(c.y - PADDLE_Y) < 10 && Math.abs(c.x - this.paddle.x) < this.paddleW / 2 + 10) {
      burst(this, c.x, c.y, HEX.warn, 14);
      this.sfx("power");
      c.destroy();
      this.capsule = null;
      this.charged = true;
      this.askedAt = -99999;
      this.hud();
    } else if (c.y > H + 12) {
      c.destroy();
      this.capsule = null;
      this.capsuleAt = time + 1500;
    }
  }
}
