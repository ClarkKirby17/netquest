import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  BROADCAST, describe, isDifficulty, learn, lesson, LEVELS, makeRun, PORTS, readLog, replay, rightFor, SHIFTS,
  type Difficulty, type Entry, type Frame, type Mode, type Run,
} from "@/lib/skill/switch-rush";
import { ART_SCALE, BIN, BOARD, FLOOD, H, LEVER, makeArt, portDoor, ROOM, SCANNER, W } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   SWITCH RUSH (Module 9: Ethernet Switching), a top-down action game,
   single player

   You're the worker inside a 6-port switch. Arrows / WASD move; E (or
   Space) grabs the next frame waiting at a port door, and with a frame
   in hand: E at a port door sends it out that port, E on the FLOOD pad
   floods it, E at the bin discards it, E at the scanner checks its CRC.
   Grabbing a frame learns its source MAC on the MAC address table.
   Before each shift, flip the method lever (E) and press Enter to open
   the ports. In store-and-forward mode a frame must pass the scanner
   before it can leave. A full port buffer loses the next frame.
   Graded: the method per shift and what happened to every frame; no
   answers during the run, the review at the end explains each miss.
   ══════════════════════════════════════════════════════════════ */

const FONT = "Inter, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, monospace";
const SPEED = 250;
const R = 14;
const SCAN_MS = 900;

type Parcel = { f: Frame; img: Phaser.GameObjects.Image; tag: Phaser.GameObjects.Text; scanned: boolean };

