import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  describe, isDifficulty, isRight, lesson, LINE_INFO, makeItems, makeOrders, readLog, rightRecv, rightSend, rightTrains,
  type Difficulty, type Item, type Order,
} from "@/lib/skill/frame-express";
import { ARRIVE_Y, ART_SCALE, CAR_W, H, makeArt, MAP_Y, SIDING_Y, W, YARD_TOP } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   FRAME EXPRESS (Module 7: Data Link Layer), a railway dispatcher,
   single player

   Mouse / touch (click the yard's buttons). Build the train for the
   next line on the siding, car by car (engine first, FCS caboose last),
   then send it from the signal box. Each line works like its medium:
   on a HUB line watch the line activity and only send when it's clear
   (CSMA/CD); on WIRELESS press Request to send and wait for the clear
   to send (CSMA/CA); switch and serial lines are full duplex. At each
   router the train comes in on the arrivals track: check its FCS, then
   unload the cargo or scrap it. Graded on the first try of each.
   ══════════════════════════════════════════════════════════════ */

const FONT = "Inter, sans-serif";
const ENGINES = ["ETH", "WIFI", "PPP"] as const;
type Arrival = { damaged: boolean; checked: boolean; graded: boolean; hop: number; sprites: Phaser.GameObjects.Image[] };

export class ExpressScene extends Phaser.Scene {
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
  private finished = false;

  /* The yard. */
  private train: string[] = [];
  private trainImgs: Phaser.GameObjects.Image[] = [];
  private cargo = false;
  private arrival: Arrival | null = null;
  private moving = false;

  /* The line in use. */
  private busy = false;
  private nextFlip = 0;
  private rts = false;
  private ctsUntil = 0;
  private ctsAt = 0;

  /* Screen. */
  private mapGfx!: Phaser.GameObjects.Graphics;
  private mapObjs: Phaser.GameObjects.GameObject[] = [];
  private ticket!: Phaser.GameObjects.Text;
  private ticketSub!: Phaser.GameObjects.Text;
  private lineName!: Phaser.GameObjects.Text;
  private actLamp!: Phaser.GameObjects.Arc;
  private actText!: Phaser.GameObjects.Text;
  private ctsLamp!: Phaser.GameObjects.Arc;
  private ctsText!: Phaser.GameObjects.Text;
  private rtsBtn!: Phaser.GameObjects.Text;
  private sendBtn!: Phaser.GameObjects.Text;
  private arrBtns: Phaser.GameObjects.Text[] = [];
  private feed!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private buttons = new Map<string, Phaser.GameObjects.Container>();
  private stationXs: number[] = [];

  /* Practice (never graded or logged). */
  private practice: Practice | null = null;
  private pOrder: Order | null = null;
  private pDelivered = false;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "fx-play" });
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

    this.add.image(0, 100, "fx-meadow").setOrigin(0).setScale(ART_SCALE);
    this.add.image(0, YARD_TOP, "fx-yard").setOrigin(0).setScale(ART_SCALE);
    this.mapGfx = this.add.graphics().setDepth(1);
    this.buildHud();
    this.buildButtons();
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

  /* ─────────────────────────── screen ─────────────────────────── */

  private buildHud() {
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x1a120a, 0.95).fillRoundedRect(10, 26, W - 20, 70, 12).lineStyle(2, 0xffd23d, 0.6).strokeRoundedRect(10, 26, W - 20, 70, 12);
    this.ticket = this.add.text(26, 33, "", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#ffd23d" }).setDepth(21).setResolution(2);
    this.ticketSub = this.add.text(26, 61, "", { fontFamily: FONT, fontSize: "14px", fontStyle: "700", color: "#fff6e4", wordWrap: { width: W - 60 }, lineSpacing: 3 }).setDepth(21).setResolution(2);
    /* The signal box. */
    const bx = 1010;
    this.lineName = this.add.text(bx + 125, YARD_TOP + 52, "", { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#fff6e4", align: "center", wordWrap: { width: 240 } }).setOrigin(0.5, 0).setDepth(21).setResolution(2);
    this.add.text(bx + 20, YARD_TOP + 108, "LINE ACTIVITY", { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: "#c8b080" }).setDepth(21).setResolution(2);
    this.actLamp = this.add.circle(bx + 32, YARD_TOP + 138, 13, 0x3ddc84).setStrokeStyle(3, 0x05070c).setDepth(21);
    this.actText = this.add.text(bx + 54, YARD_TOP + 129, "", { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#ffffff" }).setDepth(21).setResolution(2);
    this.rtsBtn = this.btn(bx + 20, YARD_TOP + 166, "Request to send", "#2fd6ff", () => this.requestToSend());
    this.add.text(bx + 20, YARD_TOP + 210, "CLEAR TO SEND", { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: "#c8b080" }).setDepth(21).setResolution(2);
    this.ctsLamp = this.add.circle(bx + 32, YARD_TOP + 240, 13, 0x2a2a2a).setStrokeStyle(3, 0x05070c).setDepth(21);
    this.ctsText = this.add.text(bx + 54, YARD_TOP + 231, "", { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#ffffff" }).setDepth(21).setResolution(2);
    this.sendBtn = this.btn(bx + 20, YARD_TOP + 300, "  SEND TRAIN ▶  ", "#3ddc84", () => this.dispatch());
    this.sendBtn.setFontSize(18);
    /* Arrivals buttons. */
    const ab = [["Check FCS", "#ff8fb1", () => this.checkArrival()], ["Unload cargo", "#ffe27a", () => this.unloadArrival()], ["Scrap it", "#c8c8c8", () => this.scrapArrival()]] as const;
    let ax = 690;
    for (const [t, col, fn] of ab) {
      const b = this.btn(ax, ARRIVE_Y + 34, t, col, fn).setPadding(8, 3).setVisible(false);
      this.arrBtns.push(b);
      ax += b.width + 12;
    }
    this.hint = this.add.text(500, SIDING_Y + 44, "", { fontFamily: FONT, fontSize: "15px", fontStyle: "900", color: "#fff6e4", stroke: "#1a120a", strokeThickness: 5, align: "center", wordWrap: { width: 900 } }).setOrigin(0.5, 0).setDepth(21).setResolution(2);
    this.feed = this.add.text(W / 2, YARD_TOP + 8, "", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#ffffff", stroke: "#1a120a", strokeThickness: 6, align: "center", wordWrap: { width: 900 } }).setOrigin(0.5, 0).setDepth(30).setResolution(2).setAlpha(0);
  }

  private btn(x: number, y: number, text: string, color: string, fn: () => void) {
    const t = this.add.text(x, y, text, { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#1a120a", backgroundColor: color, padding: { x: 10, y: 6 } })
      .setDepth(22).setResolution(2).setInteractive({ useHandCursor: true });
    t.on("pointerdown", () => this.ready && this.inputOn && fn());
    return t;
  }

  private buildButtons() {
    const groups: [string, string, string][] = [
      ["ETH", "Ethernet engine", "fx-car-ETH"], ["WIFI", "802.11 engine", "fx-car-WIFI"], ["PPP", "PPP engine", "fx-car-PPP"],
      ["TO", "TO address", "fx-car-TO"], ["FROM", "FROM address", "fx-car-FROM"], ["V4", "IPv4 type", "fx-car-V4"], ["V6", "IPv6 type", "fx-car-V6"],
      ["DATA", "Cargo (packet)", "fx-car-DATA"], ["FCS", "FCS caboose", "fx-car-FCS"], ["UNDO", "Uncouple last", ""],
    ];
    groups.forEach(([k, name, tex], i) => {
      const x = 62 + i * 94;
      const y = 650;
      const bg = this.add.rectangle(0, 0, 88, 92, 0x2a1a0a, 0.92).setStrokeStyle(2, 0xc8a060);
      const parts: Phaser.GameObjects.GameObject[] = [bg];
      if (tex) parts.push(this.add.image(0, -12, tex).setScale(0.4));
      else parts.push(this.add.text(0, -12, "↶", { fontFamily: FONT, fontSize: "30px", fontStyle: "900", color: "#ffe27a" }).setOrigin(0.5));
      parts.push(this.add.text(0, 30, name, { fontFamily: FONT, fontSize: "10px", fontStyle: "800", color: "#fff6e4", align: "center", wordWrap: { width: 84 } }).setOrigin(0.5).setResolution(2));
      const c = this.add.container(x, y, parts).setDepth(22).setSize(88, 92).setInteractive({ useHandCursor: true });
      c.on("pointerdown", () => this.ready && this.inputOn && this.couple(k));
      this.buttons.set(k, c);
    });
  }

  /* ─────────────────────────── orders and the map ─────────────────────────── */

  private startOrder() {
    this.hop = 0;
    this.bounces = 0;
    this.train = [];
    this.cargo = true;
    this.clearArrival();
    this.drawTrain();
    this.drawMap();
    this.ticketText();
    this.status();
  }

  private ticketText() {
    const o = this.ord();
    const hops = o.lines.length;
    const head = `${this.pOrder ? "PRACTICE ORDER (not graded)" : `ORDER ${this.o + 1}/${this.orders.length}`} · hop ${this.hop + 1} of ${hops}${this.hop === hops - 1 ? " (last)" : ""}`;
    this.ticket.setText(`${head} · ${o.ip === "V4" ? "IPv4" : "IPv6"} packet · ${o.path.map((p) => p.name).join(" → ")}`);
    const line = o.lines[this.hop];
    const info = LINE_INFO[line];
    this.ticketSub.setText(`Now at ${o.path[this.hop].name}: the train for ${o.path[this.hop].name} → ${o.path[this.hop + 1].name} on the ${info.name}: ${info.topo}.`);
    this.lineName.setText(`NEXT LINE\n${info.name.toUpperCase()}`);
    const wireless = line === "WIFI";
    this.rtsBtn.setAlpha(wireless ? 1 : 0.45);
  }

  private drawMap() {
    this.mapObjs.forEach((x) => x.destroy());
    this.mapObjs = [];
    const g = this.mapGfx.clear();
    const o = this.ord();
    const n = o.path.length;
    const x0 = 140;
    const x1 = W - 140;
    this.stationXs = o.path.map((_, i) => x0 + ((x1 - x0) * i) / (n - 1));
    o.lines.forEach((line, i) => {
      const a = this.stationXs[i] + 60;
      const b = this.stationXs[i + 1] - 60;
      const full = LINE_INFO[line].duplex === "full";
      const rails = (y: number) => {
        g.fillStyle(0xa89880, 1).fillRoundedRect(a, y - 10, b - a, 20, 6);
        g.fillStyle(0x5a3a1a, 1);
        for (let x = a + 4; x < b - 4; x += 13) g.fillRect(x, y - 8, 6, 16);
        g.fillStyle(0x9aa4b8, 1).fillRect(a, y - 6, b - a, 3).fillRect(a, y + 3, b - a, 3);
      };
      if (line === "WIFI") {
        g.lineStyle(4, 0x2fd6ff, 0.8);
        for (let x = a; x < b; x += 26) g.strokeCircle(x + 13, MAP_Y, 6);
        this.mapObjs.push(this.add.image((a + b) / 2, MAP_Y - 40, "fx-ap").setScale(0.45).setDepth(2));
      } else if (full) {
        rails(MAP_Y - 13);
        rails(MAP_Y + 13);
        if (line === "SWITCH") this.mapObjs.push(this.add.image((a + b) / 2, MAP_Y - 50, "fx-switch").setScale(0.45).setDepth(2));
        else this.mapObjs.push(this.add.image((a + b) / 2, MAP_Y - 50, "fx-tunnel").setScale(0.45).setDepth(2));
      } else {
        rails(MAP_Y);
        /* The hub's other stations share the same track. */
        const mid = (a + b) / 2;
        g.fillStyle(0xa89880, 1).fillRect(mid - 6, MAP_Y - 70, 12, 60).fillRect(mid - 6, MAP_Y + 10, 12, 60);
        this.mapObjs.push(this.add.image(mid, MAP_Y, "fx-hub").setScale(0.42).setDepth(2));
      }
      const tag = this.add.text((a + b) / 2, MAP_Y + 44, `${LINE_INFO[line].name}`, { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: i === this.hop ? "#ffe27a" : "#fff6e4", stroke: "#1a120a", strokeThickness: 4 }).setOrigin(0.5).setDepth(3).setResolution(2);
      this.mapObjs.push(tag);
    });
    o.path.forEach((d, i) => {
      const x = this.stationXs[i];
      this.mapObjs.push(this.add.image(x, MAP_Y, "fx-platform").setScale(0.5).setDepth(2));
      this.mapObjs.push(this.add.text(x, MAP_Y - 40, d.name, { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: i === this.hop ? "#ffe27a" : "#ffffff", stroke: "#1a120a", strokeThickness: 5 }).setOrigin(0.5).setDepth(3).setResolution(2));
      if (i === this.hop) this.mapObjs.push(this.add.text(x, MAP_Y + 34, "▲ YOU ARE HERE", { fontFamily: FONT, fontSize: "10px", fontStyle: "900", color: "#ffe27a", stroke: "#1a120a", strokeThickness: 4 }).setOrigin(0.5).setDepth(3).setResolution(2));
    });
  }

  /* ─────────────────────────── building a train ─────────────────────────── */

  private couple(k: string) {
    if (this.moving || this.finished) return;
    if (k === "UNDO") {
      const last = this.train.pop();
      if (!last) return this.say("The siding is empty.", "#c8b080", 1200);
      if (last === "DATA") this.cargo = true;
      this.sfx("bounce");
      return this.drawTrain();
    }
    if ((ENGINES as readonly string[]).includes(k)) {
      if (this.train.length) return this.say("There's already an engine: uncouple the cars to start over.", "#ff9fb4", 2200);
    } else if (!this.train.length) {
      return this.say("Couple an engine first: every train starts with one.", "#ff9fb4", 2000);
    }
    if (k === "DATA") {
      if (!this.cargo) return this.say(this.arrival ? "The cargo is still on the arrived train: unload it first." : "No cargo here.", "#ff9fb4", 2200);
      this.cargo = false;
    }
    if (this.train.length >= 9) return this.say("The siding is full.", "#ff9fb4", 1400);
    this.train.push(k);
    this.sfx("reload");
    this.drawTrain();
  }

  private drawTrain() {
    this.trainImgs.forEach((i) => i.destroy());
    this.trainImgs = this.train.map((k, i) => this.add.image(120 + (this.train.length - 1 - i) * CAR_W + CAR_W / 2 + 20, SIDING_Y - 6, `fx-car-${k}`).setScale(ART_SCALE).setDepth(5));
  }

  /* ─────────────────────────── the line ─────────────────────────── */

  private requestToSend() {
    if (this.ord().lines[this.hop] !== "WIFI") return this.say("Only the wireless line uses request to send.", "#c8b080", 1800);
    if (this.rts || this.ctsUntil > this.time.now) return;
    this.rts = true;
    this.sfx("spotted");
    this.say("RTS sent: waiting for the access point…", "#bff6ff", 1600);
  }

  private dispatch() {
    if (this.moving || this.finished) return;
    if (this.arrival) return this.say("Deal with the train on the arrivals track first.", "#ff9fb4", 2000);
    if (!this.train.length) return this.say("Build a train on the siding first.", "#ff9fb4", 1600);
    if (!this.train.includes("DATA")) return this.say("The train has no cargo yet.", "#ff9fb4", 1600);
    const o = this.ord();
    const line = o.lines[this.hop];
    const value = this.train.join(".");
    const half = LINE_INFO[line].duplex === "half";
    const send = line === "HUB" ? (this.busy ? "BUSY" : "CLEAR") : line === "WIFI" ? (this.ctsUntil > this.time.now ? "CTS" : "NOCTS") : "";
    if (!this.pOrder) {
      const ti = this.items.find((i) => i.order === this.o && i.hop === this.hop && i.kind === "train")!;
      if (!this.calls.has(ti.k)) this.grade(ti, value);
      if (half) {
        const si = this.items.find((i) => i.order === this.o && i.hop === this.hop && i.kind === "send")!;
        if (!this.calls.has(si.k)) this.grade(si, send);
      }
    }
    this.ctsUntil = 0;
    this.rts = false;
    if (half && send !== rightSend(line)) {
      /* The medium won: collision (hub) or no clear to send (wireless). */
      this.sfx("explode");
      this.cameras.main.shake(260, 0.008);
      this.say(line === "HUB" ? "💥 COLLISION! Another train was on the shared track. Your train is back on the siding." : "✗ Lost in the air: it went without a clear to send. Your train is back on the siding.", "#ff6b8e", 3600);
      this.flashTrainOnLine(0xff3d71);
      return;
    }
    const ok = rightTrains(line, o.ip).includes(value);
    if (!ok && this.bounces < 2) {
      this.bounces++;
      this.sfx("hurt");
      this.say(this.pOrder ? "✗ Rejected at the next station: that isn't the train this line needs (look at the step at the top)." : "✗ REJECTED at the next station. Rebuild it.", "#ff6b8e", 3000);
      this.flashTrainOnLine(0xffd23d);
      return;
    }
    this.bounces = 0;
    this.runTrain();
  }

  private flashTrainOnLine(tint: number) {
    const x = this.stationXs[this.hop] + 80;
    const img = this.add.image(x, MAP_Y, `fx-car-${this.train[0]}`).setScale(0.32).setDepth(6).setTint(tint);
    this.tweens.add({ targets: img, x: x + 120, duration: 500, yoyo: true, onComplete: () => img.destroy() });
  }

  private runTrain() {
    const o = this.ord();
    this.moving = true;
    this.sfx("power");
    const cars = [...this.train];
    this.train = [];
    this.drawTrain();
    const x0 = this.stationXs[this.hop] + 40;
    const x1 = this.stationXs[this.hop + 1] - 40;
    const imgs = cars.map((k, i) => this.add.image(x0 - i * 34, MAP_Y + (LINE_INFO[o.lines[this.hop]].duplex === "full" ? -13 : 0), `fx-car-${k}`).setScale(0.18 * 2).setDepth(6));
    this.tweens.add({
      targets: imgs, x: `+=${x1 - x0}`, duration: 2200, ease: "Sine.InOut",
      onComplete: () => {
        imgs.forEach((i) => i.destroy());
        this.moving = false;
        this.arrive();
      },
    });
    this.say(`🚂 Off to ${o.path[this.hop + 1].name}…`, "#7dff9a", 2000);
  }

  private arrive() {
    const o = this.ord();
    if (this.hop >= o.lines.length - 1) {
      this.say(`✓ Delivered to ${o.path[o.path.length - 1].name}!`, "#7dff9a", 2200);
      if (this.pOrder) {
        this.pDelivered = true;
        return;
      }
      this.o++;
      this.status();
      this.time.delayedCall(2000, () => (this.o >= this.orders.length ? this.finish() : this.startOrder()));
      return;
    }
    this.hop++;
    this.cargo = false;
    this.drawMap();
    this.ticketText();
    this.makeArrival(o.damaged[this.hop], true);
    this.status();
  }

  private makeArrival(damaged: boolean, graded: boolean) {
    const o = this.ord();
    const prevLine = o.lines[this.hop - 1];
    const cars = rightTrains(prevLine, o.ip)[0].split(".");
    const sprites = cars.map((k, i) => this.add.image(140 + (cars.length - 1 - i) * CAR_W + CAR_W / 2, ARRIVE_Y - 6, `fx-car-${k}`).setScale(ART_SCALE).setDepth(5).setAlpha(0));
    this.tweens.add({ targets: sprites, alpha: 1, duration: 400 });
    this.arrival = { damaged, checked: false, graded, hop: this.hop, sprites };
    this.arrBtns.forEach((b) => b.setVisible(true));
    this.say(`The train arrived at ${o.path[this.hop].name} on the arrivals track.`, "#ffe27a", 2600);
  }

  private clearArrival() {
    this.arrival?.sprites.forEach((s) => s.destroy());
    this.arrival = null;
    this.arrBtns.forEach((b) => b.setVisible(false));
  }

  private checkArrival() {
    const a = this.arrival;
    if (!a || a.checked) return;
    a.checked = true;
    a.sprites.forEach((s) => s.setTint(a.damaged ? 0xff8090 : 0xa0ffb0));
    this.sfx(a.damaged ? "alarm" : "power");
    this.say(a.damaged ? "CRC ✗  The FCS doesn't match: the frame was damaged." : "CRC ✓  The FCS matches: a good frame.", a.damaged ? "#ff6b8e" : "#7dff9a", 2400);
  }

  private recv(a: Arrival, value: string) {
    if (this.pOrder || !a.graded) return;
    const it = this.items.find((i) => i.order === this.o && i.hop === a.hop && i.kind === "recv");
    if (it && !this.calls.has(it.k)) this.grade(it, value);
  }

  private unloadArrival() {
    const a = this.arrival;
    if (!a) return;
    this.recv(a, `${a.checked ? "CHK." : ""}STRIP`);
    this.clearArrival();
    this.cargo = true;
    this.sfx("eat");
    this.say("Frame stripped: the cargo (the packet) is in the yard. Build the train for the next line.", "#ffe27a", 2800);
  }

  private scrapArrival() {
    const a = this.arrival;
    if (!a) return;
    this.recv(a, `${a.checked ? "CHK." : ""}BIN`);
    this.clearArrival();
    this.sfx("break");
    this.say("Scrapped. The sender will send it again.", "#ffd0a0", 2400);
    const hop = this.hop;
    this.time.delayedCall(2200, () => {
      if (this.hop === hop && !this.arrival && !this.cargo) this.makeArrival(false, false);
    });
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
    const what = it.kind === "recv" ? `the train arriving at ${o.path[it.hop].name}` : it.kind === "send" ? `sending on the ${LINE_INFO[line].name}` : `the train for the ${LINE_INFO[line].name}`;
    const right = it.kind === "recv" ? describe(rightRecv(o.damaged[it.hop]), "recv") : it.kind === "send" ? describe(rightSend(line), "send") : describe(rightTrains(line, o.ip)[0], "train");
    return { title: `Order ${it.order + 1}: ${what} (${o.ip === "V4" ? "IPv4" : "IPv6"})`, yours: describe(value, it.kind), right, why: lesson(o, it, value) };
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.ticket.setText("ALL ORDERS DELIVERED");
    this.ticketSub.setText("");
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.time.delayedCall(1600, () => showReview(this, this.bridge, this.review, this.items.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    this.pOrder = {
      path: [{ name: "Trainee PC", mac: "00-1A-2B-3C-4D-5E" }, { name: "R1", mac: "00-60-2F-11-22-33" }, { name: "Lab Printer", mac: "00-0C-29-AA-BB-CC" }],
      lines: ["HUB", "WIFI"], ip: "V4", damaged: [false, false],
    };
    this.startOrder();
    const b = (k: string) => () => {
      const c = this.buttons.get(k)!;
      return { x: c.x, y: c.y - 52 };
    };
    const t = () => this.train;
    const sendAt = () => ({ x: this.sendBtn.x + this.sendBtn.width / 2, y: this.sendBtn.y - 6 });
    const arrAt = (i: number) => () => ({ x: this.arrBtns[i].x + this.arrBtns[i].width / 2, y: this.arrBtns[i].y - 6 });
    this.practice = new Practice(this, [
      { text: "A frame is a train. The ticket (top) shows the trip: Trainee PC → R1 → Lab Printer. The first line is an Ethernet HUB line, so this train needs an ETHERNET engine. Click it.", at: b("ETH"), done: () => t()[0] === "ETH" || this.hop > 0 },
      { text: "Cars couple behind the engine in order. The header starts with the DESTINATION address: add a TO car.", at: b("TO"), done: () => t().includes("TO") || this.hop > 0 },
      { text: "Then the SOURCE address: a FROM car.", at: b("FROM"), done: () => t().includes("FROM") || this.hop > 0 },
      { text: "Then the type car, which names the Layer 3 packet inside: IPv4.", at: b("V4"), done: () => t().includes("V4") || this.hop > 0 },
      { text: "Now the cargo: the packet itself (the data).", at: b("DATA"), done: () => t().includes("DATA") || this.hop > 0 },
      { text: "Last, the FCS caboose: error detection is the trailer, at the very end. (↶ uncouples the last car if you slip.)", at: b("FCS"), done: () => t()[t().length - 1] === "FCS" || this.hop > 0 },
      { text: "A hub is ONE shared track (half duplex): if two trains go at once, they crash. That's CSMA/CD: watch LINE ACTIVITY in the signal box and press SEND TRAIN only while it's CLEAR.", at: sendAt, done: () => this.hop > 0 },
      { text: "The train reached R1 on the arrivals track. A receiver checks every frame first: press CHECK FCS.", at: arrAt(0), done: () => Boolean(this.arrival?.checked) || this.cargo },
      { text: "CRC ✓, a good frame: UNLOAD CARGO. The frame is stripped and the packet waits in the yard. (A damaged one would be scrapped.)", at: arrAt(1), done: () => this.cargo || t().includes("DATA") },
      { text: "Next line: WIRELESS. Build an 802.11 train: 802.11 engine, TO, FROM, the cargo, the FCS caboose (on 802.11 the type car is optional).", at: b("WIFI"), done: () => t()[0] === "WIFI" && t().includes("DATA") && t()[t().length - 1] === "FCS" },
      { text: "Wireless is half duplex too, but it can't hear collisions: CSMA/CA. Press REQUEST TO SEND and wait for the CLEAR TO SEND lamp to go green.", at: () => ({ x: this.rtsBtn.x + this.rtsBtn.width / 2, y: this.rtsBtn.y - 6 }), done: () => this.ctsUntil > this.time.now || this.pDelivered },
      { text: "Clear to send: SEND TRAIN now. (Switch lines and the serial WAN line are full duplex: send any time.)", at: sendAt, done: () => this.pDelivered },
    ], () => {
      this.practice = null;
      this.pOrder = null;
      this.pDelivered = false;
      this.moving = false;
      this.startOrder();
      this.say("The real orders start now: graded from here.", "#ffe27a", 3200);
    }, { box: () => ({ x: 170, y: 268, w: 940 }) });
  }

  /* ─────────────────────────── loop ─────────────────────────── */

  /** What's next, in plain words (never which cars or when to send: that's graded). */
  private nextStep() {
    if (this.finished) return "";
    if (this.moving) return "The train is on its way…";
    if (this.arrival) return "A train is on the arrivals track: deal with it before anything else.";
    if (this.train.length) return "Finish the train on the siding, then press SEND TRAIN in the signal box.";
    if (this.cargo) return `The cargo is in the yard: build the train for the ${LINE_INFO[this.ord().lines[this.hop]].name}, then send it.`;
    return "Waiting for the sender to send the frame again…";
  }

  update(time: number) {
    if (this.hint && this.cfg.seed) {
      const n = this.nextStep();
      if (this.hint.text !== `▸ ${n}`) this.hint.setText(n ? `▸ ${n}` : "");
    }
    if (!this.cfg.seed || this.finished) return;
    this.practice?.update();
    const playing = this.ready && this.inputOn;
    if (!playing) return;
    /* Line activity: other traffic comes and goes. */
    if (time > this.nextFlip) {
      this.busy = !this.busy;
      this.nextFlip = time + (this.busy ? 1300 + Math.random() * 1500 : 1800 + Math.random() * 2000);
    }
    const line = this.ord()?.lines[this.hop];
    if (!line) return;
    const full = LINE_INFO[line].duplex === "full";
    this.actLamp.setFillStyle(this.busy ? 0xff3d71 : 0x3ddc84);
    this.actText.setText(this.busy ? (full ? "TRAFFIC (other way)" : "BUSY") : "CLEAR");
    /* CSMA/CA: the access point answers an RTS once the air is free. */
    if (this.rts && !this.busy) {
      if (!this.ctsAt) this.ctsAt = time + 700;
      else if (time > this.ctsAt) {
        this.rts = false;
        this.ctsAt = 0;
        this.ctsUntil = time + 4200;
        this.sfx("power");
      }
    }
    const cts = this.ctsUntil > time;
    this.ctsLamp.setFillStyle(cts ? 0x3ddc84 : this.rts ? 0xffd23d : 0x2a2a2a);
    this.ctsText.setText(cts ? "GO" : this.rts ? "WAITING…" : line === "WIFI" ? "—" : "not used here");
  }

  private status() {
    let right = 0;
    for (const [k, v] of this.calls) if (this.items[k] && isRight(this.orders, this.items[k], v)) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.calls.size / Math.max(1, this.items.length)), label: `Order ${Math.min(this.o + 1, this.orders.length)}/${this.orders.length}${this.o < this.orders.length ? ` · hop ${this.hop + 1}/${this.orders[this.o].lines.length}` : ""}` });
  }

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


