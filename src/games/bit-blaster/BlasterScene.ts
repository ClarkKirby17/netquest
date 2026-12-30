import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  BASE_NAME, isDifficulty, makeRounds, PLACES, placesOf, readLog, show,
  type Difficulty, type Round,
} from "@/lib/skill/bit-blaster";
import { ART_SCALE, makeArt } from "./art";

/* ══════════════════════════════════════════════════════════════
   BIT BLASTER (Module 5: Number Systems), a Galaga-style shooter,
   single player

   Controls: ← → (A D) move · Space or J fire (two shots on screen at
   most) · ↓, S or Enter TRANSMIT. Gamepad: stick or d-pad, A fire,
   B transmit. Touch: joystick moves, Interact fires, pull the joystick
   down (or tap TRANSMIT) to transmit.

   The formation is the eight bit places of an octet, 128 … 1. Each
   shot flips an alien's bit; lit aliens are 1s. Build the target
   (given in decimal or hex) in binary, then transmit. The first
   transmit of a round is its grade ("4:162"); after a wrong one the
   player fixes the bits and transmits again. Diving drones shoot at
   you and are never graded; losing a ship costs time, never the grade.
   ══════════════════════════════════════════════════════════════ */

const W = 960;
const H = 540;
const LEFT = 150;
const RIGHT = 810;
const SHIP_Y = 500;
const ROW_Y = 222;
const ALIEN_SCALE = 0.72;
const colX = (i: number) => 196 + i * 78 + (i >= 4 ? 24 : 0);

type Slot = {
  x: number; y: number; place: number; bit: 0 | 1;
  alien: Phaser.Physics.Arcade.Sprite | null; ready: boolean;
  halo: Phaser.GameObjects.Arc; placeLabel: Phaser.GameObjects.Text; bitLabel: Phaser.GameObjects.Text;
};

const DIFF = {
  easy: { diveEvery: 3600, diveShots: 1, sway: 24 },
  medium: { diveEvery: 2700, diveShots: 2, sway: 34 },
  hard: { diveEvery: 1900, diveShots: 2, sway: 46 },
} as const;

