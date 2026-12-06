import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX, promptText } from "../../core/art";
import { T } from "../textures";

/* ══════════════════════════════════════════════════════════════
   DOOR CHALLENGE: CORRIDOR

   Rooms in a row, left to right, each one a different challenge.
   Grab the room's keycard to unlock its door, then get through:
     · laser gates that switch on and off,
     · a turret firing bolts across the room,
     · patrol drones (they chase you from threat 4),
     · crushers sliding up and down,
     · a dark room you cross by your own light,
   and from threat 5 two challenges in one room. A hit sends you back
   to the room's entrance (a heart in arcade runs, never points).

   Questions don't block the doors. Every minute or so of play (the
   pacing setting) a ? console appears in the room you're in: press E
   at it when you're ready (it opens by itself after ~20 s). Lettered
   pads light up on the floor; stand on the right one and press E
   (walking over a pad never picks it). Everything holds still while
   pads are out. A right answer opens the room's door and gives a
   short shield. The pick goes to the server. After the last question:
   a 20-second dash, then the run ends.
   ══════════════════════════════════════════════════════════════ */

const ROOMS = 60;
const ROOM_W = 10 * T; // room width including its right-hand wall
const FLOOR_TOP = T;
const FLOOR_H = 6 * T;
const GAP_TOP = FLOOR_TOP + 2 * T; // door opening: 2 tiles, centred
const GAP_H = 2 * T;
const WALK = 140;
const PAD_HIT = 13;
const CHALLENGES = ["lasers", "turret", "drones", "crushers", "dark"] as const;
type Challenge = (typeof CHALLENGES)[number];

type Pad = { choiceId: number; letter: string; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };
type Drone = { img: Phaser.GameObjects.Image; room: number; t: number; baseX: number; phase: number };
type Laser = { room: number; x: number; beam: Phaser.GameObjects.Rectangle; offset: number };
type Turret = { room: number; x: number; top: boolean; img: Phaser.GameObjects.Image; fireAt: number };
type Bolt = { img: Phaser.GameObjects.Image; vy: number };
type Crusher = { room: number; img: Phaser.GameObjects.Image; t: number; speed: number };
type Room = {
  i: number;
  kinds: Challenge[];
  key: Phaser.GameObjects.Image | null;
  hasKey: boolean;
  door: { sprite: Phaser.GameObjects.Image; block: Phaser.GameObjects.Zone; open: boolean } | null;
  dark: { cover: Phaser.GameObjects.Rectangle } | null;
};

const roomLeft = (i: number) => i * ROOM_W;

