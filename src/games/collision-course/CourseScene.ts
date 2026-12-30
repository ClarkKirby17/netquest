import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  describe, isDifficulty, isRight, lesson, LINE_INFO, makeItems, makeOrders, readLog, rightSend, rightTrains,
  type Difficulty, type Item, type Line, type Order,
} from "@/lib/skill/collision-course";
import { ART_SCALE, FLOOR_Y, H, makeArt, paintLevel, PART_LABEL, PARTS, W } from "./art";
import { canvasTexture } from "../core/art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice, type Rect } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   COLLISION COURSE (Module 7: Data Link Layer), top-down stealth,
   single player

   You are the frame. Arrows / WASD move; E (or Space) uses the wardrobe
   in a room to put on the frame for the next link; R requests to send
   at a wireless hall. Hub corridors are shared: go when the line
   activity lamp says CLEAR, or it's a collision (jam signal, thrown
   back, random backoff). Wireless halls: request to send, go on the
   clear to send, or the access point catches you. Switch hallways and
   the serial WAN bridge are full duplex: just run. Dodge the noise
   sparks: a hit frame fails the FCS check at the next device. Guards
   send a wrong frame back. Graded on the first frame onto each link
   and how each shared link was entered; the review explains the rest.
   ══════════════════════════════════════════════════════════════ */

const FONT = "Inter, sans-serif";
const SPEED = 215;
const R = 13;
const ROOM_W = 150;
const ROOM_TOP = 118;
const ROOM_H = 560;
const ENGINES = ["ETH", "WIFI", "PPP"];

type Seg = { line: Line; a: number; b: number; walk: Rect };
type Npc = { img: Phaser.GameObjects.Image; path: { x: number; y: number }[]; i: number; speed: number; seg: number };
type Spark = { img: Phaser.GameObjects.Image; seg: number; x: number; y0: number; y1: number; t: number; speed: number };

