import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   PACKET STORM

   A top-down twin-stick shooter, one question per wave. Move with
   WASD (or the joystick), aim with the mouse and click / hold to fire
   (on touch: tap where to shoot; the arrow keys also fire that way).
   Your gun holds 24 rounds and reloads (R, or by itself when empty).

   Malware swarms in from every side: rushers charge, shooters keep
   their distance and fire, splitters burst into minis, armored
   trojans soak up hits, and each wave ends with a carrier. Kills
   sometimes drop power-ups: spread, rapid, pierce, shield.

   Waves keep coming at their own pace. Every minute or so of play
   (the pacing setting) a ? data node appears: shoot it when you're
   ready (it opens by itself after ~20 s). The swarm freezes, lettered
   targets appear below the question banner, your gun switches to
   single shots and only a shot you aim can pick: shoot the right
   answer. A right answer drops a power-up and a shield. After the last
   question: a final wave, then the run ends. The pick goes to the server, which grades it; the game
   never knows which target is right. Getting hit costs a heart in
   arcade runs (module runs: armor that recharges, never a game over).
   ══════════════════════════════════════════════════════════════ */

const W = 640;
const H = 480;
const MAG = 24;
const RELOAD_MS = 1100;
const TARGET_TOP = 230; // answer targets sit below the question banner
/* count: malware per wave; alive: how many may be on screen at once (+ threat). */
const DIFF = {
  easy: { count: 8, alive: 4, speed: 1, fire: 2600 },
  medium: { count: 10, alive: 5, speed: 1.1, fire: 2200 },
  hard: { count: 13, alive: 6, speed: 1.2, fire: 1800 },
} as const;

type Kind = "rusher" | "shooter" | "splitter" | "mini" | "armor" | "carrier";
const STATS: Record<Kind, { tex: string; hp: number; speed: number; r: number; score: number }> = {
  rusher: { tex: "ps-rusher", hp: 1, speed: 85, r: 9, score: 1 },
  shooter: { tex: "ps-shooter", hp: 2, speed: 60, r: 11, score: 2 },
  splitter: { tex: "ps-splitter", hp: 2, speed: 65, r: 10, score: 2 },
  mini: { tex: "ps-mini", hp: 1, speed: 120, r: 6, score: 1 },
  armor: { tex: "ps-armor", hp: 5, speed: 40, r: 13, score: 4 },
  carrier: { tex: "ps-carrier", hp: 16, speed: 30, r: 26, score: 10 },
};
type Power = "spread" | "rapid" | "pierce" | "shield";

type Enemy = { kind: Kind; img: Phaser.GameObjects.Image; hp: number; fireAt: number; strafe: number };
/* aimAt: for answer shots, the target nearest the crosshair: the only one this shot can pick. */
type Shot = { img: Phaser.GameObjects.Image; vx: number; vy: number; aimed: boolean; pierce: number; hit: Set<Enemy>; aimAt: number | null };
type EShot = { img: Phaser.GameObjects.Image; vx: number; vy: number };
type Pickup = { kind: Power; img: Phaser.GameObjects.Image; until: number };
type Target = { choiceId: number; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };

