import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  allCables, cableProblem, emptyConfig, encode, fixText, forward, isDifficulty, isSerial, lesson, makeRun, PORT_NAME, portName, portsOf, practiceLevel, readLog, rowText, runLevel,
  START_TTL, table, trayLeft, type Config, type Device, type Difficulty, type Level, type Outcome, type Run,
} from "@/lib/skill/route-architect";
import { H, makeArt, MAP, SIDE, W } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice, type Rect } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   ROUTE ARCHITECT (Module 10: Network Layer), single player

   A Packet Tracer style workspace. Drag devices from the parts tray
   onto the workspace; drag from a port to another device to cable it
   (copper between Gigabit ports, switches and PCs; serial between
   serial ports); drag a PC's GW tag onto a router port to set its
   default gateway; drag a network chip (ROUTER tab) onto a router port
   to add a static route out that port. Click a router for its table.
   SEND forwards every packet by the real rules and animates it. Each
   level's first SEND is graded; later sends are practice.
   ══════════════════════════════════════════════════════════════ */

const FONT = "Inter, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, monospace";
const WORK = { x: MAP.x + 10, y: MAP.y + 40, w: MAP.w - 20, h: 520 };
const TRAY = { x: MAP.x + 8, y: MAP.y + MAP.h - 100, w: MAP.w - 16, h: 92 };
const clone = (c: Config): Config => ({ cables: c.cables.map((x) => ({ ...x })), gw: { ...c.gw }, routes: c.routes.map((r) => ({ ...r })), removed: [...c.removed] });
const devOf = (ref: string) => ref.split(".")[0];

/** Where a router's ports sit, from its centre. */
const RPORT: Record<string, { x: number; y: number }> = { G0: { x: -48, y: 40 }, G1: { x: 0, y: 40 }, G2: { x: 48, y: 40 }, S0: { x: -30, y: -36 }, S1: { x: 30, y: -36 } };

type Drag =
  | { kind: "cable"; from: string }
  | { kind: "gw"; pc: string }
  | { kind: "chip"; addr: string; len: number; name: string }
  | { kind: "move"; dev: string; dx: number; dy: number; sx: number; sy: number; moved: boolean; fromTray: boolean };
type Tab = "job" | "addr" | "router";

