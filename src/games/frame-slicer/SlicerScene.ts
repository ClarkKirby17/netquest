import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  BROADCAST, describe, isDifficulty, isRight, lesson, LEVELS, makeRun, MODE_INFO, readLog, rightText,
  type Cut, type Difficulty, type Frame, type Handle, type Mode, type Run,
} from "@/lib/skill/frame-slicer";
import { ARENA, BIN, BOARD, FLOOD, H, makeArt, PORT_X, SIDE, SOCKET_Y, TUBE_Y, W } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice, type Rect } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   FRAME SLICER (Module 9: Ethernet Switching), single player

   Frames fly up out of the port sockets as ribbons. Drag a frame's
   yellow SRC tag onto the MAC address table to learn it. Swipe across
   the ribbon to slice it where the shift's forwarding method stops
   reading. Then grab the sliced frame and fling it: into an OUT tube,
   the FLOOD ring or the BIN. Frames that fall back are lost. Every
   frame is graded once; during play a miss only says it was wrong.
   ══════════════════════════════════════════════════════════════ */

const FONT = "Inter, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, monospace";
const RH = 50;
/* Field widths on the ribbon. */
const FW = { P: 26, D: 116, S: 116, T: 42, DA: 104, F: 40 };
const FULL_CUTS: [Cut, number][] = [["P", 26], ["D", 142], ["S", 258], ["T", 300], ["64", 346], ["DA", 404], ["F", 444]];
const RUNT_CUTS: [Cut, number][] = [["P", 26], ["D", 142], ["S", 258], ["T", 300], ["F", 334]];
const G = 120;
const INBOX_Y = 86 + 664 - 200;

type Live = {
  f: Frame;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  body: Phaser.GameObjects.Container;
  chip: Phaser.GameObjects.Container | null;
  learned: boolean;
  cut: Cut | null;
  state: "fly" | "held" | "thrown" | "done";
  frozen: boolean;
  practice: { cut: Cut; handle: Handle } | null;
};
type Drag = { kind: "chip"; live: Live; dx: number; dy: number } | { kind: "head"; live: Live; dx: number; dy: number; trail: { x: number; y: number; t: number }[] } | { kind: "swipe"; x: number; y: number };

