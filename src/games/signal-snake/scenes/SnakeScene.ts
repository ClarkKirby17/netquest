import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   SIGNAL SNAKE

   Snake with levels. Eat data packets to grow; eat enough and the next
   level loads: a new arena with its own walls, and from level 2 a pair
   of portals. Golden packets (worth 3, they expire) and power-ups turn
   up now and then: slow-mo, ghost (pass through walls and your tail)
   and shrink. From level 3 (or threat 3) a rival worm competes for the
   food: its body is a wall to you, yours is a wall to it. Walls, your
   tail, firewall blocks and the rival cost a heart in arcade runs.

   Questions don't interrupt the game. Every minute or so of play (the
   pacing setting) a ? packet appears: eat it when you're ready (it
   opens by itself after ~20 s). Lettered packets appear in the lower
   part of the board, clear of the question banner, and the snake slows
   down: steer into the right one. A right answer gives 8 seconds of
   ghost mode. The pick goes to the server. After the last question:
   a 20-second final stretch.
   ══════════════════════════════════════════════════════════════ */

const CELL = 20;
const GW = 24;
const GH = 24;
const W = GW * CELL;
const H = GH * CELL;
const LETTER_ROWS = [10, 19] as const; // rows answer packets may use
const SPAWN_ROW = GH - 3;
const DIFF = {
  easy: { every: 150, perLevel: 8 },
  medium: { every: 120, perLevel: 10 },
  hard: { every: 95, perLevel: 12 },
} as const;

type Cell = { c: number; r: number };
type Dir = { x: number; y: number };
type Letter = { choiceId: number; cell: Cell; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };
type PowerKind = "slow" | "ghost" | "shrink";
type Item = { cell: Cell; img: Phaser.GameObjects.Image; until: number };

const same = (a: Cell, b: Cell) => a.c === b.c && a.r === b.r;
const px = (n: number) => n * CELL + CELL / 2;
const key = (c: Cell) => c.r * 100 + c.c;

/* Arena layouts, one per level (cycled). Cells listed are walls. */
function layout(level: number): Cell[] {
  const out: Cell[] = [];
  const bar = (c0: number, c1: number, r0: number, r1: number) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push({ c, r });
  };
  switch (level % 6) {
    case 0:
      break;
    case 1:
      bar(5, 9, 6, 6);
      bar(14, 18, 6, 6);
      bar(5, 9, 15, 15);
      bar(14, 18, 15, 15);
      break;
    case 2:
      bar(11, 12, 3, 8);
      bar(11, 12, 14, 18);
      bar(3, 8, 11, 12);
      bar(15, 20, 11, 12);
      break;
    case 3:
      /* a box with a door in the middle of each side */
      for (let i = 5; i <= 18; i++) {
        if (i < 10 || i > 13) {
          out.push({ c: i, r: 5 }, { c: i, r: 18 }, { c: 5, r: i }, { c: 18, r: i });
        }
      }
      break;
    case 4:
      for (const c of [6, 12, 18]) {
        bar(c, c, 2, 7);
        bar(c, c, 13, 18);
      }
      break;
    default:
      /* stairs */
      for (let i = 0; i < 4; i++) {
        bar(3 + i * 5, 5 + i * 5, 4 + i * 4, 4 + i * 4);
        bar(5 + i * 5, 5 + i * 5, 4 + i * 4, 6 + i * 4);
      }
  }
  /* keep the spawn row and the row above it clear */
  return out.filter((w) => w.r < SPAWN_ROW - 1 && w.c >= 0 && w.c < GW && w.r >= 0 && w.r < GH);
}
const PORTALS: [Cell, Cell][] = [
  [{ c: 2, r: 2 }, { c: 21, r: 18 }],
  [{ c: 21, r: 2 }, { c: 2, r: 18 }],
];

