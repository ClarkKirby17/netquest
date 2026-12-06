import * as Phaser from "phaser";
import type { BootConfig, GameBridge } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { HEX, PAL, burst, marker, promptText, seededRng, setMarkerDone } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   PACKET JUMPER: LEVEL

   You are a data packet crossing the network. Laser gates (checkpoints)
   stay closed until you answer their question; data coins carry bonus
   questions. Falling or bumping into a collision only sends you back to
   the last checkpoint; lives refill when they run out. Your score comes
   only from your answers.

   The level is generated from the questions with a seeded random
   generator, so the same assessment always gives the same level.
   ══════════════════════════════════════════════════════════════ */

const H = 540;
const GROUND_Y = 452;
const SEG_W = 820;
/* Mario-style feel: hold to jump higher, tap for a hop, fall faster than
   you rise, build up speed instead of starting/stopping instantly.
   Full jump ≈ 96 px (3 tiles); a tap ≈ 19 px. */
const G_UP = 1300;
const G_FALL = 2100;
const JUMP_V = -500;
const JUMP_CUT = 0.45; // releasing early keeps 45% of the upward speed
const RUN = 215;
const ACCEL = 1500; // px/s² on the ground
const DECEL = 1900;
const AIR_CONTROL = 0.65;
const COYOTE_MS = 100; // jump just after running off an edge
const BUFFER_MS = 120; // jump pressed just before landing
const GATE_REACH = 36; // px in front of a gate where its question opens

type Gate = {
  anchor: string;
  x: number;
  laser: Phaser.GameObjects.Image;
  body: Phaser.GameObjects.Rectangle;
  flag: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Text;
  done: boolean;
  asked: boolean;
};
type Coin = {
  anchor: string;
  sprite: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Text;
  done: boolean;
  asked: boolean;
};
/* hop/fire/deadAt: threat behaviours (hopping from 3, shooting from 5, coming back from 2). */
type Enemy = {
  kind: "walker" | "flier";
  sprite: Phaser.GameObjects.Sprite;
  min: number;
  max: number;
  v: number;
  alive: boolean;
  hop: number;
  fireAt: number;
  deadAt: number;
  shooter: boolean;
  baseY: number;
};
type Spark = { img: Phaser.GameObjects.Rectangle; vx: number; life: number };

export class LevelScene extends BaseAssessmentScene {
  private hero!: Phaser.Physics.Arcade.Sprite;
  private gates: Gate[] = [];
  private coins: Coin[] = [];
  private enemies: Enemy[] = [];
  private sparks: Spark[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private respawn = { x: 80, y: GROUND_Y - 40 };
  private lives = 3;
  private maxLives = 3;
  private invulnerableUntil = 0;
  private lastGrounded = 0;
  private stickUp = false;
  private jumpBufferedAt = -10_000;
  private jumpCut = false;
  private worldW = 0;
  private host!: Phaser.GameObjects.Image;
  private reachedHost = false;
  private goalSentAt = -10_000;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("pj-level", bridge, cfg);
  }

