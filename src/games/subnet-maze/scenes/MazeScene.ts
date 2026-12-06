import * as Phaser from "phaser";
import type { BootConfig, GameBridge } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { HEX, PAL, burst, marker, promptText, seededRng, setMarkerDone } from "../../core/art";
import { T, TILE } from "../textures";

/* ══════════════════════════════════════════════════════════════
   SUBNET MAZE

   A maze generated from the questions (same assessment → same maze).
   Locked doors sit on the route to the exit: answer a door's question
   to open it. Keys hide in dead ends; each key's question collects it.
   The exit unlocks once you hold the required keys. A wrong final
   answer still opens the door / collects the key (you're never trapped);
   only your score changes.

   Ghosts (admin setting, on by default) hunt you through open
   corridors; closed doors stop them. As the threat rises more ghosts
   join (up to 5), each with its own habit: a chaser, an ambusher that
   heads where you're going, and a wanderer that pounces when you come
   near. They get faster but never as fast as you, and a ghost only
   joins if your part of the maze is roomy enough to run in. Every door
   you answer scares them off. Caught = back to your last opened door
   (a heart in arcade runs); never a score change.
   ══════════════════════════════════════════════════════════════ */

const CELLS: Record<string, number> = { small: 7, medium: 9, large: 11 };
const WALK = 120;
const REACH = 44;
const GHOST_SPEED = 0.62; // × the player's speed at threat 0; never above 0.86: always escapable
const GHOST_KINDS = ["chaser", "ambusher", "wanderer", "chaser", "ambusher"] as const;
const GHOST_TINT: Record<(typeof GHOST_KINDS)[number], number | null> = { chaser: null, ambusher: 0xff8acb, wanderer: 0x8affc1 };
/* Each ghost needs this many open tiles around you, so there's room to run. */
const TILES_PER_GHOST = 40;
const GHOST_DELAY = 5000; // ms before it first appears

type Cell = { x: number; y: number };
type Ghost = {
  sprite: Phaser.GameObjects.Sprite;
  path: [number, number][];
  stunnedUntil: number;
  repathAt: number;
  kind: (typeof GHOST_KINDS)[number];
  wanderTo: [number, number] | null;
};
type Door = {
  anchor: string;
  tx: number;
  ty: number;
  sprite: Phaser.Physics.Arcade.Image;
  marker: Phaser.GameObjects.Text;
  done: boolean;
};
type Key = {
  anchor: string;
  tx: number;
  ty: number;
  sprite: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Text;
  done: boolean;
  asked: boolean;
};

