import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX, seededRng } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   PACKET INVADERS

   A vertical shooter. Your firewall auto-fires; move left and right.
   Each wave of malware hides a question: knock out enough of the wave
   and a ? capsule flies across the top. Shoot it, and the answers fly
   in as lettered ships (the letters match the banner). Shoot the
   right one. While answers are out, auto-fire stops: aim, then press
   Space (or tap Fire) for one shot, so nothing gets picked by accident.
   The game never knows which ship is right: the pick goes to the
   server, which grades it. Getting hit only drops a shield.
   ══════════════════════════════════════════════════════════════ */

const W = 480;
const H = 480;
const SHIP_Y = H - 40;
const ANSWER_Y = 215;
const KINDS = ["pi-worm", "pi-spam", "pi-ddos"] as const;
const DIFF = {
  easy: { rows: 2, fireEvery: 1500, march: 26, bullet: 170 },
  medium: { rows: 3, fireEvery: 1050, march: 34, bullet: 210 },
  hard: { rows: 4, fireEvery: 720, march: 44, bullet: 250 },
} as const;

/* dive: swooping at the ship (formation enemies return to their slot; fragments don't). */
type Dive = { t: number; x0: number; y0: number; dir: number; fired: boolean; returns: boolean };
type Enemy = {
  sprite: Phaser.GameObjects.Image;
  alive: boolean;
  col: number;
  row: number;
  hp: number;
  kind: "normal" | "armor" | "splitter" | "mini" | "boss";
  dive: Dive | null;
};
/* aimed: fired by a press while answers are out. Only aimed shots can pick an answer. */
type Shot = { sprite: Phaser.GameObjects.Image; vx: number; aimed: boolean };
type AnswerShip = {
  choiceId: number;
  sprite: Phaser.GameObjects.Image;
  letter: Phaser.GameObjects.Text;
  baseX: number;
  alive: boolean;
};

