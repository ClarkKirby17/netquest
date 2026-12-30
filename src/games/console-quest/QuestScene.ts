import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  isDifficulty, JOBS, lesson, makeJobs, MODE_INFO, MODES, readLog,
  type Difficulty, type JobKind, type Mode,
} from "@/lib/skill/console-quest";
import { ART_SCALE, makeArt } from "./art";
import { find, FLOOR_LOOK, FLOORS, ROOM_H, ROOM_W, T } from "./rooms";
import { showReview } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   CONSOLE QUEST (Module 2: Basic Switch and End Device
   Configuration), a top-down dungeon game, single player

   Controls: WASD / arrows move · J or Space swing · E, K or Enter use
   (pick up a job, run it at a terminal). Gamepad: stick, X/B swing,
   A use. Touch: joystick; Interact uses whatever is next to you, or
   swings.

   The dungeon is the switch: floor 1 is User EXEC (Switch>), the
   stairs down are "enable", "configure terminal", "interface vlan 1";
   the stairs up are "disable" / "exit"; the "end" pad goes back to #.
   Ma'am Lia, the senior admin in the lobby, hands out the jobs as
   quests: talk to her (E), accept, take the job to a floor and run it
   at its terminal, then come back to turn it in for the next one. The
   first floor a job is tried on is its grade
   ("3:G"). Monsters, pits of live ports and the boss are the action
   and never graded (no lives: dying only costs time).
   ══════════════════════════════════════════════════════════════ */

const GAP = 96; // space between floor rooms in the world
const SPEED = 135;
const HP_MAX = 6; // three hearts
const HUD_W = 150;
const HUD_SCALE = 1.2;

const DIFF = {
  easy: { dmg: 1, shootEvery: 3200, chase: 52, bossHp: 12, extra: 0 },
  medium: { dmg: 1, shootEvery: 2600, chase: 62, bossHp: 16, extra: 1 },
  hard: { dmg: 2, shootEvery: 2000, chase: 74, bossHp: 20, extra: 2 },
} as const;
const BASE_FOES = [2, 3, 3, 4];
const FOE_KINDS: ("beetle" | "bat" | "bot")[][] = [["beetle"], ["beetle", "bat"], ["bat", "bot"], ["bot", "beetle", "bat"]];
const DOWN_CMD = ["enable", "configure terminal", "interface vlan 1"];
const UP_CMD = ["", "disable", "exit", "exit"];

type Dir = "down" | "up" | "left" | "right";
type Pad = { x: number; y: number; atk: boolean; use: boolean };

type Device = {
  index: number;
  kind: JobKind;
  spot: number;
  img: Phaser.GameObjects.Image;
  bubble: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Image;
  tag: Phaser.GameObjects.Text;
  state: "arriving" | "waiting" | "taken" | "leaving";
  told: boolean;
};

type Quest = "offer" | "active" | "turnin" | "done";
const PLACES = ["the lab switch", "Room 204's switch", "the library switch", "the faculty-room switch", "the registrar's switch", "the clinic's switch", "the canteen switch", "the dean's office switch"];

type Boss = { s: Phaser.Physics.Arcade.Sprite; hp: number; max: number; next: number; step: number; hitUntil: number; shown: boolean };

