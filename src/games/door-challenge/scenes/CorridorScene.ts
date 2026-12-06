import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX, marker, promptText, seededRng, setMarkerDone } from "../../core/art";
import { T } from "../textures";

/* ══════════════════════════════════════════════════════════════
   DOOR CHALLENGE: CORRIDOR

   Rooms in a row, left to right. The wall between two rooms has one
   sealed door carrying a question. Walk up to it and press E (or tap
   Interact): lettered pads light up on the floor of the room. Stand on
   the pad with the right answer and press E again (walking over a pad
   never picks it). The door opens either way once the
   question is over (green ✓ or amber ✗), so the run can always
   continue; the pick goes to the server, which grades it. Drones patrol the rooms
   and push you back to the room's entrance (a heart in arcade runs,
   never points). As the threat rises they sway, then chase you around
   their room (always slower than you), more join, and laser gates
   start switching on and off across rooms ahead. Everything holds
   still while answer pads are out.
   ══════════════════════════════════════════════════════════════ */

const ROOM_W = 8 * T; // room width including its right-hand wall
const FLOOR_TOP = T;
const FLOOR_H = 5 * T;
const GAP_TOP = FLOOR_TOP + 1.5 * T; // door opening: 2 tiles, centred
const GAP_H = 2 * T;
const REACH = 46;
const WALK = 135;

type Pad = { choiceId: number; letter: string; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; alive: boolean };
const PAD_HIT = 13;

type Drone = { img: Phaser.GameObjects.Image; room: number; t: number; baseX: number; phase: number };
type Laser = { room: number; x: number; beam: Phaser.GameObjects.Rectangle; offset: number };
type Door = {
  anchor: string;
  x: number; // left edge of the wall column
  sprite: Phaser.GameObjects.Image;
  block: Phaser.GameObjects.Zone;
  marker: Phaser.GameObjects.Text;
  done: boolean;
};

