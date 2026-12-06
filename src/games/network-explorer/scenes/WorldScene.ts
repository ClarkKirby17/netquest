import * as Phaser from "phaser";
import type { BootConfig, GameBridge } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { DEVICE_KIND, MAPS, type MapId } from "../maps";
import { T, TILE } from "../textures";

/* ══════════════════════════════════════════════════════════════
   NETWORK EXPLORER: WORLD

   A top-down lab built from a tilemap. Devices with a question glow
   and carry a "?" marker; walk up to one and press E (or tap
   Interact). Answered devices show ✓ (correct) or ✗ (answered).
   Devices without a question are part of the scenery.
   ══════════════════════════════════════════════════════════════ */

const DEVICE_NAME: Record<string, string> = {
  router: "Router",
  switch: "Switch",
  server: "Server",
  pc: "Computer",
  modem: "Modem",
  firewall: "Firewall",
  ap: "Wireless AP",
  cable: "Cable rack",
};

const REACH = 50; // px from the player's feet to a device's centre
const WALK = 125; // px/s at "normal"

type Device = {
  anchor: string;
  kind: string;
  sprite: Phaser.Physics.Arcade.Image;
  active: boolean;
  done: boolean;
  glow?: Phaser.GameObjects.Image;
  marker?: Phaser.GameObjects.Text;
  pulse?: Phaser.Tweens.Tween;
};

function tileFor(ch: string): number {
  switch (ch) {
    case "#": return TILE.wall;
    case "=": return TILE.desk;
    case "[": return TILE.rack;
    case "~": return TILE.tray;
    case ",": return TILE.carpet;
    case "+": return TILE.door;
    case "_": return TILE.raised;
    default: return TILE.floor;
  }
}