export class RushScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private difficulty: Difficulty = "easy";
  private run!: Run;
  private entries: Entry[] = [];
  private review: ReviewItem[] = [];
  private table = new Map<string, number>();
  private shift = 0;
  private mode: Mode = "SF";
  private phase: "brief" | "shift" | "done" = "brief";
  private clock = 0;
  private pending: Frame[] = [];
  private queues: Parcel[][] = Array.from({ length: PORTS + 1 }, () => []);
  private handled = new Set<number>();

  private me!: Phaser.GameObjects.Image;
  private carry: Parcel | null = null;
  private scanUntil = 0;
  private prevUse = false;
  private nextDust = 0;

  private lever!: Phaser.GameObjects.Image;
  private board: Phaser.GameObjects.Text[] = [];
  private ticket!: Phaser.GameObjects.Text;
  private ticketSub!: Phaser.GameObjects.Text;
  private carryText!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private startBtn!: Phaser.GameObjects.Text;
  private scanBar!: Phaser.GameObjects.Graphics;

  /* Practice (never graded or logged). */
  private practice: Practice | null = null;
  private pFrames: Frame[] = [];
  private pDone = 0;
  private pLever = false;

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
      this.add.text(W / 2, H / 2, "Loading…", { fontFamily: FONT, fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const log = this.cfg.log ?? [];
    const saved = readLog(log);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.run = makeRun(this.cfg.seed, this.difficulty);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    /* A reload: replay what was done (the table is rebuilt the same way). */
    this.entries = saved.entries;
    for (const { e, right } of replay(this.run, this.entries)) {
      if (e.kind === "frame") {
        this.handled.add(e.k);
        learn(this.table, this.run.frames[e.k], e.value);
      }
      if (e.value !== right) this.review.push(this.reviewItem(e, right));
    }
    const lastMode = [...this.entries].reverse().find((e) => e.kind === "mode");
    while (this.shift < this.run.shifts.length && this.run.frames.filter((f) => f.shift === this.shift).every((f) => this.handled.has(f.k))) this.shift++;

    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,E,SPACE,ENTER") as Record<string, Phaser.Input.Keyboard.Key>;
    this.add.image(0, 0, "sr-room").setOrigin(0).setScale(ART_SCALE);
    for (let p = 1; p <= PORTS; p++) {
      const d = portDoor(p);
      const hx = d.left ? 86 : ROOM.x + ROOM.w + 84;
      this.add.image(hx, d.y - 30, "sr-pc").setScale(ART_SCALE * 1.1).setDepth(2);
      this.add.text(hx, d.y + 16, this.run.hosts[p - 1].name, { fontFamily: FONT, fontSize: "14px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(2).setResolution(2);
    }
    this.lever = this.add.image(LEVER.x, LEVER.y - 6, "sr-lever-SF").setScale(ART_SCALE * 1.4).setDepth(3);
    this.scanBar = this.add.graphics().setDepth(30);
    this.buildHud();
    this.me = this.add.image(FLOOD.x, FLOOD.y + 110, "cc-me-ETH").setScale(ART_SCALE * 1.15).setDepth(10);
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));
    this.drawBoard();

    if (this.shift >= this.run.shifts.length) this.finish();
    else if (!this.entries.length) this.startPractice();
    else {
      /* Mid-shift reload: the shift's method stays as it was set. */
      if (lastMode && lastMode.kind === "mode" && lastMode.shift === this.shift) {
        this.setMode(lastMode.value as Mode);
        this.openShift(true);
      } else this.brief();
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

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    const g = this.add.graphics().setDepth(50);
    g.fillStyle(0x070b18, 0.96).fillRoundedRect(10, 26, W - 20, 72, 12).lineStyle(2, 0xffd23d, 0.5).strokeRoundedRect(10, 26, W - 20, 72, 12);
    g.fillStyle(0x070b18, 0.96).fillRoundedRect(10, 692, W - 20, 62, 12).lineStyle(2, 0x2fd6ff, 0.4).strokeRoundedRect(10, 692, W - 20, 62, 12);
    this.ticket = this.add.text(26, 33, "", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#ffd23d" }).setDepth(51).setResolution(2);
    this.ticketSub = this.add.text(26, 60, "", { fontFamily: FONT, fontSize: "14px", fontStyle: "700", color: "#e9fbff", wordWrap: { width: 960 } }).setDepth(51).setResolution(2);
    this.startBtn = this.add.text(W - 26, 44, "Open the ports ▶", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#04060c", backgroundColor: "#3ddc84", padding: { x: 14, y: 8 } })
      .setOrigin(1, 0).setDepth(51).setResolution(2).setInteractive({ useHandCursor: true });
    this.startBtn.on("pointerdown", () => this.ready && this.inputOn && this.openShift(false));
    this.carryText = this.add.text(26, 700, "", { fontFamily: MONO, fontSize: "15px", fontStyle: "700", color: "#ffe27a" }).setDepth(51).setResolution(2);
    this.hint = this.add.text(26, 726, "", { fontFamily: FONT, fontSize: "14px", fontStyle: "800", color: "#bff6ff" }).setDepth(51).setResolution(2);
    this.feed = this.add.text(W / 2, 290, "", { fontFamily: FONT, fontSize: "20px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 6, align: "center", wordWrap: { width: 760 } })
      .setOrigin(0.5, 0).setDepth(60).setResolution(2).setAlpha(0);
    this.add.text(BOARD.x + 14, BOARD.y + 8, "MAC ADDRESS TABLE", { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#7dff9a" }).setDepth(5).setResolution(2);
  }

  private drawBoard() {
    this.board.forEach((t) => t.destroy());
    this.board = [];
    const rows = [...this.table.entries()];
    if (!rows.length) {
      this.board.push(this.add.text(BOARD.x + 14, BOARD.y + 36, "(empty: the switch hasn't heard from anyone yet)", { fontFamily: MONO, fontSize: "13px", color: "#5a8a6a" }).setDepth(5).setResolution(2));
      return;
    }
    rows.forEach(([mac, port], i) => {
      const col = i < 3 ? 0 : 1;
      const row = i % 3;
      this.board.push(
        this.add.text(BOARD.x + 14 + col * 188, BOARD.y + 34 + row * 34, `${mac}\n  → P${port}`, { fontFamily: MONO, fontSize: "12px", fontStyle: "700", color: "#c8ffd8", lineSpacing: 0 }).setDepth(5).setResolution(2),
      );
    });
  }

  private setMode(m: Mode) {
    this.mode = m;
    this.lever.setTexture(`sr-lever-${m}`);
    this.refreshTicket();
  }

  private refreshTicket() {
    const kind = this.run.shifts[this.shift];
    if (this.practice?.active) {
      this.ticket.setText("PRACTICE SHIFT (not graded) · method: cut-through");
      this.ticketSub.setText("Three frames to learn the moves. The real shifts start after this.");
      return;
    }
    if (!kind) return;
    const info = SHIFTS[kind];
    const left = this.run.frames.filter((f) => f.shift === this.shift && !this.handled.has(f.k)).length;
    this.ticket.setText(`SHIFT ${this.shift + 1}/${this.run.shifts.length}: ${info.title.toUpperCase()} · method: ${this.mode === "SF" ? "STORE-AND-FORWARD" : "CUT-THROUGH"}${this.phase === "shift" ? ` · ${left} frames left` : ""}`);
    this.ticketSub.setText(this.phase === "brief" ? `${info.brief} Set the method lever, then open the ports.` : info.brief);
  }

  /* ─────────────────────────── shifts ─────────────────────────── */

  private brief() {
    this.phase = "brief";
    this.startBtn.setVisible(true);
    this.refreshTicket();
  }

  private openShift(resumed: boolean) {
    if (this.phase === "shift") return;
    if (this.practice?.active) {
      if (this.pDone < 3) return;
      this.pLever = true;
      return;
    }
    if (!resumed) {
      this.log(`m${this.shift}:${this.mode}`);
      const e: Entry = { kind: "mode", shift: this.shift, value: this.mode };
      this.entries.push(e);
      const right = SHIFTS[this.run.shifts[this.shift]].mode;
      if (this.mode !== right) this.review.push(this.reviewItem(e, right));
      this.say(`Shift ${this.shift + 1}: ports open!`, "#7dff9a", 1400);
    }
    this.phase = "shift";
    this.startBtn.setVisible(false);
    this.clock = 0;
    this.pending = this.run.frames.filter((f) => f.shift === this.shift && !this.handled.has(f.k));
    if (resumed) this.pending = this.pending.map((f, i) => ({ ...f, at: 1 + i * 1.2 }));
    this.sfx("alarm");
    this.refreshTicket();
    this.status();
  }

  private endShiftIfDone() {
    if (this.practice?.active || this.phase !== "shift") return;
    const left = this.run.frames.filter((f) => f.shift === this.shift && !this.handled.has(f.k));
    if (left.length || this.carry) return;
    this.shift++;
    this.status();
    if (this.shift >= this.run.shifts.length) return this.finish();
    this.say("Shift over. Next shift: read the brief and set the method.", "#ffe27a", 2600);
    this.brief();
  }

  private arrive(f: Frame) {
    const q = this.queues[f.port];
    const cap = this.practice?.active ? 9 : LEVELS[this.difficulty].buffer;
    const d = portDoor(f.port);
    if (q.length >= cap) {
      this.resolve(f, "LOST");
      this.sfx("break");
      this.say(`Port ${f.port}'s buffer is full: a frame was lost!`, "#ff8fa6", 2000);
      return;
    }
    const img = this.add.image(d.left ? d.x - 60 : d.x + 60, d.y, "sr-frame").setScale(ART_SCALE * 1.1).setDepth(8);
    const tag = this.add.text(img.x, img.y - 26, "", { fontFamily: MONO, fontSize: "10px", fontStyle: "700", color: "#ffe27a", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(9).setResolution(2);
    q.push({ f, img, tag, scanned: false });
    this.layoutQueue(f.port);
    this.sfx("spotted");
  }

  private layoutQueue(port: number) {
    const d = portDoor(port);
    this.queues[port].forEach((p, i) => {
      const x = d.left ? d.x + 34 + i * 40 : d.x - 34 - i * 40;
      this.tweens.add({ targets: p.img, x, y: d.y + 6, duration: 300 });
      this.tweens.add({ targets: p.tag, x, y: d.y - 20, duration: 300 });
      p.tag.setText(i === 0 ? `to …${p.f.dst.slice(-5)}` : "");
    });
  }

  /* ─────────────────────────── actions ─────────────────────────── */

  private use() {
    if (this.time.now < this.scanUntil) return;
    const near = (x: number, y: number, r: number) => Phaser.Math.Distance.Between(this.me.x, this.me.y, x, y) < r;
    if (near(LEVER.x, LEVER.y, 60)) {
      if (this.phase === "shift" && !this.practice?.active) return this.say("The method is set for the whole shift.", "#c8d6f0", 1600);
      this.setMode(this.mode === "SF" ? "CT" : "SF");
      if (this.practice?.active) this.pLever = true;
      this.sfx("reload");
      return this.say(this.mode === "SF" ? "Store-and-forward: every frame's CRC is checked before it leaves." : "Cut-through: frames leave as soon as the destination is read.", "#d9c4ff", 2000);
    }
    if (!this.carry) {
      for (let p = 1; p <= PORTS; p++) {
        const q = this.queues[p];
        if (q.length && near(q[0].img.x, q[0].img.y, 64)) return this.grab(p);
      }
      return;
    }
    const c = this.carry;
    if (near(SCANNER.x, SCANNER.y, 60)) return this.scan();
    const out = (value: string) => {
      if (this.mode === "SF" && !c.scanned && value !== "DROP") {
        this.sfx("bounce");
        return this.say("Store-and-forward: check the frame's CRC at the FCS scanner before it can leave.", "#ffb4c4", 2200);
      }
      this.send(value);
    };
    if (near(FLOOD.x, FLOOD.y, 74)) return out("FLOOD");
    if (near(BIN.x, BIN.y, 56)) return out("DROP");
    for (let p = 1; p <= PORTS; p++) {
      const d = portDoor(p);
      if (near(d.left ? d.x + 24 : d.x - 24, d.y, 70)) return out(`P${p}`);
    }
  }

  private grab(port: number) {
    const p = this.queues[port].shift()!;
    this.layoutQueue(port);
    this.carry = p;
    p.tag.setText("");
    this.sfx("eat");
    /* Learn: the source MAC and the port it came in on. */
    const had = this.table.get(p.f.src);
    this.table.set(p.f.src, p.f.port);
    if (had !== p.f.port) {
      this.drawBoard();
      this.float(BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h + 14, `learned ${p.f.src} → P${p.f.port}`, "#7dff9a");
    }
  }

  private scan() {
    const c = this.carry!;
    this.scanUntil = this.time.now + SCAN_MS;
    this.sfx("power");
    const bar = this.scanBar;
    const t0 = this.time.now;
    const ev = this.time.addEvent({
      delay: 30,
      loop: true,
      callback: () => {
        const k = Math.min(1, (this.time.now - t0) / SCAN_MS);
        bar.clear().fillStyle(0x04060c, 0.9).fillRect(SCANNER.x - 40, SCANNER.y - 52, 80, 10).fillStyle(0x7dfcff, 1).fillRect(SCANNER.x - 39, SCANNER.y - 51, 78 * k, 8);
        if (k >= 1) {
          ev.remove();
          bar.clear();
          c.scanned = true;
          if (c.f.damaged) {
            c.img.setTexture("sr-frame-bad");
            this.sfx("alarm");
            this.say("CRC ✗  This frame has errors.", "#ff6b8e", 2000);
          } else this.say("CRC ✓  The frame is good.", "#7dff9a", 1400);
        }
      },
    });
  }

  private send(value: string) {
    const c = this.carry!;
    this.carry = null;
    const img = c.img;
    c.tag.destroy();
    if (value === "FLOOD") {
      for (let p = 1; p <= PORTS; p++) {
        if (p === c.f.port) continue;
        const d = portDoor(p);
        const copy = this.add.image(FLOOD.x, FLOOD.y, img.texture.key).setScale(ART_SCALE).setDepth(8);
        this.tweens.add({ targets: copy, x: d.left ? d.x - 70 : d.x + 70, y: d.y, alpha: 0.2, duration: 600, onComplete: () => copy.destroy() });
      }
      img.destroy();
      this.sfx("power");
    } else if (value === "DROP") {
      this.tweens.add({ targets: img, x: BIN.x, y: BIN.y, scale: 0.1, duration: 300, onComplete: () => img.destroy() });
      this.sfx("break");
    } else {
      const d = portDoor(Number(value.slice(1)));
      this.tweens.add({ targets: img, x: d.left ? d.x - 80 : d.x + 80, y: d.y, duration: 380, onComplete: () => img.destroy() });
      this.sfx("reload");
    }
    this.resolve(c.f, value);
  }

  /** A frame is done (sent, flooded, dropped or lost). */
  private resolve(f: Frame, value: string) {
    if (this.practice?.active) {
      this.pDone++;
      return;
    }
    this.handled.add(f.k);
    const e: Entry = { kind: "frame", k: f.k, value };
    /* The right answer uses what the switch had learned before this frame (its own source doesn't matter for it). */
    const right = rightFor(this.run, f, this.table);
    this.entries.push(e);
    this.log(`${f.k}:${value}`);
    if (value !== right) this.review.push(this.reviewItem(e, right));
    this.refreshTicket();
    this.status();
    this.endShiftIfDone();
  }

  private reviewItem(e: Entry, right: string): ReviewItem {
    if (e.kind === "mode") {
      const kind = this.run.shifts[e.shift];
      return { title: `Shift ${e.shift + 1} (${SHIFTS[kind].title}): the forwarding method`, yours: describe(e.value), right: describe(right), why: lesson(this.run, e, right) };
    }
    const f = this.run.frames[e.k];
    return {
      title: `Shift ${f.shift + 1}: a frame from P${f.port} to ${f.dst}${f.damaged ? " (with errors)" : ""}`,
      yours: describe(e.value),
      right: describe(right),
      why: lesson(this.run, e, right),
    };
  }

  private finish() {
    if (this.phase === "done") return;
    this.phase = "done";
    this.startBtn.setVisible(false);
    this.ticket.setText("ALL SHIFTS DONE");
    this.ticketSub.setText("");
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.time.delayedCall(1400, () => showReview(this, this.bridge, this.review, LEVELS[this.difficulty].shifts * (LEVELS[this.difficulty].perShift + 1), () => this.bridge.emit("complete", undefined)));
  }

  private status() {
    const rows = replay(this.run, this.entries);
    const right = rows.filter(({ e, right: r }) => e.value === r).length;
    const total = LEVELS[this.difficulty].shifts * (LEVELS[this.difficulty].perShift + 1);
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${rows.length - right}` });
    this.bridge.emit("progress", { value: Math.min(1, rows.length / total), label: `Shift ${Math.min(this.shift + 1, this.run.shifts.length)}/${this.run.shifts.length}` });
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const h = this.run.hosts;
    this.pFrames = [
      { k: -1, shift: -1, port: 2, src: h[1].mac, dst: h[4].mac, damaged: false, at: 0.5 },
      { k: -2, shift: -1, port: 5, src: h[4].mac, dst: h[1].mac, damaged: false, at: 0 },
      { k: -3, shift: -1, port: 4, src: h[3].mac, dst: BROADCAST, damaged: false, at: 0 },
    ];
    this.setMode("CT");
    this.phase = "shift";
    this.startBtn.setVisible(false);
    this.arrive(this.pFrames[0]);
    const q = (p: number) => () => {
      const d = portDoor(p);
      return { x: d.left ? d.x + 4 : d.x - 120, y: d.y - 50, w: 116, h: 100 };
    };
    const door = (p: number) => () => {
      const d = portDoor(p);
      return { x: d.left ? d.x - 4 : d.x - 70, y: d.y - 56, w: 74, h: 112 };
    };
    const flood = () => ({ x: FLOOD.x - 80, y: FLOOD.y - 80, w: 160, h: 200 });
    const board = () => ({ x: BOARD.x - 10, y: BOARD.y - 10, w: BOARD.w + 20, h: BOARD.h + 20 });
    const lever = () => ({ x: LEVER.x - 60, y: LEVER.y - 50, w: 120, h: 110 });
    this.practice = new Practice(this, [
      { text: "You work inside a switch. Frames come in through the port doors. Walk (arrows / WASD) to the frame waiting at port 2 and press E to grab it.", focus: q(2), done: () => Boolean(this.carry) || this.pDone > 0 },
      { text: "Grabbing it taught the switch something: its SOURCE MAC is now on the MAC address table, on port 2 (it came in there). Read the frame's destination at the bottom of the screen.", focus: board, done: () => this.pStepAt(1) || this.pDone > 0 },
      { text: "Its destination isn't in the table yet (an unknown unicast), so a switch floods it: out every port except the one it came in on. Walk onto the FLOOD pad and press E.", focus: flood, done: () => this.pDone >= 1, enter: () => undefined },
      { text: "A reply came in at port 5. Grab it: its destination is PC-B's MAC, which the table learned on port 2. Take it to port 2's door and press E (forward it out that port only).", focus: door(2), enter: () => this.arrive(this.pFrames[1]), done: () => this.pDone >= 2 },
      { text: "One more at port 4: its destination is FF-FF-FF-FF-FF-FF, the broadcast address. Broadcasts (and multicasts: 01-00-5E… or 33-33…) are flooded too. Grab it and flood it.", focus: q(4), enter: () => this.arrive(this.pFrames[2]), done: () => this.pDone >= 3 },
      { text: "Before every real shift, read the brief and set the METHOD LEVER (E): store-and-forward checks each frame's CRC at the FCS scanner first (bin the bad ones); cut-through is fastest. Flip it once now.", focus: lever, done: () => this.pLever },
    ], () => {
      this.practice = null;
      for (const q2 of this.queues) {
        q2.forEach((p) => {
          p.img.destroy();
          p.tag.destroy();
        });
        q2.length = 0;
      }
      if (this.carry) {
        this.carry.img.destroy();
        this.carry.tag.destroy();
        this.carry = null;
      }
      this.table.clear();
      this.drawBoard();
      this.setMode("SF");
      this.say("Practice over. The real shifts start now: graded from here.", "#ffe27a", 3000);
      this.brief();
    });
    this.refreshTicket();
  }

  private pStepTimes: number[] = [];
  private pStepAt(i: number) {
    if (this.pStepTimes[i] === undefined) this.pStepTimes[i] = this.time.now;
    return this.time.now - this.pStepTimes[i] > 3500;
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, delta: number) {
    if (!this.cfg.seed || !this.keys || this.phase === "done") return;
    this.practice?.update();
    const playing = this.ready && this.inputOn;
    if (!playing) return;
    const dt = Math.min(0.05, delta / 1000);
    const k = this.keys;
    const t = this.bridge.input;
    const use = k.E.isDown || k.SPACE.isDown || this.bridge.consumeInteract();
    if (use && !this.prevUse) this.use();
    this.prevUse = Boolean(use);
    if (Phaser.Input.Keyboard.JustDown(k.ENTER) && this.phase === "brief") this.openShift(false);

    /* Frames arrive on schedule. */
    if (this.phase === "shift" && !this.practice?.active) {
      this.clock += dt;
      while (this.pending.length && this.pending[0].at <= this.clock) this.arrive(this.pending.shift()!);
    }

    /* Move. */
    let dx = 0;
    let dy = 0;
    if (time > this.scanUntil) {
      if (k.LEFT.isDown || k.A.isDown) dx -= 1;
      if (k.RIGHT.isDown || k.D.isDown) dx += 1;
      if (k.UP.isDown || k.W.isDown) dy -= 1;
      if (k.DOWN.isDown || k.S.isDown) dy += 1;
      if (Math.abs(t.x) > 0.25) dx = t.x;
      if (Math.abs(t.y) > 0.25) dy = t.y;
    }
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const nx = Phaser.Math.Clamp(this.me.x + (dx / Math.max(1, len)) * SPEED * dt, ROOM.x + R, ROOM.x + ROOM.w - R);
      const ny = Phaser.Math.Clamp(this.me.y + (dy / Math.max(1, len)) * SPEED * dt, BOARD.y + BOARD.h + 24, ROOM.y + ROOM.h - R);
      this.me.setPosition(nx, ny).setFlipX(dx < 0).setAngle(Math.sin(time / 70) * 7);
      if (time > this.nextDust) {
        this.nextDust = time + 110;
        const d = this.add.circle(this.me.x, this.me.y + 20, 4, 0xc8d6f0, 0.5).setDepth(8);
        this.tweens.add({ targets: d, radius: 10, alpha: 0, duration: 380, onComplete: () => d.destroy() });
      }
    } else this.me.setAngle(0);
    if (this.carry) this.carry.img.setPosition(this.me.x, this.me.y - 34).setDepth(11);

    /* Bottom readout. */
    const c = this.carry;
    const ct = c
      ? `CARRYING  in on P${c.f.port}   from ${c.f.src}   to ${c.f.dst}${this.mode === "SF" ? (c.scanned ? (c.f.damaged ? "   CRC ✗" : "   CRC ✓") : "   CRC not checked") : ""}`
      : "Hands free.";
    if (this.carryText.text !== ct) this.carryText.setText(ct);
    const hint = this.nextStep();
    if (this.hint.text !== hint) this.hint.setText(hint);
  }

  private nextStep() {
    if (this.phase === "brief") return "▸ Read the brief, flip the METHOD LEVER (E) if needed, then press Enter or Open the ports.";
    if (!this.carry) return "▸ Grab the next frame at a port door (E). Don't let the buffers fill up.";
    if (this.mode === "SF" && !this.carry.scanned) return "▸ Store-and-forward: check the CRC at the FCS scanner (E), then send it.";
    return "▸ Send it: E at a port door, on the FLOOD pad, or at the DISCARD bin.";
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private float(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: MONO, fontSize: "12px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(20).setResolution(2);
    this.tweens.add({ targets: t, y: y + 20, alpha: 0, delay: 900, duration: 700, onComplete: () => t.destroy() });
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

