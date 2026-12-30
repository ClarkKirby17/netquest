import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  isDifficulty, LEVELS, makeGates, MEDIUM_INFO, PLACE_INFO, readLog,
  type Difficulty, type Gate, type Medium, type Place,
} from "@/lib/skill/signal-racer";
import { makeArt } from "./art";

/* ══════════════════════════════════════════════════════════════
   SIGNAL RACER (Module 4: Physical Layer), a 3D-style arcade racer,
   single player

   Controls: ← → (A D) steer · ↓ (S) brake; the car accelerates on
   its own. Gamepad: stick, B/X brake. Touch: joystick steers, pull
   it down to brake.

   The road is drawn the classic way (OutRun and friends): a list of
   segments projected from the camera, nearest last. Before each place
   the road splits into four lanes under gantry signs, one medium per
   lane; the lane you are in when you pass under is the grade
   ("3:STP"). The right medium gives a boost; the wrong one fills the
   screen with static and slows you for that stretch. Rivals,
   position and time are just the race: never graded.
   ══════════════════════════════════════════════════════════════ */

const W = 960;
const H = 540;
const SEG = 200;
const ROAD = 2000; // half the road's width
const CAM_H = 1000;
const DEPTH = 1 / Math.tan((50 * Math.PI) / 180);
const DRAW = 240;
const PLAYER_Z = CAM_H * DEPTH;
const APPROACH = 130; // segments from a place's start to its gate
const STRETCH = 210; // segments of the place after its gate
const LANES = 4;

type P3 = { x: number; y: number; z: number; sx: number; sy: number; sw: number; scale: number; cz: number };
type Sprite = { key: string; offset: number; width: number; lift?: number };
type Seg = { index: number; p1: P3; p2: P3; curve: number; sprites: Sprite[]; grass: number; dark: boolean; clip: number; zone: number };
type Rival = { z: number; offset: number; speed: number; key: string; target: number };

const GRASS: Record<Place | "start", [number, number]> = {
  start: [0x1d5a3a, 0x184e32],
  factory: [0x4a4a52, 0x404048],
  longhaul: [0x3a7a2a, 0x336d25],
  cabletv: [0x2f6e3a, 0x2a6234],
  desk: [0x3a4458, 0x343d50],
  roam: [0x3a4a5a, 0x334252],
  earbuds: [0x3a8a3a, 0x347c34],
  campus: [0x5a7a2a, 0x516e25],
  sensors: [0x2f7a4a, 0x2a6d42],
  metro: [0x2a2f45, 0x252a3e],
};
const SCENERY: Record<Place, [string, number][]> = {
  factory: [["sr-factory", 2600], ["sr-motor", 1200], ["sr-pole", 700]],
  longhaul: [["sr-tree", 900], ["sr-kmsign", 800], ["sr-tree", 1100]],
  cabletv: [["sr-house", 1600], ["sr-pole", 700], ["sr-tree", 900]],
  desk: [["sr-office", 2400], ["sr-tree", 800], ["sr-office", 2000]],
  roam: [["sr-office", 2200], ["sr-people", 900], ["sr-tree", 800]],
  earbuds: [["sr-park", 900], ["sr-tree", 1000], ["sr-park", 900]],
  campus: [["sr-campus", 2600], ["sr-tree", 1000], ["sr-campus", 2400]],
  sensors: [["sr-house", 1600], ["sr-tree", 900], ["sr-house", 1500]],
  metro: [["sr-tower", 1300], ["sr-office", 2200], ["sr-tower", 1200]],
};

const easeIn = (a: number, b: number, t: number) => a + (b - a) * t * t;
const easeInOut = (a: number, b: number, t: number) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

