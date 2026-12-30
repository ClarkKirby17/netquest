import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  ENEMIES, isDifficulty, isRight, lesson, LEVELS, makeWaves, MAX_LEVEL, needs, readLog, sellValue, TOWER_INFO, TOWERS, UPGRADE,
  type Difficulty, type Kind, type Tower, type Wave,
} from "@/lib/skill/net-defense";
import { ART_SCALE, BACKUP_SPOT, H, makeArt, PATH, SERVERS, SPOTS, THREAT_TEX, TOOL_Y, W, ZERO_AT } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   NET DEFENSE (Module 1: Networking Today), a lane tower defense,
   single player

   Mouse / touch: click a defense in the toolbar, then a build spot
   beside the path. Click a built defense to upgrade or sell it.
   "Send wave" (Space) starts the next wave; 2× speeds it up.

   Threats walk from the internet to the servers. Every defense fires
   at what comes in range, but only hurts its own kind of threat: the
   rest show IMMUNE. A threat that reaches the servers costs lives;
   some waves cut the main cable (only a backup link keeps the servers
   up). Each wave is graded once: held, or not. No answers during the
   run: the review at the end explains every wave that got through.
   ══════════════════════════════════════════════════════════════ */

const FONT = "Inter, sans-serif";
const COLOR: Record<Tower, number> = { AV: 0x7dff9a, FW: 0xff8a6a, IPS: 0xffd23d, VPN: 0xc9a2ff, QOS: 0xffb04a, BKP: 0x9fd0ff };

type Built = { spot: number; t: Tower; level: number; img: Phaser.GameObjects.Image; pips: Phaser.GameObjects.Text; cool: number };
type Enemy = { kind: Kind; hp: number; max: number; d: number; img: Phaser.GameObjects.Image; slow: number; immuneAt: number; dead: boolean };
type Spawn = { kind: Kind; at: number };
type Beam = { x1: number; y1: number; x2: number; y2: number; color: number; ttl: number };

/* The path, measured once. */
const SEG = PATH.slice(1).map((p, i) => Math.hypot(p[0] - PATH[i][0], p[1] - PATH[i][1]));
const LEN = SEG.reduce((a, b) => a + b, 0);
function pathAt(d: number) {
  let left = Math.max(0, Math.min(LEN, d));
  for (let i = 0; i < SEG.length; i++) {
    if (left <= SEG[i]) {
      const t = left / SEG[i];
      return { x: PATH[i][0] + (PATH[i + 1][0] - PATH[i][0]) * t, y: PATH[i][1] + (PATH[i + 1][1] - PATH[i][1]) * t };
    }
    left -= SEG[i];
  }
  const e = PATH[PATH.length - 1];
  return { x: e[0], y: e[1] };
}

