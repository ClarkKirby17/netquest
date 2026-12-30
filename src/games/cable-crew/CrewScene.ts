import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  isDifficulty, JOB_INFO, makeJobs, MEDIUM_INFO, readLog, T568B, testLink,
  type Difficulty, type Job, type Medium, type Result, type Wire,
} from "@/lib/skill/cable-crew";
import { ART_SCALE, makeArt } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   CABLE CREW (Module 4: Physical Layer), a top-down action puzzle,
   single player

   Controls: arrows / WASD walk (tile by tile) · Space, E or Enter to
   use: take a spool from the shelf, pick up the access point, start a
   cable at the patch panel or street box, finish it at the target.
   Gamepad: stick or d-pad, A. Touch: joystick + Interact.

   Each work order is a link to build. Walk the cable from the start to
   the target: every tile laid is 3 m. Copper ends are crimped by hand
   (put the 8 wires in T568B order). The cable tester then checks the
   link like the real physical layer: length limit, EMI on unshielded
   copper, the far end's port, wireless for moving devices, the pinout.
   The first test of each job is its grade ("2:NOISE"); a failed link
   is pulled out and rebuilt. Rats chew cable being laid (shoo them):
   that only costs time.
   ══════════════════════════════════════════════════════════════ */

const TILE = 40;
const COLS = 26;
const ROWS = 16;
const MAP_W = COLS * TILE;
const MAP_H = ROWS * TILE;
const HUD_H = 124;
const W = MAP_W;
const H = MAP_H + HUD_H;
const M_PER_TILE = 3;
const STEP_MS = 115;

/* The floor plan. # wall · . floor · + door
   Server room (top left): U S c m M spool shelf (UTP, STP, coax, MM, SM fiber), R racks, P patch panel, a access-point crate
   Office (top): 0–3 desks · Motor room (top right): o motors, C controller PC, all of it electrical noise
   Corridor: E elevator, e its motor's noise · B exit to Building B · I ISP conduit (west wall)
   Lobby (bottom left): T TV, Z street cable box, p plants · Office (bottom): 4–7 desks
   Warehouse (bottom right): w scanner zone, A middle of it, k pallets */
const MAP = [
  "##########################",
  "#UScmM#..........#.......#",
  "#.....#..0....1..#.o...o.#",
  "I.P...+..........+...C...#",
  "#R...a#..2....3..#.o...o.#",
  "#R....#..........#.......#",
  "###+######+########+######",
  "#..........eEEe..........#",
  "#..........eeee..........B",
  "#........................#",
  "###+#####+#########+######",
  "#p...p#..........#k.....k#",
  "#..T..#..4....5..#.wwwww.#",
  "Z.....+..........+.wwAww.#",
  "#.....#..6....7..#kwwwwwk#",
  "##########################",
];
const SHELF: Record<string, Medium> = { U: "UTP", S: "STP", c: "COAX", m: "MMF", M: "SMF" };
const SOLID = new Set(["#", "E", "o", "R", "a", "k", "p", "U", "S", "c", "m", "M"]);

type Cell = { x: number; y: number };
const key = (c: Cell) => `${c.x},${c.y}`;
const ch = (x: number, y: number) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? "#" : MAP[y][x]);
const find = (c: string): Cell[] => {
  const out: Cell[] = [];
  MAP.forEach((row, y) => [...row].forEach((v, x) => v === c && out.push({ x, y })));
  return out;
};
const at = (c: Cell) => ({ x: c.x * TILE + TILE / 2, y: c.y * TILE + TILE / 2 });
const inMotorRoom = (x: number, y: number) => x >= 18 && x <= 24 && y >= 1 && y <= 5;
const noisy = (c: Cell) => inMotorRoom(c.x, c.y) || ch(c.x, c.y) === "e";
const inWifi = (c: Cell) => ch(c.x, c.y) === "w" || ch(c.x, c.y) === "A";

const DIFF = {
  easy: { rats: 0, ratEvery: 0, ratSpeed: 0 },
  medium: { rats: 1, ratEvery: 9000, ratSpeed: 300 },
  hard: { rats: 2, ratEvery: 6000, ratSpeed: 240 },
} as const;

type Rat = { sprite: Phaser.GameObjects.Sprite; cell: Cell; moving: boolean; target: number; chewUntil: number; fleeing: boolean };
type Mode = "walk" | "crimp" | "test" | "done";