export class SlicerScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private run!: Run;
  private calls = new Map<number, { cut: string; handle: string }>();
  private review: ReviewItem[] = [];
  private finished = false;

  private shift = 0;
  private phase: "brief" | "shift" | "practice" | "done" = "brief";
  private clock = 0;
  private lives: Live[] = [];
  private spawned = new Set<number>();
  private table = new Map<string, number>();
  private hearts = 5;
  private combo = 0;
  private drag: Drag | null = null;
  private swipeG!: Phaser.GameObjects.Graphics;
  private swipeTrail: { x: number; y: number; t: number }[] = [];

  private boardText!: Phaser.GameObjects.Text;
  private modeTitle!: Phaser.GameObjects.Text;
  private modeBody!: Phaser.GameObjects.Text;
  private hud!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private brief!: Phaser.GameObjects.Container;
  private flashG!: Phaser.GameObjects.Graphics;

  private practice: Practice | null = null;
  private pDone = { learned: false, cut: false, flood: false, p2: false, bin: false, at: 0 };

  constructor(private bridge: GameBridge, private bootCfg: BootConfig) {
    super({ key: "fs-play" });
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
    if (!this.bootCfg.seed) {
      this.add.text(W / 2, H / 2, "Loading…", { fontFamily: FONT, fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const saved = readLog(this.bootCfg.log ?? []);
    const picked = String(this.bootCfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.run = makeRun(this.bootCfg.seed, this.difficulty);
    for (const [k, v] of saved.calls) if (k < this.run.frames.length) this.calls.set(k, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    for (const f of this.run.frames) {
      const c = this.calls.get(f.k);
      if (!c) continue;
      this.table.set(f.src, f.inPort);
      if (!isRight(this.run, f, c.cut, c.handle)) this.review.push(this.reviewItem(f, c.cut, c.handle));
    }

    this.drawStage();
    this.swipeG = this.add.graphics().setDepth(70);
    this.flashG = this.add.graphics().setDepth(5);
    this.input.on("pointerdown", this.onDown, this);
    this.input.on("pointermove", this.onMove, this);
    this.input.on("pointerup", this.onUp, this);
    this.input.keyboard?.on("keydown-ENTER", () => this.startShift());
    this.input.keyboard?.on("keydown-SPACE", () => this.startShift());
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    const first = this.run.frames.find((f) => !this.calls.has(f.k));
    if (!first) this.finish();
    else {
      this.shift = first.shift;
      if (this.calls.size === 0) this.startPractice();
      else this.showBrief();
    }
    this.refreshBoard();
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

  /* ─────────────────────────── the stage ─────────────────────────── */

  private drawStage() {
    this.add.image(ARENA.x, ARENA.y, "fs-arena").setOrigin(0).setScale(0.5).setDepth(0);
    const g = this.add.graphics().setDepth(2);
    g.lineStyle(2, 0x2fe0a0, 0.4).strokeRoundedRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h, 12);
    for (const p of [BOARD, SIDE]) g.fillStyle(0x070b18, 0.96).fillRoundedRect(p.x, p.y, p.w, p.h, 14).lineStyle(2, 0x7dc8ff, 0.4).strokeRoundedRect(p.x, p.y, p.w, p.h, 14);
    g.fillStyle(0x070b18, 0.92).fillRoundedRect(10, 26, W - 20, 52, 12).lineStyle(2, 0xffd23d, 0.5).strokeRoundedRect(10, 26, W - 20, 52, 12);
    const t = (x: number, y: number, s: string, size: number, color: string, o: Phaser.Types.GameObjects.Text.TextStyle = {}) =>
      this.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "900", color, ...o }).setResolution(2).setDepth(3);
    /* OUT tubes along the top, sockets along the bottom. */
    PORT_X.forEach((x, i) => {
      g.fillStyle(0x0b1424, 1).fillRoundedRect(x - 42, TUBE_Y - 34, 84, 62, 12).lineStyle(3, 0x2fd6ff, 0.9).strokeRoundedRect(x - 42, TUBE_Y - 34, 84, 62, 12);
      g.fillStyle(0x000000, 0.8).fillEllipse(x, TUBE_Y + 10, 60, 20);
      t(x, TUBE_Y - 24, `P${i + 1} OUT`, 13, "#7dfcff").setOrigin(0.5, 0);
      g.fillStyle(0x0b1424, 1).fillRoundedRect(x - 40, SOCKET_Y - 18, 80, 34, 8).lineStyle(3, 0x2fe0a0, 0.7).strokeRoundedRect(x - 40, SOCKET_Y - 18, 80, 34, 8);
      g.fillStyle(0x2fe0a0, 0.25).fillRect(x - 26, SOCKET_Y - 10, 52, 18);
      const host = this.run.hosts.find((h) => h.port === i + 1)!;
      t(x, SOCKET_Y - 1, `P${i + 1} · ${host.name}`, 12, "#c8ffe8").setOrigin(0.5);
    });
    this.add.image(FLOOD.x, FLOOD.y, "fs-ring").setScale(0.5).setDepth(3);
    t(FLOOD.x, FLOOD.y, "FLOOD", 16, "#ffe9b8", { stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5);
    this.add.image(BIN.x, BIN.y, "fs-bin").setScale(0.5).setDepth(3);
    t(BIN.x, BIN.y - BIN.h / 2 + 18, "BIN (discard)", 13, "#04060c").setOrigin(0.5);

    t(BOARD.x + 14, BOARD.y + 12, "MAC ADDRESS TABLE", 13, "#ffd23d");
    t(BOARD.x + 14, BOARD.y + 32, "MAC address          Port", 11, "#8fa7c4", { fontFamily: MONO, fontStyle: "700" });
    this.boardText = t(BOARD.x + 14, BOARD.y + 52, "", 12, "#e9fbff", { fontFamily: MONO, fontStyle: "700", lineSpacing: 10 });
    g.lineStyle(2, 0xffd23d, 0.5);
    for (let x = BOARD.x + 10; x < BOARD.x + BOARD.w - 10; x += 12) g.lineBetween(x, INBOX_Y - 8, x + 6, INBOX_Y - 8);
    t(BOARD.x + 14, INBOX_Y - 64, "↑ Drag each new SRC tag up into the table: the switch learns the source MAC on the port it came in on.", 11, "#8fa7c4", { fontStyle: "700", wordWrap: { width: BOARD.w - 28 } });
    t(BOARD.x + 14, INBOX_Y, "NEW SRC TAGS", 12, "#ffd23d");

    this.modeTitle = t(SIDE.x + 14, SIDE.y + 12, "", 16, "#ffd23d", { wordWrap: { width: SIDE.w - 28 } });
    this.modeBody = t(SIDE.x + 14, SIDE.y + 64, "", 12, "#e9f1ff", { fontStyle: "700", wordWrap: { width: SIDE.w - 28 }, lineSpacing: 3 });
    this.comboText = t(SIDE.x + SIDE.w / 2, SIDE.y + 420, "", 26, "#7dff9a", { stroke: "#04060c", strokeThickness: 6 }).setOrigin(0.5);
    this.hud = t(26, 52, "", 17, "#ffd23d").setOrigin(0, 0.5).setDepth(51);
    this.add.text(W - 26, 52, "Drag SRC tag → table · swipe through the ribbon to slice · drag + let go to fling", { fontFamily: FONT, fontSize: "12px", fontStyle: "700", color: "#8fa7c4" }).setOrigin(1, 0.5).setDepth(51).setResolution(2);
    this.feed = this.add.text(ARENA.x + ARENA.w / 2, ARENA.y + 170, "", { fontFamily: FONT, fontSize: "20px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 6, align: "center", wordWrap: { width: 700 } })
      .setOrigin(0.5, 0).setDepth(9500).setResolution(2).setAlpha(0);
    this.brief = this.add.container(0, 0).setDepth(9000).setVisible(false);
  }

  private setMode(mode: Mode, label: string) {
    const info = MODE_INFO[mode];
    this.modeTitle.setText(`${label}\n${info.name.toUpperCase()}`);
    this.modeBody.setText(`The switch reads ${info.reads}.\n\nSlice: ${mode === "CT" ? "right after DEST" : mode === "FF" ? "at the 64 B mark" : "after the FCS (the tail end)"}.\n\n${mode === "SF" ? "Bad FCS (glitching) or runts → BIN." : mode === "FF" ? "Runts (short, torn frames) → BIN. Bad FCS can't be seen yet: forward it." : "Everything gets forwarded: it can't see errors in time."}\n\nKnown destination → its OUT tube. Unknown, broadcast or multicast → FLOOD.`);
  }

  private refreshBoard() {
    const rows = [...this.table.entries()].map(([mac, p]) => `${mac}   P${p}`);
    this.boardText.setText(rows.length ? rows.join("\n") : "(empty)");
  }

  /* ─────────────────────────── shifts ─────────────────────────── */

  private showBrief() {
    this.phase = "brief";
    const mode = this.run.shifts[this.shift];
    const info = MODE_INFO[mode];
    this.setMode(mode, `SHIFT ${this.shift + 1} OF ${this.run.shifts.length}`);
    this.brief.removeAll(true);
    const cx = ARENA.x + ARENA.w / 2;
    const g = this.add.graphics();
    g.fillStyle(0x02040a, 0.8).fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    g.fillStyle(0x070b18, 0.98).fillRoundedRect(cx - 300, 250, 600, 280, 16).lineStyle(3, 0xffd23d, 0.9).strokeRoundedRect(cx - 300, 250, 600, 280, 16);
    const why = mode === "SF" ? "Tonight's traffic is voice and video calls: QoS needs every frame checked first." : mode === "FF" ? "A busy, noisy segment: filter out collision fragments without waiting for whole frames." : "A trading floor: every microsecond counts, so the switch forwards as early as it can.";
    const txt = this.add.text(cx, 272, `SHIFT ${this.shift + 1} · ${info.name.toUpperCase()}\n\n${why}\nThe switch reads ${info.reads}: ${info.why}.\n\nPress ENTER or click to open the ports.`, { fontFamily: FONT, fontSize: "16px", fontStyle: "800", color: "#e9f1ff", align: "center", wordWrap: { width: 550 }, lineSpacing: 4 })
      .setOrigin(0.5, 0).setResolution(2);
    this.brief.add([g, txt]).setVisible(true);
    this.hud.setText(`SHIFT ${this.shift + 1} OF ${this.run.shifts.length} · ${info.name}`);
  }

  private startShift() {
    if (this.phase !== "brief" || !this.ready || !this.inputOn) return;
    this.brief.setVisible(false);
    this.phase = "shift";
    this.clock = 0;
    this.say("Ports open!", "#7dff9a", 1000);
  }

  private nextShiftCheck() {
    if (this.phase !== "shift") return;
    const left = this.run.frames.filter((f) => f.shift === this.shift && !this.calls.has(f.k));
    if (left.length || this.lives.some((l) => l.state !== "done")) return;
    this.shift++;
    if (this.shift >= this.run.shifts.length) return this.finish();
    this.phase = "brief";
    this.time.delayedCall(900, () => this.showBrief());
  }

  /* ─────────────────────────── frames ─────────────────────────── */

  private spawn(f: Frame, opts: { practice?: { cut: Cut; handle: Handle }; at?: { x: number; y: number } } = {}) {
    const w = f.runt ? RUNT_CUTS[RUNT_CUTS.length - 1][1] : FULL_CUTS[FULL_CUTS.length - 1][1];
    const px = PORT_X[f.inPort - 1];
    const x = opts.at?.x ?? Phaser.Math.Clamp(px - w / 2, ARENA.x + 8, ARENA.x + ARENA.w - w - 8);
    const y = opts.at?.y ?? SOCKET_Y - 30;
    const lv = LEVELS[this.difficulty];
    const live: Live = {
      f, x, y, vx: 0, vy: opts.at ? 0 : -Math.sqrt(2 * G * (300 + Math.random() * 80)) * lv.speed, w,
      body: this.ribbon(f, f.runt ? RUNT_CUTS : FULL_CUTS, null),
      chip: null, learned: false, cut: null, state: "fly", frozen: !!opts.at, practice: opts.practice ?? null,
    };
    live.chip = this.makeChip(f);
    this.lives.push(live);
    this.layoutChips();
    this.place(live);
    this.burst(px, SOCKET_Y - 20, 0x2fe0a0, 8);
    this.sfx("shoot");
  }

  /** A frame ribbon, whole or cut at `upTo`. */
  private ribbon(f: Frame, cuts: [Cut, number][], upTo: number | null) {
    const c = this.add.container(0, 0).setDepth(20);
    const g = this.add.graphics();
    c.add(g);
    const fields: [string, string, number, number][] = [
      ["", "", FW.P, 0x4a5568],
      ["DEST", f.dst, FW.D, f.kind === "bcast" ? 0xff8a5a : f.kind === "mcast" ? 0xc9a2ff : 0x2fa8ff],
      ["SRC", f.src, FW.S, 0x2fe0a0],
      ["TYPE", `0x${f.type}`, FW.T, 0x8a7dff],
      ["DATA", f.runt ? "" : "payload", f.runt ? 34 : FW.DA, 0x3a4a66],
    ];
    if (!f.runt) fields.push(["FCS", f.bad ? "✗✗" : "CRC", FW.F, f.bad ? 0xff3d71 : 0xffd23d]);
    let x = 0;
    const end = upTo ?? Infinity;
    g.fillStyle(0x000000, 0.35).fillRoundedRect(4, -RH / 2 + 6, Math.min(end, cuts[cuts.length - 1][1]), RH, 8);
    for (const [name, val, w, col] of fields) {
      if (x >= end) break;
      const ww = Math.min(w, end - x);
      g.fillStyle(col, 0.92).fillRect(x, -RH / 2, ww, RH);
      g.lineStyle(2, 0x04060c, 1).strokeRect(x, -RH / 2, ww, RH);
      if (name && ww > 30) {
        c.add(this.add.text(x + ww / 2, -RH / 2 + 4, name, { fontFamily: FONT, fontSize: "10px", fontStyle: "900", color: "#04060c" }).setOrigin(0.5, 0).setResolution(2));
        if (val) c.add(this.add.text(x + ww / 2, -RH / 2 + 20, val, { fontFamily: MONO, fontSize: name === "DEST" || name === "SRC" ? "10px" : "10px", fontStyle: "700", color: "#04060c", align: "center", wordWrap: { width: ww - 4 } }).setOrigin(0.5, 0).setResolution(2));
      }
      x += w;
    }
    if (f.runt && x <= end) {
      /* A torn end. */
      g.fillStyle(0x0b1424, 1);
      for (let i = 0; i < 5; i++) g.fillTriangle(x - 8, -RH / 2 + i * 10, x + 4, -RH / 2 + i * 10 + 5, x - 8, -RH / 2 + i * 10 + 10);
    }
    if (!f.runt && 346 <= end) {
      g.lineStyle(2, 0xffffff, 0.9);
      for (let yy = -RH / 2 - 8; yy < RH / 2 + 8; yy += 6) g.lineBetween(346, yy, 346, yy + 3);
      c.add(this.add.text(346, RH / 2 + 4, "64 B", { fontFamily: MONO, fontSize: "10px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 3 }).setOrigin(0.5, 0).setResolution(2));
    }
    if (upTo !== null) {
      /* The clean cut edge. */
      g.lineStyle(3, 0xffffff, 1).lineBetween(upTo, -RH / 2 - 2, upTo, RH / 2 + 2);
    }
    return c;
  }

  private makeChip(f: Frame) {
    const c = this.add.container(0, 0).setDepth(22);
    const t = this.add.text(0, 0, `SRC ${f.src} · P${f.inPort}`, { fontFamily: MONO, fontSize: "11px", fontStyle: "900", color: "#04060c", backgroundColor: "#ffd23d", padding: { x: 7, y: 4 } }).setOrigin(0, 1).setResolution(2);
    c.add(t);
    c.setSize(t.width, t.height);
    return c;
  }

  /** New SRC tags wait in the inbox under the MAC table, newest at the bottom. */
  private layoutChips() {
    const pending = this.lives.filter((l) => l.chip && !l.learned && !(this.drag?.kind === "chip" && this.drag.live === l));
    pending.forEach((l, i) => l.chip!.setPosition(BOARD.x + 12, BOARD.y + BOARD.h - 20 - (pending.length - 1 - i) * 30));
  }

  private place(l: Live) {
    l.body.setPosition(l.x, l.y);
    if (l.f.bad && !l.cut && Math.random() < 0.15) l.body.x += Phaser.Math.Between(-2, 2);
  }

  private doCut(l: Live, cut: Cut, at: number) {
    l.cut = cut;
    l.body.destroy();
    l.body = this.ribbon(l.f, l.f.runt ? RUNT_CUTS : FULL_CUTS, at);
    l.w = at;
    /* The tail falls away. */
    const tail = this.add.rectangle(l.x + at + (l.f.runt ? 334 : 444 - at) / 2, l.y, Math.max(8, (l.f.runt ? 334 : 444) - at), RH, 0x3a4a66, 0.8).setDepth(19);
    this.tweens.add({ targets: tail, y: tail.y + 160, angle: 25, alpha: 0, duration: 700, onComplete: () => tail.destroy() });
    this.burst(l.x + at, l.y, 0xffffff, 10);
    this.sfx("break");
    this.place(l);
    if (l.vy > 0) l.vy *= 0.3;
  }

  /** The frame lands somewhere: grade it (once). */
  private handle(l: Live, h: Handle) {
    if (l.state === "done") return;
    l.state = "done";
    const f = l.f;
    const cut = l.cut ?? "-";
    const at = { x: l.x + l.w / 2, y: l.y };
    l.chip?.destroy();
    l.chip = null;
    this.layoutChips();
    this.tweens.add({ targets: l.body, alpha: 0, scale: 0.6, duration: 250, onComplete: () => l.body.destroy() });
    if (h === "FLOOD") this.floodFx(f.inPort);
    else if (h.startsWith("P")) this.tubeFx(Number(h.slice(1)));
    if (l.practice) return this.practiceResult(l, h);
    if (!this.calls.has(f.k)) {
      this.calls.set(f.k, { cut, handle: h });
      this.log(`${f.k}:${cut}:${h}`);
      const ok = isRight(this.run, f, cut, h);
      if (!ok) this.review.push(this.reviewItem(f, cut, h));
      if (h === "LOST") {
        this.hearts--;
        this.combo = 0;
        this.say("Lost! It fell back into the buffer.", "#ff8fa6", 1200);
        if (this.hearts <= 0) this.hearts = 5;
      } else if (ok) {
        this.combo++;
        this.sfx("power");
        this.mark(at.x, at.y, "✓", "#7dff9a");
        if (this.combo >= 3) this.comboText.setText(`COMBO ×${this.combo}`).setAlpha(1);
      } else {
        this.combo = 0;
        this.sfx("hurt");
        this.cameras.main.shake(120, 0.004);
        this.mark(at.x, at.y, "✗", "#ff6b8e");
        this.comboText.setText("");
      }
      this.status();
    }
    this.time.delayedCall(400, () => this.nextShiftCheck());
  }

  /* ─────────────────────────── input ─────────────────────────── */

  private hitRibbon(l: Live, x: number, y: number) {
    return x >= l.x - 4 && x <= l.x + l.w + 4 && Math.abs(y - l.y) <= RH / 2 + 6;
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (!this.ready || !this.inputOn || this.finished) return;
    if (this.phase === "brief") return this.startShift();
    const x = p.worldX;
    const y = p.worldY;
    for (const l of [...this.lives].reverse()) {
      if (l.state === "done") continue;
      const ch = l.chip;
      if (ch && !l.learned) {
        const t = ch.list[0] as Phaser.GameObjects.Text;
        if (x >= ch.x - 4 && x <= ch.x + t.width + 4 && y >= ch.y - t.height - 4 && y <= ch.y + 4) {
          this.drag = { kind: "chip", live: l, dx: ch.x - x, dy: ch.y - y };
          ch.setDepth(80);
          return this.sfx("reload");
        }
      }
    }
    for (const l of [...this.lives].reverse()) {
      if (l.state === "done" || !l.cut) continue;
      if (this.hitRibbon(l, x, y)) {
        l.state = "held";
        l.body.setDepth(60);
        this.drag = { kind: "head", live: l, dx: l.x - x, dy: l.y - y, trail: [{ x, y, t: this.time.now }] };
        return this.sfx("reload");
      }
    }
    this.drag = { kind: "swipe", x, y };
    this.swipeTrail = [{ x, y, t: this.time.now }];
  }

  private onMove(p: Phaser.Input.Pointer) {
    const d = this.drag;
    if (!d || !p.isDown) return;
    const x = p.worldX;
    const y = p.worldY;
    if (d.kind === "chip") {
      d.live.chip?.setPosition(x + d.dx, y + d.dy);
      this.flashG.clear();
      if (this.inBoard(x, y)) this.flashG.lineStyle(4, 0xffd23d, 1).strokeRoundedRect(BOARD.x + 2, BOARD.y + 2, BOARD.w - 4, INBOX_Y - 14 - BOARD.y, 14);
      return;
    }
    if (d.kind === "head") {
      d.live.x = x + d.dx;
      d.live.y = y + d.dy;
      this.place(d.live);
      d.trail.push({ x, y, t: this.time.now });
      if (d.trail.length > 6) d.trail.shift();
      this.highlightTarget(x, y);
      return;
    }
    /* A swipe: does this stretch cross an uncut ribbon's middle? */
    for (const l of this.lives) {
      if (l.state !== "fly" || l.cut) continue;
      if ((d.y - l.y) * (y - l.y) > 0 || d.y === y) continue;
      const cx = d.x + ((l.y - d.y) * (x - d.x)) / (y - d.y);
      const rel = cx - l.x;
      const cuts = l.f.runt ? RUNT_CUTS : FULL_CUTS;
      if (rel < -10 || rel > cuts[cuts.length - 1][1] + 30) continue;
      let best = cuts[0];
      for (const c of cuts) if (Math.abs(c[1] - rel) < Math.abs(best[1] - rel)) best = c;
      this.doCut(l, best[0], best[1]);
      if (l.practice) this.pDone.cut = true;
    }
    d.x = x;
    d.y = y;
    this.swipeTrail.push({ x, y, t: this.time.now });
  }

  /** The table part of the board (above the inbox). */
  private inBoard(x: number, y: number) {
    return x >= BOARD.x - 20 && x <= BOARD.x + BOARD.w + 60 && y >= BOARD.y && y <= INBOX_Y - 10;
  }

  private targetAt(x: number, y: number): Handle | null {
    for (let i = 0; i < 6; i++) if (Math.abs(x - PORT_X[i]) < 50 && y > TUBE_Y - 44 && y < TUBE_Y + 40) return `P${i + 1}` as Handle;
    if (Math.hypot(x - FLOOD.x, y - FLOOD.y) < FLOOD.r + 18) return "FLOOD";
    if (Math.abs(x - BIN.x) < BIN.w / 2 + 6 && Math.abs(y - BIN.y) < BIN.h / 2 + 6) return "DROP";
    return null;
  }

  private highlightTarget(x: number, y: number) {
    const g = this.flashG.clear();
    const t = this.targetAt(x, y);
    if (!t) return;
    if (t === "FLOOD") g.lineStyle(5, 0xffd23d, 1).strokeCircle(FLOOD.x, FLOOD.y, FLOOD.r + 10);
    else if (t === "DROP") g.lineStyle(5, 0xffd23d, 1).strokeRoundedRect(BIN.x - BIN.w / 2, BIN.y - BIN.h / 2, BIN.w, BIN.h, 14);
    else {
      const px = PORT_X[Number(t.slice(1)) - 1];
      g.lineStyle(5, 0xffd23d, 1).strokeRoundedRect(px - 46, TUBE_Y - 38, 92, 70, 12);
    }
  }

  private onUp(p: Phaser.Input.Pointer) {
    const d = this.drag;
    this.drag = null;
    this.flashG.clear();
    if (!d) return;
    const x = p.worldX;
    const y = p.worldY;
    if (d.kind === "chip") {
      const l = d.live;
      if (this.inBoard(x, y) && l.state !== "done") {
        l.learned = true;
        l.chip?.destroy();
        l.chip = null;
        this.table.set(l.f.src, l.f.inPort);
        this.refreshBoard();
        this.flashBoard();
        this.sfx("eat");
        if (l.practice) this.pDone.learned = true;
      } else l.chip?.setDepth(22);
      this.layoutChips();
      return;
    }
    if (d.kind === "head") {
      const l = d.live;
      l.body.setDepth(20);
      const t = this.targetAt(x, y);
      if (t) return this.handle(l, t);
      const a = d.trail[0];
      const b = d.trail[d.trail.length - 1];
      const dt = Math.max(16, b.t - a.t) / 1000;
      const vx = (b.x - a.x) / dt;
      const vy = (b.y - a.y) / dt;
      const sp = Math.hypot(vx, vy);
      if (sp > 300) {
        /* A fling: it homes on the target it was thrown toward (within ~30°). */
        const cx = l.x + l.w / 2;
        const targets: { x: number; y: number }[] = [...PORT_X.map((px) => ({ x: px, y: TUBE_Y })), { x: FLOOD.x, y: FLOOD.y }, { x: BIN.x, y: BIN.y }];
        let best: { x: number; y: number } | null = null;
        let ba = 0.55;
        for (const t of targets) {
          const a = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(t.y - l.y, t.x - cx) - Math.atan2(vy, vx)));
          if (a < ba) {
            ba = a;
            best = t;
          }
        }
        const speed = Math.max(1100, Math.min(1800, sp));
        const ang = best ? Math.atan2(best.y - l.y, best.x - cx) : Math.atan2(vy, vx);
        l.state = "thrown";
        l.vx = Math.cos(ang) * speed;
        l.vy = Math.sin(ang) * speed;
        this.sfx("jump");
      } else {
        l.state = "fly";
        l.vx = 0;
        l.vy = 0;
      }
    }
  }

  private flashBoard() {
    const g = this.add.graphics().setDepth(4);
    g.fillStyle(0xffd23d, 0.25).fillRoundedRect(BOARD.x, BOARD.y, BOARD.w, INBOX_Y - 10 - BOARD.y, 14);
    this.tweens.add({ targets: g, alpha: 0, duration: 500, onComplete: () => g.destroy() });
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(_t: number, delta: number) {
    if (!this.run) return;
    this.practice?.update();
    const dt = Math.min(0.05, delta / 1000);
    this.drawSwipe();
    if (!this.ready || !this.inputOn || this.finished) return;
    if (this.phase === "shift") {
      this.clock += dt;
      for (const f of this.run.frames) {
        if (f.shift !== this.shift || this.spawned.has(f.k) || this.calls.has(f.k) || f.at > this.clock) continue;
        this.spawned.add(f.k);
        this.spawn(f);
      }
    }
    for (const l of this.lives) {
      if (l.state === "done" || l.state === "held" || l.frozen) continue;
      const g = l.state === "thrown" ? 0 : l.vy < 0 ? G : G * 0.75;
      l.vy += g * dt * (l.vy > -40 && l.vy < 40 && l.state === "fly" ? 0.4 : 1);
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      this.place(l);
      if (l.state === "thrown") {
        const t = this.targetAt(l.x + l.w / 2, l.y);
        if (t) {
          this.handle(l, t);
          continue;
        }
        if (l.x + l.w < ARENA.x - 120 || l.x > W + 40 || l.y < ARENA.y - 40) {
          l.vx = 0;
          l.vy = 0;
          l.x = Phaser.Math.Clamp(l.x, ARENA.x, ARENA.x + ARENA.w - l.w);
          l.y = Math.max(l.y, ARENA.y + 100);
          l.state = "fly";
        }
      }
      if (l.y > H + 30) this.handle(l, "LOST");
    }
    this.lives = this.lives.filter((l) => l.state !== "done" || l.body.active);
  }

  private drawSwipe() {
    const g = this.swipeG.clear();
    const now = this.time.now;
    this.swipeTrail = this.swipeTrail.filter((p) => now - p.t < 160);
    for (let i = 1; i < this.swipeTrail.length; i++) {
      const a = this.swipeTrail[i - 1];
      const b = this.swipeTrail[i];
      g.lineStyle(2 + i, 0xffffff, 0.5 + i * 0.05).lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    this.phase = "practice";
    this.setMode("CT", "PRACTICE (not graded)");
    this.hud.setText("PRACTICE (not graded)");
    const hb = this.run.hosts;
    const B = hb.find((h) => h.port === 2)!;
    const E = hb.find((h) => h.port === 5)!;
    const C = hb.find((h) => h.port === 3)!;
    const mk = (k: number, from: typeof B, to: typeof B, bad = false): Frame => ({ k: -k, shift: 0, at: 0, inPort: from.port, src: from.mac, srcName: from.name, dst: to.mac, dstName: to.name, type: "0800", kind: "uni", bad, runt: false });
    const at = { x: ARENA.x + 160, y: 470 };
    const savedTable = new Map(this.table);
    const one = () => this.lives.find((l) => l.practice && l.state !== "done");
    const ribbonRect = (): Rect | null => {
      const l = one();
      return l ? { x: l.x - 10, y: l.y - RH / 2 - 40, w: Math.max(l.w, 200) + 40, h: RH + 80 } : null;
    };
    const steps = [
      {
        text: `Frames fly up out of the switch's ports. This one came in on P2 from ${B.name}: its yellow SRC tag just popped into the inbox (bottom left). Drag it up into the MAC address table: the switch learns ${B.name}'s MAC is on P2.`,
        focus: () => ({ x: BOARD.x, y: BOARD.y, w: BOARD.w, h: BOARD.h }),
        enter: () => {
          this.spawn(mk(1, B, E), { practice: { cut: "D", handle: "FLOOD" }, at });
        },
        done: () => this.pDone.learned,
      },
      {
        text: "This shift runs CUT-THROUGH: the switch only reads up to the destination MAC. Swipe (press and drag across) through the ribbon just after the blue DEST field.",
        focus: ribbonRect,
        done: () => this.pDone.cut,
      },
      {
        text: `${E.name}'s MAC isn't in the table: an unknown unicast. Grab the frame and fling it (drag and let go) into the FLOOD ring: copies go out every port except P2.`,
        focus: () => ({ x: ARENA.x, y: ARENA.y + 160, w: ARENA.w, h: 460 }),
        done: () => this.pDone.flood,
      },
      {
        text: `${E.name} answers from P5. Learn its SRC, slice right after DEST, then fling it into the P2 OUT tube: the table already knows ${B.name} is on P2.`,
        focus: () => ({ x: BOARD.x, y: ARENA.y, w: ARENA.x + ARENA.w - BOARD.x, h: ARENA.h }),
        enter: () => {
          this.pDone.cut = false;
          this.spawn(mk(2, E, B), { practice: { cut: "D", handle: "P2" }, at });
        },
        done: () => this.pDone.p2,
      },
      {
        text: "Now STORE-AND-FORWARD: the switch reads the whole frame and checks the FCS. Slice at the very end (after the FCS). This frame's FCS is bad (red): fling it into the BIN.",
        focus: () => ({ x: ARENA.x, y: ARENA.y + 160, w: SIDE.x + SIDE.w - ARENA.x, h: 520 }),
        enter: () => {
          this.setMode("SF", "PRACTICE (not graded)");
          this.pDone.cut = false;
          this.spawn(mk(3, C, B, true), { practice: { cut: "F", handle: "DROP" }, at });
        },
        done: () => this.pDone.bin,
      },
      {
        text: "That's the job. In the real shifts frames don't wait: they fly up and fall back, and a frame that falls is lost. Every frame counts once. Ready?",
        enter: () => (this.pDone.at = this.time.now),
        done: () => this.time.now - this.pDone.at > 6000,
      },
    ];
    this.practice = new Practice(this, steps, () => {
      this.practice = null;
      for (const l of this.lives) {
        l.body.destroy();
        l.chip?.destroy();
      }
      this.lives = [];
      this.table = savedTable;
      this.refreshBoard();
      this.showBrief();
    }, { box: () => ({ x: ARENA.x + 40, y: ARENA.y + 60, w: ARENA.w - 80 }) });
  }

  private practiceResult(l: Live, h: Handle) {
    const want = l.practice!;
    const cutOk = l.cut === want.cut;
    if (h === want.handle && cutOk) {
      this.sfx("power");
      this.mark(l.x + l.w / 2, l.y, "✓", "#7dff9a");
      if (h === "FLOOD") this.pDone.flood = true;
      if (h === "P2") this.pDone.p2 = true;
      if (h === "DROP") this.pDone.bin = true;
      return;
    }
    this.sfx("hurt");
    const hint = !cutOk ? `Not quite: slice ${want.cut === "D" ? "right after DEST" : "at the very end, after the FCS"}.` : h === "LOST" ? "It fell: grab it before it drops." : `Not quite: this one goes ${want.handle === "FLOOD" ? "into the FLOOD ring" : want.handle === "DROP" ? "into the BIN" : `out ${want.handle}`}.`;
    this.say(`${hint} Here it is again.`, "#ffb04a", 2600);
    const f = l.f;
    this.time.delayedCall(700, () => {
      this.spawn(f, { practice: want, at: { x: ARENA.x + 160, y: 470 } });
      const nl = this.lives[this.lives.length - 1];
      if (this.table.get(f.src) === f.inPort) {
        nl.learned = true;
        nl.chip?.destroy();
        nl.chip = null;
      }
    });
  }

  /* ─────────────────────────── end ─────────────────────────── */

  private reviewItem(f: Frame, cut: string, handle: string): ReviewItem {
    const mode = MODE_INFO[this.run.shifts[f.shift]].name;
    const what = f.kind === "bcast" ? "broadcast" : f.kind === "mcast" ? "multicast" : f.runt ? "runt" : f.bad ? "bad FCS" : "unicast";
    return {
      title: `Shift ${f.shift + 1} (${mode}): ${f.srcName} on P${f.inPort} → ${f.dst === BROADCAST ? "broadcast" : f.dstName} (${what})`,
      yours: describe(this.run, f, cut, handle),
      right: rightText(this.run, f),
      why: lesson(this.run, f),
    };
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.phase = "done";
    this.hud.setText("ALL SHIFTS DONE");
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.time.delayedCall(1000, () => showReview(this, this.bridge, this.review, this.run.frames.length, () => this.bridge.emit("complete", undefined)));
  }

  private status() {
    let right = 0;
    for (const f of this.run.frames) {
      const c = this.calls.get(f.k);
      if (c && isRight(this.run, f, c.cut, c.handle)) right++;
    }
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}  ${"♥".repeat(Math.max(0, this.hearts))}` });
    this.bridge.emit("progress", { value: this.calls.size / this.run.frames.length, label: `Shift ${Math.min(this.shift + 1, this.run.shifts.length)}/${this.run.shifts.length}` });
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private floodFx(inPort: number) {
    this.burst(FLOOD.x, FLOOD.y, 0xffb04a, 16);
    PORT_X.forEach((px, i) => {
      if (i + 1 === inPort) return;
      const s = this.add.rectangle(FLOOD.x, FLOOD.y, 26, 14, 0xffb04a).setStrokeStyle(2, 0x04060c).setDepth(30);
      this.tweens.add({ targets: s, x: px, y: TUBE_Y, duration: 380, ease: "Quad.in", onComplete: () => (this.burst(px, TUBE_Y, 0xffb04a, 6), s.destroy()) });
    });
  }

  private tubeFx(p: number) {
    this.burst(PORT_X[p - 1], TUBE_Y, 0x7dfcff, 14);
  }

  private mark(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y - 30, s, { fontFamily: FONT, fontSize: "34px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 6 }).setOrigin(0.5).setDepth(90).setResolution(2);
    this.tweens.add({ targets: t, y: y - 80, alpha: 0, duration: 800, onComplete: () => t.destroy() });
  }

  private burst(x: number, y: number, tint: number, n = 14) {
    for (let i = 0; i < n; i++) {
      const s = this.add.image(x, y, "fs-px").setTint(tint).setScale(2).setDepth(85);
      this.tweens.add({ targets: s, x: x + Phaser.Math.Between(-70, 70), y: y + Phaser.Math.Between(-60, 50), alpha: 0, duration: 500, onComplete: () => s.destroy() });
    }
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
