import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  DEVICES, isDifficulty, LEVELS, lesson, makeLan, makeRounds, readLog,
  type DeviceId, type Difficulty, type Lan, type Round,
} from "@/lib/skill/arp-bomber";
import { ART_SCALE, makeArt } from "./art";
import { showReview } from "../core/review";

/* ══════════════════════════════════════════════════════════════
   BROADCAST BOMBER (Module 6: Address Resolution), a Bomberman-style
   maze game, single player

   Controls: arrows / WASD walk · Space or J drop an ARP request bomb ·
   walk into a device to hand it the frame. Gamepad: stick or d-pad,
   A bomb. Touch: joystick walks, Interact drops a bomb.

   The maze is one LAN. A bomb is an ARP request (a broadcast): when it
   goes off, every device its blast reaches answers with its MAC, which
   goes into PC-A's ARP cache (entries age out). Carry the frame to the
   device that should get it and walk into it: you can only hand it to
   a device whose MAC you know. The first delivery each round is its
   grade ("2:R1"). A wrong delivery only says it was wrong (no answer:
   it's a final assessment); the working is in the review at the end.
   Storm bugs, crates and lives are the action; dying costs time, never
   the grade.
   ══════════════════════════════════════════════════════════════ */

const TILE = 40;
const COLS = 15;
const ROWS = 13;
const MAP_W = COLS * TILE;
const MAP_H = ROWS * TILE;
const PANEL = 300;
const W = MAP_W + PANEL;
const H = MAP_H;
const FUSE = 2000;

const DIFF = {
  easy: { bugs: 2, bugStep: 420, speed: 150 },
  medium: { bugs: 3, bugStep: 340, speed: 140 },
  hard: { bugs: 4, bugStep: 280, speed: 135 },
} as const;

/* Where things are. Devices sit on fixed cells; everything else is generated. */
const SPOT: Record<DeviceId | "PCA", [number, number]> = {
  PCA: [1, 1], R1: [13, 6], S1: [7, 6], H0: [13, 1], H1: [7, 1], H2: [1, 11], H3: [7, 11], H4: [13, 11], H5: [1, 6],
};
const START: [number, number] = [2, 1];
const LOOK: Record<string, string> = { R1: "ab-router", S1: "ab-switch" };

type Cell = { x: number; y: number };
type Bomb = { cell: Cell; img: Phaser.GameObjects.Image; at: number; range: number; passable: boolean };
type Bug = { s: Phaser.GameObjects.Sprite; cell: Cell; moving: boolean; dir: number };
type Item = { cell: Cell; img: Phaser.GameObjects.Image; kind: "bomb" | "fire" | "speed" };

const key = (x: number, y: number) => `${x},${y}`;
const at = (x: number, y: number) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });

export class BomberScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private d: (typeof DIFF)[Difficulty] = DIFF.easy;
  private lan!: Lan;
  private rounds: Round[] = [];
  private calls = new Map<number, DeviceId>();
  private round = 0;
  private busy = false;
  private finished = false;

  private solid = new Set<string>();
  private crates = new Map<string, Phaser.GameObjects.Image>();
  private deviceAt = new Map<string, DeviceId | "PCA">();
  private devImg = new Map<DeviceId | "PCA", Phaser.GameObjects.Image>();
  private devLabel = new Map<DeviceId, Phaser.GameObjects.Text>();
  private arp = new Map<DeviceId, number>();

  private hero!: Phaser.GameObjects.Sprite;
  private pos: Cell = { x: START[0], y: START[1] };
  private facing: "down" | "up" | "left" | "right" = "down";
  private moving = false;
  private frameIcon!: Phaser.GameObjects.Image;
  private dead = false;
  private lives = 3;
  private maxBombs = 1;
  private range = 2;
  private speed = 150;

  private bombs: Bomb[] = [];
  private bugs: Bug[] = [];
  private items: Item[] = [];

  private hud!: {
    round: Phaser.GameObjects.Text;
    job: Phaser.GameObjects.Text;
    me: Phaser.GameObjects.Text;
    cacheTitle: Phaser.GameObjects.Text;
    cache: Phaser.GameObjects.Text;
    stats: Phaser.GameObjects.Text;
  };
  private feed!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private prevBomb = false;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "ab-play" });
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
    this.speed = this.d.speed;
    this.lan = makeLan(this.cfg.seed);
    this.rounds = makeRounds(this.cfg.seed, this.difficulty);
    for (const [i, v] of saved.calls) if (i < this.rounds.length) this.calls.set(i, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    while (this.round < this.rounds.length && this.calls.has(this.round)) this.round++;

    this.buildMap();
    this.buildHud();
    this.hero = this.add.sprite(at(START[0], START[1]).x, at(START[0], START[1]).y - 4, "ab-courier", "down-0").setScale(ART_SCALE).setDepth(20);
    this.frameIcon = this.add.image(0, 0, "ab-frame").setScale(0.34).setDepth(21);
    for (let i = 0; i < this.d.bugs; i++) this.time.delayedCall(1500 + i * 900, () => this.spawnBug());
    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,J") as Record<string, Phaser.Input.Keyboard.Key>;
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    this.flashBanner("BROADCAST BOMBER", 1600);
    if (this.round >= this.rounds.length) this.finish();
    else {
      this.say("Drop an ARP request bomb (Space): every device the blast reaches tells you its MAC. Then carry the frame to the device that should get it.", "#e9fbff", 6500);
      this.showRound();
    }
    this.status();
    this.bridge.emit("ready", undefined);
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    const pad = Math.min(90, this.scale.height * 0.12);
    const zoom = Math.min(this.scale.width / W, (this.scale.height - pad) / H);
    cam.setZoom(zoom);
    cam.centerOn(W / 2, H / 2 - pad / (2 * zoom));
  }

  /* ─────────────────────────── the maze ─────────────────────────── */

  private buildMap() {
    const S = ART_SCALE;
    for (const [id, [x, y]] of Object.entries(SPOT) as [DeviceId | "PCA", [number, number]][]) this.deviceAt.set(key(x, y), id);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const p = at(x, y);
        const border = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
        const pillar = x % 2 === 0 && y % 2 === 0;
        this.add.image(p.x, p.y, "ab-floor", (x + y) % 2 ? "a" : "b").setScale(S).setDepth(0);
        if (border || pillar) {
          this.add.image(p.x, p.y, "ab-pillar").setScale(S).setDepth(2);
          this.solid.add(key(x, y));
        }
      }
    }
    /* Devices. */
    for (const [id, [x, y]] of Object.entries(SPOT) as [DeviceId | "PCA", [number, number]][]) {
      const p = at(x, y);
      const nm = id === "PCA" ? "" : this.lan.name[id];
      const tex = id === "PCA" ? "ab-pc-a" : LOOK[id] ?? (nm === "Printer" ? "ab-printer" : nm === "File server" ? "ab-server" : "ab-pc");
      const img = this.add.image(p.x, p.y - 2, tex).setScale(S).setDepth(5);
      this.devImg.set(id, img);
      this.solid.add(key(x, y));
      const name = id === "PCA" ? "PC-A (you)" : this.lan.name[id as DeviceId];
      this.add.text(p.x, p.y - 22, name, { fontFamily: "Inter, sans-serif", fontSize: "8px", fontStyle: "800", color: id === "PCA" ? "#7dffb0" : id === "R1" ? "#ffd23d" : "#cfe0ff", stroke: "#04060c", strokeThickness: 3 })
        .setOrigin(0.5).setDepth(30).setResolution(2);
      if (id !== "PCA") {
        const t = this.add.text(p.x, p.y + 18, "", { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "8px", fontStyle: "bold", color: "#9ff0ff", stroke: "#04060c", strokeThickness: 3 })
          .setOrigin(0.5).setDepth(30).setResolution(2);
        this.devLabel.set(id as DeviceId, t);
      }
    }
    /* Crates: about half the free floor, but never next to the start. */
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (this.solid.has(key(x, y))) continue;
        if (Math.abs(x - START[0]) + Math.abs(y - START[1]) <= 2) continue;
        if (Math.random() < 0.5) {
          const p = at(x, y);
          this.crates.set(key(x, y), this.add.image(p.x, p.y, "ab-crate").setScale(ART_SCALE).setDepth(3));
        }
      }
    }
  }

  private blocked(x: number, y: number, forBug = false) {
    const k = key(x, y);
    if (this.solid.has(k) || this.crates.has(k)) return true;
    const b = this.bombs.find((bb) => bb.cell.x === x && bb.cell.y === y);
    if (b && (forBug || !b.passable)) return true;
    return false;
  }

  /* ─────────────────────────── rounds (graded) ─────────────────────────── */

  private showRound() {
    const rd = this.rounds[this.round];
    const v6 = rd.kind === "v6";
    for (const [id, t] of this.devLabel) t.setText(v6 ? `::${this.lan.ip6[id].split("::")[1]}` : this.lan.ip[id]);
    this.hud.round.setText(`ROUND ${this.round + 1}/${this.rounds.length}${v6 ? " · IPv6" : ""}`);
    this.hud.job.setText(`PC-A has ${rd.what} for\n${rd.dst}`);
    this.hud.me.setText(v6 ? `PC-A  ${this.lan.pcIp6}/64\nlink 2001:db8:acad:10::/64` : `PC-A  ${this.lan.pcIp}/24\ngateway ${this.lan.gateway}`);
    this.hud.cacheTitle.setText(v6 ? "NEIGHBOR CACHE (NS / NA)" : "ARP CACHE");
    this.frameIcon.setVisible(true);
    this.flashBanner(`ROUND ${this.round + 1}${v6 ? " · IPv6" : ""}`, 1000);
    this.status();
  }

  /** Walked into a device with the frame. */
  private deliver(id: DeviceId | "PCA") {
    if (this.busy || this.finished || this.round >= this.rounds.length) return;
    if (id === "PCA") {
      this.say("That's PC-A itself: the frame has to go to another device.", "#ffd3e2", 2200);
      return;
    }
    const rd = this.rounds[this.round];
    const v6 = rd.kind === "v6";
    const exp = this.arp.get(id);
    if (!exp || exp < this.time.now) {
      this.say(`PC-A doesn't know ${this.lan.name[id]}'s MAC ${exp ? "any more (the entry expired)" : "yet"}. Send ${v6 ? "a Neighbor Solicitation" : "an ARP request"}: blow a bomb so its blast reaches it.`, "#ffe14d", 3600);
      this.sfx("bounce");
      return;
    }
    const first = !this.calls.has(this.round);
    if (first) {
      this.calls.set(this.round, id);
      this.log(`${this.round}:${id}`);
    }
    const ok = id === rd.answer;
    const img = this.devImg.get(id)!;
    const fly = this.add.image(this.hero.x, this.hero.y - 10, "ab-frame").setScale(0.4).setDepth(40);
    this.tweens.add({ targets: fly, x: img.x, y: img.y, scale: 0.2, duration: 300, onComplete: () => fly.destroy() });
    this.status();
    if (ok) {
      this.busy = true;
      this.frameIcon.setVisible(false);
      this.sfx("power");
      this.burst(img.x, img.y, 0x00f5a0);
      this.say(first ? `✓ Frame delivered to ${this.lan.name[id]}.` : "✓ Delivered (your first try is the one that counts).", first ? "#3ddc84" : "#ffb84d", 2400);
      this.round++;
      this.time.delayedCall(2200, () => {
        this.busy = false;
        if (this.round >= this.rounds.length) this.finish();
        else this.showRound();
      });
    } else {
      this.sfx("hurt");
      this.cameras.main.shake(150, 0.005);
      this.say(`✗ ${this.lan.name[id]} isn't the right device for this frame. Try again (the answer is in the review at the end).`, "#ff9ab4", 3600);
    }
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    let right = 0;
    this.rounds.forEach((rd, i) => this.calls.get(i) === rd.answer && right++);
    this.frameIcon?.setVisible(false);
    this.flashBanner("ALL FRAMES DELIVERED", 2000);
    this.say(`${right} of ${this.rounds.length} frames sent to the right device on the first try.`, "#3ddc84", 2400);
    this.status();
    const items = this.rounds.flatMap((rd, i) => {
      const c = this.calls.get(i);
      if (c === rd.answer) return [];
      return [{
        title: `Frame ${i + 1}: ${rd.what} for ${rd.dst}`,
        yours: c ? `${this.lan.name[c]} (${this.lan.mac[c]})` : "not delivered",
        right: `${this.lan.name[rd.answer]} (${this.lan.mac[rd.answer]})`,
        why: lesson(rd, this.lan),
      }];
    });
    this.time.delayedCall(2400, () => showReview(this, this.bridge, items, this.rounds.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number) {
    if (!this.keys || !this.cfg.seed) return;
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    const on = this.ready && this.inputOn && !this.finished && !this.dead;
    let dx = 0;
    let dy = 0;
    if (on) {
      if (k.LEFT.isDown || k.A.isDown || btn(14) || axis(0) < -0.4 || t.x < -0.4) dx = -1;
      else if (k.RIGHT.isDown || k.D.isDown || btn(15) || axis(0) > 0.4 || t.x > 0.4) dx = 1;
      else if (k.UP.isDown || k.W.isDown || btn(12) || axis(1) < -0.4 || t.y < -0.4) dy = -1;
      else if (k.DOWN.isDown || k.S.isDown || btn(13) || axis(1) > 0.4 || t.y > 0.4) dy = 1;
    }
    if (!this.moving && (dx || dy)) this.step(dx, dy);
    const bombKey = on && (k.SPACE.isDown || k.J.isDown || btn(0) || this.bridge.consumeInteract());
    if (bombKey && !this.prevBomb) this.dropBomb();
    this.prevBomb = Boolean(bombKey);

    for (const b of [...this.bombs]) {
      if (time >= b.at) this.explode(b);
      else b.img.setFrame(`bomb-${Math.floor(time / 160) % 2}`);
    }
    this.moveBugs(time);
    this.frameIcon.setPosition(this.hero.x + 10, this.hero.y - 16);
    if (Math.floor(time / 250) !== Math.floor((time - 16) / 250)) this.drawCache(time);
  }

  private step(dx: number, dy: number) {
    this.facing = dy > 0 ? "down" : dy < 0 ? "up" : dx < 0 ? "left" : "right";
    const dir = this.facing === "left" || this.facing === "right" ? "side" : this.facing;
    this.hero.setFrame(`${dir}-0`).setFlipX(this.facing === "left");
    const nx = this.pos.x + dx;
    const ny = this.pos.y + dy;
    const dev = this.deviceAt.get(key(nx, ny));
    if (dev) {
      if (this.frameIcon.visible) this.deliver(dev);
      return;
    }
    if (this.blocked(nx, ny)) return;
    /* Leaving the tile of a bomb you just dropped makes it solid. */
    for (const b of this.bombs) if (b.cell.x === this.pos.x && b.cell.y === this.pos.y) b.passable = false;
    this.moving = true;
    this.pos = { x: nx, y: ny };
    const p = at(nx, ny);
    this.hero.setFrame(`${dir}-1`);
    this.tweens.add({
      targets: this.hero, x: p.x, y: p.y - 4, duration: 1000 / (this.speed / TILE),
      onComplete: () => {
        this.moving = false;
        this.hero.setFrame(`${dir}-0`);
        this.pickup();
      },
    });
  }

  /* ─────────────────────────── bombs ─────────────────────────── */

  private dropBomb() {
    if (this.bombs.length >= this.maxBombs || this.busy && !this.frameIcon.visible) return;
    if (this.bombs.some((b) => b.cell.x === this.pos.x && b.cell.y === this.pos.y)) return;
    const p = at(this.pos.x, this.pos.y);
    const img = this.add.image(p.x, p.y, "ab-bomb", "bomb-0").setScale(ART_SCALE).setDepth(10);
    this.bombs.push({ cell: { ...this.pos }, img, at: this.time.now + FUSE, range: this.range, passable: true });
    this.sfx("reload");
  }

  private explode(b: Bomb) {
    if (!this.bombs.includes(b)) return;
    this.bombs = this.bombs.filter((x) => x !== b);
    b.img.destroy();
    this.sfx("explode");
    this.cameras.main.shake(90, 0.003);
    const cells: Cell[] = [b.cell];
    const reached: DeviceId[] = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let i = 1; i <= b.range; i++) {
        const x = b.cell.x + dx * i;
        const y = b.cell.y + dy * i;
        const k = key(x, y);
        const dev = this.deviceAt.get(k);
        if (dev) {
          if (dev !== "PCA") reached.push(dev);
          break;
        }
        if (this.solid.has(k)) break;
        cells.push({ x, y });
        if (this.crates.has(k)) {
          this.breakCrate(x, y);
          break;
        }
        const other = this.bombs.find((o) => o.cell.x === x && o.cell.y === y);
        if (other) {
          this.time.delayedCall(80, () => this.explode(other));
          break;
        }
      }
    }
    for (const c of cells) {
      const p = at(c.x, c.y);
      const f = this.add.image(p.x, p.y, "ab-blast").setScale(ART_SCALE).setDepth(15).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: f, alpha: 0, scale: ART_SCALE * 1.2, duration: 420, onComplete: () => f.destroy() });
    }
    /* The broadcast reached these devices: they reply with their MAC. */
    const v6 = this.rounds[this.round]?.kind === "v6";
    const ttl = LEVELS[this.difficulty].ttl * 1000;
    reached.forEach((id, i) => {
      this.arp.set(id, this.time.now + ttl);
      const img = this.devImg.get(id)!;
      this.time.delayedCall(250 + i * 200, () => {
        this.ring(img.x, img.y, 0x2fd6ff);
        this.floatText(img.x, img.y - 30, `${v6 ? "NA" : "ARP reply"}: ${this.lan.mac[id]}`, "#9ff0ff");
        this.sfx("spotted");
        this.drawCache(this.time.now);
      });
    });
    /* Blast hits. */
    const inBlast = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
    if (!this.dead && inBlast(this.pos.x, this.pos.y)) this.die();
    for (const bug of [...this.bugs]) if (inBlast(bug.cell.x, bug.cell.y)) this.killBug(bug);
    for (const it of [...this.items]) if (inBlast(it.cell.x, it.cell.y) && it.img.getData("born") < this.time.now - 300) {
      it.img.destroy();
      this.items = this.items.filter((x) => x !== it);
    }
  }

  private breakCrate(x: number, y: number) {
    const k = key(x, y);
    const img = this.crates.get(k)!;
    this.crates.delete(k);
    this.burst(img.x, img.y, 0xc89a5a);
    img.destroy();
    if (Math.random() < 0.2) {
      const kind = (["bomb", "fire", "speed"] as const)[Math.floor(Math.random() * 3)];
      const p = at(x, y);
      const it = this.add.image(p.x, p.y, `ab-pw-${kind}`).setScale(0.5).setDepth(4).setData("born", this.time.now);
      this.items.push({ cell: { x, y }, img: it, kind });
    }
  }

  private pickup() {
    const it = this.items.find((i) => i.cell.x === this.pos.x && i.cell.y === this.pos.y);
    if (!it) return;
    it.img.destroy();
    this.items = this.items.filter((x) => x !== it);
    if (it.kind === "bomb") this.maxBombs = Math.min(3, this.maxBombs + 1);
    if (it.kind === "fire") this.range = Math.min(5, this.range + 1);
    if (it.kind === "speed") this.speed = Math.min(220, this.speed + 25);
    this.floatText(this.hero.x, this.hero.y - 24, it.kind === "bomb" ? "+1 BOMB" : it.kind === "fire" ? "+1 RANGE" : "SPEED UP", "#ffd23d");
    this.sfx("eat");
  }

  /* ─────────────────────────── storm bugs ─────────────────────────── */

  private spawnBug() {
    if (this.finished) return;
    const free: Cell[] = [];
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) {
      if (!this.blocked(x, y, true) && !this.deviceAt.has(key(x, y)) && Math.abs(x - this.pos.x) + Math.abs(y - this.pos.y) > 6) free.push({ x, y });
    }
    if (!free.length) return;
    const c = free[Math.floor(Math.random() * free.length)];
    const p = at(c.x, c.y);
    const s = this.add.sprite(p.x, p.y - 2, "ab-bug", "bug-0").setScale(ART_SCALE).setDepth(18).setAlpha(0);
    this.tweens.add({ targets: s, alpha: 1, duration: 400 });
    this.bugs.push({ s, cell: c, moving: false, dir: Math.floor(Math.random() * 4) });
  }

  private moveBugs(time: number) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const b of this.bugs) {
      b.s.setFrame(`bug-${Math.floor(time / 180) % 2}`);
      if (!this.dead && b.cell.x === this.pos.x && b.cell.y === this.pos.y) this.die();
      if (b.moving) continue;
      const open = dirs.map((d, i) => ({ d, i })).filter(({ d }) => !this.blocked(b.cell.x + d[0], b.cell.y + d[1], true) && !this.deviceAt.has(key(b.cell.x + d[0], b.cell.y + d[1])));
      if (!open.length) continue;
      let pick = open.find((o) => o.i === b.dir);
      if (!pick || Math.random() < 0.25) pick = open[Math.floor(Math.random() * open.length)];
      b.dir = pick.i;
      b.cell = { x: b.cell.x + pick.d[0], y: b.cell.y + pick.d[1] };
      b.moving = true;
      const p = at(b.cell.x, b.cell.y);
      b.s.setFlipX(pick.d[0] < 0);
      this.tweens.add({ targets: b.s, x: p.x, y: p.y - 2, duration: this.d.bugStep, onComplete: () => (b.moving = false) });
    }
  }

  private killBug(b: Bug) {
    this.bugs = this.bugs.filter((x) => x !== b);
    this.tweens.killTweensOf(b.s);
    this.burst(b.s.x, b.s.y, 0xff3d71);
    b.s.destroy();
    this.floatText(b.s.x, b.s.y - 20, "STORM CLEARED", "#ff9ab4");
    this.time.delayedCall(6000, () => this.spawnBug());
  }

  private die() {
    if (this.dead || this.finished) return;
    this.dead = true;
    this.lives--;
    this.sfx("hurt");
    this.burst(this.hero.x, this.hero.y, 0x2fd6ff);
    this.tweens.killTweensOf(this.hero);
    this.moving = false;
    this.hero.setAlpha(0.2);
    const free = this.lives < 0;
    if (free) this.lives = 3;
    this.say(free ? "Out of lives: free continue (it only costs time)." : "Ouch! Back to PC-A.", "#ffd3e2", 1800);
    this.time.delayedCall(1100, () => {
      this.pos = { x: START[0], y: START[1] };
      const p = at(START[0], START[1]);
      this.hero.setPosition(p.x, p.y - 4).setAlpha(1);
      this.dead = false;
      /* Bugs near the start move away. */
      for (const b of [...this.bugs]) if (Math.abs(b.cell.x - START[0]) + Math.abs(b.cell.y - START[1]) < 4) this.killBug(b);
      this.status();
    });
  }

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    const x0 = MAP_W + 16;
    const g = this.add.graphics().setDepth(40);
    g.fillStyle(0x070b18, 1).fillRect(MAP_W, 0, PANEL, H);
    g.lineStyle(2, 0x2fd6ff, 0.5).lineBetween(MAP_W + 1, 0, MAP_W + 1, H);
    const f = { fontFamily: "Inter, sans-serif" };
    const mono = { fontFamily: "ui-monospace, Menlo, monospace" };
    this.hud = {
      round: this.add.text(x0, 14, "", { ...f, fontSize: "13px", fontStyle: "900", color: "#ffe14d" }).setDepth(41).setResolution(2),
      job: this.add.text(x0, 36, "", { ...f, fontSize: "15px", fontStyle: "800", color: "#ffffff", wordWrap: { width: PANEL - 32 }, lineSpacing: 3 }).setDepth(41).setResolution(2),
      me: this.add.text(x0, 92, "", { ...mono, fontSize: "11px", color: "#7dffb0", lineSpacing: 3 }).setDepth(41).setResolution(2),
      cacheTitle: this.add.text(x0, 136, "ARP CACHE", { ...f, fontSize: "11px", fontStyle: "900", color: "#2fd6ff" }).setDepth(41).setResolution(2),
      cache: this.add.text(x0, 156, "", { ...mono, fontSize: "11px", color: "#cfe0ff", lineSpacing: 5 }).setDepth(41).setResolution(2),
      stats: this.add.text(x0, H - 30, "", { ...f, fontSize: "12px", fontStyle: "800", color: "#8fa7c4" }).setDepth(41).setResolution(2),
    };
    this.add.text(x0, H - 62, "Space: ARP bomb · walk into a device to hand it the frame", { ...f, fontSize: "10px", fontStyle: "700", color: "#5a6a88", wordWrap: { width: PANEL - 32 } }).setDepth(41).setResolution(2);
    this.feed = this.add.text(MAP_W / 2, MAP_H - 16, "", { ...f, fontSize: "14px", fontStyle: "800", color: "#e9fbff", align: "center", wordWrap: { width: MAP_W - 40 }, stroke: "#04060c", strokeThickness: 5 })
      .setOrigin(0.5, 1).setDepth(50).setAlpha(0).setResolution(2);
    this.banner = this.add.text(MAP_W / 2, MAP_H / 2 - 40, "", { ...f, fontSize: "32px", fontStyle: "900", color: "#ffe14d", stroke: "#04060c", strokeThickness: 8 })
      .setOrigin(0.5).setDepth(55).setAlpha(0).setResolution(2);
  }

  private drawCache(now: number) {
    if (!this.hud) return;
    const v6 = this.rounds[this.round]?.kind === "v6";
    const rows: string[] = [];
    for (const id of DEVICES) {
      const exp = this.arp.get(id);
      if (!exp || exp < now) continue;
      const left = Math.ceil((exp - now) / 1000);
      const ip = v6 ? `::${this.lan.ip6[id].split("::")[1]}` : this.lan.ip[id].replace("192.168.10.", ".");
      rows.push(`${ip.padEnd(6)} ${this.lan.mac[id]}  ${String(left).padStart(2)}s`);
    }
    this.hud.cache.setText(rows.length ? rows.join("\n") : "(empty: drop an ARP bomb)");
    this.hud.stats.setText(`Lives ${"♥".repeat(Math.max(0, this.lives))}   Bombs ${this.maxBombs}   Range ${this.range}`);
  }

  private status() {
    let right = 0;
    for (const [i, v] of this.calls) if (this.rounds[i]?.answer === v) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.round / Math.max(1, this.rounds.length)), label: `Frame ${Math.min(this.round + 1, this.rounds.length)}/${this.rounds.length}` });
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private ring(x: number, y: number, color: number) {
    const r = this.add.circle(x, y, 8).setStrokeStyle(3, color).setDepth(30);
    this.tweens.add({ targets: r, radius: 40, alpha: 0, duration: 600, onComplete: () => r.destroy() });
  }

  private burst(x: number, y: number, color: number) {
    for (let i = 0; i < 12; i++) {
      const p = this.add.image(x, y, "ab-px").setTint(color).setDepth(35).setBlendMode(Phaser.BlendModes.ADD);
      const a = Math.random() * Math.PI * 2;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, alpha: 0, duration: 420, onComplete: () => p.destroy() });
    }
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "10px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(45).setResolution(2);
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, delay: 600, duration: 700, onComplete: () => t.destroy() });
  }

  private say(s: string, color: string, ms: number) {
    this.feed.setText(s).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private flashBanner(s: string, ms: number) {
    this.banner.setText(s).setAlpha(1);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 0, delay: ms, duration: 400 });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