export class StormScene extends BaseAssessmentScene {
  private player!: Phaser.GameObjects.Image;
  private cross!: Phaser.GameObjects.Image;
  private aim = { x: W / 2 + 100, y: H / 2 };
  private shots: Shot[] = [];
  private eshots: EShot[] = [];
  private enemies: Enemy[] = [];
  private pickups: Pickup[] = [];
  private targets: Target[] = [];
  private wave = 0; // waves started
  private qnode: { img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; anchor: string; askedAt: number } | null = null;
  private portals: { x: number; y: number; kind: Kind; at: number; ring: Phaser.GameObjects.Arc }[] = [];
  private toSpawn: Kind[] = [];
  private spawnAt = 0;
  private waveLive = false; // spawning or fighting
  private ammo = MAG;
  private reloadUntil = 0;
  private fireAt = 0;
  private powers: Record<Power, number> = { spread: 0, rapid: 0, pierce: 0, shield: 0 };
  private invulnUntil = 0;
  private armor = 3;
  private finished = false;
  private kills = 0;
  private wasDown = false;
  private keyR!: Phaser.Input.Keyboard.Key;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("ps-play", bridge, cfg);
  }

  create() {
    this.diff = DIFF[this.difficulty];
    this.timed = true;

    /* the arena: a dark server floor with a grid and a glowing edge */
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0x05070d).fillRect(0, 0, W, H);
    g.lineStyle(1, 0x0c1a2a, 1);
    for (let x = 0; x <= W; x += 32) g.lineBetween(x, 0, x, H);
    for (let y = 0; y <= H; y += 32) g.lineBetween(0, y, W, y);
    g.fillStyle(0x10263a);
    for (let x = 16; x < W; x += 64) for (let y = 16; y < H; y += 64) g.fillRect(x - 1, y - 1, 3, 3);
    g.lineStyle(3, 0x00c9ff, 0.6).strokeRect(1, 1, W - 2, H - 2);

    this.player = this.add.image(W / 2, H / 2 + 60, "ps-player").setDepth(10);
    this.cross = this.add.image(this.aim.x, this.aim.y, "ps-cross").setDepth(30).setAlpha(0.9);
    this.input.setDefaultCursor("none");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input.setDefaultCursor("default"));
    this.keyR = this.input.keyboard!.addKey("R");

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect(); // replays finished questions
    if (this.allAnswered) this.finished = true;
    else this.time.delayedCall(1200, () => this.startWave());
    this.hud();
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width / W, this.scale.height / H), 0.4, 3));
    cam.centerOn(W / 2, H / 2);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }


  private hud() {
    const n = this.questionOrder.length;
    if (this.finished) return this.setStatus("Storm cleared!");
    const ammo = this.time.now < this.reloadUntil ? "reloading…" : `ammo ${this.ammo}/${MAG}`;
    const armor = this.hasLives ? "" : ` · armor ${"●".repeat(this.armor)}${"○".repeat(3 - this.armor)}`;
    const left = this.enemies.length + this.toSpawn.length;
    const auto = this.autoOpenIn;
    const q = this.worldQuestion
      ? "shoot the right answer"
      : this.allAnswered
        ? "final wave!"
        : this.qnode
          ? `? node up: shoot it${auto !== null ? ` (opens in ${auto}s)` : ""}`
          : `next question in ${this.secondsToQuestion}s`;
    this.setStatus(`Wave ${Math.max(1, this.wave)} · questions ${this.answeredCount}/${n} · ${q} · malware ${left} · ${ammo} · threat ${Math.floor(this.threat)}${armor}`);
  }

  /* ───────────────────────────── waves ───────────────────────────── */

  private startWave() {
    if (this.finished) return;
    const th = this.threat;
    const n = this.diff.count + Math.floor(th * 2.2) + Math.min(this.wave, 8) + (this.allAnswered ? 8 : 0);
    const kinds: Kind[] = [];
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      if (th >= 4 && r < 0.12) kinds.push("armor");
      else if (th >= 2.5 && r < 0.3) kinds.push("splitter");
      else if (r < Math.min(0.5, 0.2 + th * 0.05 + (th >= 2.5 ? 0.3 : 0))) kinds.push("shooter");
      else kinds.push("rusher");
    }
    kinds.push("carrier"); // the big one comes last
    if (this.allAnswered) kinds.push("carrier");
    this.toSpawn = kinds;
    this.spawnAt = this.time.now + 400;
    this.waveLive = true;
    this.wave += 1;
    this.floatText(this.allAnswered ? "FINAL WAVE" : `Wave ${this.wave}`, "#ffd9a0", H / 2 + 120);
    this.hud();
  }

  /** A warning portal near you; the malware steps out of it a moment later. */
  private openPortal(kind: Kind) {
    let x = W / 2;
    let y = H / 2;
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Phaser.Math.Between(150, 250);
      x = this.player.x + Math.cos(a) * d;
      y = this.player.y + Math.sin(a) * d;
      if (x > 24 && x < W - 24 && y > 24 && y < H - 24) break;
    }
    x = Phaser.Math.Clamp(x, 24, W - 24);
    y = Phaser.Math.Clamp(y, 24, H - 24);
    const ring = this.add.circle(x, y, kind === "carrier" ? 28 : 14).setStrokeStyle(2, 0xff4d6d, 0.9).setDepth(4);
    this.tweens.add({ targets: ring, scale: { from: 0.3, to: 1 }, alpha: { from: 1, to: 0.4 }, duration: 700 });
    this.portals.push({ x, y, kind, at: this.time.now + 750, ring });
  }

  private spawn(kind: Kind, at: { x: number; y: number }) {
    const { x, y } = at;
    const st = STATS[kind];
    const hp = Math.round(st.hp * (kind === "carrier" ? 1 + this.threat * 0.25 : 1));
    const img = this.add.image(x, y, st.tex).setDepth(kind === "carrier" ? 7 : 6);
    this.enemies.push({ kind, img, hp, fireAt: this.time.now + Phaser.Math.Between(800, 2000), strafe: Math.random() < 0.5 ? 1 : -1 });
    if (kind === "carrier") this.floatText("Carrier incoming!", "#ff8aa0", H / 2 + 120);
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  /** The ? data node: shoot it (or touch it) to call the due question. */
  private showQNode(anchor: string) {
    let x = W / 2;
    let y = H / 2 + 40;
    for (let i = 0; i < 30; i++) {
      x = Phaser.Math.Between(60, W - 60);
      y = Phaser.Math.Between(TARGET_TOP, H - 50);
      if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) > 140) break;
    }
    const img = this.add.image(x, y, "ps-target").setDepth(8).setTint(0xffd166);
    const label = this.add.text(x, y, "?", { fontFamily: "monospace", fontSize: "18px", color: "#ffe7a3", fontStyle: "bold" }).setOrigin(0.5).setDepth(9).setResolution(3);
    this.tweens.add({ targets: [img, label], scale: { from: 0.85, to: 1.15 }, duration: 420, yoyo: true, repeat: -1 });
    this.qnode = { img, label, anchor, askedAt: -99999 };
    this.floatText("A ? node appeared: shoot it when you're ready", "#ffd166", H - 30);
  }

  private clearQNode() {
    if (!this.qnode) return;
    this.tweens.killTweensOf([this.qnode.img, this.qnode.label]);
    this.qnode.img.destroy();
    this.qnode.label.destroy();
    this.qnode = null;
  }

  private hitQNode() {
    const q = this.qnode;
    if (!q || this.time.now - q.askedAt < 2500) return;
    q.askedAt = this.time.now;
    burst(this, q.img.x, q.img.y, HEX.warn, 16);
    this.sfx("power");
    this.requestQuestion(q.anchor);
  }

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearQNode();
    for (const s of this.shots) s.img.destroy(); // nothing already in the air can pick a target
    this.shots = [];
    for (const s of this.eshots) s.img.destroy();
    this.eshots = [];
    this.clearTargets();
    const n = q.choices.length;
    const cols = n <= 3 ? n : Math.ceil(n / 2);
    const gapX = Math.min(150, (W - 120) / Math.max(1, cols));
    q.choices.forEach((c, i) => {
      const row = n <= 3 ? 0 : Math.floor(i / cols);
      const col = n <= 3 ? i : i % cols;
      const inRow = n <= 3 ? n : row === 0 ? cols : n - cols;
      const x = W / 2 + (col - (inRow - 1) / 2) * gapX;
      const y = TARGET_TOP + 20 + row * 90;
      const img = this.add.image(x, y, "ps-target").setDepth(8).setScale(0);
      const label = this.add
        .text(x, y, c.letter, { fontFamily: "monospace", fontSize: "18px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(9)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: img, scale: 1, duration: 300, delay: i * 70, ease: "Back.easeOut" });
      this.tweens.add({ targets: label, alpha: 1, duration: 200, delay: 150 + i * 70 });
      this.targets.push({ choiceId: c.id, img, label, alive: true });
    });
    /* don't start standing on top of a target */
    for (const t of this.targets) {
      if (Phaser.Math.Distance.Between(t.img.x, t.img.y, this.player.x, this.player.y) < 50) this.player.y = Math.min(H - 30, t.img.y + 70);
    }
    this.floatText("Single shots: aim and click the right answer", "#7fe4ff", H - 30);
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.targets.find((t) => t.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 30);
      this.cameras.main.shake(180, 0.008);
      /* the reward: a shield and a random power-up */
      const kinds: Power[] = ["spread", "rapid", "pierce"];
      const bonus = kinds[Phaser.Math.Between(0, 2)];
      this.powers.shield = 1;
      this.powers[bonus] = this.time.now + 12000;
      this.ammo = MAG;
      this.floatText(`Direct hit! Shield + ${bonus === "rapid" ? "rapid fire" : bonus === "spread" ? "spread shot" : "piercing shots"}`, "#00f5a0", H - 30);
      for (const t of this.targets) this.popTarget(t, t === picked ? HEX.signal : HEX.wire);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 18);
      this.popTarget(picked, HEX.alert);
    }
    this.floatText(r.final ? "Out of tries" : "Wrong target, try another", "#ff8aa0", H - 30);
    if (r.final) {
      for (const t of this.targets) {
        if (!t.alive) continue;
        if (r.revealIds.includes(t.choiceId)) {
          t.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [t.img, t.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popTarget(t, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearTargets();
    this.hud();
  }

  private popTarget(t: Target, tint: number) {
    if (!t.alive) return;
    t.alive = false;
    burst(this, t.img.x, t.img.y, tint, 10);
    this.tweens.add({ targets: [t.img, t.label], alpha: 0, scale: 1.6, duration: 260, onComplete: () => { t.img.destroy(); t.label.destroy(); } });
  }

  private clearTargets() {
    for (const t of this.targets) {
      this.tweens.killTweensOf([t.img, t.label]);
      t.img.destroy();
      t.label.destroy();
    }
    this.targets = [];
  }

  protected onMarkDone(anchor: string, _correct: boolean, animate: boolean) {
    if (!animate) return; // replay on resume
    if (this.qnode?.anchor === anchor) this.clearQNode();
    this.hud();
  }

  /** Last question answered: one big final wave, then the run ends. */
  protected onAllAnswered() {
    this.floatText("All questions answered! Survive the final wave", "#00f5a0", H / 2 + 120);
    this.toSpawn = [];
    this.time.delayedCall(800, () => this.startWave());
  }

  protected onThreatUp(level: number) {
    if (level < 2 || this.finished) return;
    const what: Record<number, string> = { 3: "splitters join", 4: "armored trojans", 6: "they shoot faster" };
    this.floatText(`Threat ${level}${what[level] ? `: ${what[level]}` : ""}`, "#ffb84d", 40 + 260);
    this.hud();
  }

  private floatText(msg: string, color: string, y: number) {
    const t = this.add
      .text(W / 2, y, msg, { fontFamily: "monospace", fontSize: "14px", color, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(40)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 1600, onComplete: () => t.destroy() });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(_time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    const now = this.time.now;
    /* the crosshair follows the pointer (also between rounds) */
    const p = this.input.activePointer;
    const wp = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    if (p.x || p.y) this.aim = { x: Phaser.Math.Clamp(wp.x, 0, W), y: Phaser.Math.Clamp(wp.y, 0, H) };
    if (!this.ready || !this.inputOn || this.finished) {
      this.wasDown = p.isDown;
      return;
    }

    /* move: WASD + joystick (arrows are for shooting) */
    const k = this.keys;
    let mx = (k.A.isDown ? -1 : 0) + (k.D.isDown ? 1 : 0) + this.bridge.input.x;
    let my = (k.W.isDown ? -1 : 0) + (k.S.isDown ? 1 : 0) + this.bridge.input.y;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const sp = this.speedFor(200);
    this.player.x = Phaser.Math.Clamp(this.player.x + mx * sp * dt, 14, W - 14);
    this.player.y = Phaser.Math.Clamp(this.player.y + my * sp * dt, 14, H - 14);

    /* aim: arrows override the mouse while held */
    const ax = (k.LEFT.isDown ? -1 : 0) + (k.RIGHT.isDown ? 1 : 0);
    const ay = (k.UP.isDown ? -1 : 0) + (k.DOWN.isDown ? 1 : 0);
    const arrows = ax !== 0 || ay !== 0;
    if (arrows) this.aim = { x: this.player.x + ax * 120, y: this.player.y + ay * 120 };
    this.cross.setPosition(this.aim.x, this.aim.y);
    const angle = Math.atan2(this.aim.y - this.player.y, this.aim.x - this.player.x);
    this.player.setRotation(angle);
    this.player.setAlpha(now < this.invulnUntil ? (Math.floor(now / 90) % 2 ? 0.35 : 1) : 1);

    /* reload */
    if (Phaser.Input.Keyboard.JustDown(this.keyR) && this.ammo < MAG && now >= this.reloadUntil) this.reload();
    if (this.reloadUntil && now >= this.reloadUntil) {
      this.reloadUntil = 0;
      this.ammo = MAG;
      this.hud();
    }

    /* fire: held while fighting; one shot per click/press while targets are out */
    const answering = Boolean(this.worldQuestion) && this.targets.some((t) => t.alive);
    const justClicked = p.isDown && !this.wasDown;
    this.wasDown = p.isDown;
    const arrowTap = [k.LEFT, k.RIGHT, k.UP, k.DOWN].some((key) => Phaser.Input.Keyboard.JustDown(key));
    const press = this.interactPressed();
    if (answering) {
      if ((justClicked || arrowTap || press) && !this.answerPending && now >= this.fireAt) {
        this.fireAt = now + 250;
        this.fire(angle, true);
      }
    } else if ((p.isDown || arrows) && now >= this.fireAt && now >= this.reloadUntil && this.ammo > 0) {
      const rapid = now < this.powers.rapid;
      this.fireAt = now + (rapid ? 75 : 140);
      this.fire(angle, false);
      if (!rapid) this.ammo -= 1;
      if (this.ammo <= 0) this.reload();
      this.hud();
    }

    this.updateEnemies(dt, now);
    this.updateShots(dt, now);
    this.updatePickups(now);

    /* the wave: malware steps out of portals near you */
    const maxAlive = this.diff.alive + Math.floor(this.threat * 1.2);
    if (this.waveLive && this.toSpawn.length && now >= this.spawnAt && !this.worldQuestion && this.enemies.length + this.portals.length < maxAlive) {
      const kind = this.toSpawn.shift()!;
      /* the carrier waits until the swarm has thinned */
      if (kind === "carrier" && this.enemies.length > 3) this.toSpawn.unshift(kind);
      else this.openPortal(kind);
      this.spawnAt = now + Math.max(220, 900 - this.threat * 70) * Phaser.Math.FloatBetween(0.6, 1.3);
      this.hud();
    }
    if (!this.worldQuestion) {
      for (const pt of this.portals.filter((p) => now >= p.at)) {
        pt.ring.destroy();
        this.spawn(pt.kind, { x: pt.x, y: pt.y });
      }
      this.portals = this.portals.filter((p) => now < p.at);
    }
    /* wave cleared: a short breather, then the next one */
    if (this.waveLive && !this.toSpawn.length && !this.enemies.length && !this.portals.length) {
      this.waveLive = false;
      this.floatText("Wave clear!", "#00f5a0", H / 2 + 120);
      this.time.delayedCall(2500, () => this.startWave());
    }
    /* a question is due: the ? node */
    const due = this.dueAnchor;
    if (due && !this.qnode) this.showQNode(due);
    if (this.qnode && Phaser.Math.Distance.Between(this.qnode.img.x, this.qnode.img.y, this.player.x, this.player.y) < 24) this.hitQNode();
    if (now - this.hudAt > 500) {
      this.hudAt = now;
      this.hud();
    }
  }

  private hudAt = 0;

  private reload() {
    this.sfx("reload");
    this.reloadUntil = this.time.now + RELOAD_MS;
    this.hud();
  }

  private fire(angle: number, aimed: boolean) {
    this.sfx("shoot");
    const spread = !aimed && this.time.now < this.powers.spread;
    const pierce = !aimed && this.time.now < this.powers.pierce ? 3 : 0;
    for (const off of spread ? [-0.18, 0, 0.18] : [0]) {
      const a = angle + off;
      const img = this.add
        .image(this.player.x + Math.cos(a) * 16, this.player.y + Math.sin(a) * 16, "ps-bullet")
        .setRotation(a)
        .setDepth(9);
      if (pierce) img.setTint(0xd4bcff);
      if (aimed) img.setScale(1.4);
      /* an answer shot goes to what you aimed at: other targets in the way don't count */
      let aimAt: number | null = null;
      if (aimed) {
        const near = this.targets
          .filter((t) => t.alive)
          .map((t) => ({ t, d: Phaser.Math.Distance.Between(t.img.x, t.img.y, this.aim.x, this.aim.y) }))
          .sort((x, y) => x.d - y.d)[0];
        if (near && near.d < 34) aimAt = near.t.choiceId;
      }
      this.shots.push({ img, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, aimed, pierce, hit: new Set(), aimAt });
    }
  }

  private updateEnemies(dt: number, now: number) {
    const th = this.threat;
    const calm = Boolean(this.worldQuestion);
    const speedMul = this.diff.speed * (1 + th * 0.05);
    for (const e of this.enemies) {
      if (calm) continue;
      const st = STATS[e.kind];
      const dx = this.player.x - e.img.x;
      const dy = this.player.y - e.img.y;
      const d = Math.hypot(dx, dy) || 1;
      let vx = (dx / d) * st.speed * speedMul;
      let vy = (dy / d) * st.speed * speedMul;
      if (e.kind === "shooter" || e.kind === "carrier") {
        /* keep a distance and circle */
        const want = e.kind === "carrier" ? 200 : 170;
        const toward = d > want + 20 ? 1 : d < want - 20 ? -1 : 0;
        vx = (dx / d) * st.speed * speedMul * toward + (-dy / d) * st.speed * speedMul * 0.8 * e.strafe;
        vy = (dy / d) * st.speed * speedMul * toward + (dx / d) * st.speed * speedMul * 0.8 * e.strafe;
        if (now >= e.fireAt && e.img.x > 0 && e.img.x < W && e.img.y > 0 && e.img.y < H) {
          e.fireAt = now + Math.max(700, this.diff.fire - th * 140) * (e.kind === "carrier" ? 0.8 : 1) * Phaser.Math.FloatBetween(0.8, 1.2);
          /* low threat: they aim a little loosely */
          const a = Math.atan2(dy, dx) + Phaser.Math.FloatBetween(-1, 1) * Math.max(0, 0.22 - th * 0.03);
          const fan = e.kind === "carrier" ? (th >= 5 ? [-0.5, -0.25, 0, 0.25, 0.5] : [-0.3, 0, 0.3]) : th >= 6 ? [-0.12, 0.12] : [0];
          for (const off of fan) this.enemyShot(e.img.x, e.img.y, a + off);
        }
      }
      e.img.x = Phaser.Math.Clamp(e.img.x + vx * dt, -30, W + 30);
      e.img.y = Phaser.Math.Clamp(e.img.y + vy * dt, -30, H + 30);
      e.img.setRotation(Math.atan2(dy, dx));
      /* touching you: rushers and minis blow up on contact; others bounce off */
      if (d < st.r + 10) {
        if (e.kind === "rusher" || e.kind === "mini") e.hp = 0;
        else {
          e.img.x -= (dx / d) * 30;
          e.img.y -= (dy / d) * 30;
        }
        if (now >= this.invulnUntil) this.hitPlayer(now);
      }
    }
    for (const e of this.enemies.filter((x) => x.hp <= 0)) {
      burst(this, e.img.x, e.img.y, HEX.alert, 8);
      e.img.destroy();
    }
    this.enemies = this.enemies.filter((x) => x.hp > 0);
    /* enemy bullets */
    for (const s of this.eshots) {
      if (calm) break;
      s.img.x += s.vx * dt;
      s.img.y += s.vy * dt;
      if (now >= this.invulnUntil && Math.abs(s.img.x - this.player.x) < 9 && Math.abs(s.img.y - this.player.y) < 9) {
        s.img.setData("dead", true);
        this.hitPlayer(now);
      } else if (s.img.x < -20 || s.img.x > W + 20 || s.img.y < -20 || s.img.y > H + 20) s.img.setData("dead", true);
    }
    this.eshots = this.eshots.filter((s) => (s.img.getData("dead") ? (s.img.destroy(), false) : true));
  }

  private enemyShot(x: number, y: number, a: number) {
    const sp = 150 + this.threat * 12;
    const img = this.add.image(x, y, "ps-ebullet").setDepth(8);
    this.eshots.push({ img, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
  }

  private updateShots(dt: number, now: number) {
    for (const s of this.shots) {
      s.img.x += s.vx * dt;
      s.img.y += s.vy * dt;
      let dead = s.img.x < -20 || s.img.x > W + 20 || s.img.y < -20 || s.img.y > H + 20;
      if (s.aimed) {
        /* only a shot fired at the targets can pick one */
        for (const t of this.targets) {
          if (!t.alive || t.choiceId !== s.aimAt || Math.abs(t.img.x - s.img.x) > 22 || Math.abs(t.img.y - s.img.y) > 22) continue;
          dead = true;
          if (this.worldQuestion && this.pickAnswer(t.choiceId)) {
            t.img.setTint(0xffffff);
            this.tweens.add({ targets: t.img, scale: 1.2, duration: 110, yoyo: true });
          }
          break;
        }
      } else {
        if (this.qnode && Math.abs(this.qnode.img.x - s.img.x) < 20 && Math.abs(this.qnode.img.y - s.img.y) < 20) {
          this.hitQNode();
          s.img.setData("dead", true);
          continue;
        }
        for (const e of this.enemies) {
          if (s.hit.has(e)) continue;
          if (Math.hypot(e.img.x - s.img.x, e.img.y - s.img.y) > STATS[e.kind].r + 3) continue;
          s.hit.add(e);
          this.damage(e, now);
          if (s.pierce > 0) s.pierce -= 1;
          else dead = true;
          break;
        }
      }
      if (dead) s.img.setData("dead", true);
    }
    this.shots = this.shots.filter((s) => (s.img.getData("dead") ? (s.img.destroy(), false) : true));
  }

  private damage(e: Enemy, now: number) {
    e.hp -= 1;
    if (e.hp > 0) {
      this.sfx("hit");
      e.img.setTintFill(0xffffff);
      this.time.delayedCall(50, () => e.img.active && e.img.clearTint());
      return;
    }
    burst(this, e.img.x, e.img.y, e.kind === "shooter" ? HEX.warn : HEX.alert, e.kind === "carrier" ? 40 : 10);
    this.sfx("explode");
    if (e.kind === "carrier") this.cameras.main.shake(220, 0.01);
    this.kills += STATS[e.kind].score;
    this.enemies = this.enemies.filter((x) => x !== e);
    if (e.kind === "splitter") for (const off of [-12, 12]) this.spawn("mini", { x: e.img.x + off, y: e.img.y + off });
    /* sometimes a power-up (the carrier always drops one) */
    if (e.kind === "carrier" || Math.random() < 0.09) {
      const kinds: Power[] = ["spread", "rapid", "pierce", "shield"];
      const kind = kinds[Phaser.Math.Between(0, 3)];
      const img = this.add.image(e.img.x, e.img.y, `ps-pick-${kind}`).setDepth(5);
      this.tweens.add({ targets: img, scale: { from: 0.8, to: 1.15 }, duration: 350, yoyo: true, repeat: -1 });
      this.pickups.push({ kind, img, until: now + 8000 });
    }
    e.img.destroy();
    this.hud();
  }

  private updatePickups(now: number) {
    for (const pk of this.pickups) {
      if (now > pk.until - 2000) pk.img.setAlpha(Math.floor(now / 120) % 2 ? 0.3 : 1);
      if (Math.abs(pk.img.x - this.player.x) < 18 && Math.abs(pk.img.y - this.player.y) < 18) {
        pk.until = 0;
        this.sfx("power");
        if (pk.kind === "shield") this.powers.shield = 1;
        else this.powers[pk.kind] = now + 10000;
        if (pk.kind === "rapid") this.ammo = MAG;
        const name = { spread: "Spread shot!", rapid: "Rapid fire!", pierce: "Piercing shots!", shield: "Shield up!" }[pk.kind];
        this.floatText(name, "#7fe4ff", Math.max(260, this.player.y - 30));
      }
    }
    this.pickups = this.pickups.filter((pk) => {
      if (now < pk.until) return true;
      this.tweens.killTweensOf(pk.img);
      pk.img.destroy();
      return false;
    });
    this.player.setTint(this.powers.shield ? 0x7fe4ff : 0xffffff);
  }

  private hitPlayer(now: number) {
    this.invulnUntil = now + 1600;
    burst(this, this.player.x, this.player.y, HEX.alert, 14);
    if (this.powers.shield) {
      this.powers.shield = 0;
      this.floatText("Shield absorbed it", "#7fe4ff", Math.max(260, this.player.y - 30));
      return;
    }
    this.cameras.main.shake(150, 0.008);
    this.loseLife("hit");
    if (!this.hasLives) {
      /* module runs: armor that recharges, never a game over */
      this.armor -= 1;
      if (this.armor <= 0) {
        this.armor = 3;
        this.floatText("Armor recharged", "#ffd9a0", Math.max(260, this.player.y - 30));
      }
      this.hud();
    }
  }
}