export class SnakeScene extends BaseAssessmentScene {
  private snake: Cell[] = [];
  private parts: Phaser.GameObjects.Image[] = [];
  private dir: Dir = { x: 1, y: 0 };
  private queue: Dir[] = [];
  private grow = 0;
  private stepAt = 0;
  private waiting = true; // after a (re)spawn: still until you steer or a moment passes
  private waitUntil = 0;
  private walls: { cell: Cell; img: Phaser.GameObjects.Image }[] = [];
  private wallSet = new Set<number>();
  private portals: { a: Cell; b: Cell; imgs: Phaser.GameObjects.Image[] } | null = null;
  private food: Item | null = null;
  private gold: Item | null = null;
  private power: (Item & { kind: PowerKind }) | null = null;
  private qPacket: (Item & { anchor: string }) | null = null;
  private letters: Letter[] = [];
  /* firewall blocks (threat 2+): crash into one and it's like a wall */
  private blocks: { cell: Cell; img: Phaser.GameObjects.Image }[] = [];
  private rival: { body: Cell[]; dir: Dir; parts: Phaser.GameObjects.Image[]; stepAt: number; deadUntil: number } | null = null;
  private level = 0;
  private eaten = 0; // this level
  private score = 0;
  private foodAt = 0;
  private goldAt = 0;
  private powerAt = 0;
  private slowUntil = 0;
  private ghostUntil = 0;
  private askedAt = -99999;
  private hudAt = 0;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("ss-play", bridge, cfg);
  }

  create() {
    this.timed = true;
    this.diff = DIFF[this.difficulty];

    /* the board: a dark PCB with a dotted grid and a bright edge (the walls) */
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(0x04100c).fillRect(0, 0, W, H);
    g.fillStyle(0x0d2a20);
    for (let c = 0; c < GW; c++) for (let r = 0; r < GH; r++) g.fillRect(c * CELL + 9, r * CELL + 9, 2, 2);
    g.lineStyle(3, 0x00c07d, 0.8).strokeRect(-1, -1, W + 2, H + 2);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    this.buildLevel();
    this.spawn();
    this.placeFood();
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

  private hud() {
    const n = this.questionOrder.length;
    const auto = this.autoOpenIn;
    const now = this.time.now;
    const fx = now < this.ghostUntil ? " · GHOST" : now < this.slowUntil ? " · slow-mo" : "";
    const q = this.worldQuestion
      ? "steer into the right letter"
      : this.allAnswered
        ? "final stretch!"
        : this.qPacket
          ? `eat the ? packet${auto !== null ? ` (${auto}s)` : ""}`
          : `next question in ${this.secondsToQuestion}s`;
    this.setStatus(`Level ${this.level + 1} · packets ${this.eaten}/${this.diff.perLevel} · score ${this.score} · questions ${this.answeredCount}/${n} · ${q}${fx} · threat ${Math.floor(this.threat)}`);
  }

  /* ─────────────────────────── levels ─────────────────────────── */

  private buildLevel() {
    for (const w of this.walls) w.img.destroy();
    this.walls = [];
    this.wallSet.clear();
    for (const cell of layout(this.level)) {
      const img = this.add.image(px(cell.c), px(cell.r), "ss-wall").setDepth(4).setScale(0);
      this.tweens.add({ targets: img, scale: 1, duration: 250, delay: Math.random() * 300 });
      this.walls.push({ cell, img });
      this.wallSet.add(key(cell));
    }
    this.portals?.imgs.forEach((i) => i.destroy());
    this.portals = null;
    if (this.level >= 1) {
      const [a, b] = PORTALS[this.level % 2];
      const imgs = [a, b].map((c) => {
        const img = this.add.image(px(c.c), px(c.r), "ss-portal").setDepth(5);
        this.tweens.add({ targets: img, angle: 360, duration: 2400, repeat: -1 });
        return img;
      });
      this.portals = { a, b, imgs };
    }
    /* anything now inside a wall moves */
    for (const it of [this.food, this.gold, this.power]) {
      if (it && this.wallSet.has(key(it.cell))) {
        it.cell = this.freeCell();
        it.img.setPosition(px(it.cell.c), px(it.cell.r));
      }
    }
    for (const b of this.blocks.filter((bk) => this.wallSet.has(key(bk.cell)))) b.img.destroy();
    this.blocks = this.blocks.filter((bk) => !this.wallSet.has(key(bk.cell)));
    if (this.level >= 2 || this.threat >= 3) this.spawnRival();
  }

  private nextLevel() {
    this.level += 1;
    this.eaten = 0;
    this.sfx("power");
    this.floatText(`Level ${this.level + 1}!`, "#ffd9a0", H / 2);
    /* the snake mustn't be inside the new walls: it's set back to the bottom row, length kept */
    const len = this.snake.length;
    this.buildLevel();
    this.spawn(len);
    this.placeBlocks();
  }

  /* ─────────────────────────── the snake ─────────────────────────── */

  /** A snake along the bottom, waiting for you to steer. */
  private spawn(len = 4) {
    const n = Math.min(Math.max(4, len), GW - 2);
    this.snake = Array.from({ length: n }, (_, i) => ({ c: Math.max(0, n - 1 - i), r: SPAWN_ROW }));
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
    const ghost = this.time.now < this.ghostUntil;
    this.snake.forEach((s, i) => {
      const img = this.parts[i];
      img.setTexture(i === 0 ? "ss-head" : "ss-body").setPosition(px(s.c), px(s.r)).setDepth(i === 0 ? 11 : 10);
      if (i === 0) img.setAngle(Phaser.Math.RadToDeg(Math.atan2(this.dir.y, this.dir.x)));
      else img.setAngle(0).setAlpha(1 - Math.min(0.4, i * 0.015));
      img.setTint(ghost ? 0xcfe8ff : 0xffffff);
      if (ghost) img.setAlpha(0.55);
    });
    if (this.parts[0] && this.waiting) this.parts[0].setAlpha(Math.floor(this.time.now / 150) % 2 ? 0.5 : 1);
  }

  private blocked(cell: Cell) {
    return this.wallSet.has(key(cell)) || this.blocks.some((b) => same(b.cell, cell));
  }

  private occupied(cell: Cell) {
    return (
      this.blocked(cell) ||
      this.snake.some((s) => same(s, cell)) ||
      (this.rival?.body.some((s) => same(s, cell)) ?? false) ||
      this.letters.some((l) => l.alive && same(l.cell, cell)) ||
      [this.food, this.gold, this.power, this.qPacket].some((it) => it && same(it.cell, cell)) ||
      (this.portals ? same(this.portals.a, cell) || same(this.portals.b, cell) : false)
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

  private item(tex: string): Item {
    const cell = this.freeCell();
    const img = this.add.image(px(cell.c), px(cell.r), tex).setDepth(6);
    this.tweens.add({ targets: img, scale: { from: 0, to: 1 }, duration: 200 });
    return { cell, img, until: Infinity };
  }

  private placeFood() {
    this.food = this.item("ss-food");
    this.foodAt = this.time.now;
  }

  /** Firewall blocks: as many as the threat says (up to 10), never near the head. */
  private placeBlocks() {
    const want = this.threat >= 2 ? Math.min(10, Math.floor(this.threat * 1.1)) : 0;
    while (this.blocks.length < want) {
      const cell = this.freeCell([1, GH - 5], this.blocks.map((b) => b.cell), 3);
      const img = this.add.image(px(cell.c), px(cell.r), "ss-block").setDepth(5).setScale(0);
      this.tweens.add({ targets: img, scale: 1, duration: 250 });
      this.blocks.push({ cell, img });
    }
  }

  /* ─────────────────────────── the rival ─────────────────────────── */

  private spawnRival() {
    if (this.rival && this.rival.body.length) return;
    this.rival?.parts.forEach((p) => p.destroy());
    const r = 1;
    const body = [{ c: GW - 2, r }, { c: GW - 2, r: r + 1 }, { c: GW - 2, r: r + 2 }, { c: GW - 2, r: r + 3 }].filter((c) => !this.blocked(c));
    if (body.length < 3) return;
    this.rival = { body, dir: { x: 0, y: -1 }, parts: [], stepAt: 0, deadUntil: 0 };
    this.floatText("A rival worm wants your packets!", "#ff8aa0", 60);
  }

  private stepRival(now: number) {
    const rv = this.rival;
    if (!rv) return;
    if (!rv.body.length) {
      if (now >= rv.deadUntil) {
        rv.body = [];
        this.rival = null;
        this.spawnRival();
      }
      return;
    }
    if (now < rv.stepAt) return;
    rv.stepAt = now + (this.diff.every * 1.2 * Math.max(0.6, 1 - this.threat * 0.03)) / this.speedFor(1);
    const head = rv.body[0];
    const free = (c: Cell) =>
      c.c >= 0 && c.c < GW && c.r >= 0 && c.r < GH && !this.blocked(c) && !this.snake.some((s) => same(s, c)) && !rv.body.slice(0, -1).some((s) => same(s, c)) &&
      !this.letters.some((l) => l.alive && same(l.cell, c));
    /* BFS to the food */
    let next: Cell | null = null;
    const goal = this.food?.cell;
    if (goal) {
      const prev = new Map<number, number>([[key(head), -1]]);
      const q: Cell[] = [head];
      for (let i = 0; i < q.length && !prev.has(key(goal)); i++) {
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = { c: q[i].c + dc, r: q[i].r + dr };
          if (!prev.has(key(n)) && free(n)) {
            prev.set(key(n), key(q[i]));
            q.push(n);
          }
        }
      }
      if (prev.has(key(goal))) {
        let k = key(goal);
        while (prev.get(k) !== key(head) && prev.get(k) !== -1) k = prev.get(k)!;
        next = { c: k % 100, r: Math.floor(k / 100) };
      }
    }
    if (!next) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => ({ c: head.c + dc, r: head.r + dr })).filter(free);
      next = opts[Phaser.Math.Between(0, Math.max(0, opts.length - 1))] ?? null;
    }
    if (!next) {
      /* boxed in: it crashes */
      for (const s of rv.body) burst(this, px(s.c), px(s.r), HEX.alert, 3);
      rv.body = [];
      rv.parts.forEach((p) => p.destroy());
      rv.parts = [];
      rv.deadUntil = now + 6000;
      return;
    }
    rv.dir = { x: next.c - head.c, y: next.r - head.r };
    rv.body.unshift(next);
    if (this.food && same(this.food.cell, next)) {
      this.food.img.destroy();
      this.food = null;
      this.placeFood();
      this.floatText("The rival took a packet!", "#ff8aa0", px(next.r) - 16);
    } else rv.body.pop();
    while (rv.parts.length < rv.body.length) rv.parts.push(this.add.image(0, 0, "ss-rival").setDepth(9));
    while (rv.parts.length > rv.body.length) rv.parts.pop()!.destroy();
    rv.body.forEach((s, i) => rv.parts[i].setPosition(px(s.c), px(s.r)).setScale(i === 0 ? 1.1 : 0.9));
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    if (this.qPacket) {
      this.tweens.killTweensOf(this.qPacket.img);
      this.qPacket.img.destroy();
      this.qPacket = null;
    }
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
    const picked = this.letters.find((l) => l.choiceId === r.choiceId);
    if (r.correct) {
      this.grow += 3;
      this.ghostUntil = this.time.now + 8000;
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 26);
      this.cameras.main.shake(160, 0.008);
      this.floatText("Signal boosted! Ghost mode for 8 s", "#00f5a0");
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

  protected onMarkDone(_anchor: string, _correct: boolean, animate: boolean) {
    if (!animate) return; // replay on resume
    this.askedAt = -99999;
    this.hud();
  }

  protected onAllAnswered() {
    this.floatText("All answered! 20 more seconds: eat all you can", "#00f5a0", H / 2);
  }

  protected onThreatUp(level: number) {
    if (level >= 2 && !this.worldQuestion) {
      this.placeBlocks();
      this.floatText(level === 2 ? "Threat 2: firewall blocks" : level === 3 ? "Threat 3: a rival worm" : level === 4 ? "Threat 4: packets expire" : `Threat level ${level}`, "#ffb84d");
      if (level >= 3) this.spawnRival();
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
    if (!this.ready || !this.inputOn) return;
    const now = this.time.now;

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

    /* items: a packet left too long hops (threat 4+); gold and power-ups expire */
    const expire = Math.max(4500, 9000 - this.threat * 400);
    if (this.food && !this.worldQuestion && this.threat >= 4 && now - this.foodAt > expire) {
      this.food.img.destroy();
      this.food = null;
      this.placeFood();
    }
    if (this.food) this.food.img.setAlpha(this.threat >= 4 && now - this.foodAt > expire - 1500 ? (Math.floor(now / 120) % 2 ? 0.4 : 1) : 1);
    for (const kind of ["gold", "power"] as const) {
      const it = this[kind];
      if (!it) continue;
      if (now > it.until - 2000) it.img.setAlpha(Math.floor(now / 120) % 2 ? 0.3 : 1);
      if (now > it.until) {
        it.img.destroy();
        this[kind] = null;
      }
    }
    if (!this.gold && !this.worldQuestion && now >= this.goldAt) {
      this.goldAt = now + Phaser.Math.Between(14000, 22000);
      if (this.goldAt > 0 && now > 8000) {
        this.gold = this.item("ss-gold");
        this.gold.until = now + 6000;
      }
    }
    if (!this.power && !this.worldQuestion && now >= this.powerAt) {
      this.powerAt = now + Phaser.Math.Between(16000, 26000);
      if (now > 10000) {
        const kinds: PowerKind[] = ["slow", "ghost", "shrink"];
        const kind = kinds[Phaser.Math.Between(0, 2)];
        this.power = { ...this.item(`ss-pow-${kind}`), kind };
        this.power.until = now + 9000;
      }
    }

    /* a question is due: the ? packet */
    const due = this.dueAnchor;
    if (due && !this.qPacket && !this.worldQuestion) {
      const it = this.item("ss-q");
      this.tweens.add({ targets: it.img, scale: { from: 0.8, to: 1.15 }, duration: 380, yoyo: true, repeat: -1 });
      this.qPacket = { ...it, anchor: due };
      this.floatText("? packet! Eat it when you're ready", "#ffd166", px(it.cell.r) - 18, px(it.cell.c));
    }

    if (this.waiting) {
      if (time >= this.waitUntil) this.waiting = false;
      this.draw();
    } else if (time >= this.stepAt) {
      const slow = (this.worldQuestion ? 1.4 : 1) * (now < this.slowUntil ? 1.6 : 1);
      const faster = Math.max(0.55, 1 - this.threat * 0.04 - this.level * 0.02);
      this.stepAt = time + (this.diff.every * slow * faster) / this.speedFor(1);
      this.step();
    }
    if (!this.worldQuestion) this.stepRival(now);

    if (now - this.hudAt > 500) {
      this.hudAt = now;
      this.hud();
    }
  }

  private step() {
    this.dir = this.queue.shift() ?? this.dir;
    const head = this.snake[0];
    const ghost = this.time.now < this.ghostUntil;
    let next = { c: head.c + this.dir.x, r: head.r + this.dir.y };

    /* ghost mode wraps around the edges and goes through walls and your tail */
    if (ghost) next = { c: (next.c + GW) % GW, r: (next.r + GH) % GH };
    /* portals */
    if (this.portals) {
      if (same(next, this.portals.a)) next = { c: this.portals.b.c + this.dir.x, r: this.portals.b.r + this.dir.y };
      else if (same(next, this.portals.b)) next = { c: this.portals.a.c + this.dir.x, r: this.portals.a.r + this.dir.y };
    }

    const body = this.grow > 0 ? this.snake : this.snake.slice(0, -1);
    const outside = next.c < 0 || next.c >= GW || next.r < 0 || next.r >= GH;
    const rivalHit = this.rival?.body.some((s) => same(s, next)) ?? false;
    if (outside || (!ghost && (body.some((s) => same(s, next)) || this.blocked(next))) || rivalHit) return this.crash();

    this.snake.unshift(next);
    if (this.grow > 0) this.grow -= 1;
    else this.snake.pop();

    /* the rival runs into you: it crashes */
    const rv = this.rival;
    if (rv && rv.body.length && this.snake.slice(1).some((s) => same(s, rv.body[0]))) {
      for (const s of rv.body) burst(this, px(s.c), px(s.r), HEX.alert, 3);
      rv.body = [];
      rv.parts.forEach((p) => p.destroy());
      rv.parts = [];
      rv.deadUntil = this.time.now + 8000;
      this.score += 5;
      this.floatText("The rival crashed into you! +5", "#00f5a0", px(next.r) - 16);
    }

    if (this.food && same(this.food.cell, next)) {
      burst(this, px(next.c), px(next.r), HEX.wire, 8);
      this.sfx("eat");
      this.food.img.destroy();
      this.food = null;
      this.grow += 1;
      this.eaten += 1;
      this.score += 1;
      if (this.eaten >= this.diff.perLevel) this.nextLevel();
      this.placeFood();
      this.hud();
    }
    if (this.gold && same(this.gold.cell, next)) {
      burst(this, px(next.c), px(next.r), 0xffd166, 14);
      this.sfx("power");
      this.gold.img.destroy();
      this.gold = null;
      this.grow += 3;
      this.score += 3;
      this.eaten = Math.min(this.diff.perLevel, this.eaten + 2);
      this.floatText("Golden packet! +3", "#ffd166", px(next.r) - 16, px(next.c));
      if (this.eaten >= this.diff.perLevel) this.nextLevel();
    }
    if (this.power && same(this.power.cell, next)) {
      const kind = this.power.kind;
      this.power.img.destroy();
      this.power = null;
      this.sfx("power");
      if (kind === "slow") this.slowUntil = this.time.now + 6000;
      if (kind === "ghost") this.ghostUntil = this.time.now + 6000;
      if (kind === "shrink") this.snake = this.snake.slice(0, Math.max(4, this.snake.length - 4));
      this.floatText(kind === "slow" ? "Slow-mo!" : kind === "ghost" ? "Ghost mode!" : "Shrink!", "#7fe4ff", px(next.r) - 16, px(next.c));
    }
    if (this.qPacket && same(this.qPacket.cell, next) && this.time.now - this.askedAt > 2500) {
      this.askedAt = this.time.now;
      burst(this, px(next.c), px(next.r), HEX.warn, 16);
      this.sfx("power");
      this.requestQuestion(this.qPacket.anchor);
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
    /* keep the level and score, lose the length */
    this.spawn();
    for (const it of [this.food, this.gold, this.power, this.qPacket]) {
      if (it && this.snake.some((s) => same(s, it.cell))) {
        it.cell = this.freeCell();
        it.img.setPosition(px(it.cell.c), px(it.cell.r));
      }
    }
    const rv = this.rival;
    if (rv && rv.body.some((s) => this.snake.some((p) => same(p, s)))) {
      rv.body = [];
      rv.parts.forEach((p) => p.destroy());
      rv.parts = [];
      rv.deadUntil = this.time.now + 4000;
    }
  }
}
