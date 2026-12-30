import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  describe, isDifficulty, isRight, lesson, LEVELS, LINK_INFO, makeItems, makeOrders, readLog, rightFrames, rightRecv,
  type Difficulty, type Item, type Order,
} from "@/lib/skill/frame-forge";
import { ART_SCALE, COLS, makeArt, MAP, PART_COLOR, ROWS, TILE } from "./art";
import { showReview, type ReviewItem } from "../core/review";

/* ══════════════════════════════════════════════════════════════
   FRAME FORGE (Module 7: Data Link Layer), a top-down workshop game,
   single player

   Controls: arrows / WASD walk · Space, E or Enter use the station
   you're facing (take, put, stamp, ship). Gamepad: stick or d-pad, A.
   Touch: joystick + Interact.

   Each order is a packet going host → R1 → R2 → host over three links.
   For every hop: build the frame for that link on the workbench (shell,
   then the pieces in order: the TO/FROM tags come printed for the hop),
   seal it at the CRC machine (the FCS), ship it at the SHIP hatch. At each
   router the frame comes back on the inbound belt: deal with it (check,
   strip or bin), then build the next link's frame around the packet.
   First ship of each hop and first handling of each arrival are the
   grade. A wrong frame is rejected without a reason; the review at the
   end explains every mistake.
   ══════════════════════════════════════════════════════════════ */

const MAP_W = COLS * TILE;
const MAP_H = ROWS * TILE;
const HUD_H = 186;
const LW = 368; // left HUD panel
const RX = 388; // right HUD panel x
const W = MAP_W;
const H = MAP_H + HUD_H;
const STEP_MS = 105;
const FONT = "Inter, sans-serif";

const ch = (x: number, y: number) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? "#" : MAP[y][x]);
const at = (x: number, y: number) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });
const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const; // down up right left
const cellsOf = (c: string) => {
  const out: { x: number; y: number }[] = [];
  MAP.forEach((row, y) => [...row].forEach((v, x) => v === c && out.push({ x, y })));
  return out;
};
/** The middle of a station (the bench and the hatches are 2 tiles). */
const spot = (c: string) => {
  const cs = cellsOf(c).map((p) => at(p.x, p.y));
  return { x: cs.reduce((a, p) => a + p.x, 0) / cs.length, y: cs.reduce((a, p) => a + p.y, 0) / cs.length };
};
const SC = TILE / 96; // station art is painted 96 px (2×) per tile

type Shell = "ETH" | "WIFI" | "PPP";

/* The practice steps: a worked example (an Ethernet hop), never graded. */
const PRACTICE: { text: string; at: string }[] = [
  { text: "Practice 1/12 · The practice hop is a PC → R1 over an Ethernet LAN, carrying an IPv4 packet. Walk (arrows / WASD) to the crates at the top left and take an ETHERNET frame shell (face it, press E). Tip: any empty counter holds one thing, like in Overcooked.", at: "E" },
  { text: "Practice 2/12 · Put the shell on the WORKBENCH (face it, press E). Every frame is built there, piece by piece, left to right.", at: "B" },
  { text: "Practice 3/12 · An Ethernet header starts with the DESTINATION MAC: take a TO tag from the printer and add it to the bench.", at: "T" },
  { text: "Practice 4/12 · Then the SOURCE MAC: take a FROM tag and add it.", at: "F" },
  { text: "Practice 5/12 · Then the type field, which names the packet inside: it's IPv4, so add an IPv4 stamp.", at: "4" },
  { text: "Practice 6/12 · Now the data: call the packet in at the INBOUND hatch (left wall, face it, press E) and add it.", at: "I" },
  { text: "Practice 7/12 · Pick the frame up (face the bench with empty hands, press E).", at: "B" },
  { text: "Practice 8/12 · The CRC MACHINE (bottom left) adds the FCS trailer, worked out over the whole frame, so it goes last. Use it.", at: "C" },
  { text: "Practice 9/12 · Ship it at the SHIP hatch on the right wall: walk round the counter wall at the bottom.", at: "S" },
  { text: "Practice 10/12 · The frame reached the router and lights up the INBOUND hatch. Call it in.", at: "I" },
  { text: "Practice 11/12 · A receiver checks every frame first: use the CRC MACHINE on it (CRC ✓ good, CRC ✗ damaged).", at: "C" },
  { text: "Practice 12/12 · Good frame: the STRIPPER takes the header and trailer off and the packet waits in its tray, ready for the next link's frame. (A damaged one goes in the BIN.)", at: "XD" },
  { text: "Practice done! Real orders: the ticket shows each hop's link, and each link needs its own kind of frame. Starting order 1…", at: "" },
];
type Held =
  | { t: "part"; key: string; text?: string }
  | { t: "frame"; shell: Shell; parts: string[] }
  | { t: "inframe"; damaged: boolean; checked: boolean; hop: number; graded: boolean };
type BeltItem = { t: "packet" } | { t: "inframe"; damaged: boolean; hop: number; graded: boolean };

