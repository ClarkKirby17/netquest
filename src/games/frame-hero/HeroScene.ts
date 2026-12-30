import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  BEAT, isDifficulty, LEVELS, lesson, makeChart, MEDIUM_INFO, readLog, SECTION_BEATS,
  type Chart, type Difficulty, type Moment, type Note,
} from "@/lib/skill/frame-hero";
import { ART_SCALE, HW, LANE_COLORS, makeArt } from "./art";
import { showReview, type ReviewItem } from "../core/review";

/* ══════════════════════════════════════════════════════════════
   FRAME HERO (Module 7: Data Link Layer), a rhythm game, single player

   Controls: D F J K (or 1 2 3 4, or ← ↓ ↑ →) play the four lanes.
   Gamepad: X A B Y. Touch / mouse: tap a lane.

   The four lanes are four stations; each gem is a frame one of them
   sends. Play each gem as it crosses the line. The song moves across
   links (hub, switch, wireless, serial): when two stations want to send
   at the same moment, play what that link allows. Don't play a frame
   whose FCS fails (CRC ✗): it's discarded. Only those moments are
   graded, the first time; mistakes are explained in the review at the
   end, not during the song.
   ══════════════════════════════════════════════════════════════ */

const W = 960;
const H = 600;
const FONT = "Inter, sans-serif";
const PERFECT = 0.45;

type Live = Note & { sprite: Phaser.GameObjects.Image; hit: boolean; judged: boolean };

const wAt = (y: number) => HW.topW + ((y - HW.top) / (HW.hit - HW.top)) * (HW.hitW - HW.topW);
const laneX = (lane: number, y: number) => HW.cx + ((lane + 0.5) / 4 - 0.5) * wAt(y);
/* Perspective: p = 0 far end, 1 at the hit line. */
const yAt = (p: number) => HW.top + (HW.hit - HW.top) * Math.pow(Math.max(0, p), 1.6);

