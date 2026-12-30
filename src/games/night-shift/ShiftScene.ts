import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  exec, isDifficulty, isFixed, lesson, LEVELS, MAX_CMD, NIGHT_LEN, powerCut, prompt, readLog, replay, startNet,
  type Difficulty, type Incident, type Kind, type Line, type Net, type Night,
} from "@/lib/skill/night-shift";
import { ART_SCALE, PANO_W } from "./art";
import { makeArt } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   NIGHT SHIFT (Module 8: Basic Router Configuration), a Five Nights at
   Freddy's-style survival game, single player

   You sit in the network room from 12 AM to 6 AM. Look left / right
   (mouse at the screen edges, or A / D, ← / →): the hallway door with
   its DOOR and LIGHT buttons on the left, the server rack and the
   cable-duct vent on the right. SPACE flips the camera tablet up
   (CAM 1–5; CAM 5 is the network status board with the open tickets).
   T opens R1's console on the laptop (Shift+Tab or the tabs switch to
   S1; ✕ Close laptop or a click outside closes it). Q / E close the door / vent, Z / C turn their
   lights on.

   Tickets open through the night; each sends a gremlin creeping cam by
   cam towards the door or the vent. Fix the problem with real IOS
   commands and it flees. A closed door or vent holds it back but
   drains power. If it gets in: a scare, and that ticket counts as not
   fixed. Near dawn the power cuts: R1 reboots into its startup-config.
   The review at the end shows the fix for every ticket missed.
   ══════════════════════════════════════════════════════════════ */

const W = 1280;
const H = 720;
const PAN_MAX = PANO_W - W;
const FONT = "Inter, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, monospace";
const LOG_CAP = 520;

type Side = "L" | "R";
type Threat = { inc: Incident; side: Side; g: string; p: number; state: "open" | "fixed" | "breach" };
const GREMLIN: Record<Exclude<Kind, "SAVE">, string> = {
  DOWN: "linkless", WRONGIP: "linkless", IPV6: "linkless", SWGW: "linkless",
  CONSOLE: "crawler", VTY: "phantom", ENABLE: "phantom", ENCRYPT: "phantom", BANNER: "auditor", HOSTNAME: "auditor",
};
const CAMS = [
  { key: "lobby", name: "CAM 1 · LOBBY" },
  { key: "hall", name: "CAM 2 · WEST HALL" },
  { key: "closet", name: "CAM 3 · WIRING CLOSET" },
  { key: "duct", name: "CAM 4 · CABLE DUCT" },
  { key: "status", name: "CAM 5 · NETWORK STATUS" },
];
/* Where a gremlin shows on camera at each stage: [cam index, x, y, scale]. */
const PATH: Record<Side, [number, number, number, number][]> = {
  L: [[0, 470, 420, 0.32], [1, 480, 330, 0.2], [1, 330, 420, 0.42]],
  R: [[2, 520, 420, 0.3], [3, 480, 300, 0.18], [3, 500, 380, 0.4]],
};
const stageOf = (p: number) => (p < 0.3 ? 0 : p < 0.55 ? 1 : p < 0.8 ? 2 : 3);
const clockText = (m: number) => {
  const h = Math.floor(m / 60);
  return `${h === 0 ? 12 : h} AM`;
};

