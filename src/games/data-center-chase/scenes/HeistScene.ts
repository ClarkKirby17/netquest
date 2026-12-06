import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX } from "../../core/art";
import { T } from "../textures";

/* ══════════════════════════════════════════════════════════════
   DATA CENTER HEIST

   A stealth game. Each floor: grab the 3 gold data drives, then the
   exit unlocks; walk out to the next floor. Floors don't wait for
   questions. Every minute or so of play (the pacing setting) the
   floor's terminal starts blinking: sneak to it and hack it (E) when
   you're ready (it opens by itself after ~20 s). Lettered bays light
   up: stand on the right one and press E (walking over a bay never
   picks it). A right drive sends an EMP: guards and cameras go dark
   for a few seconds. A wrong drive sounds the alarm: every guard
   rushes to you, so hide, then try another. After the last question
   the exit opens: get out to finish.

   Guards patrol with flashlight cones. Step into a cone and they chase
   you ("!"); break line of sight and they search ("?") before going
   back to their round. Moving normally makes noise that nearby guards
   come to check; hold Shift (or push the joystick gently) to sneak,
   slow and silent. Stand in a cable closet to hide. Caught = back to
   the entrance (a heart in arcade runs); never a score change.

   Every floor starts with 2 guards and a security camera; a camera
   that sees you calls every guard to that spot. Threat: more guards
   (up to 5) and cameras (up to 3), longer and faster cones, and from
   threat 5 searching guards check the closets. The aisles stay wide enough to slip past.
   ══════════════════════════════════════════════════════════════ */

const GW = 26;
const GH = 18;
const W = GW * T;
const H = GH * T;
const ENTRANCE = { c: 1, r: GH - 3 };
const EXIT = { c: GW - 2, r: 1 };
const DRIVE_ROWS = [9, GH - 2] as const; // drive bays light up below the question banner
const RUN = 125;
const SNEAK = 62;
const HALF_CONE = Phaser.Math.DegToRad(34);

enum Tile {
  Floor,
  Wall,
  Rack,
}
type Cell = { c: number; r: number };
type GuardState = "patrol" | "chase" | "investigate" | "search";
type Guard = {
  img: Phaser.GameObjects.Image;
  cone: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Text;
  route: Cell[];
  leg: number;
  path: { x: number; y: number }[];
  state: GuardState;
  facing: number;
  target: { x: number; y: number } | null;
  lastSeenAt: number;
  until: number;
  repathAt: number;
};
type Camera = { img: Phaser.GameObjects.Image; cone: Phaser.GameObjects.Graphics; x: number; y: number; base: number; t: number; alarmed: boolean };
type Drive = { choiceId: number; letter: string; cell: Cell; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };

const cx = (c: number) => c * T + T / 2;
const cy = (r: number) => r * T + T / 2;

export class HeistScene extends BaseAssessmentScene {
  private grid: Tile[][] = [];
  private layer!: Phaser.GameObjects.Container;
  private player!: Phaser.GameObjects.Image;
  private guards: Guard[] = [];
  private cameras_: Camera[] = [];
  private closets: Cell[] = [];
  private terminal: Cell = { c: 12, r: 2 };
  private exitImg!: Phaser.GameObjects.Image;
  private drives: Drive[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private floor = 0;
  private hidden = false;
  private sneaking = false;
  private noiseAt = 0;
  private invulnUntil = 0;
  private askedAt = -99999;
  private finished = false;
  private exitOpen = false;
  private loot: { cell: Cell; img: Phaser.GameObjects.Image }[] = [];
  private lootTaken = 0;
  private empUntil = 0;
  private termImg!: Phaser.GameObjects.Image;
  private facing = 0;
  private keyShift!: Phaser.Input.Keyboard.Key;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("dh-play", bridge, cfg);
  }