export class WorldScene extends BaseAssessmentScene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private devices: Device[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private facing: "down" | "up" | "left" | "right" = "down";
  private mapW = 0;
  private mapH = 0;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("nx-world", bridge, cfg);
  }

  create() {
    const raw = String(this.cfg.settings.map ?? "lab");
    const mapId: MapId = raw in MAPS ? (raw as MapId) : "lab";
    const def = MAPS[mapId];
    const rows = def.rows;
    this.mapW = rows[0].length * T;
    this.mapH = rows.length * T;

    /* ── tilemap ── */
    const data = rows.map((r, y) =>
      [...r].map((ch, x) => {
        if (DEVICE_KIND[ch]) {
          /* A device sits on whatever is to its left: a desk, a rack, raised floor… */
          const left = r[x - 1] ?? ".";
          return DEVICE_KIND[left] ? tileFor(".") : tileFor(left === "@" ? "." : left);
        }
        return tileFor(ch === "@" ? "." : ch);
      })
    );
    const map = this.make.tilemap({ data, tileWidth: T, tileHeight: T });
    const tileset = map.addTilesetImage("nx", "nx-tiles", T, T, 0, 0)!;
    const layer = map.createLayer(0, tileset, 0, 0)!;
    layer.setCollision([TILE.wall, TILE.desk, TILE.rack]);
    layer.setDepth(0);

    this.physics.world.setBounds(0, 0, this.mapW, this.mapH);

    /* ── area labels ── */
    for (const [x, y, text] of def.labels) {
      this.add
        .text(x * T + T / 2, y * T + 6, text, {
          fontFamily: "monospace",
          fontSize: "9px",
          color: "#5c718f",
        })
        .setOrigin(0.5, 0)
        .setDepth(1)
        .setResolution(3);
    }

    /* ── devices ── */
    const counts: Record<string, number> = {};
    const solids: Phaser.Physics.Arcade.Image[] = [];
    let spawn = { x: T * 1.5, y: T * 1.5 };

    rows.forEach((r, y) => {
      [...r].forEach((ch, x) => {
        const cx = x * T + T / 2;
        const cy = y * T + T / 2;
        if (ch === "@") spawn = { x: cx, y: cy };
        const kind = DEVICE_KIND[ch];
        if (!kind) return;

        counts[kind] = (counts[kind] ?? 0) + 1;
        const anchor = `${kind}-${counts[kind]}`;
        const active = this.cfg.slots.some((s) => s.anchor === anchor);

        const sprite = this.physics.add.staticImage(cx, cy, "nx-devices", kind).setDepth(cy);
        solids.push(sprite);
        const d: Device = { anchor, kind, sprite, active, done: false };

        if (active) {
          d.glow = this.add.image(cx, cy + 4, "nx-glow").setDepth(cy - 1).setBlendMode(Phaser.BlendModes.ADD);
          d.pulse = this.tweens.add({
            targets: d.glow,
            alpha: { from: 0.35, to: 0.95 },
            scale: { from: 0.85, to: 1.1 },
            duration: 900,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut",
            delay: Math.random() * 600,
          });
          d.marker = this.add
            .text(cx, cy - 26, "?", {
              fontFamily: "monospace",
              fontSize: "14px",
              fontStyle: "bold",
              color: "#070d16",
              backgroundColor: "#00c9ff",
              padding: { x: 5, y: 1 },
            })
            .setOrigin(0.5)
            .setDepth(9000)
            .setResolution(3);
          this.tweens.add({ targets: d.marker, y: cy - 30, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        } else {
          sprite.setAlpha(0.55); // scenery
        }
        this.devices.push(d);
      });
    });

    this.addPackets(rows);

    /* ── player ── */
    this.player = this.physics.add.sprite(spawn.x, spawn.y, "nx-player", "down-0");
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8).setOffset(4, 19);
    body.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, layer);
    this.physics.add.collider(this.player, solids);

    /* ── camera ── */
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.mapW, this.mapH);
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    /* ── prompt ── */
    this.prompt = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#070d16",
        backgroundColor: "#00f5a0",
        padding: { x: 5, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(9500)
      .setResolution(3)
      .setVisible(false);

    this.connect();
  }

  /* Show roughly 14×9 tiles; never show past the edge of the map. */
  private fit() {
    const cam = this.cameras.main;
    const w = this.scale.width;
    const h = this.scale.height;
    const comfy = Math.min(w / (14 * T), h / (9 * T));
    const fill = Math.max(w / this.mapW, h / this.mapH);
    cam.setZoom(Math.max(Phaser.Math.Clamp(comfy, 1, 3), fill));
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  /* Data packets running along the cable trays (decoration). */
  private addPackets(rows: string[]) {
    const runs: { x1: number; y1: number; x2: number; y2: number }[] = [];
    rows.forEach((r, y) => {
      let start = -1;
      for (let x = 0; x <= r.length; x++) {
        if (r[x] === "~" && start < 0) start = x;
        if (r[x] !== "~" && start >= 0) {
          if (x - start >= 2) runs.push({ x1: start, y1: y, x2: x - 1, y2: y });
          start = -1;
        }
      }
    });
    for (let x = 0; x < rows[0].length; x++) {
      let start = -1;
      for (let y = 0; y <= rows.length; y++) {
        const ch = rows[y]?.[x];
        if (ch === "~" && start < 0) start = y;
        if (ch !== "~" && start >= 0) {
          if (y - start >= 2) runs.push({ x1: x, y1: start, x2: x, y2: y - 1 });
          start = -1;
        }
      }
    }
    runs.forEach((run, i) => {
      for (let k = 0; k < 2; k++) {
        const dot = this.add
          .image(run.x1 * T + T / 2, run.y1 * T + T / 2, "nx-spark")
          .setTint(k ? 0x00f5a0 : 0x00c9ff)
          .setDepth(2)
          .setAlpha(0.9);
        this.tweens.add({
          targets: dot,
          x: run.x2 * T + T / 2,
          y: run.y2 * T + T / 2,
          duration: 600 * Math.max(run.x2 - run.x1, run.y2 - run.y1) + 400,
          delay: k * 900 + i * 250,
          repeat: -1,
          repeatDelay: 300,
        });
      }
    });
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const d = this.devices.find((x) => x.anchor === anchor);
    if (!d || d.done) return;
    d.done = true;
    d.pulse?.stop();
    d.glow?.destroy();
    if (d.marker) {
      this.tweens.killTweensOf(d.marker);
      d.marker
        .setText(correct ? "✓" : "✗")
        .setBackgroundColor(correct ? "#00f5a0" : "#ffb84d")
        .setY(d.sprite.y - 26);
    }
    if (animate) {
      const burst = this.add.particles(d.sprite.x, d.sprite.y, "nx-spark", {
        speed: { min: 40, max: 150 },
        lifespan: 550,
        scale: { start: 1, end: 0 },
        tint: correct ? 0x00f5a0 : 0xffb84d,
        emitting: false,
      });
      burst.setDepth(9100);
      burst.explode(18);
      this.time.delayedCall(800, () => burst.destroy());
    }
  }

  update() {
    const body = this.player.body as Phaser.Physics.Arcade.Body;

    if (!this.inputOn) {
      body.setVelocity(0, 0);
      this.player.anims.stop();
      this.player.setFrame(`${this.facing}-0`);
      this.prompt.setVisible(false);
      return;
    }

    /* movement */
    const v = this.moveVector();
    const speed = this.speedFor(WALK);
    body.setVelocity(v.x * speed, v.y * speed);
    if (v.x !== 0 || v.y !== 0) {
      this.facing = Math.abs(v.x) > Math.abs(v.y) ? (v.x < 0 ? "left" : "right") : v.y < 0 ? "up" : "down";
      this.player.anims.play(`nx-walk-${this.facing}`, true);
    } else {
      this.player.anims.stop();
      this.player.setFrame(`${this.facing}-0`);
    }
    this.player.setDepth(this.player.y + 6);

    /* nearest unanswered device in reach (measured from the feet) */
    const fx = this.player.x;
    const fy = this.player.y + 9;
    let near: Device | null = null;
    let best = Infinity;
    for (const d of this.devices) {
      if (!d.active || d.done) continue;
      const dist = Phaser.Math.Distance.Between(fx, fy, d.sprite.x, d.sprite.y);
      if (dist < REACH && dist < best) {
        near = d;
        best = dist;
      }
    }

    if (near) {
      const action = this.cfg.touch ? "Tap Interact" : "Press E to interact";
      this.prompt
        .setText(this.ready ? `${DEVICE_NAME[near.kind]} · ${action}` : "Starting…")
        .setPosition(near.sprite.x, near.sprite.y - 36)
        .setVisible(true);
      near.marker?.setVisible(false);
    } else {
      this.prompt.setVisible(false);
    }
    for (const d of this.devices) if (d.marker && d !== near) d.marker.setVisible(true);

    if (this.interactPressed() && near) this.requestQuestion(near.anchor);
  }
}