export class BlasterScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private d: (typeof DIFF)[Difficulty] = DIFF.easy;
  private rounds: Round[] = [];
  private calls = new Map<number, number>();
  private round = 0;
  private encoding = false;
  private finished = false;

  private slots: Slot[] = [];
  private ship!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private shots!: Phaser.Physics.Arcade.Group;
  private eshots!: Phaser.Physics.Arcade.Group;
  private aliens!: Phaser.Physics.Arcade.Group;
  private divers!: Phaser.Physics.Arcade.Group;
  private lives = 3;
  private dead = false;
  private invulnUntil = 0;
  private nextDive = 0;
  private score = 0;

  private starsA!: Phaser.GameObjects.TileSprite;
  private starsB!: Phaser.GameObjects.TileSprite;
  private lock!: Phaser.GameObjects.Container;
  private lockValue!: Phaser.GameObjects.Text;
  private lockBase!: Phaser.GameObjects.Text;
  private lockHint!: Phaser.GameObjects.Text;
  private lockContext!: Phaser.GameObjects.Text;
  private sendBtn!: Phaser.GameObjects.Text;
  private prevSend = false;
  private hudLives!: Phaser.GameObjects.Text;
  private hudScore!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private prevFire = false;
  private hudAt = 0;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "bb-play" });
  }

  create() {
    makeArt(this);
    this.unsubs = [
      this.bridge.on("set-input", ({ enabled }) => {
        this.inputOn = enabled;
      }),
      this.bridge.on("set-ready", ({ ready }) => {
        this.ready = ready;
      }),
    ];
    const off = () => {
      this.unsubs.forEach((u) => u());
      this.unsubs = [];
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    this.events.once(Phaser.Scenes.Events.DESTROY, off);
    if (!this.cfg.seed) {
      this.add.text(W / 2, H / 2, "Loading…", { fontFamily: "Inter, sans-serif", fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.d = DIFF[this.difficulty];
    this.rounds = makeRounds(this.cfg.seed, this.difficulty);
    for (const [i, v] of saved.calls) if (i < this.rounds.length) this.calls.set(i, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    /* A reloaded session picks up at the first round it hadn't answered. */
    while (this.round < this.rounds.length && this.calls.has(this.round)) this.round++;

    /* Space. */
    this.starsA = this.add.tileSprite(0, 0, W, H, "bb-stars-a").setOrigin(0, 0).setDepth(-30);
    this.starsB = this.add.tileSprite(0, 0, W, H, "bb-stars-b").setOrigin(0, 0).setDepth(-29);
    this.add.image(W - 120, H + 120, "bb-planet").setDepth(-28).setAlpha(0.9);
    const field = this.add.graphics().setDepth(-27);
    field.lineStyle(2, 0x2a3a6a, 0.6).lineBetween(LEFT - 20, 0, LEFT - 20, H).lineBetween(RIGHT + 20, 0, RIGHT + 20, H);

    this.shots = this.physics.add.group({ allowGravity: false });
    this.eshots = this.physics.add.group({ allowGravity: false });
    this.aliens = this.physics.add.group({ allowGravity: false });
    this.divers = this.physics.add.group({ allowGravity: false });
    this.ship = this.physics.add.sprite(W / 2, SHIP_Y, "bb-ship").setScale(0.68).setDepth(10) as Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
    this.ship.body.setSize(50, 60).setOffset(23, 24);

    this.physics.add.overlap(this.shots, this.aliens, (a, b) => {
      const shot = (this.shots.contains(a as Phaser.GameObjects.GameObject) ? a : b) as Phaser.Physics.Arcade.Image;
      const alien = (shot === a ? b : a) as Phaser.Physics.Arcade.Sprite;
      this.hitAlien(alien, shot);
    });
    this.physics.add.overlap(this.shots, this.divers, (a, b) => {
      const shot = (this.shots.contains(a as Phaser.GameObjects.GameObject) ? a : b) as Phaser.Physics.Arcade.Image;
      const dv = (shot === a ? b : a) as Phaser.Physics.Arcade.Sprite;
      shot.destroy();
      this.boom(dv.x, dv.y, 0.7);
      this.score += 50;
      dv.destroy();
      this.sfx("explode");
    });
    this.physics.add.overlap(this.ship, this.eshots, (_s, e) => {
      (e as Phaser.GameObjects.GameObject).destroy();
      this.loseShip();
    });
    this.physics.add.overlap(this.ship, this.divers, (_s, dv) => {
      const sp = dv as Phaser.Physics.Arcade.Sprite;
      this.boom(sp.x, sp.y, 0.7);
      sp.destroy();
      this.loseShip();
    });

    this.buildHud();
    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,A,D,SPACE,J,DOWN,S,ENTER") as Record<string, Phaser.Input.Keyboard.Key>;
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    this.buildFormation();
    this.flashBanner("BIT BLASTER", 1600);
    this.say("Each alien is a bit place. Shoot to flip its bit (lit = 1), build the target in binary, then TRANSMIT (↓ or Enter).", "#e9fbff", 5600);
    this.time.delayedCall(1700, () => this.startRound());
    this.status();
    this.bridge.emit("ready", undefined);
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    /* Leave room at the top for the page's HUD. */
    const pad = Math.min(90, this.scale.height * 0.12);
    const zoom = Math.min(this.scale.width / W, (this.scale.height - pad) / H);
    cam.setZoom(zoom);
    cam.centerOn(W / 2, H / 2 - pad / (2 * zoom));
    const vw = this.scale.width / zoom;
    const vh = this.scale.height / zoom;
    const vx = W / 2 - vw / 2;
    const vy = H / 2 - pad / (2 * zoom) - vh / 2;
    this.starsA?.setPosition(vx, vy).setSize(vw, vh);
    this.starsB?.setPosition(vx, vy).setSize(vw, vh);
  }

  /* ─────────────────────────── the formation ─────────────────────────── */

  private buildFormation() {
    /* One alien per bit place, a gap between the two nibbles. */
    const g = this.add.graphics().setDepth(2);
    g.lineStyle(2, 0x2fd6ff, 0.35);
    for (let y = ROW_Y - 40; y < ROW_Y + 86; y += 10) g.lineBetween((colX(3) + colX(4)) / 2, y, (colX(3) + colX(4)) / 2, y + 5);
    PLACES.forEach((place, i) => {
      const x = colX(i);
      const halo = this.add.circle(x, ROW_Y, 34, 0x2fd6ff, 0).setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
      const placeLabel = this.add.text(x, ROW_Y + 34, String(place), { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "14px", fontStyle: "bold", color: "#8fa7c4" })
        .setOrigin(0.5, 0).setDepth(6).setResolution(2);
      const bitLabel = this.add.text(x, ROW_Y + 54, "0", { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "30px", fontStyle: "bold", color: "#3a4a6a" })
        .setOrigin(0.5, 0).setDepth(6).setResolution(2);
      const slot: Slot = { x, y: ROW_Y, place, bit: 0, alien: null, ready: false, halo, placeLabel, bitLabel };
      this.slots.push(slot);
      this.flyIn(slot, i * 140, i);
    });
  }

  /** An alien swoops in along a curve to its slot. */
  private flyIn(slot: Slot, delay: number, k: number) {
    const fromLeft = k % 2 === 0;
    const a = this.aliens.create(fromLeft ? LEFT - 120 : RIGHT + 120, -40, k % 2 ? "bb-moth" : "bb-bee", k % 2 ? "moth-0" : "bee-0") as Phaser.Physics.Arcade.Sprite;
    a.setScale(ALIEN_SCALE).setDepth(5).setData("slot", slot).setData("kind", k % 2 ? "moth" : "bee");
    (a.body as Phaser.Physics.Arcade.Body).setSize(56, 48).setOffset(12, 8);
    slot.alien = a;
    slot.ready = false;
    this.paintBit(slot);
    const curve = new Phaser.Curves.CubicBezier(
      new Phaser.Math.Vector2(a.x, a.y),
      new Phaser.Math.Vector2(fromLeft ? W * 0.75 : W * 0.25, 160),
      new Phaser.Math.Vector2(fromLeft ? W * 0.2 : W * 0.8, 420),
      new Phaser.Math.Vector2(slot.x, slot.y),
    );
    const t = { v: 0 };
    this.tweens.add({
      targets: t,
      v: 1,
      delay,
      duration: 1300,
      ease: "Sine.inOut",
      onUpdate: () => {
        if (!a.active) return;
        const p = curve.getPoint(t.v);
        const q = curve.getPoint(Math.min(1, t.v + 0.02));
        a.setPosition(p.x, p.y).setRotation(Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2);
      },
      onComplete: () => {
        if (!a.active) return;
        a.setRotation(0);
        slot.ready = true;
      },
    });
  }

  /** Lit alien = 1, dim alien = 0. */
  private paintBit(slot: Slot) {
    const on = slot.bit === 1;
    slot.alien?.setTint(on ? 0xffffff : 0x56607a).setAlpha(on ? 1 : 0.85);
    slot.halo.setFillStyle(0x2fd6ff, on ? 0.22 : 0);
    slot.bitLabel.setText(String(slot.bit)).setColor(on ? "#ffffff" : "#3a4a6a");
    slot.placeLabel.setColor(on ? "#2fd6ff" : "#8fa7c4");
  }

  private value() {
    return this.slots.reduce((v, s) => v + (s.bit ? s.place : 0), 0);
  }

  /* ─────────────────────────── rounds (graded) ─────────────────────────── */

  private startRound() {
    if (this.round >= this.rounds.length) {
      this.finish();
      return;
    }
    const rd = this.rounds[this.round];
    this.lockValue.setText(show(rd.target, rd.from));
    this.lockBase.setText(BASE_NAME[rd.from].toUpperCase());
    this.lockContext.setText(rd.context);
    this.lockHint.setText("build it in binary · then TRANSMIT");
    this.tweens.add({ targets: this.lock, scale: { from: 1.15, to: 1 }, duration: 300 });
    this.sfx("spotted");
    this.encoding = false;
    this.status();
  }

  private hitAlien(alien: Phaser.Physics.Arcade.Sprite, shot: Phaser.Physics.Arcade.Image) {
    if (!shot.active || !alien.active) return;
    shot.destroy();
    const slot = alien.getData("slot") as Slot;
    if (!slot.ready || this.encoding || this.finished) {
      this.sfx("bounce");
      return;
    }
    slot.bit = slot.bit ? 0 : 1;
    this.paintBit(slot);
    this.tweens.add({ targets: alien, scaleX: { from: ALIEN_SCALE * 0.2, to: ALIEN_SCALE }, duration: 160 });
    this.floatText(slot.x, slot.y - 34, slot.bit ? `+${slot.place}` : `−${slot.place}`, slot.bit ? "#2fd6ff" : "#8fa7c4");
    this.sfx("hit");
  }

  private transmit() {
    if (this.encoding || this.finished || this.round >= this.rounds.length) return;
    if (!this.slots.every((s) => s.ready)) return;
    const rd = this.rounds[this.round];
    const v = this.value();
    const first = !this.calls.has(this.round);
    if (first) {
      this.calls.set(this.round, v);
      this.log(`${this.round}:${v}`);
    }
    /* Beams from the lit aliens up to the target lock. */
    const ok = v === rd.target;
    const beam = this.add.graphics().setDepth(45).setBlendMode(Phaser.BlendModes.ADD);
    for (const s of this.slots) if (s.bit) beam.lineStyle(4, ok ? 0x3ddc84 : 0xff3d71, 0.9).lineBetween(s.x, s.y - 20, W / 2, 128);
    this.tweens.add({ targets: beam, alpha: 0, duration: 600, onComplete: () => beam.destroy() });
    const how = rd.from === "hex"
      ? `${show(rd.target, "hex")}: ${show(rd.target, "hex").slice(2, 3)} = ${show(rd.target, "bin").slice(0, 4)}, ${show(rd.target, "hex").slice(3)} = ${show(rd.target, "bin").slice(5)}`
      : `${rd.target} = ${placesOf(rd.target)}`;
    this.status();
    if (ok) {
      this.encoding = true;
      this.score += first ? 500 : 150;
      this.lock.list.forEach((o) => (o as Phaser.GameObjects.Text).setTint?.(0x3ddc84));
      this.say(`${first ? "✓ Transmitted." : "✓ Fixed and transmitted."}  ${how} → ${show(rd.target, "bin")}`, first ? "#3ddc84" : "#ffb84d", 2800);
      this.sfx("power");
      this.round++;
      /* Clear the register (aliens flip back to 0 one by one), then the next target. */
      this.time.delayedCall(1500, () => {
        this.lock.list.forEach((o) => (o as Phaser.GameObjects.Text).clearTint?.());
        this.slots.forEach((s, i) => this.time.delayedCall(i * 60, () => {
          s.bit = 0;
          this.paintBit(s);
        }));
        this.time.delayedCall(700, () => this.startRound());
      });
    } else {
      this.cameras.main.shake(180, 0.006);
      this.say(`✗ You sent ${show(v, "bin")} = ${v}${rd.from === "hex" ? ` (${show(v, "hex")})` : ""}.  ${how} → ${show(rd.target, "bin")}. Fix the bits and transmit again.`, "#ffb84d", 5200);
      this.sfx("break");
    }
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    let right = 0;
    this.rounds.forEach((rd, i) => this.calls.get(i) === rd.target && right++);
    this.lock.setVisible(false);
    this.sendBtn.setVisible(false);
    for (const s of this.slots) {
      s.placeLabel.setVisible(false);
      s.bitLabel.setVisible(false);
      s.halo.setVisible(false);
      if (s.alien) this.tweens.add({ targets: s.alien, y: -80, duration: 900, ease: "Sine.in" });
    }
    this.flashBanner("SECTOR CLEAR", 2600);
    this.say(`${right} of ${this.rounds.length} numbers right on the first transmit · score ${this.score}`, "#3ddc84", 3000);
    this.sfx("power");
    this.status();
    this.time.delayedCall(2800, () => this.bridge.emit("complete", undefined));
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, delta: number) {
    if (!this.ship) return;
    this.starsA.tilePositionY -= delta * 0.03;
    this.starsB.tilePositionY -= delta * 0.08;
    const playing = this.ready && this.inputOn && !this.finished;
    if (!playing) {
      this.ship.setVelocity(0, 0);
      return;
    }
    /* The formation sways together; labels ride along. */
    const sway = Math.sin(time / 900) * this.d.sway;
    for (const s of this.slots) {
      s.placeLabel.setX(s.x + sway);
      s.bitLabel.setX(s.x + sway);
      s.halo.setX(s.x + sway);
      if (s.alien && s.ready) {
        s.alien.setPosition(s.x + sway, s.y + Math.sin(time / 300 + s.x) * 2);
        s.alien.setFrame(`${s.alien.getData("kind")}-${Math.floor(time / 220) % 2}`);
      }
    }
    this.moveShip(time);
    this.dive(time);
    for (const g of [this.shots, this.eshots, this.divers]) {
      for (const o of [...g.getChildren()] as Phaser.Physics.Arcade.Image[]) if (o.y < -60 || o.y > H + 60 || o.x < -80 || o.x > W + 80) o.destroy();
    }
    if (time > this.hudAt) {
      this.hudAt = time + 300;
      this.hudScore.setText(`SCORE ${this.score}`);
    }
  }

  private moveShip(time: number) {
    if (this.dead) return;
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    let dir = 0;
    if (k.LEFT.isDown || k.A.isDown || btn(14) || axis(0) < -0.3 || t.x < -0.3) dir -= 1;
    if (k.RIGHT.isDown || k.D.isDown || btn(15) || axis(0) > 0.3 || t.x > 0.3) dir += 1;
    this.ship.setVelocityX(dir * 330);
    this.ship.setX(Phaser.Math.Clamp(this.ship.x, LEFT - 10, RIGHT + 10));
    this.ship.setAngle(dir * 6);
    const fire = k.SPACE.isDown || k.J.isDown || btn(0) || btn(2) || this.bridge.consumeInteract();
    if (fire && !this.prevFire && this.shots.countActive() < 2) {
      const s = this.shots.create(this.ship.x, SHIP_Y - 26, "bb-shot") as Phaser.Physics.Arcade.Image;
      s.setVelocityY(-640).setDepth(9);
      this.sfx("shoot");
    }
    this.prevFire = fire;
    const send = k.DOWN.isDown || k.S.isDown || k.ENTER.isDown || btn(1) || axis(1) > 0.6 || t.y > 0.6;
    if (send && !this.prevSend) this.transmit();
    this.prevSend = send;
    this.ship.setAlpha(time < this.invulnUntil ? (Math.floor(time / 80) % 2 ? 0.3 : 1) : 1);
  }

  /** Drones peel in from the top and swoop at you, firing on the way. */
  private dive(time: number) {
    if (time < this.nextDive) return;
    this.nextDive = time + this.d.diveEvery * (0.7 + Math.random() * 0.6);
    const fromLeft = Math.random() < 0.5;
    const dv = this.divers.create(fromLeft ? LEFT - 40 : RIGHT + 40, -30, "bb-drone", "drone-0") as Phaser.Physics.Arcade.Sprite;
    dv.setScale(ALIEN_SCALE * 0.92).setDepth(7);
    (dv.body as Phaser.Physics.Arcade.Body).setSize(44, 40).setOffset(10, 10);
    const targetX = this.ship.x;
    const t = { v: 0 };
    const curve = new Phaser.Curves.CubicBezier(
      new Phaser.Math.Vector2(dv.x, dv.y),
      new Phaser.Math.Vector2(fromLeft ? RIGHT : LEFT, 200),
      new Phaser.Math.Vector2(targetX, 380),
      new Phaser.Math.Vector2(targetX + (fromLeft ? 160 : -160), H + 80),
    );
    let fired = 0;
    this.tweens.add({
      targets: t,
      v: 1,
      duration: 2600,
      onUpdate: () => {
        if (!dv.active) return;
        const p = curve.getPoint(t.v);
        dv.setPosition(p.x, p.y).setFrame(`drone-${Math.floor(this.time.now / 120) % 2}`);
        if (fired < this.d.diveShots && t.v > 0.3 + fired * 0.15) {
          fired++;
          const a = Phaser.Math.Angle.Between(dv.x, dv.y, this.ship.x, this.ship.y);
          const e = this.eshots.create(dv.x, dv.y + 10, "bb-eshot") as Phaser.Physics.Arcade.Image;
          e.setScale(ART_SCALE).setVelocity(Math.cos(a) * 220, Math.sin(a) * 220).setDepth(8);
        }
      },
      onComplete: () => dv.active && dv.destroy(),
    });
  }

  private loseShip() {
    if (this.dead || this.time.now < this.invulnUntil || this.finished) return;
    this.dead = true;
    this.boom(this.ship.x, this.ship.y, 1.3);
    this.sfx("explode");
    this.ship.setVisible(false).setVelocity(0, 0);
    this.lives--;
    if (this.lives < 0) {
      this.lives = 3;
      this.say("CONTINUE: fresh ships (losing ships costs time, never your grade)", "#ffb84d", 2200);
    }
    this.hudLives.setText("▲ ".repeat(Math.max(0, this.lives)).trim() || "—");
    this.time.delayedCall(1300, () => {
      this.ship.setPosition(W / 2, SHIP_Y).setVisible(true);
      this.dead = false;
      this.invulnUntil = this.time.now + 2000;
    });
  }

  /* ─────────────────────────── HUD and effects ─────────────────────────── */

  private buildHud() {
    const box = this.add.graphics();
    box.fillStyle(0x0a1030, 0.92).fillRoundedRect(-230, -8, 460, 92, 12).lineStyle(2, 0x2fd6ff, 0.9).strokeRoundedRect(-230, -8, 460, 92, 12);
    const tag = this.add.text(-216, 2, "TARGET", { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "900", color: "#2fd6ff" }).setResolution(2);
    this.lockBase = this.add.text(216, 2, "", { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "900", color: "#ffd23d" }).setOrigin(1, 0).setResolution(2);
    this.lockValue = this.add.text(0, 26, "", { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "30px", fontStyle: "bold", color: "#ffffff" }).setOrigin(0.5).setResolution(2);
    this.lockContext = this.add.text(0, 52, "", { fontFamily: "Inter, sans-serif", fontSize: "12px", fontStyle: "700", color: "#9fb4d8" }).setOrigin(0.5).setResolution(2);
    this.lockHint = this.add.text(0, 70, "", { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "800", color: "#ffd23d" }).setOrigin(0.5, 0.5).setResolution(2);
    this.lock = this.add.container(W / 2, 46, [box, tag, this.lockBase, this.lockValue, this.lockContext, this.lockHint]).setDepth(50);
    this.sendBtn = this.add.text(RIGHT + 128, H - 96, " TRANSMIT ▲ ", { fontFamily: "Inter, sans-serif", fontSize: "16px", fontStyle: "900", color: "#04060c", backgroundColor: "#2fd6ff", padding: { x: 8, y: 8 } })
      .setOrigin(1, 0.5).setDepth(50).setResolution(2).setInteractive({ useHandCursor: true });
    this.sendBtn.on("pointerdown", () => this.ready && this.inputOn && this.transmit());
    this.add.text(RIGHT + 128, H - 68, "↓ / Enter", { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "800", color: "#5a6a88" }).setOrigin(1, 0.5).setDepth(50).setResolution(2);
    this.hudLives = this.add.text(LEFT - 130, H - 30, "▲ ▲ ▲", { fontFamily: "Inter, sans-serif", fontSize: "18px", fontStyle: "900", color: "#2fd6ff" }).setResolution(2).setDepth(50);
    this.hudScore = this.add.text(RIGHT + 130, H - 30, "SCORE 0", { fontFamily: "ui-monospace, monospace", fontSize: "14px", fontStyle: "bold", color: "#ffffff" }).setOrigin(1, 0).setResolution(2).setDepth(50);
    this.banner = this.add.text(W / 2, H * 0.62, "", { fontFamily: "Inter, sans-serif", fontSize: "38px", fontStyle: "900", color: "#ffffff", align: "center" })
      .setOrigin(0.5).setDepth(60).setAlpha(0).setStroke("#0a1030", 8).setShadow(0, 0, "#2fd6ff", 18, true, true).setResolution(2);
    this.feed = this.add.text(W / 2, 336, "", { fontFamily: "Inter, sans-serif", fontSize: "15px", fontStyle: "800", color: "#e9fbff", align: "center", wordWrap: { width: 680 } })
      .setOrigin(0.5, 0).setDepth(60).setAlpha(0).setStroke("#0a1030", 5).setResolution(2);
  }

  private boom(x: number, y: number, scale: number) {
    const b = this.add.image(x, y, "bb-burst", "burst-0").setScale(scale * 0.6).setDepth(20).setBlendMode(Phaser.BlendModes.ADD);
    [1, 2, 3].forEach((k) => this.time.delayedCall(k * 70, () => b.active && b.setFrame(`burst-${k}`)));
    this.time.delayedCall(300, () => b.destroy());
    for (let i = 0; i < 10; i++) {
      const p = this.add.image(x, y, "bb-px").setTint(0xffd08a).setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
      const a = Math.random() * Math.PI * 2;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * 40 * scale, y: y + Math.sin(a) * 40 * scale, alpha: 0, duration: 420, onComplete: () => p.destroy() });
    }
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "ui-monospace, monospace", fontSize: "13px", fontStyle: "bold", color }).setOrigin(0.5).setDepth(55).setResolution(2).setStroke("#0a1030", 4);
    this.tweens.add({ targets: t, y: y - 26, alpha: 0, delay: 700, duration: 600, onComplete: () => t.destroy() });
  }

  private flashBanner(text: string, ms = 1800) {
    this.banner.setText(text).setAlpha(1);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 0, delay: ms, duration: 400 });
  }

  private say(text: string, color: string, ms = 1800) {
    this.feed.setText(text).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private status() {
    let right = 0;
    this.rounds.forEach((rd, i) => this.calls.get(i) === rd.target && right++);
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.round / this.rounds.length), label: `Number ${Math.min(this.round + 1, this.rounds.length)}/${this.rounds.length}` });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
