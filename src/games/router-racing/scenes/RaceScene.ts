import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { HEX, PAL, burst, marker, promptText, seededRng, setMarkerDone } from "../../core/art";
import { LANE_W, ROAD_W } from "../textures";

/* ══════════════════════════════════════════════════════════════
   ROUTER RACING

   Drive a packet-car up the network. ←/→ change lane, ↑ accelerate,
   ↓ brake. Traffic flows around you: slower cars to overtake, faster
   ones that change lanes to pass you, and cross traffic at every
   intersection. Cars keep their distance from each other (and from you).
   Bumping a car or a cone only slows you down.

   Now and then a slower car swerves into another lane, sometimes yours.
   Its turn signal blinks for about a second first, so you can react.
   How often follows the Traffic setting.

   Power-ups (admin setting): ⚡ turbo (fast + knocks traffic aside),
   🛡 shield (absorbs one bump), 📡 route flush (traffic ahead pulls off).
   They only affect the drive, never the score.

   Stops are far apart (admin setting). At every intersection and toll
   checkpoint the car stops and the route question comes up: lettered
   route signs roll down the lanes toward you. Steer into a sign's lane;
   it waits at your car, and ↑ (or E) takes that route. A sign never
   picks itself, so dodging is never answering. Correct: green light.
   Wrong: a short "recalculating" slowdown, never a crash. A
   distance meter shows how far the next stop and the finish are.
   ══════════════════════════════════════════════════════════════ */

/* A wide world so the camera never has to zoom in to fill the screen:
   the road stays centred with scenery on both sides, and the zoom is
   chosen from the screen HEIGHT, so you always see far up the road. */
const W = 1600;
const ROAD_X = (W - ROAD_W) / 2;
const LANE_X = [0, 1, 2].map((i) => ROAD_X + LANE_W * i + LANE_W / 2);
const SPACING: Record<string, number> = { short: 2400, medium: 4200, long: 6600 }; // ≈ 10 / 18 / 27 s at cruise
/* every: ms between arrivals; passers: share that come from behind;
   max: cars on the road at once (always leaves room to get past). */
/* swerve: chance per second, per slower car on screen, that it signals and changes lane */
const TRAFFIC: Record<string, { every: number; passers: number; max: number; swerve: number }> = {
  light: { every: 3200, passers: 0.2, max: 3, swerve: 0.03 },
  normal: { every: 2200, passers: 0.3, max: 5, swerve: 0.08 },
  heavy: { every: 1400, passers: 0.35, max: 8, swerve: 0.16 },
};
const SIGNAL_MS = 1000; // turn signal before a swerve
const SWERVE_COOLDOWN_MS = 4500;
const FOLLOW_GAP = 78; // comfortable px between cars in a lane
const CONTACT_Y = 42; // bumper to bumper
const LOOK_AHEAD = 160; // px: start matching speed / looking for a lane change
const TURBO_MS = 3200;
const PX_PER_M = 4; // distance meter: 4 px = 1 m

type RouteSign = {
  choiceId: number;
  letter: string;
  lane: number;
  y: number;
  heldMs: number; // how long it has waited at the car
  img: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  alive: boolean;
};
const SIGN_SPEED = 55; // px/s down the road toward the car
const SIGN_GAP = 110;
const SIGN_WAIT_MS = 1600;
const SIGN_SCALE = 1.25;

type Stop = {
  anchor: string;
  kind: "intersection" | "checkpoint";
  y: number; // where the car stops
  light?: Phaser.GameObjects.Image;
  barrier?: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Text;
  done: boolean;
  asked: boolean;
  nextCross: number;
};
type Vehicle = {
  sprite: Phaser.GameObjects.Image;
  lane: number;
  v: number; // preferred speed, px/s upward (negative y)
  curV: number; // actual speed this frame (after following)
  hitAt: number;
  leaving: boolean;
  /* overtake = passing slower traffic (never into you); swerve = the hazard you're warned about */
  signal?: { dir: -1 | 1; until: number; lights: Phaser.GameObjects.Rectangle[]; overtake?: boolean };
  nextSwerve: number;
  /* Bump physics: extra speed from a shove (decays), a sideways
     knock off the lane line (decays), and a wobble angle (decays). */
  pushV: number;
  kickX: number;
  spin: number;
};
type PowerKind = "turbo" | "shield" | "clear";
type PowerUp = { kind: PowerKind; sprite: Phaser.GameObjects.Image; lane: number; taken: boolean };
type Crosser = { sprite: Phaser.GameObjects.Image; vx: number };
/* Hazards that show up as the threat rises: oil (spin + slow) and roadworks (a crash). */
type Hazard = { kind: "oil" | "work"; sprite: Phaser.GameObjects.Image; lane: number; hitAt: number };
type Cone = { sprite: Phaser.GameObjects.Image; lane: number; hitAt: number };