export class InvadersScene extends BaseAssessmentScene {
  private ship!: Phaser.GameObjects.Image;
  private shots: Shot[] = [];
  private bullets: Phaser.GameObjects.Image[] = [];
  private enemies: Enemy[] = [];
  private formation = { x: 0, y: 60, dir: 1 };
  private capsule: { sprite: Phaser.GameObjects.Image; anchor: string; vx: number; askedAt: number } | null = null;
  private answers: AnswerShip[] = [];
  /* Answers hover in the middle band, clear of the question banner at the top. */
  private answerDrift = { t: 0, y: ANSWER_Y };
  private order: string[] = [];
  private done = new Set<string>();
  private waveAnchor: string | null = null;
  private waveSize = 0;
  private shields = 3;
  private invulnUntil = 0;
  private spreadUntil = 0;
  private fireAt = 0;
  private enemyFireAt = 0;
  private kills = 0;
  private waveNo = 0;
  private diveAt = 0;
  private bossFireAt = 0;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;
  private stars!: Phaser.GameObjects.TileSprite;
  private stars2!: Phaser.GameObjects.TileSprite;
  private rng!: { between: (a: number, b: number) => number; frac: () => number };

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("pi-play", bridge, cfg);
  }

  create() {
    this.diff = DIFF[String(this.cfg.settings.difficulty ?? "easy") as keyof typeof DIFF] ?? DIFF.easy;
    this.rng = seededRng(this.cfg.slots, "packet-invaders");
    this.order = [...this.cfg.slots]
      .sort((a, b) => Number(a.anchor.split("-")[1]) - Number(b.anchor.split("-")[1]))
      .map((s) => s.anchor);

    /* backdrop: two star layers drifting down, and the play field's edges */
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x03060c).fillRect(0, 0, 128, 128);
    for (let i = 0; i < 18; i++) g.fillStyle(0x6f86a6, 0.35 + (i % 3) * 0.2).fillRect((i * 53) % 128, (i * 97) % 128, 1, 1);
    g.generateTexture("pi-field", 128, 128);
    g.destroy();
    this.stars = this.add.tileSprite(W / 2, H / 2, W * 3, H, "pi-field").setDepth(-10);
    this.stars2 = this.add.tileSprite(W / 2, H / 2, W * 3, H, "pi-field").setDepth(-9).setAlpha(0.5).setScale(2);
    this.add.rectangle(-1, 0, 2, H, 0x1e2c44).setOrigin(0, 0).setDepth(-5);
    this.add.rectangle(W - 1, 0, 2, H, 0x1e2c44).setOrigin(0, 0).setDepth(-5);
    this.add.rectangle(0, SHIP_Y + 28, W, 2, 0x00c9ff, 0.25).setOrigin(0, 0).setDepth(-5);

    this.ship = this.add.image(W / 2, SHIP_Y, "pi-ship").setDepth(10);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect(); // replays finished anchors into this.done
    this.nextWave();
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

  private hud() {
    /* Arcade runs show hearts in the game bar; otherwise shields that reboot. */
    const shields = "●".repeat(this.shields) + "○".repeat(3 - this.shields);
    const threat = `threat ${Math.floor(this.threat)}`;
    this.setStatus(this.hasLives ? `malware ${this.kills} · ${threat}` : `Shields ${shields} · malware ${this.kills} · ${threat}`);
  }

  /* ───────────────────────────── waves ───────────────────────────── */

  private nextWave() {
    this.waveAnchor = this.order.find((a) => !this.done.has(a)) ?? null;
    if (!this.waveAnchor) return;
    for (const e of this.enemies) e.sprite.destroy();
    this.enemies = [];
    this.waveNo += 1;
    /* The wave grows with the threat: more rows, a wider line, armor and splitters. */
    const th = this.threat;
    const rows = Math.min(5, this.diff.rows + Math.floor(th / 3));
    const cols = th >= 5 ? 7 : 6;
    this.formation = { x: 0, y: -40 - rows * 30, dir: 1 };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let kind: Enemy["kind"] = "normal";
        let tex: string = KINDS[(r + c) % KINDS.length];
        let hp = 1;
        const roll = this.rng.frac();
        if (th >= 2 && roll < 0.08 + th * 0.035) {
          kind = "armor";
          tex = "pi-armor";
          hp = th >= 6 ? 3 : 2;
        } else if (th >= 3.5 && tex === "pi-spam" && roll < 0.6) kind = "splitter";
        const sprite = this.add.image(0, 0, tex).setDepth(5);
        this.tweens.add({ targets: sprite, scaleX: 0.85, duration: 260 + this.rng.between(0, 120), yoyo: true, repeat: -1 });
        this.enemies.push({ sprite, alive: true, col: c, row: r, hp, kind, dive: null });
      }
    }
    this.waveSize = this.enemies.length;
    /* Every 5th wave: a command-and-control mini-boss rides above the formation. */
    if (this.waveNo % 5 === 0) {
      const sprite = this.add.image(W / 2, -60, "pi-boss").setDepth(6);
      this.enemies.push({ sprite, alive: true, col: -1, row: -1, hp: 14 + Math.round(th * 2), kind: "boss", dive: null });
      this.floatText("C2 bot incoming!", "#ff8aa0");
    }
    this.diveAt = this.time.now + 3000;
    this.placeFormation();
  }

  /** Where an enemy's slot in the formation is right now. */
  private slotX(e: Enemy) {
    const cols = Math.max(...this.enemies.filter((x) => x.col >= 0).map((x) => x.col)) + 1;
    const gap = cols >= 7 ? 54 : 60;
    return W / 2 - ((cols - 1) * gap) / 2 + e.col * gap + this.formation.x;
  }

  private placeFormation() {
    for (const e of this.enemies) {
      if (e.dive || e.col < 0 || !e.alive) continue;
      e.sprite.setPosition(this.slotX(e), this.formation.y + e.row * 30);
    }
  }

  private spawnCapsule() {
    if (this.capsule || !this.waveAnchor || this.worldQuestion) return;
    const fromLeft = this.rng.frac() < 0.5;
    const sprite = this.add.image(fromLeft ? -20 : W + 20, 40, "pi-capsule").setDepth(6);
    const q = this.add.text(0, 0, "?", { fontFamily: "monospace", fontSize: "13px", color: "#7fe4ff", fontStyle: "bold" }).setOrigin(0.5).setDepth(7).setResolution(3);
    sprite.setData("q", q);
    this.tweens.add({ targets: sprite, scaleY: 0.85, duration: 300, yoyo: true, repeat: -1 });
    this.capsule = { sprite, anchor: this.waveAnchor, vx: fromLeft ? 70 : -70, askedAt: -99999 };
  }

  private clearCapsule() {
    if (!this.capsule) return;
    (this.capsule.sprite.getData("q") as Phaser.GameObjects.Text)?.destroy();
    this.capsule.sprite.destroy();
    this.capsule = null;
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearCapsule();
    /* Calm the field while the answers are out: no enemy fire, bullets gone. */
    for (const b of this.bullets) b.destroy();
    this.bullets = [];
    for (const e of this.enemies) {
      if (!e.dive) continue;
      if (e.dive.returns) e.dive = null;
      else {
        e.alive = false;
        e.sprite.destroy();
      }
    }
    for (const sh of this.shots) sh.sprite.destroy(); // nothing already in the air can pick an answer
    this.shots = [];
    this.clearAnswers();
    const n = q.choices.length;
    const gap = Math.min(78, (W - 60) / Math.max(1, n));
    const x0 = W / 2 - (gap * (n - 1)) / 2;
    this.answerDrift = { t: 0, y: ANSWER_Y };
    q.choices.forEach((c, i) => {
      const baseX = x0 + i * gap;
      const sprite = this.add.image(baseX, -40 - i * 18, "pi-answer").setDepth(8);
      const letter = this.add
        .text(baseX, sprite.y, c.letter, { fontFamily: "monospace", fontSize: "20px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(9)
        .setResolution(3);
      this.answers.push({ choiceId: c.id, sprite, letter, baseX, alive: true });
    });
    this.floatText("Aim, then press Space to fire", "#7fe4ff");
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.answers.find((a) => a.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) burst(this, picked.sprite.x, picked.sprite.y, HEX.signal, 30);
      this.spreadUntil = this.time.now + 12000;
      this.floatText("Correct! Spread shot", "#00f5a0");
      this.answers.forEach((a, i) => {
        if (a !== picked) this.time.delayedCall(120 + i * 90, () => this.popAnswer(a, HEX.wire));
      });
      if (picked) this.popAnswer(picked, HEX.signal);
      return;
    }
    if (picked) {
      burst(this, picked.sprite.x, picked.sprite.y, HEX.alert, 22);
      this.popAnswer(picked, HEX.alert);
    }
    this.cameras.main.shake(140, 0.006);
    if (!r.final) {
      this.floatText("Not that one", "#ff8aa0");
      return;
    }
    /* Out of tries: light up the right answer, clear the rest. */
    this.floatText("Here's the right one", "#ffd9a0");
    for (const a of this.answers) {
      if (!a.alive) continue;
      if (r.revealIds.includes(a.choiceId)) {
        a.sprite.setTint(0x00f5a0);
        this.tweens.add({ targets: [a.sprite, a.letter], alpha: 0.4, duration: 220, yoyo: true, repeat: 5 });
      } else {
        this.popAnswer(a, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearAnswers();
  }

  private popAnswer(a: AnswerShip, tint: number) {
    if (!a.alive) return;
    a.alive = false;
    burst(this, a.sprite.x, a.sprite.y, tint, 12);
    this.tweens.add({
      targets: [a.sprite, a.letter],
      alpha: 0,
      scale: 1.6,
      duration: 260,
      onComplete: () => {
        a.sprite.destroy();
        a.letter.destroy();
      },
    });
  }

  private clearAnswers() {
    for (const a of this.answers) {
      this.tweens.killTweensOf([a.sprite, a.letter]);
      a.sprite.destroy();
      a.letter.destroy();
    }
    this.answers = [];
  }

  protected onMarkDone(anchor: string, _correct: boolean, animate: boolean) {
    this.done.add(anchor);
    if (!animate) return; // replay on resume
    if (this.capsule?.anchor === anchor) this.clearCapsule();
    if (anchor === this.waveAnchor) {
      /* The rest of the wave warps out; the next one comes in. */
      for (const e of this.enemies) if (e.alive) this.tweens.add({ targets: e.sprite, alpha: 0, y: e.sprite.y - 40, duration: 500 });
      this.time.delayedCall(1300, () => this.nextWave());
    }
    this.hud();
  }

  private floatText(msg: string, color: string) {
    const t = this.add
      .text(W / 2, SHIP_Y - 60, msg, { fontFamily: "monospace", fontSize: "14px", color, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(20)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 1400, onComplete: () => t.destroy() });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.stars.tilePositionY -= 20 * dt;
    this.stars2.tilePositionY -= 45 * dt;
    if (!this.ready || !this.inputOn) return;

    /* the ship */
    const mv = this.moveVector();
    this.ship.x = Phaser.Math.Clamp(this.ship.x + mv.x * this.speedFor(260) * dt, 22, W - 22);
    this.ship.setAngle(mv.x * 8);
    this.ship.setAlpha(time < this.invulnUntil ? (Math.floor(time / 90) % 2 ? 0.35 : 1) : 1);

    /* auto-fire, except while answers are out: then one shot per press */
    const answersOut = this.answers.some((a) => a.alive);
    const fire = answersOut ? this.interactPressed() && time >= this.fireAt - 130 : time >= this.fireAt;
    if (fire) {
      this.fireAt = time + 230;
      this.sfx("shoot");
      const spread = time < this.spreadUntil;
      for (const vx of spread ? [-90, 0, 90] : [0]) {
        this.shots.push({ sprite: this.add.image(this.ship.x, SHIP_Y - 16, "pi-shot").setDepth(9), vx, aimed: answersOut });
      }
    }

    /* the formation marches; the answers drift while they're out */
    const asking = Boolean(this.worldQuestion) || this.answers.length > 0;
    if (this.enemies.some((e) => e.alive && e.col >= 0)) {
      const entering = this.formation.y < 56;
      if (entering) this.formation.y += 60 * dt;
      else if (!asking) {
        this.formation.x += this.formation.dir * (this.diff.march + this.threat * 4) * dt;
        const xs = this.enemies.filter((e) => e.alive && e.col >= 0).map((e) => this.slotX(e));
        if (Math.max(...xs) > W - 24 || Math.min(...xs) < 24) {
          this.formation.dir *= -1;
          this.formation.y += 12;
        }
        if (this.formation.y > SHIP_Y - 190) this.formation.y = 56; // they never reach you: they're pushed back up
      }
      this.placeFormation();
    }
    if (this.answers.length) {
      this.answerDrift.t += dt;
      this.answerDrift.y = Math.min(this.answerDrift.y + 4 * dt, SHIP_Y - 120);
      for (const [i, a] of this.answers.entries()) {
        if (!a.alive) continue;
        const targetY = this.answerDrift.y + Math.sin(this.answerDrift.t * 1.6 + i) * 10;
        a.sprite.y += (targetY - a.sprite.y) * Math.min(1, dt * 3);
        a.sprite.x = a.baseX + Math.sin(this.answerDrift.t * 0.9) * 18;
        a.letter.setPosition(a.sprite.x, a.sprite.y);
      }
    }

    /* the ? capsule: comes once enough of the wave is down */
    const alive = this.enemies.filter((e) => e.alive && (e.col >= 0 || e.kind === "boss")).length;
    const bossUp = this.enemies.some((e) => e.alive && e.kind === "boss");
    this.moveBossAndDivers(time, dt, asking);
    if (!this.capsule && !asking && !bossUp && this.waveAnchor && !this.done.has(this.waveAnchor) && alive <= Math.ceil(this.waveSize * 0.5)) {
      this.spawnCapsule();
    }
    if (this.capsule) {
      const c = this.capsule;
      c.sprite.x += c.vx * dt;
      if (c.sprite.x < 20 || c.sprite.x > W - 20) c.vx = Math.abs(c.vx) * (c.sprite.x < 20 ? 1 : -1);
      (c.sprite.getData("q") as Phaser.GameObjects.Text).setPosition(c.sprite.x, c.sprite.y);
    }

    /* enemy fire (not while answers are out) */
    if (!asking && alive && time >= this.enemyFireAt) {
      const th = this.threat;
      this.enemyFireAt = time + this.diff.fireEvery * Math.max(0.35, 1 - th * 0.07) * (0.6 + this.rng.frac() * 0.8);
      const shooters = this.enemies.filter((e) => e.alive && e.kind !== "boss");
      const volleys = th >= 5 && this.rng.frac() < 0.4 ? 2 : 1;
      for (let v = 0; v < volleys && shooters.length; v++) {
        const s = shooters[this.rng.between(0, shooters.length - 1)];
        /* from threat 3, some shots are aimed at where you are */
        const aim = th >= 3 && this.rng.frac() < 0.25 + th * 0.05;
        this.fireBullet(s.sprite.x, s.sprite.y + 10, aim ? this.ship.x : s.sprite.x);
      }
    }

    /* move shots and test hits */
    for (const shot of this.shots) {
      shot.sprite.y -= 520 * dt;
      shot.sprite.x += shot.vx * dt;
      const sx = shot.sprite.x;
      const sy = shot.sprite.y;
      let hit = false;
      for (const a of this.answers) {
        if (shot.aimed && a.alive && Math.abs(a.sprite.x - sx) < 22 && Math.abs(a.sprite.y - sy) < 18) {
          hit = true;
          if (this.worldQuestion && this.pickAnswer(a.choiceId)) {
            a.sprite.setTint(0xffffff);
            this.tweens.add({ targets: a.sprite, scale: 1.2, duration: 120, yoyo: true });
          }
          break;
        }
      }
      if (!hit && this.capsule && Math.abs(this.capsule.sprite.x - sx) < 18 && Math.abs(this.capsule.sprite.y - sy) < 12) {
        hit = true;
        if (time - this.capsule.askedAt > 2500) {
          this.capsule.askedAt = time;
          burst(this, this.capsule.sprite.x, this.capsule.sprite.y, HEX.wire, 16);
          this.sfx("power");
          this.requestQuestion(this.capsule.anchor);
        }
      }
      if (!hit) {
        for (const e of this.enemies) {
          const big = e.kind === "boss";
          if (e.alive && Math.abs(e.sprite.x - sx) < (big ? 32 : 13) && Math.abs(e.sprite.y - sy) < (big ? 20 : 10)) {
            hit = true;
            e.hp -= 1;
            if (e.hp > 0) {
              this.sfx("hit");
              e.sprite.setTintFill(0xffffff);
              this.time.delayedCall(60, () => e.sprite.active && e.sprite.clearTint());
              burst(this, sx, sy, HEX.wire, 3);
              break;
            }
            e.alive = false;
            this.sfx("explode");
            this.kills += big ? 10 : 1;
            burst(this, e.sprite.x, e.sprite.y, e.sprite.texture.key === "pi-spam" ? HEX.warn : HEX.alert, big ? 40 : 10);
            if (big) {
              this.cameras.main.shake(250, 0.01);
              this.floatText("C2 bot down!", "#00f5a0");
            }
            if (e.kind === "splitter") this.split(e.sprite.x, e.sprite.y);
            e.sprite.destroy();
            this.hud();
            break;
          }
        }
      }
      if (hit || sy < -20) shot.sprite.setData("dead", true);
    }
    this.shots = this.shots.filter((s) => {
      if (s.sprite.getData("dead")) {
        s.sprite.destroy();
        return false;
      }
      return true;
    });

    for (const b of this.bullets) {
      b.y += (this.diff.bullet + this.threat * 10) * dt;
      b.x += ((b.getData("vx") as number) ?? 0) * dt;
      if (time >= this.invulnUntil && Math.abs(b.x - this.ship.x) < 14 && Math.abs(b.y - SHIP_Y) < 12) {
        b.setData("dead", true);
        this.hitShip(time);
      } else if (b.y > H + 10 || b.x < -10 || b.x > W + 10) b.setData("dead", true);
    }
    this.bullets = this.bullets.filter((b) => {
      if (b.getData("dead")) {
        b.destroy();
        return false;
      }
      return true;
    });

    this.enemies = this.enemies.filter((e) => e.alive || e.col >= 0 || e.kind === "boss");

    /* wave cleared before the capsule was answered: a fresh squad joins */
    if (!alive && this.waveAnchor && !this.done.has(this.waveAnchor) && !asking && !this.capsule) this.spawnCapsule();
  }

  private fireBullet(x: number, y: number, towardX: number) {
    const b = this.add.image(x, y, "pi-ebullet").setDepth(7);
    const speed = this.diff.bullet + this.threat * 10;
    const vx = Phaser.Math.Clamp(((towardX - x) / Math.max(40, SHIP_Y - y)) * speed, -140, 140);
    b.setData("vx", vx);
    this.bullets.push(b);
  }

  /** A splitter breaks into two fragments that dive straight at you. */
  private split(x: number, y: number) {
    for (const dir of [-1, 1]) {
      const sprite = this.add.image(x, y, "pi-mini").setDepth(6);
      this.enemies.push({ sprite, alive: true, col: -1, row: -1, hp: 1, kind: "mini", dive: { t: 0, x0: x, y0: y, dir, fired: true, returns: false } });
    }
  }

  /** Divers swoop at the ship; the mini-boss strafes and fires spreads. */
  private moveBossAndDivers(time: number, dt: number, asking: boolean) {
    const th = this.threat;
    /* pick a new diver now and then (threat 1+) */
    if (!asking && th >= 1 && time >= this.diveAt && this.formation.y >= 56) {
      this.diveAt = time + Math.max(900, 4200 - th * 380) * (0.7 + this.rng.frac() * 0.6);
      const pool = this.enemies.filter((e) => e.alive && e.col >= 0 && !e.dive);
      const count = th >= 6 && this.rng.frac() < 0.5 ? 2 : 1;
      for (let i = 0; i < count && pool.length; i++) {
        const e = pool.splice(this.rng.between(0, pool.length - 1), 1)[0];
        e.dive = { t: 0, x0: e.sprite.x, y0: e.sprite.y, dir: this.ship.x > e.sprite.x ? 1 : -1, fired: false, returns: true };
      }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.kind === "boss") {
        const targetY = 40;
        if (e.sprite.y < targetY) e.sprite.y += 50 * dt;
        e.sprite.x = W / 2 + Math.sin(time / 900) * (W / 2 - 50);
        if (!asking && time >= this.bossFireAt && e.sprite.y >= targetY) {
          this.bossFireAt = time + Math.max(700, 1700 - th * 90);
          for (const off of [-70, 0, 70]) this.fireBullet(e.sprite.x, e.sprite.y + 20, this.ship.x + off);
        }
        continue;
      }
      const d = e.dive;
      if (!d) continue;
      const speed = 150 + th * 14;
      d.t += dt;
      const y = d.y0 + d.t * speed;
      e.sprite.y = y;
      e.sprite.x = Phaser.Math.Clamp(d.x0 + d.dir * Math.sin(d.t * 2.4) * 90 + (this.ship.x - d.x0) * Math.min(1, d.t * 0.5), 12, W - 12);
      if (!d.fired && y > SHIP_Y - 200 && !asking) {
        d.fired = true;
        this.fireBullet(e.sprite.x, e.sprite.y + 8, this.ship.x);
      }
      if (time >= this.invulnUntil && Math.abs(e.sprite.x - this.ship.x) < 18 && Math.abs(e.sprite.y - SHIP_Y) < 14) {
        e.alive = false;
        burst(this, e.sprite.x, e.sprite.y, HEX.alert, 12);
        e.sprite.destroy();
        this.hitShip(time);
        continue;
      }
      if (y > H + 20) {
        if (d.returns) {
          /* back in from the top, to its slot */
          e.dive = null;
          e.sprite.y = -20;
        } else {
          e.alive = false;
          e.sprite.destroy();
        }
      }
    }
  }

  protected onThreatUp(level: number) {
    if (level >= 2) this.floatText(`Threat level ${level}`, "#ffb84d");
    this.hud();
  }

  private hitShip(time: number) {
    this.invulnUntil = time + 1500;
    this.loseLife("hit");
    this.shields -= 1;
    burst(this, this.ship.x, SHIP_Y, HEX.alert, 16);
    this.cameras.main.shake(160, 0.008);
    if (this.shields <= 0) {
      /* No game over: the firewall reboots. Only answers score. */
      this.shields = 3;
      this.spreadUntil = 0;
      if (!this.hasLives) this.floatText("Firewall rebooted", "#ffd9a0");
    }
    this.hud();
  }
}
