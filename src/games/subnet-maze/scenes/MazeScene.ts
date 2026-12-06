import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { HEX, burst } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   SUBNET MAZE (Pac-Man style)

   Eat every data packet in the maze while four ghosts hunt you. They
   leave the ghost house one by one, each with its own habit: red
   chases you, pink heads to where you're going, cyan flanks with red,
   orange closes in then backs off. They take turns scattering to
   their corners and chasing. A firewall pellet in each corner turns
   them blue for a few seconds: eat them then. Clear the board and the
   next level starts faster. Caught = a heart in arcade runs, and
   everyone goes back to their starting spot.

   Questions don't interrupt the chase. Every minute or so of play (the
   pacing setting) a ? packet appears below the ghost house: eat it
   when you're ready (it opens by itself after ~20 s). Lettered packets
   appear in the lower half of the maze (clear of the question banner)
   and the ghosts slow down: run into the right one. A right answer
   turns every ghost blue. The pick goes to the server. After the last
   question: 20 more seconds.
   ══════════════════════════════════════════════════════════════ */

const MAP = [
  "#####################",
  "#.........#.........#",
  "#o###.###.#.###.###o#",
  "#...................#",
  "#.###.#.#####.#.###.#",
  "#.....#...#...#.....#",
  "#####.###.#.###.#####",
  "    #.#.......#.#    ",
  "#####.#.##-##.#.#####",
  "T.......#GGG#.......T",
  "#####.#.#####.#.#####",
  "    #.#.......#.#    ",
  "#####.#.#####.#.#####",
  "#.........#.........#",
  "#.###.###.#.###.###.#",
  "#o..#.....P.....#..o#",
  "###.#.#.#####.#.#.###",
  "#.....#...#...#.....#",
  "#.#######.#.#######.#",
  "#...................#",
  "#####################",
];
const TS = 20;
const COLS = 21;
const ROWS = MAP.length;
const W = COLS * TS;
const H = ROWS * TS;
const DOOR = { c: 10, r: 7 }; // the tile just outside the ghost house
const HOUSE = { c: 10, r: 9 };
const Q_TILE = { c: 10, r: 11 };
const LETTER_ROWS = [11, 19] as const;
const DIRS = [
  { x: 0, y: -1 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 0 },
];
const DIFF = {
  easy: { ghost: 0.72, fright: 8000, release: [0, 4000, 9000, 15000] },
  medium: { ghost: 0.8, fright: 6000, release: [0, 3000, 6500, 10000] },
  hard: { ghost: 0.87, fright: 4500, release: [0, 1500, 4000, 7000] },
} as const;

type Tile = { c: number; r: number };
type Dir = { x: number; y: number };
type GhostKind = "red" | "pink" | "cyan" | "orange";
type Ghost = {
  kind: GhostKind;
  img: Phaser.GameObjects.Sprite;
  tile: Tile;
  target: Tile;
  dir: Dir;
  state: "house" | "active" | "eyes";
  releaseAt: number;
};
type Letter = { choiceId: number; tile: Tile; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };

const TINT: Record<GhostKind, number> = { red: 0xff4d6d, pink: 0xff8acb, cyan: 0x00e5ff, orange: 0xffb84d };
const CORNER: Record<GhostKind, Tile> = { red: { c: 19, r: 0 }, pink: { c: 1, r: 0 }, cyan: { c: 19, r: 20 }, orange: { c: 1, r: 20 } };
const cx = (c: number) => c * TS + TS / 2;
const cy = (r: number) => r * TS + TS / 2;
const wrapC = (c: number) => ((c % COLS) + COLS) % COLS;
const cell = (t: Tile) => MAP[t.r]?.[wrapC(t.c)] ?? "#";
const open = (t: Tile) => !"# -G".includes(cell(t));
const tk = (t: Tile) => t.r * 100 + t.c;