export class RaceScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private gates: Gate[] = [];
  private calls = new Map<number, Medium>();
  private segs: Seg[] = [];
  private gateSeg: number[] = [];
  private finishSeg = 0;
  private trackLen = 0;

  private pos = 0;
  private playerX = 0;
  private speed = 0;
  private maxSpeed = 7000;
  private nextGate = 0;
  private boostUntil = 0;
  private noisyZone = -1;
  private skyX = 0;
  private rivals: Rival[] = [];
  private finished = false;
  private steer = 0;
  private lastHit = 0;

  private gfx!: Phaser.GameObjects.Graphics;
  private view = { x: 0, y: 0, w: W, h: H };
  private sky!: Phaser.GameObjects.Image;
  private pool: Phaser.GameObjects.Image[] = [];
  private poolUsed = 0;
  private car!: Phaser.GameObjects.Image;
  private far!: Phaser.GameObjects.TileSprite;
  private staticFx!: Phaser.GameObjects.TileSprite;
  private hudSpeed!: Phaser.GameObjects.Text;
  private hudPos!: Phaser.GameObjects.Text;
  private ahead!: Phaser.GameObjects.Text;
  private aheadLanes: Phaser.GameObjects.Text[] = [];
  private hint!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private hudAt = 0;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "sr-play" });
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
      this.add.text(W / 2, H / 2, "Loading the track…", { fontFamily: "Inter, sans-serif", fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.gates = makeGates(this.cfg.seed, this.difficulty);
    for (const [i, m] of saved.calls) if (i < this.gates.length) this.calls.set(i, m);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    this.maxSpeed = 7000 * LEVELS[this.difficulty].speed;

    this.buildTrack();
    /* A reloaded session starts at the first gate it hasn't passed. */
    while (this.nextGate < this.gates.length && this.calls.has(this.nextGate)) this.nextGate++;
    if (this.nextGate > 0) this.pos = (this.gateSeg[this.nextGate - 1] + STRETCH - 20) * SEG;
    this.makeRivals();

    this.sky = this.add.image(0, 0, "sr-sky").setOrigin(0, 0).setDisplaySize(W, H / 2 + 40).setDepth(-100);
    this.far = this.add.tileSprite(0, H / 2 - 150, W, 200, "sr-far").setOrigin(0, 0).setDepth(-90);
    this.gfx = this.add.graphics().setDepth(-50);
    this.car = this.add.image(W / 2, H - 14, "sr-player", "player-straight").setOrigin(0.5, 1).setScale(1.5).setDepth(1000);
    this.staticFx = this.add.tileSprite(0, 0, W, H, "sr-static").setOrigin(0, 0).setDepth(1500).setAlpha(0).setBlendMode(Phaser.BlendModes.SCREEN);

    const font = { fontFamily: "Inter, sans-serif", fontStyle: "900" };
    this.hudSpeed = this.add.text(W - 24, H - 22, "", { ...font, fontSize: "30px", color: "#e9fbff" }).setOrigin(1, 1).setDepth(2000).setStroke("#03050c", 6).setResolution(2);
    this.hudPos = this.add.text(24, H - 22, "", { ...font, fontSize: "26px", color: "#ffd23d" }).setOrigin(0, 1).setDepth(2000).setStroke("#03050c", 6).setResolution(2);
    this.ahead = this.add.text(W / 2, 76, "", { ...font, fontSize: "17px", color: "#ffd23d", align: "center" }).setOrigin(0.5, 0).setDepth(2000).setStroke("#03050c", 6).setResolution(2);
    this.hint = this.add.text(W / 2, 124, "Steer ← → into the lane with the right medium, then drive under its sign", { fontFamily: "Inter, sans-serif", fontStyle: "800", fontSize: "13px", color: "#e9fbff" })
      .setOrigin(0.5, 0).setDepth(2000).setStroke("#03050c", 5).setResolution(2).setVisible(false);
    for (let k = 0; k < LANES; k++) {
      this.aheadLanes.push(this.add.text(W / 2 + (k - 1.5) * 200, 340, "", { ...font, fontSize: "16px", color: "#e9fbff", align: "center", backgroundColor: "#0c2a1add", padding: { x: 10, y: 6 }, fixedWidth: 180 })
        .setOrigin(0.5, 1).setDepth(2000).setResolution(2));
    }
    this.banner = this.add.text(W / 2, H * 0.36, "", { ...font, fontSize: "40px", color: "#e9fbff", align: "center" }).setOrigin(0.5).setDepth(2100).setAlpha(0).setStroke("#03050c", 8).setShadow(0, 0, "#2fd6ff", 16, true, true).setResolution(2);
    this.feed = this.add.text(W / 2, H - 96, "", { fontFamily: "Inter, sans-serif", fontStyle: "800", fontSize: "16px", color: "#e9fbff", align: "center", wordWrap: { width: 760 } }).setOrigin(0.5, 1).setDepth(2100).setAlpha(0).setStroke("#03050c", 6).setResolution(2);

    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,DOWN,UP,A,D,S,W") as Record<string, Phaser.Input.Keyboard.Key>;
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));
    this.flashBanner("SIGNAL RACER\nGO!", 1600);
    this.say("Before each place, steer into the lane with the right medium for it.", "#e9fbff", 4200);
    this.render();
    this.status();
    this.bridge.emit("ready", undefined);
  }

  /** Fill the screen (no black bars) and keep the HUD inside what's visible. */
  private fit() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    const zoom = Math.max(this.scale.width / W, this.scale.height / H);
    cam.setZoom(zoom);
    cam.centerOn(W / 2, H / 2);
    const vw = this.scale.width / zoom;
    const vh = this.scale.height / zoom;
    this.view = { x: W / 2 - vw / 2, y: H / 2 - vh / 2, w: vw, h: vh };
    const v = this.view;
    this.sky?.setPosition(v.x, v.y).setDisplaySize(v.w, H / 2 + 40 - v.y);
    this.far?.setX(v.x).setSize(v.w, 200);
    this.staticFx?.setPosition(v.x, v.y).setSize(v.w, v.h);
    this.hudSpeed?.setPosition(v.x + v.w - 24, v.y + v.h - 22);
    this.hudPos?.setPosition(v.x + 24, v.y + v.h - 22);
    this.feed?.setY(v.y + v.h - 210);
    /* Below the page's own header strip. */
    this.ahead?.setY(v.y + 96);
    this.hint?.setY(v.y + 124);
    /* The lane picker sits just above the car: left to right = the road's lanes. */
    this.aheadLanes.forEach((t) => t.setY(v.y + v.h - 128));
  }

  /* ─────────────────────────── the track ─────────────────────────── */

  private buildTrack() {
    let seed = 7;
    for (const ch of this.cfg.seed ?? "x") seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let y = 0;
    const add = (n: number, curve: number, hill: number, zone: number, grass: number, ease: "in" | "io" = "io") => {
      const y0 = y;
      const y1 = y0 + hill * SEG;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const c = ease === "in" ? easeIn(0, curve, Math.min(1, t * 3)) * (t > 0.66 ? (1 - t) * 3 : 1) : easeInOut(0, curve, Math.sin(t * Math.PI));
        const yy = easeInOut(y0, y1, (i + 1) / n);
        const index = this.segs.length;
        const prevY = index ? this.segs[index - 1].p2.y : 0;
        this.segs.push({
          index,
          p1: { x: 0, y: prevY, z: index * SEG, sx: 0, sy: 0, sw: 0, scale: 0, cz: 0 },
          p2: { x: 0, y: yy, z: (index + 1) * SEG, sx: 0, sy: 0, sw: 0, scale: 0, cz: 0 },
          curve: c,
          sprites: [],
          grass,
          dark: Math.floor(index / 3) % 2 === 0,
          clip: 0,
          zone,
        });
      }
      y = y1;
    };
    const curve = () => (rand() < 0.25 ? 0 : (rand() < 0.5 ? -1 : 1) * (2 + rand() * 4));
    const hill = () => (rand() < 0.4 ? 0 : (rand() - 0.5) * 60);

    add(60, 0, 0, -1, -1);
    for (let i = 3; i < 58; i += 9) this.sprite(i, "sr-tree", rand() < 0.5 ? -1.6 : 1.6, 900);
    this.gates.forEach((g, gi) => {
      const start = this.segs.length;
      add(APPROACH / 2, curve(), hill(), gi, gi);
      add(APPROACH / 2, 0, hill() / 2, gi, gi);
      const gate = start + APPROACH - 1;
      this.gateSeg.push(gate);
      /* The place's billboard, twice on the way, then its scenery showing ahead. */
      this.sprite(start + 12, `sr-board-${g.place}`, -2.4, 1100);
      this.sprite(start + 56, `sr-board-${g.place}`, 2.4, 1100);
      for (let s = start + 80; s < gate - 4; s += 14) this.scenery(g.place, s, rand);
      /* The gantry: posts, a beam, and four signs over the lanes. */
      for (const side of [-1.08, 1.08]) this.sprite(gate, "sr-post", side, 180);
      this.sprite(gate, "sr-beam", 0, 4400, 1500);
      g.lanes.forEach((m, k) => this.sprite(gate, `sr-sign-${m}`, -0.75 + k * 0.5, 820, 1120));
      add(STRETCH / 2, curve(), hill(), gi, gi);
      add(STRETCH / 2, curve(), hill(), gi, gi);
      for (let s = gate + 6; s < start + APPROACH + STRETCH - 4; s += 11) this.scenery(g.place, s, rand);
    });
    this.finishSeg = this.segs.length + 30;
    add(120, 0, 0, -1, -1);
    for (const side of [-1.08, 1.08]) this.sprite(this.finishSeg, "sr-post", side, 180);
    this.sprite(this.finishSeg, "sr-finish", 0, 4400, 1500);
    this.trackLen = this.segs.length * SEG;
  }

  private sprite(seg: number, key: string, offset: number, width: number, lift = 0) {
    this.segs[seg]?.sprites.push({ key, offset, width, lift });
  }

  private scenery(place: Place, seg: number, rand: () => number) {
    const list = SCENERY[place];
    const [key, width] = list[Math.floor(rand() * list.length)];
    const side = rand() < 0.5 ? -1 : 1;
    this.sprite(seg, key, side * (1.35 + rand() * 0.9 + width / 4000), width);
  }

  private makeRivals() {
    const n = LEVELS[this.difficulty].rivals;
    for (let i = 0; i < n; i++) {
      this.rivals.push({
        z: this.pos + (8 + i * 14) * SEG,
        offset: -0.75 + (i % 4) * 0.5,
        speed: this.maxSpeed * (0.62 + (i % 5) * 0.06),
        key: `sr-rival-${i % 4}`,
        target: -0.75 + (i % 4) * 0.5,
      });
    }
  }

  private segAt(z: number) {
    return this.segs[Phaser.Math.Clamp(Math.floor(z / SEG), 0, this.segs.length - 1)];
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, delta: number) {
    if (!this.segs.length) return;
    const dt = Math.min(0.05, delta / 1000);
    const playing = this.ready && this.inputOn && !this.finished;
    if (playing) this.drive(time, dt);
    else if (this.finished) this.speed = Math.max(0, this.speed - this.maxSpeed * dt * 0.6);
    this.render();
    if (time > this.hudAt) {
      this.hudAt = time + 250;
      this.status();
    }
  }

  private drive(time: number, dt: number) {
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    let steer = 0;
    if (k.LEFT.isDown || k.A.isDown || btn(14) || axis(0) < -0.3 || t.x < -0.3) steer -= 1;
    if (k.RIGHT.isDown || k.D.isDown || btn(15) || axis(0) > 0.3 || t.x > 0.3) steer += 1;
    const brake = k.DOWN.isDown || k.S.isDown || btn(1) || btn(2) || t.y > 0.5 || axis(1) > 0.6;
    this.steer = steer;

    const seg = this.segAt(this.pos + PLAYER_Z);
    const pct = this.speed / this.maxSpeed;
    const dx = dt * 2 * pct;
    this.playerX += steer * dx;
    this.playerX -= dx * pct * seg.curve * 0.3;

    /* Speed: on its own, minus brakes, grass and static. */
    const noisy = this.noisyZone === seg.zone && seg.zone >= 0;
    const top = this.maxSpeed * (time < this.boostUntil ? 1.25 : noisy ? 0.62 : 1);
    if (brake) this.speed -= this.maxSpeed * dt;
    else if (this.speed < top) this.speed += (this.maxSpeed / 4.5) * dt;
    else this.speed -= (this.maxSpeed / 3) * dt;
    if (Math.abs(this.playerX) > 1.05 && this.speed > this.maxSpeed / 3.5) this.speed -= this.maxSpeed * 0.7 * dt;
    this.playerX = Phaser.Math.Clamp(this.playerX, -2.2, 2.2);
    this.speed = Phaser.Math.Clamp(this.speed, 0, this.maxSpeed * 1.25);

    /* Rivals: drift between lanes; bump them and you lose speed. */
    for (const r of this.rivals) {
      r.z += r.speed * dt;
      if (Math.random() < 0.004) r.target = -0.75 + Math.floor(Math.random() * 4) * 0.5;
      r.offset += Phaser.Math.Clamp(r.target - r.offset, -dt * 0.6, dt * 0.6);
      const gap = r.z - (this.pos + PLAYER_Z);
      if (gap > 0 && gap < SEG * 1.2 && Math.abs(r.offset - this.playerX) < 0.32 && this.speed > r.speed && time > this.lastHit) {
        this.lastHit = time + 600;
        this.speed = r.speed * 0.8;
        this.cameras.main.shake(120, 0.006);
        this.sfx("hurt");
      }
    }

    this.pos = Math.min(this.trackLen - SEG * 4, this.pos + this.speed * dt);
    this.skyX += seg.curve * pct * dt * 30;
    this.checkGate(time);
    if (this.pos + PLAYER_Z >= this.finishSeg * SEG) this.finish();
  }

  /* ─────────────────────────── gates (graded) ─────────────────────────── */

  private checkGate(time: number) {
    const i = this.nextGate;
    if (i >= this.gates.length) return;
    if (this.pos + PLAYER_Z < this.gateSeg[i] * SEG) return;
    this.nextGate++;
    const g = this.gates[i];
    const lane = Phaser.Math.Clamp(Math.floor((this.playerX + 1) / 0.5), 0, LANES - 1);
    const m = g.lanes[lane];
    const info = PLACE_INFO[g.place];
    if (!this.calls.has(i)) {
      this.calls.set(i, m);
      this.log(`${i}:${m}`);
    }
    if (m === info.answer) {
      this.boostUntil = time + 3000;
      this.noisyZone = -1;
      this.flashBanner("CLEAN SIGNAL!", 900);
      this.say(`✓ ${MEDIUM_INFO[m].name}: ${info.why}.`, "#3ddc84", 3800);
      this.sfx("power");
    } else {
      this.noisyZone = i;
      this.flashBanner("SIGNAL LOSS", 900);
      this.say(`✗ ${MEDIUM_INFO[m].name} doesn't suit a ${info.title.toLowerCase()}. ${MEDIUM_INFO[info.answer].name}: ${info.why}.`, "#ffb84d", 5200);
      this.sfx("break");
    }
    this.status();
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    const place = 1 + this.rivals.filter((r) => r.z > this.pos + PLAYER_Z).length;
    let right = 0;
    this.gates.forEach((g, i) => this.calls.get(i) === PLACE_INFO[g.place].answer && right++);
    this.flashBanner(`FINISH!\nPosition ${place} of ${this.rivals.length + 1}`, 3000);
    this.say(`${right} of ${this.gates.length} places got the right medium`, "#3ddc84", 3000);
    this.sfx("power");
    this.status();
    this.time.delayedCall(3000, () => this.bridge.emit("complete", undefined));
  }

  /* ─────────────────────────── drawing the road ─────────────────────────── */

  private project(p: P3, camX: number, camY: number, camZ: number) {
    const cx = p.x - camX;
    const cy = p.y - camY;
    p.cz = p.z - camZ;
    p.scale = DEPTH / p.cz;
    p.sx = Math.round(W / 2 + p.scale * cx * (W / 2));
    p.sy = Math.round(H / 2 - p.scale * cy * (H / 2));
    p.sw = Math.round(p.scale * ROAD * (W / 2));
  }

  private quad(color: number, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number) {
    this.gfx.fillStyle(color, 1);
    this.gfx.fillPoints([{ x: x1 - w1, y: y1 }, { x: x1 + w1, y: y1 }, { x: x2 + w2, y: y2 }, { x: x2 - w2, y: y2 }], true);
  }

  private render() {
    if (!this.segs.length) return;
    const g = this.gfx;
    g.clear();
    this.poolUsed = 0;
    const base = this.segAt(this.pos);
    const basePct = (this.pos % SEG) / SEG;
    const playerSeg = this.segAt(this.pos + PLAYER_Z);
    const playerPct = ((this.pos + PLAYER_Z) % SEG) / SEG;
    const playerY = playerSeg.p1.y + (playerSeg.p2.y - playerSeg.p1.y) * playerPct;
    let maxy = H;
    let x = 0;
    let dx = -(base.curve * basePct);
    const visible: Seg[] = [];

    for (let n = 0; n < DRAW; n++) {
      const s = this.segs[base.index + n];
      if (!s) break;
      this.project(s.p1, this.playerX * ROAD - x, playerY + CAM_H, this.pos);
      this.project(s.p2, this.playerX * ROAD - x - dx, playerY + CAM_H, this.pos);
      x += dx;
      dx += s.curve;
      s.clip = maxy;
      if (s.p1.cz <= DEPTH || s.p2.sy >= s.p1.sy || s.p2.sy >= maxy) continue;
      visible.push(s);
      maxy = s.p1.sy;
    }
    /* Paint far to near, each slice overlapping the one behind it by a
       pixel, so no seams show between slices. */
    for (let v = visible.length - 1; v >= 0; v--) {
      const s = visible[v];
      const { p1, p2 } = s;
      const top = p2.sy - 1;
      const grass = s.grass >= 0 ? GRASS[this.gates[s.grass].place] : GRASS.start;
      g.fillStyle(s.dark ? grass[0] : grass[1], 1).fillRect(this.view.x, top, this.view.w, p1.sy - top + 1);
      const r1 = p1.sw / 6;
      const r2 = p2.sw / 6;
      this.quad(s.dark ? 0xd8dee8 : 0xc0283a, p1.sx, p1.sy + 1, p1.sw + r1, p2.sx, top, p2.sw + r2);
      const gateNear = this.gateSeg.some((gs) => s.index <= gs && s.index > gs - 50);
      this.quad(s.dark ? (gateNear ? 0x3a3f58 : 0x4a4d58) : gateNear ? 0x353a52 : 0x44474f, p1.sx, p1.sy + 1, p1.sw, p2.sx, top, p2.sw);
      /* Lane lines (solid near a gate: the lanes are the choice). */
      if (s.dark || gateNear) {
        const lw1 = p1.sw / 40;
        const lw2 = p2.sw / 40;
        for (let k = 1; k < LANES; k++) {
          const f = -1 + (k * 2) / LANES;
          this.quad(gateNear ? 0xffd23d : 0xe9fbff, p1.sx + p1.sw * f, p1.sy + 1, lw1, p2.sx + p2.sw * f, top, lw2);
        }
      }
    }

    /* Sprites and rivals, far to near. */
    for (let n = DRAW - 1; n > 0; n--) {
      const s = this.segs[base.index + n];
      if (!s || s.p1.cz <= DEPTH) continue;
      for (const sp of s.sprites) this.drawSprite(s, sp.key, undefined, sp.offset, sp.width, sp.lift ?? 0, DRAW - n);
      for (const r of this.rivals) {
        if (Math.floor(r.z / SEG) === s.index) this.drawSprite(s, r.key, undefined, r.offset, 520, 0, DRAW - n + 0.5);
      }
    }
    for (let i = this.poolUsed; i < this.pool.length; i++) this.pool[i].setVisible(false);

    /* Player car: leans into turns, bumps on the grass. */
    const off = Math.abs(this.playerX) > 1.05 && this.speed > 200;
    this.car.setFrame(this.steer < 0 ? "player-left" : this.steer > 0 ? "player-right" : "player-straight");
    this.car.setY(H - 14 + (off ? Math.sin(this.time.now / 40) * 3 : Math.sin(this.time.now / 90) * (this.speed / this.maxSpeed)));
    this.far.setTilePosition(this.skyX * 4, 0);
    const noisy = this.noisyZone >= 0 && playerSeg.zone === this.noisyZone;
    this.staticFx.setAlpha(noisy ? 0.2 + Math.random() * 0.12 : 0).setTilePosition(Math.random() * 256, Math.random() * 256);
    this.car.setAlpha(noisy && Math.random() < 0.15 ? 0.5 : 1);
    this.hud();
  }

  private drawSprite(s: Seg, key: string, frame: string | undefined, offset: number, width: number, lift: number, depth: number) {
    const scale = s.p1.scale;
    const destW = width * scale * (W / 2);
    if (destW < 2) return;
    const img = this.pool[this.poolUsed] ?? this.pool[this.pool.push(this.add.image(0, 0, key).setOrigin(0.5, 1)) - 1];
    this.poolUsed++;
    img.setTexture(key, frame);
    const tex = img.frame;
    const destH = destW * (tex.realHeight / tex.realWidth);
    const x = s.p1.sx + scale * offset * ROAD * (W / 2);
    const y = s.p1.sy - scale * lift * (H / 2);
    img.setVisible(true).setDepth(depth).setPosition(x, y).setDisplaySize(destW, destH);
    /* Hidden behind a hill: crop the part below the horizon line. */
    const top = y - destH;
    if (top >= s.clip) {
      img.setVisible(false);
    } else if (y > s.clip) {
      const keep = (s.clip - top) / destH;
      img.setCrop(0, 0, tex.realWidth, tex.realHeight * keep);
    } else img.setCrop();
  }

  private hud() {
    const kmh = Math.round((this.speed / this.maxSpeed) * 260);
    this.hudSpeed.setText(`${kmh} km/h`);
    const place = 1 + this.rivals.filter((r) => r.z > this.pos + PLAYER_Z).length;
    this.hudPos.setText(`POS ${place}/${this.rivals.length + 1}`);
    /* The next place and its lanes, left to right, as it comes up. */
    const i = this.nextGate;
    const near = i < this.gates.length && this.gateSeg[i] * SEG - (this.pos + PLAYER_Z) < 150 * SEG;
    if (near && !this.finished) {
      const g = this.gates[i];
      const metres = Math.max(0, Math.round((this.gateSeg[i] * SEG - (this.pos + PLAYER_Z)) / 100));
      this.ahead.setText(`AHEAD: ${PLACE_INFO[g.place].title.toUpperCase()} · ${PLACE_INFO[g.place].sign} · ${metres} m`).setVisible(true);
      this.hint.setVisible(true);
      /* The lane you're in now: that's your answer when you pass under the gantry. */
      const lane = Phaser.Math.Clamp(Math.floor((this.playerX + 1) / 0.5), 0, LANES - 1);
      this.aheadLanes.forEach((t, k) =>
        t.setText(`${k === lane ? "▼ YOUR LANE\n" : "\n"}${MEDIUM_INFO[g.lanes[k]].short}`).setVisible(true)
          .setBackgroundColor(k === lane ? "#1e9a5aee" : "#0c2a1acc").setColor(k === lane ? "#ffffff" : "#b8c8d8").setScale(k === lane ? 1.08 : 1));
    } else {
      this.ahead.setVisible(false);
      this.hint.setVisible(false);
      this.aheadLanes.forEach((t) => t.setVisible(false));
    }
  }

  /* ─────────────────────────── reporting ─────────────────────────── */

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
    this.gates.forEach((g, i) => this.calls.get(i) === PLACE_INFO[g.place].answer && right++);
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    const done = Math.min(1, (this.pos + PLAYER_Z) / (this.finishSeg * SEG));
    this.bridge.emit("progress", { value: done, label: `Gate ${Math.min(this.nextGate + 1, this.gates.length)}/${this.gates.length}` });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
