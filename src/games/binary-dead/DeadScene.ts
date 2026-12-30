import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  BASE_NAME, DIGITS, isDifficulty, LEVELS, makeZombies, parseTyped, readLog, show, working,
  type Base, type Difficulty, type Zombie,
} from "@/lib/skill/binary-dead";
import { ART_SCALE, makeArt } from "./art";
import { showReview } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   BINARY OF THE DEAD (Module 5: Number Systems), a typing shooter in
   the style of Typing of the Dead, single player

   Controls: type the conversion (0–9, A–F), Backspace to fix, Enter
   or Space to fire. The keypad at the bottom does the same with a
   mouse or a finger. The nearest zombie is always the target.

   Each zombie process holds up a number and the base to convert it to.
   The first shot at each one is its grade ("4:162", what was typed, as
   a number); a zombie that reaches you first is "X". A miss only says
   MISS (no answer: it's a final assessment) and the zombie keeps coming;
   the working for every miss is in the review at the end. Losing
   hearts costs time, never the grade (free continues).
   ══════════════════════════════════════════════════════════════ */

const W = 960;
const H = 600;
const VX = 480;
const FAR_Y = 268;
const NEAR_Y = 548;
const LANES = [0, -1, 1];

type Walker = {
  k: number;
  z: Zombie;
  t: number; // 0 far … 1 at you
  lane: number;
  look: number;
  s: Phaser.GameObjects.Sprite;
  sign: Phaser.GameObjects.Container;
  signBox: Phaser.GameObjects.Graphics;
  dying: boolean;
};

export class DeadScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private zombies: Zombie[] = [];
  private calls = new Map<number, number | "X">();
  private next = 0;
  private walkers: Walker[] = [];
  private nextSpawn = 0;
  private finished = false;
  private hearts = 3;
  private score = 0;
  private typed = "";
  private targetK = -1;
  private practice: Practice | null = null;

  private blaster!: Phaser.GameObjects.Image;
  private bg!: Phaser.GameObjects.Image;
  private inputText!: Phaser.GameObjects.Text;
  private baseText!: Phaser.GameObjects.Text;
  private keypad!: Phaser.GameObjects.Container;
  private keypadBase: Base | null = null;
  private heartImgs: Phaser.GameObjects.Image[] = [];
  private scoreText!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "bd-play" });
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
    this.zombies = makeZombies(this.cfg.seed, this.difficulty);
    for (const [k, v] of saved.calls) if (k < this.zombies.length) this.calls.set(k, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    while (this.next < this.zombies.length && this.calls.has(this.next)) this.next++;

    /* The corridor, anchored at its vanishing point so it can grow to cover wide screens. */
    this.bg = this.add.image(VX, 230, "bd-corridor").setOrigin(0.5, 460 / 1200).setScale(ART_SCALE).setDepth(-10);
    this.buildHud();
    this.input.keyboard!.on("keydown", (e: KeyboardEvent) => this.onKey(e));
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));
    /* Flickering lights. */
    const dark = this.add.rectangle(W / 2, H / 2, W * 3, H * 3, 0x000000, 0).setDepth(-5);
    this.time.addEvent({ delay: 2600, loop: true, callback: () => {
      if (Math.random() < 0.5) this.tweens.add({ targets: dark, fillAlpha: 0.35, duration: 60, yoyo: true, repeat: 2 });
    } });

    this.flashBanner("BINARY OF THE DEAD", 1800);
    this.say("Type the conversion on each zombie's sign and press Enter to fire. The nearest zombie is your target.", "#e9fbff", 6000);
    this.nextSpawn = this.time.now + 2000;
    if (this.next >= this.zombies.length) this.finish();
    else if (this.calls.size === 0) this.startPractice();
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
    /* The corridor covers whatever is visible around the play area. */
    const k = Math.max(this.scale.width / zoom / W, this.scale.height / zoom / H, 1) * 1.15;
    this.bg?.setScale(ART_SCALE * k);
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    this.nextSpawn = Infinity;
    const sample: Zombie = { value: 5, from: "dec", to: "bin" };
    this.time.delayedCall(600, () => this.spawn(sample));
    let seen = false;
    const w = () => {
      const x = this.walkers.find((y) => y.k === -1) ?? null;
      if (x) seen = true;
      return x;
    };
    const sign = () => {
      const x = w();
      return x ? { x: x.sign.x, y: x.sign.y - 36 } : null;
    };
    this.practice = new Practice(this, [
      { text: "A zombie is coming. Its sign shows a number and the base to convert it to: here 5 (decimal) → BINARY. This one is practice: it won't reach you.", at: sign, done: () => { const x = w(); return seen && (!x || x.t > 0.12 || x.dying || this.typed.length > 0); } },
      { text: "5 = 4 + 1, so in binary it's 101 (the 4s place and the 1s place). Type 1 0 1 with the keyboard or the keypad at the bottom. Leading zeros are optional (00000101 counts too).", at: sign, done: () => { const x = w(); return seen && (this.typed.replace(/^0+/, "") === "101" || !x || x.dying); } },
      { text: "Press Enter (or FIRE) to shoot. In the real run, your first shot at each zombie is what counts.", at: () => ({ x: this.blaster.x - 92, y: this.blaster.y - 110 }), done: () => { const x = w(); return seen && (!x || x.dying); } },
    ], () => {
      for (const x of this.walkers.filter((y) => y.k === -1)) this.remove(x);
      this.practice = null;
      this.typed = "";
      this.nextSpawn = this.time.now + 1500;
      this.say("The real run starts now. Your first shot at each zombie counts.", "#ffe27a", 3600);
    }, { spot: { w: 220, h: 110, dy: 50 } });
  }

  /* ─────────────────────────── zombies ─────────────────────────── */

  private spawn(sample?: Zombie) {
    if (sample) {
      this.spawnWalker(-1, sample);
      return;
    }
    if (this.next >= this.zombies.length) return;
    const k = this.next++;
    this.spawnWalker(k, this.zombies[k]);
  }

  private spawnWalker(k: number, z: Zombie) {
    const used = this.walkers.map((w) => w.lane);
    const lane = LANES.find((l) => !used.includes(l)) ?? 0;
    const look = Math.abs(k) % 3;
    const s = this.add.sprite(VX, FAR_Y, `bd-z${look}`, "walk-0").setOrigin(0.5, 0.96).setAlpha(0);
    this.tweens.add({ targets: s, alpha: 1, duration: 600 });
    const signBox = this.add.graphics();
    const num = this.add.text(0, -12, show(z.value, z.from), { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "22px", fontStyle: "bold", color: "#ffffff" }).setOrigin(0.5).setResolution(2);
    const to = this.add.text(0, 14, `→ ${BASE_NAME[z.to].toUpperCase()}`, { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "900", color: "#ffd23d" }).setOrigin(0.5).setResolution(2);
    const wSign = Math.max(110, num.width + 28);
    signBox.fillStyle(0x0a0e18, 0.94).fillRoundedRect(-wSign / 2, -30, wSign, 58, 8);
    const sign = this.add.container(VX, FAR_Y - 80, [signBox, num, to]);
    sign.setData("w", wSign);
    this.walkers.push({ k, z, t: 0, lane, look, s, sign, signBox, dying: false });
    this.sfx("spotted");
  }

  private place(w: Walker, time: number) {
    const e = Math.pow(w.t, 1.5);
    const y = FAR_Y + e * (NEAR_Y - FAR_Y);
    const scale = ART_SCALE * (0.22 + 1.25 * e);
    const x = VX + w.lane * (30 + e * 290) + Math.sin(time / 500 + w.k) * 6 * e;
    w.s.setPosition(x, y).setScale(scale).setDepth(10 + w.t * 10);
    w.s.setFrame(`walk-${Math.floor(time / 420 + w.k) % 2}`);
    const top = y - 320 * scale * 0.96;
    w.sign.setPosition(x, top - 34 * (0.6 + e * 0.6)).setScale(0.6 + e * 0.55).setDepth(30 + w.t * 10);
  }

  private target(): Walker | null {
    let best: Walker | null = null;
    for (const w of this.walkers) if (!w.dying && (!best || w.t > best.t)) best = w;
    return best;
  }

  private markTarget() {
    const tg = this.target();
    if ((tg?.k ?? -1) !== this.targetK) {
      this.targetK = tg?.k ?? -1;
      this.typed = "";
    }
    for (const w of this.walkers) {
      const on = w === tg;
      const wSign = w.sign.getData("w") as number;
      w.signBox.clear().fillStyle(0x0a0e18, 0.94).fillRoundedRect(-wSign / 2, -30, wSign, 58, 8).lineStyle(on ? 3 : 2, on ? 0xffd23d : 0x3a4660, 1).strokeRoundedRect(-wSign / 2, -30, wSign, 58, 8);
    }
    const base = tg?.z.to ?? null;
    if (base !== this.keypadBase) this.buildKeypad(base);
    this.drawInput();
  }

  /* ─────────────────────────── typing and firing (graded) ─────────────────────────── */

  private onKey(e: KeyboardEvent) {
    if (!this.ready || !this.inputOn || this.finished) return;
    const k = e.key;
    if (k === "Enter" || k === " ") {
      e.preventDefault?.();
      this.fire();
    } else if (k === "Backspace") this.typeKey("⌫");
    else if (k.length === 1) this.typeKey(k.toUpperCase());
  }

  private typeKey(ch: string) {
    const tg = this.target();
    if (!tg) return;
    if (ch === "⌫") this.typed = this.typed.slice(0, -1);
    else if (ch === "FIRE") return this.fire();
    else {
      const base = tg.z.to;
      const max = base === "bin" ? 8 : base === "dec" ? 3 : 2;
      if (!DIGITS[base].includes(ch) || this.typed.length >= max) {
        this.sfx("bounce");
        return;
      }
      this.typed += ch;
    }
    this.sfx("hit");
    this.drawInput();
  }

  private fire() {
    const tg = this.target();
    if (!tg || this.finished) return;
    const v = parseTyped(this.typed, tg.z.to);
    if (v === null) {
      this.say(`Type a ${BASE_NAME[tg.z.to]} number first.`, "#ffd3e2", 1600);
      this.sfx("bounce");
      return;
    }
    if (tg.k < 0) {
      /* The practice zombie: not graded, so it can say what was wrong. */
      this.shoot(tg);
      if (v === tg.z.value) {
        this.say("✓ Headshot! (Practice: not graded.)", "#3ddc84", 2200);
        this.kill(tg);
      } else {
        this.floatText(tg.sign.x, tg.sign.y - 40, "MISS", "#ff6b8e");
        this.say(`✗ Miss: ${show(tg.z.value, tg.z.from)} in binary is ${show(tg.z.value, "bin")}. Try again.`, "#ff9ab4", 3200);
      }
      this.typed = "";
      this.drawInput();
      return;
    }
    const first = !this.calls.has(tg.k);
    if (first) {
      this.calls.set(tg.k, v);
      this.log(`${tg.k}:${v}`);
    }
    this.shoot(tg);
    if (v === tg.z.value) {
      this.score += first ? 100 : 25;
      this.say(first ? "✓ Headshot!" : "✓ Down (your first shot is the one that counts).", first ? "#3ddc84" : "#ffb84d", 2000);
      this.kill(tg);
    } else {
      this.sfx("break");
      this.cameras.main.shake(140, 0.006);
      this.floatText(tg.sign.x, tg.sign.y - 40, "MISS", "#ff6b8e");
      this.say("✗ Miss! That isn't it. Try again (the answer is in the review at the end).", "#ff9ab4", 3200);
      tg.t = Math.max(0, tg.t - 0.06);
    }
    this.typed = "";
    this.drawInput();
    this.status();
  }

  private shoot(tg: Walker) {
    this.sfx("shoot");
    this.tweens.add({ targets: this.blaster, y: this.blaster.y + 14, angle: -4, duration: 60, yoyo: true });
    const f = this.add.image(this.blaster.x - 92, this.blaster.y - 92, "bd-flash").setScale(0.7).setDepth(95).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: f, alpha: 0, scale: 1, duration: 120, onComplete: () => f.destroy() });
    const g = this.add.graphics().setDepth(94).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(4, 0x9ff0ff, 0.9).lineBetween(this.blaster.x - 92, this.blaster.y - 92, tg.s.x, tg.s.y - tg.s.displayHeight * 0.75);
    this.tweens.add({ targets: g, alpha: 0, duration: 140, onComplete: () => g.destroy() });
  }

  private kill(w: Walker) {
    w.dying = true;
    this.sfx("explode");
    /* It dissolves into bits. */
    for (let i = 0; i < 26; i++) {
      const b = this.add.image(w.s.x + (Math.random() - 0.5) * w.s.displayWidth * 0.6, w.s.y - Math.random() * w.s.displayHeight, Math.random() < 0.5 ? "bd-bit0" : "bd-bit1")
        .setScale(0.4 + w.t * 0.6).setDepth(60).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: b, y: b.y - 60 - Math.random() * 80, x: b.x + (Math.random() - 0.5) * 80, alpha: 0, duration: 700 + Math.random() * 400, onComplete: () => b.destroy() });
    }
    this.tweens.add({ targets: [w.s, w.sign], alpha: 0, duration: 380, onComplete: () => this.remove(w) });
  }

  private bite(w: Walker) {
    w.dying = true;
    if (!this.calls.has(w.k)) {
      this.calls.set(w.k, "X");
      this.log(`${w.k}:X`);
    }
    this.hearts--;
    this.sfx("hurt");
    this.cameras.main.shake(260, 0.012);
    this.cameras.main.flash(200, 120, 0, 30);
    const free = this.hearts <= 0;
    if (free) this.hearts = 3;
    this.say(`✗ It got you!${free ? "  (Out of hearts: free continue.)" : ""}`, "#ff9ab4", 2600);
    this.tweens.add({ targets: [w.s, w.sign], alpha: 0, duration: 300, onComplete: () => this.remove(w) });
    this.drawHearts();
    this.status();
  }

  private remove(w: Walker) {
    w.s.destroy();
    w.sign.destroy();
    this.walkers = this.walkers.filter((x) => x !== w);
    this.nextSpawn = Math.min(this.nextSpawn, this.time.now + 1200);
    if (!this.practice?.active && this.next >= this.zombies.length && !this.walkers.length) this.finish();
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    let right = 0;
    this.zombies.forEach((z, i) => this.calls.get(i) === z.value && right++);
    this.flashBanner("CORRIDOR CLEARED", 2000);
    this.say(`${right} of ${this.zombies.length} zombies dropped with the first shot.`, "#3ddc84", 2400);
    this.status();
    const items = this.zombies.flatMap((z, i) => {
      const c = this.calls.get(i);
      if (c === z.value) return [];
      return [{
        title: `${show(z.value, z.from)} in ${BASE_NAME[z.to]}`,
        yours: c === undefined || c === "X" ? "it reached you" : show(c, z.to),
        right: show(z.value, z.to),
        why: working(z),
      }];
    });
    this.time.delayedCall(2400, () => showReview(this, this.bridge, items, this.zombies.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, delta: number) {
    if (!this.cfg.seed || this.finished) return;
    const lv = LEVELS[this.difficulty];
    const playing = this.ready && this.inputOn;
    this.practice?.update();
    if (playing) {
      const alive = this.walkers.filter((w) => !w.dying);
      const front = alive.reduce((m, w) => Math.max(m, w.t), 0);
      if (alive.length < lv.crowd && time > this.nextSpawn && (alive.length === 0 || front > 0.35)) {
        this.spawn();
        this.nextSpawn = time + 2600;
      }
      for (const w of this.walkers) {
        if (w.dying) continue;
        w.t += delta / (lv.walk * 1000);
        if (w.k < 0) w.t = Math.min(w.t, 0.55);
        else if (w.t >= 1) this.bite(w);
      }
    }
    for (const w of this.walkers) this.place(w, time);
    this.markTarget();
  }

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    const g = this.add.graphics().setDepth(90);
    g.fillStyle(0x05070f, 0.86).fillRoundedRect(150, H - 140, W - 300, 132, 14).lineStyle(2, 0x2fd6ff, 0.6).strokeRoundedRect(150, H - 140, W - 300, 132, 14);
    this.baseText = this.add.text(W / 2, H - 132, "", { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "900", color: "#ffd23d" }).setOrigin(0.5, 0).setDepth(91).setResolution(2);
    this.inputText = this.add.text(W / 2, H - 116, "", { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "26px", fontStyle: "bold", color: "#ffffff" }).setOrigin(0.5, 0).setDepth(91).setResolution(2);
    this.keypad = this.add.container(W / 2, H - 26).setDepth(92);
    this.blaster = this.add.image(W - 70, H - 30, "bd-blaster").setScale(0.42).setOrigin(0.5, 0.75).setDepth(93);
    for (let i = 0; i < 3; i++) this.heartImgs.push(this.add.image(28 + i * 26, H - 26, "bd-heart-on").setScale(0.55).setDepth(93));
    this.scoreText = this.add.text(18, H - 56, "", { fontFamily: "ui-monospace, monospace", fontSize: "13px", fontStyle: "bold", color: "#e9fbff" }).setDepth(93).setResolution(2);
    this.feed = this.add.text(W / 2, H - 150, "", { fontFamily: "Inter, sans-serif", fontSize: "15px", fontStyle: "800", color: "#e9fbff", align: "center", wordWrap: { width: 760 }, stroke: "#04060c", strokeThickness: 5 })
      .setOrigin(0.5, 1).setDepth(96).setAlpha(0).setResolution(2);
    this.banner = this.add.text(W / 2, 150, "", { fontFamily: "Inter, sans-serif", fontSize: "40px", fontStyle: "900", color: "#7dffb0", stroke: "#04060c", strokeThickness: 8 })
      .setOrigin(0.5).setDepth(97).setAlpha(0).setResolution(2);
    this.drawHearts();
  }

  /** On-screen keys for the target's base: the same as typing (for mouse and touch). Hex gets two rows. */
  private buildKeypad(base: Base | null) {
    this.keypadBase = base;
    this.keypad.removeAll(true);
    if (!base) return;
    const digits = [...DIGITS[base]];
    const rows = base === "hex" ? [digits.slice(0, 10), [...digits.slice(10), "⌫", "FIRE"]] : [[...digits, "⌫", "FIRE"]];
    const kw = base === "bin" ? 80 : 40;
    const gap = 5;
    rows.forEach((row, r) => {
      const y = rows.length === 2 ? (r === 0 ? -36 : 0) : -18;
      const widths = row.map((k) => (k === "FIRE" ? 84 : k === "⌫" ? 46 : kw));
      const total = widths.reduce((a, c) => a + c, 0) + gap * (row.length - 1);
      let x = -total / 2;
      row.forEach((k, i) => {
        const w = widths[i];
        const fire = k === "FIRE";
        const bg = this.add.rectangle(x + w / 2, y, w, 30, fire ? 0xff3d71 : 0x141c30, 1).setStrokeStyle(2, fire ? 0xff8fb1 : 0x2fd6ff, fire ? 1 : 0.5).setInteractive({ useHandCursor: true });
        const t = this.add.text(x + w / 2, y, k, { fontFamily: "ui-monospace, Menlo, monospace", fontSize: fire ? "13px" : "16px", fontStyle: "bold", color: "#ffffff" }).setOrigin(0.5).setResolution(2);
        bg.on("pointerdown", () => {
          if (!this.ready || !this.inputOn) return;
          bg.setFillStyle(fire ? 0xff8fb1 : 0x2fd6ff, 0.6);
          this.time.delayedCall(90, () => bg.active && bg.setFillStyle(fire ? 0xff3d71 : 0x141c30, 1));
          this.typeKey(k);
        });
        this.keypad.add([bg, t]);
        x += w + gap;
      });
    });
  }

  private drawInput() {
    const tg = this.target();
    if (!tg) {
      this.baseText.setText(this.finished ? "" : "…here they come");
      this.inputText.setText("");
      return;
    }
    const base = tg.z.to;
    this.baseText.setText(`TYPE ${show(tg.z.value, tg.z.from)} IN ${BASE_NAME[base].toUpperCase()} · ENTER FIRES`);
    let shown = this.typed;
    if (base === "bin" && shown.length > 4) shown = `${shown.slice(0, 4)} ${shown.slice(4)}`;
    if (base === "hex") shown = `0x${shown}`;
    const cursor = Math.floor(this.time.now / 400) % 2 ? "▌" : " ";
    this.inputText.setText(`> ${shown}${cursor}`);
  }

  private drawHearts() {
    this.heartImgs.forEach((h, i) => h.setTexture(i < this.hearts ? "bd-heart-on" : "bd-heart-off"));
    this.scoreText?.setText(`SCORE ${this.score}`);
  }

  private status() {
    let right = 0;
    for (const [k, v] of this.calls) if (this.zombies[k]?.value === v) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    const done = this.calls.size;
    this.bridge.emit("progress", { value: Math.min(1, done / Math.max(1, this.zombies.length)), label: `Zombie ${Math.min(done + 1, this.zombies.length)}/${this.zombies.length}` });
    this.drawHearts();
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "20px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(80).setResolution(2);
    this.tweens.add({ targets: t, y: y - 30, alpha: 0, duration: 700, onComplete: () => t.destroy() });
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