export class CourseScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private difficulty: Difficulty = "easy";
  private orders: Order[] = [];
  private items: Item[] = [];
  private calls = new Map<number, string>();
  private review: ReviewItem[] = [];
  private o = 0;
  private hop = 0;
  private finished = false;

  /* The level. */
  private level: Phaser.GameObjects.GameObject[] = [];
  private rooms: Rect[] = [];
  private segs: Seg[] = [];
  private wardrobes: { x: number; y: number }[] = [];
  private npcs: Npc[] = [];
  private sparks: Spark[] = [];
  private nextNpc = 0;
  private air = false;
  private nextAir = 0;
  private lamp!: Phaser.GameObjects.Arc;
  private lampText!: Phaser.GameObjects.Text;
  private apImg: Phaser.GameObjects.Image | null = null;
  private cone!: Phaser.GameObjects.Graphics;

  /* The frame (you). */
  private me!: Phaser.GameObjects.Image;
  private frame: string[] = [];
  private cargo = true;
  private tail: Phaser.GameObjects.Image[] = [];
  private trail: { x: number; y: number }[] = [];
  private corrupt = false;
  private stunUntil = 0;
  private stunText: Phaser.GameObjects.Text | null = null;
  private inLink = false;
  private rts = false;
  private ctsAt = 0;
  private ctsUntil = 0;
  private bounces = 0;
  private moving = false;
  private levelN = 0;
  private coneMask: Phaser.GameObjects.Graphics | null = null;
  private nextDust = 0;
  private prevUse = false;
  private prevR = false;

  /* Wardrobe panel. */
  private panel: Phaser.GameObjects.Container | null = null;
  private panelCars: Phaser.GameObjects.Image[] = [];

  private ticket!: Phaser.GameObjects.Text;
  private ticketSub!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private rtsBtn!: Phaser.GameObjects.Text;

  /* Practice (never graded or logged). */
  private practice: Practice | null = null;
  private pOrder: Order | null = null;
  private pDelivered = false;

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
    while (this.o < this.orders.length && this.items.filter((i) => i.order === this.o).every((i) => this.calls.has(i.k))) this.o++;

    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,E,SPACE,R,ESC,BACKSPACE") as Record<string, Phaser.Input.Keyboard.Key>;
        this.cone = this.add.graphics().setDepth(4);
    this.buildHud();
    this.me = this.add.image(0, 0, "cc-me-NONE").setScale(ART_SCALE * 1.15).setDepth(10);
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    if (this.o >= this.orders.length) this.finish();
    else if (this.calls.size === 0) this.startPractice();
    else this.startOrder();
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

  private ord(): Order {
    return this.pOrder ?? this.orders[this.o];
  }

  /* ─────────────────────────── the HUD ─────────────────────────── */

  private buildHud() {
    const g = this.add.graphics().setDepth(50);
    g.fillStyle(0x070b18, 0.96).fillRoundedRect(10, 26, W - 20, 72, 12).lineStyle(2, 0xffd23d, 0.5).strokeRoundedRect(10, 26, W - 20, 72, 12);
    g.fillStyle(0x070b18, 0.96).fillRoundedRect(10, 690, W - 20, 62, 12).lineStyle(2, 0x2fd6ff, 0.4).strokeRoundedRect(10, 690, W - 20, 62, 12);
    this.ticket = this.add.text(26, 33, "", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#ffd23d" }).setDepth(51).setResolution(2);
    this.ticketSub = this.add.text(26, 62, "", { fontFamily: FONT, fontSize: "14px", fontStyle: "700", color: "#e9fbff", wordWrap: { width: W - 60 } }).setDepth(51).setResolution(2);
    this.hint = this.add.text(30, 710, "", { fontFamily: FONT, fontSize: "15px", fontStyle: "800", color: "#bff6ff", wordWrap: { width: 980 } }).setDepth(51).setResolution(2);
    this.rtsBtn = this.add.text(W - 30, 705, "Request to send (R)", { fontFamily: FONT, fontSize: "15px", fontStyle: "900", color: "#04060c", backgroundColor: "#2fe0c8", padding: { x: 12, y: 8 } })
      .setOrigin(1, 0).setDepth(51).setResolution(2).setInteractive({ useHandCursor: true });
    this.rtsBtn.on("pointerdown", () => this.requestToSend());
    this.feed = this.add.text(W / 2, 118, "", { fontFamily: FONT, fontSize: "20px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 6, align: "center", wordWrap: { width: 980 } })
      .setOrigin(0.5, 0).setDepth(9500).setResolution(2).setAlpha(0);
  }

  private ticketText() {
    const o = this.ord();
    const head = this.pOrder ? "PRACTICE (not graded)" : `ORDER ${this.o + 1}/${this.orders.length}`;
    this.ticket.setText(`${head} · link ${this.hop + 1} of ${o.lines.length}${this.hop === o.lines.length - 1 ? " (last)" : ""} · ${o.ip === "V4" ? "IPv4" : "IPv6"} packet · ${o.path.map((p) => p.name).join(" → ")}`);
    const line = o.lines[this.hop];
    this.ticketSub.setText(`Next link: ${LINE_INFO[line].name}, ${LINE_INFO[line].topo}.`);
    this.rtsBtn.setVisible(line === "WIFI");
  }

  /* ─────────────────────────── the level ─────────────────────────── */

  private startOrder() {
    this.closePanel();
    this.level.forEach((x) => x.destroy());
    this.level = [];
    this.events.emit("cc-level-gone");
    this.npcs.forEach((n) => n.img.destroy());
    this.npcs = [];
    this.sparks.forEach((s) => s.img.destroy());
    this.sparks = [];
    this.hop = 0;
    this.frame = [];
    this.cargo = true;
    this.corrupt = false;
    this.bounces = 0;
    this.buildLevel();
    const r = this.rooms[0];
    this.me.setPosition(r.x + 70, FLOOR_Y + 20);
    this.trail = [];
    this.drawTail();
    this.ticketText();
    this.status();
  }

  private buildLevel() {
    const o = this.ord();
    const n = o.lines.length;
    const segW = (W - 40 - (n + 1) * ROOM_W) / n;
    this.rooms = [];
    this.segs = [];
    this.wardrobes = [];
    let x = 20;
    for (let i = 0; i <= n; i++) {
      this.rooms.push({ x, y: ROOM_TOP, w: ROOM_W, h: ROOM_H });
      x += ROOM_W;
      if (i < n) {
        const line = o.lines[i];
        const a = x;
        const b = x + segW;
        const walk =
          line === "HUB" ? { x: a - 4, y: FLOOR_Y - 40, w: b - a + 8, h: 80 }
          : line === "WIFI" ? { x: a - 4, y: ROOM_TOP + 14, w: b - a + 8, h: ROOM_H - 28 }
          : line === "SWITCH" ? { x: a - 4, y: FLOOR_Y - 60, w: b - a + 8, h: 56 }
          : { x: a - 4, y: FLOOR_Y - 28, w: b - a + 8, h: 52 };
        this.segs.push({ line, a, b, walk });
        x = b;
      }
    }
    /* The painted level (one texture per order). */
    const key = `cc-level-${this.levelN++}`;
    canvasTexture(this, key, W * 2, H * 2, (c) =>
      paintLevel(c, {
        rooms: this.rooms.map((r, i) => ({ ...r, kind: i === 0 ? "start" : i === this.rooms.length - 1 ? "dest" : "router" })),
        segs: this.segs,
        top: ROOM_TOP,
        bottom: ROOM_TOP + ROOM_H,
        floorY: FLOOR_Y,
      }),
    );
    const bg = this.add.image(0, 0, key).setOrigin(0).setScale(ART_SCALE).setDepth(0);
    this.level.push(bg);
    this.events.once("cc-level-gone", () => this.textures.exists(key) && this.textures.remove(key));
    this.segs.forEach((s) => this.drawSeg(s));
    /* The access points' light stays inside their halls. */
    this.coneMask?.destroy();
    this.coneMask = this.make.graphics({}, false);
    for (const s of this.segs) if (s.line === "WIFI") this.coneMask.fillStyle(0xffffff).fillRect(s.a, ROOM_TOP, s.b - s.a, ROOM_H);
    this.cone.setMask(this.coneMask.createGeometryMask());
    this.rooms.forEach((r, i) => {
      const dev = o.path[i];
      const isRouter = i > 0 && i < this.rooms.length - 1;
      const img = this.add.image(r.x + r.w / 2, r.y + 44, isRouter ? "cc-router" : "cc-pc").setScale(ART_SCALE * 1.1).setDepth(3);
      const name = this.add.text(r.x + r.w / 2, r.y + 92, dev.name, { fontFamily: FONT, fontSize: "14px", fontStyle: "900", color: i === this.rooms.length - 1 ? "#7dff9a" : "#ffffff", stroke: "#04060c", strokeThickness: 5 })
        .setOrigin(0.5).setDepth(3).setResolution(2);
      this.level.push(img, name);
      if (i < this.rooms.length - 1) {
        const wx = r.x + 40;
        const wy = r.y + r.h - 62;
        this.wardrobes.push({ x: wx, y: wy });
        const wd = this.add.image(wx, wy, "cc-wardrobe").setScale(ART_SCALE * 1.15).setDepth(3);
        const wl = this.add.text(wx, wy + 36, "WARDROBE (E)", { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: "#e4d4ff", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(3).setResolution(2);
        this.tweens.add({ targets: wd, scale: ART_SCALE * 1.22, yoyo: true, repeat: -1, duration: 900, ease: "Sine.InOut" });
        this.level.push(wd, wl);
      } else this.wardrobes.push({ x: -999, y: -999 });
    });
    /* Line activity lamp at the next link's door (moved each hop). */
    this.lamp = this.add.circle(0, 0, 9, 0x3ddc84).setStrokeStyle(3, 0x04060c).setDepth(6);
    this.lampText = this.add.text(0, 0, "", { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0, 0.5).setDepth(6).setResolution(2);
    this.level.push(this.lamp, this.lampText);
    /* Noise sparks (not in the first order on easy). */
    const sparkCount = this.pOrder ? 0 : this.difficulty === "easy" ? (this.o === 0 ? 0 : 1) : this.difficulty === "medium" ? 2 : 3;
    const spots = this.segs.map((s, i) => i).filter((i) => this.segs[i].line !== "WIFI");
    for (let k = 0; k < sparkCount && spots.length; k++) {
      const si = spots[k % spots.length];
      const s = this.segs[si];
      const x = s.a + (s.b - s.a) * (0.3 + 0.4 * ((k * 0.37) % 1));
      const img = this.add.image(x, s.walk.y, "cc-spark").setScale(ART_SCALE).setDepth(9);
      this.sparks.push({ img, seg: si, x, y0: s.walk.y + 6, y1: s.walk.y + s.walk.h - 6, t: k, speed: 1.4 + 0.3 * k });
    }
  }

  private drawSeg(s: Seg) {
    const mid = (s.a + s.b) / 2;
    const { walk } = s;
    const tag = (y: number, text: string, color: string) =>
      this.add.text(mid, y, text, { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 5, align: "center" }).setOrigin(0.5).setDepth(3).setResolution(2);
    if (s.line === "HUB") {
      const hub = this.add.image(mid, walk.y - 2, "cc-hub").setScale(ART_SCALE * 1.1).setDepth(3);
      this.level.push(hub, tag(walk.y + walk.h + 26, "HUB CORRIDOR · shared · half duplex", "#e0e0ec"));
    } else if (s.line === "WIFI") {
      this.apImg = this.add.image(mid, ROOM_TOP + 30, "cc-ap").setScale(ART_SCALE * 1.1).setDepth(6);
      this.tweens.add({ targets: this.apImg, scale: ART_SCALE * 1.2, yoyo: true, repeat: -1, duration: 700 });
      this.level.push(this.apImg, tag(walk.y + walk.h - 10, "WIRELESS HALL · half duplex", "#9ff6ea"));
    } else if (s.line === "SWITCH") {
      const sw = this.add.image(mid, walk.y - 20, "cc-switch").setScale(ART_SCALE * 1.1).setDepth(3);
      this.level.push(sw, tag(walk.y + 140, "SWITCH AISLE · your own lane each way · full duplex", "#9fd0ff"));
    } else {
      this.level.push(tag(walk.y - 22, "SERIAL WAN BRIDGE · point-to-point (PPP) · full duplex", "#ffd09a"));
    }
  }

  /* ─────────────────────────── the frame ─────────────────────────── */

  private drawTail() {
    this.tail.forEach((t) => t.destroy());
    const parts = this.frame.filter((k) => !ENGINES.includes(k));
    this.tail = parts.map((k) => this.add.image(this.me.x, this.me.y, `cc-car-${k}`).setScale(0.62).setDepth(9));
    const eng = this.frame.find((k) => ENGINES.includes(k)) ?? "NONE";
    this.me.setTexture(`cc-me-${eng}`);
    this.tail.forEach((t) => this.corrupt && t.setTint(0xff7a8a));
  }

  private openPanel() {
    if (this.panel || this.inLink) return;
    const x0 = W / 2 - 430;
    const y0 = 470;
    const bg = this.add.rectangle(0, 0, 860, 200, 0x0b0f1e, 0.97).setOrigin(0).setStrokeStyle(3, 0xc9a2ff, 0.9);
    const title = this.add.text(16, 10, `WARDROBE · build the frame for the ${LINE_INFO[this.ord().lines[this.hop]].name}`, { fontFamily: FONT, fontSize: "15px", fontStyle: "900", color: "#d9c4ff" }).setResolution(2);
    const parts: Phaser.GameObjects.GameObject[] = [bg, title];
    PARTS.forEach((k, i) => {
      const bx = 16 + i * 92;
      const b = this.add.image(bx + 40, 120, `cc-car-${k}`).setScale(0.9).setInteractive({ useHandCursor: true });
      b.on("pointerdown", () => this.addPart(k));
      parts.push(b, this.add.text(bx + 40, 150, PART_LABEL[k] === "PACKET" ? "the packet" : PART_LABEL[k], { fontFamily: FONT, fontSize: "11px", fontStyle: "800", color: "#c8d6f0" }).setOrigin(0.5).setResolution(2));
    });
    const undo = this.add.text(16, 168, "↶ Remove last", { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#04060c", backgroundColor: "#c8d6f0", padding: { x: 8, y: 4 } }).setResolution(2).setInteractive({ useHandCursor: true });
    undo.on("pointerdown", () => this.removePart());
    const done = this.add.text(844, 168, "Done (E) ✓", { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#04060c", backgroundColor: "#7dff9a", padding: { x: 10, y: 4 } }).setOrigin(1, 0).setResolution(2).setInteractive({ useHandCursor: true });
    done.on("pointerdown", () => this.closePanel());
    parts.push(undo, done);
    this.panel = this.add.container(x0, y0, parts).setDepth(70);
    this.refreshPanel();
    this.sfx("power");
  }

  private refreshPanel() {
    if (!this.panel) return;
    this.panelCars.forEach((c) => c.destroy());
    this.panelCars = this.frame.map((k, i) => this.add.image(26 + i * 64, 58, `cc-car-${k}`).setScale(0.72).setOrigin(0, 0.5));
    this.panel.add(this.panelCars);
    if (!this.frame.length) {
      const t = this.add.text(26, 58, "Your frame: nothing yet. Click the pieces in order, first piece first.", { fontFamily: FONT, fontSize: "13px", fontStyle: "700", color: "#8fa7c4" }).setOrigin(0, 0.5).setResolution(2);
      this.panelCars.push(t as unknown as Phaser.GameObjects.Image);
      this.panel.add(t);
    }
  }

  private closePanel() {
    if (this.panel && this.practice?.active && (this.practice.step === 1 || this.practice.step === 3)) {
      const want = this.practice.step === 1 ? "ETH" : "WIFI";
      const missing =
        this.frame[0] !== want ? `start with the ${want === "ETH" ? "Ethernet" : "802.11"} header`
        : !this.frame.includes("DATA") ? "add the packet"
        : this.frame[this.frame.length - 1] !== "FCS" ? "end with the FCS trailer"
        : "";
      if (missing) this.say(`Not finished yet: ${missing}. Go back to the wardrobe (E).`, "#ffb4c4", 3000);
    }
    this.panel?.destroy();
    this.panel = null;
    this.panelCars = [];
  }

  private addPart(k: string) {
    if (ENGINES.includes(k) && this.frame.length) return this.say("The protocol header starts the frame: remove the pieces to change it.", "#ffb4c4", 2000);
    if (!ENGINES.includes(k) && !this.frame.length) return this.say("Start with the link's protocol header (Ethernet, 802.11 or PPP).", "#ffb4c4", 2000);
    if (k === "DATA") {
      if (!this.cargo) return this.say("The packet is already in the frame.", "#ffb4c4", 1600);
      this.cargo = false;
    }
    if (this.frame.length >= 8) return;
    this.frame.push(k);
    this.corrupt = false;
    this.sfx("reload");
    this.drawTail();
    this.refreshPanel();
  }

  private removePart() {
    const k = this.frame.pop();
    if (!k) return;
    if (k === "DATA") this.cargo = true;
    this.sfx("bounce");
    this.drawTail();
    this.refreshPanel();
  }

  /* ─────────────────────────── links ─────────────────────────── */

  private requestToSend() {
    if (!this.ready || !this.inputOn || this.finished) return;
    const line = this.ord().lines[this.hop];
    if (line !== "WIFI") return this.say("Request to send is for the wireless hall.", "#c8d6f0", 1600);
    if (this.inLink) return;
    if (this.rts || this.ctsUntil > this.time.now) return;
    this.rts = true;
    this.ctsAt = 0;
    this.sfx("spotted");
    this.say("RTS sent: waiting for the access point…", "#9ff6ea", 1600);
  }

  /** The player just stepped onto link `hop`. */
  private enterLink() {
    const o = this.ord();
    const line = o.lines[this.hop];
    const value = this.frame.join(".");
    const half = LINE_INFO[line].duplex === "half";
    const send = line === "HUB" ? (this.linkBusy() ? "BUSY" : "CLEAR") : line === "WIFI" ? (this.ctsUntil > this.time.now ? "CTS" : "NOCTS") : "";
    if (!this.pOrder) {
      const fi = this.items.find((i) => i.order === this.o && i.hop === this.hop && i.kind === "frame")!;
      if (!this.calls.has(fi.k)) this.grade(fi, value);
      if (half) {
        const si = this.items.find((i) => i.order === this.o && i.hop === this.hop && i.kind === "send")!;
        if (!this.calls.has(si.k)) this.grade(si, send);
      }
    }
    if (half && send !== rightSend(line)) {
      if (line === "HUB") this.collide();
      else this.caught();
      return false;
    }
    this.inLink = true;
    return true;
  }

  private collide() {
    this.sfx("explode");
    this.cameras.main.shake(260, 0.01);
    this.cameras.main.flash(160, 255, 80, 80);
    const s = this.segs[this.hop];
    for (let i = 0; i < 16; i++) {
      const p = this.add.image(this.me.x, this.me.y, "cc-px").setTint(i % 2 ? 0xff6b8e : 0xffd23d).setScale(2.2).setDepth(20);
      this.tweens.add({ targets: p, x: this.me.x + Phaser.Math.Between(-70, 70), y: this.me.y + Phaser.Math.Between(-60, 60), alpha: 0, duration: 520, onComplete: () => p.destroy() });
    }
    const jam = this.add.text(s.a + 40, FLOOR_Y - 60, "JAM SIGNAL", { fontFamily: FONT, fontSize: "18px", fontStyle: "900", color: "#ff6b8e", stroke: "#04060c", strokeThickness: 6 }).setOrigin(0.5).setDepth(20).setResolution(2);
    this.tweens.add({ targets: jam, alpha: 0, y: FLOOR_Y - 90, delay: 700, duration: 500, onComplete: () => jam.destroy() });
    const backoff = 1.2 + Math.random() * 1.8;
    this.knockBack(backoff, `💥 COLLISION! Someone else was on the shared line. Backoff ${backoff.toFixed(1)} s…`);
  }

  private caught() {
    this.sfx("alarm");
    this.cameras.main.flash(200, 255, 60, 60);
    this.knockBack(1.5, "🚨 Caught! You went into the wireless hall without a clear to send.");
  }

  private knockBack(seconds: number, msg: string) {
    const r = this.rooms[this.hop];
    this.me.setPosition(r.x + r.w - 40, FLOOR_Y);
    this.trail = [];
    this.inLink = false;
    this.stunUntil = this.time.now + seconds * 1000;
    this.say(msg, "#ff8fa6", 2800);
  }

  private linkBusy() {
    return this.npcs.some((n) => n.seg === this.hop);
  }

  /** The player reached the next device's door. */
  private arrive() {
    const o = this.ord();
    const line = o.lines[this.hop];
    const value = this.frame.join(".");
    this.inLink = false;
    if (this.corrupt) {
      this.sfx("break");
      this.corrupt = false;
      this.drawTail();
      this.knockBack(0.6, "✗ FCS check failed: noise hit your frame on the way. It's discarded; the sender sends it again.");
      return;
    }
    if (!rightTrains(line, o.ip).includes(value) && this.bounces < 2) {
      this.bounces++;
      this.sfx("hurt");
      this.knockBack(0.6, this.pOrder ? "✗ The guard rejected the frame: it isn't right for this link. Fix it at the wardrobe." : "✗ REJECTED by the guard. Back to the wardrobe.");
      return;
    }
    this.bounces = 0;
    if (this.hop >= o.lines.length - 1) {
      this.sfx("power");
      this.say(`✓ Delivered to ${o.path[o.path.length - 1].name}!`, "#7dff9a", 2200);
      this.moving = true;
      if (this.pOrder) {
        this.pDelivered = true;
        return;
      }
      this.o++;
      this.status();
      this.time.delayedCall(2000, () => {
        this.moving = false;
        if (this.o >= this.orders.length) this.finish();
        else this.startOrder();
      });
      return;
    }
    /* A router: the old frame is stripped, the packet stays. */
    this.hop++;
    const fly = this.tail.slice();
    this.tail = [];
    for (const t of fly) {
      if (t.texture.key === "cc-car-DATA") {
        t.destroy();
        continue;
      }
      this.tweens.add({ targets: t, y: t.y - 60, alpha: 0, angle: Phaser.Math.Between(-60, 60), duration: 500, onComplete: () => t.destroy() });
    }
    this.frame = [];
    this.cargo = true;
    this.drawTail();
    this.sfx("eat");
    this.say(`${o.path[this.hop].name} stripped the old frame and kept the packet. Build a new frame for the next link.`, "#ffe27a", 3000);
    this.ticketText();
    this.status();
  }

  /* ─────────────────────────── grading ─────────────────────────── */

  private grade(it: Item, value: string) {
    this.calls.set(it.k, value);
    this.log(`${it.k}:${value}`);
    if (!isRight(this.orders, it, value)) this.review.push(this.reviewItem(it, value));
    this.status();
  }

  private reviewItem(it: Item, value: string): ReviewItem {
    const o = this.orders[it.order];
    const line = o.lines[it.hop];
    const right = it.kind === "frame" ? describe(rightTrains(line, o.ip)[0], "frame") : describe(rightSend(line), "send");
    return {
      title: `Order ${it.order + 1}, ${LINE_INFO[line].name}: ${it.kind === "frame" ? "the frame" : "going in"} (${o.ip === "V4" ? "IPv4" : "IPv6"})`,
      yours: describe(value, it.kind),
      right,
      why: lesson(o, it, value),
    };
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.closePanel();
    this.ticket.setText("ALL ORDERS DELIVERED");
    this.ticketSub.setText("");
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.time.delayedCall(1400, () => showReview(this, this.bridge, this.review, this.items.length, () => this.bridge.emit("complete", undefined)));
  }

  private status() {
    let right = 0;
    for (const [k, v] of this.calls) if (this.items[k] && isRight(this.orders, this.items[k], v)) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    const o = this.orders[this.o];
    this.bridge.emit("progress", {
      value: Math.min(1, this.calls.size / Math.max(1, this.items.length)),
      label: `Order ${Math.min(this.o + 1, this.orders.length)}/${this.orders.length}${o ? ` · link ${this.hop + 1}/${o.lines.length}` : ""}`,
    });
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    this.pOrder = {
      path: [{ name: "Trainee PC", mac: "00-1A-2B-3C-4D-5E" }, { name: "R1", mac: "00-60-2F-11-22-33" }, { name: "Lab Printer", mac: "00-0C-29-AA-BB-CC" }],
      lines: ["HUB", "WIFI"], ip: "V4", damaged: [false, false],
    };
    this.startOrder();
    const ward = (i: number) => () => ({ x: this.wardrobes[i].x - 34, y: this.wardrobes[i].y - 36, w: 68, h: 82 });
    const panel = () => ({ x: W / 2 - 430, y: 470, w: 860, h: 200 });
    const door = (i: number) => () => {
      const s = this.segs[i];
      return { x: s.a - 60, y: s.walk.y - 40, w: 130, h: s.walk.h + 70 };
    };
    const ready = (eng: string) => this.frame[0] === eng && this.frame.includes("DATA") && this.frame[this.frame.length - 1] === "FCS";
    this.practice = new Practice(this, [
      { text: "You are the frame (the little bot): you carry a packet from the Trainee PC to the Lab Printer, one link at a time. Walk (arrows / WASD) to the wardrobe and press E.", focus: ward(0), done: () => Boolean(this.panel) || this.hop > 0 },
      { text: "At the wardrobe, dress for the first link, an Ethernet hub: click the Ethernet header first, then TO (destination MAC), FROM (source MAC), IPv4 (the type), the packet, and the FCS trailer last. Then Done (E).", focus: () => (this.panel ? panel() : ward(0)()), done: () => (ready("ETH") && !this.panel) || this.hop > 0 },
      { text: "A hub is ONE shared line (half duplex): other frames cross it too. Watch the LINE ACTIVITY lamp by the door and only go when it says CLEAR (that's CSMA/CD). Go in while it's BUSY and you collide.", focus: door(0), done: () => this.hop > 0 },
      { text: "At R1 the router stripped your old frame and kept the packet. Next link: wireless. Go to R1's wardrobe (E) and build an 802.11 frame: 802.11, TO, FROM, the packet, FCS. Then Done (E).", focus: () => (this.panel ? panel() : ward(1)()), done: () => (ready("WIFI") && !this.panel) || this.pDelivered },
      { text: "Wireless can't hear collisions (CSMA/CA): stand by the hall's door, press R (Request to send) and wait for the access point's CLEAR TO SEND, then go. Switch hallways and the serial WAN bridge are full duplex: just run.", focus: door(1), done: () => this.pDelivered },
    ], () => {
      this.practice = null;
      this.pOrder = null;
      this.pDelivered = false;
      this.moving = false;
      this.stunUntil = 0;
      this.startOrder();
      this.say("The real orders start now: graded from here. Dodge the noise sparks!", "#ffe27a", 3200);
    }, { box: () => ({ x: 300, y: 108, w: 680 }) });
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, delta: number) {
    if (!this.cfg.seed || this.finished || !this.keys) return;
    this.practice?.update();
    const playing = this.ready && this.inputOn;
    const dt = Math.min(0.05, delta / 1000);
    if (!this.rooms.length) return;
    const hint = `▸ ${this.nextStep()}`;
    if (this.hint.text !== hint) this.hint.setText(hint);
    if (!playing) return;
    const k = this.keys;
    const t = this.bridge.input;
    const use = k.E.isDown || k.SPACE.isDown || this.bridge.consumeInteract();
    if (use && !this.prevUse) {
      if (this.panel) this.closePanel();
      else if (this.nearWardrobe()) this.openPanel();
    }
    this.prevUse = Boolean(use);
    if (k.R.isDown && !this.prevR) this.requestToSend();
    this.prevR = k.R.isDown;
    if (this.panel && Phaser.Input.Keyboard.JustDown(k.BACKSPACE)) this.removePart();
    if (this.panel && Phaser.Input.Keyboard.JustDown(k.ESC)) this.closePanel();

    this.tickTraffic(time, dt);
    this.tickWireless(time);

    /* Move. */
    let dx = 0;
    let dy = 0;
    if (!this.panel && !this.moving && time > this.stunUntil) {
      if (k.LEFT.isDown || k.A.isDown) dx -= 1;
      if (k.RIGHT.isDown || k.D.isDown) dx += 1;
      if (k.UP.isDown || k.W.isDown) dy -= 1;
      if (k.DOWN.isDown || k.S.isDown) dy += 1;
      if (Math.abs(t.x) > 0.25) dx = t.x;
      if (Math.abs(t.y) > 0.25) dy = t.y;
    }
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const vx = (dx / Math.max(1, len)) * SPEED * dt;
      const vy = (dy / Math.max(1, len)) * SPEED * dt;
      this.tryMove(this.me.x + vx, this.me.y);
      this.tryMove(this.me.x, this.me.y + vy);
      this.me.setFlipX(dx < 0);
      this.me.setAngle(Math.sin(time / 70) * 7).setScale(ART_SCALE * 1.15, ART_SCALE * (1.15 + Math.sin(time / 35) * 0.05));
      if (time > this.nextDust) {
        this.nextDust = time + 110;
        const d = this.add.circle(this.me.x - Math.sign(dx || 1) * 12, this.me.y + 20, 4, 0xc8d6f0, 0.5).setDepth(8);
        this.tweens.add({ targets: d, radius: 10, alpha: 0, duration: 380, onComplete: () => d.destroy() });
      }
    } else this.me.setAngle(0).setScale(ART_SCALE * 1.15);
    if (this.stunText) {
      const left = (this.stunUntil - time) / 1000;
      if (left > 0) this.stunText.setText(`backoff ${left.toFixed(1)} s`).setPosition(this.me.x, this.me.y - 34);
      else {
        this.stunText.destroy();
        this.stunText = null;
      }
    } else if (time < this.stunUntil - 300) {
      this.stunText = this.add.text(this.me.x, this.me.y - 34, "", { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color: "#ffd23d", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(20).setResolution(2);
    }

    /* The tail follows. */
    const last = this.trail[0];
    if (!last || Math.hypot(last.x - this.me.x, last.y - this.me.y) > 4) this.trail.unshift({ x: this.me.x, y: this.me.y });
    this.trail.length = Math.min(this.trail.length, 200);
    this.tail.forEach((c, i) => {
      const p = this.trail[Math.min(this.trail.length - 1, (i + 1) * 11)] ?? { x: this.me.x, y: this.me.y };
      c.setPosition(p.x, p.y + 6);
    });

    /* Sparks. */
    for (const s of this.sparks) {
      s.t += dt * s.speed;
      const y = s.y0 + ((Math.sin(s.t) + 1) / 2) * (s.y1 - s.y0);
      s.img.setPosition(s.x + Math.sin(s.t * 3) * 3, y).setAngle(s.t * 120);
      if (s.seg === this.hop && this.inLink && !this.corrupt && Phaser.Math.Distance.Between(s.img.x, s.img.y, this.me.x, this.me.y) < 24) {
        this.corrupt = true;
        this.drawTail();
        this.sfx("hurt");
        this.say("⚡ Noise hit your frame! The FCS check at the next device will fail.", "#ffd23d", 2400);
      }
    }

    /* Link enter / arrive. */
    const seg = this.moving ? undefined : this.segs[this.hop];
    if (seg) {
      if (!this.inLink && this.me.x > seg.a + 6 && time > this.stunUntil) this.enterLink();
      if (this.inLink && this.me.x >= seg.b + 10) this.arrive();
    }
  }

  private nearWardrobe() {
    const w = this.wardrobes[this.hop];
    return Boolean(w) && Phaser.Math.Distance.Between(w.x, w.y, this.me.x, this.me.y) < 62;
  }

  private walkable(x: number, y: number) {
    const inside = (r: Rect, m: number) => x >= r.x + m && x <= r.x + r.w - m && y >= r.y + m && y <= r.y + r.h - m;
    const room = this.rooms[this.hop];
    const next = this.rooms[this.hop + 1];
    const seg = this.segs[this.hop];
    if (room && inside(room, R)) return true;
    if (seg && inside(seg.walk, R) && x <= seg.b + 4) return true;
    if (next && seg && x >= seg.b - 4 && x <= next.x + 40 && y >= seg.walk.y + R && y <= seg.walk.y + seg.walk.h - R) return true;
    return false;
  }

  private tryMove(x: number, y: number) {
    const seg = this.segs[this.hop];
    if (seg && !this.inLink && x > seg.a + 6 && this.me.x <= seg.a + 6) {
      /* The door out: you need a frame on. */
      if (!this.frame.length || !this.frame.includes("DATA")) {
        if (this.time.now > this.blockSaid) {
          this.say("You can't go out undressed: build your frame at the wardrobe (E).", "#ffb4c4", 1800);
          this.blockSaid = this.time.now + 1800;
        }
        return;
      }
    }
    if (this.walkable(x, y)) this.me.setPosition(x, y);
  }
  private blockSaid = 0;

  private tickTraffic(time: number, dt: number) {
    /* Other frames on hub and switch links and the WAN. */
    if (time > this.nextNpc) {
      this.nextNpc = time + 1200 + Math.random() * 1600;
      this.segs.forEach((s, i) => {
        if (Math.random() < 0.55) return;
        const mid = (s.a + s.b) / 2;
        if (s.line === "HUB") {
          /* Carrier sense: they wait while the line is in use (by anyone, you included). */
          if (this.npcs.some((n) => n.seg === i) || (this.inLink && this.hop === i)) return;
          const down = Math.random() < 0.5;
          const yA = down ? ROOM_TOP + 60 : ROOM_TOP + ROOM_H - 60;
          const yB = down ? ROOM_TOP + ROOM_H - 60 : ROOM_TOP + 60;
          this.spawnNpc(i, [{ x: mid, y: yA }, { x: mid, y: FLOOR_Y }, { x: mid + (Math.random() < 0.5 ? -1 : 1) * 30, y: FLOOR_Y }, { x: mid, y: yB }], 150);
        } else if (s.line === "SWITCH") {
          this.spawnNpc(i, [{ x: s.b, y: s.walk.y + 90 }, { x: s.a, y: s.walk.y + 90 }], 260, true);
        } else if (s.line === "SERIAL") {
          this.spawnNpc(i, [{ x: s.b, y: s.walk.y + s.walk.h + 22 }, { x: s.a, y: s.walk.y + s.walk.h + 22 }], 240, true);
        }
      });
    }
    for (const n of this.npcs) {
      const target = n.path[n.i];
      const d = Phaser.Math.Distance.Between(n.img.x, n.img.y, target.x, target.y);
      const step = n.speed * dt;
      if (d <= step) {
        n.img.setPosition(target.x, target.y);
        n.i++;
      } else n.img.setPosition(n.img.x + ((target.x - n.img.x) / d) * step, n.img.y + ((target.y - n.img.y) / d) * step);
    }
    this.npcs = this.npcs.filter((n) => {
      if (n.i < n.path.length) return true;
      n.img.destroy();
      return false;
    });
    /* The lamp at the next link's door. */
    const s = this.segs[this.hop];
    if (s) {
      const ly = s.line === "WIFI" ? FLOOR_Y - 90 : s.walk.y - 22;
      this.lamp.setPosition(s.a - 26, ly);
      this.lampText.setPosition(s.a - 12, ly);
      if (s.line === "HUB") {
        const busy = this.linkBusy();
        this.lamp.setFillStyle(busy ? 0xff3d71 : 0x3ddc84).setVisible(true);
        this.lampText.setText(busy ? "LINE ACTIVITY: BUSY" : "LINE ACTIVITY: CLEAR").setVisible(true);
      } else if (s.line === "WIFI") {
        const cts = this.ctsUntil > time;
        this.lamp.setFillStyle(cts ? 0x3ddc84 : this.rts ? 0xffd23d : 0x5a6680).setVisible(true);
        this.lampText.setText(cts ? "CLEAR TO SEND: GO" : this.rts ? "RTS sent: waiting…" : this.air ? "AIR: busy" : "AIR: quiet").setVisible(true);
      } else {
        this.lamp.setFillStyle(0x4aa8ff).setVisible(true);
        this.lampText.setText("FULL DUPLEX: go any time").setVisible(true);
      }
    }
  }

  private spawnNpc(seg: number, path: { x: number; y: number }[], speed: number, fast = false) {
    const img = this.add.image(path[0].x, path[0].y, "cc-npc").setScale(ART_SCALE * (fast ? 0.85 : 1.05)).setDepth(8);
    this.npcs.push({ img, path: path.slice(1), i: 0, speed, seg: fast ? -1 - seg : seg });
  }

  private tickWireless(time: number) {
    const s = this.segs[this.hop];
    /* The air: other stations talk now and then. */
    if (time > this.nextAir) {
      this.air = !this.air;
      this.nextAir = time + (this.air ? 900 + Math.random() * 1300 : 1200 + Math.random() * 2000);
    }
    if (this.rts && !this.air && s?.line === "WIFI") {
      if (!this.ctsAt) this.ctsAt = time + 700;
      else if (time > this.ctsAt) {
        this.rts = false;
        this.ctsAt = 0;
        this.ctsUntil = time + 4500;
        this.sfx("power");
        this.say("✓ CLEAR TO SEND: the air is reserved for you. Go!", "#7dff9a", 1800);
      }
    }
    /* The access point's sweeping light (green while you're cleared). */
    this.cone.clear();
    const wifi = this.segs.map((x, i) => ({ x, i })).filter(({ x }) => x.line === "WIFI");
    for (const { x, i } of wifi) {
      const mid = (x.a + x.b) / 2;
      const ang = Math.PI / 2 + Math.sin(time / 700 + i) * 0.7;
      const cleared = i === this.hop && (this.ctsUntil > time || this.inLink);
      const col = cleared ? 0x3ddc84 : this.air ? 0xff6b8e : 0xffd23d;
      const len = ROOM_H - 60;
      this.cone.fillStyle(col, 0.18).slice(mid, ROOM_TOP + 34, len, ang - 0.3, ang + 0.3).fillPath();
      if (this.air) for (const [fx, fy] of [[0.2, 0.3], [0.8, 0.28], [0.25, 0.78], [0.78, 0.8]]) this.cone.lineStyle(2, 0xff6b8e, 0.6).strokeCircle(x.a + (x.b - x.a) * fx, ROOM_TOP + ROOM_H * fy, 14 + ((time / 8) % 30));
    }
  }

  /** What's next, in plain words (never which pieces or when to go: that's graded). */
  private nextStep() {
    if (this.finished) return "";
    if (this.moving) return "Delivered!";
    if (this.panel) return "Click the pieces of the frame in order, then Done (E). Backspace removes the last one.";
    if (this.inLink) return "Get through to the next device. Dodge the noise sparks.";
    if (!this.frame.length || !this.frame.includes("DATA")) return `Go to the wardrobe (E) and build the frame for the ${LINE_INFO[this.ord().lines[this.hop]].name}.`;
    return "Head out through the door on the right when you're ready.";
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private say(s: string, color: string, ms: number) {
    this.feed.setText(s).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
