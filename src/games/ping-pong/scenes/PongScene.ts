import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   PING PONG

   Pong against a router that actually plays: it reads where the ball
   will land (wall bounces included), aims its returns away from your
   paddle and smashes now and then. Move your paddle (↑/↓, W/S or the
   joystick); where the ball meets it sets the angle. Win points, don't
   miss: a missed ball costs a heart in arcade runs. Every 5 points you
   win, the router levels up.

   Questions don't interrupt rallies. Every minute or so of play (the
   pacing setting) a question waits for the next break between points
   (or opens by itself after ~20 s). The router steps aside, the ball
   docks on your paddle and lettered goals open in its wall (below the
   question banner). Line up and press Space: the shot flies straight
   and can only enter the goal in front of you. A right answer scores a
   point and slows the router for the next rally. The pick goes to the
   server. After the last question: a final 20-second rally.

   Threat: faster ball, a sharper router, a shorter paddle, bumpers in
   the middle from threat 4 and a second ball from threat 6.
   ══════════════════════════════════════════════════════════════ */

const W = 480;
const H = 480;
const PLAYER_X = 26;
const ROUTER_X = W - 26;
const PADDLE_H = 72;
const BALL_R = 5;
const WALL = 10; // top/bottom wall thickness
const GOAL_TOP = 220; // goals sit below the question banner
const GOAL_BOTTOM = H - WALL - 8;
const DIFF = {
  easy: { speed: 250, ai: 175, err: 26, read: 0.55 },
  medium: { speed: 285, ai: 215, err: 15, read: 0.42 },
  hard: { speed: 320, ai: 255, err: 8, read: 0.3 },
} as const;

type Ball = { img: Phaser.GameObjects.Image; vx: number; vy: number; extra: boolean };
type Goal = { choiceId: number; y: number; h: number; frame: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text; alive: boolean };
type Bumper = { img: Phaser.GameObjects.Arc; x: number; baseY: number; t: number };
type Mode = "serve" | "rally" | "shot";