export class CrewScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private d: (typeof DIFF)[Difficulty] = DIFF.easy;
  private jobs: Job[] = [];
  private calls = new Map<number, Result>();
  private finishedJobs = new Set<number>();
  private job = 0;
  private mode: Mode = "walk";
  /** First-test failures, for the review at the end. */
  private review: ReviewItem[] = [];
  /* Practice work order (never graded). */
  private practice: Practice | null = null;
  private pJob: Job | null = null;
  private pDone = false;

  /* The tech. */
  private tech!: Phaser.GameObjects.Sprite;
  private pos: Cell = { x: 2, y: 2 };
  private facing = 0; // 0 down 1 left 2 right 3 up
  private moving = false;
  private stepFrame = 0;
  private held: Medium | null = null;
  private carryingAp = false;
  private heldIcon!: Phaser.GameObjects.Image;
  private apIcon!: Phaser.GameObjects.Image;

  /* The cable being laid. */
  private trail: Cell[] = [];
  private laying = false;
  private attached = true;
  private trailGfx!: Phaser.GameObjects.Graphics;
  private doneGfx!: Phaser.GameObjects.Graphics;
  private cutMark!: Phaser.GameObjects.Text;

  private rats: Rat[] = [];
  private nextRat = 0;
  private targetRing!: Phaser.GameObjects.Image;
  private startRing!: Phaser.GameObjects.Image;
  private zoneGfx!: Phaser.GameObjects.Graphics;

  /* HUD. */
  private hudJob!: Phaser.GameObjects.Text;
  private hudBrief!: Phaser.GameObjects.Text;
  private hudHeld!: Phaser.GameObjects.Text;
  private hudHeldIcon!: Phaser.GameObjects.Image;
  private hudMeter!: Phaser.GameObjects.Text;
  private hudBar!: Phaser.GameObjects.Rectangle;
  private hudHint!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;

  /* Crimp + tester overlays. */
  private overlay: Phaser.GameObjects.Container | null = null;
  private pins: Wire[] = [];
  private pinCursor = 0;
  private pinPicked = -1;
  private pinSprites: Phaser.GameObjects.Image[] = [];
  private pinCursorBox!: Phaser.GameObjects.Rectangle;
  private crimpBtn!: Phaser.GameObjects.Text;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private prevUse = false;
  private prevX = 0;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "cc-play" });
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
    this.jobs = makeJobs(this.cfg.seed, this.difficulty);
    for (const [i, v] of saved.calls) if (i < this.jobs.length) this.calls.set(i, v);
    for (const i of saved.finished) if (i < this.jobs.length) this.finishedJobs.add(i);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    while (this.job < this.jobs.length && this.finishedJobs.has(this.job)) this.job++;

    this.buildFloor();
    this.doneGfx = this.add.graphics().setDepth(2);
    this.trailGfx = this.add.graphics().setDepth(3);
    this.zoneGfx = this.add.graphics().setDepth(1.5);
    this.cutMark = this.add.text(0, 0, "✂", { fontFamily: "Inter, sans-serif", fontSize: "22px", color: "#ff6b8e", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(9).setVisible(false);
    this.targetRing = this.add.image(0, 0, "cc-ring").setScale(ART_SCALE * 1.1).setDepth(4).setVisible(false);
    this.startRing = this.add.image(0, 0, "cc-ring").setScale(ART_SCALE * 1.1).setDepth(4).setTint(0x2fd6ff).setVisible(false);
    this.tweens.add({ targets: [this.targetRing, this.startRing], scale: ART_SCALE * 1.35, alpha: 0.55, yoyo: true, repeat: -1, duration: 600 });

    const start = at(this.pos);
    this.tech = this.add.sprite(start.x, start.y - 6, "cc-tech", "tech-0-0").setScale(ART_SCALE).setDepth(8);
    this.heldIcon = this.add.image(0, 0, "cc-spool-UTP").setScale(0.32).setDepth(8.5).setVisible(false);
    this.apIcon = this.add.image(0, 0, "cc-ap").setScale(0.5).setDepth(8.6).setVisible(false);

    this.buildHud();
    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,E,ENTER,C") as Record<string, Phaser.Input.Keyboard.Key>;
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    /* Sparks in the noisy places, workers in the warehouse. */
    const noisyCells: Cell[] = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (noisy({ x, y }) && !SOLID.has(ch(x, y))) noisyCells.push({ x, y });
    this.time.addEvent({
      delay: 140, loop: true, callback: () => {
        const c = noisyCells[Math.floor(Math.random() * noisyCells.length)];
        const p = at(c);
        const s = this.add.image(p.x + (Math.random() - 0.5) * 30, p.y + (Math.random() - 0.5) * 30, "cc-spark").setScale(0.6 + Math.random() * 0.5).setAngle(Math.random() * 360).setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: s, alpha: 0, duration: 260, onComplete: () => s.destroy() });
      },
    });
    this.spawnWorkers();
    this.nextRat = this.time.now + 8000;

    if (this.job >= this.jobs.length) {
      this.finish();
    } else {
      this.flashBanner("CABLE CREW", 1600);
      if (this.calls.size === 0) this.startPractice();
      else {
        this.say("Read the work order, grab the right spool, lay the cable, finish it at the target.", "#e9fbff", 5200);
        this.showJob();
      }
    }
    this.status();
    this.bridge.emit("ready", undefined);
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    /* Leave room at the top for the page's HUD. */
    const pad = Math.min(96, this.scale.height * 0.12);
    const zoom = Math.min(this.scale.width / W, (this.scale.height - pad) / H);
    cam.setZoom(zoom);
    cam.centerOn(W / 2, H / 2 - pad / (2 * zoom));
  }

  /* ─────────────────────────── the floor plan ─────────────────────────── */

  private floorKey(x: number, y: number) {
    if (x >= 1 && x <= 5 && y >= 1 && y <= 5) return "cc-f-server";
    if (x >= 7 && x <= 16 && ((y >= 1 && y <= 5) || (y >= 11 && y <= 14))) return "cc-f-carpet";
    if (inMotorRoom(x, y)) return "cc-f-plate";
    if (x >= 1 && x <= 5 && y >= 11 && y <= 14) return "cc-f-marble";
    if (x >= 18 && x <= 24 && y >= 11 && y <= 14) return "cc-f-concrete";
    return "cc-f-corridor";
  }

  private buildFloor() {
    const S = ART_SCALE;
    const place = (x: number, y: number, k: string, depth = 0) => this.add.image(x * TILE + TILE / 2, y * TILE + TILE / 2, k).setScale(S).setDepth(depth);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const v = ch(x, y);
        if (v === "#") {
          place(x, y, "cc-wall");
          continue;
        }
        if (v === "+") {
          place(x, y, "cc-door");
          continue;
        }
        if (v === "I") {
          place(x, y, "cc-conduit");
          continue;
        }
        if (v === "B") {
          place(x, y, "cc-exit");
          continue;
        }
        if (v === "Z") {
          place(x, y, "cc-street");
          continue;
        }
        place(x, y, this.floorKey(x, y));
        if (SHELF[v]) place(x, y, `cc-shelf-${SHELF[v]}`, 1);
        else if (v === "R") place(x, y, y === 4 ? "cc-rack-panel" : "cc-rack", 1);
        else if (v === "P") place(x, y, "cc-panel", 0.5);
        else if (v === "a") place(x, y, "cc-apcrate", 1);
        else if (/[0-7]/.test(v)) place(x, y, "cc-desk", 1);
        else if (v === "C") place(x, y, "cc-controller", 1);
        else if (v === "T") place(x, y, "cc-tv", 0.5);
        else if (v === "k") place(x, y, "cc-pallet", 1);
        else if (v === "p") place(x, y, "cc-plant", 1);
        else if (v === "o") {
          const m = this.add.sprite(x * TILE + TILE / 2, y * TILE + TILE / 2, "cc-motor", "motor-0").setScale(S * 1.25).setDepth(1);
          let f = (x + y) % 4;
          this.time.addEvent({ delay: 70, loop: true, callback: () => m.setFrame(`motor-${(f = (f + 1) % 4)}`) });
        }
      }
    }
    const el = find("E")[0];
    this.add.image(el.x * TILE + TILE, el.y * TILE + TILE / 2, "cc-elevator").setScale(S).setDepth(1);

    /* Noise zones: a faint yellow hatch; the scanner zone: a dashed outline. */
    const g = this.add.graphics().setDepth(0.8);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (noisy({ x, y }) && !SOLID.has(ch(x, y))) {
        g.fillStyle(0xffd23d, 0.14).fillRect(x * TILE, y * TILE, TILE, TILE);
        g.lineStyle(1.5, 0xffd23d, 0.35);
        for (let k = -TILE; k < TILE; k += 10) g.lineBetween(x * TILE + Math.max(0, k), y * TILE + Math.max(0, -k), x * TILE + Math.min(TILE, k + TILE), y * TILE + Math.min(TILE, TILE - k));
      }
    }
    g.lineStyle(2, 0x2fd6ff, 0.55).strokeRect(19 * TILE + 2, 12 * TILE + 2, 5 * TILE - 4, 3 * TILE - 4);
    const label = (x: number, y: number, s: string, col: string) =>
      this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "900", color: col, stroke: "#04060c", strokeThickness: 3 }).setOrigin(0.5).setDepth(6).setAlpha(0.9);
    label(3.5 * TILE, 5.6 * TILE, "SERVER ROOM", "#9fd8ff");
    label(12 * TILE, 1.3 * TILE, "OFFICE A", "#cfe0ff");
    label(21.5 * TILE, 1.3 * TILE, "⚡ MOTOR ROOM", "#ffe14d");
    label(13 * TILE, 9.6 * TILE, "CORRIDOR", "#4a5468");
    label(13 * TILE, 8.65 * TILE, "⚡ lift motor", "#c8a020");
    label(3.5 * TILE, 11.3 * TILE, "LOBBY", "#f4e8d0");
    label(12 * TILE, 11.3 * TILE, "OFFICE B", "#cfe0ff");
    label(21.5 * TILE, 11.3 * TILE, "WAREHOUSE", "#e8e0d0");
    label(21.5 * TILE, 14.85 * TILE, "scanners roam here", "#9fe8ff");
    for (const [i, c] of [...MAP.join("")].entries()) {
      if (/[0-7]/.test(c)) label((i % COLS) * TILE + TILE / 2, Math.floor(i / COLS) * TILE + 6, `DESK ${Number(c) + 1}`, "#ffe8c0");
    }
  }

  private spawnWorkers() {
    const zone = [...find("w"), ...find("A")];
    for (let i = 0; i < 2; i++) {
      const c = zone[(i * 7) % zone.length];
      const p = at(c);
      const w = this.add.sprite(p.x, p.y - 4, "cc-worker", "worker-0").setScale(ART_SCALE).setDepth(7);
      let f = 0;
      this.time.addEvent({ delay: 220, loop: true, callback: () => w.setFrame(`worker-${(f = 1 - f)}`) });
      const roam = () => {
        const t = at(zone[Math.floor(Math.random() * zone.length)]);
        w.setFlipX(t.x < w.x);
        this.tweens.add({ targets: w, x: t.x, y: t.y - 4, duration: 1400 + Math.random() * 1200, delay: 400 + Math.random() * 1200, onComplete: roam });
      };
      roam();
    }
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number) {
    if (!this.cfg.seed || !this.keys || this.mode === "done") return;
    this.practice?.update();
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    const on = this.inputOn;
    let dx = 0;
    let dy = 0;
    if (on) {
      if (k.LEFT.isDown || k.A.isDown || btn(14) || axis(0) < -0.4 || t.x < -0.4) dx = -1;
      else if (k.RIGHT.isDown || k.D.isDown || btn(15) || axis(0) > 0.4 || t.x > 0.4) dx = 1;
      else if (k.UP.isDown || k.W.isDown || btn(12) || axis(1) < -0.4 || t.y < -0.4) dy = -1;
      else if (k.DOWN.isDown || k.S.isDown || btn(13) || axis(1) > 0.4 || t.y > 0.4) dy = 1;
    }
    const use = on && (k.SPACE.isDown || k.E.isDown || k.ENTER.isDown || btn(0) || this.bridge.consumeInteract());
    const pressed = use && !this.prevUse;
    this.prevUse = use;

    if (this.mode === "walk") {
      if (!this.moving && (dx || dy)) this.step(dx, dy);
      if (pressed) this.interact();
      this.moveRats(time);
    } else if (this.mode === "crimp") {
      const edge = dx !== 0 && dx !== this.prevX;
      if (edge) this.moveCursor(dx);
      if (pressed) this.pickPin();
      if (on && Phaser.Input.Keyboard.JustDown(k.C)) this.crimp();
    }
    this.prevX = dx;
    this.heldIcon.setPosition(this.tech.x - 13, this.tech.y + 6);
    this.apIcon.setPosition(this.tech.x + 13, this.tech.y + 4);
  }

  private walkable(x: number, y: number) {
    const v = ch(x, y);
    return !SOLID.has(v);
  }

  private step(dx: number, dy: number) {
    this.facing = dy > 0 ? 0 : dx < 0 ? 1 : dx > 0 ? 2 : 3;
    const nx = this.pos.x + dx;
    const ny = this.pos.y + dy;
    this.tech.setFrame(`tech-${this.facing}-0`);
    if (!this.walkable(nx, ny)) return;
    this.moving = true;
    this.pos = { x: nx, y: ny };
    const p = at(this.pos);
    this.stepFrame = this.stepFrame === 1 ? 2 : 1;
    this.tech.setFrame(`tech-${this.facing}-${this.stepFrame}`);
    this.tweens.add({
      targets: this.tech, x: p.x, y: p.y - 6, duration: STEP_MS,
      onComplete: () => {
        this.moving = false;
        this.tech.setFrame(`tech-${this.facing}-0`);
        this.arrive();
      },
    });
  }

  /** A new tile: lay (or reel back) cable, shoo rats. */
  private arrive() {
    for (const r of this.rats) if (!r.fleeing && Math.abs(r.cell.x - this.pos.x) + Math.abs(r.cell.y - this.pos.y) <= 1) this.shoo(r);
    if (!this.laying) return this.hint();
    if (!this.attached) {
      const end = this.trail[this.trail.length - 1];
      if (end.x === this.pos.x && end.y === this.pos.y) {
        this.attached = true;
        this.cutMark.setVisible(false);
        this.say("Spliced back on. Keep laying.", "#bff6ff", 1600);
      }
      this.hint();
      return;
    }
    const n = this.trail.length;
    if (n >= 2 && this.trail[n - 2].x === this.pos.x && this.trail[n - 2].y === this.pos.y) this.trail.pop();
    else this.trail.push({ ...this.pos });
    if (this.trail.length > 1 && this.trail.length % 2 === 0) this.sfx("bounce");
    this.drawTrail();
    this.hint();
  }

  /* ─────────────────────────── using things ─────────────────────────── */

  private facingCell(): Cell {
    const [dx, dy] = [[0, 1], [-1, 0], [1, 0], [0, -1]][this.facing];
    return { x: this.pos.x + dx, y: this.pos.y + dy };
  }

  private nearby(pred: (v: string) => boolean): Cell | null {
    const f = this.facingCell();
    if (pred(ch(f.x, f.y))) return f;
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      const c = { x: this.pos.x + dx, y: this.pos.y + dy };
      if (pred(ch(c.x, c.y))) return c;
    }
    return null;
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    this.pJob = { kind: "desk", desk: 0 };
    this.showJob();
    const cell = (c: string) => () => {
      const p = at(find(c)[0]);
      return { x: p.x, y: p.y - 22 };
    };
    this.practice = new Practice(this, [
      { text: "Practice work order: a new PC at Desk 1 needs a wired link. First get a cable: walk (arrows / WASD) to the shelf in the server room and take a UTP copper spool (face it, press Space). Copper is fine for a PC up to 100 m.", at: cell("U"), done: () => this.held === "UTP" || this.held === "STP" || this.laying || this.pDone },
      { text: "Plug the cable in at the patch panel: stand on the blue ring and press Space.", at: cell("P"), done: () => this.laying || this.mode !== "walk" || this.pDone },
      { text: "Walk the cable to the gold target (Desk 1). Every tile you walk lays 3 m of cable; step back to reel it in.", at: cell("0"), done: () => (this.laying && this.atTarget()) || this.mode !== "walk" || this.pDone },
      { text: "You're at the target: press Space to terminate the cable.", at: cell("0"), done: () => this.mode !== "walk" },
      { text: "Crimp the RJ-45: put the 8 wires in T568B order, pin 1 on the left: white-orange, orange, white-green, blue, white-blue, green, white-brown, brown. ← → choose, Space picks and Space again swaps; then CRIMP (C).", focus: () => (this.mode === "crimp" ? { x: MAP_W / 2 - 282, y: MAP_H / 2 - 217, w: 564, h: 434 } : null), done: () => this.mode === "test" || this.pDone },
      { text: "The tester checks the link like the physical layer does: length, noise, the right port and connector, the pinout. PASS = link up.", focus: () => ({ x: MAP_W / 2 - 262, y: MAP_H / 2 - 117, w: 524, h: 234 }), done: () => this.pDone },
    ], () => {
      this.practice = null;
      this.pJob = null;
      if (this.overlay) {
        this.overlay.destroy();
        this.overlay = null;
      }
      this.laying = false;
      this.trail = [];
      this.drawTrail();
      this.held = null;
      this.heldIcon.setVisible(false);
      this.mode = "walk";
      this.showJob();
      this.say("The real work orders start now: the first test of each link is graded.", "#ffe27a", 3600);
    }, { box: () => ({ x: 500, y: 8, w: 530 }), spot: { w: 110, h: 110, dy: 22 } });
  }

  /** The work order being built: the practice one first, then the real ones. */
  private cur(): Job {
    return this.pJob ?? this.jobs[this.job];
  }

  private startCell(): Cell {
    return JOB_INFO[this.cur().kind].from === "street" ? find("Z")[0] : find("P")[0];
  }

  private atTarget(): boolean {
    const j = this.cur();
    const here = ch(this.pos.x, this.pos.y);
    switch (j.kind) {
      case "desk": return here === String(j.desk);
      case "emi": return here === "C";
      case "bldg": return here === "B";
      case "isp": return here === "I";
      case "tv": return here === "T";
      case "wifi": return inWifi(this.pos);
    }
  }

  private interact() {
    if (this.job >= this.jobs.length) return;
    const shelf = this.nearby((v) => Boolean(SHELF[v]));
    if (shelf && !this.laying) {
      const m = SHELF[ch(shelf.x, shelf.y)];
      this.held = m;
      this.heldIcon.setTexture(`cc-spool-${m}`).setVisible(true);
      this.say(`Took a spool of ${MEDIUM_INFO[m].name}.`, "#e9fbff", 1800);
      this.sfx("power");
      this.hint();
      return;
    }
    const crate = this.nearby((v) => v === "a");
    if (crate) {
      this.carryingAp = !this.carryingAp;
      this.apIcon.setVisible(this.carryingAp);
      this.say(this.carryingAp ? "Picked up a wireless access point (802.11)." : "Put the access point back.", "#e9fbff", 1800);
      this.sfx("power");
      this.hint();
      return;
    }
    const s = this.startCell();
    if (!this.laying) {
      if (this.pos.x === s.x && this.pos.y === s.y) {
        if (!this.held) {
          this.say("You need a spool first: the shelf is in the server room.", "#ffd3e2", 2200);
          return;
        }
        this.laying = true;
        this.attached = true;
        this.trail = [{ ...this.pos }];
        this.sfx("reload");
        this.say(`${MEDIUM_INFO[this.held].short} plugged in. Walk it to the target.`, "#bff6ff", 2000);
        this.drawTrail();
        this.hint();
      } else {
        this.say(shelf ? "Finish or cancel the cable first." : "Start the cable at the glowing blue spot.", "#ffd3e2", 1800);
      }
      return;
    }
    if (this.attached && this.atTarget()) {
      this.terminate();
      return;
    }
    if (this.trail.length === 1 && this.pos.x === s.x && this.pos.y === s.y) {
      this.laying = false;
      this.trail = [];
      this.drawTrail();
      this.say("Cable unplugged. You can swap spools now.", "#e9fbff", 1800);
      this.hint();
      return;
    }
    this.say(this.attached ? "Finish at the gold target, or reel back to the start to cancel." : "Go back to the cut (✂) first.", "#ffd3e2", 1900);
  }

  /* ─────────────────────────── finishing a link ─────────────────────────── */

  private terminate() {
    if (!this.held) return;
    this.mode = "crimp";
    if (MEDIUM_INFO[this.held].copper) {
      this.openCrimp();
    } else {
      const what = this.held === "COAX" ? "Screwing on the F-connector…" : "Cleaning and clicking in the fiber connector…";
      this.say(what, "#bff6ff", 1100);
      this.sfx("reload");
      this.mode = "test";
      this.time.delayedCall(800, () => this.runTest(null));
    }
  }

  private openCrimp() {
    /* The 8 wires start untwisted in a random order (never already right). */
    do {
      this.pins = Phaser.Utils.Array.Shuffle([...T568B]) as Wire[];
    } while (this.pins.every((w, i) => w === T568B[i]));
    this.pinCursor = 0;
    this.pinPicked = -1;
    const cx = MAP_W / 2;
    const cy = MAP_H / 2;
    const c = this.add.container(cx, cy).setDepth(40);
    const bg = this.add.rectangle(0, 0, 560, 430, 0x0b1220, 0.96).setStrokeStyle(3, 0x2fd6ff, 0.8);
    const title = this.add.text(0, -192, "CRIMP THE RJ-45 PLUG · T568B", { fontFamily: "Inter, sans-serif", fontSize: "20px", fontStyle: "900", color: "#e9fbff" }).setOrigin(0.5);
    const help = this.add.text(0, -164, "← → choose a wire · Space picks it, Space again swaps · then CRIMP (C)", { fontFamily: "Inter, sans-serif", fontSize: "13px", color: "#9fb4d8" }).setOrigin(0.5);
    const plug = this.add.image(0, -96, "cc-rj45").setScale(0.5);
    c.add([bg, title, help, plug]);
    this.pinSprites = [];
    for (let i = 0; i < 8; i++) {
      const x = -154 + i * 44;
      const s = this.add.image(x, 30, "cc-wires", this.pins[i]).setScale(0.62, 0.62).setInteractive({ useHandCursor: true });
      s.on("pointerdown", () => {
        this.pinCursor = i;
        this.pickPin();
      });
      const n = this.add.text(x, 104, `${i + 1}`, { fontFamily: "Inter, sans-serif", fontSize: "14px", fontStyle: "900", color: "#ffe14d" }).setOrigin(0.5);
      this.pinSprites.push(s);
      c.add([s, n]);
    }
    const pinLabel = this.add.text(0, 126, "pin 1 is on the left (clip down, contacts up)", { fontFamily: "Inter, sans-serif", fontSize: "12px", color: "#9fb4d8" }).setOrigin(0.5);
    this.pinCursorBox = this.add.rectangle(-154, 30, 38, 136, 0xffffff, 0).setStrokeStyle(3, 0xffe14d);
    this.crimpBtn = this.add.text(0, 172, "  CRIMP ▶  ", { fontFamily: "Inter, sans-serif", fontSize: "20px", fontStyle: "900", color: "#04060c", backgroundColor: "#ffe14d", padding: { x: 10, y: 6 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.crimpBtn.on("pointerdown", () => this.crimp());
    c.add([pinLabel, this.pinCursorBox, this.crimpBtn]);
    this.overlay = c;
    c.setScale(0.9).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 160 });
    this.drawPins();
  }

  /** Cursor 0–7 are the wires, 8 is the CRIMP button. */
  private moveCursor(dx: number) {
    this.pinCursor = Phaser.Math.Clamp(this.pinCursor + dx, 0, 8);
    this.drawPins();
  }

  private pickPin() {
    if (this.mode !== "crimp") return;
    if (this.pinCursor === 8) return this.crimp();
    if (this.pinPicked < 0) {
      this.pinPicked = this.pinCursor;
    } else {
      const a = this.pinPicked;
      const b = this.pinCursor;
      [this.pins[a], this.pins[b]] = [this.pins[b], this.pins[a]];
      this.pinPicked = -1;
      this.sfx("bounce");
    }
    this.drawPins();
  }

  private drawPins() {
    this.pinSprites.forEach((s, i) => {
      s.setFrame(this.pins[i]);
      s.setY(i === this.pinPicked ? 14 : 30);
      s.setTint(i === this.pinPicked ? 0xfff6c0 : 0xffffff);
    });
    const onBtn = this.pinCursor === 8;
    this.pinCursorBox.setVisible(!onBtn).setX(-154 + Math.min(this.pinCursor, 7) * 44);
    this.crimpBtn.setScale(onBtn ? 1.12 : 1).setBackgroundColor(onBtn ? "#fff27a" : "#ffe14d");
  }

  private crimp() {
    if (this.mode !== "crimp" || !this.overlay) return;
    this.sfx("break");
    this.mode = "test";
    const pins = [...this.pins];
    const o = this.overlay;
    this.overlay = null;
    this.tweens.add({ targets: o, scale: 0.9, alpha: 0, duration: 160, onComplete: () => o.destroy() });
    this.time.delayedCall(220, () => this.runTest(pins));
  }

  private runTest(pins: Wire[] | null) {
    const j = this.cur();
    const m = this.held!;
    const metres = (this.trail.length - 1) * M_PER_TILE;
    const noisyM = this.trail.slice(1).filter(noisy).length * M_PER_TILE;
    const out = testLink(j.kind, { medium: m, metres, noisy: noisyM, ap: this.carryingAp, pins });
    const first = !this.pJob && !this.calls.has(this.job);
    if (first) {
      this.calls.set(this.job, out.result);
      this.log(`${this.job}:${out.result}`);
      if (out.result !== "OK") {
        const info = JOB_INFO[j.kind];
        const title = j.kind === "desk" ? `Desk ${j.desk + 1}` : info.title;
        const right = info.accept.map((a) => MEDIUM_INFO[a].short).join(" or ") + (j.kind === "wifi" ? " to an access point" : "") + (info.accept.some((a) => MEDIUM_INFO[a].copper) ? ", T568B" : "");
        this.review.push({
          title: `Work order ${this.job + 1}: ${title}`,
          yours: `${MEDIUM_INFO[m].short}, ${out.total >= 1000 ? `${(out.total / 1000).toFixed(1)} km` : `${out.total} m`}${j.kind === "wifi" ? (this.carryingAp ? ", with AP" : ", no AP") : ""}`,
          right,
          why: out.why,
        });
      }
    }
    const ok = out.result === "OK";

    /* The tester: LEDs run 1–8, then the verdict. */
    const c = this.add.container(MAP_W / 2, MAP_H / 2).setDepth(40);
    const bg = this.add.rectangle(0, 0, 520, 230, 0x0b1220, 0.96).setStrokeStyle(3, ok ? 0x3ddc84 : 0xff3d71, 0.9);
    const title = this.add.text(0, -88, "LINK TESTER", { fontFamily: "Inter, sans-serif", fontSize: "16px", fontStyle: "900", color: "#9fb4d8" }).setOrigin(0.5);
    c.add([bg, title]);
    const leds: Phaser.GameObjects.Arc[] = [];
    for (let i = 0; i < 8; i++) {
      const l = this.add.circle(-140 + i * 40, -48, 11, 0x1a2230).setStrokeStyle(2, 0x3a4660);
      leds.push(l);
      c.add([l, this.add.text(-140 + i * 40, -28, `${i + 1}`, { fontFamily: "Inter, sans-serif", fontSize: "11px", color: "#5a6a88" }).setOrigin(0.5)]);
    }
    /* On a fail the tester doesn't say why (final assessment): the reason is in the review at the end. */
    leds.forEach((l, i) => this.time.delayedCall(90 * i, () => l.setFillStyle(ok ? 0x3ddc84 : 0xff3d71)));
    const verdict = this.add.text(0, 6, ok ? "PASS · LINK UP" : first ? "FAIL · NO LINK" : "FAIL (retry, already graded)", { fontFamily: "Inter, sans-serif", fontSize: "26px", fontStyle: "900", color: ok ? "#3ddc84" : "#ff6b8e" }).setOrigin(0.5).setAlpha(0);
    const why = this.add.text(0, 58, ok || this.pJob ? out.why : "The link doesn't work. Rebuild it (the reason is in the review at the end).", { fontFamily: "Inter, sans-serif", fontSize: "15px", color: "#e9fbff", align: "center", wordWrap: { width: 470 } }).setOrigin(0.5).setAlpha(0);
    c.add([verdict, why]);
    this.time.delayedCall(800, () => {
      verdict.setAlpha(1);
      why.setAlpha(1);
      this.sfx(ok ? "power" : "hurt");
    });
    this.status();
    this.time.delayedCall(ok ? 2600 : 3900, () => {
      c.destroy();
      if (ok) this.linkUp();
      else this.linkFailed();
    });
  }

  private linkUp() {
    if (this.pJob) {
      this.pDone = true;
      this.laying = false;
      this.trail = [];
      this.drawTrail();
      this.held = null;
      this.heldIcon.setVisible(false);
      this.mode = "walk";
      return;
    }
    const m = this.held!;
    const j = this.cur();
    this.drawCable(this.doneGfx, this.trail, MEDIUM_INFO[m].color, 0.85);
    if (j.kind === "wifi" && this.carryingAp) {
      const p = at(this.pos);
      const ap = this.add.image(p.x, p.y, "cc-ap").setScale(0.7).setDepth(6);
      this.tweens.add({ targets: ap, scale: 0.8, yoyo: true, repeat: -1, duration: 900 });
      for (let i = 0; i < 3; i++) {
        const ring = this.add.circle(p.x, p.y, 10, 0x2fd6ff, 0).setStrokeStyle(2, 0x2fd6ff, 0.8).setDepth(5);
        this.tweens.add({ targets: ring, radius: 70, alpha: 0, duration: 1800, delay: i * 600, repeat: -1 });
      }
      this.carryingAp = false;
      this.apIcon.setVisible(false);
    }
    this.finishedJobs.add(this.job);
    this.log(`f:${this.job}`);
    this.laying = false;
    this.trail = [];
    this.drawTrail();
    this.held = null;
    this.heldIcon.setVisible(false);
    this.mode = "walk";
    this.job++;
    this.status();
    if (this.job >= this.jobs.length) this.finish();
    else {
      this.flashBanner(`JOB ${this.job + 1}/${this.jobs.length}`, 1100);
      this.showJob();
    }
  }

  private linkFailed() {
    /* Pull the bad cable out; the spool goes back to the shelf. */
    const pts = this.trail.map(at);
    for (const p of pts.filter((_, i) => i % 2 === 0)) {
      const s = this.add.image(p.x, p.y, "cc-px").setTint(MEDIUM_INFO[this.held!].color).setScale(2).setDepth(6);
      this.tweens.add({ targets: s, alpha: 0, y: p.y - 14, duration: 500, onComplete: () => s.destroy() });
    }
    this.laying = false;
    this.trail = [];
    this.drawTrail();
    this.held = null;
    this.heldIcon.setVisible(false);
    this.cutMark.setVisible(false);
    this.mode = "walk";
    this.say("Cable pulled out. Rebuild this link (the first test is the one that counts).", "#ffd3e2", 3200);
    this.showJob();
  }

  private finish() {
    this.mode = "done";
    this.targetRing.setVisible(false);
    this.startRing.setVisible(false);
    this.flashBanner("SHIFT DONE · ALL LINKS UP", 2000);
    this.hudHint.setText("Every work order is finished.");
    this.status();
    this.time.delayedCall(2400, () => showReview(this, this.bridge, this.review, this.jobs.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── rats ─────────────────────────── */

  private moveRats(time: number) {
    if (!this.d.rats) return;
    this.rats = this.rats.filter((r) => r.sprite.active);
    if (this.laying && this.attached && this.trail.length > 7 && this.rats.length < this.d.rats && time > this.nextRat) {
      this.nextRat = time + this.d.ratEvery;
      const holes = [{ x: 1, y: 9 }, { x: 24, y: 9 }, { x: 24, y: 5 }, { x: 16, y: 14 }, { x: 7, y: 1 }];
      const far = holes.filter((h) => Math.abs(h.x - this.pos.x) + Math.abs(h.y - this.pos.y) > 6);
      const cell = far[Math.floor(Math.random() * far.length)] ?? holes[0];
      const p = at(cell);
      const sprite = this.add.sprite(p.x, p.y, "cc-rat", "rat-0").setScale(ART_SCALE).setDepth(7.5);
      this.rats.push({ sprite, cell, moving: false, target: 1 + Math.floor(Math.random() * (this.trail.length - 4)), chewUntil: 0, fleeing: false });
      this.say("🐀 A rat is after your cable! Walk into it to shoo it.", "#ffe14d", 2400);
    }
    for (const r of this.rats) {
      r.sprite.setFrame(`rat-${Math.floor(time / 120) % 2}`);
      if (r.fleeing || r.moving) continue;
      if (!this.laying || this.trail.length < 2) {
        this.shoo(r);
        continue;
      }
      r.target = Math.min(r.target, this.trail.length - 2);
      const goal = this.trail[Math.max(1, r.target)];
      if (r.cell.x === goal.x && r.cell.y === goal.y) {
        if (!r.chewUntil) {
          r.chewUntil = time + 1300;
          this.tweens.add({ targets: r.sprite, angle: 12, yoyo: true, repeat: 5, duration: 100 });
        } else if (time > r.chewUntil) {
          this.chew(Math.max(1, r.target));
          this.shoo(r);
        }
        continue;
      }
      const next = this.pathStep(r.cell, goal);
      if (!next) continue;
      r.moving = true;
      r.sprite.setFlipX(next.x > r.cell.x);
      r.cell = next;
      const p = at(next);
      this.tweens.add({ targets: r.sprite, x: p.x, y: p.y, duration: this.d.ratSpeed, onComplete: () => (r.moving = false) });
    }
  }

  /** One BFS step from a toward b over walkable tiles. */
  private pathStep(a: Cell, b: Cell): Cell | null {
    const prev = new Map<string, Cell | null>([[key(a), null]]);
    const q: Cell[] = [a];
    while (q.length) {
      const c = q.shift()!;
      if (c.x === b.x && c.y === b.y) {
        let cur = c;
        while (prev.get(key(cur)) && key(prev.get(key(cur))!) !== key(a)) cur = prev.get(key(cur))!;
        return cur;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { x: c.x + dx, y: c.y + dy };
        if (!prev.has(key(n)) && this.walkable(n.x, n.y)) {
          prev.set(key(n), c);
          q.push(n);
        }
      }
    }
    return null;
  }

  private chew(at_: number) {
    /* The cable is cut there: everything past the cut is gone, and the tech
       has to walk back to the cut to splice on again. */
    this.trail = this.trail.slice(0, at_ + 1);
    this.attached = false;
    const p = at(this.trail[this.trail.length - 1]);
    this.cutMark.setPosition(p.x, p.y - 4).setVisible(true);
    this.sfx("break");
    this.say("The rat chewed through the cable! Go back to the ✂ and keep laying.", "#ff9ab4", 2800);
    this.drawTrail();
    this.hint();
  }

  private shoo(r: Rat) {
    if (r.fleeing) return;
    r.fleeing = true;
    this.tweens.killTweensOf(r.sprite);
    this.floatText(r.sprite.x, r.sprite.y - 16, "SHOO!", "#ffe14d");
    this.tweens.add({ targets: r.sprite, x: r.sprite.x + (Math.random() < 0.5 ? -120 : 120), alpha: 0, duration: 500, onComplete: () => r.sprite.destroy() });
  }

  /* ─────────────────────────── drawing ─────────────────────────── */

  private drawCable(g: Phaser.GameObjects.Graphics, cells: Cell[], color: number, alpha = 1) {
    if (cells.length < 2) return;
    const pts = cells.map(at);
    g.lineStyle(11, 0x04060c, 0.75 * alpha);
    g.strokePoints(pts.map((p) => new Phaser.Math.Vector2(p.x, p.y)), false);
    g.lineStyle(7, color, alpha);
    g.strokePoints(pts.map((p) => new Phaser.Math.Vector2(p.x, p.y)), false);
    g.lineStyle(2, 0xffffff, 0.3 * alpha);
    g.strokePoints(pts.map((p) => new Phaser.Math.Vector2(p.x - 1.5, p.y - 1.5)), false);
  }

  private drawTrail() {
    this.trailGfx.clear();
    if (!this.laying || !this.held) return;
    const color = MEDIUM_INFO[this.held].color;
    this.drawCable(this.trailGfx, this.trail, color);
    const s = at(this.trail[0]);
    this.trailGfx.fillStyle(color, 1).fillCircle(s.x, s.y, 7).lineStyle(2, 0x04060c).strokeCircle(s.x, s.y, 7);
    if (this.attached && this.trail.length) {
      const e = at(this.trail[this.trail.length - 1]);
      this.trailGfx.fillStyle(0xffffff, 0.9).fillCircle(e.x, e.y, 3);
    }
  }

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    const y0 = MAP_H;
    this.add.rectangle(W / 2, y0 + HUD_H / 2, W, HUD_H, 0x0a101c, 1).setDepth(20).setStrokeStyle(2, 0x2a3a5a);
    this.add.rectangle(W / 2, y0 + 2, W, 3, 0x2fd6ff, 0.6).setDepth(20);
    const font = { fontFamily: "Inter, sans-serif" };
    this.hudJob = this.add.text(18, y0 + 12, "", { ...font, fontSize: "17px", fontStyle: "900", color: "#ffe14d" }).setDepth(21);
    this.hudBrief = this.add.text(18, y0 + 38, "", { ...font, fontSize: "15px", color: "#e9fbff", wordWrap: { width: 520 }, lineSpacing: 2 }).setDepth(21);
    this.add.text(580, y0 + 12, "CARRYING", { ...font, fontSize: "11px", fontStyle: "900", color: "#5a6a88" }).setDepth(21);
    this.hudHeldIcon = this.add.image(600, y0 + 56, "cc-spool-UTP").setScale(0.5).setDepth(21).setVisible(false);
    this.hudHeld = this.add.text(626, y0 + 34, "", { ...font, fontSize: "14px", fontStyle: "700", color: "#e9fbff", wordWrap: { width: 160 } }).setDepth(21);
    this.add.text(810, y0 + 12, "CABLE LAID", { ...font, fontSize: "11px", fontStyle: "900", color: "#5a6a88" }).setDepth(21);
    this.hudMeter = this.add.text(810, y0 + 30, "—", { ...font, fontSize: "20px", fontStyle: "900", color: "#e9fbff" }).setDepth(21);
    this.add.rectangle(810, y0 + 64, 210, 10, 0x1a2230).setOrigin(0, 0.5).setDepth(21);
    this.hudBar = this.add.rectangle(810, y0 + 64, 0, 10, 0x3ddc84).setOrigin(0, 0.5).setDepth(21);
    this.hudHint = this.add.text(18, y0 + HUD_H - 26, "", { ...font, fontSize: "14px", fontStyle: "700", color: "#7dd8ff" }).setDepth(21);
    this.feed = this.add.text(MAP_W / 2, MAP_H - 30, "", { ...font, fontSize: "16px", fontStyle: "700", color: "#e9fbff", stroke: "#04060c", strokeThickness: 5, align: "center", wordWrap: { width: 760 } }).setOrigin(0.5, 1).setDepth(30);
    this.banner = this.add.text(MAP_W / 2, MAP_H / 2 - 40, "", { ...font, fontSize: "40px", fontStyle: "900", color: "#ffe14d", stroke: "#04060c", strokeThickness: 8 }).setOrigin(0.5).setDepth(35).setAlpha(0);
    this.time.addEvent({ delay: 120, loop: true, callback: () => this.drawHud() });
  }

  private drawHud() {
    if (!this.hudHeld) return;
    const parts: string[] = [];
    if (this.held) parts.push(MEDIUM_INFO[this.held].name);
    if (this.carryingAp) parts.push("+ access point");
    this.hudHeld.setText(parts.length ? parts.join("\n") : "nothing");
    this.hudHeldIcon.setVisible(Boolean(this.held));
    if (this.held) this.hudHeldIcon.setTexture(`cc-spool-${this.held}`);
    if (this.laying && this.held) {
      const metres = (this.trail.length - 1) * M_PER_TILE;
      const max = MEDIUM_INFO[this.held].max;
      const scale = Math.min(max, 120);
      this.hudMeter.setText(`${metres} m`).setColor(MEDIUM_INFO[this.held].copper && metres > max ? "#ff6b8e" : "#e9fbff");
      this.hudBar.setSize(Math.min(210, (metres / scale) * 210), 10).setFillStyle(MEDIUM_INFO[this.held].copper && metres > max * 0.85 ? 0xffa23d : 0x3ddc84);
    } else {
      this.hudMeter.setText("—").setColor("#5a6a88");
      this.hudBar.setSize(0, 10);
    }
  }

  private showJob() {
    const j = this.cur();
    const info = JOB_INFO[j.kind];
    const title = j.kind === "desk" ? `Desk ${j.desk + 1}` : info.title;
    this.hudJob.setText(this.pJob ? `PRACTICE WORK ORDER (not graded) · ${title.toUpperCase()}` : `WORK ORDER ${this.job + 1}/${this.jobs.length} · ${title.toUpperCase()}`);
    this.hudBrief.setText(info.brief);
    /* Target marker. */
    let tc: Cell | null = null;
    if (j.kind === "desk") tc = find(String(j.desk))[0];
    else if (j.kind === "emi") tc = find("C")[0];
    else if (j.kind === "bldg") tc = find("B")[0];
    else if (j.kind === "isp") tc = find("I")[0];
    else if (j.kind === "tv") tc = find("T")[0];
    this.zoneGfx.clear();
    if (tc) {
      const p = at(tc);
      this.targetRing.setPosition(p.x, p.y).setVisible(true);
    } else {
      this.targetRing.setVisible(false);
      this.zoneGfx.lineStyle(3, 0xffe14d, 0.9).strokeRect(19 * TILE, 12 * TILE, 5 * TILE, 3 * TILE);
    }
    const s = at(this.startCell());
    this.startRing.setPosition(s.x, s.y).setVisible(true);
    this.hint();
  }

  private hint() {
    if (!this.hudHint || this.job >= this.jobs.length) return;
    const from = JOB_INFO[this.cur().kind].from === "street" ? "the street box (lobby, west wall)" : "the patch panel (server room)";
    let s: string;
    if (!this.laying && !this.held) s = "▶ Take a spool from the shelf in the server room (face it, press Space).";
    else if (!this.laying) s = `▶ Go to ${from}, the blue ring, and press Space to plug in.`;
    else if (!this.attached) s = "▶ Walk back to the ✂ to splice the cable back on.";
    else if (this.atTarget()) s = "▶ You're at the target: press Space to terminate and test the link.";
    else s = "▶ Lay the cable to the gold target (each tile = 3 m). Step back to reel it in.";
    this.hudHint.setText(s);
  }

  private status() {
    let right = 0;
    for (const v of this.calls.values()) if (v === "OK") right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.finishedJobs.size / Math.max(1, this.jobs.length)), label: `Job ${Math.min(this.job + 1, this.jobs.length)}/${this.jobs.length}` });
  }

  private say(s: string, color: string, ms: number) {
    this.feed.setText(s).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private flashBanner(s: string, ms: number) {
    this.banner.setText(s).setAlpha(1).setScale(0.8);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 200 });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: ms, duration: 400 });
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "13px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: t, y: y - 24, alpha: 0, duration: 800, onComplete: () => t.destroy() });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}