  create() {
    const rng = seededRng(this.cfg.slots, "packet-jumper");
    const difficulty = String(this.cfg.settings.difficulty ?? "easy");
    const pitChance = difficulty === "hard" ? 0.6 : difficulty === "medium" ? 0.42 : 0.25;
    /* Pits and platforms are sized from the jump itself, at this speed setting:
       widest pit = 70% of a full running jump; platforms under the jump's apex. */
    const run = this.speedFor(RUN);
    const apex = (JUMP_V * JUMP_V) / (2 * G_UP);
    const air = -JUMP_V / G_UP + Math.sqrt((2 * apex) / G_FALL);
    const maxPit = Math.max(48, Math.floor((run * air * 0.7) / 16) * 16);
    const maxPlat = Math.floor(apex - 24);
    /* every stretch of ground gets a blob; more (and fliers) with difficulty */
    const extraWalker = difficulty === "hard" ? 0.9 : difficulty === "medium" ? 0.6 : 0.3;
    const flierChance = difficulty === "hard" ? 1 : difficulty === "medium" ? 0.8 : 0.6;
    this.maxLives = this.lives = Number(this.cfg.settings.lives ?? 3) || 3;

    const gateSlots = this.cfg.slots.filter((s) => s.anchor.startsWith("checkpoint-"));
    const coinSlots = this.cfg.slots.filter((s) => s.anchor.startsWith("collectible-"));
    const segments = gateSlots.length + 1;
    this.worldW = 360 + segments * SEG_W + 260;

    this.physics.world.gravity.y = G_UP;
    this.physics.world.setBounds(0, 0, this.worldW, H + 200);
    this.physics.world.setBoundsCollision(true, true, true, false); // the bottom is a pit

    this.drawBackground();

    const solids: Phaser.GameObjects.GameObject[] = [];
    const oneWay: Phaser.GameObjects.GameObject[] = [];
    const groundPieces: { x: number; w: number }[] = [];
    const coinSpots: { x: number; y: number }[] = [];

    const ground = (x: number, w: number) => {
      const top = this.add.tileSprite(x, GROUND_Y, w, 32, "pj-top").setOrigin(0, 0).setDepth(2);
      this.add.tileSprite(x, GROUND_Y + 32, w, H - GROUND_Y - 32 + 200, "pj-fill").setOrigin(0, 0).setDepth(1);
      this.physics.add.existing(top, true);
      solids.push(top);
      groundPieces.push({ x, w });
    };

    // start pad
    ground(0, 360);
    let x = 360;
    for (let seg = 0; seg < segments; seg++) {
      const segEnd = x + SEG_W;
      const safeFrom = segEnd - 200; // solid ground before each gate
      while (x < safeFrom) {
        const len = Math.min(rng.between(6, 11) * 32, safeFrom - x);
        ground(x, len);
        if (len >= 192) {
          coinSpots.push({ x: x + len / 2, y: GROUND_Y - 34 });
          // patrolling collisions: always one, sometimes two on long ground
          this.addEnemy(x + 40, x + len - 40, rng);
          if (len >= 256 && rng.frac() < extraWalker) this.addEnemy(x + 40, x + len - 40, rng);
        }
        x += len;
        if (x < safeFrom && rng.frac() < pitChance) x += rng.between(3, maxPit / 16) * 16; // a pit, 48 px … maxPit
      }
      ground(x, segEnd - x);
      x = segEnd;

      // fliers: packets with wings that swoop over pits and ground at jump height
      const fliers = difficulty === "hard" ? 2 : 1;
      for (let f = 0; f < fliers; f++) {
        if (rng.frac() < flierChance) {
          const fx = x - SEG_W + rng.between(260, SEG_W - 360);
          this.addFlier(fx - 120, fx + 120, GROUND_Y - rng.between(54, 84), rng);
        }
      }

      // a floating platform in most segments (with a coin spot on it)
      if (rng.frac() < 0.75) {
        const px = x - SEG_W + rng.between(120, SEG_W - 420);
        const pw = rng.between(3, 5) * 32;
        const py = GROUND_Y - rng.between(44, maxPlat);
        const plat = this.add.tileSprite(px, py, pw, 16, "pj-plat").setOrigin(0, 0).setDepth(2);
        this.physics.add.existing(plat, true);
        const b = plat.body as Phaser.Physics.Arcade.StaticBody;
        b.checkCollision.down = false; // jump up through it
        b.checkCollision.left = false;
        b.checkCollision.right = false;
        oneWay.push(plat);
        coinSpots.push({ x: px + pw / 2, y: py - 22 });
      }

      // checkpoint gate at the end of the segment
      const slot = gateSlots[seg];
      if (slot) this.addGate(slot.anchor, x - 120, solids);
    }
    // destination
    ground(x, this.worldW - x);
    this.host = this.add.image(this.worldW - 160, GROUND_Y, "pj-host").setOrigin(0.5, 1).setDepth(3);
    this.add
      .text(this.host.x, GROUND_Y - 84, "DESTINATION HOST", { fontFamily: "monospace", fontSize: "10px", color: PAL.warn })
      .setOrigin(0.5)
      .setResolution(3)
      .setDepth(3);

    // coins: spread over the spots, in order along the level
    const spots = [...coinSpots].sort((a, b) => a.x - b.x);
    coinSlots.forEach((slot, i) => {
      const spot = spots[Math.floor(((i + 0.5) * spots.length) / Math.max(1, coinSlots.length))] ?? spots[i % spots.length];
      if (spot) this.addCoin(slot.anchor, spot.x, spot.y);
    });

    // hero
    this.hero = this.physics.add.sprite(80, GROUND_Y - 40, "pj-hero", "idle").setDepth(6);
    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    body.setSize(16, 18).setOffset(4, 5);
    body.setCollideWorldBounds(true);
    body.setMaxVelocity(400, 900);
    this.physics.add.collider(this.hero, solids);
    this.physics.add.collider(this.hero, oneWay);
    if (!this.anims.exists("pj-run")) {
      this.anims.create({ key: "pj-run", frames: [{ key: "pj-hero", frame: "run-0" }, { key: "pj-hero", frame: "run-1" }], frameRate: 10, repeat: -1 });
      this.anims.create({ key: "pj-blob", frames: [{ key: "pj-enemy", frame: "a" }, { key: "pj-enemy", frame: "b" }], frameRate: 4, repeat: -1 });
    }
    if (!this.anims.exists("pj-flap")) {
      this.anims.create({ key: "pj-flap", frames: [{ key: "pj-bird", frame: "a" }, { key: "pj-bird", frame: "b" }], frameRate: 8, repeat: -1 });
    }
    this.enemies.forEach((e) => e.sprite.play(e.kind === "flier" ? "pj-flap" : "pj-blob"));

    // camera: fit the level's height, follow horizontally
    const cam = this.cameras.main;
    cam.setBackgroundColor("#061019");
    cam.setBounds(0, 0, this.worldW, H);
    cam.startFollow(this.hero, true, 0.12, 0.12, -80, 40);
    cam.setRoundPixels(true);
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.prompt = promptText(this);
    this.connect();
    this.pushStatus();
  }