export class HeroScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private chart!: Chart;
  private window = 150;
  private travel = 2000;
  private calls = new Map<number, number>();
  /** Notes of each graded moment played so far, this run. */
  private tally = new Map<number, number>();
  private review: ReviewItem[] = [];

  private songT = 0;
  private over = false;
  private nextSpawn = 0;
  private live: Live[] = [];
  private section = -1;

  private score = 0;
  private combo = 0;
  private best = 0;
  private hitCount = 0;
  private noteCount = 0;

  private frets: Phaser.GameObjects.Image[] = [];
  private fretLit = [0, 0, 0, 0];
  private beatGfx!: Phaser.GameObjects.Graphics;
  private laneDim!: Phaser.GameObjects.Graphics;
  private device!: Phaser.GameObjects.Image;
  private devName!: Phaser.GameObjects.Text;
  private devSub!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private meter!: Phaser.GameObjects.Rectangle;
  private crowd!: Phaser.GameObjects.Image;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private padPrev = [false, false, false, false];
  private tapQueue: number[] = [];

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "fh-play" });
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
    const lv = LEVELS[this.difficulty];
    this.window = lv.window;
    this.travel = lv.travel;
    this.chart = makeChart(this.cfg.seed, this.difficulty);
    for (const [k, v] of saved.calls) if (k < this.chart.moments.length) this.calls.set(k, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    for (const n of this.chart.notes) if (n.g >= 0) this.left.set(n.g, (this.left.get(n.g) ?? 0) + 1);
    /* A reload replays the song; moments graded before keep their first try. */
    for (const [k, v] of this.calls) {
      const m = this.chart.moments[k];
      if (m && v !== m.expect) this.review.push(this.reviewItem(m, v));
    }

    this.crowd = this.add.image(0, 0, "fh-stage").setOrigin(0).setScale(ART_SCALE);
    this.add.image(0, 0, "fh-highway").setOrigin(0).setScale(ART_SCALE).setDepth(1);
    this.laneDim = this.add.graphics().setDepth(1.5);
    this.beatGfx = this.add.graphics().setDepth(2);
    for (let k = 0; k < 4; k++) {
      const f = this.add.image(laneX(k, HW.hit), HW.hit + 4, `fh-fret-${k}`, "off").setScale(0.95 * ART_SCALE * 2 * (wAt(HW.hit) / 4 / 120)).setDepth(3);
      this.frets.push(f);
      this.add.text(laneX(k, HW.hit), HW.hit + 46, ["D", "F", "J", "K"][k], { fontFamily: FONT, fontSize: "16px", fontStyle: "900", color: LANE_COLORS[k][0], stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(3);
    }

    /* Left: the link on stage now. Right: score and combo. */
    this.device = this.add.image(112, 250, "fh-hub").setScale(0.8).setDepth(4).setAlpha(0);
    this.devName = this.add.text(112, 320, "", { fontFamily: FONT, fontSize: "22px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(4);
    this.devSub = this.add.text(112, 348, "", { fontFamily: FONT, fontSize: "12px", fontStyle: "700", color: "#c8d6f0", stroke: "#04060c", strokeThickness: 4, align: "center", wordWrap: { width: 190 } }).setOrigin(0.5, 0).setDepth(4);
    this.scoreText = this.add.text(850, 200, "0", { fontFamily: FONT, fontSize: "30px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 6 }).setOrigin(0.5).setDepth(4);
    this.add.text(850, 172, "SCORE", { fontFamily: FONT, fontSize: "11px", fontStyle: "900", color: "#9fb4d8", stroke: "#04060c", strokeThickness: 3 }).setOrigin(0.5).setDepth(4);
    this.comboText = this.add.text(850, 250, "", { fontFamily: FONT, fontSize: "18px", fontStyle: "900", color: "#ffd23d", stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(4);
    this.add.rectangle(850, 300, 140, 12, 0x05070c, 0.9).setStrokeStyle(2, 0x2fd6ff).setDepth(4);
    this.meter = this.add.rectangle(781, 300, 0, 8, 0x3ddc84).setOrigin(0, 0.5).setDepth(4);
    this.banner = this.add.text(W / 2, 220, "", { fontFamily: FONT, fontSize: "40px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 8 }).setOrigin(0.5).setDepth(20).setAlpha(0);
    this.bannerSub = this.add.text(W / 2, 266, "", { fontFamily: FONT, fontSize: "16px", fontStyle: "800", color: "#e9fbff", stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(20).setAlpha(0);

    this.keys = this.input.keyboard!.addKeys("D,F,J,K,ONE,TWO,THREE,FOUR,LEFT,DOWN,UP,RIGHT") as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      const wp = this.cameras.main.getWorldPoint(p.x, p.y);
      if (wp.y < HW.top + 60) return;
      const y = Math.min(HW.hit, Math.max(HW.top, wp.y));
      const left = HW.cx - wAt(y) / 2;
      const lane = Math.floor(((wp.x - left) / wAt(y)) * 4);
      if (lane >= 0 && lane < 4) this.tapQueue.push(lane);
    });

    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    if (this.calls.size >= this.chart.moments.length) {
      this.finish();
    } else {
      this.showBanner("FRAME HERO", "Play each frame as it hits the line", 2200);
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

  update(_t: number, delta: number) {
    if (!this.cfg.seed || this.over || !this.keys) return;
    const playing = this.ready && this.inputOn;
    if (!playing) {
      this.tapQueue = [];
      return;
    }
    this.songT += Math.min(delta, 50);
    const now = this.songT;

    /* Spawn gems that come into view. */
    const notes = this.chart.notes;
    while (this.nextSpawn < notes.length && notes[this.nextSpawn].t - this.travel <= now) {
      const n = notes[this.nextSpawn++];
      const key = n.kind === "bad" ? "fh-bad" : `fh-gem-${n.lane}`;
      const sprite = this.add.image(0, 0, key).setDepth(5 + n.t / 1e6);
      this.live.push({ ...n, sprite, hit: false, judged: false });
    }

    /* Section changes. */
    const si = this.chart.sections.findIndex((s, i) => now >= s.start - BEAT && (i === this.chart.sections.length - 1 || now < this.chart.sections[i + 1].start - BEAT));
    if (si !== this.section && si >= 0) this.enterSection(si);

    /* Input. */
    const k = this.keys;
    const J = Phaser.Input.Keyboard.JustDown;
    const pressed = [
      J(k.D) || J(k.ONE) || J(k.LEFT),
      J(k.F) || J(k.TWO) || J(k.DOWN),
      J(k.J) || J(k.THREE) || J(k.UP),
      J(k.K) || J(k.FOUR) || J(k.RIGHT),
    ];
    const gp = this.input.gamepad?.getPad(0);
    if (gp) {
      const b = [gp.X, gp.A, gp.B, gp.Y];
      b.forEach((v, i) => {
        if (v && !this.padPrev[i]) pressed[i] = true;
        this.padPrev[i] = Boolean(v);
      });
    }
    for (const lane of this.tapQueue) pressed[lane] = true;
    this.tapQueue = [];
    pressed.forEach((p, lane) => p && this.press(lane, now));

    /* Move gems, judge the ones that went past. */
    for (const n of this.live) {
      if (n.judged) continue;
      if (now > n.t + this.window) this.pass(n);
    }
    for (const n of this.live) {
      if (n.judged && !n.sprite.active) continue;
      const p = 1 - (n.t - now) / this.travel;
      const y = p <= 1 ? yAt(p) : HW.hit + (p - 1) * 260;
      const s = (wAt(Math.min(y, 600)) / HW.hitW) * 0.9;
      n.sprite.setPosition(laneX(n.lane, Math.min(y, 600)), y).setScale(s).setAlpha(Math.min(1, p * 4));
      if (n.hit || y > 640) n.sprite.setVisible(false);
    }
    this.live = this.live.filter((n) => {
      const gone = n.judged && (n.hit || n.sprite.y > 640);
      if (gone) n.sprite.destroy();
      return !gone;
    });

    /* Beat lines scrolling down. */
    this.beatGfx.clear();
    const firstBeat = Math.ceil(now / BEAT) * BEAT;
    for (let t = firstBeat; t < now + this.travel; t += BEAT / 2) {
      const p = 1 - (t - now) / this.travel;
      const y = yAt(p);
      const w = wAt(y);
      const strong = Math.round(t / BEAT) % 4 === 0 && Math.abs(t / BEAT - Math.round(t / BEAT)) < 0.01;
      const halfBeat = Math.abs(t / BEAT - Math.round(t / BEAT)) > 0.25;
      this.beatGfx.lineStyle(strong ? 3 : halfBeat ? 1 : 2, 0xffffff, (strong ? 0.35 : halfBeat ? 0.08 : 0.18) * Math.min(1, p * 3));
      this.beatGfx.lineBetween(HW.cx - w / 2, y, HW.cx + w / 2, y);
    }

    /* Frets glow briefly after a press. */
    for (let i = 0; i < 4; i++) {
      if (this.fretLit[i] > 0) this.fretLit[i] -= delta;
      this.frets[i].setFrame(this.fretLit[i] > 0 ? "on" : "off");
    }
    /* The crowd bounces on the beat. */
    const beatPhase = (now % BEAT) / BEAT;
    this.crowd.setY(-Math.max(0, 1 - beatPhase * 4) * 2);

    if (now > this.chart.length && !this.over) this.finish();
  }

  private press(lane: number, now: number) {
    this.fretLit[lane] = 110;
    let best: Live | null = null;
    for (const n of this.live) {
      if (n.judged || n.lane !== lane) continue;
      const d = Math.abs(n.t - now);
      if (d <= this.window && (!best || d < Math.abs(best.t - now))) best = n;
    }
    if (!best) {
      /* A press with nothing there: noise on the line. */
      this.breakCombo("");
      return;
    }
    best.judged = true;
    best.hit = true;
    if (best.g >= 0) this.tally.set(best.g, (this.tally.get(best.g) ?? 0) + 1);
    const x = laneX(lane, HW.hit);
    if (best.kind === "note") {
      const perfect = Math.abs(best.t - now) <= this.window * PERFECT;
      this.combo++;
      this.best = Math.max(this.best, this.combo);
      this.hitCount++;
      this.score += (perfect ? 100 : 60) * this.mult();
      this.sparkle(x, HW.hit, LANE_COLORS[lane][2]);
      this.pop(x, HW.hit - 40, perfect ? "PERFECT" : "GOOD", perfect ? "#ffffff" : "#c8d6f0");
      this.sfx("bounce");
    } else {
      /* A graded gem: it's sent; whether that was right shows once its moment closes. */
      this.sparkle(x, HW.hit, best.kind === "bad" ? 0xff3d71 : LANE_COLORS[lane][2]);
      this.sfx("bounce");
      this.noteDone(best.g);
    }
    this.hud();
  }

  /** A gem went past the window. */
  private pass(n: Live) {
    n.judged = true;
    if (n.kind === "note") {
      this.breakCombo("MISS");
      this.noteCount++;
    }
    if (n.g >= 0) this.noteDone(n.g);
    if (n.kind === "note") this.hud();
  }

  /** One note of a graded moment is played or gone; the moment closes with its last note. */
  private noteDone(k: number) {
    const left = (this.left.get(k) ?? 1) - 1;
    this.left.set(k, left);
    if (left <= 0) this.closeMoment(k);
  }
  private left = new Map<number, number>();

  private closeMoment(k: number) {
    const m = this.chart.moments[k];
    if (!m || this.done.has(k)) return;
    this.done.add(k);
    const played = this.tally.get(k) ?? 0;
    const first = !this.calls.has(k);
    if (first) {
      this.calls.set(k, played);
      this.log(`${k}:${played}`);
    }
    const right = played === m.expect;
    const lanes = this.chart.notes.filter((n) => n.g === k).map((n) => n.lane);
    const x = lanes.reduce((a, b) => a + laneX(b, HW.hit), 0) / lanes.length;
    if (first && !right) this.review.push(this.reviewItem(m, played));
    if (right) {
      this.combo += 2;
      this.best = Math.max(this.best, this.combo);
      this.score += 250 * this.mult();
      this.pop(x, HW.hit - 70, "★ CLEAN", "#7dff9a");
      const star = this.add.image(x, HW.hit - 20, "fh-star").setScale(0.5).setDepth(21).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: star, y: HW.hit - 120, alpha: 0, scale: 1, duration: 700, onComplete: () => star.destroy() });
      this.sfx("power");
    } else {
      this.combo = 0;
      this.pop(x, HW.hit - 70, "✗ LINK ERROR", "#ff6b8e");
      this.cameras.main.shake(160, 0.004);
      this.sfx("hurt");
    }
    this.status();
    this.hud();
  }
  private done = new Set<number>();

  private reviewItem(m: Moment, played: number): ReviewItem {
    const info = MEDIUM_INFO[m.medium];
    if (m.kind === "bad") {
      return {
        title: `Bad frame (CRC ✗) on the ${info.name.toLowerCase()} section`,
        yours: "Played it: the corrupted frame was passed up.",
        right: "Don't play it: discard the frame.",
        why: lesson(m),
      };
    }
    const yours = played === 2 ? "Sent both frames at once." : played === 1 ? "Sent one frame; the other waited." : "Sent neither frame.";
    return {
      title: `Two stations at once on ${info.sub}`,
      yours,
      right: m.expect === 2 ? "Send both: full-duplex, no contention." : "Send exactly one; the other backs off.",
      why: lesson(m),
    };
  }

  private enterSection(i: number) {
    this.section = i;
    const s = this.chart.sections[i];
    const info = MEDIUM_INFO[s.medium];
    this.device.setTexture(`fh-${s.medium}`).setAlpha(0).setScale(0.6);
    this.tweens.add({ targets: this.device, alpha: 1, scale: 0.8, duration: 300 });
    this.devName.setText(info.name);
    this.devSub.setText(`${info.sub}`);
    this.showBanner(`${info.name}`, `Now on ${info.sub}`, BEAT * 2.5);
    /* Serial uses two lanes: the two routers. */
    this.laneDim.clear();
    for (let lane = 0; lane < 4; lane++) {
      if (info.lanes.includes(lane)) continue;
      const pts = [
        { x: HW.cx + (lane / 4 - 0.5) * wAt(HW.top), y: HW.top },
        { x: HW.cx + ((lane + 1) / 4 - 0.5) * wAt(HW.top), y: HW.top },
        { x: HW.cx + ((lane + 1) / 4 - 0.5) * wAt(600), y: 600 },
        { x: HW.cx + (lane / 4 - 0.5) * wAt(600), y: 600 },
      ];
      this.laneDim.fillStyle(0x000000, 0.55).fillPoints(pts, true);
    }
    this.bridge.emit("progress", { value: i / this.chart.sections.length, label: `Set ${i + 1}/${this.chart.sections.length} · ${info.name}` });
    void SECTION_BEATS;
  }

  private finish() {
    if (this.over) return;
    this.over = true;
    /* Anything still open (song ended mid-moment) closes now. */
    for (const n of this.live) if (!n.judged) this.pass(n);
    for (const m of this.chart.moments) if (!this.calls.has(m.k) && !this.done.has(m.k)) this.closeMoment(m.k);
    const right = [...this.calls.entries()].filter(([k, v]) => this.chart.moments[k]?.expect === v).length;
    const acc = this.noteCount + this.hitCount > 0 ? Math.round((this.hitCount / (this.noteCount + this.hitCount)) * 100) : 0;
    this.showBanner("SET COMPLETE", `${right}/${this.chart.moments.length} clean · best combo ${this.best} · ${acc}% notes`, 2200);
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.sfx("power");
    this.time.delayedCall(2600, () => showReview(this, this.bridge, this.review, this.chart.moments.length, () => this.bridge.emit("complete", undefined)));
  }

  private mult() {
    return this.combo >= 30 ? 4 : this.combo >= 20 ? 3 : this.combo >= 10 ? 2 : 1;
  }

  private breakCombo(label: string) {
    if (this.combo >= 5 && label) this.pop(W / 2, HW.hit - 110, "COMBO LOST", "#ff9fb4");
    this.combo = 0;
    if (label) this.pop(W / 2 + (Math.random() - 0.5) * 120, HW.hit - 40, label, "#8fa7c4");
    this.hud();
  }

  private hud() {
    this.scoreText.setText(this.score.toLocaleString());
    const m = this.mult();
    this.comboText.setText(this.combo > 0 ? `${this.combo} COMBO${m > 1 ? `  ×${m}` : ""}` : "");
    this.meter.width = 136 * Math.min(1, (this.combo % 10) / 10 + (m >= 4 ? 1 : 0));
  }

  private status() {
    let right = 0;
    for (const [k, v] of this.calls) if (this.chart.moments[k]?.expect === v) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}  · ${this.calls.size}/${this.chart.moments.length}` });
  }

  private showBanner(s: string, sub: string, ms: number) {
    for (const t of [this.banner, this.bannerSub]) this.tweens.killTweensOf(t);
    this.banner.setText(s).setAlpha(1).setScale(0.8);
    this.bannerSub.setText(sub).setAlpha(1);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 200 });
    this.tweens.add({ targets: [this.banner, this.bannerSub], alpha: 0, delay: ms, duration: 400 });
  }

  private pop(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: FONT, fontSize: "16px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(22);
    this.tweens.add({ targets: t, y: y - 30, alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  private sparkle(x: number, y: number, tint: number) {
    for (let i = 0; i < 10; i++) {
      const p = this.add.image(x, y, "fh-px").setTint(tint).setDepth(21).setBlendMode(Phaser.BlendModes.ADD).setScale(1.4);
      const a = Math.random() * Math.PI * 2;
      const d = 20 + Math.random() * 40;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d - 20, alpha: 0, duration: 380, onComplete: () => p.destroy() });
    }
    const ring = this.add.circle(x, y, 18, tint, 0).setStrokeStyle(4, tint).setDepth(21);
    this.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
