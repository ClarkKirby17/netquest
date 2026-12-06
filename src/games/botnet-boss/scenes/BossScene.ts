import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   BOTNET BOSS

   A boss fight in phases, one question per phase. Move in the lower
   third and auto-fire to wear down the command server's firewall
   while dodging its ping floods (the patterns change every phase).
   When the firewall breaks, the boss raises lettered shields, one per
   answer, and auto-fire stops: aim and press Space to shoot one.
   The right shield lets a critical hit through; a wrong one bursts
   and the boss fires back. The pick goes to the server, which grades
   it; the game never knows which shield is right.
   ══════════════════════════════════════════════════════════════ */

const W = 480;
const H = 480;
const BOSS_Y = 70;
const SHIELD_Y = 225; // clear of the question banner at the top
const ZONE_TOP = H - 150; // the player moves in the lower band
const ZONE_BOTTOM = H - 26;
const DIFF = {
  easy: { every: 1600, speed: 105, chip: 4 },
  medium: { every: 1250, speed: 130, chip: 3.2 },
  hard: { every: 950, speed: 155, chip: 2.6 },
} as const;

type Ping = { img: Phaser.GameObjects.Image; vx: number; vy: number; homing: number };
type Laser = { x: number; fireAt: number; endAt: number; warn: Phaser.GameObjects.Rectangle; beam: Phaser.GameObjects.Rectangle | null };
type Drone = { img: Phaser.GameObjects.Image; hp: number; t: number; fireAt: number; lane: number };
/* Attack patterns, unlocked one per phase; later phases mix two. */
const PATTERNS = ["ring", "aimed", "spiral", "wall", "homing", "laser"] as const;
type Pattern = (typeof PATTERNS)[number];
type Shot = { img: Phaser.GameObjects.Image; aimed: boolean };
type Shield = { choiceId: number; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; baseX: number; alive: boolean };

