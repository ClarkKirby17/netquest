import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   PING PONG

   Pong against a router, one question per rally. Move your paddle
   (↑/↓, W/S or the joystick) and return the ping. Each return charges
   the rally; slip one past the router and it's fully charged. Then
   the router steps aside, the ball docks on your paddle and lettered
   goals open in its wall (below the question banner). Line up with a
   letter and press Space: the ball flies straight across and can only
   land in the goal in front of you. Miss the ball in a rally and it
   costs a heart in arcade runs. The pick goes to the server, which
   grades it; the game never knows which goal is right.

   Threat: faster ball, a sharper router, a shorter paddle, and from
   threat 6 a second ball (a ping flood).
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
  easy: { speed: 250, need: 4, ai: 150 },
  medium: { speed: 285, need: 5, ai: 185 },
  hard: { speed: 320, need: 6, ai: 220 },
} as const;

type Ball = { img: Phaser.GameObjects.Image; vx: number; vy: number; extra: boolean };
type Goal = {
  choiceId: number;
  y: number;
  h: number;
  frame: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  alive: boolean;
};
type Mode = "serve" | "rally" | "shot";

export class PongScene extends BaseAssessmentScene {
  private paddle!: Phaser.GameObjects.Image;
  private router!: Phaser.GameObjects.Image;
  private balls: Ball[] = [];
  private mode: Mode = "serve";
  private serveAt = 0;
  private goals: Goal[] = [];
  private order: string[] = [];
  private done = new Set<string>();
  private rally = 0;
  private charge = 0; // returns this rally
  private askedAt = -99999;
  private finished = false;
  private extraAt = 0;
  private routerAim = 0; // where the router is trying to be
  private routerErr = 0; // how far off it guesses
  private paddleH = PADDLE_H;
  private t = 0;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("pp-play", bridge, cfg);
  }

  create() {
    this.diff = DIFF[this.difficulty];
    this.order = [...this.cfg.slots]
      .sort((a, b) => Number(a.anchor.split("-")[1]) - Number(b.anchor.split("-")[1]))
      .map((s) => s.anchor);

    /* the court: dark, a dashed net, glowing walls */
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0x040a10).fillRect(0, 0, W, H);
    g.fillStyle(0x0d2233);
    for (let y = WALL + 6; y < H - WALL; y += 22) g.fillRect(W / 2 - 2, y, 4, 12);
    g.fillStyle(0x00c9ff, 0.5).fillRect(0, 0, W, WALL).fillRect(0, H - WALL, W, WALL);
    g.fillStyle(0x00c9ff, 0.12).fillRect(0, WALL, W, 2).fillRect(0, H - WALL - 2, W, 2);

    this.paddle = this.add.image(PLAYER_X, H / 2 + 60, "pp-paddle").setDepth(10);
    this.router = this.add.image(ROUTER_X, H / 2, "pp-router").setDepth(10);
    this.routerAim = H / 2;

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect(); // replays finished rallies into this.done
    this.rally = this.order.findIndex((a) => !this.done.has(a));
    if (this.rally < 0) {
      this.rally = this.order.length;
      this.finished = true;
    }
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

  private get anchor() {
    return this.order[this.rally] ?? null;
  }

  private get main() {
    return this.balls.find((b) => !b.extra)!;
  }

  private hud() {
    const n = this.order.length;
    if (this.finished) return this.setStatus("Match won!");
    const r = `Rally ${Math.min(this.rally + 1, n)}/${n} · threat ${Math.floor(this.threat)}`;
    if (this.worldQuestion) return this.setStatus(`${r} · line up with a goal, press Space`);
    this.setStatus(`${r} · returns ${Math.min(this.charge, this.diff.need)}/${this.diff.need}`);
  }

  private get ballSpeed() {
    return this.speedFor(this.diff.speed) * (1 + this.threat * 0.05);
  }

  private addBall(extra: boolean) {
    const img = this.add.image(W / 2, H / 2, "pp-ball").setDepth(11);
    if (extra) img.setTint(0xffb84d);
    const ball: Ball = { img, vx: 0, vy: 0, extra };
    this.balls.push(ball);
    if (extra) {
      /* a flood ping comes in from the router's side */
      const a = Phaser.Math.FloatBetween(-0.5, 0.5);
      ball.vx = -Math.cos(a) * this.ballSpeed * 0.9;
      ball.vy = Math.sin(a) * this.ballSpeed * 0.9;
      img.setPosition(W / 2 + 60, Phaser.Math.Between(120, H - 120));
      this.floatText("Ping flood!", "#ffb84d");
    }
    return ball;
  }

  /** The ball sits on your paddle until you serve (Space, or by itself in a rally). */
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

  /** How far off the router guesses: less as the threat rises. */
  private newErr() {
    const spread = Math.max(6, 46 - this.threat * 4);
    return Phaser.Math.FloatBetween(-spread, spread);
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    /* clear the court: extra pings vanish, the ball docks, the router steps aside */
    for (const b of this.balls) if (b.extra) b.img.destroy();
    this.balls = this.balls.filter((b) => !b.extra);
    this.dock();
    this.tweens.add({ targets: this.router, alpha: 0, x: W + 20, duration: 300 });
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
    if (r.final) this.askedAt = Number.POSITIVE_INFINITY; // wait for mark-done; don't ask again
    const picked = this.goals.find((g) => g.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) {
        burst(this, W - 16, picked.y, HEX.signal, 30);
        picked.frame.setStrokeStyle(3, 0x00f5a0);
      }
      this.cameras.main.shake(180, 0.008);
      this.floatText("Ace!", "#00f5a0");
      for (const g of this.goals) this.popGoal(g, g === picked ? HEX.signal : HEX.wire);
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

  protected onMarkDone(anchor: string, _correct: boolean, animate: boolean) {
    this.done.add(anchor);
    if (!animate) return; // replay on resume
    if (anchor !== this.anchor) return;
    this.rally += 1;
    this.charge = 0;
    this.askedAt = -99999;
    if (!this.anchor) {
      this.finished = true;
      for (const b of this.balls) b.img.setVisible(false);
      burst(this, W / 2, H / 2, HEX.signal, 40);
      this.floatText("MATCH WON!", "#00f5a0", H / 2);
    } else {
      this.dock();
      this.floatText(`Rally ${this.rally + 1}`, "#ffd9a0");
    }
    this.hud();
  }

  protected onThreatUp(level: number) {
    if (level >= 2 && !this.finished)
      this.floatText(level === 6 ? "Threat 6: ping floods" : `Threat level ${level}: faster`, "#ffb84d", H - 110);
    this.hud();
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
    this.paddle.y = Phaser.Math.Clamp(this.paddle.y + mv.y * this.speedFor(330) * dt, WALL + half, H - WALL - half);

    const answering = Boolean(this.worldQuestion) && this.goals.some((g) => g.alive);
    const pressed = this.interactPressed();

    if (this.mode === "serve") {
      this.main.img.setPosition(PLAYER_X + 14, this.paddle.y);
      if (answering) {
        if (pressed && !this.answerPending) {
          /* a straight shot: only the goal in front of you can take it */
          this.mode = "shot";
          this.main.vx = 560;
          this.main.vy = 0;
        }
      } else if (!this.worldQuestion && (pressed || now >= this.serveAt)) this.serve();
    }

    if (!this.worldQuestion) this.moveRouter(dt);

    for (const b of [...this.balls]) {
      if (this.mode === "serve" && !b.extra) continue;
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 6));
      for (let i = 0; i < steps; i++) if (!this.stepBall(b, dt / steps)) break;
    }

    /* threat 6+: a second ball joins the rally now and then */
    if (this.threat >= 6 && this.mode === "rally" && !this.worldQuestion && !this.balls.some((b) => b.extra) && now >= this.extraAt) {
      this.extraAt = now + Math.max(5000, 12000 - this.threat * 600);
      this.addBall(true);
    }

    /* charged: call this rally's question (again after a pause if refused) */
    if (this.charge >= this.diff.need && !this.worldQuestion && this.anchor && !this.done.has(this.anchor) && now - this.askedAt > 2500) {
      this.askedAt = now;
      this.requestQuestion(this.anchor);
    }
  }

  private moveRouter(dt: number) {
    /* it tracks the ball coming its way (with a guess error); otherwise drifts to the middle */
    const incoming = this.balls.filter((b) => b.vx > 0).sort((a, b) => b.img.x - a.img.x)[0];
    this.routerAim = incoming ? incoming.img.y + this.routerErr : H / 2;
    const sp = (this.diff.ai + this.threat * 22) * dt;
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
          } else burst(this, W - 26, img.y, HEX.wire, 6); // the wall: comes back
          b.vx = -420;
        }
      } else if (img.x <= PLAYER_X + 14) {
        this.dock(); // back on the paddle, no penalty in a question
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

    /* your paddle: angle from where it lands; each return speeds the ball a little */
    if (b.vx < 0 && img.x - BALL_R <= PLAYER_X + 6 && img.x > PLAYER_X - 6 && Math.abs(img.y - this.paddle.y) < this.paddleH / 2 + BALL_R) {
      const off = Phaser.Math.Clamp((img.y - this.paddle.y) / (this.paddleH / 2), -1, 1);
      const sp = Math.min(Math.hypot(b.vx, b.vy) * 1.04, this.ballSpeed * 1.6);
      const a = off * Phaser.Math.DegToRad(55);
      b.vx = Math.cos(a) * sp;
      b.vy = Math.sin(a) * sp;
      img.x = PLAYER_X + 6 + BALL_R;
      burst(this, img.x, img.y, HEX.signal, 4);
      this.sfx("bounce");
      if (!b.extra) {
        this.charge += 1;
        this.routerErr = this.newErr();
        if (this.charge === this.diff.need) this.floatText("Charged! Question incoming", "#00f5a0", H - 120);
        this.hud();
      }
      return true;
    }

    /* the router's paddle */
    if (b.vx > 0 && img.x + BALL_R >= ROUTER_X - 7 && img.x < ROUTER_X + 7 && Math.abs(img.y - this.router.y) < PADDLE_H / 2 + BALL_R) {
      const off = Phaser.Math.Clamp((img.y - this.router.y) / (PADDLE_H / 2), -1, 1);
      const sp = Math.hypot(b.vx, b.vy);
      const a = off * Phaser.Math.DegToRad(50);
      b.vx = -Math.cos(a) * sp;
      b.vy = Math.sin(a) * sp;
      img.x = ROUTER_X - 7 - BALL_R;
      burst(this, img.x, img.y, HEX.alert, 4);
      this.sfx("bounce");
      return true;
    }

    /* past the router: your point, fully charged */
    if (img.x > W + 10) {
      burst(this, W - 6, img.y, HEX.signal, 16);
      if (b.extra) return this.dropExtra(b);
      this.floatText("Past the router!", "#00f5a0");
      this.sfx("power");
      this.charge = Math.max(this.charge, this.diff.need);
      this.hud();
      this.dock();
      return false;
    }

    /* past you: a heart in arcade runs */
    if (img.x < -10) {
      this.loseLife("miss");
      burst(this, 6, img.y, HEX.alert, 16);
      this.cameras.main.shake(140, 0.006);
      if (b.extra) return this.dropExtra(b);
      this.floatText(this.hasLives ? "Missed! −1 heart" : "Missed!", "#ff8aa0");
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