export class MazeScene extends BaseAssessmentScene {
  private hero!: Phaser.Physics.Arcade.Sprite;
  private facing: "down" | "up" | "left" | "right" = "down";
  private doors: Door[] = [];
  private keysList: Key[] = [];
  private keysNeeded = 0;
  private exit!: { tx: number; ty: number; sprite: Phaser.GameObjects.Image };
  private prompt!: Phaser.GameObjects.Text;
  private mapW = 0;
  private mapH = 0;
  private goalSentAt = -10_000;
  private grid: number[][] = [];
  private ghosts: Ghost[] = [];
  private ghostCheckAt = 0;
  private room = 1;
  private roomAt = 0;
  private ghostEnabled = true;
  private ghostSpawnAt = 0;
  private safe = { x: T * 1.5, y: T * 1.5 };
  private invulnerableUntil = 0;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("sm-maze", bridge, cfg);
  }

  create() {
    const rng = seededRng(this.cfg.slots, "subnet-maze");
    /* Higher difficulty brings more ghosts, so the maze grows to keep room to run. */
    const n = (CELLS[String(this.cfg.settings.size ?? "medium")] ?? 9) + { easy: 0, medium: 1, hard: 2 }[this.difficulty];
    const W = 2 * n + 1;
    const H = 2 * n + 1;
    this.mapW = W * T;
    this.mapH = H * T;

    /* ── maze: iterative recursive backtracker ── */
    const grid: number[][] = Array.from({ length: H }, () => Array(W).fill(TILE.wall));
    const seen = new Set<string>();
    const stack: Cell[] = [{ x: 0, y: 0 }];
    seen.add("0,0");
    grid[1][1] = TILE.floor;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const nbrs = (
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const
      )
        .map(([dx, dy]) => ({ x: cur.x + dx, y: cur.y + dy }))
        .filter((c) => c.x >= 0 && c.y >= 0 && c.x < n && c.y < n && !seen.has(`${c.x},${c.y}`));
      if (!nbrs.length) {
        stack.pop();
        continue;
      }
      const next = nbrs[rng.between(0, nbrs.length - 1)];
      grid[2 * next.y + 1][2 * next.x + 1] = TILE.floor;
      grid[cur.y + next.y + 1][cur.x + next.x + 1] = TILE.floor; // knock the wall between
      seen.add(`${next.x},${next.y}`);
      stack.push(next);
    }

    /* ── route: BFS from the start to the farthest tile (the exit) ── */
    const key = (x: number, y: number) => `${x},${y}`;
    const prev = new Map<string, string | null>([[key(1, 1), null]]);
    const queue: [number, number][] = [[1, 1]];
    let far: [number, number] = [1, 1];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      far = [x, y];
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (grid[ny]?.[nx] === TILE.floor && !prev.has(key(nx, ny))) {
          prev.set(key(nx, ny), key(x, y));
          queue.push([nx, ny]);
        }
      }
    }
    const path: [number, number][] = [];
    for (let k: string | null = key(...far); k; k = prev.get(k) ?? null) {
      const [x, y] = k.split(",").map(Number);
      path.unshift([x, y]);
    }
    const onPath = new Set(path.map(([x, y]) => key(x, y)));

    /* ── doors along the route (evenly spaced), extras on side branches ── */
    const doorSlots = this.cfg.slots.filter((s) => s.anchor.startsWith("door-"));
    const usable = path.slice(2, -1); // not right at the start or on the exit
    const doorTiles: [number, number][] = [];
    if (doorSlots.length) {
      const step = usable.length / (doorSlots.length + 1);
      const used = new Set<string>();
      for (let i = 0; i < doorSlots.length; i++) {
        let idx = Math.round(step * (i + 1));
        while (idx < usable.length && used.has(key(...usable[idx]))) idx++;
        if (idx < usable.length) {
          used.add(key(...usable[idx]));
          doorTiles.push(usable[idx]);
        }
      }
      if (doorTiles.length < doorSlots.length) {
        // not enough route: use branch tiles next to the route
        for (let y = 1; y < H - 1 && doorTiles.length < doorSlots.length; y++) {
          for (let x = 1; x < W - 1 && doorTiles.length < doorSlots.length; x++) {
            if (grid[y][x] !== TILE.floor || onPath.has(key(x, y))) continue;
            const touchesPath = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => onPath.has(key(x + dx, y + dy)));
            if (touchesPath && !doorTiles.some(([a, b]) => a === x && b === y)) doorTiles.push([x, y]);
          }
        }
      }
    }
    // Doors on the route are met in order; keep their order along the path.
    const solids: Phaser.Physics.Arcade.Image[] = [];
    doorSlots.forEach((slot, i) => {
      const t = doorTiles[i];
      if (!t) return;
      const [tx, ty] = t;
      const sprite = this.physics.add.staticImage(tx * T + T / 2, ty * T + T / 2, "sm-door").setDepth(ty * T + T);
      solids.push(sprite);
      const m = marker(this, sprite.x, sprite.y - 24);
      this.tweens.add({ targets: m, y: sprite.y - 28, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.doors.push({ anchor: slot.anchor, tx, ty, sprite, marker: m, done: false });
    });

    /* ── keys in dead ends, away from the route ── */
    const keySlots = this.cfg.slots.filter((s) => s.anchor.startsWith("key-"));
    const deadEnds: [number, number][] = [];
    const spares: [number, number][] = [];
    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        if (onPath.has(key(x, y)) || (x === 1 && y === 1)) continue;
        const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy][x + dx] === TILE.floor).length;
        (open === 1 ? deadEnds : spares).push([x, y]);
      }
    }
    const keyTiles = [...rng.shuffle(deadEnds), ...rng.shuffle(spares)].filter(
      ([x, y]) => !doorTiles.some(([a, b]) => a === x && b === y)
    );
    keySlots.forEach((slot, i) => {
      const t = keyTiles[i];
      if (!t) return;
      const [tx, ty] = t;
      const sprite = this.add.image(tx * T + T / 2, ty * T + T / 2, "sm-key").setDepth(ty * T + T);
      this.tweens.add({ targets: sprite, angle: { from: -8, to: 8 }, duration: 800, yoyo: true, repeat: -1 });
      const m = marker(this, sprite.x, sprite.y - 22).setScale(0.8);
      this.keysList.push({ anchor: slot.anchor, tx, ty, sprite, marker: m, done: false, asked: false });
    });
    this.keysNeeded = Math.min(Number(this.cfg.settings.keysRequired ?? 0) || 0, this.keysList.length);

    /* ── loops: so the ghost can always be walked around ──
       A generated maze has exactly one route between two points, so a
       ghost in your corridor would leave no way past. Open extra walls,
       but ONLY between tiles in the same region (regions are separated
       by doors), so a loop never becomes a way around a locked door. */
    const blocked = new Set(doorTiles.map(([x, y]) => key(x, y)));
    const region = new Map<string, number>();
    let label = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== TILE.floor || blocked.has(key(x, y)) || region.has(key(x, y))) continue;
        const stackR: [number, number][] = [[x, y]];
        region.set(key(x, y), label);
        while (stackR.length) {
          const [cx, cy] = stackR.pop()!;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (grid[ny]?.[nx] === TILE.floor && !blocked.has(key(nx, ny)) && !region.has(key(nx, ny))) {
              region.set(key(nx, ny), label);
              stackR.push([nx, ny]);
            }
          }
        }
        label++;
      }
    }
    const openWall = (x: number, y: number, dx: number, dy: number) => {
      const wx = x + dx;
      const wy = y + dy;
      const nx = x + 2 * dx;
      const ny = y + 2 * dy;
      if (nx < 1 || ny < 1 || nx > W - 2 || ny > H - 2) return false;
      if (grid[wy][wx] !== TILE.wall || grid[ny][nx] !== TILE.floor) return false;
      const r = region.get(key(x, y));
      if (r === undefined || region.get(key(nx, ny)) !== r) return false;
      grid[wy][wx] = TILE.floor;
      region.set(key(wx, wy), r);
      return true;
    };
    const cellsAll: [number, number][] = [];
    for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) cellsAll.push([x, y]);
    // most dead ends become loops…
    for (const [x, y] of rng.shuffle([...cellsAll])) {
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy][x + dx] === TILE.floor).length;
      if (open !== 1 || rng.frac() > 0.85) continue;
      for (const [dx, dy] of rng.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]])) if (openWall(x, y, dx, dy)) break;
    }
    // …plus a few extra cross-links
    for (let i = 0, made = 0; i < cellsAll.length * 8 && made < n * 2; i++) {
      const [x, y] = cellsAll[rng.between(0, cellsAll.length - 1)];
      const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][rng.between(0, 3)];
      if (openWall(x, y, dx, dy)) made++;
    }

    /* ── tilemap ── */
    this.grid = grid;
    const map = this.make.tilemap({ data: grid, tileWidth: T, tileHeight: T });
    const tiles = map.addTilesetImage("sm", "sm-tiles", T, T, 0, 0)!;
    const layer = map.createLayer(0, tiles, 0, 0)!;
    layer.setCollision([TILE.wall]);
    this.physics.world.setBounds(0, 0, this.mapW, this.mapH);

    /* ── exit ── */
    const [ex, ey] = far;
    this.exit = { tx: ex, ty: ey, sprite: this.add.image(ex * T + T / 2, ey * T + T / 2, "sm-exit-locked").setDepth(2) };
    this.tweens.add({ targets: this.exit.sprite, angle: 360, duration: 6000, repeat: -1 });
    this.add
      .text(this.exit.sprite.x, this.exit.sprite.y + 20, "EXIT", { fontFamily: "monospace", fontSize: "9px", color: PAL.warn })
      .setOrigin(0.5, 0)
      .setResolution(3)
      .setDepth(3);
    this.refreshExit();

    /* ── hero ── */
    this.hero = this.physics.add.sprite(T * 1.5, T * 1.5, "sm-hero", "down-0");
    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8).setOffset(4, 19);
    body.setCollideWorldBounds(true);
    this.physics.add.collider(this.hero, layer);
    this.physics.add.collider(this.hero, solids);

    const cam = this.cameras.main;
    cam.setBackgroundColor("#05030d");
    cam.setBounds(0, 0, this.mapW, this.mapH);
    cam.startFollow(this.hero, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.ghostEnabled = this.cfg.settings.ghost !== false;
    this.ghostSpawnAt = GHOST_DELAY;
    if (!this.anims.exists("sm-ghost-float")) {
      this.anims.create({
        key: "sm-ghost-float",
        frames: [{ key: "sm-ghost", frame: "a" }, { key: "sm-ghost", frame: "b" }],
        frameRate: 4,
        repeat: -1,
      });
    }

    this.prompt = promptText(this);
    this.connect();
    this.pushStatus();
  }

  /* ───────────── ghost ───────────── */

  private walkable(x: number, y: number) {
    if (this.grid[y]?.[x] !== TILE.floor) return false;
    return !this.doors.some((d) => !d.done && d.tx === x && d.ty === y); // closed doors stop it
  }

  /** Shortest path over open tiles (BFS). Empty if none. */
  private pathTo(from: [number, number], to: [number, number]): [number, number][] {
    const k = (x: number, y: number) => y * 1000 + x;
    const prev = new Map<number, number>([[k(...from), -1]]);
    const q: [number, number][] = [from];
    while (q.length) {
      const [x, y] = q.shift()!;
      if (x === to[0] && y === to[1]) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (!prev.has(k(nx, ny)) && this.walkable(nx, ny)) {
          prev.set(k(nx, ny), k(x, y));
          q.push([nx, ny]);
        }
      }
    }
    if (!prev.has(k(...to))) return [];
    const out: [number, number][] = [];
    for (let c = k(...to); c !== -1; c = prev.get(c)!) out.unshift([c % 1000, Math.floor(c / 1000)]);
    return out;
  }

  /** Open tiles reachable from the player, nearest first. */
  private reachable(): [number, number][] {
    const start: [number, number] = [Math.floor(this.hero.x / T), Math.floor((this.hero.y + 9) / T)];
    const seen = new Set<number>([start[1] * 1000 + start[0]]);
    const q: [number, number][] = [start];
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (!seen.has(ny * 1000 + nx) && this.walkable(nx, ny)) {
          seen.add(ny * 1000 + nx);
          q.push([nx, ny]);
        }
      }
    }
    return q;
  }

  /** A tile in the far part of your area (ghosts are banished there, spread out). */
  private farTileFor(i: number): [number, number] {
    const all = this.reachable();
    const tail = all.slice(Math.floor(all.length * 0.7));
    return tail[(tail.length - 1 - i * 7 + tail.length * 10) % tail.length] ?? all[all.length - 1];
  }

  /** How many ghosts the threat calls for (difficulty: 1 → up to 5). */
  private ghostTarget() {
    return Math.min(GHOST_KINDS.length, 1 + Math.floor(this.threat / 2));
  }

  private spawnGhost() {
    const i = this.ghosts.length;
    const kind = GHOST_KINDS[i];
    const [x, y] = this.farTileFor(i);
    const sprite = this.add.sprite(x * T + T / 2, y * T + T / 2, "sm-ghost", "a").setDepth(9200).setAlpha(0);
    sprite.play("sm-ghost-float");
    const tint = GHOST_TINT[kind];
    if (tint !== null) sprite.setTint(tint);
    sprite.setData("tint", tint);
    this.tweens.add({ targets: sprite, alpha: 0.95, duration: 600 });
    this.ghosts.push({ sprite, path: [], stunnedUntil: this.time.now + 1500, repathAt: 0, kind, wanderTo: null });
    const what = kind === "chaser" ? "A ghost is hunting you!" : kind === "ambusher" ? "A pink ghost cuts you off!" : "A green ghost is lurking…";
    this.floatText(i === 0 ? "A ghost is hunting you!" : what, PAL.alert);
    this.pushStatus();
  }

  protected onThreatUp() {
    this.pushStatus();
  }

  /** Answering a door scares the ghost away. */
  private scareGhost(stunMs: number) {
    this.ghosts.forEach((g, i) => {
      const [x, y] = this.farTileFor(i);
      g.path = [];
      g.wanderTo = null;
      /* the higher the threat, the sooner they're back */
      g.stunnedUntil = this.time.now + stunMs * Math.max(0.45, 1 - this.threat * 0.06) + i * 600;
      this.tweens.add({
        targets: g.sprite,
        alpha: 0,
        duration: 250,
        onComplete: () => {
          g.sprite.setPosition(x * T + T / 2, y * T + T / 2).setTint(0x8ab4ff);
          this.tweens.add({ targets: g.sprite, alpha: 0.55, duration: 400 });
        },
      });
    });
  }

  private floatText(text: string, color: string) {
    const t = this.add
      .text(this.hero.x, this.hero.y - 36, text, {
        fontFamily: "monospace",
        fontSize: "10px",
        fontStyle: "bold",
        color: "#070d16",
        backgroundColor: color,
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(9600)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 24, alpha: 0, delay: 1200, duration: 900, onComplete: () => t.destroy() });
  }

  private updateGhost(time: number, delta: number) {
    if (!this.ghostEnabled) return;
    if (!this.ghosts.length) {
      this.ghostSpawnAt -= delta;
      /* the first ghost waits until your area is big enough to run around in */
      if (this.ghostSpawnAt <= 0 && this.ready && time >= this.ghostCheckAt) {
        this.ghostCheckAt = time + 1500;
        if (this.reachable().length >= 32) this.spawnGhost();
      }
      return;
    }
    /* more ghosts as the threat rises, but only if there's room to run */
    if (time >= this.ghostCheckAt && this.ready) {
      this.ghostCheckAt = time + 1500;
      if (this.ghosts.length < this.ghostTarget() && this.reachable().length >= (this.ghosts.length + 1) * TILES_PER_GHOST) this.spawnGhost();
    }
    const hero: [number, number] = [Math.floor(this.hero.x / T), Math.floor((this.hero.y + 9) / T)];
    const speedMul = Math.min(0.86, GHOST_SPEED + this.threat * 0.024);
    /* a crowded area slows them down, so it stays escapable */
    if (time >= this.roomAt) {
      this.roomAt = time + 500;
      this.room = this.ghosts.length > 1 ? Math.min(1, this.reachable().length / (this.ghosts.length * TILES_PER_GHOST)) : 1;
    }
    const room = this.room;
    for (const g of this.ghosts) {
      if (time < g.stunnedUntil) continue;
      if (g.sprite.alpha < 0.9 && !this.tweens.isTweening(g.sprite)) {
        const tint = g.sprite.getData("tint") as number | null;
        if (tint !== null) g.sprite.setTint(tint);
        else g.sprite.clearTint();
        g.sprite.setAlpha(0.95);
      }
      const gx = Math.floor(g.sprite.x / T);
      const gy = Math.floor(g.sprite.y / T);
      if (time > g.repathAt || g.path.length === 0) {
        g.repathAt = time + 350;
        g.path = this.pathTo([gx, gy], this.ghostGoal(g, [gx, gy], hero)).slice(1);
      }
      const step = g.path[0];
      if (step) {
        const tx = step[0] * T + T / 2;
        const ty = step[1] * T + T / 2;
        const speed = this.speedFor(WALK) * speedMul * (0.75 + 0.25 * room) * (delta / 1000);
        const d = Phaser.Math.Distance.Between(g.sprite.x, g.sprite.y, tx, ty);
        if (d <= speed) {
          g.sprite.setPosition(tx, ty);
          g.path.shift();
        } else {
          g.sprite.x += ((tx - g.sprite.x) / d) * speed;
          g.sprite.y += ((ty - g.sprite.y) / d) * speed;
        }
        g.sprite.setFlipX(tx < g.sprite.x);
      }

      /* caught: back to the last opened door (never a score change) */
      if (time > this.invulnerableUntil && Phaser.Math.Distance.Between(g.sprite.x, g.sprite.y, this.hero.x, this.hero.y + 6) < 16) {
        this.invulnerableUntil = time + 2500;
        this.cameras.main.shake(160, 0.006);
        this.hero.setPosition(this.safe.x, this.safe.y);
        (this.hero.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
        this.tweens.add({ targets: this.hero, alpha: 0.3, duration: 120, yoyo: true, repeat: 6, onComplete: () => this.hero.setAlpha(1) });
        this.floatText(this.hasLives ? "Caught! −1 heart. Back to your last door." : "Caught! Back to your last door. Your score isn't affected.", PAL.warn);
        this.loseLife("caught");
        this.scareGhost(2500);
        break;
      }
    }
  }

  /** Where a ghost heads: each kind has its own habit. */
  private ghostGoal(g: Ghost, at: [number, number], hero: [number, number]): [number, number] {
    if (g.kind === "ambusher") {
      /* a few tiles ahead of where you're facing; you if that's a wall */
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[this.facing];
      const close = Math.abs(at[0] - hero[0]) + Math.abs(at[1] - hero[1]) < 4;
      for (let k = 4; k > 0 && !close; k--) {
        const t: [number, number] = [hero[0] + dx * k, hero[1] + dy * k];
        if (this.walkable(...t)) return t;
      }
      return hero;
    }
    if (g.kind === "wanderer") {
      /* roams; pounces when you come within 6 tiles */
      if (Math.abs(at[0] - hero[0]) + Math.abs(at[1] - hero[1]) <= 6) return hero;
      if (!g.wanderTo || (g.wanderTo[0] === at[0] && g.wanderTo[1] === at[1])) {
        const all = this.reachable();
        g.wanderTo = all[Phaser.Math.Between(0, all.length - 1)];
      }
      return g.wanderTo;
    }
    return hero;
  }

  private fit() {
    const w = this.scale.width;
    const h = this.scale.height;
    const comfy = Math.min(w / (13 * T), h / (9 * T));
    const fill = Math.max(w / this.mapW, h / this.mapH);
    this.cameras.main.setZoom(Math.max(Phaser.Math.Clamp(comfy, 1, 3), fill));
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private keysHeld() {
    return this.keysList.filter((k) => k.done).length;
  }

  private exitOpen() {
    return this.keysHeld() >= this.keysNeeded;
  }

  private refreshExit() {
    this.exit.sprite.setTexture(this.exitOpen() ? "sm-exit-open" : "sm-exit-locked");
  }

  private pushStatus() {
    const doors = this.doors.filter((d) => d.done).length;
    const keys = this.keysNeeded ? ` · keys ${Math.min(this.keysHeld(), this.keysNeeded)}/${this.keysNeeded}` : "";
    const ghosts = this.ghosts.length > 1 ? ` · ghosts ${this.ghosts.length}` : "";
    this.setStatus(`doors ${doors}/${this.doors.length}${keys}${ghosts} · threat ${Math.floor(this.threat)}`);
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const d = this.doors.find((x) => x.anchor === anchor);
    if (d && !d.done) {
      d.done = true;
      d.sprite.setTexture("sm-door-open");
      d.sprite.disableBody(false, false); // walk through; keep it visible
      setMarkerDone(d.marker, correct);
      this.safe = { x: d.sprite.x, y: d.sprite.y };
      if (animate) {
        burst(this, d.sprite.x, d.sprite.y, correct ? HEX.signal : HEX.warn);
        if (this.ghosts.length) {
          this.scareGhost(correct ? 7000 : 5000);
          const many = this.ghosts.length > 1;
          this.floatText(correct ? (many ? "The ghosts flee!" : "The ghost flees!") : many ? "The ghosts back off…" : "The ghost backs off…", PAL.wire);
        }
      }
    }
    const k = this.keysList.find((x) => x.anchor === anchor);
    if (k && !k.done) {
      k.done = true;
      this.tweens.killTweensOf(k.sprite);
      k.sprite.setAngle(0).setAlpha(0.25).setTint(correct ? 0xffd277 : 0x8899aa);
      setMarkerDone(k.marker, correct);
      if (animate) burst(this, k.sprite.x, k.sprite.y, correct ? 0xffd277 : HEX.warn, 14);
      this.refreshExit();
    }
    this.pushStatus();
  }

  update(time: number) {
    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    if (!this.inputOn) {
      body.setVelocity(0, 0);
      for (const g of this.ghosts) g.sprite.anims.pause();
      this.hero.anims.stop();
      this.hero.setFrame(`${this.facing}-0`);
      this.prompt.setVisible(false);
      return;
    }

    for (const g of this.ghosts) if (g.sprite.anims.isPaused) g.sprite.anims.resume();
    this.updateGhost(time, this.game.loop.delta);

    const v = this.moveVector();
    const speed = this.speedFor(WALK);
    body.setVelocity(v.x * speed, v.y * speed);
    if (v.x !== 0 || v.y !== 0) {
      this.facing = Math.abs(v.x) > Math.abs(v.y) ? (v.x < 0 ? "left" : "right") : v.y < 0 ? "up" : "down";
      this.hero.anims.play(`sm-hero-walk-${this.facing}`, true);
    } else {
      this.hero.anims.stop();
      this.hero.setFrame(`${this.facing}-0`);
    }
    this.hero.setDepth(this.hero.y + 14);

    const fx = this.hero.x;
    const fy = this.hero.y + 9;
    const interact = this.interactPressed();

    // nearest closed door
    let door: Door | null = null;
    let best = Infinity;
    for (const d of this.doors) {
      if (d.done) continue;
      const dist = Phaser.Math.Distance.Between(fx, fy, d.sprite.x, d.sprite.y);
      if (dist < REACH && dist < best) {
        door = d;
        best = dist;
      }
    }
    // key underfoot
    const tx = Math.floor(fx / T);
    const ty = Math.floor(fy / T);
    const key = this.keysList.find((k) => !k.done && k.tx === tx && k.ty === ty) ?? null;

    if (door) {
      this.prompt
        .setText(this.ready ? (this.cfg.touch ? "Locked · tap Interact" : "Locked · press E to answer") : "Starting…")
        .setPosition(door.sprite.x, door.sprite.y - 30)
        .setVisible(true);
      door.marker.setVisible(false);
      if (interact) this.requestQuestion(door.anchor);
    } else if (key) {
      this.prompt
        .setText(this.ready ? (this.cfg.touch ? "Key · tap Interact" : "Key · press E to answer") : "Starting…")
        .setPosition(key.sprite.x, key.sprite.y - 26)
        .setVisible(true);
      if ((!key.asked || interact) && this.ready) {
        key.asked = true;
        this.requestQuestion(key.anchor);
      }
    } else {
      this.prompt.setVisible(false);
    }
    for (const d of this.doors) if (d !== door && !d.done) d.marker.setVisible(true);
    for (const k of this.keysList) if (k !== key && !k.done) k.asked = false;

    // exit
    if (tx === this.exit.tx && ty === this.exit.ty) {
      if (!this.exitOpen()) {
        this.prompt
          .setText(`Exit locked · ${this.keysHeld()}/${this.keysNeeded} keys`)
          .setPosition(this.exit.sprite.x, this.exit.sprite.y - 22)
          .setVisible(true);
      } else if (time - this.goalSentAt > 1500) {
        if (this.goalSentAt < 0) burst(this, this.exit.sprite.x, this.exit.sprite.y, HEX.signal, 30);
        this.goalSentAt = time;
        this.reachGoal();
      }
    }
  }
}