export class ShiftScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private night!: Night;
  private net!: Net;
  private threats: Threat[] = [];
  private closed = new Map<number, boolean>();
  private review: ReviewItem[] = [];
  private logCount = 0;

  private clock = 0;
  private power = 100;
  private over = false;
  private scaring = false;
  private cutDone = false;

  /* The room. */
  private pan = PAN_MAX / 2;
  private room!: Phaser.GameObjects.Container;
  private doorClosed = { L: false, R: false };
  private lightOn = { L: false, R: false };
  private lightTimer = { L: 0, R: 0 };
  private doorSprite!: Phaser.GameObjects.Image;
  private ventSprite!: Phaser.GameObjects.Image;
  private dark = {} as Record<Side, Phaser.GameObjects.Rectangle>;
  private glowRect = {} as Record<Side, Phaser.GameObjects.Rectangle>;
  private atDoor = {} as Record<Side, Phaser.GameObjects.Image>;
  private btns: Record<string, Phaser.GameObjects.Image> = {};
  private masks: Phaser.GameObjects.Graphics[] = [];
  private blackout!: Phaser.GameObjects.Rectangle;

  /* HUD. */
  private hudClock!: Phaser.GameObjects.Text;
  private hudPower!: Phaser.GameObjects.Text;
  private hudTickets!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private tab!: Phaser.GameObjects.Image;

  /* Tablet. */
  private tablet!: Phaser.GameObjects.Container;
  private tabletUp = false;
  private cam = 4;
  private feed!: Phaser.GameObjects.Image;
  private feedGremlins: Phaser.GameObjects.Image[] = [];
  private feedGrain!: Phaser.GameObjects.Image;
  private feedName!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private camBtns: Phaser.GameObjects.Text[] = [];

  /* Terminal. */
  private term!: Phaser.GameObjects.Container;
  private termOpen = false;
  private dev: "R" | "S" = "R";
  private lines: Record<"R" | "S", Line[]> = { R: [], S: [] };
  private typed = "";
  private history: string[] = [];
  private histAt = -1;
  private termLines: Phaser.GameObjects.Text[] = [];
  private termTabs: Phaser.GameObjects.Text[] = [];
  private termTickets!: Phaser.GameObjects.Text;
  private caretOn = true;

  private held = new Set<string>();
  /* Practice (never graded or logged; the clock waits). */
  private practice: Practice | null = null;
  private pDoor = false;
  private pTablet = 0;
  private lastStatus = -1;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "ns-play" });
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
    const saved = this.cfg.log ?? [];
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = readLog(saved).difficulty ?? (isDifficulty(picked) ? picked : "easy");
    if (!readLog(saved).difficulty) this.log(`d:${this.difficulty}`);
    /* A reload replays what was typed; the night resumes after the last closed ticket. */
    const r = replay(this.cfg.seed, saved, this.difficulty);
    this.night = r.night;
    this.net = r.net;
    this.logCount = saved.length;
    for (const [k, ok] of r.results) {
      this.closed.set(k, ok);
      const inc = this.night.incidents[k];
      if (!ok) this.review.push(this.reviewItem(inc));
      this.clock = Math.max(this.clock, inc.kind === "SAVE" ? this.night.powerCut : inc.at);
      if (inc.kind === "SAVE") this.cutDone = true;
    }
    this.lines.R.push({ text: `${prompt(this.net.R)}`, tone: "dim" });

    this.buildRoom();
    this.buildHud();
    this.buildTablet();
    this.buildTerminal();
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));
    this.input.keyboard!.on("keydown", (e: KeyboardEvent) => this.onKey(e));
    this.input.keyboard!.on("keyup", (e: KeyboardEvent) => this.held.delete(e.key.toLowerCase()));
    this.time.addEvent({ delay: 530, loop: true, callback: () => {
      this.caretOn = !this.caretOn;
      if (this.termOpen) this.drawTerm();
    } });
    this.time.addEvent({ delay: 120, loop: true, callback: () => this.tablet.visible && this.feedGrain.setFlipX(Math.random() < 0.5).setFlipY(Math.random() < 0.5).setAlpha(0.6 + Math.random() * 0.3) });

    if (this.closed.size === 0 && saved.filter((l) => l.startsWith("c:")).length === 0) this.startPractice();
    else this.toastSay(`NIGHT ${this.difficulty === "easy" ? 1 : this.difficulty === "medium" ? 2 : 3} · 12 AM. Survive until 6 AM.`, "#ffe27a", 4200);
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

  /* ─────────────────────────── building ─────────────────────────── */

  private buildRoom() {
    this.room = this.add.container(0, 0);
    this.room.add(this.add.image(0, 0, "ns-room").setOrigin(0).setScale(ART_SCALE));
    /* Gremlins standing in the doorway / vent (behind the darkness). */
    this.atDoor.L = this.add.image(240, 395, "ns-g-linkless").setScale(0.72).setVisible(false);
    this.atDoor.R = this.add.image(1615, 470, "ns-g-crawler").setScale(0.36).setVisible(false);
    this.glowRect.L = this.add.rectangle(125, 145, 230, 415, 0xfff3c0, 0.16).setOrigin(0).setVisible(false);
    this.glowRect.R = this.add.rectangle(1545, 365, 140, 170, 0xfff3c0, 0.16).setOrigin(0).setVisible(false);
    this.dark.L = this.add.rectangle(125, 145, 230, 415, 0x000000, 0.9).setOrigin(0);
    this.dark.R = this.add.rectangle(1545, 365, 140, 170, 0x000000, 0.9).setOrigin(0);
    this.doorSprite = this.add.image(125, 145 - 415, "ns-door").setOrigin(0).setScale(ART_SCALE);
    this.ventSprite = this.add.image(1545, 365 - 170, "ns-vent").setOrigin(0).setScale(ART_SCALE);
    this.room.add([this.atDoor.L, this.atDoor.R, this.glowRect.L, this.glowRect.R, this.dark.L, this.dark.R, this.doorSprite, this.ventSprite]);
    for (const [spr, x, y, w, h] of [[this.doorSprite, 125, 145, 230, 415], [this.ventSprite, 1545, 365, 140, 170]] as const) {
      const g = this.make.graphics({});
      g.fillRect(x, y, w, h);
      spr.setMask(g.createGeometryMask());
      g.setData("x0", 0);
      this.masks.push(g);
    }
    const btn = (key: string, tex: string, x: number, y: number, fn: () => void) => {
      const b = this.add.image(x, y, tex, "off").setScale(0.36).setInteractive({ useHandCursor: true });
      b.on("pointerdown", fn);
      this.btns[key] = b;
      this.room.add(b);
    };
    btn("doorL", "ns-btn-door", 62, 315, () => this.toggleDoor("L"));
    btn("lightL", "ns-btn-light", 62, 372, () => this.toggleLight("L"));
    btn("doorR", "ns-btn-door", 1747, 415, () => this.toggleDoor("R"));
    btn("lightR", "ns-btn-light", 1747, 472, () => this.toggleLight("R"));
    const lap = this.add.image(900, 410, "ns-laptop").setScale(ART_SCALE).setInteractive({ useHandCursor: true });
    lap.on("pointerdown", () => this.openTerm());
    this.room.add(lap);
    this.blackout = this.add.rectangle(W / 2, H / 2, W * 3, H * 3, 0x000000, 0).setDepth(90);
  }

  private buildHud() {
    const t = (x: number, y: number, s: string, size: number, color: string) =>
      this.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "900", color, stroke: "#04060c", strokeThickness: 5 }).setDepth(60).setResolution(2);
    this.hudClock = t(24, 104, "", 30, "#ffffff");
    this.hudPower = t(W - 24, 104, "", 18, "#ffffff").setOrigin(1, 0);
    this.hudTickets = t(24, H - 44, "", 14, "#ffd23d");
    this.toast = t(W / 2, 112, "", 18, "#ffffff").setOrigin(0.5, 0).setAlpha(0).setDepth(95);
    this.add.text(W / 2, H - 98, "◀ ▶  look around (mouse at the edges, A / D)   ·   T console   ·   Q / E door / vent   ·   Z / C lights", { fontFamily: FONT, fontSize: "11px", fontStyle: "700", color: "#8fa7c4", stroke: "#04060c", strokeThickness: 3 }).setOrigin(0.5).setDepth(60).setResolution(2);
    this.tab = this.add.image(W / 2, H - 36, "ns-tab").setScale(ART_SCALE).setDepth(61).setInteractive({ useHandCursor: true });
    this.tab.on("pointerdown", () => this.toggleTablet());
  }

  private buildTablet() {
    this.tablet = this.add.container(0, 0).setDepth(70).setVisible(false);
    const bg = this.add.rectangle(W / 2, H / 2, W, H, 0x05070a, 0.96);
    const frame = this.add.rectangle(40 + 480, 120 + 270, 968, 548).setStrokeStyle(4, 0x3a4450);
    this.feed = this.add.image(40, 120, "ns-cam-lobby").setOrigin(0);
    for (let i = 0; i < 4; i++) this.feedGremlins.push(this.add.image(0, 0, "ns-g-linkless").setVisible(false).setTint(0x9fc8a8));
    this.feedGrain = this.add.image(40 + 480, 120 + 270, "ns-grain").setAlpha(0.7);
    this.feedName = this.add.text(56, 134, "", { fontFamily: MONO, fontSize: "18px", fontStyle: "700", color: "#e9fbff" }).setResolution(2);
    const rec = this.add.text(980, 134, "● REC", { fontFamily: MONO, fontSize: "16px", fontStyle: "700", color: "#ff3d71" }).setOrigin(1, 0).setResolution(2);
    this.tweens.add({ targets: rec, alpha: 0.2, yoyo: true, repeat: -1, duration: 600 });
    this.statusText = this.add.text(64, 172, "", { fontFamily: MONO, fontSize: "15px", color: "#7dff9a", lineSpacing: 6, wordWrap: { width: 900 } }).setResolution(2);
    this.tablet.add([bg, frame, this.feed, ...this.feedGremlins, this.feedGrain, this.feedName, rec, this.statusText]);
    CAMS.forEach((c, i) => {
      const b = this.add.text(1040, 140 + i * 74, c.name.replace(" · ", "\n"), { fontFamily: MONO, fontSize: "14px", fontStyle: "700", color: "#e9fbff", backgroundColor: "#1a2236", padding: { x: 10, y: 8 }, fixedWidth: 210 }).setResolution(2).setInteractive({ useHandCursor: true });
      b.on("pointerdown", () => this.setCam(i));
      this.camBtns.push(b);
      this.tablet.add(b);
    });
    this.tablet.add(this.add.text(1040, 520, "1–5 switch cams\nSPACE put it down", { fontFamily: FONT, fontSize: "12px", fontStyle: "700", color: "#8fa7c4", lineSpacing: 4 }).setResolution(2));
  }

  private buildTerminal() {
    this.term = this.add.container(0, 0).setDepth(80).setVisible(false);
    /* Clicking anywhere outside the laptop closes it (Esc also leaves fullscreen, so it's not the only way). */
    const outside = this.add.rectangle(W / 2, H / 2, W * 3, H * 3, 0x000000, 0.35).setInteractive();
    outside.on("pointerdown", () => this.closeTerm());
    const bezel = this.add.rectangle(W / 2, H / 2 + 20, 1160, 600, 0x141820).setStrokeStyle(6, 0x2a3240).setInteractive();
    const screen = this.add.rectangle(70, 130, 780, 520, 0x021208).setOrigin(0).setStrokeStyle(2, 0x0c4a2a);
    const side = this.add.rectangle(862, 130, 348, 520, 0x0b1020).setOrigin(0).setStrokeStyle(2, 0x2a3a5a);
    this.term.add([outside, bezel, screen, side]);
    (["R", "S"] as const).forEach((k, i) => {
      const t = this.add.text(76 + i * 120, 98, k === "R" ? " R1 router " : " S1 switch ", { fontFamily: MONO, fontSize: "15px", fontStyle: "700", color: "#021208", backgroundColor: "#7dff9a", padding: { x: 6, y: 4 } }).setResolution(2).setInteractive({ useHandCursor: true });
      t.on("pointerdown", () => this.switchDev(k));
      this.termTabs.push(t);
      this.term.add(t);
    });
    this.term.add(this.add.text(W - 200, 102, "Shift+Tab switch device · Ctrl+Z end", { fontFamily: FONT, fontSize: "12px", fontStyle: "700", color: "#8fa7c4" }).setOrigin(1, 0).setResolution(2));
    const close = this.add.text(W - 70, 96, "✕ Close laptop", { fontFamily: FONT, fontSize: "14px", fontStyle: "900", color: "#021208", backgroundColor: "#ffd23d", padding: { x: 10, y: 5 } }).setOrigin(1, 0).setResolution(2).setInteractive({ useHandCursor: true });
    close.on("pointerdown", () => this.closeTerm());
    this.term.add(close);
    for (let i = 0; i < 25; i++) {
      const t = this.add.text(82, 140 + i * 20, "", { fontFamily: MONO, fontSize: "14px", color: "#7dff9a" }).setResolution(2);
      this.termLines.push(t);
      this.term.add(t);
    }
    this.termTickets = this.add.text(876, 142, "", { fontFamily: FONT, fontSize: "13px", fontStyle: "700", color: "#e9fbff", lineSpacing: 5, wordWrap: { width: 322 } }).setResolution(2);
    this.term.add(this.termTickets);
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const pan0 = this.pan;
    /* Spotlights follow the room as it pans (room objects sit at x - pan). */
    const inRoom = (x: number, y: number, w: number, h: number) => {
      const sx = x - this.pan;
      if (sx + w < 30) return { x: 0, y: 150, w: 70, h: 420 };
      if (sx > W - 30) return { x: W - 70, y: 150, w: 70, h: 420 };
      return { x: sx, y, w, h };
    };
    const laptop = () => (this.termOpen ? { x: 70, y: 130, w: 780, h: 520 } : inRoom(720, 300, 360, 220));
    const side = () => (this.termOpen ? { x: 866, y: 300, w: 340 } : null);
    this.practice = new Practice(this, [
      { text: "You're in the network room until 6 AM (the clock is stopped for this practice). Look around: move the mouse to the left or right edge of the screen, or hold A / D. (If the laptop is open, close it first: ✕ Close laptop, or click outside it.)", focus: () => ({ x: W / 2 - 340, y: H - 112, w: 680, h: 30 }), done: () => Math.abs(this.pan - pan0) > 150 },
      { text: "The hallway door is on the left, the cable-duct vent on the right. With the laptop closed, press Q to close the door (E for the vent), then Q again to open it. A closed door holds gremlins back but drains power. Z / C turn the lights on to see who's there.", focus: () => inRoom(40, 140, 320, 420), done: () => this.pDoor },
      { text: "Press Space for the camera tablet: CAM 1–4 show the gremlins creeping closer, CAM 5 lists the open tickets. Press Space again to put it down.", focus: () => (this.tabletUp ? { x: 1030, y: 130, w: 200, h: 380 } : { x: W / 2 - 160, y: H - 64, w: 320, h: 56 }), panel: () => (this.tabletUp ? { x: 1030, y: 560, w: 230 } : null), done: () => this.pTablet >= 2 },
      { text: "Press T to open R1's console on the laptop. Type enable and press Enter (the prompt changes from R1> to R1#).", focus: laptop, panel: side, done: () => this.net.R.mode !== "user" },
      { text: "Now type show ip interface brief (or sh ip int br) and press Enter: it lists R1's interfaces, their addresses and whether each is up. Tickets are fixed by typing commands like these; ? lists what a mode can do. Close the laptop with ✕ Close laptop (or click outside it).", focus: laptop, panel: side, done: () => this.history.some((h) => /^sh(o(w)?)?\s+ip\s+int/i.test(h) && /br/i.test(h)) },
    ], () => {
      this.practice = null;
      /* Nothing from the practice counts or carries over. */
      this.net = startNet(this.night);
      this.lines = { R: [{ text: prompt(this.net.R), tone: "dim" }], S: [] };
      this.history = [];
      this.typed = "";
      this.power = 100;
      if (this.doorClosed.L) this.toggleDoor("L");
      if (this.doorClosed.R) this.toggleDoor("R");
      this.drawTerm();
      this.toastSay(`NIGHT ${this.difficulty === "easy" ? 1 : this.difficulty === "medium" ? 2 : 3} · 12 AM. The real night starts now. Survive until 6 AM.`, "#ffe27a", 4600);
    }, { box: () => (this.termOpen ? { x: 866, y: 300, w: 340 } : this.tabletUp ? { x: 1030, y: 560, w: 230 } : null) });
  }

  /* ─────────────────────────── loop ─────────────────────────── */

  update(_t: number, delta: number) {
    if (!this.cfg.seed || this.over || !this.room) return;
    const running = this.ready && this.inputOn && !this.scaring;
    const dt = Math.min(delta, 60) / 1000;
    /* Looking around. */
    if (!this.termOpen && !this.tabletUp && this.ready && this.inputOn) {
      const p = this.input.activePointer;
      const wp = this.cameras.main.getWorldPoint(p.x, p.y);
      let v = 0;
      if (this.held.has("a") || this.held.has("arrowleft")) v = -1;
      else if (this.held.has("d") || this.held.has("arrowright")) v = 1;
      else if (p.isDown || this.sys.game.device.input.touch === false) {
        if (wp.x < W * 0.16 && wp.y > 60 && wp.y < H - 70) v = -1;
        else if (wp.x > W * 0.84 && wp.y > 60 && wp.y < H - 70) v = 1;
      }
      this.pan = Phaser.Math.Clamp(this.pan + v * 620 * dt, 0, PAN_MAX);
    }
    this.room.x = -this.pan;
    this.masks.forEach((g) => (g.x = -this.pan));
    if (this.practice?.active) {
      this.practice.update();
      this.drawRoom();
      this.drawHud();
      return;
    }
    if (!running) return;

    /* The clock: one game minute per second. */
    this.clock += dt;
    const lv = LEVELS[this.difficulty];
    for (const inc of this.night.incidents) {
      if (inc.at <= this.clock && !this.closed.has(inc.k) && !this.threats.some((t) => t.inc.k === inc.k)) this.openIncident(inc);
    }
    /* Power. */
    const use = 1 + (this.doorClosed.L ? 3 : 0) + (this.doorClosed.R ? 3 : 0) + (this.tabletUp ? 1 : 0) + (this.lightOn.L ? 1.5 : 0) + (this.lightOn.R ? 1.5 : 0);
    if (this.power > 0) {
      this.power = Math.max(0, this.power - use * 0.075 * dt);
      if (this.power === 0) this.outOfPower();
    }
    for (const s of ["L", "R"] as Side[]) {
      if (this.lightOn[s] && (this.lightTimer[s] -= delta) <= 0) this.toggleLight(s, false);
    }
    /* Gremlins creep. */
    for (const th of this.threats) {
      if (th.state !== "open" || th.inc.kind === "SAVE") continue;
      const before = stageOf(th.p);
      if (before === 3 && this.doorClosed[th.side]) {
        if (Math.random() < dt * 0.6) this.sfx("hit");
        continue;
      }
      th.p = Math.min(1, th.p + dt / lv.creep);
      if (stageOf(th.p) === 3 && before !== 3) this.sfx("threat");
      if (th.p >= 1) this.breach(th);
    }
    /* The storm. */
    const save = this.night.incidents.find((i) => i.kind === "SAVE")!;
    if (!this.cutDone && this.clock >= this.night.powerCut) this.doPowerCut(save);
    if (this.clock >= NIGHT_LEN) this.endNight();
    this.drawRoom();
    if (this.tabletUp) this.drawTablet();
    if (Math.floor(this.clock / 15) !== this.lastStatus) {
      this.lastStatus = Math.floor(this.clock / 15);
      this.status();
    }
    this.drawHud();
  }

  /* ─────────────────────────── incidents ─────────────────────────── */

  private openIncident(inc: Incident) {
    if (inc.kind === "SAVE") {
      this.threats.push({ inc, side: "L", g: "", p: 0, state: "open" });
      this.toastSay("⚡ STORM WARNING: the power will cut before dawn. R1 will reboot.", "#ffd23d", 5000);
      this.sfx("alarm");
      this.status();
      return;
    }
    const side: Side = inc.k % 2 ? "R" : "L";
    const th: Threat = { inc, side, g: GREMLIN[inc.kind], p: 0, state: "open" };
    this.threats.push(th);
    this.sfx("spotted");
    this.toastSay(`☎ NEW TICKET: ${inc.ticket}`, "#ffe27a", 4000);
    /* Fixed before it even opened? */
    if (isFixed(this.night, inc, this.net)) this.fix(th);
    this.status();
  }

  private checkFixes() {
    for (const th of this.threats) {
      if (th.state === "open" && th.inc.kind !== "SAVE" && isFixed(this.night, th.inc, this.net)) this.fix(th);
    }
  }

  private fix(th: Threat) {
    th.state = "fixed";
    this.close(th.inc, true, "FIX");
    this.sfx("power");
    this.toastSay(`✓ FIXED: ${th.inc.ticket}. Something scurries away…`, "#7dff9a", 3400);
  }

  private breach(th: Threat) {
    th.state = "breach";
    this.close(th.inc, false, "LATE");
    this.scare(th.g);
  }

  private close(inc: Incident, _fixedNow: boolean, tag: "FIX" | "LATE") {
    if (this.closed.has(inc.k)) return;
    const ok = isFixed(this.night, inc, this.net);
    this.closed.set(inc.k, ok);
    this.log(`${inc.k}:${tag}`);
    if (!ok) this.review.push(this.reviewItem(inc));
    this.status();
  }

  private reviewItem(inc: Incident): ReviewItem {
    const l = lesson(this.night, inc);
    return {
      title: `${clockText(inc.at)} · ${inc.ticket}`,
      yours: inc.kind === "SAVE" ? "Not saved when the power cut." : "Not fixed in time.",
      right: l.fix,
      why: l.why,
    };
  }

  private scare(g: string) {
    this.scaring = true;
    this.closeTerm();
    if (this.tabletUp) this.toggleTablet();
    const img = this.add.image(W / 2, H / 2 + 40, `ns-g-${g}`).setDepth(98).setScale(0.6);
    const red = this.add.rectangle(W / 2, H / 2, W * 3, H * 3, 0xff0030, 0.35).setDepth(97);
    this.sfx("alarm");
    this.cameras.main.shake(900, 0.02);
    this.tweens.add({ targets: img, scale: 1.7, duration: 260, ease: "Back.Out" });
    this.time.delayedCall(1300, () => {
      this.tweens.add({ targets: [img, red], alpha: 0, duration: 300, onComplete: () => {
        img.destroy();
        red.destroy();
        this.scaring = false;
        this.toastSay("It got in. That ticket stays broken.", "#ff6b8e", 3200);
      } });
    });
  }

  private doPowerCut(save: Incident) {
    this.cutDone = true;
    const th = this.threats.find((t) => t.inc.k === save.k);
    if (th) th.state = isFixed(this.night, save, this.net) ? "fixed" : "breach";
    this.close(save, false, isFixed(this.night, save, this.net) ? "FIX" : "LATE");
    const lost = JSON.stringify(this.net.R.start) !== JSON.stringify(this.net.R.run);
    this.net = powerCut(this.net);
    this.lines.R.push({ text: "" }, { text: "%SYS-5-RELOAD: power failure. Reloading...", tone: "err" }, { text: "System Bootstrap, Version 15.x", tone: "dim" }, { text: "Loading startup-config from NVRAM... [OK]", tone: "dim" }, { text: prompt(this.net.R), tone: "dim" });
    this.closeTerm();
    if (this.tabletUp) this.toggleTablet();
    this.blackout.setAlpha(1);
    this.sfx("explode");
    this.tweens.add({ targets: this.blackout, alpha: 0, delay: 1800, duration: 900 });
    this.time.delayedCall(1900, () => this.toastSay(lost ? "⚡ POWER CUT. R1 rebooted… and its unsaved changes are gone." : "⚡ POWER CUT. R1 rebooted with everything you saved.", lost ? "#ff9fb4" : "#7dff9a", 4200));
  }

  private outOfPower() {
    this.doorClosed = { L: false, R: false };
    this.lightOn = { L: false, R: false };
    if (this.tabletUp) this.toggleTablet();
    this.sfx("break");
    this.toastSay("POWER 0%. The doors are open and the lights are dead. Only the laptop's battery is left.", "#ff9fb4", 5000);
  }

  private endNight() {
    if (this.over) return;
    for (const th of this.threats) if (th.state === "open") this.close(th.inc, false, "LATE");
    for (const inc of this.night.incidents) if (!this.closed.has(inc.k)) this.close(inc, false, "LATE");
    this.over = true;
    this.closeTerm();
    if (this.tabletUp) this.toggleTablet();
    const right = [...this.closed.values()].filter(Boolean).length;
    const six = this.add.text(W / 2, H / 2 - 20, "6 AM", { fontFamily: FONT, fontSize: "96px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 10 }).setOrigin(0.5).setDepth(99).setAlpha(0);
    const sub = this.add.text(W / 2, H / 2 + 60, `Shift over · ${right}/${this.night.incidents.length} tickets fixed in time`, { fontFamily: FONT, fontSize: "20px", fontStyle: "900", color: "#ffe27a", stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(99).setAlpha(0);
    this.tweens.add({ targets: [six, sub], alpha: 1, duration: 600 });
    this.sfx("power");
    this.bridge.emit("progress", { value: 1, label: "6 AM" });
    this.time.delayedCall(3000, () => {
      six.destroy();
      sub.destroy();
      showReview(this, this.bridge, this.review, this.night.incidents.length, () => this.bridge.emit("complete", undefined));
    });
  }

  /* ─────────────────────────── controls ─────────────────────────── */

  private onKey(e: KeyboardEvent) {
    if (!this.cfg.seed || this.over || !this.ready || !this.inputOn || this.scaring) return;
    if (this.termOpen) {
      this.termKey(e);
      return;
    }
    const k = e.key.toLowerCase();
    this.held.add(k);
    if (k === " " || k === "spacebar") {
      e.preventDefault();
      this.toggleTablet();
    } else if (k === "t") this.openTerm();
    else if (k === "q") this.toggleDoor("L");
    else if (k === "e") this.toggleDoor("R");
    else if (k === "z") this.toggleLight("L");
    else if (k === "c") this.toggleLight("R");
    else if (this.tabletUp && /^[1-5]$/.test(k)) this.setCam(Number(k) - 1);
  }

  private toggleDoor(s: Side) {
    if (this.power <= 0 || this.scaring) return;
    this.doorClosed[s] = !this.doorClosed[s];
    if (this.practice?.active) this.pDoor = true;
    this.sfx("reload");
    const spr = s === "L" ? this.doorSprite : this.ventSprite;
    const top = s === "L" ? 145 : 365;
    const h = s === "L" ? 415 : 170;
    this.tweens.killTweensOf(spr);
    this.tweens.add({ targets: spr, y: this.doorClosed[s] ? top : top - h, duration: 220 });
    this.btns[`door${s}`].setFrame(this.doorClosed[s] ? "on" : "off");
  }

  private toggleLight(s: Side, on = !this.lightOn[s]) {
    if (on && (this.power <= 0 || this.scaring)) return;
    this.lightOn[s] = on;
    this.lightTimer[s] = 3500;
    this.btns[`light${s}`].setFrame(on ? "on" : "off");
    if (on) {
      this.sfx("bounce");
      const there = this.threats.some((t) => t.state === "open" && t.side === s && stageOf(t.p) === 3);
      if (there) this.sfx("threat");
    }
  }

  private toggleTablet() {
    if (this.scaring || (!this.tabletUp && this.power <= 0)) return;
    this.tabletUp = !this.tabletUp;
    this.tablet.setVisible(this.tabletUp);
    if (this.practice?.active) this.pTablet++;
    this.sfx("bounce");
    if (this.tabletUp) {
      this.closeTerm();
      this.setCam(this.cam);
    }
  }

  private setCam(i: number) {
    this.cam = i;
    this.camBtns.forEach((b, j) => b.setBackgroundColor(j === i ? "#2f6aa8" : "#1a2236"));
    this.feedName.setText(CAMS[i].name);
    this.drawTablet();
  }

  /* ─────────────────────────── terminal ─────────────────────────── */

  private openTerm() {
    if (this.scaring || this.over) return;
    if (this.tabletUp) {
      this.tabletUp = false;
      this.tablet.setVisible(false);
    }
    this.termOpen = true;
    this.term.setVisible(true);
    this.held.clear();
    this.drawTerm();
  }

  private closeTerm() {
    this.termOpen = false;
    this.term?.setVisible(false);
  }

  private switchDev(k: "R" | "S") {
    this.dev = k;
    if (!this.lines[k].length) this.lines[k].push({ text: prompt(this.net[k]), tone: "dim" });
    this.typed = "";
    this.drawTerm();
  }

  private termKey(e: KeyboardEvent) {
    e.preventDefault();
    const k = e.key;
    if (k === "Escape") return this.closeTerm();
    if (k === "Tab") {
      if (e.shiftKey) return this.switchDev(this.dev === "R" ? "S" : "R");
      this.complete();
    } else if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "Z")) {
      this.run("end");
    } else if (k === "Enter") {
      this.run(this.typed);
    } else if (k === "Backspace") {
      this.typed = this.typed.slice(0, -1);
    } else if (k === "ArrowUp") {
      if (this.history.length) {
        this.histAt = this.histAt < 0 ? this.history.length - 1 : Math.max(0, this.histAt - 1);
        this.typed = this.history[this.histAt];
      }
    } else if (k === "ArrowDown") {
      if (this.histAt >= 0) {
        this.histAt++;
        this.typed = this.histAt < this.history.length ? this.history[this.histAt] : "";
        if (this.histAt >= this.history.length) this.histAt = -1;
      }
    } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && this.typed.length < MAX_CMD) {
      this.typed += k;
    }
    this.caretOn = true;
    this.drawTerm();
  }

  private complete() {
    const words = this.typed.split(" ");
    const last = words[words.length - 1].toLowerCase();
    if (!last) return;
    const KW = ["enable", "configure", "terminal", "interface", "shutdown", "password", "password-encryption", "login", "hostname", "service", "banner", "motd", "secret", "address", "default-gateway", "running-config", "startup-config", "show", "brief", "copy", "console", "vty", "description", "ipv6", "gigabitethernet", "serial", "vlan", "write", "memory", "ping", "exit", "end", "route", "disable"];
    const hits = KW.filter((w) => w.startsWith(last));
    if (hits.length === 1 && (words.slice(0, -1).join(" ") + " " + hits[0]).trim().length < MAX_CMD) {
      words[words.length - 1] = hits[0];
      this.typed = words.join(" ") + " ";
    }
  }

  private run(raw: string) {
    const cmd = raw.trim().slice(0, MAX_CMD);
    this.typed = "";
    this.histAt = -1;
    if (!cmd) {
      this.lines[this.dev].push({ text: prompt(this.net[this.dev]) });
      this.drawTerm();
      return;
    }
    if (this.logCount >= LOG_CAP) {
      this.lines[this.dev].push({ text: "% Console buffer full.", tone: "err" });
      this.drawTerm();
      return;
    }
    this.history.push(cmd);
    const r = exec(this.net, this.dev, cmd);
    this.net = r.net;
    if (!this.practice?.active) this.log(`c:${this.dev}:${cmd}`);
    this.lines[this.dev].push(...r.out);
    if (this.lines[this.dev].length > 400) this.lines[this.dev] = this.lines[this.dev].slice(-300);
    this.sfx(r.out.some((l) => l.tone === "err") ? "hurt" : "bounce");
    if (!this.practice?.active) this.checkFixes();
    this.drawTerm();
  }

  /* ─────────────────────────── drawing ─────────────────────────── */

  private drawTerm() {
    if (!this.termOpen) return;
    this.termTabs.forEach((t, i) => {
      const on = (i === 0 ? "R" : "S") === this.dev;
      t.setBackgroundColor(on ? "#7dff9a" : "#0c2a18").setColor(on ? "#021208" : "#7dff9a");
    });
    const all = [...this.lines[this.dev]];
    /* The last line is the live prompt. */
    const live = `${prompt(this.net[this.dev])} ${this.typed}${this.caretOn ? "█" : " "}`;
    const shown = [...all, { text: live }].slice(-this.termLines.length);
    this.termLines.forEach((t, i) => {
      const l = shown[i];
      t.setText(l ? l.text : "").setColor(!l ? "#7dff9a" : l.tone === "err" ? "#ff8fa0" : l.tone === "ok" ? "#bfffcf" : l.tone === "dim" ? "#4fbf74" : "#7dff9a");
    });
    this.termTickets.setText(this.ticketList(true));
  }

  private ticketList(detail: boolean) {
    const open = this.threats.filter((t) => t.state === "open");
    const out: string[] = [`OPEN TICKETS (${open.length})`, ""];
    if (!open.length) out.push("Nothing open right now.");
    for (const th of open) {
      if (th.inc.kind === "SAVE") {
        const left = Math.max(0, Math.ceil(this.night.powerCut - this.clock));
        out.push(`⚡ ${th.inc.ticket}  (power cut in ${left}s)`);
      } else out.push(`● ${th.inc.ticket}${stageOf(th.p) === 3 ? "  ⚠ AT THE " + (th.side === "L" ? "DOOR" : "VENT") : ""}`);
      if (detail) out.push(th.inc.detail, "");
    }
    return out.join("\n");
  }

  private drawRoom() {
    for (const s of ["L", "R"] as Side[]) {
      const th = this.threats.find((t) => t.state === "open" && t.side === s && stageOf(t.p) === 3);
      const img = this.atDoor[s];
      if (th) img.setTexture(`ns-g-${th.g}`).setVisible(true);
      else img.setVisible(false);
      const lit = this.lightOn[s] && this.power > 0;
      this.glowRect[s].setVisible(lit);
      this.dark[s].setAlpha(lit ? 0.05 : 0.9);
    }
  }

  private drawTablet() {
    const cam = CAMS[this.cam];
    this.feedGremlins.forEach((g) => g.setVisible(false));
    if (cam.key === "status") {
      this.feed.setTexture("ns-cam-lobby").setTint(0x000000);
      this.feedGrain.setVisible(false);
      const R = this.net.R.run;
      const S = this.net.S.run;
      const linkLine = Object.entries(R.ifs).map(([n, i]) => `${n.replace("GigabitEthernet", "G").replace("Serial", "S")} ${i.up ? "■ UP  " : "□ DOWN"}`).join("   ");
      this.statusText.setText([
        `R1 "${R.hostname}"   S1 "${S.hostname}"`,
        linkLine,
        "",
        this.ticketList(false),
        "",
        "Details and the console: open the laptop (T).",
      ].join("\n"));
      return;
    }
    this.statusText.setText("");
    this.feed.setTexture(`ns-cam-${cam.key}`).clearTint();
    this.feedGrain.setVisible(true);
    let n = 0;
    for (const th of this.threats) {
      if (th.state !== "open" || th.inc.kind === "SAVE") continue;
      const st = stageOf(th.p);
      if (st > 2) continue;
      const [ci, x, y, sc] = PATH[th.side][st];
      if (ci !== this.cam || n >= this.feedGremlins.length) continue;
      this.feedGremlins[n++].setTexture(`ns-g-${th.g}`).setPosition(40 + x + (n - 1) * 70, 120 + y).setScale(sc).setVisible(true);
    }
    /* Static when something is moving close. */
    if (Math.random() < 0.04) this.feed.setTint(0x303030);
    else if (cam.key !== "status") this.feed.clearTint();
  }

  private drawHud() {
    this.hudClock.setText(`${clockText(Math.min(this.clock, NIGHT_LEN - 1))}\nNIGHT ${this.difficulty === "easy" ? 1 : this.difficulty === "medium" ? 2 : 3}`);
    const use = 1 + (this.doorClosed.L ? 1 : 0) + (this.doorClosed.R ? 1 : 0) + (this.tabletUp ? 1 : 0) + (this.lightOn.L || this.lightOn.R ? 1 : 0);
    this.hudPower.setText(`POWER ${Math.ceil(this.power)}%\nUSAGE ${"▮".repeat(use)}${"▯".repeat(5 - use)}`).setColor(this.power > 30 ? "#ffffff" : this.power > 10 ? "#ffd23d" : "#ff6b8e");
    const open = this.threats.filter((t) => t.state === "open").length;
    this.hudTickets.setText(open ? `☎ ${open} open ticket${open > 1 ? "s" : ""}: console (T) · CAM 5` : "");
  }

  private status() {
    const right = [...this.closed.values()].filter(Boolean).length;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.closed.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.clock / NIGHT_LEN), label: clockText(Math.min(this.clock, NIGHT_LEN - 1)) });
  }

  private toastSay(s: string, color: string, ms: number) {
    this.toast.setText(s).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.toast);
    this.tweens.add({ targets: this.toast, alpha: 0, delay: ms, duration: 400 });
  }

  private log(entry: string) {
    this.logCount++;
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