export class CorridorScene extends BaseAssessmentScene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private doors: Door[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private facing: "down" | "up" | "left" | "right" = "right";
  private worldW = 0;
  private worldH = FLOOR_TOP * 2 + FLOOR_H;
  private safeUntil = 0;
  private pads: Pad[] = [];
  private drones: Drone[] = [];
  private lasers: Laser[] = [];
  private rooms = 0;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("dc-corridor", bridge, cfg);
  }

  create() {
    /* Doors in anchor order: door-1, door-2, … */
    const slots = [...this.cfg.slots].sort(
      (a, b) => Number(a.anchor.split("-")[1]) - Number(b.anchor.split("-")[1])
    );
    const rooms = slots.length + 1;
    this.worldW = rooms * ROOM_W;
    const rng = seededRng(this.cfg.slots, "door-challenge");

    /* ── floor + outer walls ── */
    this.add.tileSprite(0, FLOOR_TOP, this.worldW, FLOOR_H, "dc-floor").setOrigin(0);
    this.add.tileSprite(0, 0, this.worldW, T, "dc-wall").setOrigin(0);
    this.add.tileSprite(0, FLOOR_TOP + FLOOR_H, this.worldW, T, "dc-wall").setOrigin(0);
    this.physics.world.setBounds(0, FLOOR_TOP, this.worldW, FLOOR_H);

    const solids = this.physics.add.staticGroup();
    const wallBlock = (x: number, y: number, h: number) => {
      if (h <= 0) return;
      this.add.tileSprite(x, y, T, h, "dc-wall").setOrigin(0);
      const z = this.add.zone(x + T / 2, y + h / 2, T, h);
      solids.add(z);
    };

    /* ── partitions with doors ── */
    slots.forEach((slot, i) => {
      const x = (i + 1) * ROOM_W - T;
      wallBlock(x, FLOOR_TOP, GAP_TOP - FLOOR_TOP);
      wallBlock(x, GAP_TOP + GAP_H, FLOOR_TOP + FLOOR_H - (GAP_TOP + GAP_H));
      const sprite = this.add.image(x, GAP_TOP, "dc-door").setOrigin(0).setDepth(5);
      const block = this.add.zone(x + T / 2, GAP_TOP + GAP_H / 2, T, GAP_H);
      solids.add(block);
      const m = marker(this, x + T / 2, GAP_TOP - 10);
      this.tweens.add({ targets: m, y: m.y - 4, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      /* Room number above the door, on the wall. */
      this.add
        .text(x + T / 2, 8, String(i + 1), { fontFamily: "monospace", fontSize: "12px", color: "#8fa7c4" })
        .setOrigin(0.5, 0)
        .setResolution(3);
      this.doors.push({ anchor: slot.anchor, x, sprite, block, marker: m, done: false });
    });

    /* ── the vault at the far end ── */
    this.add.image(this.worldW - T * 2.5, FLOOR_TOP + FLOOR_H / 2, "dc-vault").setDepth(4);
    const glow = this.add.image(this.worldW - T * 2.5, FLOOR_TOP + FLOOR_H / 2, "fx-glow").setScale(2.2).setTint(HEX.signal).setAlpha(0.35);
    this.tweens.add({ targets: glow, alpha: 0.12, duration: 1100, yoyo: true, repeat: -1 });

    /* ── player ── */
    this.player = this.physics.add.sprite(T * 1.5, FLOOR_TOP + FLOOR_H / 2, "dc-hero", "right-0").setDepth(10);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8).setOffset(4, 19);
    body.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, solids);

    /* ── drones: every other room on Easy/Medium, every room on Hard ── */
    this.rooms = rooms;
    for (let r = 1; r < rooms - 1; r++) {
      if (this.difficulty !== "hard" && r % 2 === (this.difficulty === "easy" ? 1 : 0)) continue;
      this.addDrone(r, rng.between(-T, T), rng.frac() * 6);
    }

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
    /* resuming at a high threat: its hazards are already there */
    for (let lv = 3; lv <= Math.floor(this.threat); lv++) this.addHazardsAhead(lv);
    this.updateHud();
  }

  /* Show the whole corridor height plus a little; never smaller than 1×. */
  private fit() {
    const cam = this.cameras.main;
    const zoom = Phaser.Math.Clamp(this.scale.height / this.worldH, 1, 4);
    cam.setZoom(Math.max(zoom, this.scale.width / this.worldW));
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private addDrone(room: number, dx = 0, phase = Math.random() * 6) {
    const baseX = room * ROOM_W + ROOM_W / 2 - T / 2 + dx;
    const img = this.add.image(baseX, FLOOR_TOP + FLOOR_H / 2, "dc-drone").setDepth(8);
    this.drones.push({ img, room, t: 0, baseX, phase });
  }

  /** The room the player is in. */
  private get room() {
    return Math.floor(this.player.x / ROOM_W);
  }

  /** Threat ups bring hazards to the rooms ahead: a second drone, laser gates. */
  protected onThreatUp(level: number) {
    this.addHazardsAhead(level);
    if (level >= 2) {
      this.setStatus(level === 3 ? "Threat 3: laser gates ahead" : level === 4 ? "Threat 4: drones now chase you" : `Threat level ${level}`);
      this.time.delayedCall(1800, () => this.updateHud());
    }
  }

  private addHazardsAhead(level: number) {
    const here = this.room;
    for (let r = here + 1; r < this.rooms - 1; r++) {
      if (level >= 3 && !this.lasers.some((l) => l.room === r) && Math.random() < 0.6) {
        const x = r * ROOM_W + T * 2 + Math.random() * (ROOM_W - T * 5);
        const beam = this.add.rectangle(x, FLOOR_TOP + FLOOR_H / 2, 4, FLOOR_H, 0xff4d6d, 0).setDepth(7);
        this.lasers.push({ room: r, x, beam, offset: Math.random() * 3000 });
      }
      if (level >= 5 && this.drones.filter((d) => d.room === r).length < 2 && Math.random() < 0.5) this.addDrone(r, T * 1.5);
    }
  }

  private updateHazards(dt: number) {
    const th = this.threat;
    const calm = this.pads.length > 0 || Boolean(this.worldQuestion);
    const now = this.time.now;
    const here = this.room;
    const px = this.player.x;
    const py = this.player.y + 6;
    for (const d of this.drones) {
      if (calm) continue;
      d.t += dt;
      const bob = (this.difficulty === "hard" ? 2.4 : 1.7) * (1 + th * 0.06);
      const left = d.room * ROOM_W + T;
      const right = d.room * ROOM_W + ROOM_W - T * 2;
      if (th >= 4 && d.room === here) {
        /* chase, always slower than you */
        const sp = Math.min(WALK * 0.8, 45 + th * 7) * dt;
        const a = Math.atan2(py - d.img.y, px - d.img.x);
        d.img.x = Phaser.Math.Clamp(d.img.x + Math.cos(a) * sp, left, right);
        d.img.y = Phaser.Math.Clamp(d.img.y + Math.sin(a) * sp, FLOOR_TOP + 14, FLOOR_TOP + FLOOR_H - 14);
      } else {
        const ty = FLOOR_TOP + 16 + (FLOOR_H - 32) * (0.5 + 0.5 * Math.sin(d.t * bob + d.phase));
        const tx = th >= 2 ? Phaser.Math.Clamp(d.baseX + Math.sin(d.t * 0.8 + d.phase) * T * 1.5, left, right) : d.baseX;
        d.img.x += (tx - d.img.x) * Math.min(1, dt * 4);
        d.img.y += (ty - d.img.y) * Math.min(1, dt * 4);
      }
      if (Math.abs(d.img.x - px) < 14 && Math.abs(d.img.y - py) < 14) this.hitDrone();
    }
    const cycle = Math.max(2000, 3400 - th * 120);
    for (const l of this.lasers) {
      const p = (now + l.offset) % cycle;
      const on = !calm && p < 1300;
      const warn = !calm && p > cycle - 450;
      l.beam.setFillStyle(0xff4d6d, on ? 0.9 : warn ? (Math.floor(now / 80) % 2 ? 0.35 : 0.1) : 0.06).setSize(on ? 6 : 2, FLOOR_H);
      if (on && Math.abs(px - l.x) < 8) this.hitDrone("laser");
    }
  }

  private hitDrone(kind: "drone" | "laser" = "drone") {
    if (!this.inputOn || this.time.now < this.safeUntil) return;
    this.safeUntil = this.time.now + 1200;
    this.loseLife(kind);
    const room = Math.floor(this.player.x / ROOM_W);
    burst(this, this.player.x, this.player.y, HEX.alert, 14);
    this.cameras.main.shake(160, 0.006);
    this.player.setPosition(room * ROOM_W + T * 1.2, FLOOR_TOP + FLOOR_H / 2);
    this.tweens.add({ targets: this.player, alpha: 0.3, duration: 120, yoyo: true, repeat: 4 });
    this.setStatus(kind === "laser" ? "Laser! Wait for the gate to switch off." : "Drone hit! Back to the room's entrance.");
    this.time.delayedCall(1400, () => this.updateHud());
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const d = this.doors.find((x) => x.anchor === anchor);
    if (!d || d.done) return;
    d.done = true;
    d.sprite.setTexture(correct ? "dc-door-ok" : "dc-door-miss");
    d.block.destroy(); // removes its static body too: the way is open
    setMarkerDone(d.marker, correct);
    if (animate) {
      burst(this, d.x + T / 2, GAP_TOP + GAP_H / 2, correct ? HEX.signal : HEX.warn, 22);
      this.cameras.main.flash(120, correct ? 0 : 60, correct ? 60 : 40, 20);
    }
    this.updateHud();
  }

  /* ─────────────── answer pads ─────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearPads();
    const door = this.doors.find((d) => d.anchor === q.anchor);
    if (!door) return;
    const roomLeft = door.x - (ROOM_W - T);
    const cols = [roomLeft + T * 1.5, roomLeft + T * 3.5, roomLeft + T * 5.5];
    const rows = [FLOOR_TOP + T * 2.2, FLOOR_TOP + T * 4.2]; // the lower part of the room, clear of the question banner
    q.choices.forEach((c, i) => {
      const x = cols[i % 3];
      const y = rows[Math.floor(i / 3)] ?? rows[1];
      const img = this.add.image(x, y, "dc-pad").setDepth(3).setAlpha(0);
      const label = this.add
        .text(x, y, c.letter, { fontFamily: "monospace", fontSize: "14px", color: "#e8f4ff", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(4)
        .setResolution(3)
        .setAlpha(0);
      this.tweens.add({ targets: [img, label], alpha: 1, duration: 220, delay: i * 70 });
      this.pads.push({ choiceId: c.id, letter: c.letter, img, label, alive: true });
    });
    this.setStatus("Stand on the right answer's pad and press E");
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.pads.find((p) => p.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) {
        picked.img.setTint(0x00f5a0);
        burst(this, picked.img.x, picked.img.y, HEX.signal, 22);
      }
      for (const p of this.pads) if (p !== picked) this.popPad(p);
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
    const done = this.doors.filter((d) => d.done).length;
    this.setStatus(`Doors ${done}/${this.doors.length} · threat ${Math.floor(this.threat)}`);
    this.setProgress(this.doors.length ? done / this.doors.length : 1, "Doors opened");
  }

  update(_time: number, delta: number) {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (!this.inputOn) {
      body.setVelocity(0, 0);
      this.player.anims.stop();
      return;
    }
    if (this.ready) this.updateHazards(Math.min(delta, 50) / 1000);
    const v = this.moveVector();
    const speed = this.speedFor(WALK);
    body.setVelocity(v.x * speed, v.y * speed);

    if (v.x !== 0 || v.y !== 0) {
      this.facing = Math.abs(v.x) > Math.abs(v.y) ? (v.x < 0 ? "left" : "right") : v.y < 0 ? "up" : "down";
      this.player.anims.play(`dc-hero-walk-${this.facing}`, true);
    } else {
      this.player.anims.stop();
      this.player.setFrame(`${this.facing}-0`);
    }

    /* Closest sealed door in reach. */
    const near = this.doors.find(
      (d) => !d.done && Phaser.Math.Distance.Between(this.player.x, this.player.y, d.x + T / 2, GAP_TOP + GAP_H / 2) < REACH + T / 2
    );
    /* Answer pads: stand on one and press E to pick it. Walking over a pad never picks. */
    if (this.pads.length) {
      const under = this.pads.find(
        (p) => p.alive && Math.abs(this.player.x - p.img.x) < PAD_HIT && Math.abs(this.player.y + 10 - p.img.y) < PAD_HIT
      );
      for (const p of this.pads) if (p.alive && !p.img.isTinted) p.img.setScale(p === under ? 1.15 : 1);
      const choose = this.interactPressed();
      if (under && this.worldQuestion && !this.answerPending) {
        this.prompt.setText(`${this.cfg.touch ? "Tap Interact" : "Press E"} to choose ${under.letter}`).setPosition(under.img.x, under.img.y - 24).setVisible(true);
        if (choose && this.pickAnswer(under.choiceId)) {
          under.img.setTint(0xffffff);
          this.tweens.add({ targets: under.img, scale: 1.25, duration: 120, yoyo: true });
        }
      } else this.prompt.setVisible(false);
      return;
    }

    if (near && this.ready) {
      this.prompt.setText(this.cfg.touch ? "Tap Interact" : "Press E").setPosition(near.x + T / 2, GAP_TOP - 26).setVisible(true);
      if (this.interactPressed()) this.requestQuestion(near.anchor);
    } else {
      this.prompt.setVisible(false);
    }
  }
}