export class DefenseScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private waves: Wave[] = [];
  private calls = new Map<number, string>();
  private review: ReviewItem[] = [];
  private wi = 0;
  private coins = 40;
  private lives = 20;
  private phase: "build" | "wave" | "done" = "build";
  private speed = 1;

  private built = new Map<number, Built>();
  private spotImgs: Phaser.GameObjects.Image[] = [];
  private selected: Tower | null = null;
  private hoverSpot = -1;
  private menu: Phaser.GameObjects.Container | null = null;
  private menuSpot = -1;

  /* The wave running. */
  private wave: Wave | null = null;
  private queue: Spawn[] = [];
  private clock = 0;
  private enemies: Enemy[] = [];
  private leaked = new Set<string>();
  private cutAt = -1;
  private beams: Beam[] = [];

  private fx!: Phaser.GameObjects.Graphics;
  private cardTitle!: Phaser.GameObjects.Text;
  private chips: Phaser.GameObjects.GameObject[] = [];
  private hudCoins!: Phaser.GameObjects.Text;
  private hudLives!: Phaser.GameObjects.Text;
  private sendBtn!: Phaser.GameObjects.Text;
  private speedBtn!: Phaser.GameObjects.Text;
  private tip!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private toolBtns = new Map<Tower, { box: Phaser.GameObjects.Rectangle; x: number; y: number }>();
  private backupGlow!: Phaser.GameObjects.Graphics;

  /* Practice wave (never graded or logged). */
  private practice: Practice | null = null;
  private pDone = false;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "nd-play" });
  }

  create() {
    makeArt(this, TOWERS);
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
    this.waves = makeWaves(this.cfg.seed, this.difficulty);
    for (const [k, v] of saved.calls) if (k < this.waves.length) this.calls.set(k, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    for (const w of this.waves) {
      const v = this.calls.get(w.k);
      if (v !== undefined && !isRight(v)) this.review.push(this.reviewItem(w, v));
    }
    while (this.wi < this.waves.length && this.calls.has(this.wi)) this.wi++;
    const lv = LEVELS[this.difficulty];
    this.coins = lv.start;
    this.lives = lv.lives;

    this.add.image(0, 0, "nd-board").setOrigin(0).setScale(ART_SCALE);
    this.backupGlow = this.add.graphics().setDepth(1);
    this.buildSpots();
    this.fx = this.add.graphics().setDepth(8);
    this.buildHud();
    this.buildToolbar();
    this.restore(log);
    this.input.keyboard!.on("keydown", (e: KeyboardEvent) => {
      if (!this.ready || !this.inputOn) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault?.();
        this.sendWave();
      } else if (e.key === "Escape") {
        this.select(null);
        this.closeMenu();
      }
    });
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (p.rightButtonDown()) {
        this.select(null);
        this.closeMenu();
      } else if (!over.length) this.closeMenu();
    });
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    if (this.wi >= this.waves.length) this.finish();
    else if (log.every((l) => !/^\d|^b:/.test(l))) this.startPractice();
    else this.beginBuild();
    this.refreshHud();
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

  /** Rebuild the defenses, coins and lives from the log (a reload). */
  private restore(log: string[]) {
    for (const l of log) {
      let m = /^b:(\d{1,2}):([A-Z]{2,4})$/.exec(l);
      if (m && (TOWERS as readonly string[]).includes(m[2])) {
        this.place(Number(m[1]), m[2] as Tower, false);
        continue;
      }
      if ((m = /^u:(\d{1,2})$/.exec(l))) {
        this.upgrade(Number(m[1]), false);
        continue;
      }
      if ((m = /^s:(\d{1,2})$/.exec(l))) {
        this.sell(Number(m[1]), false);
        continue;
      }
      if ((m = /^c:(\d{1,4})\.(\d{1,2})$/.exec(l))) {
        this.coins = Number(m[1]);
        this.lives = Number(m[2]);
      }
    }
  }

  /* ─────────────────────────── building the screen ─────────────────────────── */

  private buildSpots() {
    SPOTS.forEach((p, i) => {
      const img = this.add.image(p.x, p.y, "nd-pad").setScale(0.56).setDepth(3).setInteractive({ useHandCursor: true });
      if (i === BACKUP_SPOT) img.setTint(0x9fd0ff);
      img.on("pointerover", () => (this.hoverSpot = i));
      img.on("pointerout", () => this.hoverSpot === i && (this.hoverSpot = -1));
      img.on("pointerdown", (ptr: Phaser.Input.Pointer) => {
        if (!ptr.rightButtonDown() && this.ready && this.inputOn) this.clickSpot(i);
      });
      this.spotImgs.push(img);
    });
  }

  private buildHud() {
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x070b18, 0.96).fillRoundedRect(10, 26, W - 20, 72, 12).lineStyle(2, 0x2fd6ff, 0.5).strokeRoundedRect(10, 26, W - 20, 72, 12);
    g.fillStyle(0x070b18, 0.97).fillRect(0, TOOL_Y, W, H - TOOL_Y).lineStyle(2, 0x2fd6ff, 0.5).lineBetween(0, TOOL_Y, W, TOOL_Y);
    this.cardTitle = this.add.text(26, 33, "", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#ffd23d" }).setDepth(21).setResolution(2);
    this.hudCoins = this.add.text(870, 34, "", { fontFamily: FONT, fontSize: "16px", fontStyle: "900", color: "#ffe27a" }).setDepth(21).setResolution(2);
    this.hudLives = this.add.text(870, 62, "", { fontFamily: FONT, fontSize: "15px", fontStyle: "900", color: "#7dff9a" }).setDepth(21).setResolution(2);
    this.speedBtn = this.add.text(1046, 47, "1×", { fontFamily: FONT, fontSize: "15px", fontStyle: "900", color: "#e9fbff", backgroundColor: "#1a2a48", padding: { x: 10, y: 6 } })
      .setDepth(21).setResolution(2).setInteractive({ useHandCursor: true });
    this.speedBtn.on("pointerdown", () => {
      this.speed = this.speed === 1 ? 2 : 1;
      this.speedBtn.setText(`${this.speed}×`);
    });
    this.sendBtn = this.add.text(W - 26, 44, "Send wave ▶", { fontFamily: FONT, fontSize: "17px", fontStyle: "900", color: "#04060c", backgroundColor: "#3ddc84", padding: { x: 14, y: 8 } })
      .setOrigin(1, 0).setDepth(21).setResolution(2).setInteractive({ useHandCursor: true });
    this.sendBtn.on("pointerdown", () => this.ready && this.inputOn && this.sendWave());
    this.feed = this.add.text(W / 2, 128, "", { fontFamily: FONT, fontSize: "19px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 6, align: "center", wordWrap: { width: 900 } })
      .setOrigin(0.5, 0).setDepth(30).setResolution(2).setAlpha(0);
  }

  private buildToolbar() {
    TOWERS.forEach((t, i) => {
      const x = 70 + i * 112;
      const y = TOOL_Y + 48;
      const box = this.add.rectangle(x, y, 104, 84, 0x101a30, 1).setStrokeStyle(2, COLOR[t], 0.6).setDepth(21).setInteractive({ useHandCursor: true });
      this.add.image(x, y - 12, `nd-t-${t}`).setScale(0.5).setDepth(22);
      this.add.text(x, y + 22, `${TOWER_INFO[t].name}`, { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color: "#ffffff" }).setOrigin(0.5).setDepth(22).setResolution(2);
      this.add.text(x + 46, y - 38, `${TOWER_INFO[t].cost}`, { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color: "#ffe27a" }).setOrigin(1, 0).setDepth(22).setResolution(2);
      box.on("pointerover", () => this.tip.setText(`${TOWER_INFO[t].name} (${TOWER_INFO[t].cost} coins): ${TOWER_INFO[t].line}`));
      box.on("pointerout", () => this.tipDefault());
      box.on("pointerdown", () => this.ready && this.inputOn && this.select(this.selected === t ? null : t));
      this.toolBtns.set(t, { box, x, y });
    });
    this.tip = this.add.text(752, TOOL_Y + 14, "", { fontFamily: FONT, fontSize: "14px", fontStyle: "700", color: "#bff6ff", wordWrap: { width: 510 }, lineSpacing: 4 }).setDepth(21).setResolution(2);
    this.tipDefault();
  }

  private tipDefault() {
    this.tip.setText(
      this.selected
        ? `Placing ${TOWER_INFO[this.selected].name}: click a build spot${this.selected === "BKP" ? " (only the 2nd-link spot)" : " beside the path"}. Esc or right-click cancels.`
        : "Point at a defense to see what it does. Click a built defense to upgrade or sell it.",
    );
  }

  private select(t: Tower | null) {
    this.selected = t;
    this.closeMenu();
    for (const [k, b] of this.toolBtns) b.box.setStrokeStyle(k === t ? 4 : 2, k === t ? 0xffe27a : COLOR[k], k === t ? 1 : 0.6);
    this.tipDefault();
  }

  /* ─────────────────────────── building ─────────────────────────── */

  private clickSpot(i: number) {
    const b = this.built.get(i);
    if (b) {
      this.select(null);
      this.openMenu(i);
      return;
    }
    if (!this.selected) {
      this.say("Pick a defense in the toolbar first, then click a spot.", "#bff6ff", 1800);
      return;
    }
    if ((this.selected === "BKP") !== (i === BACKUP_SPOT)) {
      this.say(this.selected === "BKP" ? "The backup link only goes on the 2nd-link spot by the servers." : "The 2nd-link spot is only for a backup link.", "#ffb4c4", 2200);
      this.sfx("bounce");
      return;
    }
    if (this.coins < TOWER_INFO[this.selected].cost) {
      this.say("Not enough coins.", "#ffb4c4", 1400);
      this.sfx("bounce");
      return;
    }
    this.place(i, this.selected, true);
    if (this.coins < TOWER_INFO[this.selected].cost) this.select(null);
  }

  private place(i: number, t: Tower, live: boolean) {
    if (this.built.has(i) || !SPOTS[i]) return;
    const p = SPOTS[i];
    const img = this.add.image(p.x, p.y - 4, `nd-t-${t}`).setScale(0.52).setDepth(5);
    const pips = this.add.text(p.x, p.y + 24, "", { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: "#ffe27a", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(6).setResolution(2);
    this.built.set(i, { spot: i, t, level: 1, img, pips, cool: 0 });
    this.coins -= TOWER_INFO[t].cost;
    if (live) {
      this.tweens.add({ targets: img, scale: { from: 0.2, to: 0.52 }, duration: 180, ease: "Back.Out" });
      this.sfx("reload");
      if (!this.practice?.active) this.log(`b:${i}:${t}`);
    }
    this.refreshHud();
  }

  private upgrade(i: number, live: boolean) {
    const b = this.built.get(i);
    if (!b || b.level >= MAX_LEVEL || b.t === "BKP") return;
    const cost = UPGRADE[b.level - 1];
    if (live && this.coins < cost) {
      this.say("Not enough coins.", "#ffb4c4", 1400);
      return;
    }
    this.coins -= cost;
    b.level++;
    b.pips.setText("★".repeat(b.level - 1));
    if (live) {
      this.sfx("power");
      if (!this.practice?.active) this.log(`u:${i}`);
    }
    this.refreshHud();
  }

  private sell(i: number, live: boolean) {
    const b = this.built.get(i);
    if (!b) return;
    this.coins += sellValue(b.t, b.level);
    b.img.destroy();
    b.pips.destroy();
    this.built.delete(i);
    if (live) {
      this.sfx("break");
      if (!this.practice?.active) this.log(`s:${i}`);
    }
    this.refreshHud();
  }

  private openMenu(i: number) {
    this.closeMenu();
    const b = this.built.get(i)!;
    const p = SPOTS[i];
    const info = TOWER_INFO[b.t];
    const w = 220;
    const x = Math.min(W - w - 10, Math.max(10, p.x - w / 2));
    const y = p.y > 360 ? p.y - 120 : p.y + 36;
    const bg = this.add.rectangle(0, 0, w, 84, 0x070b18, 0.97).setOrigin(0).setStrokeStyle(2, COLOR[b.t], 0.9);
    const title = this.add.text(10, 8, `${info.name}${b.t === "BKP" ? "" : ` · level ${b.level}`}`, { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#ffffff" }).setResolution(2);
    const parts: Phaser.GameObjects.GameObject[] = [bg, title];
    const mk = (bx: number, label: string, color: string, fn: () => void) => {
      const t = this.add.text(bx, 40, label, { fontFamily: FONT, fontSize: "13px", fontStyle: "900", color: "#04060c", backgroundColor: color, padding: { x: 8, y: 6 } })
        .setResolution(2).setInteractive({ useHandCursor: true });
      t.on("pointerdown", () => {
        fn();
        this.closeMenu();
      });
      parts.push(t);
    };
    if (b.t !== "BKP" && b.level < MAX_LEVEL) mk(10, `Upgrade (${UPGRADE[b.level - 1]})`, "#ffe27a", () => this.upgrade(i, true));
    mk(b.t !== "BKP" && b.level < MAX_LEVEL ? 124 : 10, `Sell (+${sellValue(b.t, b.level)})`, "#c8d6f0", () => this.sell(i, true));
    this.menu = this.add.container(x, y, parts).setDepth(40);
    this.menuSpot = i;
  }

  private closeMenu() {
    this.menu?.destroy();
    this.menu = null;
    this.menuSpot = -1;
  }

  /* ─────────────────────────── waves ─────────────────────────── */

  private current(): Wave | null {
    return this.practice?.active ? this.pWave() : this.waves[this.wi] ?? null;
  }

  private pWave(): Wave {
    return { k: -1, groups: [{ kind: "VIRUS", count: 3 }, { kind: "HACKER", count: 1 }], cut: false };
  }

  private beginBuild() {
    this.phase = "build";
    this.sendBtn.setVisible(true);
    this.refreshHud();
  }

  private refreshHud() {
    this.hudCoins.setText(`● ${this.coins} coins`);
    this.hudLives.setText(`♥ ${this.lives} lives`);
    this.hudLives.setColor(this.lives > 8 ? "#7dff9a" : "#ff8fa6");
    const w = this.current();
    this.chips.forEach((c) => c.destroy());
    this.chips = [];
    if (this.phase === "done" || !w) return;
    const head = this.practice?.active ? "PRACTICE WAVE (not graded)" : `WAVE ${w.k + 1}/${this.waves.length}`;
    this.cardTitle.setText(`${head}${this.phase === "wave" ? " · in progress" : " · incoming:"}`);
    let x = 26;
    const y = 74;
    for (const g of w.groups) {
      const icon = this.add.image(x + 12, y, THREAT_TEX[g.kind]).setScale(0.26).setDepth(21);
      const label = this.add.text(x + 28, y, `${ENEMIES[g.kind].plural} ×${g.count}`, { fontFamily: FONT, fontSize: "14px", fontStyle: "800", color: "#e9fbff" }).setOrigin(0, 0.5).setDepth(21).setResolution(2);
      this.chips.push(icon, label);
      x += 46 + label.width;
    }
    if (w.cut) {
      const warn = this.add.text(x + 4, y, "⚠ A crew is digging near the main cable", { fontFamily: FONT, fontSize: "14px", fontStyle: "800", color: "#ffb04a" }).setOrigin(0, 0.5).setDepth(21).setResolution(2);
      this.chips.push(warn);
    }
  }

  private sendWave() {
    if (this.phase !== "build") return;
    const w = this.current();
    if (!w) return;
    this.closeMenu();
    this.phase = "wave";
    this.wave = w;
    this.sendBtn.setVisible(false);
    this.clock = 0;
    this.leaked.clear();
    this.queue = [];
    w.groups.forEach((g, gi) => {
      const gap = ENEMIES[g.kind].gap;
      for (let n = 0; n < g.count; n++) this.queue.push({ kind: g.kind, at: gi * 3.5 + n * gap + (this.practice?.active && g.kind === "HACKER" ? 3 : 0) });
    });
    this.queue.sort((a, b) => a.at - b.at);
    const lastAt = this.queue.length ? this.queue[this.queue.length - 1].at : 0;
    this.cutAt = w.cut ? lastAt * 0.5 + 2 : -1;
    this.sfx("alarm");
    this.say(this.practice?.active ? "Here they come." : `Wave ${w.k + 1}!`, "#ffe27a", 1400);
    this.refreshHud();
  }

  private spawn(kind: Kind) {
    const info = ENEMIES[kind];
    const w = this.wave!;
    const grow = this.practice?.active ? 1 : LEVELS[this.difficulty].hp * (1 + 0.06 * w.k);
    const hp = Math.round(info.hp * grow);
    const d = kind === "ZERODAY" ? LEN * ZERO_AT : 0;
    const p = pathAt(d);
    const img = this.add.image(p.x, p.y, THREAT_TEX[kind]).setScale(kind === "DOS" ? 0.24 : 0.4).setDepth(7);
    if (kind === "ZERODAY") {
      const ring = this.add.circle(p.x, p.y, 8).setStrokeStyle(4, 0xffd23d).setDepth(7);
      this.tweens.add({ targets: ring, radius: 60, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
      this.float(p.x, p.y - 30, "Zero-day: out of nowhere!", "#ffd23d");
    }
    this.enemies.push({ kind, hp, max: hp, d, img, slow: 1, immuneAt: 0, dead: false });
  }

  private cutCable() {
    const ok = [...this.built.values()].some((b) => b.t === "BKP");
    const x = 1130;
    const y = 330;
    for (let i = 0; i < 14; i++) {
      const s = this.add.image(x, y, "nd-px").setTint(i % 2 ? 0xffd23d : 0xff6b4a).setScale(2).setDepth(9);
      this.tweens.add({ targets: s, x: x + Phaser.Math.Between(-50, 50), y: y + Phaser.Math.Between(-50, 50), alpha: 0, duration: 500, onComplete: () => s.destroy() });
    }
    this.cameras.main.shake(220, 0.006);
    if (ok) {
      this.sfx("power");
      this.say("✂ The main cable was cut! Traffic took the backup link: the servers stay up.", "#9fd0ff", 3200);
      this.backupGlow.clear().lineStyle(8, 0x9fd0ff, 0.9).beginPath().moveTo(1060, 560).lineTo(1220, 560).lineTo(1220, 380).strokePath();
      this.tweens.add({ targets: this.backupGlow, alpha: { from: 1, to: 0.2 }, yoyo: true, repeat: 3, duration: 300 });
    } else {
      this.sfx("explode");
      this.leaked.add("CUT");
      this.lives -= 5;
      this.say("✂ The main cable was cut and there's no second path: the servers went down!", "#ff6b8e", 3400);
      this.checkLives();
    }
    this.refreshHud();
  }

  private waveOver() {
    const w = this.wave!;
    this.wave = null;
    this.beams = [];
    if (this.practice?.active) {
      this.pDone = true;
      this.say("Practice wave over.", "#7dff9a", 2000);
      return;
    }
    const value = this.leaked.size ? `L.${[...this.leaked].join("+")}` : "H";
    const bonus = 4 + w.k;
    this.coins += bonus;
    this.log(`c:${this.coins}.${this.lives}`);
    this.calls.set(w.k, value);
    this.log(`${w.k}:${value}`);
    if (!isRight(value)) this.review.push(this.reviewItem(w, value));
    this.say(isRight(value) ? `✓ Wave ${w.k + 1} held! +${bonus} coins` : `✗ Wave ${w.k + 1}: some got through. +${bonus} coins`, isRight(value) ? "#7dff9a" : "#ff8fa6", 2400);
    this.sfx(isRight(value) ? "power" : "hurt");
    this.wi++;
    this.status();
    if (this.wi >= this.waves.length) this.time.delayedCall(1200, () => this.finish());
    else this.beginBuild();
  }

  private checkLives() {
    if (this.lives > 0) return;
    this.lives = 10;
    this.say("The network went down! It's back up with 10 lives: keep defending.", "#ff6b8e", 3000);
  }

  private reviewItem(w: Wave, value: string): ReviewItem {
    const leaked = value.startsWith("L.") ? value.slice(2).split("+") : [];
    const what = leaked.map((k) => (k === "CUT" ? "the cut cable (servers down)" : ENEMIES[k as Kind]?.plural ?? k)).join(", ");
    return {
      title: `Wave ${w.k + 1}: ${w.groups.map((g) => `${ENEMIES[g.kind].plural} ×${g.count}`).join(", ")}${w.cut ? ", cable cut" : ""}`,
      yours: `Got through: ${what || "some threats"}`,
      right: `Stop them with: ${needs(w)} (enough of them, in range of the path)`,
      why: lesson(w, value),
    };
  }

  private finish() {
    if (this.phase === "done") return;
    this.phase = "done";
    this.sendBtn.setVisible(false);
    this.cardTitle.setText("ALL WAVES DONE");
    this.chips.forEach((c) => c.destroy());
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.time.delayedCall(1200, () => showReview(this, this.bridge, this.review, this.waves.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const lv = LEVELS[this.difficulty];
    this.coins = 30;
    this.beginBuild();
    const tool = (t: Tower) => () => {
      const b = this.toolBtns.get(t)!;
      return { x: b.x - 54, y: b.y - 44, w: 108, h: 88 };
    };
    const spot = SPOTS[1];
    const has = (t: Tower) => [...this.built.values()].some((b) => b.t === t);
    this.practice = new Practice(this, [
      { text: "Threats walk the glowing path from THE INTERNET to your SERVERS. The card at the top says what's coming: viruses. Click ANTIVIRUS in the toolbar (point at any defense to read what it does).", focus: tool("AV"), done: () => this.selected === "AV" || has("AV") },
      { text: "Click a build spot beside the path, like this one. A defense fires at everything that comes in range.", focus: () => ({ x: spot.x - 34, y: spot.y - 34, w: 68, h: 68 }), done: () => has("AV") },
      { text: "Press SEND WAVE (top right) or Space. You can keep building during a wave.", focus: () => ({ x: this.sendBtn.x - this.sendBtn.width, y: this.sendBtn.y, w: this.sendBtn.width, h: this.sendBtn.height }), done: () => this.phase === "wave" || this.pDone },
      { text: "A threat actor is coming at the back: antivirus can't hurt it (IMMUNE). Each defense only stops its own kind of threat. Build a FIREWALL beside the path before it reaches the servers.", focus: tool("FW"), done: () => has("FW") || this.pDone },
      { text: "Watch it get stopped. Click a built defense to upgrade or sell it. Some waves also cut the main cable: only a backup link on the 2nd-link spot keeps the servers up.", focus: () => {
          const fw = [...this.built.values()].find((b) => b.t === "FW");
          const p = fw ? SPOTS[fw.spot] : SPOTS[BACKUP_SPOT];
          return { x: p.x - 40, y: p.y - 40, w: 80, h: 80 };
        }, done: () => this.pDone },
    ], () => {
      this.practice = null;
      for (const b of this.built.values()) {
        b.img.destroy();
        b.pips.destroy();
      }
      this.built.clear();
      for (const e of this.enemies) e.img.destroy();
      this.enemies = [];
      this.queue = [];
      this.wave = null;
      this.select(null);
      this.closeMenu();
      this.coins = lv.start;
      this.lives = lv.lives;
      this.beginBuild();
      this.say("The real waves start now: graded from here.", "#ffe27a", 3000);
    }, { box: () => ({ x: 300, y: 104, w: 760 }) });
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(_time: number, delta: number) {
    if (!this.cfg.seed || this.phase === "done") return;
    this.practice?.update();
    const playing = this.ready && this.inputOn;
    this.fx.clear();
    this.drawRanges();
    if (!playing || this.phase !== "wave" || !this.wave) {
      this.drawBars();
      return;
    }
    const dt = Math.min(0.05, delta / 1000) * this.speed;
    this.clock += dt;
    while (this.queue.length && this.queue[0].at <= this.clock) this.spawn(this.queue.shift()!.kind);
    if (this.cutAt >= 0 && this.clock >= this.cutAt) {
      this.cutAt = -1;
      this.cutCable();
    }
    /* QoS slows what's in range. */
    for (const e of this.enemies) e.slow = 1;
    for (const b of this.built.values()) {
      if (b.t !== "QOS") continue;
      const r = this.range(b);
      for (const e of this.enemies) if (!e.dead && Phaser.Math.Distance.Between(SPOTS[b.spot].x, SPOTS[b.spot].y, e.img.x, e.img.y) <= r) e.slow = e.kind === "DOS" ? 0.4 : 0.55;
    }
    /* Move. */
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.d += ENEMIES[e.kind].speed * e.slow * dt * (this.practice?.active ? 1.8 : 1);
      const p = pathAt(e.d);
      e.img.setPosition(p.x, p.y + Math.sin((e.d + e.max) / 9) * 2);
      if (e.d >= LEN) {
        e.dead = true;
        e.img.destroy();
        if (!this.practice?.active) {
          this.lives -= e.kind === "DOS" ? 1 : 2;
          this.leaked.add(e.kind);
          this.checkLives();
        }
        this.sfx("hurt");
        this.float(SERVERS.x, SERVERS.y - 30, `${ENEMIES[e.kind].name} got in!`, "#ff6b8e");
        this.refreshHud();
      }
    }
    /* Fire. */
    for (const b of this.built.values()) {
      const info = TOWER_INFO[b.t];
      if (!info.rate) continue;
      b.cool -= dt;
      if (b.cool > 0) continue;
      const sx = SPOTS[b.spot].x;
      const sy = SPOTS[b.spot].y;
      const r = this.range(b);
      const inRange = this.enemies.filter((e) => !e.dead && Phaser.Math.Distance.Between(sx, sy, e.img.x, e.img.y) <= r).sort((a, c) => c.d - a.d);
      if (!inRange.length) continue;
      const hurt = inRange.filter((e) => ENEMIES[e.kind].counter === b.t);
      b.cool = info.rate;
      if (!hurt.length) {
        const e = inRange[0];
        this.beams.push({ x1: sx, y1: sy, x2: e.img.x, y2: e.img.y, color: COLOR[b.t], ttl: 0.08 });
        if (this.clock - e.immuneAt > 1.4) {
          e.immuneAt = this.clock;
          this.float(e.img.x, e.img.y - 24, "IMMUNE", "#c8d6f0");
        }
        continue;
      }
      const dmg = info.dmg * (1 + 0.5 * (b.level - 1));
      for (const e of hurt.slice(0, b.t === "FW" ? 3 : 1)) {
        this.beams.push({ x1: sx, y1: sy, x2: e.img.x, y2: e.img.y, color: COLOR[b.t], ttl: 0.1 });
        e.hp -= dmg;
        if (e.hp <= 0) this.kill(e);
      }
      this.sfx("hit");
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.beams = this.beams.filter((bm) => (bm.ttl -= dt) > 0);
    for (const bm of this.beams) this.fx.lineStyle(3, bm.color, 0.9).lineBetween(bm.x1, bm.y1, bm.x2, bm.y2);
    this.drawBars();
    if (!this.queue.length && !this.enemies.length && this.cutAt < 0) this.waveOver();
  }

  private kill(e: Enemy) {
    e.dead = true;
    const reward = ENEMIES[e.kind].reward;
    if (!this.practice?.active) this.coins += reward;
    for (let i = 0; i < 6; i++) {
      const s = this.add.image(e.img.x, e.img.y, "nd-px").setTint(0xffffff).setScale(1.6).setDepth(9);
      this.tweens.add({ targets: s, x: e.img.x + Phaser.Math.Between(-26, 26), y: e.img.y + Phaser.Math.Between(-26, 26), alpha: 0, duration: 320, onComplete: () => s.destroy() });
    }
    if (!this.practice?.active) this.float(e.img.x, e.img.y - 18, `+${reward}`, "#ffe27a");
    e.img.destroy();
    this.refreshHud();
  }

  private range(b: Built) {
    return TOWER_INFO[b.t].range + 15 * (b.level - 1);
  }

  private drawRanges() {
    const ring = (x: number, y: number, r: number, color: number) => this.fx.fillStyle(color, 0.08).fillCircle(x, y, r).lineStyle(2, color, 0.6).strokeCircle(x, y, r);
    if (this.selected && this.hoverSpot >= 0 && !this.built.has(this.hoverSpot) && TOWER_INFO[this.selected].range) {
      const p = SPOTS[this.hoverSpot];
      ring(p.x, p.y, TOWER_INFO[this.selected].range, COLOR[this.selected]);
    }
    const show = this.menuSpot >= 0 ? this.menuSpot : this.hoverSpot;
    const b = this.built.get(show);
    if (b && TOWER_INFO[b.t].range) ring(SPOTS[show].x, SPOTS[show].y, this.range(b), COLOR[b.t]);
    /* Free spots glow while placing. */
    this.spotImgs.forEach((img, i) => {
      const can = this.selected && !this.built.has(i) && (this.selected === "BKP") === (i === BACKUP_SPOT);
      img.setTexture(can ? "nd-pad-on" : "nd-pad");
      img.setAlpha(this.built.has(i) ? 0.5 : 1);
    });
  }

  private drawBars() {
    for (const e of this.enemies) {
      if (e.dead || e.hp >= e.max) continue;
      const w = e.kind === "DOS" ? 18 : 30;
      const x = e.img.x - w / 2;
      const y = e.img.y - (e.kind === "DOS" ? 16 : 26);
      this.fx.fillStyle(0x04060c, 0.9).fillRect(x - 1, y - 1, w + 2, 6).fillStyle(0x7dff9a, 1).fillRect(x, y, w * Math.max(0, e.hp / e.max), 4);
    }
  }

  private status() {
    let held = 0;
    for (const v of this.calls.values()) if (isRight(v)) held++;
    this.bridge.emit("status", { text: `✓ ${held}  ✗ ${this.calls.size - held}` });
    this.bridge.emit("progress", { value: Math.min(1, this.calls.size / Math.max(1, this.waves.length)), label: `Wave ${Math.min(this.wi + 1, this.waves.length)}/${this.waves.length}` });
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private float(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(12).setResolution(2);
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, duration: 800, onComplete: () => t.destroy() });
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

