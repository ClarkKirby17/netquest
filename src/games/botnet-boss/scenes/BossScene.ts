import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   BOTNET BOSS

   A shoot-'em-up in cycles. Each cycle: a swarm of infected drones
   flies in and takes formation (some dive at you), then an elite
   drone, then the botnet's command server itself, whose attack pattern
   changes every cycle (ring, aimed spread, spiral, wall with a gap,
   homing pings, lasers; later two at once). Break its firewall and
   the next, harder cycle begins. Move in the lower band; you fire on
   your own.

   Questions don't interrupt the fight. Every minute or so of play
   (the pacing setting) a ? capsule floats into your band: fly into it
   when you're ready (it opens by itself after ~20 s). The fight
   freezes, lettered shields appear: aim and press Space to shoot one
   (auto-fire stops, so nothing gets picked by accident). The right
   shield sends a critical hit through everything on screen; a wrong
   one bursts and the botnet fires back. The pick goes to the server.
   After the last question: a final boss, then the run ends.
   ══════════════════════════════════════════════════════════════ */

const W = 480;
const H = 480;
const BOSS_Y = 70;
const SHIELD_Y = 225; // clear of the question banner at the top
const ZONE_TOP = H - 150; // the player moves in the lower band
const ZONE_BOTTOM = H - 26;
const DIFF = {
  easy: { every: 1600, speed: 105, chip: 4, swarm: 6 },
  medium: { every: 1250, speed: 130, chip: 3.2, swarm: 8 },
  hard: { every: 950, speed: 155, chip: 2.6, swarm: 10 },
} as const;

type Ping = { img: Phaser.GameObjects.Image; vx: number; vy: number; homing: number };
type Laser = { x: number; fireAt: number; endAt: number; warn: Phaser.GameObjects.Rectangle; beam: Phaser.GameObjects.Rectangle | null };
/* Swarm drones: fly in along a curve to a formation slot, then hover; some dive. */
type Minion = {
  img: Phaser.GameObjects.Image;
  hp: number;
  slotX: number;
  slotY: number;
  t: number;
  enter: { x0: number; y0: number; until: number; start: number };
  dive: { t: number; x0: number; y0: number } | null;
  fireAt: number;
};
const PATTERNS = ["ring", "aimed", "spiral", "wall", "homing", "laser"] as const;
type Pattern = (typeof PATTERNS)[number];
type Shot = { img: Phaser.GameObjects.Image; aimed: boolean };
type Shield = { choiceId: number; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; baseX: number; alive: boolean };
type Stage = "swarm" | "elite" | "boss" | "break";