export class CorridorScene extends BaseAssessmentScene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private prompt!: Phaser.GameObjects.Text;
  private facing: "down" | "up" | "left" | "right" = "right";
  private worldW = ROOMS * ROOM_W;
  private worldH = FLOOR_TOP * 2 + FLOOR_H;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private rooms: Room[] = [];
  private built = 0; // rooms whose challenges exist
  private safeUntil = 0;
  private shieldUntil = 0;
  private pads: Pad[] = [];
  private drones: Drone[] = [];
  private lasers: Laser[] = [];
  private turrets: Turret[] = [];
  private bolts: Bolt[] = [];
  private crushers: Crusher[] = [];
  private console_: { img: Phaser.GameObjects.Image; room: number; anchor: string; askedAt: number } | null = null;
  private light!: Phaser.GameObjects.Graphics;
  private hudAt = 0;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("dc-corridor", bridge, cfg);
  }

  create() {
    this.timed = true;

    /* ── floor + outer walls ── */
    this.add.tileSprite(0, FLOOR_TOP, this.worldW, FLOOR_H, "dc-floor").setOrigin(0);
    this.add.tileSprite(0, 0, this.worldW, T, "dc-wall").setOrigin(0);
    this.add.tileSprite(0, FLOOR_TOP + FLOOR_H, this.worldW, T, "dc-wall").setOrigin(0);
    this.physics.world.setBounds(0, FLOOR_TOP, this.worldW, FLOOR_H);
    this.solids = this.physics.add.staticGroup();
    const wallBlock = (x: number, y: number, h: number) => {
      if (h <= 0) return;
      this.add.tileSprite(x, y, T, h, "dc-wall").setOrigin(0);
      this.solids.add(this.add.zone(x + T / 2, y + h / 2, T, h));
    };

    /* ── partitions with locked doors ── */
    for (let i = 0; i < ROOMS; i++) {
      const room: Room = { i, kinds: [], key: null, hasKey: false, door: null, dark: null };
      if (i < ROOMS - 1) {
        const x = roomLeft(i + 1) - T;
        wallBlock(x, FLOOR_TOP, GAP_TOP - FLOOR_TOP);
        wallBlock(x, GAP_TOP + GAP_H, FLOOR_TOP + FLOOR_H - (GAP_TOP + GAP_H));
        const sprite = this.add.image(x, GAP_TOP, "dc-door").setOrigin(0).setDepth(5);
        const block = this.add.zone(x + T / 2, GAP_TOP + GAP_H / 2, T, GAP_H);
        this.solids.add(block);
        this.add.text(x + T / 2, 8, String(i + 1), { fontFamily: "monospace", fontSize: "12px", color: "#8fa7c4" }).setOrigin(0.5, 0).setResolution(3);
        room.door = { sprite, block, open: false };
      }
      this.rooms.push(room);
    }

    /* ── player ── */
    this.player = this.physics.add.sprite(T * 1.5, FLOOR_TOP + FLOOR_H / 2, "dc-hero", "right-0").setDepth(10);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8).setOffset(4, 19);
    body.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.solids);
    this.light = this.add.graphics().setDepth(30);

    /* ── camera ── */
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.worldW, this.worldH);
    cam.startFollow(this.player, true, 0.12, 0.12);
    cam.setRoundPixels(true);
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.prompt = promptText(this);
    this.connect();
    this.buildAhead();
    this.updateHud();
  }

  /* Show the whole corridor height plus a little; never smaller than 1×. */
  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(this.scale.height / this.worldH, 1, 4));
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  /** The room the player is in. */
  private get room() {
    return Math.min(ROOMS - 1, Math.floor(this.player.x / ROOM_W));
  }

  /* ─────────────────────────── rooms ─────────────────────────── */

  /** Build challenges for the next couple of rooms (so the threat at the time sets them). */
  private buildAhead() {
    while (this.built <= Math.min(ROOMS - 1, this.room + 2)) {
      this.buildRoom(this.rooms[this.built]);
      this.built += 1;
    }
  }

  private buildRoom(room: Room) {
    const i = room.i;
    const left = roomLeft(i);
    const th = this.threat;
    if (i > 0) {
      const first = CHALLENGES[(i - 1 + Math.floor(Math.random() * 2)) % CHALLENGES.length];
      room.kinds = [first];
      if (th >= 5 || (this.difficulty === "hard" && i % 3 === 0)) {
        const second = CHALLENGES.filter((c) => c !== first && c !== "dark")[Phaser.Math.Between(0, 3)];
        room.kinds.push(second);
      }
    }
    for (const kind of room.kinds) {
      if (kind === "lasers") {
        const n = Math.min(4, 2 + Math.floor(th / 3));
        for (let k = 0; k < n; k++) {
          const x = left + T * 2.5 + (k + 0.5) * ((ROOM_W - T * 4) / n);
          const beam = this.add.rectangle(x, FLOOR_TOP + FLOOR_H / 2, 4, FLOOR_H, 0xff4d6d, 0).setDepth(7);
          this.lasers.push({ room: i, x, beam, offset: k * 700 + Math.random() * 500 });
        }
      } else if (kind === "turret") {
        const n = th >= 3 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const top = k % 2 === 0;
          const x = left + T * (3 + k * 3.5) + Phaser.Math.Between(0, T);
          const img = this.add.image(x, top ? FLOOR_TOP + 6 : FLOOR_TOP + FLOOR_H - 6, "dc-turret").setDepth(8).setFlipY(!top);
          this.turrets.push({ room: i, x, top, img, fireAt: this.time.now + 1200 + k * 600 });
        }
      } else if (kind === "drones") {
        const n = Math.min(3, (this.difficulty === "hard" ? 2 : 1) + Math.floor(th / 4));
        for (let k = 0; k < n; k++) this.addDrone(i, (k - (n - 1) / 2) * T * 2.2);
      } else if (kind === "crushers") {
        const n = Math.min(3, 2 + Math.floor(th / 4));
        for (let k = 0; k < n; k++) {
          const x = left + T * 2.5 + (k + 0.5) * ((ROOM_W - T * 4) / n);
          const img = this.add.image(x, FLOOR_TOP + 20, "dc-crusher").setDepth(7);
          this.crushers.push({ room: i, img, t: k * 1.3, speed: 1.4 + th * 0.12 });
        }
      } else if (kind === "dark") {
        room.dark = { cover: this.add.rectangle(left, FLOOR_TOP, ROOM_W - T, FLOOR_H, 0x000000, 0.92).setOrigin(0).setDepth(25) };
        this.addDrone(i, 0);
      }
    }
    /* the keycard: on the far side from the door, top or bottom corner */
    if (room.door) {
      const kx = left + (room.kinds.length ? T * Phaser.Math.Between(2, 6) : T * 6);
      const ky = Math.random() < 0.5 ? FLOOR_TOP + T * 0.8 : FLOOR_TOP + FLOOR_H - T * 0.8;
      room.key = this.add.image(kx, ky, "dc-key").setDepth(9);
      this.tweens.add({ targets: room.key, angle: { from: -10, to: 10 }, duration: 500, yoyo: true, repeat: -1 });
    }
    if (room.kinds.length) {
      const names: Record<Challenge, string> = { lasers: "laser gates", turret: "turret", drones: "drones", crushers: "crushers", dark: "dark room" };
      this.add
        .text(left + ROOM_W / 2 - T / 2, FLOOR_TOP + FLOOR_H + 8, room.kinds.map((k) => names[k]).join(" + "), { fontFamily: "monospace", fontSize: "10px", color: "#8fa7c4" })
        .setOrigin(0.5, 0)
        .setResolution(3)
        .setDepth(26);
    }
  }

  private addDrone(room: number, dx = 0) {
    const baseX = roomLeft(room) + ROOM_W / 2 - T / 2 + dx;
    const img = this.add.image(baseX, FLOOR_TOP + FLOOR_H / 2, "dc-drone").setDepth(8);
    this.drones.push({ img, room, t: 0, baseX, phase: Math.random() * 6 });
  }

  private openDoor(room: Room, why: "key" | "answer") {
    if (!room.door || room.door.open) return;
    room.door.open = true;
    room.door.sprite.setTexture("dc-door-ok");
    room.door.block.destroy();
    burst(this, roomLeft(room.i + 1) - T / 2, GAP_TOP + GAP_H / 2, HEX.signal, 18);
    this.sfx("power");
    this.setStatus(why === "key" ? "Keycard! The door is open." : "Correct! The door is open, and you have a short shield.");
    this.hudAt = this.time.now + 1500;
  }

  protected onThreatUp(level: number) {
    if (level >= 2) {
      this.setStatus(level === 3 ? "Threat 3: more lasers and turrets ahead" : level === 4 ? "Threat 4: drones now chase you" : level === 5 ? "Threat 5: two challenges per room" : `Threat level ${level}`);
      this.hudAt = this.time.now + 1800;
    }
  }

  protected onAllAnswered() {
    this.setStatus("All answered! 20 more seconds: get as far as you can");
    this.hudAt = this.time.now + 2500;
  }

  /* ─────────────────────────── hazards ─────────────────────────── */

  private updateHazards(dt: number) {
    const th = this.threat;
    const calm = this.pads.length > 0 || Boolean(this.worldQuestion);
    const now = this.time.now;
    const here = this.room;
    const px = this.player.x;
    const py = this.player.y + 6;
    const near = (r: number) => Math.abs(r - here) <= 1;
    for (const d of this.drones) {
      if (calm || !near(d.room)) continue;
      d.t += dt;
      const bob = (this.difficulty === "hard" ? 2.4 : 1.7) * (1 + th * 0.06);
      const left = roomLeft(d.room) + T;
      const right = roomLeft(d.room) + ROOM_W - T * 2;
      if (th >= 4 && d.room === here) {
        const sp = Math.min(WALK * 0.8, 45 + th * 7) * dt;
        const a = Math.atan2(py - d.img.y, px - d.img.x);
        d.img.x = Phaser.Math.Clamp(d.img.x + Math.cos(a) * sp, left, right);
        d.img.y = Phaser.Math.Clamp(d.img.y + Math.sin(a) * sp, FLOOR_TOP + 14, FLOOR_TOP + FLOOR_H - 14);
      } else {
        const ty = FLOOR_TOP + 16 + (FLOOR_H - 32) * (0.5 + 0.5 * Math.sin(d.t * bob + d.phase));
        const tx = Phaser.Math.Clamp(d.baseX + Math.sin(d.t * 0.8 + d.phase) * T * 1.5, left, right);
        d.img.x += (tx - d.img.x) * Math.min(1, dt * 4);
        d.img.y += (ty - d.img.y) * Math.min(1, dt * 4);
      }
      if (Math.abs(d.img.x - px) < 14 && Math.abs(d.img.y - py) < 14) this.hit("drone");
    }
    const cycle = Math.max(2000, 3400 - th * 120);
    for (const l of this.lasers) {
      if (!near(l.room)) continue;
      const p = (now + l.offset) % cycle;
      const on = !calm && p < 1300;
      const warn = !calm && p > cycle - 450;
      l.beam.setFillStyle(0xff4d6d, on ? 0.9 : warn ? (Math.floor(now / 80) % 2 ? 0.35 : 0.1) : 0.06).setSize(on ? 6 : 2, FLOOR_H);
      if (on && Math.abs(px - l.x) < 8) this.hit("laser");
    }
    for (const tu of this.turrets) {
      if (calm || tu.room !== here || now < tu.fireAt) continue;
      tu.fireAt = now + Math.max(700, 1600 - th * 90);
      const img = this.add.image(tu.x, tu.top ? FLOOR_TOP + 16 : FLOOR_TOP + FLOOR_H - 16, "dc-bolt").setDepth(9);
      this.bolts.push({ img, vy: (tu.top ? 1 : -1) * (170 + th * 12) });
      tu.img.setTint(0xff8aa0);
      this.time.delayedCall(120, () => tu.img.clearTint());
    }
    for (const b of this.bolts) {
      if (calm) break;
      b.img.y += b.vy * dt;
      if (Math.abs(b.img.x - px) < 10 && Math.abs(b.img.y - py) < 14) {
        b.img.setData("dead", true);
        this.hit("bolt");
      } else if (b.img.y < FLOOR_TOP || b.img.y > FLOOR_TOP + FLOOR_H) b.img.setData("dead", true);
    }
    this.bolts = this.bolts.filter((b) => (b.img.getData("dead") ? (b.img.destroy(), false) : true));
    for (const c of this.crushers) {
      if (calm || !near(c.room)) continue;
      c.t += dt * c.speed;
      /* slam down fast, rise slowly */
      const ph = c.t % 3;
      const k = ph < 0.6 ? ph / 0.6 : ph < 1.2 ? 1 : ph < 3 ? 1 - (ph - 1.2) / 1.8 : 0;
      c.img.y = FLOOR_TOP + 20 + k * (FLOOR_H - 40);
      if (Math.abs(c.img.x - px) < 18 && Math.abs(c.img.y - py) < 24) this.hit("crusher");
    }
    /* darkness: only a circle of light around you */
    this.light.clear();
    const room = this.rooms[here];
    for (const r of this.rooms) if (r.dark) r.dark.cover.setVisible(!(calm && r.i === here));
    if (room?.dark && !calm) {
      room.dark.cover.setVisible(false);
      const left = roomLeft(here);
      this.light.fillStyle(0x000000, 0.92);
      const R = 54;
      /* draw the dark room as strips around a hole at the player */
      this.light.fillRect(left, FLOOR_TOP, ROOM_W - T, Math.max(0, py - R - FLOOR_TOP));
      this.light.fillRect(left, py + R, ROOM_W - T, Math.max(0, FLOOR_TOP + FLOOR_H - py - R));
      this.light.fillRect(left, py - R, Math.max(0, px - R - left), R * 2);
      this.light.fillRect(px + R, py - R, Math.max(0, left + ROOM_W - T - px - R), R * 2);
    }
  }

  private hit(kind: string) {
    if (!this.inputOn || this.time.now < this.safeUntil) return;
    if (this.time.now < this.shieldUntil) return;
    this.safeUntil = this.time.now + 1200;
    this.loseLife(kind);
    const room = this.room;
    burst(this, this.player.x, this.player.y, HEX.alert, 14);
    this.cameras.main.shake(160, 0.006);
    this.player.setPosition(roomLeft(room) + T * 1.2, FLOOR_TOP + FLOOR_H / 2);
    this.tweens.add({ targets: this.player, alpha: 0.3, duration: 120, yoyo: true, repeat: 4 });
    const what: Record<string, string> = { laser: "Laser! Wait for the gate to switch off.", bolt: "Hit by the turret! Time your crossing.", crusher: "Crushed! Pass when it rises.", drone: "Drone hit! Back to the room's entrance." };
    this.setStatus(what[kind] ?? "Hit! Back to the room's entrance.");
    this.hudAt = this.time.now + 1400;
  }

  /* ─────────────── questions: the ? console and answer pads ─────────────── */

  private showConsole(anchor: string) {
    const room = this.room;
    const x = roomLeft(room) + ROOM_W / 2 - T / 2;
    const img = this.add.image(x, FLOOR_TOP + FLOOR_H - T * 0.7, "dc-console").setDepth(9);
    this.tweens.add({ targets: img, alpha: 0.5, duration: 350, yoyo: true, repeat: -1 });
    this.console_ = { img, room, anchor, askedAt: -99999 };
    this.setStatus("A ? console appeared in this room: press E at it when you're ready");
    this.hudAt = this.time.now + 2000;
  }

  private clearConsole() {
    if (!this.console_) return;
    this.tweens.killTweensOf(this.console_.img);
    this.console_.img.destroy();
    this.console_ = null;
  }

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearConsole();
    this.clearPads();
    for (const b of this.bolts) b.img.destroy();
    this.bolts = [];
    const left = roomLeft(this.room);
    const cols = [left + T * 2, left + T * 4.5, left + T * 7];
    const rows = [FLOOR_TOP + T * 3, FLOOR_TOP + T * 4.9]; // the lower part of the room, clear of the question banner
    q.choices.forEach((c, i) => {
      const x = cols[i % 3];
      const y = rows[Math.floor(i / 3)] ?? rows[1];
      const img = this.add.image(x, y, "dc-pad").setDepth(27).setAlpha(0);
      const label = this.add
        .text(x, y, c.letter, { fontFamily: "monospace", fontSize: "14px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(28)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: [img, label], alpha: 1, duration: 220, delay: i * 70 });
      this.pads.push({ choiceId: c.id, letter: c.letter, img, label, alive: true });
    });
    this.setStatus("Stand on the right answer's pad and press E");
    this.hudAt = this.time.now + 3000;
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.pads.find((p) => p.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) {
        picked.img.setTint(0x00f5a0);
        burst(this, picked.img.x, picked.img.y, HEX.signal, 22);
      }
      for (const p of this.pads) if (p !== picked) this.popPad(p);
      const room = this.rooms[this.room];
      if (room) {
        room.key?.destroy();
        room.key = null;
        room.hasKey = true;
        this.openDoor(room, "answer");
      }
      this.shieldUntil = this.time.now + 5000;
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 16);
      this.popPad(picked);
    }
    this.cameras.main.shake(120, 0.005);
    if (r.final) {
      for (const p of this.pads) {
        if (!p.alive) continue;
        if (r.revealIds.includes(p.choiceId)) {
          p.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [p.img, p.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popPad(p);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearPads();
    this.updateHud();
  }

  protected onMarkDone(anchor: string, _correct: boolean, animate: boolean) {
    if (!animate) return;
    if (this.console_?.anchor === anchor) this.clearConsole();
    this.updateHud();
  }

  private popPad(p: Pad) {
    if (!p.alive) return;
    p.alive = false;
    this.tweens.add({ targets: [p.img, p.label], alpha: 0, scale: 0.4, duration: 240, onComplete: () => { p.img.destroy(); p.label.destroy(); } });
  }

  private clearPads() {
    for (const p of this.pads) {
      this.tweens.killTweensOf([p.img, p.label]);
      p.img.destroy();
      p.label.destroy();
    }
    this.pads = [];
  }

  private updateHud() {
    const n = this.questionOrder.length;
    const room = this.rooms[this.room];
    const key = room?.door ? (room.door.open ? "door open" : room.key ? "find the keycard" : "door open") : "the vault!";
    const auto = this.autoOpenIn;
    const q = this.worldQuestion
      ? "stand on the right pad, press E"
      : this.allAnswered
        ? "final dash!"
        : this.console_
          ? `? console in room ${this.console_.room + 1}${auto !== null ? ` (${auto}s)` : ""}`
          : `next question in ${this.secondsToQuestion}s`;
    this.setStatus(`Room ${this.room + 1} · ${key} · questions ${this.answeredCount}/${n} · ${q} · threat ${Math.floor(this.threat)}`);
    this.setProgress(n ? this.answeredCount / n : 1, "Questions");
  }

  /* ───────────────────────────── loop ───────────────────────────── */

  update(_time: number, delta: number) {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (!this.inputOn) {
      body.setVelocity(0, 0);
      this.player.anims.stop();
      return;
    }
    const now = this.time.now;
    if (this.ready) {
      this.buildAhead();
      this.updateHazards(Math.min(delta, 50) / 1000);
    }
    const v = this.moveVector();
    const speed = this.speedFor(WALK);
    body.setVelocity(v.x * speed, v.y * speed);
    this.player.setTint(now < this.shieldUntil ? 0x7fe4ff : 0xffffff);

    if (v.x !== 0 || v.y !== 0) {
      this.facing = Math.abs(v.x) > Math.abs(v.y) ? (v.x < 0 ? "left" : "right") : v.y < 0 ? "up" : "down";
      this.player.anims.play(`dc-hero-walk-${this.facing}`, true);
    } else {
      this.player.anims.stop();
      this.player.setFrame(`${this.facing}-0`);
    }

    const press = this.interactPressed();

    /* answer pads: stand on one and press E to pick it; walking over never picks */
    if (this.pads.length) {
      const under = this.pads.find(
        (p) => p.alive && Math.abs(this.player.x - p.img.x) < PAD_HIT && Math.abs(this.player.y + 10 - p.img.y) < PAD_HIT
      );
      for (const p of this.pads) if (p.alive && !p.img.isTinted) p.img.setScale(p === under ? 1.15 : 1);
      if (under && this.worldQuestion && !this.answerPending) {
        this.prompt.setText(`${this.cfg.touch ? "Tap Interact" : "Press E"} to choose ${under.letter}`).setPosition(under.img.x, under.img.y - 24).setVisible(true).setDepth(40);
        if (press && this.pickAnswer(under.choiceId)) {
          under.img.setTint(0xffffff);
          this.tweens.add({ targets: under.img, scale: 1.25, duration: 120, yoyo: true });
        }
      } else this.prompt.setVisible(false);
      return;
    }

    /* the keycard */
    const room = this.rooms[this.room];
    if (room?.key && Phaser.Math.Distance.Between(this.player.x, this.player.y + 6, room.key.x, room.key.y) < 18) {
      burst(this, room.key.x, room.key.y, 0xffd166, 12);
      room.key.destroy();
      room.key = null;
      room.hasKey = true;
      this.openDoor(room, "key");
    }

    /* a question is due: the ? console in this room */
    const due = this.dueAnchor;
    if (due && !this.console_ && this.ready) this.showConsole(due);
    const c = this.console_;
    if (c && Phaser.Math.Distance.Between(this.player.x, this.player.y + 6, c.img.x, c.img.y) < 30) {
      this.prompt.setText(this.cfg.touch ? "Tap Interact" : "Press E").setPosition(c.img.x, c.img.y - 26).setVisible(true).setDepth(40);
      if (press && now - c.askedAt > 2000) {
        c.askedAt = now;
        this.requestQuestion(c.anchor);
      }
    } else this.prompt.setVisible(false);
    /* the console follows you if you leave its room */
    if (c && c.room !== this.room && !this.worldQuestion) {
      this.clearConsole();
      this.showConsole(c.anchor);
    }

    if (now >= this.hudAt) {
      this.hudAt = now + 500;
      this.updateHud();
    }
  }
}