export class ForgeScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private orders: Order[] = [];
  private items: Item[] = [];
  private calls = new Map<number, string>();
  private review: ReviewItem[] = [];

  private o = 0;
  private hop = 0;
  private bounces = 0;
  private orderStart = 0;
  private score = 0;
  private done = false;

  private pos = { x: 8, y: 5 };
  private dir = 1;
  private moving = false;
  private stepFrame = 0;
  private worker!: Phaser.GameObjects.Sprite;
  private held: Held | null = null;
  private heldIcon!: Phaser.GameObjects.Image;
  private bench: { shell: Shell; parts: string[] } | null = null;
  private benchIcons: Phaser.GameObjects.Image[] = [];
  private belt: BeltItem[] = [];
  /** The packet left in the stripper's tray. */
  private tray = false;
  private trayIcon!: Phaser.GameObjects.Image;
  private hatchLight!: Phaser.GameObjects.Arc;
  /** The order's packet, ready to be called in at the inbound hatch. */
  private pendingPacket = false;
  /** Things put down on counters (Overcooked style). */
  private counters = new Map<string, { item: Held; img: Phaser.GameObjects.Image }>();
  private beltIcon!: Phaser.GameObjects.Image;
  private beltTiles: Phaser.GameObjects.Sprite[] = [];
  private stations = new Map<string, Phaser.GameObjects.Image>();
  private focus!: Phaser.GameObjects.Rectangle;

  /* HUD. */
  private hudOrder!: Phaser.GameObjects.Text;
  private hudPath: Phaser.GameObjects.GameObject[] = [];
  private hudNow!: Phaser.GameObjects.Text;
  private hudTimer!: Phaser.GameObjects.Rectangle;
  private hudBench!: Phaser.GameObjects.Container;
  private hudHands!: Phaser.GameObjects.Text;
  private hudHint!: Phaser.GameObjects.Text;
  private hudScore!: Phaser.GameObjects.Text;
  private hudTimerBack!: Phaser.GameObjects.Rectangle;

  /* Practice order (fresh runs only, never graded): teaches what each
     station does and the flow, never which pieces a link needs. */
  private practice = -1;
  private practiceArrow!: Phaser.GameObjects.Text;
  private skipBtn!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private prevUse = false;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "ff-play" });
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
      this.add.text(W / 2, H / 2, "Loading…", { fontFamily: FONT, fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.orders = makeOrders(this.cfg.seed, this.difficulty);
    this.items = makeItems(this.orders);
    for (const [k, v] of saved.calls) if (k < this.items.length) this.calls.set(k, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    for (const it of this.items) {
      const v = this.calls.get(it.k);
      if (v !== undefined && !isRight(this.orders, it, v)) this.review.push(this.reviewItem(it, v));
    }
    /* Resume at the first order with something still to do. */
    while (this.o < this.orders.length && this.items.filter((i) => i.order === this.o).every((i) => this.calls.has(i.k))) this.o++;

    this.buildWorld();
    this.buildHud();
    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE,E,ENTER") as Record<string, Phaser.Input.Keyboard.Key>;
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));
    this.time.addEvent({ delay: 140, loop: true, callback: () => this.beltTiles.forEach((b) => b.setFrame(`b${(Number(b.frame.name.slice(1)) + 1) % 4}`)) });

    if (this.o >= this.orders.length) {
      this.finish();
    } else {
      this.flashBanner("FRAME FORGE", 1600);
      if (this.calls.size === 0) this.startPractice();
      else {
        this.say("Build each hop's frame on the workbench, seal it, ship it.", "#e9fbff", 4800);
        this.startOrder();
      }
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

  /* ─────────────────────────── world ─────────────────────────── */

  private buildWorld() {
    this.add.image(0, 0, "ff-floor").setOrigin(0).setScale(ART_SCALE);
    for (const c of cellsOf("I")) {
      const p = at(c.x, c.y);
      this.beltTiles.push(this.add.sprite(p.x, p.y, "ff-belt", `b${c.y % 4}`).setScale(SC).setDepth(1));
    }
    const keyOf: Record<string, string> = { E: "ff-ETH", W: "ff-WIFI", P: "ff-PPP", T: "ff-TO", F: "ff-FROM", "4": "ff-V4", "6": "ff-V6", C: "ff-crc", X: "ff-strip", D: "ff-bin" };
    MAP.forEach((row, y) => [...row].forEach((c, x) => {
      const k = keyOf[c];
      if (!k) return;
      const p = at(x, y);
      this.stations.set(c, this.add.image(p.x, p.y - 6, k).setScale(SC).setDepth(2 + y / 100));
    }));
    const sh = spot("S");
    this.stations.set("S", this.add.image(sh.x - 4, sh.y, "ff-chute").setScale(SC * 1.25).setDepth(2));
    const b = spot("B");
    this.stations.set("B", this.add.image(b.x, b.y, "ff-bench").setScale(ART_SCALE).setDepth(2.05));
    /* Signs on the stations. */
    const sign = (c: string, s: string, dy: number) => {
      const p = spot(c);
      this.add.text(p.x, p.y + dy, s, { fontFamily: FONT, fontSize: "10px", fontStyle: "900", color: "#fff6e4", stroke: "#3a2416", strokeThickness: 4 }).setOrigin(0.5).setDepth(3).setResolution(2);
    };
    sign("I", "INBOUND", 50);
    /* The inbound hatch's call light: lit when something is waiting to come in. */
    const ib = spot("I");
    this.beltIcon = this.add.image(ib.x + 6, ib.y - 46, "ff-p-DATA").setScale(0.4).setDepth(4).setVisible(false);
    this.hatchLight = this.add.circle(ib.x + 22, ib.y - 38, 7, 0x7dff9a).setStrokeStyle(2, 0x0a1a10).setDepth(4).setVisible(false);
    this.tweens.add({ targets: this.hatchLight, alpha: 0.3, yoyo: true, repeat: -1, duration: 420 });
    const xp = spot("X");
    this.trayIcon = this.add.image(xp.x + 18, xp.y - 16, "ff-p-DATA").setScale(0.4).setDepth(4).setVisible(false);
    this.focus = this.add.rectangle(0, 0, TILE - 4, TILE - 4).setStrokeStyle(3, 0xffe27a, 0.9).setDepth(3.5).setVisible(false);
    this.tweens.add({ targets: this.focus, alpha: 0.35, yoyo: true, repeat: -1, duration: 500 });
    const s = at(this.pos.x, this.pos.y);
    this.worker = this.add.sprite(s.x, s.y - 12, "ff-worker", "w10").setScale(ART_SCALE * 1.35).setDepth(5);
    this.heldIcon = this.add.image(0, 0, "ff-p-DATA").setScale(0.55).setDepth(6).setVisible(false);
  }

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    const y0 = MAP_H;
    const g = this.add.graphics().setDepth(40);
    g.fillStyle(0x070b18, 0.97).fillRect(0, y0, W, HUD_H);
    g.lineStyle(2, 0x2fd6ff, 0.6).lineBetween(0, y0 + 1, W, y0 + 1);
    g.fillStyle(0x0e1528, 1).fillRoundedRect(10, y0 + 10, LW, HUD_H - 20, 10).fillRoundedRect(RX, y0 + 10, W - RX - 10, HUD_H - 20, 10);
    const t = (x: number, y: number, s: string, size: number, color: string, extra: Partial<Phaser.Types.GameObjects.Text.TextStyle> = {}) =>
      this.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "800", color, ...extra }).setDepth(41).setResolution(2);
    this.hudOrder = t(22, y0 + 18, "", 12, "#ffd23d", { fontStyle: "900" });
    this.hudScore = t(LW, y0 + 36, "", 11, "#9fb4d8").setOrigin(1, 0);
    this.hudNow = t(22, y0 + 118, "", 12, "#e9fbff", { wordWrap: { width: LW - 24 } });
    this.hudTimerBack = this.add.rectangle(22, y0 + 160, LW - 24, 6, 0x05070c).setOrigin(0, 0.5).setDepth(41);
    this.hudTimer = this.add.rectangle(22, y0 + 160, LW - 24, 6, 0x3ddc84).setOrigin(0, 0.5).setDepth(42);
    t(RX + 12, y0 + 18, "WORKBENCH", 11, "#ffe2b0", { fontStyle: "900" });
    this.hudBench = this.add.container(RX + 12, y0 + 40).setDepth(41);
    this.hudHands = t(RX + 12, y0 + 100, "", 12, "#c8d6f0");
    this.hudHint = t(RX + 12, y0 + 124, "", 12, "#7fe6ff", { wordWrap: { width: W - RX - 34 } });
    this.feed = this.add.text(W / 2, MAP_H - 30, "", { fontFamily: FONT, fontSize: "15px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 5, align: "center", wordWrap: { width: W - 120 } }).setOrigin(0.5).setDepth(30).setResolution(2);
    this.banner = this.add.text(W / 2, MAP_H / 2 - 40, "", { fontFamily: FONT, fontSize: "38px", fontStyle: "900", color: "#ffd23d", stroke: "#04060c", strokeThickness: 8 }).setOrigin(0.5).setDepth(31).setAlpha(0);
  }

  private drawTicket() {
    this.hudPath.forEach((o) => o.destroy());
    this.hudPath = [];
    if (this.o >= this.orders.length) return;
    if (this.practice >= 0) {
      this.hudOrder.setText("PRACTICE ORDER  ·  not graded");
      return;
    }
    const ord = this.orders[this.o];
    this.hudOrder.setText(`ORDER ${this.o + 1}/${this.orders.length} · ${ord.ip === "V4" ? "IPv4" : "IPv6"} · ${ord.path[0].name} → ${ord.path[3].name}`);
    const y = MAP_H + 64;
    const xs = [52, 140, 228, 316];
    ord.path.forEach((d, i) => {
      const active = i === this.hop || i === this.hop + 1;
      const box = this.add.rectangle(xs[i], y, 80, 34, active ? 0x1f3a66 : 0x141c34).setStrokeStyle(2, active ? 0x7fe6ff : 0x3a4256).setDepth(41);
      const tx = this.add.text(xs[i], y, d.name, { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: active ? "#ffffff" : "#8fa7c4" }).setOrigin(0.5).setDepth(42).setResolution(2);
      this.hudPath.push(box, tx);
    });
    ord.links.forEach((l, i) => {
      const x = (xs[i] + xs[i + 1]) / 2;
      const active = i === this.hop;
      const done = i < this.hop;
      const tx = this.add.text(x, y + 30, LINK_INFO[l].name, { fontFamily: FONT, fontSize: "10px", fontStyle: "900", color: active ? "#ffe27a" : done ? "#3ddc84" : "#6a768e" }).setOrigin(0.5).setDepth(42).setResolution(2);
      const ln = this.add.rectangle(x, y, 8, active ? 4 : 2, active ? 0xffe27a : done ? 0x3ddc84 : 0x3a4256).setDepth(41);
      this.hudPath.push(tx, ln);
    });
  }

  private drawBench() {
    this.hudBench.removeAll(true);
    this.benchIcons.forEach((i) => i.destroy());
    this.benchIcons = [];
    if (!this.bench) {
      this.hudBench.add(this.add.text(0, 12, "Empty: put a frame shell down to start a frame.", { fontFamily: FONT, fontSize: "12px", fontStyle: "700", color: "#6a768e" }).setResolution(2));
      return;
    }
    const seq = [this.bench.shell, ...this.bench.parts];
    seq.forEach((k, i) => {
      const x = i * 50;
      const [l] = PART_COLOR[k];
      const r = this.add.rectangle(x, 0, 46, 46, Phaser.Display.Color.HexStringToColor(l).color, 0.18).setOrigin(0).setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(l).color);
      const im = this.add.image(x + 23, 18, `ff-p-${k}`).setScale(0.42);
      const tx = this.add.text(x + 23, 38, k === "WIFI" ? "802.11" : k === "V4" ? "IPv4" : k === "V6" ? "IPv6" : k, { fontFamily: FONT, fontSize: "9px", fontStyle: "900", color: "#ffffff" }).setOrigin(0.5).setResolution(2);
      this.hudBench.add([r, im, tx]);
    });
    /* On the bench itself. */
    const b = spot("B");
    seq.forEach((k, i) => {
      this.benchIcons.push(this.add.image(b.x, b.y - 52 + i * 15, `ff-p-${k}`).setScale(0.34).setDepth(2.2 + i / 100));
    });
  }

  /* ─────────────────────────── practice ─────────────────────────── */

  private startPractice() {
    this.practice = 0;
    this.orderStart = this.time.now;
    this.practiceArrow = this.add.text(0, 0, "▼", { fontFamily: FONT, fontSize: "26px", fontStyle: "900", color: "#ffe27a", stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5, 1).setDepth(25);
    this.tweens.add({ targets: this.practiceArrow, alpha: 0.4, yoyo: true, repeat: -1, duration: 400 });
    this.skipBtn = this.add.text(W - 22, MAP_H + 18, "Skip practice ▶", { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color: "#ffd23d", backgroundColor: "#1a2236", padding: { x: 8, y: 4 } })
      .setOrigin(1, 0).setDepth(45).setInteractive({ useHandCursor: true }).setResolution(2);
    this.skipBtn.on("pointerdown", () => this.endPractice());
    this.arrive({ t: "packet" }, 400);
    this.drawTicket();
    this.drawBench();
    this.hint();
  }

  private checkPractice() {
    const step = PRACTICE[this.practice];
    if (!step) return;
    /* Point at the nearest station of the step. */
    let best: { x: number; y: number } | null = null;
    let bd = Infinity;
    MAP.forEach((row, y) => [...row].forEach((c, x) => {
      if (!step.at.includes(c)) return;
      const d = Math.abs(x - this.pos.x) + Math.abs(y - this.pos.y);
      if (d < bd) {
        bd = d;
        best = at(x, y);
      }
    }));
    if (best) this.practiceArrow.setPosition((best as { x: number }).x, (best as { y: number }).y - 22).setVisible(true);
    const h = this.held;
    const parts = this.bench?.parts ?? [];
    const done = [
      () => h?.t === "part" && h.key === "ETH",
      () => this.bench?.shell === "ETH",
      () => parts.includes("TO"),
      () => parts.includes("FROM"),
      () => parts.includes("V4") || parts.includes("V6"),
      () => parts.includes("DATA"),
      () => h?.t === "frame",
      () => h?.t === "frame" && h.parts[h.parts.length - 1] === "FCS",
      () => false, // shipping moves it on
      () => h?.t === "inframe",
      () => h?.t === "inframe" && h.checked,
      () => h?.t !== "inframe",
      () => false,
][this.practice];
    if (done && done()) {
      if (this.practice === 11) {
        this.practice = 12;
        this.time.delayedCall(5200, () => this.endPractice());
      } else this.practice++;
      this.sfx("bounce");
      this.hint();
    }
  }

  private endPractice() {
    if (this.practice < 0) return;
    this.practice = -1;
    this.practiceArrow?.destroy();
    this.skipBtn?.destroy();
    this.held = null;
    this.belt = [];
    this.pendingPacket = false;
    this.showBelt();
    this.refreshHeld();
    this.flashBanner("ORDER 1: GRADED FROM HERE", 1600);
    this.say("Real orders now: the ticket shows each hop's link. Build what that link needs.", "#ffe27a", 4200);
    this.startOrder();
  }

  /* ─────────────────────────── orders ─────────────────────────── */

  /** Bumped when practice ends or an order starts, so late arrivals from before are dropped. */
  private epoch = 0;

  private startOrder() {
    this.epoch++;
    this.pendingPacket = false;
    this.hop = 0;
    this.bounces = 0;
    this.bench = null;
    this.tray = false;
    this.trayIcon?.setVisible(false);
    this.orderStart = this.time.now;
    this.arrive({ t: "packet" }, 600);
    this.drawTicket();
    this.drawBench();
    this.status();
  }

  private arrive(b: BeltItem, delay: number) {
    /* A packet stays out of the room until it's called in at the hatch. */
    if (b.t === "packet") {
      this.pendingPacket = true;
      return;
    }
    const epoch = this.epoch;
    this.time.delayedCall(delay, () => {
      if (epoch !== this.epoch) return;
      this.belt.push(b);
      this.showBelt();
      this.sfx("spotted");
    });
  }

  private showBelt() {
    const b = this.belt[0];
    if (!b) {
      this.beltIcon.setVisible(false);
      this.hatchLight.setVisible(false);
      return;
    }
    /* Nothing sits on the belt: the hatch's light says something is ready to call in. */
    const key = b.t === "packet" ? "ff-p-DATA" : `ff-f-${this.orders[this.o].links[b.hop - 1]}-1`;
    this.beltIcon.setTexture(key).setVisible(true);
    this.hatchLight.setVisible(true);
    if (b.t === "inframe") this.say(`A frame arrived at ${this.orders[this.o].path[b.hop].name}: call it in at the INBOUND hatch.`, "#ffe27a", 3200);
  }

  /* ─────────────────────────── loop ─────────────────────────── */

  update() {
    if (!this.cfg.seed || !this.keys || this.done) return;
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    const on = this.inputOn && this.ready;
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
    if (!this.moving && (dx || dy)) this.step(dx, dy);
    if (pressed && !this.moving) this.interact();

    this.heldIcon.setPosition(this.worker.x, this.worker.y - 30);
    const f = this.faced();
    const st = ch(f.x, f.y);
    if (st !== "." && st !== "#") {
      const p = at(f.x, f.y);
      this.focus.setPosition(p.x, p.y).setVisible(true);
    } else this.focus.setVisible(false);
    if (this.practice >= 0) this.checkPractice();
    else if (this.o < this.orders.length) {
      const left = 1 - (this.time.now - this.orderStart) / (LEVELS[this.difficulty].time * 1000);
      this.hudTimer.width = (LW - 24) * Math.max(0, left);
      this.hudTimer.setFillStyle(left > 0.5 ? 0x3ddc84 : left > 0.2 ? 0xffd23d : 0xff3d71);
    }
  }

  private faced() {
    const [dx, dy] = DIRS[this.dir];
    return { x: this.pos.x + dx, y: this.pos.y + dy };
  }

  private step(dx: number, dy: number) {
    this.dir = dy > 0 ? 0 : dy < 0 ? 1 : dx > 0 ? 2 : 3;
    this.setPose();
    const nx = this.pos.x + dx;
    const ny = this.pos.y + dy;
    if (ch(nx, ny) !== ".") return;
    this.pos = { x: nx, y: ny };
    this.moving = true;
    this.stepFrame ^= 1;
    this.setPose();
    const p = at(nx, ny);
    this.tweens.add({
      targets: this.worker, x: p.x, y: p.y - 10, duration: STEP_MS, onComplete: () => {
        this.moving = false;
      },
    });
  }

  private setPose() {
    const d = this.dir === 3 ? 2 : this.dir;
    this.worker.setFrame(`w${d}${this.stepFrame}`).setFlipX(this.dir === 3);
  }

  /* ─────────────────────────── stations ─────────────────────────── */

  private interact() {
    const f = this.faced();
    const st = ch(f.x, f.y);
    const ord = this.orders[this.o];
    if (!ord) return;
    const h = this.held;
    switch (st) {
      case "E":
      case "W":
      case "P": {
        const key = ({ E: "ETH", W: "WIFI", P: "PPP" } as const)[st];
        if (h) return this.say("Your hands are full.", "#ff9fb4", 1600);
        return this.take({ t: "part", key }, `${key === "WIFI" ? "802.11" : key === "ETH" ? "Ethernet" : "PPP"} frame shell`);
      }
      case "T":
      case "F": {
        if (h) return this.say("Your hands are full.", "#ff9fb4", 1600);
        const key = st === "T" ? "TO" : "FROM";
        const dev = ord.path[st === "T" ? this.hop + 1 : this.hop];
        const link = ord.links[this.hop];
        const addr = link === "PPP" ? (st === "T" ? "S0/0/1" : "S0/0/0") : dev.mac;
        return this.take({ t: "part", key, text: `${dev.name} · ${addr}` }, `${key} tag: ${dev.name} · ${addr}`);
      }
      case "4":
      case "6": {
        if (h) return this.say("Your hands are full.", "#ff9fb4", 1600);
        const key = st === "4" ? "V4" : "V6";
        return this.take({ t: "part", key }, `${key === "V4" ? "IPv4" : "IPv6"} type stamp`);
      }
      case "I": {
        if (h) return this.say("Your hands are full.", "#ff9fb4", 1600);
        const b = this.belt.shift() ?? (this.pendingPacket ? ({ t: "packet" } as BeltItem) : undefined);
        if (b?.t === "packet") this.pendingPacket = false;
        if (!b) return this.say("Nothing to call in yet.", "#8fa7c4", 1400);
        this.showBelt();
        if (b.t === "packet") return this.take({ t: "part", key: "DATA" }, `the ${ord.ip === "V4" ? "IPv4" : "IPv6"} packet`);
        return this.take({ t: "inframe", damaged: b.damaged, checked: false, hop: b.hop, graded: b.graded }, `the frame that arrived at ${ord.path[b.hop].name}`);
      }
      case "B":
        return this.useBench();
      case "#":
        return this.useCounter(f.x, f.y);
      case "C":
        return this.useCrc();
      case "X":
        return this.useStripper();
      case "D":
        return this.useBin();
      case "S":
        return this.ship();
    }
  }

  private take(item: Held, name: string) {
    this.held = item;
    this.sfx("bounce");
    this.say(`Picked up ${name}.`, "#e9fbff", 1800);
    this.refreshHeld();
  }

  /** Overcooked rule: any empty counter holds one thing. */
  private useCounter(x: number, y: number) {
    const key = `${x},${y}`;
    const here = this.counters.get(key);
    const h = this.held;
    if (h && !here) {
      const p = at(x, y);
      const img = this.add.image(p.x, p.y - 8, this.iconFor(h)).setScale(0.55).setDepth(2.5);
      this.counters.set(key, { item: h, img });
      this.held = null;
      this.sfx("reload");
    } else if (!h && here) {
      here.img.destroy();
      this.counters.delete(key);
      this.held = here.item;
      this.sfx("bounce");
    } else if (h && here) {
      return this.say("That counter is taken: use an empty one.", "#ff9fb4", 1600);
    } else return;
    this.refreshHeld();
  }

  private iconFor(h: Held) {
    if (h.t === "part") return `ff-p-${h.key}`;
    if (h.t === "frame") return `ff-f-${h.shell}-${h.parts[h.parts.length - 1] === "FCS" ? 1 : 0}`;
    const shell = this.orders[this.o].links[h.hop - 1];
    return `ff-f-${shell}-1${h.checked ? (h.damaged ? "bad" : "ok") : ""}`;
  }

  private useBench() {
    const h = this.held;
    if (!h) {
      if (!this.bench) return this.say("The bench is empty.", "#8fa7c4", 1400);
      this.held = { t: "frame", shell: this.bench.shell, parts: [...this.bench.parts] };
      this.bench = null;
      this.sfx("bounce");
      this.say("Picked up the frame.", "#e9fbff", 1400);
    } else if (h.t === "frame") {
      if (this.bench) return this.say("There's already a frame on the bench.", "#ff9fb4", 1600);
      this.bench = { shell: h.shell, parts: [...h.parts] };
      this.held = null;
      this.sfx("reload");
    } else if (h.t === "inframe") {
      return this.say("That frame is still wrapped for the last link. It can't be built on.", "#ff9fb4", 2400);
    } else if (h.key === "ETH" || h.key === "WIFI" || h.key === "PPP") {
      if (this.bench) return this.say("There's already a frame on the bench.", "#ff9fb4", 1600);
      this.bench = { shell: h.key, parts: [] };
      this.held = null;
      this.sfx("reload");
    } else {
      if (!this.bench) return this.say("Put a frame shell on the bench first.", "#ff9fb4", 1800);
      if (this.bench.parts.length >= 8) return this.say("The frame is full.", "#ff9fb4", 1400);
      this.bench.parts.push(h.key);
      this.held = null;
      this.sfx("reload");
      this.burst(spot("B").x, spot("B").y - 52 + this.bench.parts.length * 15, PART_COLOR[h.key][0]);
    }
    this.refreshHeld();
    this.drawBench();
  }

  private useCrc() {
    const h = this.held;
    const p = spot("C");
    if (!h || h.t === "part") return this.say("The CRC machine takes a frame: a new one to seal, or one that arrived to check.", "#8fa7c4", 2600);
    if (h.t === "frame") {
      h.parts.push("FCS");
      this.sfx("power");
      this.burst(p.x, p.y, "#ff8fb1");
      this.say("Sealed: the FCS is stamped on the end.", "#ffd0e0", 1800);
    } else {
      if (h.checked) return this.say("Already checked.", "#8fa7c4", 1400);
      h.checked = true;
      this.sfx(h.damaged ? "alarm" : "power");
      this.burst(p.x, p.y, h.damaged ? "#ff3d71" : "#3ddc84");
      this.say(h.damaged ? "CRC ✗  The FCS doesn't match." : "CRC ✓  The FCS matches.", h.damaged ? "#ff6b8e" : "#7dff9a", 2400);
    }
    this.refreshHeld();
  }

  private useStripper() {
    const h = this.held;
    if (!h && this.tray) {
      this.tray = false;
      this.trayIcon.setVisible(false);
      return this.take({ t: "part", key: "DATA" }, "the packet from the stripper's tray");
    }
    if (!h || h.t === "part") return this.say(this.tray ? "Your hands are full: the packet waits in the tray." : "The stripper takes the header and trailer off a frame.", "#8fa7c4", 2200);
    if (this.tray) return this.say("Take the packet out of the tray first.", "#ff9fb4", 1800);
    const p = spot("X");
    this.burst(p.x, p.y, "#ffd23d");
    this.sfx("eat");
    this.held = null;
    if (h.t === "inframe") {
      this.recv(h, `${h.checked ? "CHK." : ""}STRIP`);
      this.tray = true;
      this.say("Header and trailer off: the packet waits in the stripper's tray.", "#e9fbff", 2400);
    } else {
      this.tray = h.parts.includes("DATA");
      this.say(this.tray ? "Taken apart: the packet waits in the tray." : "Taken apart.", "#e9fbff", 1800);
    }
    this.trayIcon.setVisible(this.tray);
    this.refreshHeld();
  }

  private useBin() {
    const h = this.held;
    if (!h) return this.say("Nothing to throw away.", "#8fa7c4", 1200);
    this.held = null;
    this.sfx("break");
    this.burst(spot("D").x, spot("D").y, "#ff9fb4");
    if (h.t === "inframe") {
      this.recv(h, `${h.checked ? "CHK." : ""}BIN`);
      this.say("Binned. The sender will send it again.", "#ffd0a0", 2400);
      if (this.practice < 0) this.arrive({ t: "inframe", damaged: false, hop: h.hop, graded: true }, 2200);
    } else if ((h.t === "part" && h.key === "DATA") || (h.t === "frame" && h.parts.includes("DATA"))) {
      this.say("The packet went in the bin: it's sent again: call it in at the inbound hatch.", "#ffd0a0", 2400);
      this.arrive({ t: "packet" }, 1800);
    }
    this.refreshHeld();
  }

  private ship() {
    const h = this.held;
    const ord = this.orders[this.o];
    if (!h || h.t !== "frame") return this.say(h?.t === "inframe" ? "That frame already crossed its link." : "Ship a frame built on the workbench.", "#8fa7c4", 2000);
    if (!h.parts.includes("DATA")) return this.say("The frame has no packet in it yet.", "#ff9fb4", 1800);
    if (this.practice >= 0) {
      this.held = null;
      this.refreshHeld();
      this.sfx("power");
      this.burst(spot("S").x, spot("S").y, "#7dff9a");
      this.say("Practice frame shipped. (Practice takes any frame; real orders don't.)", "#7dff9a", 3000);
      if (this.practice === 8) {
        this.practice = 9;
        this.arrive({ t: "inframe", damaged: false, hop: 1, graded: false }, 1600);
      }
      this.hint();
      return;
    }
    const value = [h.shell, ...h.parts].join(".");
    const it = this.items.find((i) => i.order === this.o && i.hop === this.hop && i.kind === "frame")!;
    const first = !this.calls.has(it.k);
    if (first) this.grade(it, value);
    this.held = null;
    this.refreshHeld();
    const ok = rightFrames(ord.links[this.hop], ord.ip).includes(value);
    const p = spot("S");
    if (!ok && this.bounces < 2) {
      this.bounces++;
      this.sfx("hurt");
      this.cameras.main.shake(140, 0.004);
      this.say("✗ REJECTED at the far end. Rebuild it: the packet is back at the inbound hatch.", "#ff6b8e", 3200);
      this.arrive({ t: "packet" }, 1500);
      return;
    }
    this.sfx(ok ? "power" : "hurt");
    if (ok) {
      this.score += 100;
      this.burst(p.x, p.y, "#7dff9a");
      this.say(`✓ Shipped over the ${LINK_INFO[ord.links[this.hop]].name}.`, "#7dff9a", 2000);
    } else this.say("✗ It went through, but not right.", "#ff6b8e", 2400);
    this.bounces = 0;
    if (this.hop < ord.links.length - 1) {
      this.hop++;
      this.drawTicket();
      this.arrive({ t: "inframe", damaged: ord.damaged[this.hop], hop: this.hop, graded: true }, 2000);
    } else {
      const inTime = this.time.now - this.orderStart <= LEVELS[this.difficulty].time * 1000;
      if (inTime) this.score += 200;
      this.flashBanner(inTime ? "DELIVERED ★" : "DELIVERED", 1400);
      this.o++;
      this.time.delayedCall(1800, () => (this.o >= this.orders.length ? this.finish() : this.startOrder()));
    }
    this.status();
  }

  /** The first handling of an arriving frame is graded. */
  private recv(h: Extract<Held, { t: "inframe" }>, value: string) {
    if (!h.graded) return;
    const it = this.items.find((i) => i.order === this.o && i.hop === h.hop && i.kind === "recv");
    if (it && !this.calls.has(it.k)) this.grade(it, value);
  }

  private grade(it: Item, value: string) {
    this.calls.set(it.k, value);
    this.log(`${it.k}:${value}`);
    if (!isRight(this.orders, it, value)) this.review.push(this.reviewItem(it, value));
    else if (it.kind === "recv") this.score += 100;
    this.status();
  }

  private reviewItem(it: Item, value: string): ReviewItem {
    const ord = this.orders[it.order];
    if (it.kind === "recv") {
      return {
        title: `Order ${it.order + 1} · the frame arriving at ${ord.path[it.hop].name}${ord.damaged[it.hop] ? " (it was damaged)" : ""}`,
        yours: describe(value, "recv"),
        right: describe(rightRecv(ord.damaged[it.hop]), "recv"),
        why: lesson(ord, it, value),
      };
    }
    const link = ord.links[it.hop];
    return {
      title: `Order ${it.order + 1} · ${ord.path[it.hop].name} → ${ord.path[it.hop + 1].name} over ${LINK_INFO[link].media} (${ord.ip === "V4" ? "IPv4" : "IPv6"} packet)`,
      yours: describe(value, "frame"),
      right: describe(rightFrames(link, ord.ip)[0], "frame"),
      why: lesson(ord, it, value),
    };
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    this.belt = [];
    this.pendingPacket = false;
    this.showBelt();
    this.hudPath.forEach((o) => o.destroy());
    this.hudOrder.setText("ALL ORDERS DELIVERED");
    this.hudNow.setText("");
    this.flashBanner("SHIFT OVER", 2000);
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.time.delayedCall(2400, () => showReview(this, this.bridge, this.review, this.items.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── bits ─────────────────────────── */

  private refreshHeld() {
    const h = this.held;
    if (!h) {
      this.heldIcon.setVisible(false);
      this.hudHands.setText("Hands: empty");
    } else if (h.t === "part") {
      this.heldIcon.setTexture(`ff-p-${h.key}`).setVisible(true);
      const names: Record<string, string> = { ETH: "Ethernet frame shell", WIFI: "802.11 frame shell", PPP: "PPP frame shell", V4: "IPv4 type stamp", V6: "IPv6 type stamp", DATA: "the packet" };
      this.hudHands.setText(`Hands: ${h.text ? `${h.key} tag (${h.text})` : names[h.key] ?? h.key}`);
    } else if (h.t === "frame") {
      const sealed = h.parts[h.parts.length - 1] === "FCS";
      this.heldIcon.setTexture(`ff-f-${h.shell}-${sealed ? 1 : 0}`).setVisible(true);
      this.hudHands.setText(`Hands: your ${h.shell === "WIFI" ? "802.11" : h.shell === "ETH" ? "Ethernet" : "PPP"} frame (${h.parts.length} pieces)`);
    } else {
      const shell = this.orders[this.o].links[h.hop - 1];
      this.heldIcon.setTexture(`ff-f-${shell}-1${h.checked ? (h.damaged ? "bad" : "ok") : ""}`).setVisible(true);
      this.hudHands.setText(`Hands: the frame that arrived at ${this.orders[this.o].path[h.hop].name}${h.checked ? (h.damaged ? " · CRC ✗" : " · CRC ✓") : ""}`);
    }
    this.hint();
  }

  private hint() {
    if (this.o >= this.orders.length) return;
    const inPractice = this.practice >= 0;
    /* Practice: the text gets the whole panel (no route, no timer). */
    this.hudNow.setY(MAP_H + (inPractice ? 44 : 118)).setFontSize(inPractice ? 13 : 12);
    this.hudTimer.setVisible(!inPractice);
    this.hudTimerBack.setVisible(!inPractice);
    this.hudScore.setVisible(!inPractice);
    if (inPractice) {
      this.hudNow.setText(PRACTICE[this.practice]?.text ?? "");
      this.hudHint.setText("▶ Follow the yellow arrow. Practice isn't graded.");
      return;
    }
    const ord = this.orders[this.o];
    this.hudNow.setText(`Now: the frame for ${ord.path[this.hop].name} → ${ord.path[this.hop + 1].name} over ${LINK_INFO[ord.links[this.hop]].media}.`);
    let s = "▶ Build it on the workbench, seal it at the CRC machine, ship it at the SHIP hatch (right wall).";
    if (!this.held && !this.bench && this.belt.length) s = "▶ Something is ready at the INBOUND hatch (left wall).";
    else if (this.tray && !this.held) s = "▶ The packet is waiting in the stripper's tray: wrap it in the next link's frame.";
    else if (this.held?.t === "inframe") s = "▶ Deal with the arrived frame: the CRC machine, the stripper and the bin are along the bottom.";
    this.hudHint.setText(s);
  }

  private status() {
    let right = 0;
    for (const [k, v] of this.calls) {
      const it = this.items[k];
      if (it && isRight(this.orders, it, v)) right++;
    }
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.calls.size / Math.max(1, this.items.length)), label: `Order ${Math.min(this.o + 1, this.orders.length)}/${this.orders.length}` });
    this.hudScore?.setText(`SCORE ${this.score}`);
    this.hint();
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

  private burst(x: number, y: number, color: string) {
    const tint = Phaser.Display.Color.HexStringToColor(color).color;
    for (let i = 0; i < 10; i++) {
      const p = this.add.image(x, y, "ff-px").setTint(tint).setDepth(20).setBlendMode(Phaser.BlendModes.ADD).setScale(1.3);
      const a = Math.random() * Math.PI * 2;
      const d = 14 + Math.random() * 26;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, duration: 360, onComplete: () => p.destroy() });
    }
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