export class PongScene extends BaseAssessmentScene {
  private paddle!: Phaser.GameObjects.Image;
  private router!: Phaser.GameObjects.Image;
  private balls: Ball[] = [];
  private bumpers: Bumper[] = [];
  private mode: Mode = "serve";
  private serveAt = 0;
  private goals: Goal[] = [];
  private you = 0;
  private them = 0;
  private level = 0; // router level: +1 every 5 points you win
  private slowUntil = 0; // router slowed (a right answer)
  private askedAt = -99999;
  private finished = false;
  private extraAt = 0;
  private routerAim = H / 2;
  private routerErr = 0;
  private paddleH = PADDLE_H;
  private t = 0;
  private hudAt = 0;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("pp-play", bridge, cfg);
  }

  create() {
    this.timed = true;
    this.diff = DIFF[this.difficulty];

    /* the court: dark, a dashed net, glowing walls */
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0x040a10).fillRect(0, 0, W, H);
    g.fillStyle(0x0d2233);
    for (let y = WALL + 6; y < H - WALL; y += 22) g.fillRect(W / 2 - 2, y, 4, 12);
    g.fillStyle(0x00c9ff, 0.5).fillRect(0, 0, W, WALL).fillRect(0, H - WALL, W, WALL);
    g.fillStyle(0x00c9ff, 0.12).fillRect(0, WALL, W, 2).fillRect(0, H - WALL - 2, W, 2);

    this.paddle = this.add.image(PLAYER_X, H / 2 + 60, "pp-paddle").setDepth(10);
    this.router = this.add.image(ROUTER_X, H / 2, "pp-router").setDepth(10);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    this.addBall(false);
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

  private get main() {
    return this.balls.find((b) => !b.extra)!;
  }

  private hud() {
    const n = this.questionOrder.length;
    if (this.finished) return this.setStatus(`Match over · ${this.you}–${this.them}`);
    const auto = this.autoOpenIn;
    const q = this.worldQuestion
      ? "line up with a goal, press Space"
      : this.allAnswered
        ? "final rally!"
        : this.dueAnchor
          ? `question after this point${auto !== null ? ` (${auto}s)` : ""}`
          : `next question in ${this.secondsToQuestion}s`;
    this.setStatus(`You ${this.you} – ${this.them} Router (lv ${this.level + 1}) · questions ${this.answeredCount}/${n} · ${q} · threat ${Math.floor(this.threat)}`);
  }

  private get ballSpeed() {
    return this.speedFor(this.diff.speed) * (1 + this.threat * 0.05 + this.level * 0.03);
  }

  private addBall(extra: boolean) {
    const img = this.add.image(W / 2, H / 2, "pp-ball").setDepth(11);
    if (extra) img.setTint(0xffb84d);
    const ball: Ball = { img, vx: 0, vy: 0, extra };
    this.balls.push(ball);
    if (extra) {
      const a = Phaser.Math.FloatBetween(-0.5, 0.5);
      ball.vx = -Math.cos(a) * this.ballSpeed * 0.9;
      ball.vy = Math.sin(a) * this.ballSpeed * 0.9;
      img.setPosition(W / 2 + 60, Phaser.Math.Between(120, H - 120));
      this.floatText("Ping flood!", "#ffb84d");
    }
    return ball;
  }

  /** The ball sits on your paddle until you serve (Space, or by itself). */
  private dock() {
    this.mode = "serve";
    this.serveAt = this.time.now + 1300;
    const b = this.main;
    b.vx = 0;
    b.vy = 0;
    b.img.setPosition(PLAYER_X + 14, this.paddle.y).setVisible(!this.finished);
  }

  private serve() {
    const a = Phaser.Math.FloatBetween(-0.45, 0.45);
    const b = this.main;
    b.vx = Math.cos(a) * this.ballSpeed;
    b.vy = Math.sin(a) * this.ballSpeed;
    this.mode = "rally";
    this.routerErr = this.newErr();
  }

  /** How far off the router guesses: less with difficulty, threat and level. */
  private newErr() {
    const spread = Math.max(3, this.diff.err * (1 - this.threat * 0.06 - this.level * 0.08)) * (this.time.now < this.slowUntil ? 2.5 : 1);
    return Phaser.Math.FloatBetween(-spread, spread);
  }

  /** Where a ball moving right will cross the router's line (wall bounces included). */
  private predictY(b: Ball) {
    if (b.vx <= 0) return H / 2;
    const tHit = (ROUTER_X - 7 - b.img.x) / b.vx;
    let y = b.img.y + b.vy * tHit;
    const top = WALL + BALL_R;
    const span = H - WALL - BALL_R - top;
    y -= top;
    const m = ((y % (2 * span)) + 2 * span) % (2 * span);
    return top + (m <= span ? m : 2 * span - m);
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    for (const b of this.balls) if (b.extra) b.img.destroy();
    this.balls = this.balls.filter((b) => !b.extra);
    this.dock();
    this.tweens.add({ targets: this.router, alpha: 0, x: W + 20, duration: 300 });
    for (const bp of this.bumpers) bp.img.setAlpha(0.15);
    this.clearGoals();
    const n = q.choices.length;
    const slot = (GOAL_BOTTOM - GOAL_TOP) / n;
    const h = Math.min(54, slot - 8);
    q.choices.forEach((c, i) => {
      const y = GOAL_TOP + slot * i + slot / 2;
      const frame = this.add.rectangle(W - 16, y, 22, h, 0x08202e).setStrokeStyle(2, 0x00c9ff).setDepth(8).setAlpha(0);
      const label = this.add
        .text(W - 44, y, c.letter, { fontFamily: "monospace", fontSize: "18px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(9)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: [frame, label], alpha: 1, duration: 260, delay: i * 70 });
      this.goals.push({ choiceId: c.id, y, h, frame, label, alive: true });
    });
    this.floatText("Line up with a goal, press Space", "#7fe4ff");
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.goals.find((g) => g.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) {
        burst(this, W - 16, picked.y, HEX.signal, 30);
        picked.frame.setStrokeStyle(3, 0x00f5a0);
      }
      this.you += 1;
      this.slowUntil = this.time.now + 15000;
      this.cameras.main.shake(180, 0.008);
      this.floatText("Ace! +1 point, the router is dazed", "#00f5a0");
      for (const g of this.goals) this.popGoal(g, g === picked ? HEX.signal : HEX.wire);
      this.hud();
      return;
    }
    if (picked) {
      burst(this, W - 16, picked.y, HEX.alert, 18);
      this.popGoal(picked, HEX.alert);
    }
    this.floatText(r.final ? "Out of tries" : "Wrong goal, try another", "#ff8aa0");
    if (r.final) {
      for (const g of this.goals) {
        if (!g.alive) continue;
        if (r.revealIds.includes(g.choiceId)) {
          g.frame.setStrokeStyle(3, 0x00f5a0);
          this.tweens.add({ targets: [g.frame, g.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popGoal(g, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearGoals();
    this.tweens.add({ targets: this.router, alpha: 1, x: ROUTER_X, duration: 300 });
    for (const bp of this.bumpers) bp.img.setAlpha(1);
    if (this.mode === "shot") this.dock();
    this.hud();
  }

  private popGoal(g: Goal, tint: number) {
    if (!g.alive) return;
    g.alive = false;
    burst(this, W - 16, g.y, tint, 8);
    this.tweens.add({ targets: [g.frame, g.label], alpha: 0, duration: 260, onComplete: () => { g.frame.destroy(); g.label.destroy(); } });
  }

  private clearGoals() {
    for (const g of this.goals) {
      this.tweens.killTweensOf([g.frame, g.label]);
      g.frame.destroy();
      g.label.destroy();
    }
    this.goals = [];
  }

  protected onMarkDone(_anchor: string, _correct: boolean, animate: boolean) {
    if (!animate) return; // replay on resume
    this.askedAt = -99999;
    this.hud();
  }

  protected onAllAnswered() {
    this.floatText("All answered! Final rally: 20 seconds", "#00f5a0", H / 2);
    this.hud();
  }

  protected onThreatUp(level: number) {
    if (level >= 2 && !this.finished)
      this.floatText(level === 4 ? "Threat 4: bumpers!" : level === 6 ? "Threat 6: ping floods" : `Threat level ${level}: faster`, "#ffb84d", H - 110);
    if (level >= 4 && this.bumpers.length < (level >= 7 ? 2 : 1)) this.addBumper();
    this.hud();
  }

  private addBumper() {
    const i = this.bumpers.length;
    const x = W / 2 + (i === 0 ? -40 : 50);
    const img = this.add.circle(x, H / 2, 14, 0x3e1322).setStrokeStyle(3, 0xff4d6d).setDepth(9);
    this.bumpers.push({ img, x, baseY: H / 2, t: i * 2 });
  }

  private floatText(msg: string, color: string, y = H - 70) {
    const t = this.add
      .text(W / 2, y, msg, { fontFamily: "monospace", fontSize: "14px", color, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(20)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 1500, onComplete: () => t.destroy() });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(_time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.t += dt;
    if (!this.ready || !this.inputOn || this.finished) return;
    const now = this.time.now;

    /* your paddle: shorter as the threat rises */
    this.paddleH = PADDLE_H * Math.max(0.65, 1 - this.threat * 0.035);
    this.paddle.setScale(1, this.paddleH / PADDLE_H);
    const mv = this.moveVector();
    const half = this.paddleH / 2;
    this.paddle.y = Phaser.Math.Clamp(this.paddle.y + mv.y * this.speedFor(340) * dt, WALL + half, H - WALL - half);

    const answering = Boolean(this.worldQuestion) && this.goals.some((g) => g.alive);
    const pressed = this.interactPressed();

    if (this.mode === "serve") {
      this.main.img.setPosition(PLAYER_X + 14, this.paddle.y);
      const due = this.dueAnchor;
      if (answering) {
        if (pressed && !this.answerPending) {
          /* a straight shot: only the goal in front of you can take it */
          this.mode = "shot";
          this.main.vx = 560;
          this.main.vy = 0;
        }
      } else if (due && !this.worldQuestion) {
        /* a break between points: the waiting question opens now */
        if (now - this.askedAt > 2500) {
          this.askedAt = now;
          this.requestQuestion(due);
        }
      } else if (!this.worldQuestion && (pressed || now >= this.serveAt)) this.serve();
    }

    if (!this.worldQuestion) {
      this.moveRouter(dt);
      for (const bp of this.bumpers) {
        bp.t += dt;
        bp.img.y = bp.baseY + Math.sin(bp.t * 0.9) * 140;
      }
    }

    for (const b of [...this.balls]) {
      if (this.mode === "serve" && !b.extra) continue;
      if (this.worldQuestion && b.extra) continue;
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 6));
      for (let i = 0; i < steps; i++) if (!this.stepBall(b, dt / steps)) break;
    }

    /* threat 6+: a second ball joins the rally now and then */
    if (this.threat >= 6 && this.mode === "rally" && !this.worldQuestion && !this.balls.some((b) => b.extra) && now >= this.extraAt) {
      this.extraAt = now + Math.max(5000, 12000 - this.threat * 600);
      this.addBall(true);
    }

    if (now - this.hudAt > 500) {
      this.hudAt = now;
      this.hud();
    }
  }

  private moveRouter(dt: number) {
    /* it reads the ball once it's past its reaction line; otherwise it drifts to the middle */
    const read = W * Math.max(0.12, this.diff.read - this.threat * 0.02 - this.level * 0.03);
    const incoming = this.balls.filter((b) => b.vx > 0 && b.img.x > read).sort((a, b) => b.img.x - a.img.x)[0];
    this.routerAim = incoming ? this.predictY(incoming) + this.routerErr : H / 2;
    const slow = this.time.now < this.slowUntil ? 0.7 : 1;
    const sp = (this.diff.ai + this.threat * 15 + this.level * 18) * slow * dt;
    const dy = Phaser.Math.Clamp(this.routerAim - this.router.y, -sp, sp);
    this.router.y = Phaser.Math.Clamp(this.router.y + dy, WALL + PADDLE_H / 2, H - WALL - PADDLE_H / 2);
  }

  /** Move one ball a little. Returns false if it's gone (lost or docked). */
  private stepBall(b: Ball, dt: number): boolean {
    const img = b.img;
    img.x += b.vx * dt;
    img.y += b.vy * dt;

    if (this.mode === "shot" && !b.extra) {
      if (b.vx > 0) {
        if (img.x >= W - 30) {
          const goal = this.goals.find((g) => g.alive && Math.abs(img.y - g.y) < g.h / 2);
          if (goal && this.worldQuestion && this.pickAnswer(goal.choiceId)) {
            goal.frame.setFillStyle(0xffffff, 0.6);
            this.time.delayedCall(140, () => goal.frame.active && goal.frame.setFillStyle(0x08202e));
          } else burst(this, W - 26, img.y, HEX.wire, 6);
          b.vx = -420;
        }
      } else if (img.x <= PLAYER_X + 14) {
        this.dock();
        return false;
      }
      return true;
    }

    /* walls */
    if (img.y < WALL + BALL_R) {
      img.y = WALL + BALL_R;
      b.vy = Math.abs(b.vy);
    }
    if (img.y > H - WALL - BALL_R) {
      img.y = H - WALL - BALL_R;
      b.vy = -Math.abs(b.vy);
    }

    /* bumpers bounce it off at an angle */
    for (const bp of this.bumpers) {
      const dx = img.x - bp.img.x;
      const dy = img.y - bp.img.y;
      const d = Math.hypot(dx, dy);
      if (d < 14 + BALL_R && d > 0) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= 2 * dot * nx;
          b.vy -= 2 * dot * ny;
          img.x = bp.img.x + nx * (14 + BALL_R + 1);
          img.y = bp.img.y + ny * (14 + BALL_R + 1);
          this.sfx("bounce");
          burst(this, img.x, img.y, HEX.alert, 4);
        }
      }
    }

    /* your paddle: angle from where it lands; each return speeds the ball a little */
    if (b.vx < 0 && img.x - BALL_R <= PLAYER_X + 6 && img.x > PLAYER_X - 6 && Math.abs(img.y - this.paddle.y) < this.paddleH / 2 + BALL_R) {
      const off = Phaser.Math.Clamp((img.y - this.paddle.y) / (this.paddleH / 2), -1, 1);
      const sp = Math.min(Math.hypot(b.vx, b.vy) * 1.04, this.ballSpeed * 1.7);
      const a = off * Phaser.Math.DegToRad(55);
      b.vx = Math.cos(a) * sp;
      b.vy = Math.sin(a) * sp;
      img.x = PLAYER_X + 6 + BALL_R;
      burst(this, img.x, img.y, HEX.signal, 4);
      this.sfx("bounce");
      this.routerErr = this.newErr();
      return true;
    }

    /* the router's paddle: it aims away from you, and sometimes smashes */
    if (b.vx > 0 && img.x + BALL_R >= ROUTER_X - 7 && img.x < ROUTER_X + 7 && Math.abs(img.y - this.router.y) < PADDLE_H / 2 + BALL_R) {
      const sp = Math.hypot(b.vx, b.vy);
      /* aim for the side of the court farther from your paddle */
      const target = this.paddle.y < H / 2 ? Phaser.Math.Between(H / 2 + 60, H - 40) : Phaser.Math.Between(40, H / 2 - 60);
      const tooSmart = Math.random() < 0.35 + this.threat * 0.04 + this.level * 0.05;
      const ty = tooSmart ? target : Phaser.Math.Between(60, H - 60);
      let a = Math.atan2(ty - img.y, -(ROUTER_X - PLAYER_X));
      /* keep the angle playable */
      const dev = Phaser.Math.Angle.Wrap(a - Math.PI);
      a = Math.PI + Phaser.Math.Clamp(dev, -0.85, 0.85);
      const smash = Math.random() < 0.1 + this.threat * 0.03 + this.level * 0.04;
      const out = Math.min(sp * (smash ? 1.25 : 1.02), this.ballSpeed * 1.8);
      b.vx = Math.cos(a) * out;
      b.vy = Math.sin(a) * out;
      img.x = ROUTER_X - 7 - BALL_R;
      burst(this, img.x, img.y, smash ? HEX.warn : HEX.alert, smash ? 10 : 4);
      this.sfx("bounce");
      if (smash) this.floatText("SMASH!", "#ffb84d", H / 2);
      return true;
    }

    /* past the router: your point */
    if (img.x > W + 10) {
      burst(this, W - 6, img.y, HEX.signal, 16);
      if (b.extra) return this.dropExtra(b);
      this.you += 1;
      this.sfx("power");
      if (this.you % 5 === 0) {
        this.level += 1;
        this.floatText(`Point! The router levels up (lv ${this.level + 1})`, "#ffb84d");
      } else this.floatText("Point!", "#00f5a0");
      this.hud();
      this.dock();
      return false;
    }

    /* past you: their point, a heart in arcade runs */
    if (img.x < -10) {
      this.loseLife("miss");
      burst(this, 6, img.y, HEX.alert, 16);
      this.cameras.main.shake(140, 0.006);
      if (b.extra) return this.dropExtra(b);
      this.them += 1;
      this.floatText(this.hasLives ? "Missed! −1 heart" : "Missed!", "#ff8aa0");
      this.hud();
      this.dock();
      return false;
    }
    return true;
  }

  private dropExtra(b: Ball) {
    b.img.destroy();
    this.balls = this.balls.filter((x) => x !== b);
    return false;
  }
}