  create() {
    this.timed = true;
    this.keyShift = this.input.keyboard!.addKey("SHIFT");
    this.cameras.main.setBackgroundColor("#04060b");
    this.prompt = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "10px", fontStyle: "bold", color: "#070d16", backgroundColor: "#00f5a0", padding: { x: 4, y: 2 } })
      .setOrigin(0.5)
      .setDepth(60)
      .setResolution(3)
      .setVisible(false);

    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect(); // replays finished questions
    this.buildFloor();
    this.hud();
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width / W, this.scale.height / H), 0.4, 3));
    cam.centerOn(W / 2, H / 2);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private hud() {
    const n = this.questionOrder.length;
    if (this.finished) return this.setStatus("Heist complete!");
    const auto = this.autoOpenIn;
    const goal = this.worldQuestion
      ? "pull the right drive (stand on it, E)"
      : this.allAnswered
        ? "all hacked: get to the exit!"
        : this.exitOpen
          ? "exit open: next floor"
          : `drives ${this.lootTaken}/3`;
    const q = this.worldQuestion || this.allAnswered ? "" : this.dueAnchor ? ` · terminal blinking: hack it${auto !== null ? ` (${auto}s)` : ""}` : ` · next hack in ${this.secondsToQuestion}s`;
    const me = this.hidden ? " · hidden" : this.sneaking ? " · sneaking" : "";
    this.setStatus(`Floor ${this.floor + 1} · questions ${this.answeredCount}/${n} · ${goal}${q}${me} · threat ${Math.floor(this.threat)}`);
  }

  /* ───────────────────────────── floors ───────────────────────────── */

  private solid(c: number, r: number) {
    return this.grid[r]?.[c] !== Tile.Floor;
  }

  private solidAt(x: number, y: number) {
    return this.solid(Math.floor(x / T), Math.floor(y / T));
  }

  /** A new floor: racks in rows with gaps, a terminal, closets, guards. */
  private buildFloor() {
    this.layer?.destroy(true);
    for (const g of this.guards) {
      g.img.destroy();
      g.cone.destroy();
      g.icon.destroy();
    }
    this.guards = [];
    for (const c of this.cameras_) {
      c.img.destroy();
      c.cone.destroy();
    }
    this.cameras_ = [];
    this.clearDrives();
    this.exitOpen = false;
    this.layer = this.add.container(0, 0).setDepth(0);

    for (let attempt = 0; ; attempt++) {
      this.grid = Array.from({ length: GH }, (_, r) =>
        Array.from({ length: GW }, (_, c) => (r === 0 || c === 0 || r === GH - 1 || c === GW - 1 ? Tile.Wall : Tile.Floor))
      );
      /* rack rows with 2–3 gaps each; aisles stay 3 tiles wide */
      for (const r of [4, 8, 12]) {
        for (let c = 3; c < GW - 3; c++) this.grid[r][c] = Tile.Rack;
        const gaps = Phaser.Math.Between(2, 3);
        for (let i = 0; i < gaps; i++) {
          const at = Phaser.Math.Between(3, GW - 6);
          for (let k = 0; k < 3; k++) this.grid[r][at + k] = Tile.Floor;
        }
      }
      /* a few short rack stubs inside the aisles */
      for (let i = 0; i < 4; i++) {
        const r = [5, 9, 13][Phaser.Math.Between(0, 2)];
        const c = Phaser.Math.Between(4, GW - 5);
        if (this.grid[r - 1][c] === Tile.Rack) this.grid[r][c] = Tile.Rack;
      }
      this.terminal = { c: Phaser.Math.Between(8, GW - 6), r: 2 };
      if (this.connected() || attempt > 20) break;
    }

    /* draw */
    for (let r = 0; r < GH; r++) {
      for (let c = 0; c < GW; c++) {
        const key = this.grid[r][c] === Tile.Wall ? "dh-wall" : this.grid[r][c] === Tile.Rack ? "dh-rack" : "dh-floor";
        this.layer.add(this.add.image(cx(c), cy(r), key));
      }
    }
    /* closets along the walls (3–4), never in a corridor you must pass */
    this.closets = [];
    const spots: Cell[] = [];
    for (let c = 2; c < GW - 2; c++) {
      spots.push({ c, r: 1 }, { c, r: GH - 2 });
    }
    for (let r = 2; r < GH - 2; r++) spots.push({ c: 1, r }, { c: GW - 2, r });
    Phaser.Utils.Array.Shuffle(spots);
    for (const s of spots) {
      if (this.closets.length >= 4) break;
      if (this.grid[s.r][s.c] !== Tile.Floor) continue;
      if (Math.abs(s.c - ENTRANCE.c) + Math.abs(s.r - ENTRANCE.r) < 4) continue;
      if (Math.abs(s.c - EXIT.c) + Math.abs(s.r - EXIT.r) < 3 || (s.c === this.terminal.c && s.r === this.terminal.r)) continue;
      if (this.closets.some((o) => Math.abs(o.c - s.c) + Math.abs(o.r - s.r) < 7)) continue;
      this.closets.push(s);
      this.layer.add(this.add.image(cx(s.c), cy(s.r), "dh-closet"));
    }
    this.termImg = this.add.image(cx(this.terminal.c), cy(this.terminal.r), "dh-terminal").setAlpha(0.35);
    this.layer.add(this.termImg);
    this.exitImg = this.add.image(cx(EXIT.c), cy(EXIT.r), "dh-exit").setTint(0xff4d6d);
    this.layer.add(this.exitImg);
    this.layer.add(
      this.add.text(cx(ENTRANCE.c), cy(ENTRANCE.r) + 14, "IN", { fontFamily: "monospace", fontSize: "8px", color: "#5c718f" }).setOrigin(0.5).setResolution(3)
    );

    if (!this.player) this.player = this.add.image(0, 0, "dh-thief").setDepth(20);
    this.player.setPosition(cx(ENTRANCE.c), cy(ENTRANCE.r)).setAlpha(1);

    /* 3 gold drives to grab, spread out and away from the entrance */
    for (const l of this.loot) l.img.destroy();
    this.loot = [];
    this.lootTaken = 0;
    for (let i = 0; i < 3; i++) {
      let cell = this.randomFloor(8);
      for (let k = 0; k < 100; k++) {
        const ok =
          this.loot.every((l) => Math.abs(l.cell.c - cell.c) + Math.abs(l.cell.r - cell.r) >= 6) &&
          !this.closets.some((c) => c.c === cell.c && c.r === cell.r) &&
          !(cell.c === this.terminal.c && cell.r === this.terminal.r) &&
          !(cell.c === EXIT.c && cell.r === EXIT.r);
        if (ok) break;
        cell = this.randomFloor(8);
      }
      const img = this.add.image(cx(cell.c), cy(cell.r), "dh-loot").setDepth(7);
      this.tweens.add({ targets: img, scale: { from: 0.85, to: 1.1 }, duration: 500, yoyo: true, repeat: -1 });
      this.loot.push({ cell, img });
    }

    if (this.finished) return;
    /* every floor: 2 guards and a camera to start; more with the threat */
    const n = Math.min(5, 2 + Math.floor(this.threat / 2));
    for (let i = 0; i < n; i++) this.addGuard();
    const cams = Math.min(3, 1 + (this.threat >= 3 ? 1 + Math.floor((this.threat - 3) / 3) : 0));
    for (let i = 0; i < cams; i++) this.addCamera(i);
    if (this.allAnswered) this.openExit();
    this.floatText(`Floor ${this.floor + 1}`, "#ffd9a0", H / 2);
  }

  /** Every floor tile reachable from the entrance? */
  private connected() {
    const seen = new Set<number>([ENTRANCE.r * 100 + ENTRANCE.c]);
    const q: Cell[] = [ENTRANCE];
    for (let i = 0; i < q.length; i++) {
      const { c, r } = q[i];
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { c: c + dc, r: r + dr };
        if (!this.solid(n.c, n.r) && !seen.has(n.r * 100 + n.c)) {
          seen.add(n.r * 100 + n.c);
          q.push(n);
        }
      }
    }
    let floors = 0;
    for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) if (this.grid[r][c] === Tile.Floor) floors++;
    return seen.size === floors;
  }

  private randomFloor(minFromEntrance = 0, rows: readonly [number, number] = [1, GH - 2]): Cell {
    for (let i = 0; i < 400; i++) {
      const cell = { c: Phaser.Math.Between(1, GW - 2), r: Phaser.Math.Between(rows[0], rows[1]) };
      if (this.solid(cell.c, cell.r)) continue;
      if (Math.abs(cell.c - ENTRANCE.c) + Math.abs(cell.r - ENTRANCE.r) < minFromEntrance) continue;
      return cell;
    }
    return { c: GW - 3, r: 2 };
  }

  private addGuard() {
    const start = this.randomFloor(10);
    const route = [start, this.randomFloor(6), this.randomFloor(6), this.randomFloor(6)];
    const img = this.add.image(cx(start.c), cy(start.r), "dh-guard").setDepth(18);
    const cone = this.add.graphics().setDepth(5);
    const icon = this.add.text(0, 0, "", { fontFamily: "monospace", fontSize: "14px", fontStyle: "bold", color: "#ff4d6d" }).setOrigin(0.5).setDepth(40).setResolution(3);
    this.guards.push({ img, cone, icon, route, leg: 1, path: [], state: "patrol", facing: 0, target: null, lastSeenAt: 0, until: 0, repathAt: 0 });
  }

  private addCamera(i: number) {
    /* on the top or bottom wall, looking into the room */
    const top = i % 2 === 0;
    const c = Phaser.Math.Between(4, GW - 5);
    const x = cx(c);
    const y = top ? T + 4 : H - T - 4;
    const base = top ? Math.PI / 2 : -Math.PI / 2;
    const img = this.add.image(x, y, "dh-camera").setDepth(19).setRotation(base);
    const cone = this.add.graphics().setDepth(5);
    this.cameras_.push({ img, cone, x, y, base, t: Math.random() * 6, alarmed: false });
  }

  /* ───────────────────────────── sight ───────────────────────────── */

  private rayLength(x: number, y: number, a: number, max: number) {
    for (let d = 6; d < max; d += 5) if (this.solidAt(x + Math.cos(a) * d, y + Math.sin(a) * d)) return d;
    return max;
  }

  private sees(x: number, y: number, facing: number, range: number) {
    if (this.hidden) return false;
    const dx = this.player.x - x;
    const dy = this.player.y - y;
    const d = Math.hypot(dx, dy);
    if (d > range) return false;
    if (Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - facing)) > HALF_CONE) return d < 20;
    return this.rayLength(x, y, Math.atan2(dy, dx), d) >= d - 4;
  }

  private drawCone(g: Phaser.GameObjects.Graphics, x: number, y: number, facing: number, range: number, color: number, alpha: number) {
    g.clear();
    const pts: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(x, y)];
    for (let i = 0; i <= 10; i++) {
      const a = facing - HALF_CONE + (i / 10) * HALF_CONE * 2;
      const len = this.rayLength(x, y, a, range);
      pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * len, y + Math.sin(a) * len));
    }
    g.fillStyle(color, alpha).fillPoints(pts, true);
  }

  private get coneRange() {
    return 105 + this.threat * 9;
  }

  /* ─────────────────────────── paths ─────────────────────────── */

  private pathTo(fx: number, fy: number, tx: number, ty: number) {
    const from = { c: Math.floor(fx / T), r: Math.floor(fy / T) };
    const to = { c: Math.floor(tx / T), r: Math.floor(ty / T) };
    const key = (c: Cell) => c.r * 100 + c.c;
    const prev = new Map<number, number>([[key(from), -1]]);
    const q: Cell[] = [from];
    for (let i = 0; i < q.length; i++) {
      const cur = q[i];
      if (cur.c === to.c && cur.r === to.r) break;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { c: cur.c + dc, r: cur.r + dr };
        if (!this.solid(n.c, n.r) && !prev.has(key(n))) {
          prev.set(key(n), key(cur));
          q.push(n);
        }
      }
    }
    if (!prev.has(key(to))) return [];
    const out: { x: number; y: number }[] = [];
    for (let k = key(to); k !== -1; k = prev.get(k)!) out.unshift({ x: cx(k % 100), y: cy(Math.floor(k / 100)) });
    return out.slice(1);
  }

  /* ─────────────────────────── answering ─────────────────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearDrives();
    const used: Cell[] = [];
    const pc = { c: Math.floor(this.player.x / T), r: Math.floor(this.player.y / T) };
    for (const ch of q.choices) {
      let cell = this.randomFloor(0, DRIVE_ROWS);
      for (let i = 0; i < 200; i++) {
        const far = used.every((u) => Math.abs(u.c - cell.c) + Math.abs(u.r - cell.r) >= 5);
        const away = Math.abs(cell.c - pc.c) + Math.abs(cell.r - pc.r) >= 3;
        const free = !this.closets.some((cl) => cl.c === cell.c && cl.r === cell.r);
        if (far && away && free) break;
        cell = this.randomFloor(0, DRIVE_ROWS);
      }
      used.push(cell);
      const img = this.add.image(cx(cell.c), cy(cell.r), "dh-drive").setDepth(8).setScale(0);
      const label = this.add
        .text(cx(cell.c), cy(cell.r), ch.letter, { fontFamily: "monospace", fontSize: "13px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(9)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: img, scale: 1, duration: 260, ease: "Back.easeOut" });
      this.tweens.add({ targets: label, alpha: 1, duration: 200, delay: 120 });
      this.drives.push({ choiceId: ch.id, letter: ch.letter, cell, img, label, alive: true });
    }
    this.termImg.setAlpha(0.35);
    this.tweens.killTweensOf(this.termImg);
    this.floatText("Hacked! Pull the right drive", "#7fe4ff", this.player.y - 26);
    this.hud();
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.drives.find((d) => d.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 24);
      /* the reward: an EMP. Guards and cameras go dark for a moment. */
      this.empUntil = this.time.now + 6000;
      for (const g of this.guards) {
        g.state = "search";
        g.until = this.time.now + 6000;
        g.icon.setText("zz").setColor("#7fe4ff");
      }
      this.cameras.main.flash(200, 0, 120, 200);
      this.floatText("EMP! Guards and cameras are down for 6 s", "#00f5a0", this.player.y - 26);
      for (const d of this.drives) this.popDrive(d, d === picked ? HEX.signal : HEX.wire);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 16);
      this.popDrive(picked, HEX.alert);
    }
    /* the alarm: every guard rushes to where you are */
    this.cameras.main.flash(250, 120, 0, 20);
    this.sfx("alarm");
    for (const g of this.guards) this.alert(g, { x: this.player.x, y: this.player.y }, "investigate");
    this.floatText(r.final ? "Alarm! (out of tries)" : "Alarm! Wrong drive. Hide!", "#ff8aa0", this.player.y - 26);
    if (r.final) {
      for (const d of this.drives) {
        if (!d.alive) continue;
        if (r.revealIds.includes(d.choiceId)) {
          d.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [d.img, d.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popDrive(d, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearDrives();
    this.hud();
  }

  private popDrive(d: Drive, tint: number) {
    if (!d.alive) return;
    d.alive = false;
    burst(this, d.img.x, d.img.y, tint, 8);
    this.tweens.add({ targets: [d.img, d.label], alpha: 0, scale: 1.5, duration: 260, onComplete: () => { d.img.destroy(); d.label.destroy(); } });
  }

  private clearDrives() {
    for (const d of this.drives) {
      this.tweens.killTweensOf([d.img, d.label]);
      d.img.destroy();
      d.label.destroy();
    }
    this.drives = [];
  }

  protected onMarkDone(_anchor: string, _correct: boolean, animate: boolean) {
    if (!animate) return; // replay on resume
    this.askedAt = -99999;
    this.hud();
  }

  private openExit() {
    if (this.exitOpen) return;
    this.exitOpen = true;
    this.exitImg.setTint(0x00f5a0);
    this.tweens.add({ targets: this.exitImg, alpha: 0.5, duration: 400, yoyo: true, repeat: -1 });
  }

  /** Last question answered: the exit opens; walking out ends the run. */
  protected onAllAnswered() {
    this.openExit();
    this.floatText("All hacked! Get to the exit", "#00f5a0", H / 2);
    this.hud();
  }

  protected onThreatUp(level: number) {
    if (level < 2 || this.finished) return;
    const what: Record<number, string> = { 2: "another guard next floor", 3: "another camera next floor", 5: "guards check closets" };
    this.floatText(`Threat ${level}${what[level] ? `: ${what[level]}` : ""}`, "#ffb84d", H - 40);
    this.hud();
  }

  private floatText(msg: string, color: string, y: number) {
    const t = this.add
      .text(W / 2, Math.max(140, y), msg, { fontFamily: "monospace", fontSize: "12px", color, fontStyle: "bold", backgroundColor: "#04060bcc", padding: { x: 4, y: 2 } })
      .setOrigin(0.5)
      .setDepth(70)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 24, alpha: 0, delay: 600, duration: 1300, onComplete: () => t.destroy() });
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(_time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    if (!this.ready || !this.inputOn || this.finished) return;
    const now = this.time.now;

    /* move: sneak with Shift or a gentle joystick push */
    const mv = this.moveVector();
    const mag = Math.hypot(mv.x, mv.y);
    const touchGentle = Math.hypot(this.bridge.input.x, this.bridge.input.y) > 0 && mag < 0.6;
    this.sneaking = this.keyShift.isDown || touchGentle;
    const speed = this.speedFor(this.sneaking ? SNEAK : RUN);
    if (mag > 0.05) this.moveWithWalls((mv.x / mag) * speed * dt, (mv.y / mag) * speed * dt);
    if (mag > 0.05) this.facing = Math.atan2(mv.y, mv.x);
    this.player.setRotation(this.facing);

    const pc = { c: Math.floor(this.player.x / T), r: Math.floor(this.player.y / T) };
    const wasHidden = this.hidden;
    this.hidden = this.closets.some((c) => c.c === pc.c && c.r === pc.r);
    this.player.setAlpha(this.hidden ? 0.35 : now < this.invulnUntil ? (Math.floor(now / 100) % 2 ? 0.4 : 1) : 1);
    if (wasHidden !== this.hidden) this.hud();

    /* noise: moving normally is heard nearby (sneaking is silent) */
    if (mag > 0.05 && !this.sneaking && !this.hidden && now >= this.noiseAt) {
      this.noiseAt = now + 500;
      const radius = 70 + this.threat * 4;
      const ring = this.add.circle(this.player.x, this.player.y, 8).setStrokeStyle(1, 0xffd166, 0.5).setDepth(4);
      this.tweens.add({ targets: ring, radius, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
      for (const g of this.guards) {
        if (g.state === "patrol" && Phaser.Math.Distance.Between(g.img.x, g.img.y, this.player.x, this.player.y) < radius) {
          this.alert(g, { x: this.player.x, y: this.player.y }, "investigate");
        }
      }
    }

    this.updateGuards(dt, now);
    this.updateCameras(dt, now);
    this.interactions();
    this.hudSoon(now);
  }

  private lastHud = 0;
  private hudSoon(now: number) {
    if (now - this.lastHud > 500) {
      this.lastHud = now;
      this.hud();
    }
  }

  /** Slide along walls and racks (a 7 px body). */
  private moveWithWalls(dx: number, dy: number) {
    const r = 7;
    const blocked = (x: number, y: number) =>
      this.solidAt(x - r, y - r) || this.solidAt(x + r, y - r) || this.solidAt(x - r, y + r) || this.solidAt(x + r, y + r);
    if (!blocked(this.player.x + dx, this.player.y)) this.player.x += dx;
    if (!blocked(this.player.x, this.player.y + dy)) this.player.y += dy;
  }

  private interactions() {
    const press = this.interactPressed();
    const near = (c: Cell, d: number) => Phaser.Math.Distance.Between(this.player.x, this.player.y, cx(c.c), cy(c.r)) < d;

    /* drive bays: stand on one and press E */
    if (this.drives.length) {
      const under = this.drives.find((d) => d.alive && near(d.cell, 14));
      if (under && this.worldQuestion && !this.answerPending) {
        this.prompt.setText(`${this.cfg.touch ? "Tap Interact" : "E"}: pull drive ${under.letter}`).setPosition(under.img.x, under.img.y - 20).setVisible(true);
        if (press && this.pickAnswer(under.choiceId)) {
          under.img.setTint(0xffffff);
          this.tweens.add({ targets: under.img, scale: 1.25, duration: 110, yoyo: true });
        }
      } else this.prompt.setVisible(false);
      return;
    }

    /* gold drives: walk over to grab */
    for (const l of this.loot) {
      if (!l.img.visible || !near(l.cell, 14)) continue;
      l.img.setVisible(false);
      this.lootTaken += 1;
      this.sfx("eat");
      burst(this, l.img.x, l.img.y, 0xffd166, 10);
      if (this.lootTaken >= 3) {
        this.openExit();
        this.floatText("All drives! The exit is open", "#00f5a0", this.player.y - 26);
      }
      this.hud();
    }

    /* the terminal: blinks while a question is due */
    const due = this.dueAnchor;
    if (due && !this.tweens.isTweening(this.termImg)) {
      this.termImg.setAlpha(1);
      this.tweens.add({ targets: this.termImg, alpha: 0.4, duration: 300, yoyo: true, repeat: -1 });
    }
    if (due && near(this.terminal, T * 1.3)) {
      this.prompt.setText(this.cfg.touch ? "Tap Interact to hack" : "E: hack the terminal").setPosition(cx(this.terminal.c), cy(this.terminal.r) + 22).setVisible(true);
      if (press && this.time.now - this.askedAt > 1500) {
        this.askedAt = this.time.now;
        this.requestQuestion(due);
      }
      return;
    }
    this.prompt.setVisible(false);

    /* the exit: on to the next floor (or out, once everything is answered) */
    if (this.exitOpen && near(EXIT, 16)) {
      if (this.allAnswered) {
        this.finished = true;
        this.floatText("HEIST COMPLETE!", "#00f5a0", H / 2);
        for (const g of this.guards) g.cone.clear();
        this.reachGoal();
        return;
      }
      this.floor += 1;
      this.sfx("power");
      this.exitOpen = false;
      this.buildFloor();
      this.invulnUntil = this.time.now + 1500;
      this.hud();
    }
  }

  /* ───────────────────────────── guards ───────────────────────────── */

  private alert(g: Guard, at: { x: number; y: number }, state: "chase" | "investigate") {
    if (g.state === "chase" && state === "investigate") return;
    g.state = state;
    g.target = { ...at };
    g.path = this.pathTo(g.img.x, g.img.y, at.x, at.y);
    g.repathAt = this.time.now + 300;
    g.icon.setText(state === "chase" ? "!" : "?").setColor(state === "chase" ? "#ff4d6d" : "#ffd166");
  }

  private updateGuards(dt: number, now: number) {
    const th = this.threat;
    const range = this.coneRange;
    const patrolSp = this.speedFor(42 + th * 3);
    const chaseSp = Math.min(this.speedFor(RUN) * 0.88, this.speedFor(85 + th * 4));
    const emp = now < this.empUntil;
    for (const g of this.guards) {
      if (emp) {
        /* knocked out by the EMP: no sight, no moving */
        g.cone.clear();
        g.icon.setPosition(g.img.x, g.img.y - 18);
        continue;
      }
      /* see you? */
      const sees = now >= this.invulnUntil && this.sees(g.img.x, g.img.y, g.facing, range);
      if (sees) {
        if (g.state !== "chase") {
          this.alert(g, { x: this.player.x, y: this.player.y }, "chase");
          this.sfx("spotted");
          this.floatText("Spotted!", "#ff4d6d", g.img.y - 24);
        }
        g.lastSeenAt = now;
        g.target = { x: this.player.x, y: this.player.y };
      }

      if (g.state === "chase") {
        if (now - g.lastSeenAt > 2500) {
          g.state = "search";
          g.until = now + 2200;
          g.icon.setText("?").setColor("#ffd166");
        } else if (now >= g.repathAt && g.target) {
          g.repathAt = now + 300;
          g.path = this.pathTo(g.img.x, g.img.y, g.target.x, g.target.y);
        }
      }
      if (g.state === "search") {
        g.facing += dt * 2.6;
        /* threat 5+: they check a closet you're in if they're right by it */
        if (this.hidden && th >= 5 && Phaser.Math.Distance.Between(g.img.x, g.img.y, this.player.x, this.player.y) < T * 1.6) {
          this.hidden = false;
          this.alert(g, { x: this.player.x, y: this.player.y }, "chase");
          this.floatText("Found you in the closet!", "#ff4d6d", g.img.y - 24);
        } else if (now >= g.until) {
          g.state = "patrol";
          g.icon.setText("");
          const goal = g.route[g.leg];
          g.path = this.pathTo(g.img.x, g.img.y, cx(goal.c), cy(goal.r));
        }
      }
      if (g.state === "patrol" && !g.path.length) {
        g.leg = (g.leg + 1) % g.route.length;
        const goal = g.route[g.leg];
        g.path = this.pathTo(g.img.x, g.img.y, cx(goal.c), cy(goal.r));
      }
      if (g.state === "investigate" && !g.path.length) {
        g.state = "search";
        g.until = now + 2000;
      }

      /* walk the path */
      const step = g.path[0];
      if (step && g.state !== "search") {
        const sp = (g.state === "chase" ? chaseSp : g.state === "investigate" ? patrolSp * 1.5 : patrolSp) * dt;
        const d = Phaser.Math.Distance.Between(g.img.x, g.img.y, step.x, step.y);
        const want = Math.atan2(step.y - g.img.y, step.x - g.img.x);
        g.facing = Phaser.Math.Angle.RotateTo(g.facing, want, dt * 8);
        if (d <= sp) {
          g.img.setPosition(step.x, step.y);
          g.path.shift();
        } else {
          g.img.x += ((step.x - g.img.x) / d) * sp;
          g.img.y += ((step.y - g.img.y) / d) * sp;
        }
        /* chasing and it reached the last place it saw you: keep after you if still in sight */
        if (g.state === "chase" && !g.path.length && sees) g.path = this.pathTo(g.img.x, g.img.y, this.player.x, this.player.y);
      }
      g.img.setRotation(g.facing);
      g.icon.setPosition(g.img.x, g.img.y - 18);
      const color = g.state === "chase" ? 0xff4d6d : g.state === "patrol" ? 0xffd166 : 0xffa04d;
      this.drawCone(g.cone, g.img.x, g.img.y, g.facing, range, color, g.state === "chase" ? 0.24 : 0.15);

      /* caught */
      if (now >= this.invulnUntil && !this.hidden && Phaser.Math.Distance.Between(g.img.x, g.img.y, this.player.x, this.player.y) < 16) this.caught(now);
    }
  }

  private updateCameras(dt: number, now: number) {
    const range = 120 + this.threat * 8;
    const emp = now < this.empUntil;
    for (const cam of this.cameras_) {
      if (emp) {
        cam.cone.clear();
        continue;
      }
      cam.t += dt;
      const facing = cam.base + Math.sin(cam.t * 0.8) * 0.9;
      cam.img.setRotation(facing);
      const sees = now >= this.invulnUntil && this.sees(cam.x, cam.y, facing, range);
      this.drawCone(cam.cone, cam.x, cam.y, facing, range, sees ? 0xff4d6d : 0x7fe4ff, sees ? 0.25 : 0.1);
      cam.img.setTint(sees ? 0xff4d6d : 0xffffff);
      if (sees) {
        /* the camera calls every guard to where it saw you */
        if (!cam.alarmed) {
          cam.alarmed = true;
          this.sfx("alarm");
          this.floatText("Camera spotted you! Guards incoming", "#ff4d6d", cam.y + (cam.base > 0 ? 40 : -40));
        }
        for (const g of this.guards) this.alert(g, { x: this.player.x, y: this.player.y }, "investigate");
      } else cam.alarmed = false;
    }
  }

  private caught(now: number) {
    this.invulnUntil = now + 2200;
    this.loseLife("caught");
    this.cameras.main.shake(180, 0.008);
    burst(this, this.player.x, this.player.y, HEX.alert, 16);
    this.floatText(this.hasLives ? "Caught! −1 heart. Back to the entrance." : "Caught! Back to the entrance.", "#ff8aa0", this.player.y - 26);
    this.player.setPosition(cx(ENTRANCE.c), cy(ENTRANCE.r));
    for (const g of this.guards) {
      g.state = "patrol";
      g.icon.setText("");
      const goal = g.route[g.leg];
      g.path = this.pathTo(g.img.x, g.img.y, cx(goal.c), cy(goal.r));
    }
  }
}