export class BossScene extends BaseAssessmentScene {
  private ship!: Phaser.GameObjects.Image;
  private boss!: Phaser.GameObjects.Image;
  private bossBar!: Phaser.GameObjects.Rectangle;
  private bossBarBack!: Phaser.GameObjects.Rectangle;
  private shots: Shot[] = [];
  private pings: Ping[] = [];
  private shields: Shield[] = [];
  private lasers: Laser[] = [];
  private drones: Drone[] = [];
  private streamUntil = 0;
  private streamAt = 0;
  private raging = false;
  private order: string[] = [];
  private done = new Set<string>();
  private phase = 0; // index into order of the current phase
  private firewall = 100;
  private fireAt = 0;
  private attackAt = 0;
  private spiral = 0;
  private askedAt = -99999;
  private invulnUntil = 0;
  private armor = 3; // module runs: no lives, armor that recharges
  private t = 0;
  private defeated = false;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;
  private stars!: Phaser.GameObjects.TileSprite;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("bb-play", bridge, cfg);
  }

  create() {
    this.diff = DIFF[String(this.cfg.settings.difficulty ?? "easy") as keyof typeof DIFF] ?? DIFF.easy;
    this.order = [...this.cfg.slots]
      .sort((a, b) => Number(a.anchor.split("-")[1]) - Number(b.anchor.split("-")[1]))
      .map((s) => s.anchor);

    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x05030a).fillRect(0, 0, 96, 96);
    for (let i = 0; i < 14; i++) g.fillStyle(0x8a5a9e, 0.25 + (i % 3) * 0.15).fillRect((i * 37) % 96, (i * 71) % 96, 1, 1);
    g.generateTexture("bb-field", 96, 96);
    g.destroy();
    this.stars = this.add.tileSprite(W / 2, H / 2, W * 3, H, "bb-field").setDepth(-10);
    this.add.rectangle(-1, 0, 2, H, 0x3e1322).setOrigin(0, 0).setDepth(-5);
    this.add.rectangle(W - 1, 0, 2, H, 0x3e1322).setOrigin(0, 0).setDepth(-5);
    this.add.rectangle(0, ZONE_TOP - 6, W, 1, 0x00c9ff, 0.18).setOrigin(0, 0).setDepth(-5);

    this.boss = this.add.image(W / 2, BOSS_Y, "bb-boss").setDepth(5);
    this.bossBarBack = this.add.rectangle(W / 2, BOSS_Y + 46, 120, 6, 0x1a0710).setDepth(6);
    this.bossBar = this.add.rectangle(W / 2 - 60, BOSS_Y + 46, 120, 6, 0xff4d6d).setOrigin(0, 0.5).setDepth(7);
    this.ship = this.add.image(W / 2, ZONE_BOTTOM - 20, "bb-ship").setDepth(10);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect(); // replays finished phases into this.done
    this.phase = this.order.findIndex((a) => !this.done.has(a));
    if (this.phase < 0) this.phase = this.order.length;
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
    return this.order[this.phase] ?? null;
  }

  private hud() {
    const n = this.order.length;
    const p = Math.min(this.phase + 1, n);
    const armor = this.hasLives ? "" : ` · armor ${"●".repeat(this.armor)}${"○".repeat(3 - this.armor)}`;
    this.setStatus(this.defeated ? "Botnet down!" : `Phase ${p}/${n} · firewall ${Math.ceil(this.firewall)}% · threat ${Math.floor(this.threat)}${armor}`);
    this.bossBar.width = 120 * (this.firewall / 100);
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    for (const p of this.pings) p.img.destroy();
    this.pings = [];
    this.clearHazards();
    for (const s of this.shots) s.img.destroy(); // nothing already in the air can pick a shield
    this.shots = [];
    this.clearShields();
    const n = q.choices.length;
    const gap = Math.min(80, (W - 60) / Math.max(1, n));
    const x0 = W / 2 - (gap * (n - 1)) / 2;
    q.choices.forEach((c, i) => {
      const baseX = x0 + i * gap;
      const img = this.add.image(this.boss.x, this.boss.y, "bb-shield").setDepth(8).setScale(0.3).setAlpha(0);
      const label = this.add
        .text(baseX, SHIELD_Y, c.letter, { fontFamily: "monospace", fontSize: "20px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(9)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: img, x: baseX, y: SHIELD_Y, scale: 1, alpha: 1, duration: 450, delay: i * 80, ease: "Back.easeOut" });
      this.tweens.add({ targets: label, alpha: 1, duration: 200, delay: 350 + i * 80 });
      this.shields.push({ choiceId: c.id, img, label, baseX, alive: true });
    });
    this.floatText("SHIELDS UP: aim, then press Space", "#7fe4ff");
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    if (r.final) this.askedAt = Number.POSITIVE_INFINITY; // wait for mark-done; don't ask again
    const picked = this.shields.find((s) => s.choiceId === r.choiceId);
    if (r.correct) {
      /* Critical hit: a beam through the right shield into the server. */
      const beam = this.add.rectangle(this.ship.x, (this.ship.y + this.boss.y) / 2, 6, this.ship.y - this.boss.y, 0x7dffd0).setDepth(12);
      this.tweens.add({ targets: beam, alpha: 0, scaleX: 3, duration: 500, onComplete: () => beam.destroy() });
      this.boss.setTint(0xffffff);
      this.time.delayedCall(160, () => this.boss.clearTint());
      burst(this, this.boss.x, this.boss.y, HEX.signal, 36);
      this.cameras.main.shake(260, 0.012);
      this.sfx("explode");
      this.floatText("CRITICAL HIT!", "#00f5a0");
      for (const s of this.shields) this.popShield(s, s === picked ? HEX.signal : HEX.wire);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 20);
      this.popShield(picked, HEX.alert);
    }
    /* Counterattack: a ring of pings from the server. */
    this.ring(14, this.diff.speed * 0.9, this.t);
    this.floatText(r.final ? "The shields held" : "Wrong shield! Counterattack", "#ff8aa0");
    if (r.final) {
      for (const s of this.shields) {
        if (!s.alive) continue;
        if (r.revealIds.includes(s.choiceId)) {
          s.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [s.img, s.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popShield(s, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearShields();
  }

  private popShield(s: Shield, tint: number) {
    if (!s.alive) return;
    s.alive = false;
    burst(this, s.img.x, s.img.y, tint, 10);
    this.tweens.add({ targets: [s.img, s.label], alpha: 0, scale: 1.6, duration: 260, onComplete: () => { s.img.destroy(); s.label.destroy(); } });
  }

  private clearShields() {
    for (const s of this.shields) {
      this.tweens.killTweensOf([s.img, s.label]);
      s.img.destroy();
      s.label.destroy();
    }
    this.shields = [];
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    this.done.add(anchor);
    if (!animate) return; // replay on resume
    if (anchor !== this.anchor) return;
    this.phase += 1;
    this.firewall = 100;
    this.askedAt = -99999;
    this.raging = false;
    this.boss.clearTint();
    this.clearHazards();
    if (this.anchor) this.time.delayedCall(1500, () => this.deployDrones());
    if (!this.anchor) {
      /* Last phase: the server goes down. */
      this.defeated = true;
      this.time.addEvent({ delay: 120, repeat: 10, callback: () => burst(this, this.boss.x + Phaser.Math.Between(-40, 40), this.boss.y + Phaser.Math.Between(-30, 30), HEX.warn, 14) });
      this.tweens.add({ targets: [this.boss, this.bossBar, this.bossBarBack], alpha: 0, duration: 1400, delay: 600 });
      this.floatText("BOTNET DOWN!", "#00f5a0");
    } else {
      this.floatText(correct ? `Phase ${this.phase + 1}: it's angrier now` : `Phase ${this.phase + 1}`, "#ffd9a0");
    }
    this.hud();
  }

  private floatText(msg: string, color: string, y = ZONE_TOP - 30) {
    const t = this.add
      .text(W / 2, y, msg, { fontFamily: "monospace", fontSize: "14px", color, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(20)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 36, alpha: 0, duration: 1500, onComplete: () => t.destroy() });
  }

  /* ─────────────────────────── attacks ─────────────────────────── */

  private fire(angle: number, speed: number, homing = 0, x = this.boss.x, y = this.boss.y + 20) {
    const img = this.add.image(x, y, "bb-ping").setDepth(7);
    if (homing) img.setTint(0xffb84d);
    this.pings.push({ img, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, homing });
  }

  private ring(n: number, speed: number, offset: number) {
    for (let i = 0; i < n; i++) this.fire(offset + (i / n) * Math.PI * 2, speed);
  }

  /** Which patterns this phase uses: a new one each phase, two at once later on. */
  private patterns(): Pattern[] {
    const p = this.phase;
    if (p < PATTERNS.length) return [PATTERNS[p]];
    const a = PATTERNS[p % PATTERNS.length];
    const b = PATTERNS[(p * 7 + 3) % PATTERNS.length];
    return a === b ? [a, PATTERNS[(p + 2) % PATTERNS.length]] : [a, b];
  }

  private get pingSpeed() {
    return this.diff.speed * (1 + this.threat * 0.06) * (this.raging ? 1.15 : 1);
  }

  private attack(time: number) {
    const th = this.threat;
    const speed = this.pingSpeed;
    for (const pat of this.patterns()) {
      switch (pat) {
        case "ring":
          this.ring(10 + Math.round(th * 1.6), speed, this.t);
          break;
        case "aimed": {
          const aim = Math.atan2(this.ship.y - this.boss.y, this.ship.x - this.boss.x);
          const n = 3 + Math.min(4, Math.floor(th / 2));
          for (let i = 0; i < n; i++) this.fire(aim + (i - (n - 1) / 2) * 0.15, speed * 1.2);
          break;
        }
        case "spiral":
          this.streamUntil = time + 1400 + th * 100;
          break;
        case "wall": {
          /* a row of pings with one gap to slip through */
          const slots = Math.floor(W / 26);
          const gapAt = Phaser.Math.Between(1, slots - 4);
          const gap = th >= 6 ? 2 : 3;
          for (let i = 0; i < slots; i++) if (i < gapAt || i >= gapAt + gap) this.fire(Math.PI / 2, speed * 0.75, 0, 13 + i * 26, this.boss.y + 30);
          break;
        }
        case "homing": {
          const n = 2 + Math.min(4, Math.floor(th / 2));
          for (let i = 0; i < n; i++) this.fire(Math.PI / 2 + (i - (n - 1) / 2) * 0.5, speed * 0.7, 2.2);
          break;
        }
        case "laser": {
          /* a telegraphed beam where you are now (two later on) */
          const xs = th >= 5 ? [this.ship.x, Phaser.Math.Between(30, W - 30)] : [this.ship.x];
          for (const x of xs) {
            const warn = this.add.rectangle(x, H / 2 + 60, 2, H, 0xff4d6d, 0.5).setDepth(6);
            this.tweens.add({ targets: warn, alpha: 0.15, duration: 120, yoyo: true, repeat: -1 });
            this.lasers.push({ x, fireAt: time + 750, endAt: time + 1300, warn, beam: null });
          }
          break;
        }
      }
    }
  }

  /** The botnet's drones: they strafe the middle band and shoot at you (threat 3+). */
  private deployDrones() {
    if (!this.anchor || this.defeated || this.worldQuestion) return;
    const n = this.threat >= 3 ? 1 + Math.floor((this.threat - 3) / 3) : 0;
    for (let i = 0; i < Math.min(3, n); i++) {
      const img = this.add.image(this.boss.x, this.boss.y, "bb-drone").setDepth(8);
      this.drones.push({ img, hp: 3, t: i * 2, fireAt: this.time.now + 1500 + i * 500, lane: 150 + i * 40 });
    }
    if (n > 0) this.floatText(n > 1 ? "Drones deployed!" : "Drone deployed!", "#ff8aa0", BOSS_Y + 70);
  }

  private clearHazards() {
    for (const l of this.lasers) {
      l.warn.destroy();
      l.beam?.destroy();
    }
    this.lasers = [];
    for (const d of this.drones) d.img.destroy();
    this.drones = [];
    this.streamUntil = 0;
  }

  protected onThreatUp(level: number) {
    if (level >= 2 && !this.defeated) this.floatText(`Threat level ${level}`, "#ffb84d", BOSS_Y + 90);
    this.hud();
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.t += dt;
    this.stars.tilePositionY -= 18 * dt;
    if (!this.ready || !this.inputOn) return;

    /* the ship: free movement inside the lower band */
    const mv = this.moveVector();
    const sp = this.speedFor(230);
    this.ship.x = Phaser.Math.Clamp(this.ship.x + mv.x * sp * dt, 18, W - 18);
    this.ship.y = Phaser.Math.Clamp(this.ship.y + mv.y * sp * dt, ZONE_TOP, ZONE_BOTTOM);
    this.ship.setAngle(mv.x * 10);
    this.ship.setAlpha(time < this.invulnUntil ? (Math.floor(time / 90) % 2 ? 0.35 : 1) : 1);

    /* the boss drifts side to side */
    if (!this.defeated) {
      this.boss.x = W / 2 + Math.sin(this.t * 0.7) * 120;
      this.bossBarBack.x = this.boss.x;
      this.bossBar.x = this.boss.x - 60;
    }

    const shieldsOut = this.shields.some((s) => s.alive);
    const asking = Boolean(this.worldQuestion) || shieldsOut;

    /* firing: auto while fighting; one aimed shot per press while shields are up */
    const fire = shieldsOut ? this.interactPressed() && time >= this.fireAt - 130 : !this.defeated && time >= this.fireAt;
    if (fire) {
      this.fireAt = time + 200;
      this.sfx("shoot");
      this.shots.push({ img: this.add.image(this.ship.x, this.ship.y - 16, "bb-shot").setDepth(9), aimed: shieldsOut });
    }

    /* the boss attacks while its firewall holds */
    if (!asking && !this.defeated && this.anchor && this.firewall > 0 && time >= this.attackAt) {
      this.attackAt = time + Math.max(500, this.diff.every * (1 - this.threat * 0.05)) * (this.raging ? 0.7 : 1);
      this.attack(time);
    }
    /* spiral stream */
    if (!asking && time < this.streamUntil && time >= this.streamAt) {
      this.streamAt = time + Math.max(55, 110 - this.threat * 5);
      const arms = this.threat >= 6 ? 3 : 2;
      for (let i = 0; i < arms; i++) this.fire(this.spiral + (i * Math.PI * 2) / arms, this.pingSpeed * 0.85);
      this.spiral += 0.28;
    }
    this.updateHazards(time, dt, asking);

    /* firewall broken: call this phase's question (again after a pause if refused) */
    if (!asking && this.anchor && this.firewall <= 0 && !this.done.has(this.anchor) && time - this.askedAt > 2500 && this.askedAt !== Number.POSITIVE_INFINITY) {
      this.askedAt = time;
      this.requestQuestion(this.anchor);
    }

    /* the shields bob in front of the server */
    for (const [i, s] of this.shields.entries()) {
      if (!s.alive || this.tweens.isTweening(s.img)) continue;
      s.img.x = s.baseX + Math.sin(this.t * 1.2 + i) * 10;
      s.img.y = SHIELD_Y + Math.cos(this.t * 1.6 + i) * 6;
      s.label.setPosition(s.img.x, s.img.y);
    }

    /* shots */
    for (const shot of this.shots) {
      shot.img.y -= 520 * dt;
      const sx = shot.img.x;
      const sy = shot.img.y;
      let hit = false;
      for (const s of this.shields) {
        if (shot.aimed && s.alive && Math.abs(s.img.x - sx) < 22 && Math.abs(s.img.y - sy) < 18) {
          hit = true;
          if (this.worldQuestion && this.pickAnswer(s.choiceId)) {
            s.img.setTint(0xffffff);
            this.tweens.add({ targets: s.img, scale: 1.2, duration: 120, yoyo: true });
          }
          break;
        }
      }
      if (!hit && !asking) {
        for (const d of this.drones) {
          if (d.hp > 0 && Math.abs(d.img.x - sx) < 14 && Math.abs(d.img.y - sy) < 12) {
            hit = true;
            d.hp -= 1;
            d.img.setTintFill(0xffffff);
            this.time.delayedCall(60, () => d.img.active && d.img.clearTint());
            if (d.hp <= 0) {
              this.sfx("explode");
              burst(this, d.img.x, d.img.y, HEX.alert, 14);
              d.img.destroy();
            }
            break;
          }
        }
        this.drones = this.drones.filter((d) => d.hp > 0);
      }
      if (!hit && !this.defeated && !asking && Math.abs(this.boss.x - sx) < 44 && Math.abs(this.boss.y - sy) < 34) {
        hit = true;
        if (this.firewall > 0) {
          this.firewall = Math.max(0, this.firewall - this.diff.chip / (1 + this.threat * 0.04));
          if (!this.raging && this.firewall > 0 && this.firewall < 35 && this.threat >= 2) {
            this.raging = true;
            this.boss.setTint(0xff8aa0);
            this.floatText("The server is raging!", "#ff4d6d", BOSS_Y + 70);
          }
          burst(this, sx, sy, HEX.alert, 4);
          this.sfx("hit");
          if (this.firewall === 0) {
            this.sfx("break");
            this.floatText("Firewall down!", "#ffd9a0", BOSS_Y + 70);
            this.boss.setTint(0x7fe4ff);
            this.time.delayedCall(220, () => this.boss.clearTint());
          }
          this.hud();
        }
      }
      if (hit || sy < -20) shot.img.setData("dead", true);
    }
    this.shots = this.shots.filter((s) => (s.img.getData("dead") ? (s.img.destroy(), false) : true));

    /* pings */
    for (const p of this.pings) {
      if (p.homing > 0) {
        /* steer toward the ship for a while, with a limited turn */
        p.homing -= dt;
        const sp = Math.hypot(p.vx, p.vy);
        const cur = Math.atan2(p.vy, p.vx);
        const want = Math.atan2(this.ship.y - p.img.y, this.ship.x - p.img.x);
        const turn = Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - cur), -1.6 * dt, 1.6 * dt);
        p.vx = Math.cos(cur + turn) * sp;
        p.vy = Math.sin(cur + turn) * sp;
        if (p.homing <= 0) p.img.clearTint();
      }
      p.img.x += p.vx * dt;
      p.img.y += p.vy * dt;
      if (time >= this.invulnUntil && Math.abs(p.img.x - this.ship.x) < 10 && Math.abs(p.img.y - this.ship.y) < 10) {
        p.img.setData("dead", true);
        this.hitShip(time);
      } else if (p.img.x < -20 || p.img.x > W + 20 || p.img.y < -20 || p.img.y > H + 20) p.img.setData("dead", true);
    }
    this.pings = this.pings.filter((p) => (p.img.getData("dead") ? (p.img.destroy(), false) : true));
  }

  private updateHazards(time: number, dt: number, asking: boolean) {
    for (const l of this.lasers) {
      if (!l.beam && time >= l.fireAt) {
        l.warn.setVisible(false);
        l.beam = this.add.rectangle(l.x, H / 2 + 60, 16, H, 0xff4d6d, 0.85).setDepth(6);
        this.sfx("alarm");
        this.cameras.main.shake(120, 0.004);
      }
      if (l.beam && time < l.endAt && time >= this.invulnUntil && Math.abs(this.ship.x - l.x) < 14) this.hitShip(time);
    }
    this.lasers = this.lasers.filter((l) => {
      if (time < l.endAt) return true;
      l.warn.destroy();
      l.beam?.destroy();
      return false;
    });
    for (const d of this.drones) {
      d.t += dt;
      d.img.x = W / 2 + Math.sin(d.t * 0.9) * (W / 2 - 40);
      d.img.y = d.lane + Math.sin(d.t * 1.8) * 25;
      if (!asking && time >= d.fireAt) {
        d.fireAt = time + Math.max(900, 2000 - this.threat * 100);
        const aim = Math.atan2(this.ship.y - d.img.y, this.ship.x - d.img.x);
        this.fire(aim, this.pingSpeed * 0.9, 0, d.img.x, d.img.y + 8);
      }
    }
  }

  private hitShip(time: number) {
    this.invulnUntil = time + 1400;
    this.loseLife("ping");
    burst(this, this.ship.x, this.ship.y, HEX.alert, 16);
    this.cameras.main.shake(160, 0.008);
    if (!this.hasLives) {
      /* Module runs: armor that recharges, never a game over. */
      this.armor -= 1;
      if (this.armor <= 0) {
        this.armor = 3;
        this.floatText("Armor recharged", "#ffd9a0");
      }
      this.hud();
    }
  }
}