export class MazeScene extends BaseAssessmentScene {
  private pac!: Phaser.GameObjects.Image;
  private pacTile: Tile = { c: 10, r: 15 };
  private pacTarget: Tile = { c: 10, r: 15 };
  private pacDir: Dir = { x: 0, y: 0 };
  private want: Dir = { x: -1, y: 0 };
  private ghosts: Ghost[] = [];
  private dots = new Map<number, { img: Phaser.GameObjects.Arc; pellet: boolean }>();
  private qItem: { img: Phaser.GameObjects.Image; anchor: string; askedAt: number } | null = null;
  private letters: Letter[] = [];
  private level = 0;
  private score = 0;
  private frightUntil = 0;
  private ghostCombo = 0;
  private modeStart = 0;
  private invulnUntil = 0;
  private startedAt = 0;
  private hudAt = 0;
  private diff: (typeof DIFF)[keyof typeof DIFF] = DIFF.easy;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("sm-maze", bridge, cfg);
  }

  create() {
    this.timed = true;
    this.diff = DIFF[this.difficulty];

    /* the maze: dark lanes, neon walls */
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x05030d).fillRect(0, 0, W, H);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = MAP[r][c];
        if (ch === "#") {
          g.fillStyle(0x0b1638).fillRect(c * TS, r * TS, TS, TS);
          g.lineStyle(2, 0x3d7bff, 1);
          const wall = (dc: number, dr: number) => (MAP[r + dr]?.[c + dc] ?? "#") === "#";
          if (!wall(0, -1)) g.lineBetween(c * TS, r * TS + 1, c * TS + TS, r * TS + 1);
          if (!wall(0, 1)) g.lineBetween(c * TS, r * TS + TS - 1, c * TS + TS, r * TS + TS - 1);
          if (!wall(-1, 0)) g.lineBetween(c * TS + 1, r * TS, c * TS + 1, r * TS + TS);
          if (!wall(1, 0)) g.lineBetween(c * TS + TS - 1, r * TS, c * TS + TS - 1, r * TS + TS);
        } else if (ch === "-") {
          g.fillStyle(0xff8acb).fillRect(c * TS, r * TS + TS / 2 - 2, TS, 4);
        }
      }
    }
    this.fillDots();

    this.pac = this.add.image(cx(10), cy(15), "sm-pac", "open").setDepth(10);
    if (!this.anims.exists("sm-ghost-float")) {
      this.anims.create({ key: "sm-ghost-float", frames: [{ key: "sm-ghost", frame: "a" }, { key: "sm-ghost", frame: "b" }], frameRate: 5, repeat: -1 });
    }
    (["red", "pink", "cyan", "orange"] as GhostKind[]).forEach((kind) => {
      const img = this.add.sprite(cx(HOUSE.c), cy(HOUSE.r), "sm-ghost", "a").setDepth(9).setScale(0.8).setTint(TINT[kind]);
      img.play("sm-ghost-float");
      this.ghosts.push({ kind, img, tile: { ...HOUSE }, target: { ...HOUSE }, dir: { x: 0, y: -1 }, state: "house", releaseAt: 0 });
    });

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    this.resetPositions(true);
    this.hud();
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setBackgroundColor("#05030d");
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
    const blue = this.time.now < this.frightUntil ? ` · ghosts blue ${Math.ceil((this.frightUntil - this.time.now) / 1000)}s` : "";
    const q = this.worldQuestion
      ? "run into the right letter"
      : this.allAnswered
        ? "final 20 seconds!"
        : this.qItem
          ? `eat the ? packet${auto !== null ? ` (${auto}s)` : ""}`
          : `next question in ${this.secondsToQuestion}s`;
    this.setStatus(`Level ${this.level + 1} · packets left ${this.dots.size} · score ${this.score} · questions ${this.answeredCount}/${n} · ${q}${blue} · threat ${Math.floor(this.threat)}`);
  }

  /* ─────────────────────────── board ─────────────────────────── */

  private fillDots() {
    for (const d of this.dots.values()) {
      this.tweens.killTweensOf(d.img);
      d.img.destroy();
    }
    this.dots.clear();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = MAP[r][c];
        if (ch !== "." && ch !== "o") continue;
        if (r === Q_TILE.r && c === Q_TILE.c) continue;
        const pellet = ch === "o";
        const img = this.add.circle(cx(c), cy(r), pellet ? 5 : 2, pellet ? 0x00f5a0 : 0xffe7a3).setDepth(2);
        if (pellet) this.tweens.add({ targets: img, alpha: 0.35, duration: 300, yoyo: true, repeat: -1 });
        this.dots.set(tk({ c, r }), { img, pellet });
      }
    }
  }

  private resetPositions(first: boolean) {
    this.pacTile = { c: 10, r: 15 };
    this.pacTarget = { c: 10, r: 15 };
    this.pacDir = { x: 0, y: 0 };
    this.want = { x: -1, y: 0 };
    this.pac.setPosition(cx(10), cy(15));
    const now = this.time.now;
    this.ghosts.forEach((gh, i) => {
      gh.state = "house";
      gh.tile = { ...HOUSE };
      gh.target = { ...HOUSE };
      gh.img.setPosition(cx(HOUSE.c - 1 + i * 0.67), cy(HOUSE.r)).setAlpha(1).setTint(TINT[gh.kind]);
      /* after a catch they come out faster */
      gh.releaseAt = now + (first ? 1500 : 800) + this.diff.release[i] * (first ? 1 : 0.5);
    });
    this.modeStart = now;
    this.startedAt = now;
  }

  /* ─────────────────────────── movement ─────────────────────────── */

  private get pacSpeed() {
    return this.speedFor(92) * (1 + this.level * 0.03);
  }

  private ghostSpeed(gh: Ghost) {
    const base = this.pacSpeed * Math.min(0.95, this.diff.ghost + this.threat * 0.02 + this.level * 0.025);
    if (gh.state === "eyes") return this.pacSpeed * 1.6;
    let k = 1;
    if (this.time.now < this.frightUntil) k *= 0.5;
    if (gh.tile.r === 9 && (gh.tile.c < 5 || gh.tile.c > 15)) k *= 0.5; // the tunnel
    if (this.worldQuestion) k *= 0.6;
    return base * k;
  }

  /** Move along the grid toward `to`'s centre; on arrival `arrive` picks the next tile (or null to stop). */
  private glide(img: Phaser.GameObjects.Components.Transform, from: Tile, to: Tile, dist: number, arrive: () => Tile | null) {
    let tile = from;
    let target = to;
    for (let guard = 0; guard < 4 && dist > 0; guard++) {
      if (tile.c === target.c && tile.r === target.r) {
        const next = arrive();
        if (!next) break;
        target = next;
        /* the tunnel: step off one edge, appear at the other */
        if (target.c < 0 || target.c >= COLS) {
          const side = target.c < 0 ? -1 : 1;
          img.x = cx(side < 0 ? COLS : -1);
          tile = { c: side < 0 ? COLS : -1, r: target.r };
          target = { c: side < 0 ? COLS - 1 : 0, r: target.r };
        }
      }
      const tx = cx(target.c);
      const ty = cy(target.r);
      const d = Math.hypot(tx - img.x, ty - img.y);
      if (d <= dist) {
        img.x = tx;
        img.y = ty;
        dist -= d;
        tile = { ...target };
      } else {
        img.x += ((tx - img.x) / d) * dist;
        img.y += ((ty - img.y) / d) * dist;
        dist = 0;
      }
    }
    return { tile, target };
  }

  private movePac(dt: number) {
    const mv = this.moveVector();
    if (Math.abs(mv.x) > 0.4 || Math.abs(mv.y) > 0.4) {
      this.want = Math.abs(mv.x) >= Math.abs(mv.y) ? { x: Math.sign(mv.x), y: 0 } : { x: 0, y: Math.sign(mv.y) };
    }
    /* reversing is allowed any time */
    const moving = this.pacDir.x !== 0 || this.pacDir.y !== 0;
    if (moving && this.want.x === -this.pacDir.x && this.want.y === -this.pacDir.y) {
      const back = this.pacTile;
      this.pacTile = this.pacTarget;
      this.pacTarget = back;
      this.pacDir = { ...this.want };
    }
    const res = this.glide(this.pac, this.pacTile, this.pacTarget, this.pacSpeed * dt, () => {
      const t = this.pacTarget;
      this.eatAt(t);
      const step = (d: Dir) => ({ c: t.c + d.x, r: t.r + d.y });
      if ((this.want.x || this.want.y) && open(step(this.want))) {
        this.pacDir = { ...this.want };
        return step(this.want);
      }
      if ((this.pacDir.x || this.pacDir.y) && open(step(this.pacDir))) return step(this.pacDir);
      this.pacDir = { x: 0, y: 0 };
      return null;
    });
    this.pacTile = res.tile;
    this.pacTarget = res.target;
    const now = this.pacDir.x !== 0 || this.pacDir.y !== 0;
    this.pac.setFrame(now && Math.floor(this.time.now / 110) % 2 ? "open" : "shut");
    if (now) this.pac.setRotation(Math.atan2(this.pacDir.y, this.pacDir.x));
  }

  private ghostGoal(gh: Ghost): Tile {
    if (gh.state === "eyes") return DOOR;
    const scatterMs = Math.max(3000, 7000 - this.threat * 500);
    const phase = (this.time.now - this.modeStart) % (scatterMs + 20000);
    if (phase < scatterMs) return CORNER[gh.kind];
    const p = this.pacTile;
    const d = this.pacDir;
    switch (gh.kind) {
      case "pink":
        return { c: p.c + d.x * 4, r: p.r + d.y * 4 };
      case "cyan": {
        const red = this.ghosts.find((x) => x.kind === "red")!.tile;
        const v = { c: p.c + d.x * 2, r: p.r + d.y * 2 };
        return { c: v.c * 2 - red.c, r: v.r * 2 - red.r };
      }
      case "orange":
        return Math.hypot(gh.tile.c - p.c, gh.tile.r - p.r) > 8 ? p : CORNER.orange;
      default:
        return p;
    }
  }

  private moveGhost(gh: Ghost, dt: number) {
    const now = this.time.now;
    if (gh.state === "house") {
      gh.img.y = cy(HOUSE.r) + Math.sin(now / 200 + gh.releaseAt) * 3;
      if (now >= gh.releaseAt && !this.worldQuestion) {
        gh.state = "active";
        gh.img.setPosition(cx(DOOR.c), cy(DOOR.r));
        gh.tile = { ...DOOR };
        gh.target = { ...DOOR };
        gh.dir = { x: Math.random() < 0.5 ? -1 : 1, y: 0 };
      }
      return;
    }
    const fright = now < this.frightUntil && gh.state === "active";
    const res = this.glide(gh.img, gh.tile, gh.target, this.ghostSpeed(gh) * dt, () => {
      const t = gh.target;
      if (gh.state === "eyes" && t.c === DOOR.c && t.r === DOOR.r) {
        /* home: revive in the house, come back out shortly */
        gh.state = "house";
        gh.img.setPosition(cx(HOUSE.c), cy(HOUSE.r)).setAlpha(1).setTint(TINT[gh.kind]);
        gh.releaseAt = now + 1500;
        return null;
      }
      const ok = (d: Dir) => open({ c: t.c + d.x, r: t.r + d.y });
      const fwd = DIRS.filter((d) => !(d.x === -gh.dir.x && d.y === -gh.dir.y)).filter(ok);
      const choices = fwd.length ? fwd : DIRS.filter(ok);
      if (!choices.length) return null;
      let pick: Dir;
      if (fright) pick = choices[Phaser.Math.Between(0, choices.length - 1)];
      else {
        const goal = this.ghostGoal(gh);
        pick = choices.reduce((best, d) => {
          const a = Math.hypot(t.c + d.x - goal.c, t.r + d.y - goal.r);
          const b = Math.hypot(t.c + best.x - goal.c, t.r + best.y - goal.r);
          return a < b ? d : best;
        }, choices[0]);
      }
      gh.dir = pick;
      return { c: t.c + pick.x, r: t.r + pick.y };
    });
    gh.tile = { c: wrapC(res.tile.c), r: res.tile.r };
    gh.target = res.target;
    if (gh.state === "eyes") gh.img.setTint(0xffffff).setAlpha(0.45);
    else if (fright) gh.img.setTint(now > this.frightUntil - 1500 && Math.floor(now / 150) % 2 ? 0xffffff : 0x2f6bff).setAlpha(1);
    else gh.img.setTint(TINT[gh.kind]).setAlpha(1);
    gh.img.setFlipX(gh.dir.x < 0);
  }

  /* ─────────────────────────── eating ─────────────────────────── */

  private eatAt(t: Tile) {
    const k = tk({ c: wrapC(t.c), r: t.r });
    const dot = this.dots.get(k);
    if (dot) {
      this.tweens.killTweensOf(dot.img);
      dot.img.destroy();
      this.dots.delete(k);
      this.score += dot.pellet ? 5 : 1;
      if (dot.pellet) {
        this.frighten(this.frightMs);
        this.sfx("power");
      } else if (this.dots.size % 4 === 0) this.sfx("eat");
      if (!this.dots.size) this.levelUp();
    }
    if (this.qItem && t.c === Q_TILE.c && t.r === Q_TILE.r && this.time.now - this.qItem.askedAt > 2500) {
      this.qItem.askedAt = this.time.now;
      burst(this, cx(t.c), cy(t.r), HEX.warn, 16);
      this.sfx("power");
      this.requestQuestion(this.qItem.anchor);
    }
    const letter = this.letters.find((l) => l.alive && l.tile.c === t.c && l.tile.r === t.r);
    if (letter && this.worldQuestion && this.pickAnswer(letter.choiceId)) {
      letter.img.setTint(0xffffff);
      this.tweens.add({ targets: letter.img, scale: 1.3, duration: 110, yoyo: true });
    }
  }

  private get frightMs() {
    return Math.max(2000, this.diff.fright - this.level * 500 - this.threat * 150);
  }

  private frighten(ms: number) {
    this.frightUntil = this.time.now + ms;
    this.ghostCombo = 0;
    for (const gh of this.ghosts) if (gh.state === "active") gh.dir = { x: -gh.dir.x, y: -gh.dir.y };
  }

  private levelUp() {
    this.level += 1;
    this.sfx("power");
    burst(this, W / 2, H / 2, HEX.signal, 40);
    this.floatText(`Level ${this.level + 1}! Faster ghosts`, "#00f5a0", H / 2);
    this.fillDots();
    this.resetPositions(true);
  }

  private caught() {
    const now = this.time.now;
    this.invulnUntil = now + 2200;
    this.loseLife("caught");
    this.cameras.main.shake(180, 0.008);
    burst(this, this.pac.x, this.pac.y, HEX.alert, 20);
    this.floatText(this.hasLives ? "Caught! −1 heart" : "Caught!", "#ff8aa0", H / 2);
    this.resetPositions(false);
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    if (this.qItem) {
      this.tweens.killTweensOf(this.qItem.img);
      this.qItem.img.destroy();
      this.qItem = null;
    }
    this.clearLetters();
    const used: Tile[] = [];
    for (const ch of q.choices) {
      let t: Tile = { c: 1, r: 19 };
      for (let i = 0; i < 400; i++) {
        t = { c: Phaser.Math.Between(1, COLS - 2), r: Phaser.Math.Between(LETTER_ROWS[0], LETTER_ROWS[1]) };
        if (!open(t) || cell(t) === "o" || cell(t) === "P") continue;
        if (Math.abs(t.c - this.pacTile.c) + Math.abs(t.r - this.pacTile.r) < 4) continue;
        if (used.some((u) => Math.abs(u.c - t.c) + Math.abs(u.r - t.r) < 5)) continue;
        break;
      }
      used.push(t);
      const img = this.add.image(cx(t.c), cy(t.r), "sm-letter").setDepth(7).setScale(0);
      const label = this.add
        .text(cx(t.c), cy(t.r), ch.letter, { fontFamily: "monospace", fontSize: "12px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(8)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: img, scale: 1, duration: 260, ease: "Back.easeOut" });
      this.tweens.add({ targets: label, alpha: 1, duration: 200, delay: 120 });
      this.letters.push({ choiceId: ch.id, tile: t, img, label, alive: true });
    }
    this.floatText("Run into the right letter (the ghosts slow down)", "#7fe4ff", H - 12);
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.letters.find((l) => l.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 26);
      this.frighten(Math.max(this.frightMs, 6000));
      this.sfx("power");
      this.floatText("Correct! The ghosts are blue: eat them", "#00f5a0", H - 12);
      for (const l of this.letters) this.popLetter(l, l === picked ? HEX.signal : HEX.wire);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 16);
      this.popLetter(picked, HEX.alert);
    }
    this.floatText(r.final ? "Out of tries" : "Wrong packet, try another", "#ff8aa0", H - 12);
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
    if (animate) this.hud();
  }

  protected onAllAnswered() {
    this.floatText("All answered! 20 more seconds", "#00f5a0", H / 2);
  }

  protected onThreatUp(level: number) {
    if (level >= 2) this.floatText(`Threat ${level}: the ghosts speed up`, "#ffb84d", H - 12);
    this.hud();
  }

  private floatText(msg: string, color: string, y: number) {
    const t = this.add
      .text(W / 2, y, msg, { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color, backgroundColor: "#05030dcc", padding: { x: 4, y: 2 } })
      .setOrigin(0.5)
      .setDepth(50)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 20, alpha: 0, delay: 700, duration: 1100, onComplete: () => t.destroy() });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(_time: number, deltaMs: number) {
    if (!this.ready || !this.inputOn) {
      for (const gh of this.ghosts) gh.img.anims.pause();
      return;
    }
    for (const gh of this.ghosts) if (gh.img.anims.isPaused) gh.img.anims.resume();
    const dt = Math.min(deltaMs, 50) / 1000;
    const now = this.time.now;
    if (now - this.startedAt < 600) return; // a beat after (re)starting

    this.movePac(dt);
    for (const gh of this.ghosts) this.moveGhost(gh, dt);

    /* collisions */
    for (const gh of this.ghosts) {
      if (gh.state !== "active") continue;
      if (Math.hypot(gh.img.x - this.pac.x, gh.img.y - this.pac.y) > 12) continue;
      if (now < this.frightUntil) {
        gh.state = "eyes";
        this.ghostCombo += 1;
        const pts = 20 * 2 ** Math.min(3, this.ghostCombo - 1);
        this.score += pts;
        this.sfx("explode");
        burst(this, gh.img.x, gh.img.y, TINT[gh.kind], 14);
        this.floatText(`+${pts}`, "#7fe4ff", gh.img.y - 12);
      } else if (now >= this.invulnUntil) {
        this.caught();
        break;
      }
    }

    /* a question is due: the ? packet below the ghost house */
    const due = this.dueAnchor;
    if (due && !this.qItem && !this.worldQuestion) {
      const img = this.add.image(cx(Q_TILE.c), cy(Q_TILE.r), "sm-q").setDepth(6);
      this.tweens.add({ targets: img, scale: { from: 0.8, to: 1.15 }, duration: 380, yoyo: true, repeat: -1 });
      this.qItem = { img, anchor: due, askedAt: -99999 };
      this.floatText("A ? packet appeared below the ghost house", "#ffd166", cy(Q_TILE.r) + 18);
    }
    this.pac.setAlpha(now < this.invulnUntil ? (Math.floor(now / 100) % 2 ? 0.4 : 1) : 1);

    if (now - this.hudAt > 500) {
      this.hudAt = now;
      this.hud();
    }
  }
}