export class QuestScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private d: (typeof DIFF)[Difficulty] = DIFF.easy;
  private jobs: JobKind[] = [];
  private calls = new Map<number, Mode>();
  private fixed = new Set<number>();
  private nextJob = 0;
  private seen = new Set<JobKind>();
  private devices: (Device | null)[] = [null, null, null];
  /* The quest giver. */
  private npc!: Phaser.GameObjects.Sprite;
  private npcMark!: Phaser.GameObjects.Image;
  private quest: Quest = "offer";
  private turnIn: number | null = null;
  private talk: { box: Phaser.GameObjects.Container; text: Phaser.GameObjects.Text; prompt: Phaser.GameObjects.Text; pages: { text: string; prompt: string; then?: () => void }[]; page: number; typed: number; full: string } | null = null;
  private carry: number | null = null;
  /* Practice job (never graded): carried as -1. */
  private practice: Practice | null = null;
  private pKind: JobKind = "showrun";
  private pFixed = false;
  private carryIcon!: Phaser.GameObjects.Image;
  private complete = false;

  private floor = 0;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private zaps: { img: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  private zapOn = false;
  private foes!: Phaser.Physics.Arcade.Group;
  private eshots!: Phaser.Physics.Arcade.Group;
  private items!: Phaser.Physics.Arcade.Group;
  private nextSpawn = 0;
  private boss: Boss | null = null;
  private bossFloor = -1;

  private hero!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private sword!: Phaser.GameObjects.Image;
  private facing: Dir = "down";
  private hp = HP_MAX;
  private dead = false;
  private invulnUntil = 0;
  private hurtUntil = 0;
  private lockUntil = 0;
  private atkUntil = 0;
  private atkReady = 0;
  private stairLock = false;
  private prev: Pad = { x: 0, y: 0, atk: false, use: false };
  private bits = 0;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private banner!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private hud!: {
    left: Phaser.GameObjects.Container;
    hearts: Phaser.GameObjects.Image[];
    bits: Phaser.GameObjects.Text;
    jobIcon: Phaser.GameObjects.Image;
    jobText: Phaser.GameObjects.Text;
    right: Phaser.GameObjects.Container;
    floors: Phaser.GameObjects.Text[];
    bossBar: Phaser.GameObjects.Rectangle;
    bossBack: Phaser.GameObjects.Rectangle;
  };
  private hudAt = 0;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "cq-play" });
  }

  /* ─────────────────────────── setup ─────────────────────────── */

  create() {
    makeArt(this);
    this.wire();
    if (!this.cfg.seed) {
      this.add.text(480, 240, "Loading the dungeon…", { fontFamily: "Inter, sans-serif", fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.d = DIFF[this.difficulty];
    this.jobs = makeJobs(this.cfg.seed, this.difficulty);
    for (const [i, m] of saved.calls) {
      if (i >= this.jobs.length) continue;
      this.calls.set(i, m);
      this.fixed.add(i); // a reloaded session counts answered jobs as done
      this.seen.add(this.jobs[i]);
    }
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);

    this.walls = this.physics.add.staticGroup();
    this.foes = this.physics.add.group();
    this.eshots = this.physics.add.group();
    this.items = this.physics.add.group();
    FLOORS.forEach((_, f) => this.buildFloor(f));

    this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,J,SPACE,E,K,ENTER") as Record<string, Phaser.Input.Keyboard.Key>;
    this.makeHero();
    this.physics.add.collider(this.foes, this.walls);
    this.physics.add.collider(this.eshots, this.walls, (s) => (s as Phaser.GameObjects.GameObject).destroy());
    this.physics.add.overlap(this.hero, this.foes, (_h, f) => this.hurt((f as Phaser.GameObjects.Sprite).x, (f as Phaser.GameObjects.Sprite).y, this.d.dmg));
    this.physics.add.overlap(this.hero, this.eshots, (_h, s) => {
      const o = s as Phaser.Physics.Arcade.Image;
      const { x, y } = o;
      o.destroy();
      this.hurt(x, y, this.d.dmg);
    });
    this.physics.add.overlap(this.hero, this.items, (_h, it) => this.take(it as Phaser.Physics.Arcade.Image));

    this.banner = this.add.text(0, 0, "", { fontFamily: "Inter, sans-serif", fontSize: "26px", fontStyle: "800", color: "#e9fbff", align: "center" })
      .setOrigin(0.5).setScrollFactor(0).setDepth(5000).setAlpha(0).setShadow(0, 0, "#00d9ff", 14, true, true).setResolution(2).setStroke("#03050f", 6);
    this.feed = this.add.text(0, 0, "", { fontFamily: "Inter, sans-serif", fontSize: "14px", fontStyle: "700", color: "#e9fbff", align: "center" })
      .setOrigin(0.5, 0).setScrollFactor(0).setDepth(5000).setAlpha(0).setWordWrapWidth(560).setStroke("#03050f", 5).setResolution(2);
    this.buildHud();
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.makeMentor();
    if (this.fixed.size >= this.jobs.length) {
      this.quest = "done";
      this.time.delayedCall(800, () => this.startBoss());
    }
    this.markMentor();
    this.flashBanner("CONSOLE QUEST\nFloor 1 · Switch>", 2400);
    if (this.calls.size === 0 && this.fixed.size === 0) this.startPractice();
    else this.say("Ma'am Lia, the senior admin, has work for you. Walk up to her (the ! in the lobby) and press E.", "#e9fbff", 5600);
    this.status();
    this.bridge.emit("ready", undefined);
  }

  private wire() {
    this.unsubs.forEach((u) => u());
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
  }

  private roomY(f: number) {
    return f * (ROOM_H + GAP);
  }

  private buildFloor(f: number) {
    const rows = FLOORS[f];
    const oy = this.roomY(f);
    const m = MODES[f];
    rows.forEach((row, r) =>
      [...row].forEach((ch, k) => {
        const x = k * T + T / 2;
        const y = oy + r * T + T / 2;
        if (ch === "#") {
          this.add.image(x, y, `cq-wall-${f}`).setScale(ART_SCALE).setDepth(-10);
          this.solid(x, y, T, T);
          return;
        }
        this.add.image(x, y, `cq-floor-${f}`, (r + k) % 2 ? "a" : "b").setScale(ART_SCALE).setDepth(-20);
        if (ch === "p") {
          this.add.image(x, y - 4, `cq-pillar-${f}`).setScale(ART_SCALE).setDepth(y + 10);
          this.solid(x, y + 2, T - 4, T - 6);
        } else if (ch === "T") {
          this.add.image(x, y - 4, `cq-terminal-${m}`).setScale(ART_SCALE).setDepth(y + 10);
          this.solid(x, y + 2, T - 2, T - 10);
          this.add.text(x, y - 30, MODE_INFO[m].prompt, { fontFamily: "ui-monospace, monospace", fontSize: "10px", fontStyle: "bold", color: MODE_INFO[m].css })
            .setOrigin(0.5).setDepth(y + 11).setResolution(2).setStroke("#03050f", 4);
        } else if (ch === "v") this.add.image(x, y, `cq-down-${f}`).setScale(ART_SCALE).setDepth(-15);
        else if (ch === "^") this.add.image(x, y, `cq-up-${f}`).setScale(ART_SCALE).setDepth(-15);
        else if (ch === "E") this.add.image(x, y, "cq-endpad").setScale(ART_SCALE).setDepth(-15);
        else if (ch === "o") this.add.image(x, y, "cq-hole").setScale(ART_SCALE).setDepth(-15);
        else if (ch === "x") this.zaps.push({ img: this.add.image(x, y, "cq-zap", "off").setScale(ART_SCALE).setDepth(-15), x, y });
        else if (ch === "D") {
          this.add.image(x, y, "cq-door").setScale(ART_SCALE).setDepth(-10);
          this.solid(x, y, T, T);
        }
      })
    );
    /* A floor name on the wall. */
    this.add.text(ROOM_W - 12, oy + 10, `${FLOOR_LOOK[f].name} · ${MODE_INFO[m].name}`, { fontFamily: "Inter, sans-serif", fontSize: "9px", fontStyle: "800", color: MODE_INFO[m].css })
      .setOrigin(1, 0.5).setDepth(-5).setResolution(2).setAlpha(0.85);
  }

  private solid(x: number, y: number, w: number, h: number) {
    const b = this.walls.create(x, y, "cq-px") as Phaser.Physics.Arcade.Image;
    b.setVisible(false).setDisplaySize(w, h).refreshBody();
  }

  private makeHero() {
    const start = find(0, "v")[0];
    this.hero = this.physics.add.sprite(start.x - 3 * T, this.roomY(0) + start.y - T, "cq-hero", "down-0") as Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
    this.hero.setScale(ART_SCALE);
    this.hero.body.setSize(28, 22).setOffset(18, 38);
    this.physics.add.collider(this.hero, this.walls);
    this.sword = this.add.image(0, 0, "cq-sword").setOrigin(0.5, 0.92).setScale(ART_SCALE).setVisible(false);
    this.carryIcon = this.add.image(0, 0, "cq-ic-ping").setScale(0.4).setVisible(false).setDepth(4000);
  }

  private fit() {
    const cam = this.cameras.main;
    /* Leave room at the sides for the two HUD panels when the screen is wide enough. */
    const side = this.scale.width > 900 ? 2 * (HUD_W * HUD_SCALE + 20) : 40;
    const zoom = Phaser.Math.Clamp(Math.min((this.scale.height - 110) / ROOM_H, (this.scale.width - side) / ROOM_W), 0.5, 3);
    cam.setZoom(zoom);
    this.centerOn(this.floor, false);
    this.placeHud();
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  /** Centre a floor's room, a little below the page's own header. */
  private centerOn(f: number, pan: boolean) {
    const cam = this.cameras.main;
    const x = ROOM_W / 2;
    const y = this.roomY(f) + ROOM_H / 2 - 30 / cam.zoom;
    if (pan) cam.pan(x, y, 380, "Sine.easeInOut");
    else cam.centerOn(x, y);
  }

  private screen(sx: number, sy: number): [number, number] {
    const cam = this.cameras.main;
    const cx = cam.width / 2;
    const cy = cam.height / 2;
    return [cx + (sx - cx) / cam.zoom, cy + (sy - cy) / cam.zoom];
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number) {
    if (!this.hero) return;
    const playing = this.ready && this.inputOn && !this.complete;
    if (!playing) {
      this.hero.setVelocity(0, 0);
      for (const f of this.foes.getChildren() as Phaser.Physics.Arcade.Sprite[]) f.setVelocity(0, 0);
      return;
    }
    this.practice?.update();
    this.moveHero(time);
    this.moveFoes(time);
    this.spawnFoes(time);
    this.zapFloor(time);
    if (this.boss) this.bossAct(time);
    this.depthSort();
    this.carryIcon.setPosition(this.hero.x, this.hero.y - 26).setVisible(this.carry !== null && !this.dead);
    if (time > this.hudAt) {
      this.hudAt = time + 300;
      this.status();
    }
  }

  private read(): Pad {
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    let x = 0;
    let y = 0;
    if (k.A.isDown || k.LEFT.isDown || btn(14) || axis(0) < -0.4) x -= 1;
    if (k.D.isDown || k.RIGHT.isDown || btn(15) || axis(0) > 0.4) x += 1;
    if (k.W.isDown || k.UP.isDown || btn(12) || axis(1) < -0.4) y -= 1;
    if (k.S.isDown || k.DOWN.isDown || btn(13) || axis(1) > 0.4) y += 1;
    if (Math.abs(t.x) > 0.3) x = Math.sign(t.x);
    if (Math.abs(t.y) > 0.3) y = Math.sign(t.y);
    /* Touch Interact uses what's next to you, or swings. */
    const tap = this.bridge.consumeInteract();
    const near = tap && this.useTarget() !== null;
    return {
      x,
      y,
      atk: k.J.isDown || k.SPACE.isDown || btn(2) || btn(1) || (tap && !near),
      use: k.E.isDown || k.K.isDown || k.ENTER.isDown || btn(0) || (tap && near),
    };
  }

  private moveHero(time: number) {
    const h = this.hero;
    if (this.dead) return;
    const p = this.read();
    const edge = (k: "atk" | "use") => p[k] && !this.prev[k];
    if (this.talk) {
      h.setVelocity(0, 0);
      h.setFrame(`${this.facing === "left" || this.facing === "right" ? "side" : this.facing}-0`);
      this.talkInput(edge("use"), edge("atk"));
      this.typeTalk();
      this.prev = p;
      return;
    }
    if (time < this.lockUntil) {
      if (time >= this.hurtUntil) h.setVelocity(0, 0);
      this.prev = p;
      return;
    }
    if (time >= this.hurtUntil) {
      const len = Math.hypot(p.x, p.y) || 1;
      const slow = time < this.atkUntil ? 0.25 : 1;
      h.setVelocity((p.x / len) * SPEED * slow, (p.y / len) * SPEED * slow);
      if (p.x || p.y) {
        if (Math.abs(p.x) > Math.abs(p.y)) this.facing = p.x < 0 ? "left" : "right";
        else this.facing = p.y < 0 ? "up" : "down";
      }
    }
    if (edge("atk") && time > this.atkReady) this.swing(time);
    if (edge("use")) this.use();

    /* Frame. */
    const walking = Math.abs(h.body.velocity.x) + Math.abs(h.body.velocity.y) > 10;
    const step = walking ? Math.floor(time / 140) % 2 : 0;
    const dir = this.facing === "left" || this.facing === "right" ? "side" : this.facing;
    h.setFrame(time < this.atkUntil ? `atk-${dir}` : `${dir}-${step}`);
    h.setFlipX(this.facing === "left");
    h.setAlpha(time < this.invulnUntil ? (Math.floor(time / 70) % 2 ? 0.35 : 1) : 1);
    if (time > this.atkUntil) this.sword.setVisible(false);

    this.tiles();
    this.prev = p;
  }

  /** Stairs, the end pad and live ports under the hero's feet. */
  private tiles() {
    const fy = this.hero.body.center.y - this.roomY(this.floor);
    const col = Math.floor(this.hero.body.center.x / T);
    const row = Math.floor(fy / T);
    const ch = FLOORS[this.floor][row]?.[col] ?? "#";
    const onStair = ch === "v" || ch === "^" || ch === "E";
    if (!onStair) this.stairLock = false;
    if (onStair && !this.stairLock) {
      if (ch === "v") this.changeFloor(this.floor + 1, "down");
      else if (ch === "^") this.changeFloor(this.floor - 1, "up");
      else this.changeFloor(1, "end");
    }
    if (ch === "x" && this.zapOn) this.hurt(this.hero.x, this.hero.y + 20, this.d.dmg);
  }

  private changeFloor(to: number, how: "down" | "up" | "end") {
    if (to < 0 || to >= FLOORS.length || to === this.floor) return;
    if (this.boss && this.bossFloor === this.floor && !this.complete) {
      this.say("The way is sealed while the Rogue Admin is here!", "#ff8fb1", 1600);
      this.stairLock = true;
      return;
    }
    const from = this.floor;
    const cmd = how === "down" ? DOWN_CMD[from] : how === "up" ? UP_CMD[from] : "end";
    this.floor = to;
    this.foes.clear(true, true);
    this.eshots.clear(true, true);
    this.items.clear(true, true);
    const at = how === "down" ? find(to, "^")[0] : how === "up" ? find(to, "v")[0] : find(to, "T")[0];
    const dx = how === "down" ? 0 : how === "up" ? -T : 0;
    const dy = how === "down" ? T : how === "up" ? 0 : T * 1.5;
    this.hero.setPosition(at.x + dx, this.roomY(to) + at.y + dy).setVelocity(0, 0);
    this.stairLock = true;
    this.lockUntil = this.time.now + 420;
    this.nextSpawn = this.time.now + 900;
    this.centerOn(to, true);
    const m = MODE_INFO[MODES[to]];
    this.floatText(this.hero.x, this.hero.y - 34, `${cmd} → ${m.prompt}`, m.css);
    this.say(`${cmd}  →  ${m.prompt}  (${m.name})`, m.css, 1800);
    this.sfx("reload");
    this.updateHud();
    /* A few monsters are already waiting. */
    this.time.delayedCall(500, () => {
      if (this.floor !== to || this.boss) return;
      for (let i = 0; i < Math.ceil(this.target() / 2); i++) this.spawnOne();
    });
  }

  private swing(time: number) {
    this.atkUntil = time + 170;
    this.atkReady = time + 300;
    const v = this.vec();
    const ang = { up: 0, right: 90, down: 180, left: -90 }[this.facing];
    this.sword.setPosition(this.hero.x + v.x * 6, this.hero.y + v.y * 6 + 4).setAngle(ang).setVisible(true).setDepth(this.hero.y + (this.facing === "up" ? -1 : 1));
    this.sfx("shoot");
    const hx = this.hero.x + v.x * 20;
    const hy = this.hero.y + 4 + v.y * 20;
    for (const f of [...this.foes.getChildren()] as Phaser.Physics.Arcade.Sprite[]) {
      if (Phaser.Math.Distance.Between(hx, hy, f.x, f.y) < 26) this.hitFoe(f, v);
    }
    if (this.boss && this.boss.shown && this.bossFloor === this.floor) {
      const b = this.boss.s;
      if (Phaser.Math.Distance.Between(hx, hy, b.x, b.y + 10) < 46) this.hitBoss();
    }
  }

  private vec() {
    return { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[this.facing];
  }

  /* ─────────────────────────── devices and jobs (graded) ─────────────────────────── */

  /** What "use" would act on right now. */
  private useTarget(): { kind: "npc" } | { kind: "terminal" } | null {
    const h = this.hero;
    const t = find(this.floor, "T")[0];
    if (Phaser.Math.Distance.Between(h.x, h.y, t.x, this.roomY(this.floor) + t.y) < 44) return { kind: "terminal" };
    if (this.floor === 0 && this.npc && Phaser.Math.Distance.Between(h.x, h.y, this.npc.x, this.npc.y + 8) < 46) return { kind: "npc" };
    return null;
  }

  private use() {
    const t = this.useTarget();
    if (!t) return;
    if (t.kind === "npc") {
      this.talkToMentor();
      return;
    }
    /* A terminal. */
    const mode = MODES[this.floor];
    const m = MODE_INFO[mode];
    if (this.carry === null) {
      this.floatText(this.hero.x, this.hero.y - 34, `${m.prompt} _`, m.css);
      this.say("No job yet: get one from Ma'am Lia in the lobby first.", "#8fa7c4", 2200);
      return;
    }
    const index = this.carry;
    const kind = index < 0 ? this.pKind : this.jobs[index];
    const need = JOBS[kind].mode;
    if (index >= 0 && !this.calls.has(index)) {
      this.calls.set(index, mode);
      this.log(`${index}:${mode}`);
    }
    const d = this.devices.find((x) => x?.index === index) ?? null;
    if (index < 0) {
      if (mode === need) {
        this.carry = null;
        this.pFixed = true;
        this.floatText(this.hero.x, this.hero.y - 34, `${m.prompt} ${JOBS[kind].command}`, "#00f5a0");
        this.say(`✓ Right floor. ${lesson(kind)} (Practice: not graded.)`, "#00f5a0", 4200);
        this.sfx("power");
        if (d) this.leave(d);
      } else {
        this.floatText(this.hero.x, this.hero.y - 34, "% Invalid input detected", "#ff3d71");
        this.sfx("break");
        this.say(`${m.prompt} can't run that: ${JOBS[kind].command} needs ${MODE_INFO[need].name} (${MODE_INFO[need].prompt}). (Practice.)`, "#ffb84d", 3400);
      }
      this.updateHud();
      return;
    }
    if (mode === need) {
      this.carry = null;
      this.fixed.add(index);
      this.turnIn = index;
      this.quest = "turnin";
      this.markMentor();
      const right = this.calls.get(index) === need;
      this.floatText(this.hero.x, this.hero.y - 34, `${m.prompt} ${JOBS[kind].command}`, "#00f5a0");
      this.say(`${right ? "✓ Right floor." : "Fixed, but the first try was on the wrong floor."}  ${lesson(kind)}`, right ? "#00f5a0" : "#ffb84d", 4200);
      this.sfx("power");
      this.bits += 3;
      if (d) this.leave(d);
      this.time.delayedCall(4300, () => this.say("Quest done! Go back to Ma'am Lia in the lobby to turn it in (the gold ?).", "#ffd23d", 3200));
    } else {
      this.floatText(this.hero.x, this.hero.y - 34, "% Invalid input detected", "#ff3d71");
      this.sfx("break");
      if (d && !d.told) {
        d.told = true;
        this.say(`${m.prompt} can't run that job. Try another floor (the answer is in the review at the end).`, "#ffb84d", 3400);
      }
    }
    this.updateHud();
    this.status();
  }

  /** The quest's device is wheeled in through the lobby door and waits by Ma'am Lia. */
  private arrive(spot: number, index: number, kind: JobKind = this.jobs[index]) {
    if (this.devices[spot]) this.devices[spot]!.img.destroy();
    const at = find(0, String(spot + 1))[0];
    const door = find(0, "D")[0];
    const y0 = this.roomY(0);
    const img = this.add.image(door.x + T, y0 + door.y, `cq-device-${Math.abs(index) % 4}`).setScale(ART_SCALE);
    const bubble = this.add.image(img.x, img.y - 34, "cq-bubble").setScale(ART_SCALE).setDepth(3000);
    const icon = this.add.image(img.x, img.y - 36, "cq-wait").setScale(ART_SCALE).setDepth(3001);
    const tag = this.add.text(img.x, img.y + 18, JOBS[kind].name, { fontFamily: "Inter, sans-serif", fontSize: "9px", fontStyle: "800", color: "#e9fbff" })
      .setOrigin(0.5, 0).setResolution(2).setStroke("#03050f", 4).setDepth(3002);
    const d: Device = { index, kind, spot, img, bubble, icon, tag, state: "taken", told: false };
    this.devices[spot] = d;
    this.tweens.add({
      targets: [img, bubble, icon, tag],
      x: at.x,
      y: (o: Phaser.GameObjects.GameObject) => (o === img ? y0 + at.y : o === tag ? y0 + at.y + 18 : o === bubble ? y0 + at.y - 34 : y0 + at.y - 36),
      duration: 900,
      ease: "Sine.out",
      onComplete: () => {
        img.setDepth(img.y);
        this.seen.add(kind);
      },
    });
    this.sfx("spotted");
  }

  private leave(d: Device) {
    d.state = "leaving";
    d.icon.setTexture("cq-ok");
    const door = find(0, "D")[0];
    this.time.delayedCall(700, () => {
      this.tweens.add({
        targets: [d.img, d.bubble, d.icon, d.tag],
        x: door.x + T / 2,
        alpha: 0,
        duration: 800,
        onComplete: () => {
          d.img.destroy();
          d.bubble.destroy();
          d.icon.destroy();
          d.tag.destroy();
          this.devices[d.spot] = null;
        },
      });
    });
  }

  /* ─────────────────────────── monsters ─────────────────────────── */

  private target() {
    return BASE_FOES[this.floor] + this.d.extra;
  }

  private spawnFoes(time: number) {
    if (this.boss || time < this.nextSpawn) return;
    this.nextSpawn = time + 4200;
    if (this.foes.countActive() < this.target()) this.spawnOne();
  }

  private spawnOne() {
    const holes = find(this.floor, "o").map((p) => ({ x: p.x, y: this.roomY(this.floor) + p.y }));
    const far = holes.filter((p) => Phaser.Math.Distance.Between(p.x, p.y, this.hero.x, this.hero.y) > 110);
    const list = far.length ? far : holes;
    const at = list[Math.floor(Math.random() * list.length)];
    if (!at) return;
    const kinds = FOE_KINDS[this.floor];
    this.addFoe(kinds[Math.floor(Math.random() * kinds.length)], at.x, at.y);
  }

  private addFoe(kind: "beetle" | "bat" | "bot", x: number, y: number) {
    const f = this.foes.create(x, y, `cq-${kind}`, `${kind}-0`) as Phaser.Physics.Arcade.Sprite;
    f.setScale(ART_SCALE).setData("kind", kind).setData("hp", kind === "bot" ? 3 : 1).setData("next", this.time.now + 600).setData("shoot", this.time.now + this.d.shootEvery);
    const body = f.body as Phaser.Physics.Arcade.Body;
    if (kind === "bat") body.setSize(36, 24).setOffset(14, 8);
    else body.setSize(32, 32).setOffset(12, 18);
    f.setAlpha(0);
    this.tweens.add({ targets: f, alpha: 1, duration: 300 });
    this.boom(x, y, 0x8fa7c4, 6);
    return f;
  }

  private moveFoes(time: number) {
    const h = this.hero;
    for (const f of this.foes.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      const kind = f.getData("kind") as string;
      f.setFrame(`${kind}-${Math.floor(time / (kind === "bat" ? 110 : 180)) % 2}`);
      if (time < (f.getData("stun") ?? 0)) continue;
      const body = f.body as Phaser.Physics.Arcade.Body;
      if (kind === "beetle") {
        if (time > f.getData("next") || body.blocked.left || body.blocked.right || body.blocked.up || body.blocked.down) {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          const [dx, dy] = dirs[Math.floor(Math.random() * 4)];
          f.setData("dx", dx).setData("dy", dy).setData("next", time + 700 + Math.random() * 900);
          f.setAngle(dx > 0 ? -90 : dx < 0 ? 90 : dy < 0 ? 180 : 0);
        }
        f.setVelocity((f.getData("dx") ?? 0) * 55, (f.getData("dy") ?? 0) * 55);
        /* Spits a spark when lined up with you. */
        if (!this.dead && time > f.getData("shoot") && (Math.abs(h.x - f.x) < 18 || Math.abs(h.y - f.y) < 18)) {
          f.setData("shoot", time + this.d.shootEvery);
          const a = Phaser.Math.Angle.Between(f.x, f.y, h.x, h.y);
          const s = this.eshots.create(f.x, f.y, "cq-spark") as Phaser.Physics.Arcade.Image;
          s.setScale(ART_SCALE).setVelocity(Math.cos(a) * 170, Math.sin(a) * 170).setDepth(3500);
          this.sfx("threat");
        }
      } else if (kind === "bat") {
        if (time > f.getData("next")) {
          f.setData("next", time + 400 + Math.random() * 500);
          const a = Phaser.Math.Angle.Between(f.x, f.y, h.x, h.y) + (Math.random() - 0.5) * 2.4;
          f.setVelocity(Math.cos(a) * 95, Math.sin(a) * 95);
        }
      } else {
        const a = Phaser.Math.Angle.Between(f.x, f.y, h.x, h.y);
        f.setVelocity(Math.cos(a) * this.d.chase, Math.sin(a) * this.d.chase);
        f.setFlipX(h.x < f.x);
      }
    }
  }

  private hitFoe(f: Phaser.Physics.Arcade.Sprite, v: { x: number; y: number }) {
    const hp = (f.getData("hp") as number) - 1;
    f.setData("hp", hp).setData("stun", this.time.now + 220);
    f.setVelocity(v.x * 240, v.y * 240);
    f.setTintFill(0xffffff);
    this.time.delayedCall(70, () => f.active && f.clearTint());
    this.sfx("hit");
    if (hp > 0) return;
    this.boom(f.x, f.y, 0xff3d71, 14);
    this.sfx("explode");
    const r = Math.random();
    if (r < 0.2) this.drop(f.x, f.y, "heart");
    else if (r < 0.65) this.drop(f.x, f.y, "bit");
    f.destroy();
  }

  private drop(x: number, y: number, kind: "heart" | "bit") {
    const it = this.items.create(x, y, kind === "heart" ? "cq-heart-full" : "cq-bit") as Phaser.Physics.Arcade.Image;
    it.setScale(kind === "heart" ? 0.45 : ART_SCALE).setData("kind", kind).setDepth(y);
    this.tweens.add({ targets: it, y: y - 6, yoyo: true, repeat: -1, duration: 400 });
    this.time.delayedCall(9000, () => it.active && it.destroy());
  }

  private take(it: Phaser.Physics.Arcade.Image) {
    const kind = it.getData("kind");
    it.destroy();
    if (kind === "heart") this.hp = Math.min(HP_MAX, this.hp + 2);
    else this.bits++;
    this.sfx("eat");
    this.updateHud();
  }

  private zapFloor(time: number) {
    if (!this.zaps.length) return;
    const on = time % 2800 > 1600;
    if (on !== this.zapOn) {
      this.zapOn = on;
      for (const z of this.zaps) z.img.setFrame(on ? "on" : "off");
      if (on && this.floor === 3) this.sfx("bounce");
    }
  }

  private hurt(fromX: number, fromY: number, dmg: number) {
    const now = this.time.now;
    if (this.dead || now < this.invulnUntil || this.complete) return;
    this.hp -= dmg;
    this.invulnUntil = now + 1100;
    this.hurtUntil = now + 160;
    const a = Phaser.Math.Angle.Between(fromX, fromY, this.hero.x, this.hero.y);
    this.hero.setVelocity(Math.cos(a) * 260, Math.sin(a) * 260);
    this.cameras.main.shake(80, 0.004);
    this.sfx("hurt");
    this.updateHud();
    if (this.hp <= 0) this.die();
  }

  /* No lives: you wake up in the lobby (or the boss room) with full hearts and your job. */
  private die() {
    this.dead = true;
    const { x, y } = this.hero;
    this.boom(x, y, 0x00f5a0, 24);
    this.sfx("explode");
    this.hero.setVisible(false).setVelocity(0, 0);
    this.flashBanner("SESSION DROPPED\nreconnecting…", 1200);
    this.time.delayedCall(1500, () => {
      const to = this.boss ? this.bossFloor : 0;
      if (to !== this.floor) {
        this.floor = to;
        this.foes.clear(true, true);
        this.eshots.clear(true, true);
        this.centerOn(to, false);
      }
      const at = find(to, "T")[0];
      this.hero.setPosition(at.x, this.roomY(to) + at.y + T * 2).setVisible(true);
      this.hp = HP_MAX;
      this.dead = false;
      this.invulnUntil = this.time.now + 2200;
      this.stairLock = true;
      this.updateHud();
      this.sfx("power");
    });
  }

  /* ─────────────────────────── the boss ─────────────────────────── */

  /* ─────────────────────────── the quest giver ─────────────────────────── */

  private makeMentor() {
    const at = find(0, "1")[0];
    const y0 = this.roomY(0);
    this.npc = this.add.sprite(at.x, y0 + at.y - 6, "cq-mentor", "mentor-0").setScale(ART_SCALE).setDepth(y0 + at.y);
    let f = 0;
    this.time.addEvent({ delay: 520, loop: true, callback: () => this.npc.setFrame(`mentor-${(f = 1 - f)}`) });
    this.solid(at.x, y0 + at.y + 6, 22, 16);
    this.add.text(at.x, y0 + at.y + 16, "Ma'am Lia", { fontFamily: "Inter, sans-serif", fontSize: "9px", fontStyle: "800", color: "#ffd23d" })
      .setOrigin(0.5, 0).setResolution(2).setStroke("#03050f", 4).setDepth(3002);
    this.npcMark = this.add.image(at.x, y0 + at.y - 44, "cq-mark-new").setScale(ART_SCALE).setDepth(3003);
    this.tweens.add({ targets: this.npcMark, y: "-=5", yoyo: true, repeat: -1, duration: 520, ease: "Sine.inOut" });
  }

  /** ! = a quest to give, grey ? = one in progress, gold ? = ready to turn in. */
  private markMentor() {
    if (!this.npcMark) return;
    const tex = { offer: "cq-mark-new", active: "cq-mark-busy", turnin: "cq-mark-done", done: "" }[this.quest];
    this.npcMark.setVisible(Boolean(tex));
    if (tex) this.npcMark.setTexture(tex);
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const npc = () => (this.npc ? { x: this.npc.x, y: this.npc.y - 40 } : null);
    const term = () => {
      const t = find(this.floor, "T")[0];
      return { x: t.x, y: this.roomY(this.floor) + t.y - 30 };
    };
    this.practice = new Practice(this, [
      { text: "Walk (arrows / WASD) up to Ma'am Lia in the lobby and press E to talk. She hands out the jobs.", at: npc, done: () => this.carry === -1 || this.pFixed },
      { text: "Practice job: \"Mystery config\". The fix is show running-config, and that's a Privileged EXEC command (the Switch# prompt). Each floor is one mode: floor 1 Switch> (User EXEC), floor 2 Switch# (Privileged EXEC), floor 3 global config, floor 4 interface/line config. Take the stairs up to floor 2.", focus: () => {
          const v = find(this.floor, "v")[0];
          return v ? { x: v.x - 40, y: this.roomY(this.floor) + v.y - 40, w: 80, h: 80 } : null;
        }, done: () => this.floor === 1 || this.pFixed },
      { text: "Use this floor's terminal (walk to it, press E) to run the fix.", at: term, done: () => this.pFixed },
    ], () => {
      this.practice = null;
      if (this.carry === -1) this.carry = null;
      this.updateHud();
      this.markMentor();
      this.say("Now the real quests: talk to Ma'am Lia in the lobby. The first floor you try each job on is graded.", "#ffe27a", 4200);
    });
  }

  private nextQuest() {
    while (this.nextJob < this.jobs.length && this.fixed.has(this.nextJob)) this.nextJob++;
    return this.nextJob < this.jobs.length ? this.nextJob : null;
  }

  private questText(index: number) {
    const kind = this.jobs[index];
    const j = JOBS[kind];
    const where = PLACES[index % PLACES.length];
    return `Quest ${index + 1} of ${this.jobs.length}: ${j.name} (${where})\nProblem: ${j.problem}. Can you fix it? Run the fix at the terminal of the floor (mode) that can do it.`;
  }

  private talkToMentor() {
    if (this.talk) return;
    if (this.boss || this.complete) {
      this.openTalk([{ text: this.complete ? "You did it! The switch is ours again. Great work today." : "Go! Take the console back from the Rogue Admin!", prompt: "[E] OK" }]);
      return;
    }
    if (this.practice?.active) {
      if (this.carry === null && !this.pFixed) {
        const j = JOBS[this.pKind];
        this.openTalk([{
          text: `First, a practice job (not graded): ${j.name}. Problem: ${j.problem}. Each floor of this tower is one CLI mode, and a fix only runs on the floor whose mode allows it.`,
          prompt: "[E] Accept",
          then: () => {
            this.carry = -1;
            this.carryIcon.setTexture(`cq-ic-${this.pKind}`);
            this.arrive(1, -1, this.pKind);
            this.sfx("eat");
            this.updateHud();
          },
        }]);
      } else this.openTalk([{ text: "Take the job to the floor whose mode can run it, and use that floor's terminal.", prompt: "[E] OK" }]);
      return;
    }
    if (this.quest === "active" && this.carry !== null) {
      const j = JOBS[this.jobs[this.carry]];
      this.openTalk([{ text: `How's the ${j.name.toLowerCase()} going? Remember: ${j.problem}. Find the floor whose mode can run the fix.`, prompt: "[E] On it" }]);
      return;
    }
    const pages: { text: string; prompt: string; then?: () => void }[] = [];
    if (this.quest === "turnin" && this.turnIn !== null) {
      const j = JOBS[this.jobs[this.turnIn]];
      const right = this.calls.get(this.turnIn) === j.mode;
      pages.push({
        text: right ? `Nice work! ${j.name}: fixed on the first try. Here's your reward.` : `Thanks, it works now. Next time, check which mode a command needs before you run it.`,
        prompt: "[E] Continue",
        then: () => {
          const reward = right ? 5 : 2;
          this.bits += reward;
          this.floatText(this.hero.x, this.hero.y - 30, `+${reward} bits`, "#00f5a0");
          this.sfx("power");
          this.turnIn = null;
          this.quest = this.nextQuest() === null ? "done" : "offer";
          this.markMentor();
          this.updateHud();
        },
      });
    }
    const next = this.quest === "turnin" ? (() => {
      const saved = this.nextJob;
      const n = this.nextQuest();
      this.nextJob = saved;
      return n;
    })() : this.quest === "offer" ? this.nextQuest() : null;
    if (next !== null) {
      pages.push({
        text: this.questText(next),
        prompt: "[E] Accept quest   [J] Not yet",
        then: () => this.accept(next),
      });
    } else if (this.quest === "turnin" || this.quest === "done") {
      pages.push({
        text: "That was the last ticket... wait. Someone is in the console! The Rogue Admin has seized the switch. Stop them!",
        prompt: "[E] Let's go",
        then: () => this.time.delayedCall(300, () => this.startBoss()),
      });
    }
    if (pages.length) this.openTalk(pages);
  }

  private accept(index: number) {
    this.nextJob = index + 1;
    this.carry = index;
    this.quest = "active";
    this.markMentor();
    const kind = this.jobs[index];
    this.carryIcon.setTexture(`cq-ic-${kind}`);
    this.arrive(1, index);
    this.sfx("eat");
    this.floatText(this.hero.x, this.hero.y - 34, `Quest accepted: ${JOBS[kind].name}`, "#9ff0ff");
    if (this.calls.size === 0) this.say("Take the stairs to the floor whose mode can run that fix, and use that floor's terminal (E).", "#9ff0ff", 4200);
    this.updateHud();
  }

  /** A dialogue box at the bottom of the lobby, typed out letter by letter. */
  private openTalk(pages: { text: string; prompt: string; then?: () => void }[]) {
    const y0 = this.roomY(0);
    const box = this.add.container(ROOM_W / 2, y0 + ROOM_H - 62).setDepth(6000);
    const bg = this.add.graphics();
    bg.fillStyle(0x070b18, 0.95).fillRoundedRect(-236, -48, 472, 96, 10).lineStyle(2, 0xffd23d, 0.85).strokeRoundedRect(-236, -48, 472, 96, 10);
    const face = this.add.image(-200, -2, "cq-mentor", "mentor-0").setScale(0.75);
    const name = this.add.text(-160, -40, "MA'AM LIA · SENIOR NETWORK ADMIN", { fontFamily: "Inter, sans-serif", fontSize: "9px", fontStyle: "900", color: "#ffd23d" }).setResolution(2);
    const text = this.add.text(-160, -26, "", { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "600", color: "#e9fbff", wordWrap: { width: 380 }, lineSpacing: 2 }).setResolution(2);
    const prompt = this.add.text(226, 38, "", { fontFamily: "Inter, sans-serif", fontSize: "9px", fontStyle: "900", color: "#9ff0ff" }).setOrigin(1, 1).setResolution(2);
    box.add([bg, face, name, text, prompt]);
    box.setScale(0.9).setAlpha(0);
    this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 140 });
    this.talk = { box, text, prompt, pages, page: 0, typed: 0, full: pages[0].text };
    this.tweens.killTweensOf(this.feed);
    this.feed.setAlpha(0);
    this.hero.setVelocity(0, 0);
    this.sfx("spotted");
  }

  /** E: finish typing, or do this page's action and go on. J: close (decline). */
  private talkInput(use: boolean, back: boolean) {
    const t = this.talk;
    if (!t) return;
    if (back) {
      this.closeTalk();
      return;
    }
    if (!use) return;
    if (t.typed < t.full.length) {
      t.typed = t.full.length;
      return;
    }
    const page = t.pages[t.page];
    page.then?.();
    t.page++;
    if (t.page >= t.pages.length) {
      this.closeTalk();
      return;
    }
    t.full = t.pages[t.page].text;
    t.typed = 0;
  }

  private typeTalk() {
    const t = this.talk;
    if (!t) return;
    t.typed = Math.min(t.full.length, t.typed + 2);
    t.text.setText(t.full.slice(0, t.typed));
    t.prompt.setText(t.typed >= t.full.length ? t.pages[t.page].prompt : "");
  }

  private closeTalk() {
    const t = this.talk;
    if (!t) return;
    this.talk = null;
    this.tweens.add({ targets: t.box, alpha: 0, duration: 120, onComplete: () => t.box.destroy() });
  }

  private startBoss() {
    if (this.boss || this.complete) return;
    this.foes.clear(true, true);
    this.eshots.clear(true, true);
    this.bossFloor = this.floor;
    const y0 = this.roomY(this.floor);
    const s = this.physics.add.sprite(ROOM_W / 2, y0 + ROOM_H / 2 - 30, "cq-admin", "admin-0");
    s.setScale(ART_SCALE).setAlpha(0);
    (s.body as Phaser.Physics.Arcade.Body).setSize(70, 110).setOffset(61, 50);
    this.boss = { s, hp: this.d.bossHp, max: this.d.bossHp, next: this.time.now + 1800, step: 0, hitUntil: 0, shown: false };
    this.physics.add.overlap(this.hero, s, () => this.boss?.shown && this.hurt(s.x, s.y, this.d.dmg));
    this.tweens.add({ targets: s, alpha: 1, duration: 900, onComplete: () => this.boss && (this.boss.shown = true) });
    this.flashBanner("THE ROGUE ADMIN\nSEIZED THE CONSOLE!", 2400);
    this.say("Every device is fixed. Take the switch back!", "#ff8fb1", 2600);
    this.sfx("alarm");
    this.updateHud();
  }

  private bossAct(time: number) {
    const b = this.boss!;
    const s = b.s;
    if (!s.active || this.bossFloor !== this.floor) return;
    s.setFrame(`admin-${Math.floor(time / 300) % 2}`);
    s.setDepth(s.y + 30);
    if (time < b.next || !b.shown) return;
    b.step++;
    const y0 = this.roomY(this.floor);
    if (b.step % 2 === 1) {
      /* Teleport to a corner of the room. */
      const spots = [[110, 110], [ROOM_W - 110, 110], [110, ROOM_H - 120], [ROOM_W - 110, ROOM_H - 120], [ROOM_W / 2, 120]];
      const [x, y] = spots[Math.floor(Math.random() * spots.length)];
      b.shown = false;
      this.tweens.add({
        targets: s,
        alpha: 0,
        duration: 220,
        onComplete: () => {
          s.setPosition(x, y0 + y);
          this.tweens.add({ targets: s, alpha: 1, duration: 260, onComplete: () => b.shown = true });
        },
      });
      b.next = time + 900;
    } else {
      /* A ring of orbs; every few rounds, a couple of bats. */
      const n = this.difficulty === "hard" ? 12 : this.difficulty === "medium" ? 10 : 8;
      const off = Math.random() * Math.PI;
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2;
        const o = this.eshots.create(s.x, s.y + 10, "cq-orb") as Phaser.Physics.Arcade.Image;
        o.setScale(ART_SCALE).setVelocity(Math.cos(a) * 140, Math.sin(a) * 140).setDepth(3500);
      }
      if (b.step % 6 === 0 && this.foes.countActive() < 3) {
        this.addFoe("bat", s.x - 30, s.y);
        this.addFoe("bat", s.x + 30, s.y);
      }
      this.sfx("threat");
      b.next = time + 1500;
    }
  }

  private hitBoss() {
    const b = this.boss!;
    const now = this.time.now;
    if (now < b.hitUntil) return;
    b.hitUntil = now + 320;
    b.hp--;
    b.s.setTintFill(0xffffff);
    this.time.delayedCall(80, () => b.s.active && b.s.clearTint());
    this.sfx("hit");
    this.updateHud();
    if (b.hp > 0) return;
    this.complete = true;
    const { x, y } = b.s;
    for (let i = 0; i < 8; i++) this.time.delayedCall(i * 150, () => this.boom(x + Phaser.Math.Between(-40, 40), y + Phaser.Math.Between(-40, 40), i % 2 ? 0xff3d9a : 0xc58bff, 22));
    this.sfx("explode");
    this.eshots.clear(true, true);
    this.foes.clear(true, true);
    this.time.delayedCall(1200, () => b.s.destroy());
    let right = 0;
    for (const [i, m] of this.calls) if (JOBS[this.jobs[i]].mode === m) right++;
    this.time.delayedCall(1400, () => {
      this.flashBanner("CONSOLE SECURED", 2600);
      this.say(`${right} of ${this.jobs.length} jobs run on the right floor first try`, "#00f5a0", 3000);
    });
    const items = this.jobs.flatMap((kind, i) => {
      const c = this.calls.get(i);
      const j = JOBS[kind];
      if (c === j.mode) return [];
      return [{
        title: `Quest ${i + 1}: ${j.name} (${PLACES[i % PLACES.length]})`,
        yours: c ? `${MODE_INFO[c].name} (${MODE_INFO[c].prompt})` : "not tried",
        right: `${MODE_INFO[j.mode].name} (${MODE_INFO[j.mode].prompt})`,
        why: `${j.problem[0].toUpperCase()}${j.problem.slice(1)}. The fix is "${j.command}", which only works at ${MODE_INFO[j.mode].prompt}.`,
      }];
    });
    this.time.delayedCall(3800, () => showReview(this, this.bridge, items, this.jobs.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    const left = this.add.container(0, 0).setScrollFactor(0).setDepth(4800);
    const bgL = this.add.rectangle(0, 0, 150, 92, 0x03050f, 0.78).setOrigin(0, 0).setStrokeStyle(1.5, 0x2a3a52);
    const hearts = [0, 1, 2].map((i) => this.add.image(16 + i * 20, 16, "cq-heart-full").setScale(0.55));
    const bitIcon = this.add.image(90, 16, "cq-bit").setScale(0.6);
    const bits = this.add.text(100, 16, "0", { fontFamily: "ui-monospace, monospace", fontSize: "11px", fontStyle: "bold", color: "#00f5a0" }).setOrigin(0, 0.5).setResolution(2);
    const jobLabel = this.add.text(8, 34, "JOB", { fontFamily: "Inter, sans-serif", fontSize: "8px", fontStyle: "800", color: "#8fa7c4" }).setResolution(2);
    const jobIcon = this.add.image(24, 64, "cq-ic-ping").setScale(0.55);
    const jobText = this.add.text(44, 64, "", { fontFamily: "Inter, sans-serif", fontSize: "9px", fontStyle: "700", color: "#e9fbff", wordWrap: { width: 100 } }).setOrigin(0, 0.5).setResolution(2);
    left.add([bgL, ...hearts, bitIcon, bits, jobLabel, jobIcon, jobText]);

    const right = this.add.container(0, 0).setScrollFactor(0).setDepth(4800);
    const bgR = this.add.rectangle(0, 0, 150, 92, 0x03050f, 0.78).setOrigin(0, 0).setStrokeStyle(1.5, 0x2a3a52);
    const floors = MODES.map((m, i) =>
      this.add.text(10, 10 + i * 17, "", { fontFamily: "ui-monospace, monospace", fontSize: "10px", fontStyle: "bold", color: MODE_INFO[m].css }).setResolution(2)
    );
    const bossBack = this.add.rectangle(10, 80, 130, 6, 0x2a0a14).setOrigin(0, 0.5).setVisible(false);
    const bossBar = this.add.rectangle(10, 80, 130, 6, 0xff3d71).setOrigin(0, 0.5).setVisible(false);
    right.add([bgR, ...floors, bossBack, bossBar]);
    this.hud = { left, hearts, bits, jobIcon, jobText, right, floors, bossBar, bossBack };
    this.updateHud();
  }

  private placeHud() {
    if (!this.hud) return;
    const cam = this.cameras.main;
    const z = cam.zoom;
    /* The panels keep one size on screen, whatever the zoom. */
    this.hud.left.setScale(HUD_SCALE / z).setPosition(...this.screen(12, 96));
    this.hud.right.setScale(HUD_SCALE / z).setPosition(...this.screen(cam.width - 12 - HUD_W * HUD_SCALE, 96));
    this.banner.setPosition(...this.screen(cam.width / 2, cam.height * 0.36));
    this.feed.setPosition(...this.screen(cam.width / 2, cam.height - 70 - 40 * z));
    this.feed.setWordWrapWidth(Math.min(560, cam.width / z - 40));
  }

  private updateHud() {
    if (!this.hud) return;
    this.hud.hearts.forEach((img, i) => img.setTexture(this.hp >= (i + 1) * 2 ? "cq-heart-full" : this.hp === i * 2 + 1 ? "cq-heart-half" : "cq-heart-empty"));
    this.hud.bits.setText(String(this.bits));
    if (this.carry !== null) {
      const k = this.carry < 0 ? this.pKind : this.jobs[this.carry];
      this.hud.jobIcon.setTexture(`cq-ic-${k}`).setVisible(true);
      this.hud.jobText.setText(JOBS[k].name).setX(44);
    } else {
      this.hud.jobIcon.setVisible(false);
      this.hud.jobText.setText(this.boss ? "Defeat the Rogue Admin" : this.quest === "turnin" ? "Turn in to Ma'am Lia" : "Talk to Ma'am Lia (lobby)").setX(8);
    }
    this.hud.floors.forEach((t, i) => {
      const on = i === this.floor;
      t.setText(`${on ? "▶" : " "} ${i + 1} ${MODE_INFO[MODES[i]].prompt}`).setAlpha(on ? 1 : 0.5);
    });
    const b = this.boss;
    this.hud.bossBack.setVisible(Boolean(b));
    this.hud.bossBar.setVisible(Boolean(b)).setScale(b ? Math.max(0, b.hp / b.max) : 0, 1);
  }

  private depthSort() {
    this.hero.setDepth(this.hero.y);
    for (const f of this.foes.getChildren() as Phaser.GameObjects.Sprite[]) f.setDepth(f.getData("kind") === "bat" ? f.y + 40 : f.y);
  }

  /* ─────────────────────────── effects and reporting ─────────────────────────── */

  private boom(x: number, y: number, tint: number, n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.add.image(x, y, "cq-px").setTint(tint).setDepth(4500).setScale(Phaser.Math.FloatBetween(0.5, 1.2)).setBlendMode(Phaser.BlendModes.ADD);
      const a = Math.random() * Math.PI * 2;
      const r = 10 + Math.random() * 36;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alpha: 0, duration: 300 + Math.random() * 300, onComplete: () => p.destroy() });
    }
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "ui-monospace, monospace", fontSize: "10px", fontStyle: "800", color }).setOrigin(0.5).setDepth(4600).setResolution(2).setStroke("#03050f", 4);
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, delay: 700, duration: 700, onComplete: () => t.destroy() });
  }

  private flashBanner(text: string, ms = 1800) {
    this.banner.setText(text).setAlpha(1);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 0, delay: ms, duration: 500 });
  }

  private say(text: string, color: string, ms = 1800) {
    this.feed.setText(text).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private status() {
    let right = 0;
    for (const [i, m] of this.calls) if (JOBS[this.jobs[i]].mode === m) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    const m = MODE_INFO[MODES[this.floor]];
    const label = this.boss ? "Boss: the Rogue Admin" : `Floor ${this.floor + 1}: ${m.prompt} · jobs ${this.fixed.size}/${this.jobs.length}`;
    const bossPart = this.boss ? 0.1 * (1 - this.boss.hp / this.boss.max) : 0;
    this.bridge.emit("progress", { value: (this.fixed.size / this.jobs.length) * 0.9 + bossPart, label });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