export class RaceScene extends BaseAssessmentScene {
  private car!: Phaser.GameObjects.Image;
  private lane = 1;
  private speed = 0;
  private cruise = 240;
  private stops: Stop[] = [];
  private traffic: Vehicle[] = [];
  private crossers: Crosser[] = [];
  private cones: Cone[] = [];
  private hazards: Hazard[] = [];
  private hazardIn = 4000;
  private baseCruise = 240;
  private carSpin = 0;
  private powerups: PowerUp[] = [];
  private turboUntil = 0;
  private shield = false;
  private shieldRing!: Phaser.GameObjects.Arc;
  private trailAt = 0;
  private prompt!: Phaser.GameObjects.Text;
  private signs: RouteSign[] = [];
  private worldH = 0;
  private startY = 0;
  private finishY = 0;
  private slowUntil = 0;
  private stickX = 0;
  private goalSentAt = -10_000;
  private started = false;
  private spawnIn = 0;
  private trafficCfg = TRAFFIC.normal;
  private rng!: Phaser.Math.RandomDataGenerator;
  private lastHud = 0;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("rr-race", bridge, cfg);
  }

  create() {
    this.rng = seededRng(this.cfg.slots, "router-racing");
    const rng = this.rng;
    const track = String(this.cfg.settings.track ?? "campus");
    const gap = SPACING[String(this.cfg.settings.spacing ?? "medium")] ?? SPACING.medium;
    this.trafficCfg = TRAFFIC[String(this.cfg.settings.traffic ?? "normal")] ?? TRAFFIC.normal;
    this.baseCruise = this.speedFor(240);
    this.cruise = this.baseCruise;

    const count = this.cfg.slots.length;
    this.worldH = 900 + count * gap + 700;
    this.startY = this.worldH - 180;
    this.finishY = 360;

    /* road + verges */
    const verge = track === "isp" ? 0x0d1424 : 0x0c1d18;
    this.add.rectangle(0, 0, W, this.worldH, verge).setOrigin(0, 0).setDepth(0);
    this.add.tileSprite(ROAD_X, 0, ROAD_W, this.worldH, "rr-road").setOrigin(0, 0).setDepth(1);

    /* scenery (seeded) */
    for (let y = 40; y < this.worldH; y += rng.between(55, 95)) {
      for (const side of [0, 1, 0, 1]) {
        /* denser near the road, sparser further out */
        const out = Math.floor(rng.frac() * rng.frac() * (ROAD_X - 60));
        const x = side ? ROAD_X + ROAD_W + 30 + out : ROAD_X - 30 - out;
        const pick = rng.frac();
        const key =
          track === "isp"
            ? pick < 0.35 ? "rr-tower" : pick < 0.75 ? "rr-cabinet" : "rr-building"
            : pick < 0.6 ? "rr-tree" : "rr-building";
        this.add.image(x, y, key).setDepth(2).setScale(key === "rr-building" ? 0.6 : 0.9);
      }
    }
    /* distance posts every 100 m */
    for (let y = this.startY - 400; y > this.finishY; y -= 100 * PX_PER_M) {
      const m = Math.round((this.startY - y) / PX_PER_M);
      this.add
        .text(ROAD_X + ROAD_W + 8, y, `${m} m`, { fontFamily: "monospace", fontSize: "9px", color: "#5c718f" })
        .setOrigin(0, 0.5)
        .setResolution(3)
        .setDepth(3);
    }

    /* stops, in question order, from the bottom up */
    this.cfg.slots.forEach((slot, i) => {
      const y = this.startY - 700 - i * gap;
      const kind = slot.anchor.startsWith("intersection-") ? "intersection" : "checkpoint";
      const stop: Stop = { anchor: slot.anchor, kind, y, marker: marker(this, W / 2, y - 120), done: false, asked: false, nextCross: 0 };
      this.tweens.add({ targets: stop.marker, y: y - 126, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });

      if (kind === "intersection") {
        this.add.rectangle(0, y - 110, W, 70, 0x1a2233).setOrigin(0, 0.5).setDepth(1);
        for (let x = 0; x < W; x += 28) this.add.rectangle(x, y - 110, 14, 2, 0xc9d4e3).setOrigin(0, 0.5).setDepth(1);
        this.add.rectangle(ROAD_X, y - 66, ROAD_W, 4, 0xe8f4ff).setOrigin(0, 0.5).setDepth(1);
        stop.light = this.add.image(ROAD_X + ROAD_W + 16, y - 70, "rr-light-red").setDepth(4);
        const signs = track === "isp" ? ["← AS 64512", "AS 64513 →"] : ["← R1 · LAB", "R2 · CORE →"];
        this.add
          .text(ROAD_X - 20, y - 158, signs[0], { fontFamily: "monospace", fontSize: "10px", color: PAL.muted })
          .setOrigin(1, 0)
          .setResolution(3)
          .setDepth(3);
        this.add
          .text(ROAD_X + ROAD_W + 20, y - 158, signs[1], { fontFamily: "monospace", fontSize: "10px", color: PAL.muted })
          .setResolution(3)
          .setDepth(3);
      } else {
        stop.barrier = this.add.image(ROAD_X, y - 60, "rr-barrier").setOrigin(0, 0.5).setDepth(5);
        this.add.image(ROAD_X - 26, y - 60, "rr-booth").setDepth(4);
        this.add
          .text(ROAD_X - 26, y - 92, "CHECKPOINT", { fontFamily: "monospace", fontSize: "9px", color: PAL.warn })
          .setOrigin(0.5)
          .setResolution(3)
          .setDepth(4);
      }
      this.stops.push(stop);

      /* a couple of cones in the stretch before this stop */
      const n = rng.between(1, 2);
      for (let k = 0; k < n; k++) {
        const lane = rng.between(0, 2);
        const cy = y + 300 + rng.between(0, Math.max(100, gap - 700));
        const sprite = this.add.image(LANE_X[lane], cy, "rr-cone").setDepth(5);
        this.cones.push({ sprite, lane, hitAt: 0 });
      }
    });

    /* finish line */
    for (let x = 0; x < ROAD_W; x += 16) {
      for (let r = 0; r < 2; r++) {
        this.add.rectangle(ROAD_X + x + (r ? 8 : 0), this.finishY + r * 8, 8, 8, 0xffffff).setOrigin(0, 0).setDepth(2);
      }
    }
    this.add
      .text(W / 2, this.finishY - 26, "DESTINATION NETWORK", { fontFamily: "monospace", fontSize: "12px", fontStyle: "bold", color: PAL.signal })
      .setOrigin(0.5)
      .setResolution(3)
      .setDepth(3);

    this.car = this.add.image(LANE_X[1], this.startY, "rr-car").setDepth(6);

    /* traffic already on the road ahead, so there's something to overtake at once */
    const firstStop = this.stops[0]?.y ?? this.finishY;
    for (let y = this.startY - 300; y > firstStop + 260 && this.traffic.length < this.trafficCfg.max; y -= rng.between(480, 760)) {
      const lane = rng.between(0, 2);
      const sprite = this.add
        .image(LANE_X[lane], y, "rr-traffic")
        .setDepth(5)
        .setTint([0xffffff, 0xd6e4ff, 0xffe4b5, 0xc8f7e1][rng.between(0, 3)]);
      const v = this.cruise * rng.realInRange(0.4, 0.7);
      this.traffic.push({ sprite, lane, v, curV: v, hitAt: 0, leaving: false, nextSwerve: 0, pushV: 0, kickX: 0, spin: 0 });
    }

    /* power-ups: one or two per stretch between stops */
    if (this.cfg.settings.powerups !== false) {
      const marks = [this.startY, ...this.stops.map((st) => st.y), this.finishY];
      for (let i = 0; i < marks.length - 1; i++) {
        const low = marks[i] - 320;
        const high = marks[i + 1] + 320;
        if (low - high < 200) continue;
        const n = rng.between(1, 2);
        for (let k = 0; k < n; k++) {
          const r = rng.frac();
          const kind: PowerKind = r < 0.5 ? "turbo" : r < 0.8 ? "shield" : "clear";
          const lane = rng.between(0, 2);
          const y = rng.between(high, low);
          const sprite = this.add.image(LANE_X[lane], y, `rr-pu-${kind}`).setDepth(5);
          this.tweens.add({ targets: sprite, scale: { from: 0.9, to: 1.12 }, duration: 520, yoyo: true, repeat: -1 });
          this.powerups.push({ kind, sprite, lane, taken: false });
        }
      }
    }
    this.shieldRing = this.add.circle(this.car.x, this.car.y, 30).setStrokeStyle(2, 0x00c9ff, 0.9).setDepth(7).setVisible(false);

    const cam = this.cameras.main;
    cam.setBackgroundColor("#070d16");
    cam.setBounds(0, 0, W, this.worldH);
    cam.startFollow(this.car, true, 1, 0.2);
    cam.setRoundPixels(true);
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.prompt = promptText(this);
    this.connect();
    this.pushHud(true);
    this.spawnIn = 400;
  }

  /* Zoom from the screen height (about 820 world px visible), never to fill
     the width; keep the car in the lower part of the view to see ahead. */
  private fit() {
    const cam = this.cameras.main;
    const zoom = Phaser.Math.Clamp(this.scale.height / 820, 0.6, 1.8);
    cam.setZoom(Math.max(zoom, this.scale.width / W));
    cam.setFollowOffset(0, (cam.height / cam.zoom) * 0.28);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  /* status line + distance meter, a few times a second */
  private pushHud(force = false) {
    const now = this.time.now;
    if (!force && now - this.lastHud < 200) return;
    this.lastHud = now;
    const done = this.stops.filter((s) => s.done).length;
    const turboLeft = Math.max(0, Math.ceil((this.turboUntil - now) / 1000));
    const power = turboLeft ? ` · ⚡ ${turboLeft}s` : this.shield ? " · 🛡" : "";
    this.setStatus(`${Math.round(this.speed / 2)} km/h · stops ${done}/${this.stops.length}${power} · threat ${Math.floor(this.threat)}`);
    const total = this.startY - this.finishY;
    const travelled = this.startY - this.car.y;
    const next = this.stops.find((s) => !s.done);
    const toNext = Math.max(0, Math.round((this.car.y - (next ? next.y : this.finishY)) / PX_PER_M));
    const toFinish = Math.max(0, Math.round((this.car.y - this.finishY) / PX_PER_M));
    const label = next
      ? `${next.kind === "intersection" ? "Next intersection" : "Next checkpoint"} in ${toNext} m · finish ${toFinish} m`
      : `Finish in ${toFinish} m`;
    this.setProgress(travelled / total, label);
  }

  private floatText(text: string, color: string) {
    const t = this.add
      .text(this.car.x, this.car.y - 50, text, {
        fontFamily: "monospace",
        fontSize: "11px",
        fontStyle: "bold",
        color: "#070d16",
        backgroundColor: color,
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(9600)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, delay: 700, duration: 1200, onComplete: () => t.destroy() });
  }

  /* ─────────────── route signs ─────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearSigns();
    this.prompt.setVisible(false);
    q.choices.forEach((c, i) => {
      const lane = i % 3;
      const y = this.car.y - 230 - i * SIGN_GAP;
      const img = this.add.image(LANE_X[lane], y, "rr-sign").setDepth(7).setScale(SIGN_SCALE);
      const label = this.add
        .text(LANE_X[lane], y - 3, c.letter, { fontFamily: "monospace", fontSize: "19px", color: "#04202b", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(8)
        .setResolution(3);
      this.signs.push({ choiceId: c.id, letter: c.letter, lane, y, heldMs: 0, img, label, alive: true });
    });
    this.floatText("Steer to the right route, then ↑", PAL.wire);
  }

  private updateSigns(dt: number, time: number) {
    const alive = this.signs.filter((s) => s.alive);
    let atCar: RouteSign | null = null;
    for (const s of alive) {
      const inLane = s.lane === this.lane && Math.abs(this.car.x - LANE_X[s.lane]) < 14;
      const dy = this.car.y - s.y;
      const waiting = inLane && dy > 0 && dy < 46 && s.heldMs < SIGN_WAIT_MS;
      if (waiting) {
        s.heldMs += dt * 1000;
        atCar = s;
      } else {
        s.y += SIGN_SPEED * dt;
        if (!inLane || dy <= 0) s.heldMs = 0;
      }
      /* Gone past without being taken: it comes round again, behind the others. */
      if (s.y > this.car.y + 70) {
        s.y = Math.min(...alive.map((o) => o.y)) - SIGN_GAP;
        s.heldMs = 0;
      }
      s.img.setPosition(LANE_X[s.lane], s.y).setScale(SIGN_SCALE * (s === atCar ? 1.12 : 1));
      s.label.setPosition(LANE_X[s.lane], s.y - 3);
    }
    const take =
      Phaser.Input.Keyboard.JustDown(this.keys.UP) || Phaser.Input.Keyboard.JustDown(this.keys.W) || this.interactPressed();
    if (atCar && this.worldQuestion && !this.answerPending) {
      this.prompt
        .setText(`${this.cfg.touch ? "Tap Interact" : "↑ or E"}: take route ${atCar.letter}`)
        .setPosition(this.car.x, this.car.y - 70)
        .setVisible(true);
      if (take && this.pickAnswer(atCar.choiceId)) {
        atCar.img.setTint(0xffffff);
        this.tweens.add({ targets: atCar.img, scale: SIGN_SCALE * 1.3, duration: 120, yoyo: true });
      }
    } else this.prompt.setVisible(false);
    void time;
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.signs.find((s) => s.choiceId === r.choiceId);
    if (r.correct) {
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 22);
      for (const s of this.signs) this.popSign(s);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 16);
      this.popSign(picked);
    }
    this.cameras.main.shake(120, 0.004);
    if (r.final) {
      for (const s of this.signs) {
        if (!s.alive) continue;
        if (r.revealIds.includes(s.choiceId)) {
          s.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [s.img, s.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popSign(s);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearSigns();
    this.prompt.setVisible(false);
  }

  private popSign(s: RouteSign) {
    if (!s.alive) return;
    s.alive = false;
    this.tweens.add({ targets: [s.img, s.label], alpha: 0, scale: 0.5, duration: 240, onComplete: () => { s.img.destroy(); s.label.destroy(); } });
  }

  private clearSigns() {
    for (const s of this.signs) {
      this.tweens.killTweensOf([s.img, s.label]);
      s.img.destroy();
      s.label.destroy();
    }
    this.signs = [];
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const s = this.stops.find((x) => x.anchor === anchor);
    if (!s || s.done) return;
    s.done = true;
    setMarkerDone(s.marker, correct);
    s.light?.setTexture("rr-light-green");
    if (s.barrier) {
      if (animate) this.tweens.add({ targets: s.barrier, scaleX: 0.05, duration: 500, ease: "Quad.easeIn" });
      else s.barrier.setScale(0.05, 1);
    }
    if (animate) {
      if (correct) {
        this.floatText(s.kind === "intersection" ? "ROUTE VERIFIED ✓" : "CHECKPOINT CLEARED ✓", PAL.signal);
        burst(this, this.car.x, this.car.y - 30, HEX.signal, 16);
      } else {
        this.floatText("MISROUTED ✗ recalculating…", PAL.warn);
        this.slowUntil = this.time.now + 1600;
        this.tweens.add({
          targets: this.car,
          angle: { from: -8, to: 8 },
          duration: 160,
          yoyo: true,
          repeat: 4,
          onComplete: () => this.car.setAngle(0),
        });
      }
    } else if (this.car) {
      this.car.y = Math.min(this.car.y, s.y - 200); // resumed: start past cleared stops
    }
    this.pushHud(true);
  }

  /* ───────────── traffic ───────────── */

  private spawnTraffic() {
    const cam = this.cameras.main;
    const view = cam.worldView;
    const passer = this.rng.frac() < this.trafficCfg.passers + this.threat * 0.025;
    /* slower cars appear at the top of the view (you overtake them);
       faster ones come up from just below the bottom and pass you */
    const y = passer ? view.bottom + 60 : view.top - 40;
    const free = [0, 1, 2].filter(
      (l) => !this.traffic.some((t) => t.lane === l && Math.abs(t.sprite.y - y) < 140) && !(passer && l === this.lane)
    );
    if (!free.length) return;
    if (this.traffic.filter((t) => !t.leaving).length >= this.trafficCfg.max + Math.floor(this.threat / 2)) return;
    const lane = free[this.rng.between(0, free.length - 1)];
    const v = passer ? this.cruise * this.rng.realInRange(1.2, 1.45) : this.cruise * this.rng.realInRange(0.4, 0.75);
    const sprite = this.add.image(LANE_X[lane], y, "rr-traffic").setDepth(5);
    sprite.setTint([0xffffff, 0xd6e4ff, 0xffe4b5, 0xc8f7e1][this.rng.between(0, 3)]);
    this.traffic.push({ sprite, lane, v, curV: v, hitAt: 0, leaving: false, nextSwerve: 0, pushV: 0, kickX: 0, spin: 0 });
  }

  private updateTraffic(dt: number, time: number) {
    const cam = this.cameras.main;
    const viewH = cam.worldView.height || cam.height / cam.zoom;
    const nextStop = this.stops.find((s) => !s.done);

    const active = this.traffic.filter((t) => !t.leaving);
    const laneFree = (lane: number, y: number, self: Vehicle) =>
      !active.some((o) => o !== self && o.lane === lane && Math.abs(o.sprite.y - y) < LOOK_AHEAD) &&
      !(this.lane === lane && Math.abs(this.car.y - y) < LOOK_AHEAD);

    for (const t of active) {
      /* the car directly ahead in this lane (traffic or you) */
      let leaderY = -Infinity;
      let leaderV = Infinity;
      for (const o of active) {
        if (o !== t && o.lane === t.lane && o.sprite.y < t.sprite.y && o.sprite.y > leaderY) {
          leaderY = o.sprite.y;
          leaderV = o.curV;
        }
      }
      /* You count as the car ahead too, but traffic never swerves around
         you: it just slows down and follows (no more "dodging"). */
      let leaderIsYou = false;
      if (this.lane === t.lane && this.car.y < t.sprite.y && this.car.y > leaderY) {
        leaderY = this.car.y;
        leaderV = this.speed;
        leaderIsYou = true;
      }
      const gap = t.sprite.y - leaderY;
      const laneBefore = t.lane;
      let v = t.v;
      const now0 = this.time.now;
      if (gap < LOOK_AHEAD) {
        /* faster than the traffic car ahead: signal, then overtake if a
           neighbouring lane is free; meanwhile (and otherwise) follow */
        const options = [t.lane - 1, t.lane + 1].filter((l) => l >= 0 && l <= 2 && laneFree(l, t.sprite.y, t));
        if (!leaderIsYou && t.v > leaderV + 15 && options.length && !t.signal && now0 > t.nextSwerve) {
          const dir = (options[0] - t.lane) as -1 | 1;
          const lights = [-16, 16].map((dy) =>
            this.add.rectangle(t.sprite.x + dir * 13, t.sprite.y + dy, 4, 5, 0xffb84d).setDepth(6)
          );
          t.signal = { dir, until: now0 + SIGNAL_MS * 0.6, lights, overtake: true };
        }
        v = Math.min(v, leaderV);
        /* Closer than the comfortable gap: ease off to open it up again
           (smoothly, never by jumping backwards). */
        if (gap < FOLLOW_GAP) v = Math.max(0, Math.min(v, leaderV - (FOLLOW_GAP - gap) * 2.5));
      }
      t.curV = v;
      const decay = Math.exp(-3 * dt);
      t.sprite.y -= (v + t.pushV) * dt;
      t.pushV *= decay;
      t.kickX *= Math.exp(-2.5 * dt);
      t.spin *= decay;
      /* Never drive through the traffic car ahead (you're handled by the bump code). */
      if (leaderY > -Infinity && !leaderIsYou && t.lane === laneBefore) {
        t.sprite.y = Math.max(t.sprite.y, leaderY + CONTACT_Y);
      }
      const dx = LANE_X[t.lane] + t.kickX - t.sprite.x;
      t.sprite.x += dx * Math.min(1, dt * 3.2);
      t.sprite.setAngle(Phaser.Math.Clamp(dx * 0.35, -14, 14) + t.spin); // nose points where it's steering

      /* sudden swerves: slower cars ahead of you, signal first, then change lane */
      const now = this.time.now;
      if (!t.signal && t.v < this.cruise && now > t.nextSwerve && t.sprite.y < this.car.y - 140) {
        const view = cam.worldView;
        if (t.sprite.y > view.top && this.rng.frac() < this.trafficCfg.swerve * (1 + this.threat * 0.3) * dt) {
          const dirs = ([-1, 1] as const).filter((d) => t.lane + d >= 0 && t.lane + d <= 2);
          const dir = dirs[this.rng.between(0, dirs.length - 1)];
          const lights = [-16, 16].map((dy) =>
            this.add.rectangle(t.sprite.x + dir * 13, t.sprite.y + dy, 4, 5, 0xffb84d).setDepth(6)
          );
          t.signal = { dir, until: now + Math.max(600, SIGNAL_MS - this.threat * 45), lights };
        }
      }
      if (t.signal) {
        const blinkOn = Math.floor(now / 160) % 2 === 0;
        t.signal.lights.forEach((l, i) => l.setPosition(t.sprite.x + t.signal!.dir * 13, t.sprite.y + (i ? 16 : -16)).setVisible(blinkOn));
        if (now >= t.signal.until) {
          const target = t.lane + t.signal.dir;
          /* only if no other traffic is there; your car is fair game, you were warned */
          const blocked =
            active.some((o) => o !== t && o.lane === target && Math.abs(o.sprite.y - t.sprite.y) < LOOK_AHEAD) ||
            (t.signal.overtake === true && this.lane === target && Math.abs(this.car.y - t.sprite.y) < LOOK_AHEAD);
          if (!blocked) t.lane = target;
          this.clearSignal(t);
          t.nextSwerve = now + SWERVE_COOLDOWN_MS;
        }
      }
      /* traffic turns off before a stop you haven't cleared (it doesn't run your red light) */
      if (nextStop && t.sprite.y < nextStop.y - 40 && t.sprite.y > nextStop.y - 160) {
        this.clearSignal(t);
        t.leaving = true;
        const dir = t.lane === 0 ? -1 : t.lane === 2 ? 1 : this.rng.frac() < 0.5 ? -1 : 1;
        /* Blink for a moment while slowing, then curve gently off the road. */
        const lights = [-16, 16].map((dy) =>
          this.add.rectangle(t.sprite.x + dir * 13, t.sprite.y + dy, 4, 5, 0xffb84d).setDepth(6)
        );
        const blink = this.time.addEvent({
          delay: 160,
          loop: true,
          callback: () => lights.forEach((l, i) => l.setPosition(t.sprite.x + dir * 13, t.sprite.y + (i ? 16 : -16)).setVisible(!l.visible)),
        });
        this.tweens.chain({
          targets: t.sprite,
          tweens: [
            { y: t.sprite.y - 45, duration: 600, ease: "Sine.easeOut" },
            { x: t.sprite.x + dir * 150, y: t.sprite.y - 110, angle: dir * 75, alpha: 0, duration: 1100, ease: "Sine.easeInOut" },
          ],
          onComplete: () => {
            blink.remove();
            lights.forEach((l) => l.destroy());
            t.sprite.destroy();
          },
        });
      }
    }
    /* despawn far away */
    this.traffic = this.traffic.filter((t) => {
      if (t.leaving) return t.sprite.active;
      const far = Math.abs(t.sprite.y - this.car.y) > viewH * 1.6;
      if (far) {
        this.clearSignal(t);
        t.sprite.destroy();
      }
      return !far;
    });

    /* cross traffic at the intersection ahead, while its light is red for you */
    if (nextStop && nextStop.kind === "intersection" && Math.abs(nextStop.y - this.car.y) < viewH) {
      if (time > nextStop.nextCross) {
        nextStop.nextCross = time + this.rng.between(900, 2200);
        const fromLeft = this.rng.frac() < 0.5;
        const sprite = this.add
          .image(fromLeft ? cam.worldView.left - 30 : cam.worldView.right + 30, nextStop.y - 110 + (fromLeft ? 14 : -14), "rr-traffic")
          .setAngle(fromLeft ? 90 : -90)
          .setDepth(5)
          .setTint([0xffffff, 0xffe4b5, 0xd6e4ff][this.rng.between(0, 2)]);
        this.crossers.push({ sprite, vx: (fromLeft ? 1 : -1) * this.rng.between(160, 240) });
      }
    }
    for (const c of this.crossers) c.sprite.x += c.vx * dt;
    this.crossers = this.crossers.filter((c) => {
      const gone = c.sprite.x < cam.worldView.left - 80 || c.sprite.x > cam.worldView.right + 80;
      if (gone) c.sprite.destroy();
      return !gone;
    });

    /* spawn */
    this.spawnIn -= dt * 1000;
    if (this.started && this.spawnIn <= 0) {
      this.spawnIn = this.trafficCfg.every * Math.max(0.4, 1 - this.threat * 0.07) * this.rng.realInRange(0.7, 1.3);
      this.spawnTraffic();
    }
    this.spawnHazards(dt);
  }

  /* ───────────── hazards (threat 2+) ───────────── */

  private spawnHazards(dt: number) {
    const th = this.threat;
    if (!this.started || th < 2) return;
    this.hazardIn -= dt * 1000;
    if (this.hazardIn > 0) return;
    this.hazardIn = Math.max(1800, 6500 - th * 450) * this.rng.realInRange(0.8, 1.2);
    const y = this.cameras.main.worldView.top - 60;
    /* never in a stop's zone, never past the next stop */
    const next = this.stops.find((s) => !s.done);
    if (!next || y < next.y + 220) return;
    if (this.cones.some((c) => Math.abs(c.sprite.y - y) < 120) || this.hazards.some((h) => Math.abs(h.sprite.y - y) < 160)) return;
    const kind: Hazard["kind"] = th >= 4 && this.rng.frac() < 0.45 ? "work" : "oil";
    /* roadworks never close two lanes at once, so there's always a way through */
    const lane = this.rng.between(0, 2);
    const sprite = this.add.image(LANE_X[lane], y, kind === "oil" ? "rr-oil" : "rr-work").setDepth(kind === "oil" ? 2 : 5);
    this.hazards.push({ kind, sprite, lane, hitAt: 0 });
    /* traffic avoids roadworks: cars in that lane move over */
    if (kind === "work") for (const t of this.traffic) if (t.lane === lane && t.sprite.y < y + 400 && t.sprite.y > y - 400) t.lane = lane === 1 ? (this.rng.frac() < 0.5 ? 0 : 2) : 1;
  }

  private updateHazards(time: number) {
    const view = this.cameras.main.worldView;
    for (const h of this.hazards) {
      if (h.hitAt) continue;
      if (Math.abs(h.sprite.x - this.car.x) < 24 && Math.abs(h.sprite.y - this.car.y) < 30) {
        h.hitAt = time || 1;
        if (h.kind === "oil") {
          /* spin out: slow down and wobble, no heart */
          this.slowUntil = time + 900;
          this.carSpin = 0;
          this.tweens.add({ targets: this, carSpin: 360, duration: 700, onComplete: () => (this.carSpin = 0) });
          this.floatText("Oil slick!", PAL.warn);
          this.sfx("bounce");
        } else {
          const protectedHit = time < this.turboUntil || this.shield;
          this.bump(time, h.sprite, { hitAt: -99999 });
          if (!protectedHit) this.loseLife("crash");
          this.tweens.add({ targets: h.sprite, alpha: 0, y: h.sprite.y - 50, angle: 90, duration: 500 });
        }
      }
    }
    this.hazards = this.hazards.filter((h) => {
      const gone = h.sprite.y > view.bottom + 200;
      if (gone) h.sprite.destroy();
      return !gone;
    });
  }

  protected onThreatUp(level: number) {
    if (level >= 2) this.floatText(level === 2 ? "Threat 2: oil on the road" : level === 4 ? "Threat 4: roadworks ahead" : `Threat level ${level}`, PAL.warn);
    this.pushHud(true);
  }

  /* Knock a traffic car off the road (turbo / shield). */
  private clearSignal(t: Vehicle) {
    t.signal?.lights.forEach((l) => l.destroy());
    t.signal = undefined;
  }

  private knockAside(t: Vehicle) {
    this.clearSignal(t);
    t.leaving = true;
    const dir = t.lane === 0 ? -1 : t.lane === 2 ? 1 : this.car.x < t.sprite.x ? 1 : -1;
    this.tweens.add({
      targets: t.sprite,
      x: t.sprite.x + dir * 300,
      y: t.sprite.y - 120,
      angle: dir * 200,
      alpha: 0,
      duration: 700,
      onComplete: () => t.sprite.destroy(),
    });
    burst(this, t.sprite.x, t.sprite.y, HEX.wire, 10);
  }

  private collect(p: PowerUp, time: number) {
    p.taken = true;
    this.sfx("power");
    this.tweens.killTweensOf(p.sprite);
    this.tweens.add({ targets: p.sprite, scale: 2, alpha: 0, duration: 300, onComplete: () => p.sprite.destroy() });
    if (p.kind === "turbo") {
      this.turboUntil = time + TURBO_MS;
      this.slowUntil = 0;
      this.floatText("⚡ TURBO!", PAL.warn);
      this.cameras.main.shake(120, 0.002);
    } else if (p.kind === "shield") {
      this.shield = true;
      this.floatText("🛡 SHIELD: next bump absorbed", PAL.wire);
    } else {
      const view = this.cameras.main.worldView;
      let n = 0;
      for (const t of this.traffic) {
        if (!t.leaving && t.sprite.y < this.car.y && t.sprite.y > view.top - 200) {
          this.knockAside(t);
          n++;
        }
      }
      this.floatText(n ? `📡 ROUTE FLUSHED: ${n} car${n === 1 ? "" : "s"} cleared` : "📡 ROUTE FLUSHED", PAL.signal);
    }
    this.pushHud(true);
  }

  private bump(time: number, sprite: Phaser.GameObjects.Image, hit: { hitAt: number }) {
    if (time - hit.hitAt < 1200) return;
    hit.hitAt = time;
    if (time < this.turboUntil) return; // turbo ploughs through
    if (this.shield) {
      this.shield = false;
      this.floatText("🛡 Shield absorbed the bump", PAL.wire);
      burst(this, this.car.x, this.car.y, HEX.wire, 14);
      return;
    }
    this.speed = Math.min(this.speed, 40);
    this.slowUntil = time + 700;
    this.cameras.main.shake(100, 0.003);
    burst(this, (sprite.x + this.car.x) / 2, (sprite.y + this.car.y) / 2, HEX.warn, 8);
  }

  update(time: number, delta: number) {
    const dt = delta / 1000;

    if (!this.inputOn) {
      this.speed = 0;
      this.prompt.setVisible(false);
      return;
    }
    if (!this.started && this.ready) this.started = true;

    /* the whole road speeds up with the threat */
    this.cruise = this.baseCruise * (1 + this.threat * 0.035);
    this.updateTraffic(dt, time);
    this.updateHazards(time);

    /* lane changes: one lane per press / stick flick */
    const k = this.keys;
    const stick = this.bridge.input.x;
    const edge = (stick < -0.6 && this.stickX >= -0.6 ? -1 : 0) + (stick > 0.6 && this.stickX <= 0.6 ? 1 : 0);
    this.stickX = stick;
    const move =
      (Phaser.Input.Keyboard.JustDown(k.LEFT) || Phaser.Input.Keyboard.JustDown(k.A) ? -1 : 0) +
      (Phaser.Input.Keyboard.JustDown(k.RIGHT) || Phaser.Input.Keyboard.JustDown(k.D) ? 1 : 0) +
      edge;
    if (move) this.lane = Phaser.Math.Clamp(this.lane + move, 0, 2);
    this.car.x = Phaser.Math.Linear(this.car.x, LANE_X[this.lane], Math.min(1, dt * 10));
    this.car.setAngle((LANE_X[this.lane] - this.car.x) * 0.25 + this.carSpin);

    /* throttle */
    const up = k.UP.isDown || k.W.isDown || this.bridge.input.y < -0.5;
    const down = k.DOWN.isDown || k.S.isDown || this.bridge.input.y > 0.5;
    let target = !this.started ? 0 : down ? 60 : up ? this.cruise * 1.35 : this.cruise;
    if (time < this.turboUntil) target = this.cruise * 1.8;
    else if (time < this.slowUntil) target = Math.min(target, 70);
    this.speed = Phaser.Math.Linear(this.speed, target, Math.min(1, dt * (target < this.speed ? 4 : 1.6)));

    /* next stop: brake to it and hold */
    const next = this.stops.find((s) => !s.done);
    let ny = this.car.y - this.speed * dt;
    if (next && ny <= next.y) {
      ny = next.y;
      this.speed = 0;
    }
    this.car.y = ny;

    /* bumps: turbo or a shield knocks the car aside; otherwise you slow down */
    for (const t of this.traffic) {
      if (t.leaving) continue;
      const ddx = t.sprite.x - this.car.x;
      const ddy = t.sprite.y - this.car.y;
      if (Math.abs(ddx) < 24 && Math.abs(ddy) < CONTACT_Y - 2) {
        const protectedHit = time < this.turboUntil || this.shield;
        const fresh = time - t.hitAt >= 1200; // the shove happens once per bump
        this.bump(time, t.sprite, t);
        if (protectedHit) {
          this.knockAside(t);
          continue;
        }
        if (fresh) this.loseLife("crash"); // a real crash costs a heart (cones never do)
        /* A real bump: the other car gets shoved, wobbles and carries on.
           Only the overlap is resolved, so nothing jumps across the road. */
        const side = Math.abs(ddy) < 26; // mostly side by side
        const away = Math.sign(ddx) || (this.car.x < LANE_X[1] ? 1 : -1);
        if (side) {
          if (fresh) {
            t.kickX = away * 30;
            t.spin = away * 16;
          }
          t.sprite.x = this.car.x + away * 24;
        } else if (ddy < 0) {
          /* rear-ended it: shoved forward */
          if (fresh) {
            t.pushV = Math.max(t.pushV, 170);
            t.spin = (Math.sign(ddx) || 1) * 10;
          }
          t.sprite.y = this.car.y - (CONTACT_Y - 2);
        } else {
          /* it ran into you (you braked): it bounces back */
          if (fresh) {
            t.pushV = Math.min(t.pushV, -140);
            t.spin = (Math.sign(ddx) || 1) * -10;
          }
          t.sprite.y = this.car.y + (CONTACT_Y - 2);
        }
      }
    }

    /* power-ups */
    for (const p of this.powerups) {
      if (!p.taken && Math.abs(p.sprite.x - this.car.x) < 26 && Math.abs(p.sprite.y - this.car.y) < 34) this.collect(p, time);
    }
    const turbo = time < this.turboUntil;
    this.shieldRing.setPosition(this.car.x, this.car.y).setVisible(this.shield);
    if (turbo && time - this.trailAt > 55) {
      this.trailAt = time;
      const ghost = this.add.image(this.car.x, this.car.y, "rr-car").setDepth(5).setAlpha(0.45).setTint(0xffb84d);
      this.tweens.add({ targets: ghost, alpha: 0, duration: 320, onComplete: () => ghost.destroy() });
    }
    for (const c of this.cones) {
      if (c.hitAt > 0) continue; // already knocked over
      if (Math.abs(c.sprite.x - this.car.x) < 20 && Math.abs(c.sprite.y - this.car.y) < 30) {
        this.bump(time, c.sprite, c);
        c.hitAt = time || 1;
        /* Knocked ahead and spun off the road: clearly hit, never "dodging". */
        const side = c.sprite.x < this.car.x ? -1 : 1;
        this.tweens.add({
          targets: c.sprite,
          y: c.sprite.y - 70,
          x: c.sprite.x + side * 22,
          angle: side * 540,
          alpha: 0,
          duration: 650,
          ease: "Quad.easeOut",
          onComplete: () => c.sprite.setVisible(false),
        });
      }
    }

    /* route signs (in-game answering): they roll down; ↑ or E takes the one at your car */
    if (this.signs.length) {
      this.updateSigns(dt, time);
      this.pushHud();
      return;
    }

    /* at a stop: the question opens by itself once; E reopens it */
    const interact = this.interactPressed();
    if (next && Math.abs(this.car.y - next.y) < 2) {
      this.prompt
        .setText(this.ready ? (this.cfg.touch ? "Tap Interact to choose the route" : "Press E to choose the route") : "Starting…")
        .setPosition(this.car.x, this.car.y - 40)
        .setVisible(true);
      if ((!next.asked || interact) && this.ready) {
        next.asked = true;
        this.requestQuestion(next.anchor);
      }
    } else {
      this.prompt.setVisible(false);
    }

    /* finish */
    if (!next && this.car.y <= this.finishY && time - this.goalSentAt > 1500) {
      if (this.goalSentAt < 0) burst(this, this.car.x, this.car.y, HEX.signal, 30);
      this.goalSentAt = time;
      this.speed = 0;
      this.reachGoal();
    }
    if (this.car.y < this.finishY - 40) this.car.y = this.finishY - 40;

    this.pushHud();
  }
}
