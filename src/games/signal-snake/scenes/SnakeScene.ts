import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   SIGNAL SNAKE

   Snake, one question per signal. Eat data packets to grow; after a
   few, a ? packet appears. Eat it and the answers appear as lettered
   packets in the lower part of the board (clear of the question
   banner), and the snake slows down. Steer into the right letter.
   Walls and your own tail cost a heart in arcade runs. The pick goes
   to the server, which grades it; the game never knows which packet
   is right.
   ══════════════════════════════════════════════════════════════ */

const CELL = 20;
const GW = 24;
const GH = 24;
const W = GW * CELL;
const H = GH * CELL;
const LETTER_ROWS = [10, 19] as const; // rows answer packets may use
const DIFF = {
  easy: { every: 150, need: 4 },
  medium: { every: 120, need: 5 },
  hard: { every: 95, need: 6 },
} as const;

type Cell = { c: number; r: number };
type Dir = { x: number; y: number };
type Letter = { choiceId: number; cell: Cell; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };

const same = (a: Cell, b: Cell) => a.c === b.c && a.r === b.r;
const px = (n: number) => n * CELL + CELL / 2;

export class SnakeScene extends BaseAssessmentScene {
  private snake: Cell[] = [];
  private parts: Phaser.GameObjects.Image[] = [];
  private dir: Dir = { x: 1, y: 0 };
  private queue: Dir[] = [];
  private grow = 0;
  private stepAt = 0;
  private waiting = true; // after a (re)spawn: still until you steer or a moment passes
  private waitUntil = 0;
  private food: { cell: Cell; img: Phaser.GameObjects.Image } | null = null;
  private qPacket: { cell: Cell; img: Phaser.GameObjects.Image } | null = null;
  private letters: Letter[] = [];
  /* firewall blocks (threat 2+): crash into one and it's like a wall */
  private blocks: { cell: Cell; img: Phaser.GameObjects.Image }[] = [];
  private foodAt = 0; // when the current packet appeared (it expires from threat 4)
  private order: string[] = [];
  private done = new Set<string>();
  private signal = 0;
  private eaten = 0; // packets eaten this signal
  private charged = false; // ? eaten: this signal's question is due
  private askedAt = -99999;
  private finished = false;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("ss-play", bridge, cfg);
  }

  create() {
    this.diff = DIFF[String(this.cfg.settings.difficulty ?? "easy") as keyof typeof DIFF] ?? DIFF.easy;
    this.order = [...this.cfg.slots]
      .sort((a, b) => Number(a.anchor.split("-")[1]) - Number(b.anchor.split("-")[1]))
      .map((s) => s.anchor);

    /* the board: a dark PCB with a dotted grid and a bright edge (the walls) */
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0x04100c).fillRect(0, 0, W, H);
    g.fillStyle(0x0d2a20);
    for (let c = 0; c < GW; c++) for (let r = 0; r < GH; r++) g.fillRect(c * CELL + 9, r * CELL + 9, 2, 2);
    g.lineStyle(3, 0x00c07d, 0.8).strokeRect(-1, -1, W + 2, H + 2);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect(); // replays finished signals into this.done
    this.signal = this.order.findIndex((a) => !this.done.has(a));
    if (this.signal < 0) {
      this.signal = this.order.length;
      this.finished = true;
    }
    this.spawn();
    if (!this.finished) {
      this.placeFood();
      this.placeBlocks();
    }
    this.hud();
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width / W, this.scale.height / H), 0.5, 3));
    cam.centerOn(W / 2, H / 2);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private get anchor() {
    return this.order[this.signal] ?? null;
  }

  private hud() {
    const n = this.order.length;
    if (this.finished) return this.setStatus("Signal delivered!");
    const s = `Signal ${Math.min(this.signal + 1, n)}/${n} · threat ${Math.floor(this.threat)}`;
    if (this.worldQuestion) return this.setStatus(`${s} · steer into the right letter`);
    this.setStatus(this.charged || this.qPacket ? `${s} · eat the ? packet` : `${s} · packets ${Math.min(this.eaten, this.diff.need)}/${this.diff.need}`);
  }

  /* ─────────────────────────── the snake ─────────────────────────── */

  /** A fresh snake along the bottom, waiting for you to steer. */
  private spawn() {
    this.snake = [3, 2, 1, 0].map((c) => ({ c, r: GH - 3 }));
    this.dir = { x: 1, y: 0 };
    this.queue = [];
    this.grow = 0;
    this.waiting = true;
    this.waitUntil = this.time.now + 1200;
    this.draw();
  }

  private draw() {
    while (this.parts.length < this.snake.length) this.parts.push(this.add.image(0, 0, "ss-body").setDepth(10));
    while (this.parts.length > this.snake.length) this.parts.pop()!.destroy();
    this.snake.forEach((s, i) => {
      const img = this.parts[i];
      img.setTexture(i === 0 ? "ss-head" : "ss-body").setPosition(px(s.c), px(s.r)).setDepth(i === 0 ? 11 : 10);
      if (i === 0) img.setAngle(Phaser.Math.RadToDeg(Math.atan2(this.dir.y, this.dir.x)));
      else img.setAngle(0).setAlpha(this.finished ? 0.5 : 1 - Math.min(0.4, i * 0.015));
    });
    if (this.parts[0]) this.parts[0].setAlpha(this.waiting ? (Math.floor(this.time.now / 150) % 2 ? 0.5 : 1) : 1);
  }

  private occupied(cell: Cell) {
    return (
      this.snake.some((s) => same(s, cell)) ||
      this.letters.some((l) => l.alive && same(l.cell, cell)) ||
      (this.food && same(this.food.cell, cell)) ||
      this.blocks.some((b) => same(b.cell, cell)) ||
      (this.qPacket && same(this.qPacket.cell, cell))
    );
  }

  private freeCell(rows: readonly [number, number] = [1, GH - 2], away: Cell[] = [], gap = 0): Cell {
    const head = this.snake[0];
    for (let i = 0; i < 300; i++) {
      const cell = { c: Phaser.Math.Between(1, GW - 2), r: Phaser.Math.Between(rows[0], rows[1]) };
      if (this.occupied(cell)) continue;
      if (head && Math.abs(cell.c - head.c) + Math.abs(cell.r - head.r) < 4) continue;
      if (away.some((a) => Math.abs(a.c - cell.c) + Math.abs(a.r - cell.r) < gap)) continue;
      return cell;
    }
    for (let r = rows[0]; r <= rows[1]; r++) for (let c = 1; c < GW - 1; c++) if (!this.occupied({ c, r })) return { c, r };
    return { c: 1, r: rows[0] };
  }

  private placeFood() {
    const cell = this.freeCell();
    this.food = { cell, img: this.add.image(px(cell.c), px(cell.r), "ss-food").setDepth(6) };
    this.foodAt = this.time.now;
    this.tweens.add({ targets: this.food.img, scale: { from: 0, to: 1 }, duration: 200 });
  }

  /** Firewall blocks: as many as the threat says (up to 12), never near the head. */
  private placeBlocks() {
    const want = this.threat >= 2 ? Math.min(12, Math.floor(this.threat * 1.3)) : 0;
    while (this.blocks.length < want) {
      const cell = this.freeCell([1, GH - 5], this.blocks.map((b) => b.cell), 3);
      const img = this.add.image(px(cell.c), px(cell.r), "ss-block").setDepth(5).setScale(0);
      this.tweens.add({ targets: img, scale: 1, duration: 250 });
      this.blocks.push({ cell, img });
    }
  }

  protected onThreatUp(level: number) {
    if (level >= 2 && !this.worldQuestion && !this.finished) {
      this.placeBlocks();
      this.floatText(level === 2 ? "Threat 2: firewall blocks" : level === 4 ? "Threat 4: packets expire" : `Threat level ${level}`, "#ffb84d");
    }
    this.hud();
  }

  private placeQ() {
    const cell = this.freeCell();
    const img = this.add.image(px(cell.c), px(cell.r), "ss-q").setDepth(6);
    this.tweens.add({ targets: img, scale: { from: 0.8, to: 1.15 }, duration: 380, yoyo: true, repeat: -1 });
    this.qPacket = { cell, img };
    this.floatText("? packet!", "#ffd166", px(cell.r) - 18, px(cell.c));
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    this.food?.img.destroy();
    this.food = null;
    this.clearLetters();
    const cells: Cell[] = [];
    q.choices.forEach((ch, i) => {
      const cell = this.freeCell(LETTER_ROWS, cells, 5);
      cells.push(cell);
      const img = this.add.image(px(cell.c), px(cell.r), "ss-letter").setDepth(7).setScale(0);
      const label = this.add
        .text(px(cell.c), px(cell.r), ch.letter, { fontFamily: "monospace", fontSize: "14px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(8)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: img, scale: 1, duration: 260, delay: i * 70, ease: "Back.easeOut" });
      this.tweens.add({ targets: label, alpha: 1, duration: 200, delay: 150 + i * 70 });
      this.letters.push({ choiceId: ch.id, cell, img, label, alive: true });
    });
    this.floatText("Steer into the right letter", "#7fe4ff");
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    if (r.final) this.askedAt = Number.POSITIVE_INFINITY; // wait for mark-done; don't ask again
    const picked = this.letters.find((l) => l.choiceId === r.choiceId);
    if (r.correct) {
      this.grow += 3;
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 26);
      this.cameras.main.shake(160, 0.008);
      this.floatText("Signal boosted!", "#00f5a0");
      for (const l of this.letters) this.popLetter(l, l === picked ? HEX.signal : HEX.wire);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 16);
      this.popLetter(picked, HEX.alert);
    }
    this.floatText(r.final ? "Out of tries" : "Wrong packet, try another", "#ff8aa0");
    if (r.final) {
      for (const l of this.letters) {
        if (!l.alive) continue;
        if (r.revealIds.includes(l.choiceId)) {
          l.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [l.img, l.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popLetter(l, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearLetters();
    this.hud();
  }

  private popLetter(l: Letter, tint: number) {
    if (!l.alive) return;
    l.alive = false;
    burst(this, l.img.x, l.img.y, tint, 8);
    this.tweens.add({ targets: [l.img, l.label], alpha: 0, scale: 1.6, duration: 240, onComplete: () => { l.img.destroy(); l.label.destroy(); } });
  }

  private clearLetters() {
    for (const l of this.letters) {
      this.tweens.killTweensOf([l.img, l.label]);
      l.img.destroy();
      l.label.destroy();
    }
    this.letters = [];
  }

  protected onMarkDone(anchor: string, _correct: boolean, animate: boolean) {
    this.done.add(anchor);
    if (!animate) return; // replay on resume
    if (anchor !== this.anchor) return;
    this.signal += 1;
    this.eaten = 0;
    this.charged = false;
    this.askedAt = -99999;
    if (!this.anchor) {
      this.finished = true;
      this.food?.img.destroy();
      this.food = null;
      for (const p of this.parts) burst(this, p.x, p.y, HEX.signal, 3);
      this.floatText("SIGNAL DELIVERED!", "#00f5a0");
      this.draw();
    } else {
      if (!this.food) this.placeFood();
      this.placeBlocks();
      this.floatText(`Signal ${this.signal + 1}`, "#ffd9a0");
    }
    this.hud();
  }

  private floatText(msg: string, color: string, y = H - 16, x = W / 2) {
    const t = this.add
      .text(Phaser.Math.Clamp(x, 90, W - 90), y, msg, { fontFamily: "monospace", fontSize: "14px", color, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(20)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 1500, onComplete: () => t.destroy() });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(time: number) {
    if (!this.ready || !this.inputOn || this.finished) return;

    /* steering: queue up to two turns; no turning back on yourself */
    const mv = this.moveVector();
    let want: Dir | null = null;
    if (Math.abs(mv.x) > 0.5 && Math.abs(mv.x) >= Math.abs(mv.y)) want = { x: Math.sign(mv.x), y: 0 };
    else if (Math.abs(mv.y) > 0.5) want = { x: 0, y: Math.sign(mv.y) };
    if (want) {
      const last = this.queue[this.queue.length - 1] ?? this.dir;
      const reverse = want.x === -last.x && want.y === -last.y;
      if (this.waiting) {
        if (!(want.x === -this.dir.x && want.y === -this.dir.y)) {
          this.dir = want;
          this.waiting = false;
          this.stepAt = time;
        }
      } else if (!reverse && (want.x !== last.x || want.y !== last.y) && this.queue.length < 2) this.queue.push(want);
    }

    /* from threat 4 a packet you leave too long hops somewhere else */
    if (this.food && !this.worldQuestion && this.threat >= 4 && this.time.now - this.foodAt > Math.max(4500, 9000 - this.threat * 400)) {
      burst(this, this.food.img.x, this.food.img.y, HEX.wire, 6);
      this.food.img.destroy();
      this.food = null;
      this.placeFood();
    }
    if (this.food) this.food.img.setAlpha(this.threat >= 4 && this.time.now - this.foodAt > Math.max(4500, 9000 - this.threat * 400) - 1500 ? (Math.floor(this.time.now / 120) % 2 ? 0.4 : 1) : 1);

    if (this.waiting) {
      if (time >= this.waitUntil) this.waiting = false;
      this.draw();
    } else if (time >= this.stepAt) {
      const slow = this.worldQuestion ? 1.4 : 1;
      this.stepAt = time + (this.diff.every * slow * Math.max(0.55, 1 - this.threat * 0.045)) / this.speedFor(1);
      this.step();
    }

    /* ? eaten: call this signal's question (again after a pause if refused) */
    if (this.charged && !this.worldQuestion && this.anchor && !this.done.has(this.anchor) && time - this.askedAt > 2500) {
      this.askedAt = time;
      this.requestQuestion(this.anchor);
    }
  }

  private step() {
    this.dir = this.queue.shift() ?? this.dir;
    const head = this.snake[0];
    const next = { c: head.c + this.dir.x, r: head.r + this.dir.y };

    /* walls and your own tail (the tail end moves away unless growing) */
    const body = this.grow > 0 ? this.snake : this.snake.slice(0, -1);
    if (next.c < 0 || next.c >= GW || next.r < 0 || next.r >= GH || body.some((s) => same(s, next)) || this.blocks.some((b) => same(b.cell, next))) return this.crash();

    this.snake.unshift(next);
    if (this.grow > 0) this.grow -= 1;
    else this.snake.pop();

    if (this.food && same(this.food.cell, next)) {
      burst(this, px(next.c), px(next.r), HEX.wire, 8);
      this.sfx("eat");
      this.food.img.destroy();
      this.food = null;
      this.grow += 1;
      this.eaten += 1;
      if (this.eaten >= this.diff.need && !this.charged && !this.qPacket && this.anchor) this.placeQ();
      else this.placeFood();
      this.hud();
    }
    if (this.qPacket && same(this.qPacket.cell, next)) {
      burst(this, px(next.c), px(next.r), HEX.warn, 16);
      this.sfx("power");
      this.tweens.killTweensOf(this.qPacket.img);
      this.qPacket.img.destroy();
      this.qPacket = null;
      this.charged = true;
      this.askedAt = -99999;
      this.hud();
    }
    const letter = this.letters.find((l) => l.alive && same(l.cell, next));
    if (letter && this.worldQuestion && this.pickAnswer(letter.choiceId)) {
      letter.img.setTint(0xffffff);
      this.tweens.add({ targets: letter.img, scale: 1.3, duration: 110, yoyo: true });
    }
    this.draw();
  }

  private crash() {
    const head = this.snake[0];
    this.loseLife("crash");
    burst(this, px(head.c), px(head.r), HEX.alert, 18);
    this.cameras.main.shake(160, 0.008);
    this.floatText(this.hasLives ? "Crashed!" : "Crashed: signal reset", "#ff8aa0");
    /* keep the progress, lose the length */
    this.spawn();
    /* nothing may sit where the new snake lies */
    if (this.food && this.snake.some((s) => same(s, this.food!.cell))) {
      this.food.img.destroy();
      this.food = null;
      this.placeFood();
    }
    if (this.qPacket && this.snake.some((s) => same(s, this.qPacket!.cell))) {
      const img = this.qPacket.img;
      this.qPacket = null;
      this.tweens.killTweensOf(img);
      img.destroy();
      this.placeQ();
    }
  }
}