export class BossScene extends BaseAssessmentScene {
  private ship!: Phaser.GameObjects.Image;
  private boss!: Phaser.GameObjects.Image;
  private bossBar!: Phaser.GameObjects.Rectangle;
  private bossBarBack!: Phaser.GameObjects.Rectangle;
  private elite: { img: Phaser.GameObjects.Image; hp: number; max: number; fireAt: number } | null = null;
  private shots: Shot[] = [];
  private pings: Ping[] = [];
  private shields: Shield[] = [];
  private lasers: Laser[] = [];
  private minions: Minion[] = [];
  private toSpawn = 0;
  private swarmIdx = 0;
  private spawnAt = 0;
  private diveAt = 0;
  private capsule: { img: Phaser.GameObjects.Image; anchor: string; askedAt: number; baseX: number } | null = null;
  private stage: Stage = "break";
  private cycle = 0;
  private streamUntil = 0;
  private streamAt = 0;
  private raging = false;
  private firewall = 100;
  private fireAt = 0;
  private attackAt = 0;
  private spiral = 0;
  private invulnUntil = 0;
  private armor = 3; // module runs: no lives, armor that recharges
  private t = 0;
  private hudAt = 0;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;
  private stars!: Phaser.GameObjects.TileSprite;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("bb-play", bridge, cfg);
  }

  create() {
    this.timed = true;
    this.diff = DIFF[this.difficulty];

    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x05030a).fillRect(0, 0, 96, 96);
    for (let i = 0; i < 14; i++) g.fillStyle(0x8a5a9e, 0.25 + (i % 3) * 0.15).fillRect((i * 37) % 96, (i * 71) % 96, 1, 1);
    g.generateTexture("bb-field", 96, 96);
    g.destroy();
    this.stars = this.add.tileSprite(W / 2, H / 2, W * 3, H, "bb-field").setDepth(-10);
    this.add.rectangle(-1, 0, 2, H, 0x3e1322).setOrigin(0, 0).setDepth(-5);
    this.add.rectangle(W - 1, 0, 2, H, 0x3e1322).setOrigin(0, 0).setDepth(-5);
    this.add.rectangle(0, ZONE_TOP - 6, W, 1, 0x00c9ff, 0.18).setOrigin(0, 0).setDepth(-5);

    this.boss = this.add.image(W / 2, -80, "bb-boss").setDepth(5).setAlpha(0);
    this.bossBarBack = this.add.rectangle(W / 2, BOSS_Y + 46, 120, 6, 0x1a0710).setDepth(6).setVisible(false);
    this.bossBar = this.add.rectangle(W / 2 - 60, BOSS_Y + 46, 120, 6, 0xff4d6d).setOrigin(0, 0.5).setDepth(7).setVisible(false);
    this.ship = this.add.image(W / 2, ZONE_BOTTOM - 20, "bb-ship").setDepth(10);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    this.time.delayedCall(1200, () => this.startSwarm());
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
    const n = this.questionOrder.length;
    const armor = this.hasLives ? "" : ` · armor ${"●".repeat(this.armor)}${"○".repeat(3 - this.armor)}`;
    const stage =
      this.stage === "swarm"
        ? `swarm ${this.minions.length + this.toSpawn}`
        : this.stage === "elite"
          ? "elite drone"
          : this.stage === "boss"
            ? `boss firewall ${Math.ceil(this.firewall)}%`
            : "incoming…";
    const auto = this.autoOpenIn;
    const q = this.worldQuestion
      ? "shoot the right shield (Space)"
      : this.allAnswered
        ? "final boss!"
        : this.capsule
          ? `? capsule: fly into it${auto !== null ? ` (${auto}s)` : ""}`
          : `next question in ${this.secondsToQuestion}s`;
    this.setStatus(`Cycle ${this.cycle + 1} · ${stage} · questions ${this.answeredCount}/${n} · ${q} · threat ${Math.floor(this.threat)}${armor}`);
    this.bossBar.width = 120 * (this.firewall / 100);
  }

  /* ───────────────────────────── stages ───────────────────────────── */

  private startSwarm() {
    this.stage = "swarm";
    this.swarmIdx = 0;
    this.toSpawn = this.diff.swarm + this.cycle * 2 + Math.floor(this.threat * 1.5);
    this.spawnAt = this.time.now + 300;
    this.diveAt = this.time.now + 4000;
    this.floatText(`Cycle ${this.cycle + 1}: the swarm`, "#ffd9a0", BOSS_Y + 90);
    this.hud();
  }

  private spawnMinion() {
    const cols = 6;
    const slot = this.swarmIdx++ % 18;
    const slotX = 70 + (slot % cols) * ((W - 140) / (cols - 1));
    const slotY = 95 + Math.floor(slot / cols) * 34;
    const fromLeft = Math.random() < 0.5;
    const img = this.add.image(fromLeft ? -20 : W + 20, Phaser.Math.Between(40, 140), "bb-drone").setDepth(8);
    const now = this.time.now;
    this.minions.push({ img, hp: 2, slotX, slotY, t: Math.random() * 6, enter: { x0: img.x, y0: img.y, start: now, until: now + 1300 }, dive: null, fireAt: now + Phaser.Math.Between(1500, 3500) });
  }

  private startElite() {
    this.stage = "elite";
    const max = 22 + this.cycle * 8 + Math.round(this.threat * 3);
    const img = this.add.image(W / 2, -40, "bb-drone").setScale(2.4).setTint(0xffb0c0).setDepth(8);
    this.tweens.add({ targets: img, y: 110, duration: 900, ease: "Quad.easeOut" });
    this.elite = { img, hp: max, max, fireAt: this.time.now + 1500 };
    this.floatText("Elite drone!", "#ff8aa0", BOSS_Y + 90);
    this.hud();
  }

  private startBoss() {
    this.stage = "boss";
    this.firewall = 100;
    this.raging = false;
    this.boss.clearTint().setAlpha(1).setPosition(W / 2, -80);
    this.tweens.add({ targets: this.boss, y: BOSS_Y, duration: 1200, ease: "Quad.easeOut" });
    this.bossBar.setVisible(true);
    this.bossBarBack.setVisible(true);
    this.attackAt = this.time.now + 2000;
    this.floatText(this.allAnswered ? "FINAL BOSS: the command server" : "The command server!", "#ff4d6d", BOSS_Y + 90);
    this.hud();
  }

  private bossDown() {
    this.stage = "break";
    this.clearHazards();
    this.sfx("explode");
    this.time.addEvent({ delay: 120, repeat: 10, callback: () => burst(this, this.boss.x + Phaser.Math.Between(-40, 40), this.boss.y + Phaser.Math.Between(-30, 30), HEX.warn, 14) });
    this.tweens.add({ targets: this.boss, alpha: 0, duration: 1200, delay: 500 });
    this.bossBar.setVisible(false);
    this.bossBarBack.setVisible(false);
    this.floatText("Server down! The botnet regroups…", "#00f5a0", BOSS_Y + 90);
    this.cycle += 1;
    this.time.delayedCall(3500, () => this.startSwarm());
    this.hud();
  }

  /** Last question answered: straight to a final boss. */
  protected onAllAnswered() {
    if (this.stage !== "boss") {
      for (const m of this.minions) m.img.destroy();
      this.minions = [];
      this.toSpawn = 0;
      this.elite?.img.destroy();
      this.elite = null;
      this.time.delayedCall(600, () => this.startBoss());
    }
    this.hud();
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  private showCapsule(anchor: string) {
    const baseX = Phaser.Math.Between(60, W - 60);
    const img = this.add.image(baseX, ZONE_TOP + 40, "bb-q").setDepth(9);
    this.tweens.add({ targets: img, scale: { from: 0.85, to: 1.15 }, duration: 400, yoyo: true, repeat: -1 });
    this.capsule = { img, anchor, askedAt: -99999, baseX };
    this.floatText("A ? capsule: fly into it when you're ready", "#ffd166");
  }

  private clearCapsule() {
    if (!this.capsule) return;
    this.tweens.killTweensOf(this.capsule.img);
    this.capsule.img.destroy();
    this.capsule = null;
  }

  protected onWorldQuestion(q: WorldQuestion) {
    const from = this.capsule ? { x: this.capsule.img.x, y: this.capsule.img.y } : { x: W / 2, y: 40 };
    this.clearCapsule();
    for (const p of this.pings) p.img.destroy();
    this.pings = [];
    for (const l of this.lasers) {
      l.warn.destroy();
      l.beam?.destroy();
    }
    this.lasers = [];
    this.streamUntil = 0;
    for (const s of this.shots) s.img.destroy(); // nothing already in the air can pick a shield
    this.shots = [];
    this.clearShields();
    const n = q.choices.length;
    const gap = Math.min(80, (W - 60) / Math.max(1, n));
    const x0 = W / 2 - (gap * (n - 1)) / 2;
    q.choices.forEach((c, i) => {
      const baseX = x0 + i * gap;
      const img = this.add.image(from.x, from.y, "bb-shield").setDepth(8).setScale(0.3).setAlpha(0);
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
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.shields.find((s) => s.choiceId === r.choiceId);
    if (r.correct) {
      /* Critical hit: a beam through everything on screen. */
      const beam = this.add.rectangle(this.ship.x, this.ship.y / 2, 8, this.ship.y, 0x7dffd0).setDepth(12);
      this.tweens.add({ targets: beam, alpha: 0, scaleX: 4, duration: 500, onComplete: () => beam.destroy() });
      for (const m of this.minions) burst(this, m.img.x, m.img.y, HEX.signal, 8);
      for (const m of this.minions) m.img.destroy();
      this.minions = [];
      if (this.elite) {
        this.elite.hp = Math.max(1, Math.round(this.elite.hp * 0.4));
        burst(this, this.elite.img.x, this.elite.img.y, HEX.signal, 24);
      }
      if (this.stage === "boss") {
        this.firewall = Math.max(1, this.firewall - 40);
        this.boss.setTint(0xffffff);
        this.time.delayedCall(160, () => this.boss.clearTint());
        burst(this, this.boss.x, this.boss.y, HEX.signal, 36);
      }
      this.cameras.main.shake(260, 0.012);
      this.sfx("explode");
      this.floatText("CRITICAL HIT!", "#00f5a0");
      for (const s of this.shields) this.popShield(s, s === picked ? HEX.signal : HEX.wire);
      this.hud();
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 20);
      this.popShield(picked, HEX.alert);
    }
    /* Counterattack: a ring of pings. */
    const src = this.stage === "boss" ? this.boss : this.elite?.img;
    this.ring(14, this.diff.speed * 0.9, this.t, src?.x ?? W / 2, (src?.y ?? 60) + 20);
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
    this.hud();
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

  protected onMarkDone(anchor: string, _correct: boolean, animate: boolean) {
    if (!animate) return; // replay on resume
    if (this.capsule?.anchor === anchor) this.clearCapsule();
    this.hud();
  }

  protected onThreatUp(level: number) {
    if (level >= 2) this.floatText(`Threat level ${level}`, "#ffb84d", BOSS_Y + 110);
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

  private ring(n: number, speed: number, offset: number, x = this.boss.x, y = this.boss.y + 20) {
    for (let i = 0; i < n; i++) this.fire(offset + (i / n) * Math.PI * 2, speed, 0, x, y);
  }

  /** The boss's patterns this cycle: a new one each cycle, two at once later on. */
  private patterns(): Pattern[] {
    const p = this.cycle;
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

  private clearHazards() {
    for (const l of this.lasers) {
      l.warn.destroy();
      l.beam?.destroy();
    }
    this.lasers = [];
    this.streamUntil = 0;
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

    const shieldsOut = this.shields.some((s) => s.alive);
    const calm = Boolean(this.worldQuestion) || shieldsOut;

    /* firing: auto while fighting; one aimed shot per press while shields are up */
    const fire = shieldsOut ? this.interactPressed() && time >= this.fireAt - 130 : time >= this.fireAt;
    if (fire) {
      this.fireAt = time + 200;
      this.sfx("shoot");
      this.shots.push({ img: this.add.image(this.ship.x, this.ship.y - 16, "bb-shot").setDepth(9), aimed: shieldsOut });
    }

    if (!calm) {
      this.updateSwarm(time, dt);
      this.updateElite(time, dt);
      this.updateBoss(time);
    }
    this.updateLasers(time);

    /* a question is due: the ? capsule floats in your band; fly into it */
    const due = this.dueAnchor;
    if (due && !this.capsule && !calm) this.showCapsule(due);
    if (this.capsule) {
      const c = this.capsule;
      c.img.x = c.baseX + Math.sin(this.t * 0.9) * 50;
      if (time - c.askedAt > 2500 && Math.abs(c.img.x - this.ship.x) < 22 && Math.abs(c.img.y - this.ship.y) < 22) {
        c.askedAt = time;
        burst(this, c.img.x, c.img.y, HEX.warn, 16);
        this.sfx("power");
        this.requestQuestion(c.anchor);
      }
    }

    /* the shields bob in front of you */
    for (const [i, s] of this.shields.entries()) {
      if (!s.alive || this.tweens.isTweening(s.img)) continue;
      s.img.x = s.baseX + Math.sin(this.t * 1.2 + i) * 10;
      s.img.y = SHIELD_Y + Math.cos(this.t * 1.6 + i) * 6;
      s.label.setPosition(s.img.x, s.img.y);
    }

    this.updateShots(dt, calm);
    this.updatePings(time, dt, calm);

    if (time - this.hudAt > 500) {
      this.hudAt = time;
      this.hud();
    }
  }

  private updateSwarm(time: number, dt: number) {
    if (this.stage !== "swarm") return;
    const th = this.threat;
    /* fly in, a few at a time */
    if (this.toSpawn > 0 && time >= this.spawnAt && this.minions.length < 8 + Math.floor(th)) {
      this.toSpawn -= 1;
      this.spawnMinion();
      this.spawnAt = time + Math.max(250, 650 - th * 40);
    }
    /* now and then one dives at you (from threat 1) */
    if (th >= 1 && time >= this.diveAt) {
      this.diveAt = time + Math.max(1100, 3800 - th * 300);
      const pool = this.minions.filter((m) => !m.dive && time > m.enter.until);
      const m = pool[Phaser.Math.Between(0, Math.max(0, pool.length - 1))];
      if (m) m.dive = { t: 0, x0: m.img.x, y0: m.img.y };
    }
    const speed = this.pingSpeed;
    for (const m of this.minions) {
      m.t += dt;
      if (time < m.enter.until) {
        /* entering along a curve */
        const k = (time - m.enter.start) / (m.enter.until - m.enter.start);
        const e = Phaser.Math.Easing.Sine.Out(k);
        m.img.x = Phaser.Math.Linear(m.enter.x0, m.slotX, e) + Math.sin(k * Math.PI) * 40;
        m.img.y = Phaser.Math.Linear(m.enter.y0, m.slotY, e);
      } else if (m.dive) {
        m.dive.t += dt;
        m.img.y = m.dive.y0 + m.dive.t * (160 + th * 12);
        m.img.x = m.dive.x0 + Math.sin(m.dive.t * 2.5) * 70 + (this.ship.x - m.dive.x0) * Math.min(1, m.dive.t * 0.6);
        if (time >= this.invulnUntil && Math.abs(m.img.x - this.ship.x) < 16 && Math.abs(m.img.y - this.ship.y) < 14) {
          m.hp = 0;
          burst(this, m.img.x, m.img.y, HEX.alert, 10);
          this.hitShip(time);
        }
        if (m.img.y > H + 20) {
          /* back in from the top, to its slot */
          m.dive = null;
          m.enter = { x0: m.slotX, y0: -20, start: time, until: time + 900 };
        }
      } else {
        m.img.x = m.slotX + Math.sin(this.t * 0.8) * 30;
        m.img.y = m.slotY + Math.sin(m.t * 2) * 4;
      }
      /* they shoot at you */
      if (!m.dive && time > m.enter.until && time >= m.fireAt) {
        m.fireAt = time + Math.max(1400, 4200 - th * 280) * Phaser.Math.FloatBetween(0.7, 1.3);
        const aim = Math.atan2(this.ship.y - m.img.y, this.ship.x - m.img.x) + Phaser.Math.FloatBetween(-0.15, 0.15);
        this.fire(aim, speed * 0.9, 0, m.img.x, m.img.y + 8);
      }
    }
    this.minions = this.minions.filter((m) => (m.hp > 0 ? true : (m.img.destroy(), false)));
    if (!this.toSpawn && !this.minions.length) this.startElite();
  }

  private updateElite(time: number, dt: number) {
    const e = this.elite;
    if (this.stage !== "elite" || !e) return;
    e.img.x = W / 2 + Math.sin(this.t * 0.9) * 160;
    e.img.angle += dt * 20;
    if (time >= e.fireAt && e.img.y > 80) {
      const th = this.threat;
      e.fireAt = time + Math.max(800, 1700 - th * 90);
      const aim = Math.atan2(this.ship.y - e.img.y, this.ship.x - e.img.x);
      if (Math.random() < 0.5) for (let i = -2; i <= 2; i++) this.fire(aim + i * 0.18, this.pingSpeed, 0, e.img.x, e.img.y + 16);
      else this.ring(8 + Math.floor(th), this.pingSpeed * 0.85, this.t, e.img.x, e.img.y + 10);
    }
  }

  private updateBoss(time: number) {
    if (this.stage !== "boss") return;
    this.boss.x = W / 2 + Math.sin(this.t * 0.7) * 120;
    this.bossBarBack.x = this.boss.x;
    this.bossBar.x = this.boss.x - 60;
    if (this.firewall > 0 && time >= this.attackAt && this.boss.y >= BOSS_Y - 2) {
      this.attackAt = time + Math.max(500, this.diff.every * (1 - this.threat * 0.05)) * (this.raging ? 0.7 : 1);
      this.attack(time);
    }
    if (time < this.streamUntil && time >= this.streamAt) {
      this.streamAt = time + Math.max(55, 110 - this.threat * 5);
      const arms = this.threat >= 6 ? 3 : 2;
      for (let i = 0; i < arms; i++) this.fire(this.spiral + (i * Math.PI * 2) / arms, this.pingSpeed * 0.85);
      this.spiral += 0.28;
    }
  }

  private updateLasers(time: number) {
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
  }

  private updateShots(dt: number, calm: boolean) {
    for (const shot of this.shots) {
      shot.img.y -= 520 * dt;
      const sx = shot.img.x;
      const sy = shot.img.y;
      let hit = false;
      for (const s of this.shields) {
        /* only shields that have settled in place can be picked */
        if (shot.aimed && s.alive && !this.tweens.isTweening(s.img) && Math.abs(s.img.x - sx) < 22 && Math.abs(s.img.y - sy) < 18) {
          hit = true;
          if (this.worldQuestion && this.pickAnswer(s.choiceId)) {
            s.img.setTint(0xffffff);
            this.tweens.add({ targets: s.img, scale: 1.2, duration: 120, yoyo: true });
          }
          break;
        }
      }
      if (!hit && !calm) {
        for (const m of this.minions) {
          if (m.hp > 0 && Math.abs(m.img.x - sx) < 14 && Math.abs(m.img.y - sy) < 12) {
            hit = true;
            m.hp -= 1;
            if (m.hp > 0) {
              this.sfx("hit");
              m.img.setTintFill(0xffffff);
              this.time.delayedCall(60, () => m.img.active && m.img.clearTint());
            } else {
              this.sfx("explode");
              burst(this, m.img.x, m.img.y, HEX.alert, 12);
            }
            break;
          }
        }
      }
      const e = this.elite;
      if (!hit && !calm && e && Math.abs(e.img.x - sx) < 26 && Math.abs(e.img.y - sy) < 20) {
        hit = true;
        e.hp -= 1;
        this.sfx("hit");
        e.img.setTintFill(0xffffff);
        this.time.delayedCall(50, () => e.img.active && e.img.setTint(0xffb0c0));
        if (e.hp <= 0) {
          this.sfx("explode");
          burst(this, e.img.x, e.img.y, HEX.alert, 30);
          e.img.destroy();
          this.elite = null;
          this.time.delayedCall(900, () => this.startBoss());
        }
      }
      if (!hit && !calm && this.stage === "boss" && Math.abs(this.boss.x - sx) < 44 && Math.abs(this.boss.y - sy) < 34) {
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
          if (this.firewall === 0) this.bossDown();
          this.hud();
        }
      }
      if (hit || sy < -20) shot.img.setData("dead", true);
    }
    this.shots = this.shots.filter((s) => (s.img.getData("dead") ? (s.img.destroy(), false) : true));
  }

  private updatePings(time: number, dt: number, calm: boolean) {
    if (calm) return;
    for (const p of this.pings) {
      if (p.homing > 0) {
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