export class ArchitectScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private run!: Run;
  private sends = new Map<number, Config>();
  private review: ReviewItem[] = [];
  private finished = false;

  private li = 0;
  private lv!: Level;
  private cfg: Config = emptyConfig();
  private pos = new Map<string, { x: number; y: number }>();
  private selected: string | null = null;
  private tab: Tab = "job";
  private drag: Drag | null = null;
  private busy = false;
  private results: Outcome[] | null = null;

  private devObjs = new Map<string, Phaser.GameObjects.Container>();
  private gwTags = new Map<string, Phaser.GameObjects.Text>();
  private sideObjs: Phaser.GameObjects.GameObject[] = [];
  private chips: { r: Rect; addr: string; len: number; name: string }[] = [];
  private cuts: { x: number; y: number; i: number }[] = [];
  private wires!: Phaser.GameObjects.Graphics;
  private dragG!: Phaser.GameObjects.Graphics;
  private trayText!: Phaser.GameObjects.Text;
  private head!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private sendBtn!: Phaser.GameObjects.Text;
  private nextBtn!: Phaser.GameObjects.Text;

  private practice: Practice | null = null;
  private pSent = false;

  constructor(private bridge: GameBridge, private bootCfg: BootConfig) {
    super({ key: "ra-play" });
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
    for (const lv of this.run.levels) {
      const c = saved.sends.get(lv.n);
      if (!c) continue;
      this.sends.set(lv.n, c);
      this.addReview(lv, runLevel(lv, c));
    }
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);

    this.add.image(MAP.x, MAP.y, "ra-board").setOrigin(0).setScale(0.5).setDepth(0);
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x070b18, 0.96).fillRoundedRect(SIDE.x, SIDE.y, SIDE.w, SIDE.h, 14).lineStyle(2, 0x7dc8ff, 0.45).strokeRoundedRect(SIDE.x, SIDE.y, SIDE.w, SIDE.h, 14);
    g.lineStyle(2, 0x7dc8ff, 0.35).strokeRoundedRect(MAP.x, MAP.y, MAP.w, MAP.h, 14);
    g.fillStyle(0x0b1424, 0.95).fillRoundedRect(TRAY.x, TRAY.y, TRAY.w, TRAY.h, 12).lineStyle(2, 0xffd23d, 0.45).strokeRoundedRect(TRAY.x, TRAY.y, TRAY.w, TRAY.h, 12);
    g.fillStyle(0x070b18, 0.92).fillRoundedRect(10, 26, W - 20, 52, 12).lineStyle(2, 0xffd23d, 0.5).strokeRoundedRect(10, 26, W - 20, 52, 12);
    this.add.text(TRAY.x + 12, TRAY.y + 6, "PARTS TRAY", { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: "#ffd23d" }).setDepth(2).setResolution(2);
    this.trayText = this.add.text(TRAY.x + TRAY.w - 12, TRAY.y + 6, "", { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#e9f1ff", align: "right", lineSpacing: 6 }).setOrigin(1, 0).setDepth(2).setResolution(2);
    this.head = this.add.text(26, 52, "", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#ffd23d" }).setOrigin(0, 0.5).setDepth(51).setResolution(2);
    this.add.text(W - 26, 52, "Drag parts out · drag port → device = cable · GW tag → router port · network chip → router port = route", { fontFamily: FONT, fontSize: "12px", fontStyle: "700", color: "#8fa7c4" })
      .setOrigin(1, 0.5).setDepth(51).setResolution(2);
    this.wires = this.add.graphics().setDepth(6);
    this.dragG = this.add.graphics().setDepth(40);
    this.feed = this.add.text(MAP.x + MAP.w / 2, MAP.y + 10, "", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 6, align: "center", wordWrap: { width: 820 } })
      .setOrigin(0.5, 0).setDepth(9500).setResolution(2).setAlpha(0);
    this.sendBtn = this.button(SIDE.x + 16, SIDE.y + SIDE.h - 54, "▶  SEND", "#04060c", "#7dff9a", () => this.send());
    this.nextBtn = this.button(SIDE.x + SIDE.w - 16, SIDE.y + SIDE.h - 54, "NEXT ▶", "#04060c", "#ffd23d", () => this.nextLevel()).setOrigin(1, 0);

    this.input.on("pointerdown", this.onDown, this);
    this.input.on("pointermove", this.onMove, this);
    this.input.on("pointerup", this.onUp, this);
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    this.li = this.run.levels.findIndex((l) => !this.sends.has(l.n));
    if (this.li < 0) this.finish();
    else if (this.sends.size === 0) this.startPractice();
    else this.loadLevel(this.run.levels[this.li]);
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

  private button(x: number, y: number, label: string, color: string, bg: string, fn: () => void) {
    const t = this.add.text(x, y, label, { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color, backgroundColor: bg, padding: { x: 14, y: 10 } })
      .setDepth(52).setResolution(2).setInteractive({ useHandCursor: true });
    t.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      if (this.ready && this.inputOn && !this.finished) fn();
    });
    return t;
  }

  /* ─────────────────────────── a level ─────────────────────────── */

  private loadLevel(lv: Level) {
    this.devObjs.forEach((c) => c.destroy());
    this.devObjs.clear();
    this.gwTags.clear();
    this.lv = lv;
    this.cfg = emptyConfig();
    this.pos.clear();
    for (const d of lv.devices) if (d.pre) this.pos.set(d.id, { ...d.pre });
    this.selected = null;
    this.results = null;
    this.tab = "job";
    for (const d of lv.devices) this.devObjs.set(d.id, this.makeDevice(d));
    this.head.setText(this.practice?.active ? "PRACTICE (not graded)" : `LEVEL ${this.li + 1} OF ${this.run.levels.length} · ${lv.title}`);
    this.nextBtn.setVisible(false);
    this.refresh();
  }

  private makeDevice(d: Device) {
    const c = this.add.container(0, 0).setDepth(10);
    const t = (x: number, y: number, s: string, size: number, color: string, opts: Phaser.Types.GameObjects.Text.TextStyle = {}) =>
      this.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "800", color, stroke: "#04060c", strokeThickness: 4, ...opts }).setResolution(2);
    const g = this.add.graphics();
    if (d.kind === "router") {
      c.add(this.add.image(0, 0, "ra-router").setScale(0.5));
      c.add(t(0, 12, d.label, 16, "#ffd23d").setOrigin(0.5, 0.5));
      c.add(g);
      for (const [p, o] of Object.entries(RPORT)) {
        const serial = p.startsWith("S");
        g.fillStyle(0x04060c, 1).fillCircle(o.x, o.y, 9).fillStyle(serial ? 0xff6b8e : 0x2fd6ff, 1).fillCircle(o.x, o.y, 6);
        c.add(t(o.x, o.y + (serial ? -16 : 16), PORT_NAME[p], 10, serial ? "#ffb4c4" : "#a8f0ff", { fontFamily: MONO, fontStyle: "700", strokeThickness: 3 }).setOrigin(0.5));
      }
    } else if (d.kind === "switch") {
      c.add(this.add.image(0, 0, "ra-switch").setScale(0.62));
      c.add(t(0, -26, d.label, 13, "#7dfcff").setOrigin(0.5));
      c.add(g);
      g.fillStyle(0x04060c, 1).fillCircle(48, 0, 9).fillStyle(0x2fd6ff, 1).fillCircle(48, 0, 6);
    } else if (d.kind === "pc") {
      const a = this.lv.addrs.find((x) => x.dev === d.id)!;
      c.add(this.add.image(0, 0, "ra-pc").setScale(0.55));
      c.add(t(0, 24, d.label, 13, "#ffd23d").setOrigin(0.5, 0));
      c.add(t(0, 40, `${a.ip}/${a.len}`, a.ip.length > 15 ? 9 : 10, "#e9fbff", { fontFamily: MONO }).setOrigin(0.5, 0));
      c.add(g);
      g.fillStyle(0x04060c, 1).fillCircle(0, -32, 9).fillStyle(0x2fd6ff, 1).fillCircle(0, -32, 6);
      const tag = t(0, 58, "GW ?", 11, "#04060c", { backgroundColor: "#ffd23d", padding: { x: 6, y: 2 }, stroke: "#ffd23d", strokeThickness: 0, fontFamily: MONO }).setOrigin(0.5, 0);
      c.add(tag);
      this.gwTags.set(d.id, tag);
    } else {
      c.add(this.add.image(0, 0, "ra-cloud").setScale(0.5));
      c.add(t(0, -2, "ISP", 15, "#0b1a33", { stroke: "#ffffff", strokeThickness: 0 }).setOrigin(0.5));
      c.add(g);
      g.fillStyle(0x04060c, 1).fillCircle(0, 44, 9).fillStyle(0xff6b8e, 1).fillCircle(0, 44, 6);
    }
    return c;
  }

  /* ─────────────────────────── geometry ─────────────────────────── */

  private trayDevices() {
    return this.lv.devices.filter((d) => !this.pos.has(d.id));
  }

  private traySlot(id: string) {
    const i = this.trayDevices().findIndex((d) => d.id === id);
    return { x: TRAY.x + 60 + i * 90, y: TRAY.y + 58 };
  }

  /** Where a port ref sits on the workspace (switches: the switch). */
  private portXY(ref: string) {
    const dev = devOf(ref);
    const p = this.pos.get(dev);
    if (!p) return null;
    const d = this.lv.devices.find((x) => x.id === dev)!;
    if (d.kind === "router") {
      const o = RPORT[ref.split(".")[1]];
      return { x: p.x + o.x, y: p.y + o.y };
    }
    if (d.kind === "pc") return { x: p.x, y: p.y - 32 };
    if (d.kind === "isp") return { x: p.x, y: p.y + 44 };
    return { x: p.x, y: p.y };
  }

  /** A port handle under the pointer: router ports, PC NICs, the ISP's port, a switch's handle. */
  private hitPort(x: number, y: number, r = 16): string | null {
    let best: string | null = null;
    let bd = r;
    for (const d of this.lv.devices) {
      const p = this.pos.get(d.id);
      if (!p) continue;
      const cands: [string, number, number][] =
        d.kind === "router" ? Object.entries(RPORT).map(([k, o]) => [`${d.id}.${k}`, p.x + o.x, p.y + o.y])
        : d.kind === "pc" ? [[`${d.id}.N`, p.x, p.y - 32]]
        : d.kind === "isp" ? [[`${d.id}.S0`, p.x, p.y + 44]]
        : [[d.id, p.x + 48, p.y]];
      for (const [ref, px, py] of cands) {
        const dd = Math.hypot(px - x, py - y);
        if (dd < bd) {
          bd = dd;
          best = ref;
        }
      }
    }
    return best;
  }

  private hitDevice(x: number, y: number) {
    for (const d of [...this.lv.devices].reverse()) {
      const p = this.pos.get(d.id);
      if (!p) continue;
      const [hw, hh] = d.kind === "router" ? [52, 30] : d.kind === "switch" ? [42, 18] : d.kind === "pc" ? [28, 26] : [66, 40];
      if (Math.abs(p.x - x) < hw && Math.abs(p.y - y) < hh) return d;
    }
    return null;
  }

  private hitTray(x: number, y: number) {
    for (const d of this.trayDevices()) {
      const s = this.traySlot(d.id);
      if (Math.abs(s.x - x) < 40 && Math.abs(s.y - y) < 34) return d;
    }
    return null;
  }

  /** The cable end for a drop: a port, or a switch's next free port. */
  private dropRef(x: number, y: number, from: string): string | null {
    const hit = this.hitPort(x, y, 22);
    const dev = hit ? devOf(hit) : this.hitDevice(x, y)?.id;
    if (!dev || dev === devOf(from)) return null;
    const d = this.lv.devices.find((q) => q.id === dev)!;
    if (d.kind === "switch") {
      const used = new Set(allCables(this.lv, this.cfg).flatMap((c) => [c.a, c.b]));
      return portsOf(this.lv, dev).find((r) => !used.has(r)) ?? null;
    }
    if (d.kind === "pc") return `${dev}.N`;
    if (d.kind === "isp") return `${dev}.S0`;
    return hit && devOf(hit) === dev ? hit : null;
  }

  /* ─────────────────────────── drawing ─────────────────────────── */

  private refresh() {
    const lv = this.lv;
    for (const d of lv.devices) {
      const c = this.devObjs.get(d.id)!;
      const p = this.pos.get(d.id);
      if (p) c.setPosition(p.x, p.y).setScale(1).setDepth(10);
      else {
        const s = this.traySlot(d.id);
        c.setPosition(s.x, s.y - 4).setScale(d.kind === "isp" ? 0.45 : 0.62).setDepth(10);
      }
    }
    for (const [pc, tag] of this.gwTags) {
      const gw = this.cfg.gw[pc] ?? lv.preGw[pc];
      tag.setText(gw ? `GW ${gw}` : "GW ?").setBackgroundColor(gw ? "#7dff9a" : "#ffd23d");
    }
    const left = trayLeft(lv, this.cfg);
    this.trayText.setText(`copper cables ×${left.copper}\nserial cables ×${left.serial}`);

    const w = this.wires.clear();
    this.cuts = [];
    const cables = allCables(lv, this.cfg);
    cables.forEach((cb, i) => {
      const a = this.cableEnd(cb.a, cb.b);
      const b = this.cableEnd(cb.b, cb.a);
      if (!a || !b) return;
      if (isSerial(cb.a)) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const nx = (-dy / d) * 10;
        const ny = (dx / d) * 10;
        w.lineStyle(4, 0xff6b8e, 0.95).beginPath().moveTo(a.x, a.y).lineTo(mx - dx * 0.05 + nx, my - dy * 0.05 + ny).lineTo(mx + dx * 0.05 - nx, my + dy * 0.05 - ny).lineTo(b.x, b.y).strokePath();
      } else w.lineStyle(4, 0x2fd6ff, 0.9).lineBetween(a.x, a.y, b.x, b.y);
      if (i >= lv.preCables.length) {
        const mx = a.x + (b.x - a.x) * 0.5;
        const my = a.y + (b.y - a.y) * 0.5;
        w.fillStyle(0x04060c, 1).fillCircle(mx, my, 8).lineStyle(2, 0xff8fa6, 1).strokeCircle(mx, my, 8);
        w.lineStyle(2, 0xff8fa6, 1).lineBetween(mx - 3.5, my - 3.5, mx + 3.5, my + 3.5).lineBetween(mx + 3.5, my - 3.5, mx - 3.5, my + 3.5);
        this.cuts.push({ x: mx, y: my, i: i - lv.preCables.length });
      }
    });
    /* Gateways: a dashed line from the GW tag to the router port with that address. */
    for (const d of lv.devices) {
      if (d.kind !== "pc" || !this.pos.has(d.id)) continue;
      const gw = this.cfg.gw[d.id] ?? lv.preGw[d.id];
      const a = gw ? lv.addrs.find((x) => x.ip === gw && lv.devices.find((q) => q.id === x.dev)?.kind === "router") : null;
      const to = a ? this.portXY(`${a.dev}.${a.port}`) : null;
      const p = this.pos.get(d.id)!;
      if (to) this.dashed(w, p.x, p.y + 64, to.x, to.y, 0x7dff9a, 0.45);
    }
    if (this.selected && this.pos.has(this.selected)) {
      const p = this.pos.get(this.selected)!;
      w.lineStyle(3, 0xffd23d, 0.9).strokeEllipse(p.x, p.y + 2, 150, 110);
    }
    this.drawSide();
  }

  /** Where a cable meets a device: the port, or the edge of a switch facing the other end. */
  private cableEnd(ref: string, other: string) {
    const p = this.portXY(ref);
    if (!p) return null;
    if (this.lv.devices.find((d) => d.id === devOf(ref))?.kind !== "switch") return p;
    const o = this.portXY(other);
    if (!o) return p;
    const dx = o.x - p.x;
    const dy = o.y - p.y;
    const k = Math.min(40 / Math.max(1, Math.abs(dx)), 16 / Math.max(1, Math.abs(dy)));
    return { x: p.x + dx * k, y: p.y + dy * k };
  }

  private dashed(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, color: number, a: number) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.floor(d / 10));
    g.lineStyle(2, color, a);
    for (let i = 0; i < n; i += 2) {
      const t0 = i / n;
      const t1 = Math.min(1, (i + 1) / n);
      g.lineBetween(x1 + (x2 - x1) * t0, y1 + (y2 - y1) * t0, x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1);
    }
  }

  private drawSide() {
    this.sideObjs.forEach((o) => o.destroy());
    this.sideObjs = [];
    this.chips = [];
    const lv = this.lv;
    const x = SIDE.x + 16;
    let y = SIDE.y + 12;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.sideObjs.push(o), o);
    const t = (s: string, size: number, color: string, opts: Phaser.Types.GameObjects.Text.TextStyle = {}, at = x) =>
      add(this.add.text(at, y, s, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "700", color, wordWrap: { width: SIDE.w - 32 }, lineSpacing: 3, ...opts }).setResolution(2).setDepth(52));

    /* Tabs. */
    const tabs: [Tab, string][] = [["job", "JOB"], ["addr", "ADDRESSING"], ["router", this.selected ? `ROUTER ${this.selected}` : "ROUTER"]];
    let tx = x;
    for (const [k, label] of tabs) {
      const on = this.tab === k;
      const b = t(label, 12, on ? "#04060c" : "#c8d6f0", { fontStyle: "900", backgroundColor: on ? "#ffd23d" : "#1a2236", padding: { x: 10, y: 6 } }, tx).setInteractive({ useHandCursor: true });
      b.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.tab = k;
        if (k === "router" && !this.selected) this.selected = lv.devices.find((d) => d.kind === "router" && this.pos.has(d.id))?.id ?? null;
        this.refresh();
      });
      tx += b.width + 6;
    }
    y += 40;

    if (this.tab === "job") {
      y += t(lv.brief, 13, "#e9f1ff").height + 12;
      t("PACKETS TO DELIVER", 12, "#ffd23d", { fontStyle: "900" });
      y += 18;
      for (const f of lv.flows) {
        const src = lv.devices.find((q) => q.id === f.src)!;
        const res = this.results?.find((o) => o.k === f.k);
        const mark = res ? (res.ok ? "✓ " : "✗ ") : "• ";
        y += t(`${mark}${src.label} → ${f.dstName} (${f.dst})`, 12, res ? (res.ok ? "#7dff9a" : "#ff8fa6") : "#e9f1ff", { fontFamily: MONO }).height + 2;
        if (res && !res.ok) y += t(res.why, 11, "#ffb4c4", { wordWrap: { width: SIDE.w - 50 } }, x + 16).height + 4;
      }
    } else if (this.tab === "addr") {
      t("ADDRESSING TABLE", 12, "#ffd23d", { fontStyle: "900" });
      y += 18;
      const rank = (id: string) => ["router", "isp", "pc"].indexOf(lv.devices.find((q) => q.id === id)!.kind);
      for (const a of [...lv.addrs].sort((p, q) => rank(p.dev) - rank(q.dev) || p.dev.localeCompare(q.dev))) {
        const d = lv.devices.find((q) => q.id === a.dev)!;
        const port = d.kind === "pc" ? "NIC" : d.kind === "isp" ? "S0/0/0" : PORT_NAME[a.port];
        y += t(`${d.label.padEnd(5)} ${port.padEnd(7)} ${a.ip}/${a.len}`, lv.v6 ? 10 : 11, d.kind === "pc" ? "#c8d6f0" : "#a8f0ff", { fontFamily: MONO }).height + 1;
      }
      y += 8;
      t("NETWORKS", 12, "#ffd23d", { fontStyle: "900" });
      y += 18;
      for (const n of lv.nets) {
        if (n.len === 0) continue;
        y += t(`${n.name}: ${n.addr}/${n.len}${n.members.length ? ` (${n.members.join(", ")})` : ""}`, 11, "#e9f1ff", { fontFamily: MONO }).height + 2;
      }
      y += 6;
      t("Default gateways are for you to work out.", 11, "#8fa7c4", { fontStyle: "italic" });
    } else {
      const rid = this.selected && this.pos.has(this.selected) && lv.devices.find((d) => d.id === this.selected)?.kind === "router" ? this.selected : null;
      if (!rid) {
        t("Click a router on the workspace to read its routing table.", 13, "#8fa7c4");
        y += 30;
      } else {
        t(`${rid}# show ${lv.v6 ? "ipv6" : "ip"} route`, 13, "#7dff9a", { fontFamily: MONO });
        y += 20;
        const rows = table(lv, this.cfg, rid);
        if (!rows.length) {
          y += t("(empty: no port is cabled yet)", 11, "#8fa7c4", { fontFamily: MONO }).height + 2;
        }
        for (const row of rows) {
          const removable = !row.locked && (row.mine || row.preset !== null);
          const color = row.down ? "#6b7a95" : row.code === "S*" ? "#ffd23d" : row.code === "S" ? (row.mine ? "#7dfcff" : "#c8d6f0") : "#8fa3c4";
          const rt = t(rowText(row), lv.v6 ? 10 : 11, color, { fontFamily: MONO, wordWrap: { width: SIDE.w - 46 } }, x + 18);
          if (removable) {
            const del = t("✕", 13, "#ff8fa6", { fontStyle: "900" }).setInteractive({ useHandCursor: true });
            del.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
              e.stopPropagation();
              if (this.busy) return;
              if (row.mine) this.cfg.routes = this.cfg.routes.filter((r) => !(r.router === rid && r.addr === row.addr && r.len === row.len));
              if (row.preset !== null) this.cfg.removed.push(row.preset);
              this.sfx("break");
              this.refresh();
            });
          } else if (row.locked && row.code.startsWith("S")) t("🔒", 10, "#8fa7c4");
          y += rt.height + 3;
        }
      }
      y += 12;
      t("ADD A ROUTE: drag a network onto a router port", 12, "#ffd23d", { fontStyle: "900" });
      y += 20;
      let cx = x;
      for (const n of lv.nets) {
        const label = n.len === 0 ? "Default: 0.0.0.0/0" : `${n.name} ${n.addr}/${n.len}`;
        const chip = t(label, 11, "#04060c", { fontFamily: MONO, fontStyle: "900", backgroundColor: n.len === 0 ? "#ffd23d" : "#7dfcff", padding: { x: 7, y: 4 }, wordWrap: undefined }, cx);
        if (cx + chip.width > SIDE.x + SIDE.w - 14 && cx > x) {
          cx = x;
          y += 28;
          chip.setPosition(cx, y);
        }
        this.chips.push({ r: { x: chip.x, y: chip.y, w: chip.width, h: chip.height }, addr: n.addr, len: n.len, name: label });
        cx += chip.width + 6;
      }
    }
    const graded = this.sends.has(lv.n);
    this.sendBtn.setText(this.practice?.active ? "▶  SEND (practice)" : graded ? "▶  SEND AGAIN (practice)" : "▶  SEND (graded)");
    this.sendBtn.setAlpha(this.busy ? 0.4 : 1);
  }

  /* ─────────────────────────── input ─────────────────────────── */

  private onDown(p: Phaser.Input.Pointer) {
    if (!this.ready || !this.inputOn || this.finished || this.busy || !this.lv) return;
    const x = p.worldX;
    const y = p.worldY;
    const chip = this.chips.find((c) => x >= c.r.x && x <= c.r.x + c.r.w && y >= c.r.y && y <= c.r.y + c.r.h);
    if (chip) {
      this.drag = { kind: "chip", addr: chip.addr, len: chip.len, name: chip.name };
      return this.sfx("reload");
    }
    const cut = this.cuts.find((c) => Math.hypot(c.x - x, c.y - y) < 11);
    if (cut) {
      const live = allCables(this.lv, this.cfg).slice(this.lv.preCables.length);
      this.cfg.cables = live.filter((_, i) => i !== cut.i);
      this.sfx("break");
      return this.refresh();
    }
    const port = this.hitPort(x, y);
    if (port) {
      this.drag = { kind: "cable", from: port };
      return this.sfx("reload");
    }
    for (const [pc, tag] of this.gwTags) {
      const pp = this.pos.get(pc);
      if (!pp) continue;
      if (Math.abs(x - pp.x) < Math.max(30, tag.width / 2) && y > pp.y + 56 && y < pp.y + 76) {
        this.drag = { kind: "gw", pc };
        return this.sfx("reload");
      }
    }
    const d = this.hitDevice(x, y);
    if (d) {
      const pp = this.pos.get(d.id)!;
      this.drag = { kind: "move", dev: d.id, dx: pp.x - x, dy: pp.y - y, sx: x, sy: y, moved: false, fromTray: false };
      return;
    }
    const td = this.hitTray(x, y);
    if (td) {
      this.drag = { kind: "move", dev: td.id, dx: 0, dy: 0, sx: x, sy: y, moved: true, fromTray: true };
      this.sfx("reload");
    }
  }

  private onMove(p: Phaser.Input.Pointer) {
    const g = this.dragG.clear();
    const d = this.drag;
    if (!d || !this.lv) return;
    const x = p.worldX;
    const y = p.worldY;
    if (d.kind === "move") {
      if (!d.moved && Math.hypot(x - d.sx, y - d.sy) < 6) return;
      d.moved = true;
      this.devObjs.get(d.dev)!.setPosition(x + d.dx, y + d.dy).setScale(1).setDepth(30);
      if (!d.fromTray) {
        this.pos.set(d.dev, { x: x + d.dx, y: y + d.dy });
        this.refresh();
        this.devObjs.get(d.dev)!.setDepth(30);
      }
      return;
    }
    const from = d.kind === "cable" ? this.portXY(d.from.includes(".") ? d.from : `${d.from}.F1`) : null;
    if (d.kind === "cable" && from) {
      const serial = isSerial(d.from);
      g.lineStyle(4, serial ? 0xff6b8e : 0x2fd6ff, 1).lineBetween(from.x, from.y, x, y);
    } else if (d.kind === "gw") {
      const pp = this.pos.get(d.pc)!;
      this.dashed(g, pp.x, pp.y + 64, x, y, 0xffd23d, 1);
    } else if (d.kind === "chip") {
      g.fillStyle(0x7dfcff, 0.9).fillRoundedRect(x - 6, y - 6, 12, 12, 3);
    }
    const hot = d.kind === "cable" ? null : this.hitPort(x, y, 22);
    if (hot && devOf(hot).startsWith("R")) {
      const pp = this.portXY(hot)!;
      g.lineStyle(3, 0xffd23d, 1).strokeCircle(pp.x, pp.y, 14);
    }
    if (d.kind === "cable") {
      const tg = this.hitPort(x, y, 22) ?? this.hitDevice(x, y)?.id;
      if (tg) {
        const pp = this.portXY(tg.includes(".") ? tg : `${tg}.F1`);
        if (pp) g.lineStyle(3, 0xffd23d, 1).strokeCircle(pp.x, pp.y, 16);
      }
    }
  }

  private onUp(p: Phaser.Input.Pointer) {
    this.dragG.clear();
    const d = this.drag;
    this.drag = null;
    if (!d || !this.lv || this.busy) return;
    const x = p.worldX;
    const y = p.worldY;
    const lv = this.lv;
    if (d.kind === "move") {
      const dev = lv.devices.find((q) => q.id === d.dev)!;
      if (!d.moved) {
        if (dev.kind === "router") {
          this.selected = dev.id;
          this.tab = "router";
          this.sfx("reload");
        }
        return this.refresh();
      }
      const inTray = y > TRAY.y - 10;
      if (inTray) {
        if (dev.pre) {
          this.pos.set(dev.id, { ...dev.pre });
          this.say("That part was already installed: it stays.", "#ffb04a", 1800);
        } else {
          this.pos.delete(dev.id);
          this.cfg.cables = this.cfg.cables.filter((c) => devOf(c.a) !== dev.id && devOf(c.b) !== dev.id);
          if (this.selected === dev.id) this.selected = null;
        }
      } else {
        const nx = Phaser.Math.Clamp(x + d.dx, WORK.x + 60, WORK.x + WORK.w - 60);
        const ny = Phaser.Math.Clamp(y + d.dy, WORK.y + 40, WORK.y + WORK.h - 40);
        this.pos.set(dev.id, { x: nx, y: ny });
        if (d.fromTray) this.sfx("power");
        if (dev.kind === "router") this.selected = dev.id;
      }
      return this.refresh();
    }
    if (d.kind === "cable") {
      let from = d.from;
      if (!from.includes(".")) {
        const used = new Set(allCables(lv, this.cfg).flatMap((c) => [c.a, c.b]));
        from = portsOf(lv, from).find((r) => !used.has(r)) ?? "";
        if (!from) return this.say("That switch has no free ports.", "#ffb04a", 1800);
      }
      const to = this.dropRef(x, y, from);
      if (!to) return this.refresh();
      const all = allCables(lv, this.cfg);
      const bad = cableProblem(lv, all, from, to, trayLeft(lv, this.cfg));
      if (bad) {
        this.sfx("hurt");
        return this.say(bad, "#ffb04a", 2600);
      }
      this.cfg.cables = [...all.slice(lv.preCables.length), { a: from, b: to }];
      this.sfx("power");
      this.say(`${isSerial(from) ? "Serial" : "Copper"} cable: ${portName(from)} ↔ ${portName(to)}`, isSerial(from) ? "#ffb4c4" : "#a8f0ff", 1800);
      return this.refresh();
    }
    const port = this.hitPort(x, y, 22);
    if (!port || !lv.devices.find((q) => q.id === devOf(port))?.kind.startsWith("router")) return;
    const a = lv.addrs.find((q) => `${q.dev}.${q.port}` === port);
    if (d.kind === "gw") {
      if (!a) return this.say(`${portName(port)} has no address in the addressing table.`, "#ffb04a", 2200);
      this.cfg.gw[d.pc] = a.ip;
      this.sfx("power");
      this.say(`PC-${d.pc}'s default gateway: ${a.ip} (${portName(port)})`, "#7dff9a", 2000);
      return this.refresh();
    }
    /* A route. */
    const rid = devOf(port);
    const own = table(lv, this.cfg, rid).some((r) => r.code === "C" && r.addr === d.addr && r.len === d.len);
    if (own) return this.say(`${rid} already has that network connected (C): no route needed.`, "#ffb04a", 2200);
    const locked = lv.preRoutes.find((s, i) => s.router === rid && s.addr === d.addr && s.len === d.len && s.locked && !this.cfg.removed.includes(i));
    if (locked) return this.say(`That route on ${rid} is locked (set by the network admin).`, "#ffb04a", 2200);
    this.cfg.routes = this.cfg.routes.filter((r) => !(r.router === rid && r.addr === d.addr && r.len === d.len));
    this.cfg.routes.push({ router: rid, addr: d.addr, len: d.len, port });
    this.selected = rid;
    this.tab = "router";
    this.sfx("power");
    this.say(`${rid}: ${d.len === 0 ? "S*" : "S"} ${d.addr}/${d.len} out ${PORT_NAME[port.split(".")[1]]}`, "#7dfcff", 1800);
    this.refresh();
  }

  /* ─────────────────────────── sending ─────────────────────────── */

  private send() {
    if (this.busy) return;
    const lv = this.lv;
    const graded = !this.practice?.active && !this.sends.has(lv.n);
    this.cfg.cables = allCables(lv, this.cfg).slice(lv.preCables.length);
    const res = runLevel(lv, this.cfg);
    if (graded) {
      this.sends.set(lv.n, clone(this.cfg));
      this.log(encode(lv, this.cfg));
      this.addReview(lv, res);
      this.status();
    }
    this.results = null;
    this.busy = true;
    this.tab = "job";
    this.refresh();
    let left = res.length;
    res.forEach((o, i) =>
      this.time.delayedCall(i * 450, () =>
        this.animate(o, () => {
          if (--left > 0) return;
          this.busy = false;
          this.results = res;
          const ok = res.every((r) => r.ok);
          if (this.practice?.active) this.pSent = true;
          if (ok) this.say(graded ? "Level clear! Every packet delivered." : "Every packet delivered.", "#7dff9a", 2400);
          else this.say(graded ? "Some packets didn't make it (graded). Fix it and send again to see it work, or go on." : "Some packets didn't make it: see JOB.", "#ff8fa6", 3000);
          if (!this.practice?.active && this.sends.has(lv.n)) this.nextBtn.setVisible(true);
          this.refresh();
        }),
      ),
    );
  }

  /** The points a packet passes going from one device to the next (through a switch if there is one). */
  private hop(a: string, b: string): { x: number; y: number }[] {
    const lv = this.lv;
    const cables = allCables(lv, this.cfg);
    const kind = (id: string) => lv.devices.find((d) => d.id === id)?.kind;
    const direct = cables.find((c) => (devOf(c.a) === a && devOf(c.b) === b) || (devOf(c.a) === b && devOf(c.b) === a));
    const end = (ref: string) => this.portXY(ref)!;
    if (direct) {
      const [pa, pb] = devOf(direct.a) === a ? [direct.a, direct.b] : [direct.b, direct.a];
      return [end(pa), end(pb), this.pos.get(b)!];
    }
    for (const c1 of cables) {
      const s = devOf(c1.a) === a && kind(devOf(c1.b)) === "switch" ? c1 : devOf(c1.b) === a && kind(devOf(c1.a)) === "switch" ? { a: c1.b, b: c1.a } : null;
      if (!s) continue;
      const sw = devOf(s.b);
      const c2 = cables.find((c) => (devOf(c.a) === sw && devOf(c.b) === b) || (devOf(c.b) === sw && devOf(c.a) === b));
      if (!c2) continue;
      const pb = devOf(c2.a) === b ? c2.a : c2.b;
      return [end(s.a), this.pos.get(sw)!, end(pb), this.pos.get(b)!];
    }
    return [this.pos.get(b) ?? { x: 0, y: 0 }];
  }

  private animate(o: Outcome, done: () => void) {
    const pts: { x: number; y: number; ttl: number }[] = [];
    const start = this.pos.get(o.steps[0].at) ?? { x: 0, y: 0 };
    pts.push({ ...start, ttl: START_TTL });
    for (let i = 1; i < o.steps.length; i++) for (const p of this.hop(o.steps[i - 1].at, o.steps[i].at)) pts.push({ ...p, ttl: o.steps[i].ttl });
    const pk = this.add.image(pts[0].x, pts[0].y - 16, "ra-packet").setScale(0.55).setDepth(60);
    const tag = this.add.text(pts[0].x, pts[0].y - 40, "", { fontFamily: MONO, fontSize: "13px", fontStyle: "900", color: "#ffd23d", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(61).setResolution(2);
    const name = this.lv.v6 ? "HL" : "TTL";
    let i = 1;
    const stepNext = () => {
      if (i >= pts.length) {
        const end = pts[pts.length - 1];
        this.burst(end.x, end.y - 16, o.ok ? 0x7dff9a : 0xff6b8e);
        this.sfx(o.ok ? "eat" : "hurt");
        if (!o.ok) this.cameras.main.shake(140, 0.004);
        const mark = this.add.text(end.x, end.y - 54, o.ok ? "✓" : "✗", { fontFamily: FONT, fontSize: "30px", fontStyle: "900", color: o.ok ? "#7dff9a" : "#ff6b8e", stroke: "#04060c", strokeThickness: 6 }).setOrigin(0.5).setDepth(62).setResolution(2);
        this.tweens.add({ targets: [pk, tag, mark], alpha: 0, delay: 900, duration: 400, onComplete: () => (pk.destroy(), tag.destroy(), mark.destroy()) });
        this.time.delayedCall(500, done);
        return;
      }
      const p = pts[i];
      const fast = i > 16;
      tag.setText(`${name} ${p.ttl}`).setColor(p.ttl < 8 ? "#ff6b8e" : "#ffd23d");
      this.tweens.add({ targets: pk, x: p.x, y: p.y - 16, duration: fast ? 40 : 220, ease: "Sine.inOut" });
      this.tweens.add({ targets: tag, x: p.x, y: p.y - 40, duration: fast ? 40 : 220, ease: "Sine.inOut", onComplete: () => (i++, stepNext()) });
    };
    tag.setText(`${name} ${START_TTL}`);
    stepNext();
  }

  private nextLevel() {
    if (this.busy) return;
    this.li++;
    if (this.li >= this.run.levels.length) return this.finish();
    this.loadLevel(this.run.levels[this.li]);
    this.status();
  }

  private addReview(lv: Level, res: Outcome[]) {
    for (const o of res) {
      if (o.ok) continue;
      const f = lv.flows.find((q) => q.k === o.k)!;
      const src = lv.devices.find((q) => q.id === f.src)!;
      this.review.push({ title: `Level ${lv.n + 1} (${lv.title}): ${src.label} → ${f.dstName} ${f.dst}`, yours: o.why, right: fixText(lv, f), why: lesson(lv) });
    }
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.head.setText("ALL LEVELS DONE");
    this.bridge.emit("progress", { value: 1, label: "Done" });
    const total = this.run.levels.reduce((s, l) => s + l.flows.length, 0);
    this.time.delayedCall(800, () => showReview(this, this.bridge, this.review, total, () => this.bridge.emit("complete", undefined)));
  }

  private status() {
    let right = 0;
    let all = 0;
    for (const lv of this.run.levels) {
      const c = this.sends.get(lv.n);
      if (!c) continue;
      for (const o of runLevel(lv, c)) {
        all++;
        if (o.ok) right++;
      }
    }
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${all - right}` });
    this.bridge.emit("progress", { value: this.sends.size / this.run.levels.length, label: `Level ${Math.min(this.li + 1, this.run.levels.length)}/${this.run.levels.length}` });
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const lv = practiceLevel();
    const around = (ids: string[], pad = 60): Rect => {
      const ps = ids.map((id) => this.pos.get(id) ?? this.traySlot(id));
      const x0 = Math.min(...ps.map((p) => p.x)) - pad;
      const y0 = Math.min(...ps.map((p) => p.y)) - pad;
      const x1 = Math.max(...ps.map((p) => p.x)) + pad;
      const y1 = Math.max(...ps.map((p) => p.y)) + pad + 20;
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    };
    const has = (a: string, b: string) => allCables(lv, this.cfg).some((c) => (c.a.startsWith(a) && c.b.startsWith(b)) || (c.b.startsWith(a) && c.a.startsWith(b)));
    this.practice = new Practice(this, [
      {
        text: "Your parts tray is at the bottom. Drag R1 out onto the empty space between LAN A and R2.",
        focus: () => ({ x: TRAY.x, y: TRAY.y - 4, w: 300, h: TRAY.h + 8 }),
        done: () => this.pos.has("R1"),
      },
      {
        text: "Cable R1 to LAN A: drag from R1's G0/0/0 port (bottom-left blue dot) onto switch SW1. The addressing table (ADDRESSING tab) gives G0/0/0 192.168.10.1/24: LAN A's network.",
        focus: () => around(["R1", "SW1"], 70),
        done: () => has("R1.G0", "SW1"),
      },
      {
        text: "Now the link to R2: drag from R1's S0/1/0 port (top-left red dot) onto R2's S0/1/0. Serial ports take the serial cable.",
        focus: () => around(["R1", "R2"], 70),
        done: () => has("R1.S0", "R2.S0"),
      },
      {
        text: "PC-A needs a default gateway: drag its yellow GW tag onto R1's G0/0/0 port (its router's address on LAN A).",
        focus: () => around(["A", "R1"], 70),
        done: () => this.cfg.gw.A === "192.168.10.1",
      },
      {
        text: "R1 only knows its own networks (click it: C and L routes). Add a route to LAN B: drag the LAN B chip (right) onto R1's S0/1/0 port, toward R2.",
        focus: () => ({ x: SIDE.x, y: SIDE.y + 40, w: SIDE.w, h: 420 }),
        enter: () => {
          this.selected = "R1";
          this.tab = "router";
          this.refresh();
        },
        done: () => forward(lv, this.cfg, lv.flows[0]).ok,
      },
      {
        text: "Press SEND and watch the TTL drop at each router. In the real levels, only your FIRST send of each level is graded.",
        focus: () => ({ x: this.sendBtn.x - 6, y: this.sendBtn.y - 6, w: this.sendBtn.width + 12, h: this.sendBtn.height + 12 }),
        enter: () => (this.pSent = false),
        done: () => this.pSent,
      },
    ], () => {
      this.practice = null;
      this.loadLevel(this.run.levels[this.li]);
      this.say("The real levels start now: each level's first SEND is graded.", "#ffe27a", 3000);
    });
    this.loadLevel(lv);
  }

  update() {
    this.practice?.update();
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private burst(x: number, y: number, tint: number) {
    for (let i = 0; i < 14; i++) {
      const s = this.add.image(x, y, "ra-px").setTint(tint).setScale(2).setDepth(63);
      this.tweens.add({ targets: s, x: x + Phaser.Math.Between(-60, 60), y: y + Phaser.Math.Between(-60, 40), alpha: 0, duration: 500, onComplete: () => s.destroy() });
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