  private fit() {
    const zoom = Phaser.Math.Clamp(this.scale.height / H, 0.6, 2.4);
    this.cameras.main.setZoom(zoom);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private drawBackground() {
    const g = this.add.graphics().setScrollFactor(0.25).setDepth(0);
    const w = this.worldW * 0.25 + 2000;
    g.fillGradientStyle(0x0a1830, 0x0a1830, 0x061019, 0x061019, 1).fillRect(-200, 0, w, H);
    g.lineStyle(1, 0x12263f, 0.7);
    for (let x = -200; x < w; x += 48) g.lineBetween(x, 0, x, H);
    for (let y = 0; y < H; y += 48) g.lineBetween(-200, y, w, y);

    const level = String(this.cfg.settings.level ?? "osi-tower");
    const labels =
      level === "tcp-highway"
        ? ["APPLICATION", "TRANSPORT", "INTERNET", "LINK"]
        : ["7 APPLICATION", "6 PRESENTATION", "5 SESSION", "4 TRANSPORT", "3 NETWORK", "2 DATA LINK", "1 PHYSICAL"];
    const band = (GROUND_Y - 40) / labels.length;
    labels.forEach((l, i) => {
      for (let x = 60; x < w; x += 900) {
        this.add
          .text(x + (i % 2) * 300, 30 + i * band, l, { fontFamily: "monospace", fontSize: "18px", color: "#16304d" })
          .setScrollFactor(0.25)
          .setDepth(0);
      }
    });
  }

  private addEnemy(min: number, max: number, rng: Phaser.Math.RandomDataGenerator) {
    const sprite = this.add.sprite(rng.between(min, max), GROUND_Y - 10, "pj-enemy", "a").setDepth(5);
    const v = (rng.frac() < 0.5 ? -1 : 1) * rng.between(45, 75);
    this.enemies.push({ kind: "walker", sprite, min, max, v, alive: true, hop: rng.frac() * 3, fireAt: 0, deadAt: 0, shooter: rng.frac() < 0.4, baseY: GROUND_Y - 10 });
  }

  private addFlier(min: number, max: number, y: number, rng: Phaser.Math.RandomDataGenerator) {
    const sprite = this.add.sprite(rng.between(min, max), y, "pj-bird", "a").setDepth(5);
    const v = (rng.frac() < 0.5 ? -1 : 1) * rng.between(55, 85);
    this.enemies.push({ kind: "flier", sprite, min, max, v, alive: true, hop: rng.frac() * 6, fireAt: 0, deadAt: 0, shooter: false, baseY: y });
  }

  private addGate(anchor: string, x: number, solids: Phaser.GameObjects.GameObject[]) {
    this.add.image(x, GROUND_Y, "pj-posts").setOrigin(0.5, 1).setDepth(4);
    const laser = this.add.image(x, GROUND_Y - 4, "pj-laser").setOrigin(0.5, 1).setDepth(4);
    this.tweens.add({ targets: laser, alpha: { from: 0.6, to: 1 }, duration: 260, yoyo: true, repeat: -1 });
    const body = this.add.rectangle(x, GROUND_Y - 300, 20, 600, 0, 0).setOrigin(0.5, 0);
    this.physics.add.existing(body, true);
    solids.push(body);
    const flag = this.add.image(x + 22, GROUND_Y - 104, "pj-flag").setOrigin(0, 1).setDepth(4).setTint(0x445566);
    const m = marker(this, x, GROUND_Y - 122);
    this.tweens.add({ targets: m, y: GROUND_Y - 128, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    this.gates.push({ anchor, x, laser, body, flag, marker: m, done: false, asked: false });
  }

  private addCoin(anchor: string, x: number, y: number) {
    const sprite = this.add.image(x, y, "pj-coin").setDepth(5);
    this.tweens.add({ targets: sprite, y: y - 6, duration: 650, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    const m = marker(this, x, y - 24).setScale(0.8);
    this.coins.push({ anchor, sprite, marker: m, done: false, asked: false });
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const gate = this.gates.find((g) => g.anchor === anchor);
    if (gate && !gate.done) {
      gate.done = true;
      gate.laser.destroy();
      (gate.body.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      gate.flag.clearTint();
      setMarkerDone(gate.marker, correct);
      if (gate.x > this.respawn.x) this.respawn = { x: gate.x + 50, y: GROUND_Y - 40 };
      if (animate) burst(this, gate.x, GROUND_Y - 60, correct ? HEX.signal : HEX.warn);
      this.pushStatus();
    }
    const coin = this.coins.find((c) => c.anchor === anchor);
    if (coin && !coin.done) {
      coin.done = true;
      this.tweens.killTweensOf(coin.sprite);
      coin.sprite.setAlpha(0.35);
      setMarkerDone(coin.marker, correct);
      if (animate) burst(this, coin.sprite.x, coin.sprite.y, correct ? HEX.wire : HEX.warn, 12);
    }
  }

  protected onThreatUp(level: number) {
    this.pushStatus();
    if (level === 2) this.toast("Threat 2: stomped blobs reboot");
    else if (level === 3) this.toast("Threat 3: blobs start hopping");
    else if (level === 5) this.toast("Threat 5: blobs shoot sparks");
  }

  private toast(text: string) {
    const t = this.add
      .text(this.hero.x, this.hero.y - 50, text, { fontFamily: "monospace", fontSize: "10px", fontStyle: "bold", color: "#ffd166" })
      .setOrigin(0.5)
      .setDepth(50)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 24, alpha: 0, delay: 900, duration: 800, onComplete: () => t.destroy() });
  }

  private pushStatus() {
    const done = this.gates.filter((g) => g.done).length;
    /* Arcade runs show hearts in the game bar instead. */
    const th = ` · threat ${Math.floor(this.threat)}`;
    this.setStatus(this.hasLives ? `gates ${done}/${this.gates.length}${th}` : `♥ ${this.lives} · gates ${done}/${this.gates.length}${th}`);
  }

  private hurt(knock: number) {
    if (this.time.now < this.invulnerableUntil) return;
    this.lives -= 1;
    this.loseLife("hit");
    this.invulnerableUntil = this.time.now + 1400;
    this.cameras.main.shake(120, 0.004);
    const b = this.hero.body as Phaser.Physics.Arcade.Body;
    b.setVelocity(knock * 220, -320);
    this.tweens.add({ targets: this.hero, alpha: 0.3, duration: 110, yoyo: true, repeat: 5, onComplete: () => this.hero.setAlpha(1) });
    if (this.lives <= 0) {
      this.lives = this.maxLives;
      if (!this.hasLives) this.toastInWorld("Lives refilled. Your score isn't affected.");
    }
    this.pushStatus();
  }

  private fall() {
    this.hurt(0);
    this.hero.setPosition(this.respawn.x, this.respawn.y);
    (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
  }

  private toastInWorld(text: string) {
    const t = this.add
      .text(this.hero.x, this.hero.y - 40, text, { fontFamily: "monospace", fontSize: "10px", color: PAL.signal, backgroundColor: "#070d16", padding: { x: 4, y: 2 } })
      .setOrigin(0.5)
      .setDepth(9600)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 2200, onComplete: () => t.destroy() });
  }

  update(time: number) {
    const body = this.hero.body as Phaser.Physics.Arcade.Body;

    // enemies patrol (also while input is off they keep still: the game is paused anyway)
    const th = this.threat;
    const dts = Math.min(this.game.loop.delta, 50) / 1000;
    const play = this.inputOn && this.ready;
    for (const e of this.enemies) {
      if (!e.alive) {
        /* from threat 2, stomped blobs reboot after a while (out of sight) */
        if (play && th >= 2 && e.deadAt && time - e.deadAt > 9000 && Math.abs(this.hero.x - (e.min + e.max) / 2) > 420) {
          e.alive = true;
          e.deadAt = 0;
          e.sprite = this.add.sprite((e.min + e.max) / 2, e.baseY, e.kind === "flier" ? "pj-bird" : "pj-enemy", "a").setDepth(5);
          e.sprite.play(e.kind === "flier" ? "pj-flap" : "pj-blob");
        }
        continue;
      }
      if (!play) continue;
      e.sprite.x += e.v * (1 + th * 0.1) * dts;
      if (e.sprite.x < e.min || e.sprite.x > e.max) {
        e.v = -e.v;
        e.sprite.x = Phaser.Math.Clamp(e.sprite.x, e.min, e.max);
      }
      e.sprite.setFlipX(e.v > 0);
      if (e.kind === "flier") {
        /* fliers bob up and down as they patrol */
        e.hop += dts * 2.2;
        e.sprite.y = e.baseY + Math.sin(e.hop) * 14;
        continue;
      }
      /* from threat 3 they hop */
      if (th >= 3) {
        e.hop += dts * (1.2 + th * 0.08);
        const ph = e.hop % 2.2;
        e.sprite.y = GROUND_Y - 10 - (ph < 0.6 ? Math.sin((ph / 0.6) * Math.PI) * 44 : 0);
      }
      /* from threat 5 some shoot sparks along the ground at you */
      if (th >= 5 && e.shooter && time >= e.fireAt && Math.abs(this.hero.x - e.sprite.x) < 320) {
        e.fireAt = time + Math.max(1400, 3000 - th * 120);
        const dir = this.hero.x < e.sprite.x ? -1 : 1;
        const img = this.add.rectangle(e.sprite.x + dir * 10, GROUND_Y - 12, 8, 4, 0xff4d6d).setDepth(6);
        this.sparks.push({ img, vx: dir * (160 + th * 10), life: 2.2 });
      }
    }
    for (const sp of this.sparks) {
      if (!play) break;
      sp.img.x += sp.vx * dts;
      sp.life -= dts;
      const hb0 = this.hero.getBounds();
      if (sp.life > 0 && Phaser.Geom.Rectangle.Contains(hb0, sp.img.x, sp.img.y)) {
        sp.life = 0;
        this.hurt(sp.vx > 0 ? 1 : -1);
      }
    }
    this.sparks = this.sparks.filter((sp) => (sp.life > 0 ? true : (sp.img.destroy(), false)));

    if (!this.inputOn) {
      body.setVelocityX(0);
      body.setGravityY(0);
      this.prompt.setVisible(false);
      return;
    }

    // run: accelerate toward the target speed (less grip in the air)
    const v = this.moveVector();
    const grounded = body.blocked.down || body.touching.down;
    const target = v.x * this.speedFor(RUN);
    const rate = (target === 0 ? DECEL : ACCEL) * (grounded ? 1 : AIR_CONTROL) * (this.game.loop.delta / 1000);
    const vx = body.velocity.x;
    body.setVelocityX(Math.abs(target - vx) <= rate ? target : vx + Math.sign(target - vx) * rate);
    if (v.x !== 0) this.hero.setFlipX(v.x < 0);

    // jump: buffered press + coyote time; hold for height, release to cut it short
    if (grounded) {
      this.lastGrounded = time;
      this.jumpCut = false;
    }
    const k = this.keys;
    const stickUpNow = this.bridge.input.y < -0.55;
    const pressed =
      Phaser.Input.Keyboard.JustDown(k.UP) ||
      Phaser.Input.Keyboard.JustDown(k.W) ||
      Phaser.Input.Keyboard.JustDown(k.SPACE) ||
      (stickUpNow && !this.stickUp);
    this.stickUp = stickUpNow;
    if (pressed) this.jumpBufferedAt = time;
    const held = k.UP.isDown || k.W.isDown || k.SPACE.isDown || stickUpNow;

    if (time - this.jumpBufferedAt < BUFFER_MS && time - this.lastGrounded < COYOTE_MS) {
      body.setVelocityY(JUMP_V);
      this.sfx("jump");
      this.jumpBufferedAt = -10_000;
      this.lastGrounded = -10_000;
      this.jumpCut = false;
    }
    if (!held && body.velocity.y < 0 && !this.jumpCut) {
      body.setVelocityY(body.velocity.y * JUMP_CUT);
      this.jumpCut = true;
    }
    // fall faster than you rise
    body.setGravityY(body.velocity.y > 0 ? G_FALL - G_UP : 0);

    if (!grounded) {
      this.hero.anims.stop();
      this.hero.setFrame("jump");
    } else if (Math.abs(body.velocity.x) > 10) {
      this.hero.anims.play("pj-run", true);
    } else {
      this.hero.anims.stop();
      this.hero.setFrame("idle");
    }

    // pits
    if (this.hero.y > H + 60) this.fall();

    // collisions with blobs: stomp from above, otherwise bump
    const hb = this.hero.getBounds();
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const eb = e.sprite.getBounds();
      if (!Phaser.Geom.Intersects.RectangleToRectangle(hb, eb)) continue;
      if (body.velocity.y > 0 && hb.bottom < eb.top + 10) {
        e.alive = false;
        e.deadAt = time;
        burst(this, e.sprite.x, e.sprite.y, HEX.alert, 10);
        e.sprite.destroy();
        body.setVelocityY(JUMP_V * 0.8); // stomp bounce
        this.sfx("hit");
        this.jumpCut = true;
      } else {
        this.hurt(this.hero.x < e.sprite.x ? -1 : 1);
      }
    }

    // questions: gates (run into them) and coins (touch them)
    const interact = Phaser.Input.Keyboard.JustDown(k.E) || this.bridge.consumeInteract();
    let near: { anchor: string; x: number; y: number; asked: boolean; set: () => void } | null = null;
    const onGround = body.blocked.down || body.touching.down;
    for (const g of this.gates) {
      if (g.done) continue;
      /* Right at the laser (its body stops the hero ~18 px before the
         centre) and standing on the ground, not flying past mid-jump. */
      if (onGround && this.hero.x > g.x - GATE_REACH && this.hero.x < g.x) {
        near = { anchor: g.anchor, x: g.x, y: GROUND_Y - 140, asked: g.asked, set: () => (g.asked = true) };
        break;
      }
    }
    if (!near) {
      for (const c of this.coins) {
        if (c.done) continue;
        if (Phaser.Math.Distance.Between(this.hero.x, this.hero.y, c.sprite.x, c.sprite.y) < 26) {
          near = { anchor: c.anchor, x: c.sprite.x, y: c.sprite.y - 34, asked: c.asked, set: () => (c.asked = true) };
          break;
        }
      }
    }
    if (near) {
      this.prompt
        .setText(this.ready ? (this.cfg.touch ? "Tap Interact to answer" : "Press E to answer") : "Starting…")
        .setPosition(near.x, near.y)
        .setVisible(true);
      /* Opens by itself the first time; E (or Interact) reopens it. */
      if ((!near.asked || interact) && this.ready) {
        near.set();
        this.requestQuestion(near.anchor);
      }
    } else {
      this.prompt.setVisible(false);
      for (const g of this.gates) if (!g.done && this.hero.x < g.x - 140) g.asked = false;
    }

    // destination reached (re-sent every 1.5 s until the game ends, in case
    // it arrived while something else was open)
    if (this.hero.x > this.host.x - 40 && this.gates.every((g) => g.done) && time - this.goalSentAt > 1500) {
      if (!this.reachedHost) burst(this, this.host.x, GROUND_Y - 60, HEX.signal, 30);
      this.reachedHost = true;
      this.goalSentAt = time;
      this.reachGoal();
    }
  }
}
