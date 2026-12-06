import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   FIREWALL GARDEN (lane defense, in the spirit of Plants vs. Zombies)

   Five lanes; your servers are on the left, malware walks in from the
   right. Spend bandwidth on defenses and place them on the grid:
     · bandwidth node (makes bandwidth: the "sunflower"),
     · antivirus turret (shoots down its lane),
     · firewall wall (blocks and soaks hits),
     · patch mine (unlocked by your first answer: blows up what steps on it),
     · honeypot (unlocked by your second: sticky bolts slow malware).
   Malware: worms, fast spam, tanky trojans and ransomware that eats
   defenses fast. Every so often a big wave rolls in. The first breach
   in a lane triggers that lane's emergency purge (it clears the lane);
   after that, a breach costs a heart in arcade runs.

   Controls: click a card at the top (or press 1–5), then click a cell
   (or move the cursor with the arrow keys / WASD and press Space / E).

   Questions don't stop the defense. Every minute or so of play (the
   pacing setting) a ? packet drifts down: click it (or put the cursor
   on it and press Space) when you're ready; it opens by itself after
   ~20 s. The lanes freeze, lettered packets land in the lower lanes
   (clear of the question banner): click the right one (or press 1–6).
   A right answer gives +150 bandwidth. The pick goes to the server.
   After the last question: the final wave, then the run ends.
   ══════════════════════════════════════════════════════════════ */

const W = 480;
const H = 330;
const BAR_H = 42;
const LANES = 5;
const COLS = 9;
const CELL_W = 48;
const CELL_H = 54;
const GRID_X = 40; // the servers sit left of this
const GRID_Y = BAR_H + 8;
const laneY = (l: number) => GRID_Y + l * CELL_H + CELL_H / 2;
const colX = (c: number) => GRID_X + c * CELL_W + CELL_W / 2;

type DefKind = "node" | "turret" | "wall" | "mine" | "honey";
const DEFS: Record<DefKind, { tex: string; cost: number; hp: number; cooldown: number; name: string }> = {
  node: { tex: "pi-node", cost: 50, hp: 4, cooldown: 5000, name: "Bandwidth node" },
  turret: { tex: "pi-turret", cost: 100, hp: 4, cooldown: 5000, name: "Antivirus turret" },
  wall: { tex: "pi-wall", cost: 50, hp: 14, cooldown: 12000, name: "Firewall wall" },
  mine: { tex: "pi-mine", cost: 25, hp: 2, cooldown: 15000, name: "Patch mine" },
  honey: { tex: "pi-honey", cost: 125, hp: 4, cooldown: 7000, name: "Honeypot" },
};
const ORDER: DefKind[] = ["node", "turret", "wall", "mine", "honey"];

type BugKind = "worm" | "spam" | "trojan" | "ransom";
const FIRST_BUG_MS = 22000;
const FIRST_BIG_WAVE_MS = 150000;
const INCOME_EVERY_MS = 9000;

const BUGS: Record<BugKind, { tex: string; hp: number; speed: number; bite: number }> = {
  worm: { tex: "pi-worm", hp: 6, speed: 13, bite: 1 },
  spam: { tex: "pi-spam", hp: 3, speed: 20, bite: 1 },
  trojan: { tex: "pi-armor", hp: 18, speed: 9, bite: 1 },
  ransom: { tex: "pi-ransom", hp: 9, speed: 13, bite: 3 },
};

type Defense = { kind: DefKind; lane: number; col: number; img: Phaser.GameObjects.Image; hp: number; actAt: number; armedAt: number };
type Bug = { kind: BugKind; lane: number; x: number; hp: number; img: Phaser.GameObjects.Image; slowUntil: number; biteAt: number };
type Bolt = { lane: number; x: number; img: Phaser.GameObjects.Image; sticky: boolean };
type Answer = { choiceId: number; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };

export class InvadersScene extends BaseAssessmentScene {
  private defs: Defense[] = [];
  private bugs: Bug[] = [];
  private bolts: Bolt[] = [];
  private answers: Answer[] = [];
  private cards: { kind: DefKind; box: Phaser.GameObjects.Rectangle; icon: Phaser.GameObjects.Image; cost: Phaser.GameObjects.Text; shade: Phaser.GameObjects.Rectangle; readyAt: number }[] = [];
  private bandwidthText!: Phaser.GameObjects.Text;
  private cursor!: Phaser.GameObjects.Rectangle;
  private cur = { lane: 2, col: 1 };
  private selected: DefKind | null = null;
  private unlocked = 3; // node, turret, wall at first
  private bandwidth = 150;
  /* Field clock: ms of real play. It stops while a question is open, so
     nothing piles up behind the pop-up. All pacing timers run on it. */
  private fieldMs = 0;
  private incomeAt = 0;
  private spawnAt = 0;
  private bigWaveAt = 0;
  private bigLeft = 0;
  private purged = [false, false, false, false, false];
  private qPacket: { img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; anchor: string; askedAt: number } | null = null;
  private kills = 0;
  private hudAt = 0;
  private numKeys: Phaser.Input.Keyboard.Key[] = [];

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("pi-play", bridge, cfg);
  }

  create() {
    this.timed = true;

    /* the garden: alternating lanes, the server rack column, the top bar */
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0x05070d).fillRect(0, 0, W, H);
    for (let l = 0; l < LANES; l++) {
      for (let c = 0; c < COLS; c++) {
        g.fillStyle((l + c) % 2 ? 0x0b1a14 : 0x0e2119).fillRect(GRID_X + c * CELL_W, GRID_Y + l * CELL_H, CELL_W, CELL_H);
      }
      this.add.image(18, laneY(l), "pi-server").setDepth(1);
    }
    g.fillStyle(0x0a1220).fillRect(0, 0, W, BAR_H);
    g.lineStyle(1, 0x1e2c44).lineBetween(0, BAR_H, W, BAR_H);

    /* cards */
    ORDER.forEach((kind, i) => {
      const x = 92 + i * 62;
      const box = this.add.rectangle(x, BAR_H / 2, 56, 36, 0x101a2c).setStrokeStyle(2, 0x1e2c44).setDepth(2).setInteractive({ useHandCursor: true });
      const icon = this.add.image(x - 10, BAR_H / 2, DEFS[kind].tex).setScale(0.7).setDepth(3);
      const cost = this.add.text(x + 14, BAR_H / 2 + 8, String(DEFS[kind].cost), { fontFamily: "monospace", fontSize: "10px", color: "#ffd166" }).setOrigin(0.5).setDepth(3).setResolution(3);
      const shade = this.add.rectangle(x, BAR_H / 2, 56, 36, 0x000000, 0.6).setDepth(4);
      this.add.text(x - 24, 3, String(i + 1), { fontFamily: "monospace", fontSize: "8px", color: "#5c718f" }).setDepth(5).setResolution(3);
      box.on("pointerdown", () => this.select(kind));
      this.cards.push({ kind, box, icon, cost, shade, readyAt: 0 });
    });
    this.add.image(22, BAR_H / 2, "pi-node").setScale(0.55).setDepth(3);
    this.bandwidthText = this.add.text(38, BAR_H / 2, "", { fontFamily: "monospace", fontSize: "13px", color: "#ffd166", fontStyle: "bold" }).setOrigin(0, 0.5).setDepth(3).setResolution(3);

    this.cursor = this.add.rectangle(colX(this.cur.col), laneY(this.cur.lane), CELL_W - 2, CELL_H - 2).setStrokeStyle(2, 0x7fe4ff, 0.8).setDepth(20);
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.onPointer(p));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      const cell = this.cellAt(w.x, w.y);
      if (cell) this.cur = cell;
    });
    this.numKeys = ["ONE", "TWO", "THREE", "FOUR", "FIVE"].map((k) => this.input.keyboard!.addKey(k));

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    /* Slow start, like PvZ: time to plant a few nodes before the first worm. */
    this.spawnAt = FIRST_BUG_MS * this.paceMul;
    this.bigWaveAt = FIRST_BIG_WAVE_MS * this.paceMul;
    this.incomeAt = INCOME_EVERY_MS;
    this.refreshCards();
    this.hud();
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width / W, this.scale.height / H), 0.5, 4));
    cam.centerOn(W / 2, H / 2);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private hud() {
    const n = this.questionOrder.length;
    const auto = this.autoOpenIn;
    const q = this.worldQuestion
      ? "click the right packet (or 1–6)"
      : this.allAnswered
        ? "final wave!"
        : this.qPacket
          ? `click the ? packet${auto !== null ? ` (${auto}s)` : ""}`
          : `next question in ${this.secondsToQuestion}s`;
    const sel = this.selected ? ` · placing: ${DEFS[this.selected].name}` : "";
    this.setStatus(`Bandwidth ${this.bandwidth} · malware stopped ${this.kills} · questions ${this.answeredCount}/${n} · ${q}${sel} · threat ${Math.floor(this.threat)}`);
    this.bandwidthText.setText(String(this.bandwidth));
  }

  /* ─────────────────────────── placing ─────────────────────────── */

  private cellAt(x: number, y: number) {
    const col = Math.floor((x - GRID_X) / CELL_W);
    const lane = Math.floor((y - GRID_Y) / CELL_H);
    if (col < 0 || col >= COLS || lane < 0 || lane >= LANES) return null;
    return { lane, col };
  }

  private select(kind: DefKind) {
    if (this.worldQuestion) return;
    const card = this.cards.find((c) => c.kind === kind)!;
    const i = ORDER.indexOf(kind);
    if (i >= this.unlocked) return this.float("Locked: answer a question to unlock it", "#ffb84d", BAR_H + 14);
    if (this.time.now < card.readyAt) return this.float("Still recharging", "#ffb84d", BAR_H + 14);
    if (this.bandwidth < DEFS[kind].cost) return this.float("Not enough bandwidth", "#ffb84d", BAR_H + 14);
    this.selected = this.selected === kind ? null : kind;
    this.refreshCards();
    this.hud();
  }

  private place(lane: number, col: number) {
    const kind = this.selected;
    if (!kind) return;
    if (this.defs.some((d) => d.lane === lane && d.col === col)) return this.float("That cell is taken", "#ffb84d", laneY(lane) - 20);
    const card = this.cards.find((c) => c.kind === kind)!;
    if (this.bandwidth < DEFS[kind].cost || this.time.now < card.readyAt) return;
    this.bandwidth -= DEFS[kind].cost;
    card.readyAt = this.time.now + DEFS[kind].cooldown;
    const img = this.add.image(colX(col), laneY(lane), DEFS[kind].tex).setDepth(5 + lane);
    this.tweens.add({ targets: img, scale: { from: 0.4, to: 1 }, duration: 200, ease: "Back.easeOut" });
    const now = this.time.now;
    const def: Defense = { kind, lane, col, img, hp: DEFS[kind].hp, actAt: now + (kind === "node" ? 7000 : 600), armedAt: now + 6000 };
    if (kind === "mine") img.setAlpha(0.5);
    this.defs.push(def);
    this.sfx("hit");
    this.selected = null;
    this.refreshCards();
    this.hud();
  }

  private refreshCards() {
    const now = this.time.now;
    this.cards.forEach((c, i) => {
      const locked = i >= this.unlocked;
      const ready = now >= c.readyAt && this.bandwidth >= DEFS[c.kind].cost;
      c.shade.setVisible(locked || !ready);
      c.shade.setFillStyle(0x000000, locked ? 0.8 : 0.55);
      c.box.setStrokeStyle(2, this.selected === c.kind ? 0x00f5a0 : 0x1e2c44);
      c.icon.setAlpha(locked ? 0.3 : 1);
      c.cost.setText(locked ? "?" : String(DEFS[c.kind].cost));
    });
  }

  private onPointer(p: Phaser.Input.Pointer) {
    if (!this.ready || !this.inputOn) return;
    const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    /* answers */
    if (this.worldQuestion) {
      const a = this.answers.find((x) => x.alive && Math.abs(x.img.x - w.x) < 24 && Math.abs(x.img.y - w.y) < 20);
      if (a) this.pick(a);
      return;
    }
    /* the ? packet */
    if (this.qPacket && Math.abs(this.qPacket.img.x - w.x) < 22 && Math.abs(this.qPacket.img.y - w.y) < 16) return this.callQuestion();
    if (w.y < BAR_H) return; // the cards handle themselves
    const cell = this.cellAt(w.x, w.y);
    if (cell && this.selected) this.place(cell.lane, cell.col);
  }

  private pick(a: Answer) {
    if (this.answerPending) return;
    if (this.pickAnswer(a.choiceId)) {
      a.img.setTint(0xffffff);
      this.tweens.add({ targets: a.img, scale: 1.2, duration: 110, yoyo: true });
    }
  }

  /* ─────────────────────────── questions ─────────────────────────── */

  private showQPacket(anchor: string) {
    const col = Phaser.Math.Between(2, COLS - 2);
    const img = this.add.image(colX(col), BAR_H + 4, "pi-capsule").setDepth(30).setTint(0xffd166);
    const label = this.add.text(img.x, img.y, "?", { fontFamily: "monospace", fontSize: "13px", color: "#3a2400", fontStyle: "bold" }).setOrigin(0.5).setDepth(31).setResolution(3);
    this.qPacket = { img, label, anchor, askedAt: -99999 };
    this.float("A ? packet is drifting down: click it when you're ready", "#ffd166", H - 12);
  }

  private callQuestion() {
    const q = this.qPacket;
    if (!q || this.time.now - q.askedAt < 2500) return;
    q.askedAt = this.time.now;
    burst(this, q.img.x, q.img.y, HEX.warn, 14);
    this.sfx("power");
    this.requestQuestion(q.anchor);
  }

  protected onWorldQuestion(q: WorldQuestion) {
    if (this.qPacket) {
      this.qPacket.img.destroy();
      this.qPacket.label.destroy();
      this.qPacket = null;
    }
    this.selected = null;
    this.clearAnswers();
    const n = q.choices.length;
    q.choices.forEach((c, i) => {
      /* the lower three lanes, spread across the right half */
      const lane = 2 + (i % 3);
      const col = 3 + Math.floor(i / 3) * 3 + (i % 3);
      const x = colX(Math.min(COLS - 1, col));
      const y = laneY(lane);
      const img = this.add.image(x, y - 60, "pi-answer").setDepth(40).setAlpha(0);
      const label = this.add.text(x, y - 60, c.letter, { fontFamily: "monospace", fontSize: "18px", color: "#e8f4ff", fontStyle: "bold" }).setOrigin(0.5).setDepth(41).setResolution(3).setAlpha(0);
      this.tweens.add({ targets: [img, label], y, alpha: 1, duration: 320, delay: i * 70, ease: "Bounce.easeOut" });
      this.answers.push({ choiceId: c.id, img, label, alive: true });
    });
    if (n) this.float("The lanes are frozen: click the right answer (or press 1–6)", "#7fe4ff", H - 12);
    this.refreshCards();
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.answers.find((a) => a.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 26);
      this.bandwidth += 150;
      this.float("Correct! +150 bandwidth", "#00f5a0", H - 12);
      for (const a of this.answers) this.popAnswer(a, a === picked ? HEX.signal : HEX.wire);
      this.hud();
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 18);
      this.popAnswer(picked, HEX.alert);
    }
    this.float(r.final ? "Out of tries" : "Not that one", "#ff8aa0", H - 12);
    if (r.final) {
      for (const a of this.answers) {
        if (!a.alive) continue;
        if (r.revealIds.includes(a.choiceId)) {
          a.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [a.img, a.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popAnswer(a, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearAnswers();
    this.hud();
  }

  private popAnswer(a: Answer, tint: number) {
    if (!a.alive) return;
    a.alive = false;
    burst(this, a.img.x, a.img.y, tint, 10);
    this.tweens.add({ targets: [a.img, a.label], alpha: 0, scale: 1.5, duration: 240, onComplete: () => { a.img.destroy(); a.label.destroy(); } });
  }

  private clearAnswers() {
    for (const a of this.answers) {
      this.tweens.killTweensOf([a.img, a.label]);
      a.img.destroy();
      a.label.destroy();
    }
    this.answers = [];
  }

  protected onMarkDone(_anchor: string, _correct: boolean, animate: boolean) {
    /* every answered question (right or wrong) unlocks the next defense */
    this.unlocked = Math.min(ORDER.length, 3 + this.answeredCount);
    if (!animate) return;
    if (this.unlocked > 3 && this.answeredCount <= 2) this.float(`Unlocked: ${DEFS[ORDER[this.unlocked - 1]].name}!`, "#00f5a0", BAR_H + 14);
    this.refreshCards();
    this.hud();
  }

  protected onAllAnswered() {
    this.float("All answered! The final wave is coming", "#ff8aa0", H / 2);
    this.bigLeft = 10 + Math.floor(this.threat * 2);
    this.spawnAt = this.fieldMs + 1500;
  }

  protected onThreatUp(level: number) {
    if (level >= 2) this.float(`Threat ${level}: ${level === 3 ? "trojans join" : level === 4 ? "ransomware joins" : "more malware"}`, "#ffb84d", H - 12);
  }

  private floats = new Map<number, Phaser.GameObjects.Text>();

  private float(msg: string, color: string, y: number) {
    const prev = this.floats.get(y); // one message per line, so two never overlap
    if (prev) { this.tweens.killTweensOf(prev); prev.destroy(); }
    const t = this.add
      .text(W / 2, y, msg, { fontFamily: "monospace", fontSize: "11px", color, fontStyle: "bold", backgroundColor: "#05070dcc", padding: { x: 4, y: 2 } })
      .setOrigin(0.5)
      .setDepth(60)
      .setResolution(3);
    this.floats.set(y, t);
    this.tweens.add({ targets: t, y: t.y - 16, alpha: 0, delay: 900, duration: 900, onComplete: () => { if (this.floats.get(y) === t) this.floats.delete(y); t.destroy(); } });
  }

  /* ─────────────────────────── malware ─────────────────────────── */

  /** Easy is roomier, hard a bit tighter. */
  private get paceMul() {
    return { easy: 1.25, medium: 1, hard: 0.85 }[this.difficulty];
  }

  /** Time between ordinary spawns: ~18 s at the start, easing down to
   *  ~7 s after six minutes of play; threat shaves a little more off. */
  private spawnGap(th: number, t: number) {
    const ramp = Math.min(1, t / 360000);
    const base = 18000 - ramp * 11000;
    return Math.max(4500, (base - th * 600) * this.paceMul);
  }

  private spawnBug(lane?: number) {
    const th = this.threat;
    const r = Math.random();
    /* only slow worms for the first minute; fast spam after that */
    const early = this.fieldMs < 60000;
    const kind: BugKind = th >= 4 && r < 0.12 ? "ransom" : th >= 2.5 && r < 0.3 ? "trojan" : !early && r < 0.5 ? "spam" : "worm";
    const l = lane ?? Phaser.Math.Between(0, LANES - 1);
    const st = BUGS[kind];
    const img = this.add.image(W + 16, laneY(l) + 4, st.tex).setDepth(6 + l).setFlipX(true);
    this.bugs.push({ kind, lane: l, x: W + 16, hp: Math.round(st.hp * (1 + th * 0.08)), img, slowUntil: 0, biteAt: 0 });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(_time: number, deltaMs: number) {
    if (!this.ready || !this.inputOn) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    const now = this.time.now;
    const calm = Boolean(this.worldQuestion);

    /* keyboard: 1–5 pick a card, arrows/WASD move the cursor, Space/E place (or call the ? packet) */
    if (!calm) {
      this.numKeys.forEach((k, i) => {
        if (Phaser.Input.Keyboard.JustDown(k)) this.select(ORDER[i]);
      });
    }
    const k = this.keys;
    const J = Phaser.Input.Keyboard.JustDown;
    if (J(k.LEFT) || J(k.A)) this.cur.col = Math.max(0, this.cur.col - 1);
    if (J(k.RIGHT) || J(k.D)) this.cur.col = Math.min(COLS - 1, this.cur.col + 1);
    if (J(k.UP) || J(k.W)) this.cur.lane = Math.max(0, this.cur.lane - 1);
    if (J(k.DOWN) || J(k.S)) this.cur.lane = Math.min(LANES - 1, this.cur.lane + 1);
    this.cursor.setPosition(colX(this.cur.col), laneY(this.cur.lane)).setStrokeStyle(2, this.selected ? 0x00f5a0 : 0x7fe4ff, 0.8);
    if (this.interactPressed()) {
      const q = this.qPacket;
      if (q && Math.abs(q.img.x - colX(this.cur.col)) < CELL_W && Math.abs(q.img.y - laneY(this.cur.lane)) < CELL_H) this.callQuestion();
      else if (this.selected && !calm) this.place(this.cur.lane, this.cur.col);
    }

    /* the ? packet drifts down */
    const due = this.dueAnchor;
    if (due && !this.qPacket && !calm) this.showQPacket(due);
    if (this.qPacket && !calm) {
      const q = this.qPacket;
      q.img.y = Math.min(laneY(LANES - 1), q.img.y + 18 * dt);
      q.img.x += Math.sin(now / 500) * 0.3;
      q.label.setPosition(q.img.x, q.img.y);
    }

    if (calm) return; // the lanes are frozen while answering
    this.fieldMs += dt * 1000;
    const t = this.fieldMs;

    /* income: a steady drip (the "falling sun"), plus bandwidth nodes */
    if (t >= this.incomeAt) {
      this.incomeAt = t + INCOME_EVERY_MS;
      this.bandwidth += 25;
      this.hud();
    }

    /* spawning: slow at first, a little quicker every minute and with threat;
       a big wave now and then, announced a few seconds ahead */
    const th = this.threat;
    if (t >= this.bigWaveAt && !this.bigLeft) {
      this.bigWaveAt = t + Math.max(80000, 120000 - th * 5000) * this.paceMul;
      this.bigLeft = 4 + Math.floor(th);
      this.float("A big wave is coming!", "#ff4d6d", H / 2);
      this.sfx("alarm");
      this.spawnAt = Math.max(this.spawnAt, t + 4000); // a moment to get ready
    }
    if (t >= this.spawnAt) {
      if (this.bigLeft > 0) {
        this.bigLeft -= 1;
        this.spawnBug();
        this.spawnAt = t + 1600;
      } else {
        this.spawnBug();
        this.spawnAt = t + this.spawnGap(th, t) * Phaser.Math.FloatBetween(0.8, 1.2);
      }
    }

    /* defenses act */
    for (const d of this.defs) {
      if (d.kind === "node" && now >= d.actAt) {
        d.actAt = now + 8000;
        this.bandwidth += 25;
        const t = this.add.text(d.img.x, d.img.y - 14, "+25", { fontFamily: "monospace", fontSize: "10px", color: "#ffd166", fontStyle: "bold" }).setOrigin(0.5).setDepth(50).setResolution(3);
        this.tweens.add({ targets: t, y: t.y - 16, alpha: 0, duration: 900, onComplete: () => t.destroy() });
      }
      if ((d.kind === "turret" || d.kind === "honey") && now >= d.actAt && this.bugs.some((b) => b.lane === d.lane && b.x > d.img.x && b.x < W + 10)) {
        d.actAt = now + (d.kind === "turret" ? 1400 : 1700);
        const sticky = d.kind === "honey";
        const img = this.add.image(d.img.x + 16, d.img.y - 2, sticky ? "pi-sticky" : "pi-bolt").setDepth(20);
        this.bolts.push({ lane: d.lane, x: img.x, img, sticky });
        this.sfx("shoot");
      }
      if (d.kind === "mine" && now >= d.armedAt) d.img.setAlpha(1);
    }

    /* bolts fly down the lane */
    for (const b of this.bolts) {
      b.x += 260 * dt;
      b.img.x = b.x;
      const hit = this.bugs.find((g) => g.lane === b.lane && Math.abs(g.x - b.x) < 12);
      if (hit) {
        hit.hp -= 1;
        if (b.sticky) hit.slowUntil = now + 3000;
        hit.img.setTintFill(0xffffff);
        this.time.delayedCall(50, () => hit.img.active && (hit.slowUntil > this.time.now ? hit.img.setTint(0xffd166) : hit.img.clearTint()));
        b.img.setData("dead", true);
      } else if (b.x > W + 10) b.img.setData("dead", true);
    }
    this.bolts = this.bolts.filter((b) => (b.img.getData("dead") ? (b.img.destroy(), false) : true));

    /* malware walks, bites what's in front of it, breaches at the left */
    for (const g of this.bugs) {
      if (g.hp <= 0) continue;
      const st = BUGS[g.kind];
      const front = this.defs.find((d) => d.lane === g.lane && g.x - d.img.x < 24 && g.x - d.img.x > -6);
      if (front && front.kind === "mine" && now >= front.armedAt) {
        /* boom: everything nearby in the lane */
        burst(this, front.img.x, front.img.y, HEX.warn, 30);
        this.sfx("explode");
        for (const o of this.bugs) if (o.lane === g.lane && Math.abs(o.x - front.img.x) < 60) o.hp = 0;
        front.hp = 0;
        continue;
      }
      if (front) {
        if (now >= g.biteAt) {
          g.biteAt = now + 1000;
          front.hp -= st.bite;
          front.img.setTint(0xff8aa0);
          this.time.delayedCall(120, () => front.img.active && front.img.clearTint());
        }
      } else {
        const slow = now < g.slowUntil ? 0.5 : 1;
        g.x -= st.speed * (1 + this.threat * 0.04) * slow * dt;
      }
      g.img.setPosition(g.x, laneY(g.lane) + 4 + Math.sin(now / 150 + g.x) * 1.5);
      if (g.x < GRID_X - 6) {
        g.hp = 0;
        this.breach(g.lane);
      }
    }
    for (const d of this.defs.filter((x) => x.hp <= 0)) {
      burst(this, d.img.x, d.img.y, HEX.alert, 10);
      d.img.destroy();
    }
    this.defs = this.defs.filter((d) => d.hp > 0);
    for (const g of this.bugs.filter((x) => x.hp <= 0)) {
      if (g.x >= GRID_X - 6) {
        this.kills += 1;
        burst(this, g.img.x, g.img.y, HEX.alert, 8);
        this.sfx("explode");
      }
      g.img.destroy();
    }
    this.bugs = this.bugs.filter((g) => g.hp > 0);

    if (now - this.hudAt > 400) {
      this.hudAt = now;
      this.refreshCards();
      this.hud();
    }
  }

  /** Malware reached the servers: the lane's purge clears it once; after that it costs a heart. */
  private breach(lane: number) {
    if (!this.purged[lane]) {
      this.purged[lane] = true;
      const sweep = this.add.rectangle(GRID_X, laneY(lane), 10, CELL_H - 6, 0x00f5a0, 0.8).setDepth(30);
      this.tweens.add({ targets: sweep, x: W, duration: 700, onComplete: () => sweep.destroy() });
      for (const g of this.bugs) if (g.lane === lane) g.hp = 0;
      this.float(`Lane ${lane + 1}: emergency purge used!`, "#ffd166", laneY(lane) - 20);
      this.sfx("alarm");
      if (!this.hasLives) this.time.delayedCall(30000, () => (this.purged[lane] = false));
      return;
    }
    this.loseLife("breach");
    this.cameras.main.shake(180, 0.008);
    this.float(this.hasLives ? `Lane ${lane + 1} breached! −1 heart` : `Lane ${lane + 1} breached!`, "#ff8aa0", laneY(lane) - 20);
  }
}
