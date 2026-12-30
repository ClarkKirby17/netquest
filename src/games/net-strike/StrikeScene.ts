import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  isDifficulty, lesson, makeThreats, readLog, THREATS, WEAPON_INFO, WEAPONS,
  type Difficulty, type Threat, type ThreatKind, type Weapon,
} from "@/lib/skill/net-strike";
import { makeTextures, NEON, ZONE_LOOK } from "./textures";
import { ART_SCALE, makeEnemyTextures } from "./enemies";
import { showReview } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   NET STRIKE (Module 1: Networking Today), a Contra-style run-and-gun

   Controls (Contra layout):
     WASD / arrows move + aim (8 ways, ↓ on the ground = prone)
     J shoot · K jump (somersault) · L next defense · 1–4 pick one
     Single player: it's an individual assessment.
     Gamepads: stick/d-pad, A jump, X or B shoot, Y next defense.
     Touch: joystick moves/aims (push up to jump), Interact shoots,
         tap a defense icon to pick it.

   The four guns are Module 1's defenses (Antivirus, Firewall, IPS,
   VPN). Graded threats (virus, worm, Trojan, spyware, threat actor,
   DoS swarm, zero-day, data interception) take full damage only from
   the right defense. The first defense that hits a threat is its grade
   ("3:AV"), "X" if it got away. Grunts, turrets and the boss aren't
   graded. Contra rules otherwise: one hit kills, 3 lives, free
   continues (dying costs time, never the grade).
   ══════════════════════════════════════════════════════════════ */

const VIEW_H = 540;
const VIEW_TOP = 70;
const GROUND = 460;
const STEP = 400; // raised blocks
const ZONE_W = 2600;
const PLAY_W = ZONE_W * 4;
const ARENA_W = 1000;
const LEVEL_W = PLAY_W + ARENA_W;

const RUN = 220;
const JUMP_V = -620;
const BULLET = 720;
const RIGHT_DMG = 3;
const WRONG_DMG = 0; // threats are immune to the wrong defense

const DIFF = {
  easy: { gruntEvery: 3200, gruntShoots: false, turretEvery: 2600, coreHp: 60, cannonHp: 22, threatShots: 3000 },
  medium: { gruntEvery: 2400, gruntShoots: true, turretEvery: 2100, coreHp: 80, cannonHp: 28, threatShots: 2400 },
  hard: { gruntEvery: 1700, gruntShoots: true, turretEvery: 1700, coreHp: 100, cannonHp: 34, threatShots: 1900 },
} as const;

/* ─────────────────────────── the stage (same for everyone, like Contra) ─────────────────────────── */

type Seg = { from: number; to: number; y: number; kind: "ground" | "bridge" };
const ZONE_PLAN: Seg[][] = [
  [{ from: 0, to: 1150, y: GROUND, kind: "ground" }, { from: 1150, to: 1470, y: GROUND, kind: "bridge" }, { from: 1470, to: 2050, y: GROUND, kind: "ground" }, { from: 2050, to: 2400, y: STEP, kind: "ground" }, { from: 2400, to: 2600, y: GROUND, kind: "ground" }],
  [{ from: 0, to: 700, y: GROUND, kind: "ground" }, { from: 815, to: 1500, y: GROUND, kind: "ground" }, { from: 1500, to: 1820, y: GROUND, kind: "bridge" }, { from: 1820, to: 2600, y: GROUND, kind: "ground" }],
  [{ from: 0, to: 600, y: GROUND, kind: "ground" }, { from: 600, to: 1000, y: STEP, kind: "ground" }, { from: 1000, to: 1350, y: GROUND, kind: "ground" }, { from: 1465, to: 2000, y: GROUND, kind: "ground" }, { from: 2000, to: 2320, y: GROUND, kind: "bridge" }, { from: 2320, to: 2600, y: GROUND, kind: "ground" }],
  [{ from: 0, to: 900, y: GROUND, kind: "ground" }, { from: 1010, to: 1600, y: GROUND, kind: "ground" }, { from: 1600, to: 2000, y: STEP, kind: "ground" }, { from: 2000, to: 2600, y: GROUND, kind: "ground" }],
];
/* One-way ledges, and turrets (on ledges or raised blocks). */
const LEDGES: [number, number, number][] = [
  [600, 820, 340], [1700, 1900, 330], [2600 + 300, 2600 + 520, 340], [2600 + 1100, 2600 + 1320, 320],
  [5200 + 1150, 5200 + 1330, 330], [5200 + 2380, 5200 + 2560, 340], [7800 + 400, 7800 + 620, 330], [7800 + 1200, 7800 + 1420, 340],
];
const TURRETS: [number, number][] = [
  [760, 340], [2250, STEP], [2600 + 460, 340], [2600 + 1260, 320], [5200 + 800, STEP],
  [5200 + 1290, 330], [7800 + 560, 330], [7800 + 1800, STEP], [7800 + 1380, 340],
];

const SEGMENTS: Seg[] = [
  ...ZONE_PLAN.flatMap((z, i) => z.map((s) => ({ ...s, from: s.from + i * ZONE_W, to: s.to + i * ZONE_W }))),
  { from: PLAY_W, to: LEVEL_W, y: GROUND, kind: "ground" },
];

/* ─────────────────────────── types ─────────────────────────── */

type Pad = { left: boolean; right: boolean; up: boolean; down: boolean; jump: boolean; shoot: boolean; swap: boolean; pick: number };
type Hero = {
  id: 1 | 2;
  body: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  gun: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Arc;
  facing: 1 | -1;
  weapon: Weapon;
  lives: number;
  continues: number;
  dead: boolean;
  invulnUntil: number;
  rapid: boolean;
  spread: boolean;
  nextShot: number;
  prev: Pad;
  aim: number;
  prone: boolean;
};
type GradedFoe = {
  index: number;
  kind: ThreatKind;
  firstHit: Weapon | null;
  done: boolean;
  parts: Phaser.Physics.Arcade.Sprite[];
  tag: Phaser.GameObjects.Text;
  born: number;
};

export class StrikeScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];
  private difficulty: Difficulty = "easy";
  private d: (typeof DIFF)[Difficulty] = DIFF.easy;

  private heroes: Hero[] = [];
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private bridges!: Phaser.Physics.Arcade.StaticGroup;
  private ledges!: Phaser.Physics.Arcade.StaticGroup;
  private shots!: Phaser.Physics.Arcade.Group;
  private enemyShots!: Phaser.Physics.Arcade.Group;
  private grunts!: Phaser.Physics.Arcade.Group;
  private foes!: Phaser.Physics.Arcade.Group;
  private turrets: { base: Phaser.GameObjects.Image; barrel: Phaser.GameObjects.Image; hp: number; next: number; hit: Phaser.Physics.Arcade.Image }[] = [];
  private items!: Phaser.Physics.Arcade.Group;
  private pods: { img: Phaser.GameObjects.Image; y0: number; t: number; trojan: GradedFoe | null }[] = [];
  private bridgeState = new Map<number, "intact" | "falling">();
  /** Blown-out bridge pieces [from, to]; the gap stays jumpable. */
  private holes: [number, number][] = [];

  private threats: Threat[] = [];
  private nextThreat = 0;
  private graded: GradedFoe[] = [];
  private resolved = new Set<number>();
  /** The first defense that hit each threat (or X), for the review at the end. */
  private firstBy = new Map<number, Weapon | "X">();
  /* Practice round (never graded): a virus numbered -1. */
  private practice: Practice | null = null;
  private seen = new Set<ThreatKind>();
  private right = 0;
  private wrong = 0;
  private escaped = 0;

  private viewLeft = 0;
  private viewW = 960;
  private zone = -1;
  private nextGrunt = 0;
  private nextPod = 0;
  private arena = false;
  private boss: { gate: Phaser.GameObjects.Image; core: Phaser.Physics.Arcade.Image; coreHp: number; cannons: { img: Phaser.Physics.Arcade.Image; barrel: Phaser.GameObjects.Image; hp: number; next: number }[]; nextGrunt: number; nextSpread: number; coreBar: Phaser.GameObjects.Rectangle } | null = null;
  private finished = false;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private hud: Phaser.GameObjects.GameObject[] = [];
  private hudSlots: Record<1 | 2, { slots: Phaser.GameObjects.Container[]; lives: Phaser.GameObjects.Text }> = {} as never;
  private banner!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;
  private hudAt = 0;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "ns-play" });
  }

  /* ─────────────────────────── setup ─────────────────────────── */

  create() {
    makeEnemyTextures(this);
    makeTextures(this);
    this.wire();
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    if (!this.cfg.seed) {
      this.add.text(480, 270, "Loading the mission…", { fontFamily: "Inter, sans-serif", fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }

    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.d = DIFF[this.difficulty];
    this.threats = makeThreats(this.cfg.seed, this.difficulty);
    for (const [i, w] of saved.calls) {
      if (i >= this.threats.length) continue;
      this.resolved.add(i);
      this.firstBy.set(i, w);
      if (w === THREATS[this.threats[i].kind].counter) this.right++;
      else if (w === "X") this.escaped++;
      else this.wrong++;
    }
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);

    this.physics.world.setBounds(0, -400, LEVEL_W, VIEW_H + 800);
    this.buildStage();
    this.buildGroups();
    this.keys = this.input.keyboard!.addKeys(
      "W,A,S,D,UP,DOWN,LEFT,RIGHT,J,K,L,ONE,TWO,THREE,FOUR,PERIOD,FORWARD_SLASH,COMMA,ENTER,SPACE"
    ) as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.gamepad?.on("connected", () => undefined);

    this.banner = this.add.text(0, 0, "", { fontFamily: "Inter, sans-serif", fontSize: "30px", fontStyle: "800", color: NEON.white })
      .setOrigin(0.5).setScrollFactor(0).setDepth(60).setAlpha(0).setShadow(0, 0, NEON.cyan, 16, true, true).setResolution(2);
    this.feed = this.add.text(0, 0, "", { fontFamily: "Inter, sans-serif", fontSize: "16px", fontStyle: "700", color: NEON.white, align: "center" })
      .setOrigin(0.5, 0).setScrollFactor(0).setDepth(60).setAlpha(0).setWordWrapWidth(720).setStroke("#03050f", 5).setResolution(2);
    this.addHero(1);
    this.placeHud();
    if (this.resolved.size === 0) this.startPractice();
    this.status();
    this.bridge.emit("ready", undefined);
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const h = this.heroes[0];
    const x0 = h.body.x;
    let jumped = false;
    let switched = false;
    const pg = () => this.graded.find((g) => g.index === -1) ?? null;
    this.practice = new Practice(this, [
      { text: "Move with ← → (or A D). K jumps, J shoots; hold ↑ or a diagonal to aim. Try moving and jumping.", at: () => ({ x: h.body.x, y: h.body.y - 70 }), done: () => {
        if (!h.body.body.blocked.down) jumped = true;
        return Math.abs(h.body.x - x0) > 140 && jumped;
      } },
      { text: "Your four guns are Module 1's defenses: Antivirus, Firewall, IPS and VPN (the icons in your HUD). Switch with L, or pick one with 1–4. Try it.", done: () => (switched ||= h.weapon !== "AV") || Boolean(pg()) },
      {
        text: "A practice threat: a VIRUS (malicious code that attaches to files and programs). Antivirus stops viruses. Pick Antivirus (1) and shoot it (J). In the real run, the FIRST defense that hits each threat is its grade, and the wrong one does nothing.",
        enter: () => this.spawnThreat(-1, { kind: "virus", at: 0 } as Threat, this.viewLeft + this.viewW),
        at: () => {
          const g = pg();
          const p = g?.parts.find((x) => x.active);
          return p ? { x: p.x, y: p.y - 50 } : null;
        },
        done: () => Boolean(pg()?.done),
      },
    ], () => {
      this.practice = null;
      const g = pg();
      if (g && !g.done) {
        g.done = true;
        g.tag.destroy();
        for (const p of g.parts) if (p.active) p.destroy();
      }
      this.graded = this.graded.filter((x) => x.index !== -1);
      this.say("The real mission starts now: the first defense that hits each threat is graded.", "#ffe27a", 3600);
    });
  }

  private wire() {
    this.unsubs.push(
      this.bridge.on("set-input", ({ enabled }) => {
        this.inputOn = enabled;
      }),
      this.bridge.on("set-ready", ({ ready }) => {
        this.ready = ready;
      })
    );
    const off = () => {
      this.unsubs.forEach((u) => u());
      this.unsubs = [];
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    this.events.once(Phaser.Scenes.Events.DESTROY, off);
  }

  private fit() {
    const cam = this.cameras.main;
    const zoom = Phaser.Math.Clamp(this.scale.height / (VIEW_H - VIEW_TOP), 0.4, 3);
    cam.setZoom(zoom);
    this.viewW = Math.min(LEVEL_W, this.scale.width / zoom);
    this.centerCamera();
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
    this.placeHud();
  }

  private centerCamera() {
    this.cameras.main.centerOn(this.viewLeft + this.viewW / 2, (VIEW_H + VIEW_TOP) / 2);
  }

  /** Screen pixels → the position a scrollFactor-0 object needs under zoom. */
  private screen(sx: number, sy: number): [number, number] {
    const cam = this.cameras.main;
    const cx = cam.width / 2;
    const cy = cam.height / 2;
    return [cx + (sx - cx) / cam.zoom, cy + (sy - cy) / cam.zoom];
  }

  /* ─────────────────────────── building the stage ─────────────────────────── */

  private buildStage() {
    /* Sky, a drifting network and a skyline per zone. */
    for (let i = 0; i < 5; i++) {
      const x = i * ZONE_W;
      const w = i < 4 ? ZONE_W : ARENA_W;
      this.add.image(x, -200, `ns-sky-${i}`).setOrigin(0, 0).setDisplaySize(w, VIEW_H + 400).setDepth(-40);
      this.add.tileSprite(x, GROUND - 320, w, 320, `ns-city-${i}`).setOrigin(0, 0).setDepth(-20).setAlpha(0.85);
    }
    this.add.tileSprite(0, 0, 4000, 360, "ns-net").setOrigin(0, 0).setScrollFactor(0).setDepth(-30).setName("net");

    this.solids = this.physics.add.staticGroup();
    this.bridges = this.physics.add.staticGroup();
    this.holes = [];
    this.ledges = this.physics.add.staticGroup();
    const zoneOf = (x: number) => Math.min(4, Math.floor(x / ZONE_W));
    SEGMENTS.forEach((s, si) => {
      if (s.kind === "bridge") {
        this.bridgeState.set(si, "intact");
        for (let x = s.from; x < s.to; x += 64) {
          const b = this.bridges.create(x + 32, s.y + 9, "ns-bridge") as Phaser.Physics.Arcade.Sprite;
          b.setData("seg", si).setDepth(-3);
          b.refreshBody();
        }
        return;
      }
      /* Floor in slices so each zone keeps its own look. */
      let x = s.from;
      while (x < s.to) {
        const z = zoneOf(x);
        const end = Math.min(s.to, z < 4 ? (z + 1) * ZONE_W : LEVEL_W);
        this.add.tileSprite(x, s.y, end - x, VIEW_H - s.y + 220, `ns-floor-${z}`).setOrigin(0, 0).setDepth(-5);
        x = end;
      }
      const body = this.solids.create((s.from + s.to) / 2, s.y + 200, "ns-px") as Phaser.Physics.Arcade.Sprite;
      body.setVisible(false).setDisplaySize(s.to - s.from, 400).refreshBody();
    });
    for (const [a, b, y] of LEDGES) {
      this.add.tileSprite(a, y, b - a, 16, "ns-ledge").setOrigin(0, 0).setDepth(-4);
      const l = this.ledges.create((a + b) / 2, y + 6, "ns-px") as Phaser.Physics.Arcade.Sprite;
      l.setVisible(false).setDisplaySize(b - a, 12).refreshBody();
    }
  }

  private buildGroups() {
    this.shots = this.physics.add.group({ allowGravity: false });
    this.enemyShots = this.physics.add.group({ allowGravity: false });
    this.grunts = this.physics.add.group();
    this.foes = this.physics.add.group();
    this.items = this.physics.add.group();
    for (const g of [this.grunts, this.items]) {
      this.physics.add.collider(g, this.solids);
      this.physics.add.collider(g, this.bridges);
    }
    this.physics.add.collider(this.items, this.ledges);
    const walks = (a: unknown, b: unknown) => {
      const f = (this.foes.contains(a as Phaser.GameObjects.GameObject) ? a : b) as Phaser.Physics.Arcade.Sprite;
      return f.getData("walks") === true;
    };
    this.physics.add.collider(this.foes, this.solids, undefined, walks);
    this.physics.add.collider(this.foes, this.bridges, undefined, walks);

    this.physics.add.overlap(this.shots, this.grunts, (a, b) => {
      const { shot, other } = this.split(a, b);
      this.spend(shot);
      this.killGrunt(other);
    });
    this.physics.add.overlap(this.shots, this.foes, (a, b) => {
      const { shot, other } = this.split(a, b);
      this.hitFoe(shot, other);
    });

    for (const [x, y] of TURRETS) {
      const base = this.add.image(x, y - 22, "ns-turret").setDepth(2).setScale(ART_SCALE);
      const barrel = this.add.image(x, y - 22, "ns-barrel").setOrigin(0.1, 0.5).setDepth(3).setScale(ART_SCALE);
      const hit = this.physics.add.staticImage(x, y - 22, "ns-px").setVisible(false).setDisplaySize(40, 40).refreshBody();
      const t = { base, barrel, hp: 6, next: 0, hit };
      this.turrets.push(t);
      this.physics.add.overlap(this.shots, hit, (a, b) => {
        this.spend(this.split(a, b).shot);
        if (t.hp <= 0) return;
        t.hp--;
        this.flash(base);
        if (t.hp <= 0) {
          this.boom(x, y - 22, 0xff3d71, 26);
          this.sfx("explode");
          base.setAlpha(0.25);
          barrel.destroy();
          hit.destroy();
          if (Math.random() < 0.5) this.dropItem(x, y - 40);
        }
      });
    }
  }

  /* ─────────────────────────── heroes ─────────────────────────── */

  private addHero(id: 1 | 2) {
    const x = this.safeX(this.viewLeft + 110 + (id - 1) * 50);
    const s = this.physics.add.sprite(x, -40, `ns-${id === 1 ? "p1" : "p2"}`, `p${id}-stand`).setDepth(10);
    s.setScale(ART_SCALE);
    s.body.setSize(40, 100).setOffset(28, 26);
    this.physics.add.collider(s, this.solids);
    this.physics.add.collider(s, this.bridges);
    this.physics.add.collider(s, this.ledges, undefined, (a, b) => {
      const ledge = (a === s ? b : a) as Phaser.Physics.Arcade.Sprite;
      return s.body.velocity.y >= 0 && s.body.bottom <= ledge.body!.top + 14 && !this.dropping(s);
    });
    const gun = this.add.image(x, 0, `ns-gun-p${id}`).setOrigin(0.15, 0.5).setDepth(11).setScale(ART_SCALE);
    const ring = this.add.circle(x, 0, 34).setStrokeStyle(2, 0xc58bff).setDepth(12).setVisible(false);
    const hero: Hero = {
      id, body: s, gun, ring, facing: 1, weapon: "AV", lives: 3, continues: 0, dead: false,
      invulnUntil: this.time.now + 2000, rapid: false, spread: false, nextShot: 0,
      prev: { left: false, right: false, up: false, down: false, jump: false, shoot: false, swap: false, pick: 0 },
      aim: 0, prone: false,
    };
    this.heroes.push(hero);
    this.physics.add.overlap(s, this.grunts, () => this.hurt(hero));
    this.physics.add.overlap(s, this.foes, () => this.hurt(hero));
    this.physics.add.overlap(s, this.enemyShots, (a, b) => {
      (a === s ? b : a) && ((a === s ? b : a) as Phaser.GameObjects.GameObject).destroy();
      this.hurt(hero);
    });
    this.physics.add.overlap(s, this.items, (a, b) => this.takeItem(hero, (a === s ? b : a) as Phaser.Physics.Arcade.Image));
    this.buildHud(id);
    if (id === 2) this.say("Player 2 joined!", NEON.p2);
  }

  private dropping(h: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody) {
    return (h.getData("dropUntil") ?? 0) > this.time.now;
  }

  private read(id: 1 | 2): Pad {
    const k = this.keys;
    const two = this.heroes.length > 1;
    const gp = this.input.gamepad?.getPad(id - 1);
    const stick = (axis: number) => (gp?.axes[axis] ? gp.axes[axis].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    let pick = 0;
    if (id === 1) {
      const t = this.bridge.input;
      if (k.ONE.isDown) pick = 1;
      else if (k.TWO.isDown) pick = 2;
      else if (k.THREE.isDown) pick = 3;
      else if (k.FOUR.isDown) pick = 4;
      return {
        left: k.A.isDown || (!two && k.LEFT.isDown) || t.x < -0.35 || stick(0) < -0.4 || btn(14),
        right: k.D.isDown || (!two && k.RIGHT.isDown) || t.x > 0.35 || stick(0) > 0.4 || btn(15),
        up: k.W.isDown || (!two && k.UP.isDown) || t.y < -0.35 || stick(1) < -0.4 || btn(12),
        down: k.S.isDown || (!two && k.DOWN.isDown) || t.y > 0.45 || stick(1) > 0.4 || btn(13),
        jump: k.K.isDown || k.SPACE.isDown || t.y < -0.75 || btn(0),
        shoot: k.J.isDown || this.bridge.consumeInteract() || btn(2) || btn(1),
        swap: k.L.isDown || btn(3),
        pick,
      };
    }
    return {
      left: k.LEFT.isDown || stick(0) < -0.4 || btn(14),
      right: k.RIGHT.isDown || stick(0) > 0.4 || btn(15),
      up: k.UP.isDown || stick(1) < -0.4 || btn(12),
      down: k.DOWN.isDown || stick(1) > 0.4 || btn(13),
      jump: k.FORWARD_SLASH.isDown || btn(0),
      shoot: k.PERIOD.isDown || k.ENTER.isDown || btn(2) || btn(1),
      swap: k.COMMA.isDown || btn(3),
      pick: 0,
    };
  }

  private hurt(h: Hero) {
    if (h.dead || this.time.now < h.invulnUntil || this.finished) return;
    this.die(h);
  }

  private die(h: Hero) {
    h.dead = true;
    const diedAt = h.body.x;
    this.boom(h.body.x, h.body.y, h.id === 1 ? 0x00f5a0 : 0xff9a3d, 34);
    this.cameras.main.shake(160, 0.006);
    this.sfx("hurt");
    h.body.setVisible(false).disableBody(false, false);
    h.gun.setVisible(false);
    h.ring.setVisible(false);
    h.rapid = false;
    h.spread = false;
    h.lives--;
    if (h.lives < 0) {
      h.lives = 3;
      h.continues++;
      this.say(`Player ${h.id}: CONTINUE`, NEON.amber, 1600);
    }
    this.updateHud();
    this.time.delayedCall(1300, () => {
      if (!h.body.scene) return;
      const x = this.respawnX(diedAt);
      h.body.enableBody(true, x, -30, true, true);
      h.body.setVelocity(0, 0);
      h.gun.setVisible(true);
      h.dead = false;
      h.invulnUntil = this.time.now + 2400;
    });
  }

  /** Drop back in where you died, never behind a pit or a blown bridge:
      if a hole is on screen near you, you land on its far side. */
  private respawnX(diedAt: number) {
    const left = this.viewLeft + 110;
    const right = this.viewLeft + this.viewW - 80;
    let x = Phaser.Math.Clamp(diedAt, left, right);
    const holes: [number, number][] = [...this.holes];
    for (let i = 1; i < SEGMENTS.length; i++) {
      const gap = SEGMENTS[i].from - SEGMENTS[i - 1].to;
      if (gap > 0) holes.push([SEGMENTS[i - 1].to, SEGMENTS[i].from]);
    }
    for (const [a, b] of holes.sort((p, q) => p[0] - q[0])) {
      if (b < this.viewLeft || a > right) continue;
      if (a <= x + 220 && b + 40 <= right) x = Math.max(x, b + 40);
    }
    return Math.min(this.safeX(Math.min(x, right)), this.viewLeft + this.viewW - 40);
  }

  /** Nearest x at or after this one with solid ground under it. */
  private safeX(x: number) {
    for (let k = 0; k < 40; k++) {
      const gx = x + k * 30;
      if (this.groundAt(gx) !== null) return gx;
    }
    return x;
  }

  private groundAt(x: number): number | null {
    for (let i = 0; i < SEGMENTS.length; i++) {
      const s = SEGMENTS[i];
      if (x < s.from || x > s.to) continue;
      if (s.kind === "bridge" && this.holes.some(([a, b]) => x >= a && x <= b)) return null;
      return s.y;
    }
    return null;
  }

  private takeItem(h: Hero, it: Phaser.Physics.Arcade.Image) {
    const kind = it.getData("kind") as "R" | "S" | "B" | "1UP";
    it.destroy();
    if (kind === "R") h.rapid = true;
    else if (kind === "S") h.spread = true;
    else if (kind === "B") {
      h.invulnUntil = this.time.now + 9000;
      h.ring.setVisible(true);
      this.time.delayedCall(9000, () => h.ring.setVisible(false));
    } else h.lives = Math.min(9, h.lives + 1);
    this.sfx("power");
    this.say(
      kind === "R" ? "R · Rapid fire" : kind === "S" ? "S · Spread shot" : kind === "B" ? "B · Barrier: 9 s untouchable" : "1UP · Extra life",
      NEON.white,
      1300
    );
    this.updateHud();
  }

  private dropItem(x: number, y: number) {
    const kinds = ["R", "S", "B", "1UP"] as const;
    const kind = kinds[Math.random() < 0.12 ? 3 : Math.floor(Math.random() * 3)];
    const it = this.items.create(x, y, `ns-item-${kind}`) as Phaser.Physics.Arcade.Image;
    it.setScale(ART_SCALE);
    it.setData("kind", kind).setVelocity(Phaser.Math.Between(-40, 40), -260).setDepth(8);
    this.time.delayedCall(15000, () => it.active && it.destroy());
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, dt: number) {
    if (!this.threats.length || this.finished) return;
    const playing = this.ready && this.inputOn;

    for (const h of this.heroes) this.moveHero(h, time, playing);
    if (!playing) return;

    this.practice?.update();
    this.scroll();
    if (!this.practice?.active) this.spawn(time);
    this.moveFoes(time, dt);
    this.movePods(dt);
    this.turretsFire(time);
    this.bridgesCheck();
    if (this.boss) this.bossAct(time);
    this.trim();
    (this.children.getByName("net") as Phaser.GameObjects.TileSprite | null)?.setTilePosition(this.viewLeft * 0.15, 0);
    if (time > this.hudAt) {
      this.hudAt = time + 300;
      this.status();
    }
  }

  private moveHero(h: Hero, time: number, playing: boolean) {
    const s = h.body;
    h.ring.setPosition(s.x, s.y);
    if (h.dead) return;
    if (!playing) {
      s.setVelocityX(0);
      return;
    }
    if (s.y > VIEW_H + 80) {
      this.die(h);
      return;
    }
    const p = this.read(h.id);
    const onFloor = s.body.blocked.down || s.body.touching.down;

    /* Weapon: next (edge-triggered) or a number key. */
    if (p.swap && !h.prev.swap) this.setWeapon(h, WEAPONS[(WEAPONS.indexOf(h.weapon) + 1) % WEAPONS.length]);
    if (p.pick && p.pick !== h.prev.pick) this.setWeapon(h, WEAPONS[p.pick - 1]);

    /* Prone: ↓ on the ground, no running. Down + jump on a ledge drops through. */
    h.prone = onFloor && p.down && !p.left && !p.right;
    if (h.prone && p.jump && !h.prev.jump) {
      s.setData("dropUntil", time + 260);
      s.setY(s.y + 4);
    } else if (p.jump && !h.prev.jump && onFloor) {
      s.setVelocityY(JUMP_V);
      this.sfx("jump");
    }

    let vx = 0;
    if (!h.prone) {
      if (p.left) vx -= RUN;
      if (p.right) vx += RUN;
    }
    if (p.left !== p.right) h.facing = p.left ? -1 : 1;
    s.setVelocityX(vx);

    /* Contra edges: no going back, nobody past the boss gate. */
    const minX = this.viewLeft + 16;
    const maxX = this.boss ? this.boss.gate.x - 150 : this.viewLeft + this.viewW - 16;
    if (s.x < minX) s.setX(minX);
    if (s.x > maxX) s.setX(maxX);

    /* Aim: 8 directions. */
    const f = h.facing;
    let aim: number;
    if (p.up && (p.left || p.right)) aim = f > 0 ? -Math.PI / 4 : (-3 * Math.PI) / 4;
    else if (p.up) aim = -Math.PI / 2;
    else if (p.down && !onFloor && (p.left || p.right)) aim = f > 0 ? Math.PI / 4 : (3 * Math.PI) / 4;
    else if (p.down && !onFloor) aim = Math.PI / 2;
    else if (p.down && (p.left || p.right)) aim = f > 0 ? Math.PI / 4 : (3 * Math.PI) / 4;
    else aim = f > 0 ? 0 : Math.PI;
    h.aim = aim;

    /* Look: somersault in the air, prone, run cycle. */
    const air = !onFloor;
    const frame = air ? "jump" : h.prone ? "prone" : vx ? `run${Math.floor(time / 90) % 4}` : "stand";
    s.setFrame(`p${h.id}-${frame}`);
    s.setFlipX(f < 0 && !air);
    s.setRotation(air ? (time / 70) * f : 0);
    s.setAlpha(time < h.invulnUntil && !h.ring.visible ? (Math.floor(time / 70) % 2 ? 0.4 : 1) : 1);
    const gunY = h.prone ? s.y + 23 : air ? s.y + 6 : s.y - 3;
    h.gun.setPosition(s.x, gunY).setRotation(aim).setFlipY(Math.abs(aim) > Math.PI / 2);
    h.gun.setTint(WEAPON_INFO[h.weapon].color);

    if (p.shoot && time >= h.nextShot) this.fire(h, time, gunY);
    h.prev = p;
  }

  private setWeapon(h: Hero, w: Weapon) {
    if (h.weapon === w) return;
    h.weapon = w;
    this.sfx("reload");
    this.updateHud();
  }

  private fire(h: Hero, time: number, gunY: number) {
    const w = h.weapon;
    const gap = w === "IPS" ? 95 : w === "VPN" ? 260 : w === "FW" ? 230 : 160;
    h.nextShot = time + gap * (h.rapid ? 0.6 : 1);
    const angles = h.spread ? [-0.26, -0.13, 0, 0.13, 0.26] : [0];
    const tipX = h.body.x + Math.cos(h.aim) * 30;
    const tipY = gunY + Math.sin(h.aim) * 30;
    for (const da of angles) {
      const a = h.aim + da;
      const b = this.shots.create(tipX, tipY, `ns-b-${w}`) as Phaser.Physics.Arcade.Image;
      b.setDepth(9).setRotation(w === "FW" ? 0 : a).setData("w", w).setData("born", time).setData("pierce", w === "FW" || w === "VPN");
      if (w === "FW") b.setRotation(a);
      b.setVelocity(Math.cos(a) * BULLET * (w === "VPN" ? 1.25 : 1), Math.sin(a) * BULLET * (w === "VPN" ? 1.25 : 1));
      b.setBlendMode(Phaser.BlendModes.ADD);
    }
    /* muzzle flash */
    const m = this.add.circle(tipX, tipY, 7, WEAPON_INFO[w].color, 0.9).setDepth(12).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: m, alpha: 0, scale: 1.8, duration: 90, onComplete: () => m.destroy() });
    this.sfx("shoot");
  }

  /** Phaser may hand overlap pairs over in either order: find the player shot. */
  private split(a: unknown, b: unknown) {
    const isShot = (o: unknown) => this.shots.contains(o as Phaser.GameObjects.GameObject);
    return isShot(a)
      ? { shot: a as Phaser.Physics.Arcade.Image, other: b as Phaser.Physics.Arcade.Sprite }
      : { shot: b as Phaser.Physics.Arcade.Image, other: a as Phaser.Physics.Arcade.Sprite };
  }

  private spend(s: Phaser.Physics.Arcade.Image) {
    if (!s.getData("pierce")) s.destroy();
  }

  private trim() {
    const now = this.time.now;
    for (const g of [this.shots, this.enemyShots]) {
      for (const b of g.getChildren() as Phaser.Physics.Arcade.Image[]) {
        const old = now - (b.getData("born") ?? now) > 1800;
        if (old || b.x < this.viewLeft - 60 || b.x > this.viewLeft + this.viewW + 60 || b.y < VIEW_TOP - 60 || b.y > VIEW_H + 40) b.destroy();
      }
    }
    for (const g of this.grunts.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      if (g.y > VIEW_H + 100 || g.x < this.viewLeft - 120) g.destroy();
    }
  }

  private scroll() {
    const alive = this.heroes.filter((h) => !h.dead);
    if (alive.length === 0) return;
    const lead = Math.max(...alive.map((h) => h.body.x));
    let cap = this.arena ? LEVEL_W - this.viewW : PLAY_W - this.viewW * 0.55;
    /* Contra screen lock: a live threat on screen stops the scroll, so
       threats are dealt with, not outrun. */
    for (const g of this.graded) {
      if (g.done) continue;
      for (const p of g.parts) if (p.active && p.x < this.viewLeft + this.viewW) cap = Math.min(cap, Math.max(this.viewLeft, p.x - 70));
    }
    const target = Phaser.Math.Clamp(lead - this.viewW * 0.4, 0, Math.max(0, cap));
    if (target > this.viewLeft) this.viewLeft = target;
    this.centerCamera();

    const z = Math.min(3, Math.floor((this.viewLeft + this.viewW / 2) / ZONE_W));
    if (z !== this.zone && !this.arena) {
      this.zone = z;
      this.flashBanner(`STAGE ${z + 1} · ${ZONE_LOOK[z].name.toUpperCase()}`);
    }
    if (!this.arena && this.nextThreat >= this.threats.length && this.graded.every((g) => g.done) && this.pods.every((p) => !p.trojan) && lead > PLAY_W - this.viewW * 0.5) {
      this.enterArena();
    }
  }

  /* ─────────────────────────── spawning ─────────────────────────── */

  private spawn(time: number) {
    const right = this.viewLeft + this.viewW;
    /* Graded threats, in run order. */
    while (this.nextThreat < this.threats.length && right >= this.threats[this.nextThreat].at * PLAY_W) {
      const i = this.nextThreat++;
      if (this.resolved.has(i)) continue;
      this.spawnThreat(i, this.threats[i], right);
    }
    /* Grunts run in from the right (and now and then from behind). */
    if (!this.arena && time > this.nextGrunt) {
      this.nextGrunt = time + this.d.gruntEvery * (0.6 + Math.random() * 0.8);
      const behind = Math.random() < 0.15;
      const x = behind ? this.viewLeft - 20 : right + 30;
      const gy = this.groundAt(x);
      if (gy !== null && x < PLAY_W - 100) this.spawnGrunt(x, gy - 40, behind ? 1 : -1);
    }
    /* A capsule flies by every so often. */
    if (!this.arena && time > this.nextPod) {
      this.nextPod = time + 11000 + Math.random() * 6000;
      this.addPod(right + 30, 150 + Math.random() * 90, null);
    }
  }

  private spawnGrunt(x: number, y: number, dir: 1 | -1) {
    const g = this.grunts.create(x, y, "ns-grunt", "grunt-0") as Phaser.Physics.Arcade.Sprite;
    g.setScale(ART_SCALE).setDepth(7).setData("dir", dir).setData("next", this.time.now + 1500 + Math.random() * 1500).setFlipX(dir > 0);
    (g.body as Phaser.Physics.Arcade.Body).setSize(40, 100).setOffset(28, 26);
    return g;
  }

  private killGrunt(g: Phaser.Physics.Arcade.Sprite) {
    if (!g.active) return;
    this.boom(g.x, g.y, 0xff3d71, 16);
    this.sfx("explode");
    if (Math.random() < 0.06) this.dropItem(g.x, g.y - 20);
    g.destroy();
  }

  private addPod(x: number, y: number, trojan: GradedFoe | null) {
    const img = this.add.image(x, y, trojan ? "ns-pod-trojan" : "ns-pod").setDepth(8).setScale(ART_SCALE);
    this.pods.push({ img, y0: y, t: Math.random() * 6, trojan });
  }

  private movePods(dt: number) {
    const shots = this.shots.getChildren() as Phaser.Physics.Arcade.Image[];
    for (const p of this.pods) {
      if (!p.img.active) continue;
      p.t += dt / 1000;
      p.img.x -= (110 * dt) / 1000;
      p.img.y = p.y0 + Math.sin(p.t * 2.2) * 40;
      const near = this.heroes.some((h) => !h.dead && Math.abs(h.body.x - p.img.x) < 200);
      const hit = shots.find((s) => s.active && Math.abs(s.x - p.img.x) < 24 && Math.abs(s.y - p.img.y) < 16);
      if (p.trojan && (hit || near || p.img.x < this.viewLeft + this.viewW * 0.35)) {
        /* The disguise drops: a Trojan horse. The shot that revealed it is its first hit. */
        if (hit) {
          p.trojan.firstHit ??= hit.getData("w") as Weapon;
          this.spend(hit);
        }
        this.revealTrojan(p.trojan, p.img.x, p.img.y);
        p.img.destroy();
        continue;
      }
      if (hit) {
        this.spend(hit);
        this.boom(p.img.x, p.img.y, 0xe9fbff, 14);
        this.dropItem(p.img.x, p.img.y);
        this.sfx("break");
        p.img.destroy();
        continue;
      }
      if (p.img.x < this.viewLeft - 60) {
        if (p.trojan) this.resolve(p.trojan, "X");
        p.img.destroy();
      }
    }
    this.pods = this.pods.filter((p) => p.img.active);
  }

  /* ─────────────────────────── graded threats ─────────────────────────── */

  private spawnThreat(index: number, t: Threat, right: number) {
    const info = THREATS[t.kind];
    const g: GradedFoe = { index, kind: t.kind, firstHit: null, done: false, parts: [], tag: null as unknown as Phaser.GameObjects.Text, born: this.time.now };
    g.tag = this.add.text(0, 0, info.name, { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "700", color: "#ffd3e2" })
      .setOrigin(0.5, 1).setDepth(13).setResolution(2).setStroke("#03050f", 3);
    this.graded.push(g);
    if (!this.seen.has(t.kind)) {
      this.seen.add(t.kind);
      this.say(`NEW THREAT · ${info.name.toUpperCase()}: ${info.line}`, "#ffd3e2", 3200);
      this.sfx("alarm");
    }

    const add = (x: number, y: number, key: string, hp: number, walks: boolean, frame?: string) => {
      const sp = this.foes.create(x, y, key, frame) as Phaser.Physics.Arcade.Sprite;
      sp.setScale(ART_SCALE).setDepth(9).setData("hp", hp).setData("g", g).setData("walks", walks);
      (sp.body as Phaser.Physics.Arcade.Body).setAllowGravity(walks);
      g.parts.push(sp);
      return sp;
    };
    const gy = (x: number) => (this.groundAt(x) ?? GROUND) - 30;
    switch (t.kind) {
      case "virus":
        (add(right + 30, 260 + Math.random() * 80, "ns-virus", 3, false, "virus-0").setData("y0", 300).body as Phaser.Physics.Arcade.Body).setSize(64, 64);
        break;
      case "worm": {
        const w = add(right + 40, gy(right + 40) - 10, "ns-worm", 3, true, "worm-0");
        (w.body as Phaser.Physics.Arcade.Body).setSize(112, 44);
        w.setData("splits", 0);
        break;
      }
      case "trojan":
        this.graded.pop();
        this.graded.push(g);
        g.tag.setVisible(false);
        this.addPod(right + 30, 170 + Math.random() * 60, g);
        break;
      case "spyware":
        (add(right - 80, 150 + Math.random() * 60, "ns-spyware", 3, false, "spyware-0").setAlpha(0.3).setData("next", this.time.now + 1500).body as Phaser.Physics.Arcade.Body).setSize(64, 60);
        break;
      case "hacker": {
        const h = add(right + 30, gy(right + 30) - 20, "ns-hacker", 3, true, "hacker-0");
        (h.body as Phaser.Physics.Arcade.Body).setSize(40, 100).setOffset(28, 26);
        h.setData("next", this.time.now + 1200);
        break;
      }
      case "dos":
        for (let k = 0; k < 8; k++) {
          const sp = add(right + 40 + (k % 4) * 26, 200 + Math.floor(k / 4) * 40, "ns-dos", 3, false, "dos-0");
          sp.setData("off", k * 0.6);
        }
        break;
      case "zeroday":
        (add(right - 120, 220, "ns-zeroday", 6, false, "zeroday-0").setData("next", this.time.now + 800).setData("shoot", this.time.now + 2000).body as Phaser.Physics.Arcade.Body).setSize(70, 90);
        break;
      case "eavesdropper": {
        /* A spider bot on a tap line; it follows you along the cables. */
        const e = add(right - 170, 120, "ns-eaves", 6, false, "eaves-0").setData("next", this.time.now + 1800);
        (e.body as Phaser.Physics.Arcade.Body).setSize(80, 56);
        break;
      }
    }
  }

  private revealTrojan(g: GradedFoe, x: number, y: number) {
    this.boom(x, y, 0xff2d6f, 18);
    this.sfx("spotted");
    this.say("It was a Trojan horse!", "#ffd3e2", 1500);
    g.tag.setVisible(true);
    g.born = this.time.now;
    const sp = this.foes.create(x, y, "ns-trojan", "trojan-0") as Phaser.Physics.Arcade.Sprite;
    sp.setScale(ART_SCALE).setDepth(9).setData("hp", g.firstHit === "AV" ? 1 : 3).setData("g", g).setData("walks", true);
    (sp.body as Phaser.Physics.Arcade.Body).setSize(96, 100).setOffset(16, 24);
    g.parts.push(sp);
  }

  private hitFoe(shot: Phaser.Physics.Arcade.Image, f: Phaser.Physics.Arcade.Sprite) {
    if (!f.active || !shot.active) return;
    const g = f.getData("g") as GradedFoe;
    if (g.done) return;
    /* A piercing shot hits each foe once. */
    const hitIds = (shot.getData("hits") as Set<Phaser.GameObjects.GameObject> | undefined) ?? new Set();
    if (hitIds.has(f)) return;
    hitIds.add(f);
    shot.setData("hits", hitIds);
    const w = shot.getData("w") as Weapon;
    this.spend(shot);
    g.firstHit ??= w;
    const counter = THREATS[g.kind].counter;
    const dmg = w === counter ? RIGHT_DMG : WRONG_DMG;
    const hp = (f.getData("hp") as number) - dmg;
    f.setData("hp", hp);
    this.flash(f);
    if (w !== counter) {
      this.floatText(f.x, f.y - 24, "IMMUNE", "#ffffff");
      this.sfx("bounce");
      /* The grade is already set; now show what stops it so they can finish it. */
      if (!f.getData("told")) {
        for (const p of g.parts) p.setData("told", true);
        this.say(g.index < 0 ? `${WEAPON_INFO[w].name} does nothing to a virus: switch to ${WEAPON_INFO[counter].name} (practice).` : `${WEAPON_INFO[w].name} does nothing to it. Try another defense (the answer is in the review at the end).`, "#ffd3e2", 3200);
      }
      /* A worm hit with the wrong defense copies itself. */
      if (g.kind === "worm" && (f.getData("splits") as number) < 2 && hp > 0) {
        f.setData("splits", (f.getData("splits") as number) + 1);
        const c = this.foes.create(f.x + 30, f.y - 10, "ns-worm", "worm-0") as Phaser.Physics.Arcade.Sprite;
        c.setScale(ART_SCALE).setDepth(9).setData("hp", 3).setData("g", g).setData("walks", true).setData("splits", 2);
        (c.body as Phaser.Physics.Arcade.Body).setSize(112, 44);
        c.setVelocityY(-200);
        g.parts.push(c);
        this.floatText(f.x, f.y - 40, "COPIED ITSELF!", "#ff8fb1");
      }
    }
    if (hp <= 0) {
      this.boom(f.x, f.y, w === counter ? 0x00f5a0 : 0xff2d6f, 18);
      this.sfx("explode");
      f.destroy();
      if (g.parts.every((p) => !p.active)) this.resolve(g, g.firstHit ?? w);
    } else this.sfx("hit");
  }

  private resolve(g: GradedFoe, w: Weapon | "X") {
    if (g.done) return;
    g.done = true;
    g.tag.destroy();
    for (const p of g.parts) {
      if (p.active) p.destroy();
    }
    if (g.index < 0) {
      this.say(`✓ ${THREATS[g.kind].name} stopped${w !== "X" ? ` by ${WEAPON_INFO[w].name}` : ""}. (Practice: not graded.)`, NEON.p1, 2200);
      return;
    }
    this.resolved.add(g.index);
    this.firstBy.set(g.index, w);
    this.log(`${g.index}:${w}`);
    const counter = THREATS[g.kind].counter;
    if (w === counter) {
      this.right++;
      this.say(`✓ ${THREATS[g.kind].name} stopped by ${WEAPON_INFO[w].name}`, NEON.p1, 1400);
    } else if (w === "X") {
      this.escaped++;
      this.say(`✗ ${THREATS[g.kind].name} got away.`, "#ff6b8e", 2400);
    } else {
      this.wrong++;
      this.say(`✗ ${THREATS[g.kind].name} is down, but the first hit (${WEAPON_INFO[w].name}) was the wrong defense.`, "#ff6b8e", 2800);
    }
    this.status();
  }

  private moveFoes(time: number, dt: number) {
    const target = (x: number, y: number) => this.nearest(x, y);
    for (const g of this.graded) {
      if (g.done) continue;
      const alive = g.parts.filter((p) => p.active);
      if (alive.length === 0) continue;
      const lead = alive[0];
      g.tag.setPosition(lead.x, lead.y - lead.displayHeight / 2 - 4).setAlpha(time - g.born < 5000 ? 1 : 0);
      for (const f of alive) {
        /* Threats never get away: anything that slips off screen or falls comes back for you. */
        if (f.x < this.viewLeft - 50 || f.y > VIEW_H + 60) {
          const h0 = this.nearest(f.x, f.y);
          const back = h0 && h0.body.x < this.viewLeft + this.viewW / 2 ? this.viewLeft + this.viewW - 70 : this.viewLeft + 70;
          f.setPosition(back, f.getData("walks") ? 120 : 200);
          (f.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
          this.boom(back, f.y, 0xff2d6f, 10);
          this.floatText(back, f.y - 30, "IT'S BACK", "#ffd3e2");
        }
        const h = target(f.x, f.y);
        const body = f.body as Phaser.Physics.Arcade.Body;
        switch (g.kind) {
          case "virus": {
            f.setFrame(`virus-${Math.floor(time / 150) % 4}`);
            const ty = h ? h.body.y - 20 : 300;
            body.setVelocity(h ? (h.body.x > f.x ? 95 : -95) : -70, (ty - f.y) * 0.8 + Math.sin(time / 300) * 40);
            f.setFlipX(Boolean(h && h.body.x > f.x));
            break;
          }
          case "worm":
            f.setFrame(`worm-${Math.floor(time / 160) % 2}`);
            this.walk(f, h && h.body.x > f.x ? 1 : -1, 70, time, h);
            f.setFlipX(Boolean(h && h.body.x > f.x));
            break;
          case "trojan":
            f.setFrame(`trojan-${Math.floor(time / 140) % 2}`);
            this.walk(f, h && h.body.x > f.x ? 1 : -1, 90, time, h);
            f.setFlipX(Boolean(h && h.body.x > f.x));
            break;
          case "spyware": {
            f.setFrame(`spyware-${Math.floor(time / 400) % 2}`);
            f.setFlipX(Boolean(h && h.body.x > f.x));
            f.setAlpha(0.22 + Math.max(0, Math.sin(time / 260)) * 0.5);
            const tx = h ? h.body.x + 160 : f.x;
            body.setVelocity((tx - f.x) * 0.6, Math.sin(time / 500) * 30);
            if (h && time > (f.getData("next") as number)) {
              f.setData("next", time + this.d.threatShots);
              this.aimShot(f.x, f.y, h, 230);
            }
            break;
          }
          case "hacker":
            f.setFrame(`hacker-${Math.floor(time / 100) % 4}`);
            f.setFlipX(Boolean(h && h.body.x > f.x));
            this.walk(f, h && h.body.x > f.x ? 1 : -1, 120, time, h);
            if (h && time > (f.getData("next") as number)) {
              f.setData("next", time + this.d.threatShots * 0.8);
              this.aimShot(f.x, f.y - 8, h, 260);
            }
            break;
          case "dos": {
            const off = f.getData("off") as number;
            f.setFrame(`dos-${Math.floor(time / 90 + off * 3) % 2}`);
            const ty = h ? h.body.y - 50 : 220;
            body.setVelocity(h ? (h.body.x > f.x ? 100 : -100) : -95, Math.sin(time / 260 + off) * 110 + (ty - f.y) * 0.4);
            break;
          }
          case "zeroday": {
            f.setFrame(`zeroday-${Math.floor(time / 90) % 2}`);
            if (h && time > (f.getData("next") as number)) {
              f.setData("next", time + 1500);
              const nx = Phaser.Math.Clamp(h.body.x + Phaser.Math.Between(-260, 260), this.viewLeft + 60, this.viewLeft + this.viewW - 60);
              this.boom(f.x, f.y, 0x00d9ff, 8);
              f.setPosition(nx, Phaser.Math.Between(160, 300));
            }
            body.setVelocity(0, 0);
            if (h && time > (f.getData("shoot") as number)) {
              f.setData("shoot", time + this.d.threatShots);
              this.aimShot(f.x, f.y, h, 240);
            }
            break;
          }
          case "eavesdropper": {
            f.setFrame(`eaves-${Math.floor(time / 180) % 2}`);
            const tx = h ? Phaser.Math.Clamp(h.body.x + 150, this.viewLeft + 60, this.viewLeft + this.viewW - 60) : f.x;
            body.setVelocity(Phaser.Math.Clamp((tx - f.x) * 1.4, -160, 160), (170 + Math.sin(time / 400) * 14 - f.y) * 2);
            if (h && time > (f.getData("next") as number) && f.x < this.viewLeft + this.viewW) {
              f.setData("next", time + this.d.threatShots * 1.2);
              this.aimShot(f.x, f.y, h, 220);
            }
            break;
          }
        }
      }
    }
    /* Grunts: chase the nearest player, climb steps, hop gaps, shoot on harder settings. */
    for (const gr of this.grunts.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      /* Grunts come after you: they turn to face the nearest player (after a
         short delay, so they don't jitter while you're right on top of them). */
      const hh = this.nearest(gr.x, gr.y);
      let dir = gr.getData("dir") as number;
      if (hh && Math.abs(hh.body.x - gr.x) > 40 && Math.sign(hh.body.x - gr.x) !== dir && time > ((gr.getData("turn") as number) ?? 0)) {
        dir = Math.sign(hh.body.x - gr.x);
        gr.setData("dir", dir).setData("turn", time + 700).setFlipX(dir > 0);
      }
      gr.setFrame(`grunt-${Math.floor(time / 100) % 4}`);
      this.walk(gr, dir, 150, time, hh);
      if (this.d.gruntShoots && time > (gr.getData("next") as number) && gr.x < this.viewLeft + this.viewW - 30) {
        gr.setData("next", time + 2600 + Math.random() * 2000);
        const h = this.nearest(gr.x, gr.y);
        if (h) this.aimShot(gr.x, gr.y - 10, h, 220);
      }
    }
  }

  /* Ground walkers: walk toward dir, jump up steps and walls, jump gaps,
     hop up to a player on a higher floor, and never stand stuck. */
  private walk(sp: Phaser.Physics.Arcade.Sprite, dir: number, speed: number, time: number, h: Hero | null) {
    const body = sp.body as Phaser.Physics.Arcade.Body;
    const near = h ? Math.abs(h.body.x - sp.x) : 999;
    /* Close to the player on the same floor: hold position and fight. */
    const sameFloor = h ? Math.abs(h.body.y - sp.y) < 60 : false;
    const hold = sameFloor && near < 50;
    body.setVelocityX(hold ? 0 : dir * speed);
    if (hold) sp.setFrame(sp.frame.name.replace(/\d+$/, "0"));
    if (!body.blocked.down) return;
    const wall = dir < 0 ? body.blocked.left : body.blocked.right;
    const gap = this.groundAt(sp.x + dir * 44) === null;
    const above = h ? h.body.y < sp.y - 70 && near < 220 : false;
    /* Stuck check: barely moved for 0.6 s while trying to walk. */
    const lastX = sp.getData("lastX") as number | undefined;
    if (lastX === undefined || Math.abs(sp.x - lastX) > 6) sp.setData("lastX", sp.x).setData("since", time);
    const stuck = time - ((sp.getData("since") as number) ?? time) > 600 && !hold;
    if (wall || gap || above || stuck) {
      body.setVelocityY(JUMP_V);
      body.setVelocityX(dir * Math.max(speed, 160));
      sp.setData("since", time);
    }
  }

  private aimShot(x: number, y: number, h: Hero, speed: number) {
    const a = Phaser.Math.Angle.Between(x, y, h.body.x, h.body.y);
    const s = this.enemyShots.create(x, y, "ns-eb") as Phaser.Physics.Arcade.Image;
    s.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed).setDepth(9).setData("born", this.time.now).setBlendMode(Phaser.BlendModes.ADD);
  }

  private turretsFire(time: number) {
    for (const t of this.turrets) {
      if (t.hp <= 0 || t.base.x < this.viewLeft - 20 || t.base.x > this.viewLeft + this.viewW) continue;
      const h = this.nearest(t.base.x, t.base.y);
      if (!h) continue;
      const a = Phaser.Math.Angle.Between(t.base.x, t.base.y, h.body.x, h.body.y);
      t.barrel.setRotation(a);
      if (time > t.next) {
        t.next = time + this.d.turretEvery * (0.8 + Math.random() * 0.4);
        this.aimShot(t.base.x + Math.cos(a) * 24, t.base.y + Math.sin(a) * 24, h, 240);
      }
    }
  }

  /* Contra bridges: they blow up piece by piece once someone steps on. */
  private bridgesCheck() {
    for (const [si, state] of this.bridgeState) {
      if (state !== "intact") continue;
      const s = SEGMENTS[si];
      if (!this.heroes.some((h) => !h.dead && h.body.x > s.from + 20 && h.body.x < s.to)) continue;
      this.bridgeState.set(si, "falling");
      const all = (this.bridges.getChildren() as Phaser.Physics.Arcade.Sprite[]).filter((b) => b.getData("seg") === si).sort((a, b) => a.x - b.x);
      /* Only the middle two pieces blow: a 128 px hole, and a full jump
         clears ~195 px, so the bridge can always be crossed. */
      const mid = Math.floor(all.length / 2);
      const pieces = all.slice(Math.max(0, mid - 1), mid + 1);
      pieces.forEach((b, k) =>
        this.time.delayedCall(700 + k * 260, () => {
          if (!b.active) return;
          this.holes.push([b.x - 32, b.x + 32]);
          this.boom(b.x, b.y, 0x00d9ff, 12);
          this.sfx("break");
          b.destroy();
        })
      );
    }
  }

  private nearest(x: number, y: number) {
    let best: Hero | null = null;
    let dist = Infinity;
    for (const h of this.heroes) {
      if (h.dead) continue;
      const d = Phaser.Math.Distance.Between(x, y, h.body.x, h.body.y);
      if (d < dist) {
        dist = d;
        best = h;
      }
    }
    return best;
  }

  /* ─────────────────────────── the boss: the botnet gate ─────────────────────────── */

  private enterArena() {
    this.arena = true;
    this.viewLeft = LEVEL_W - this.viewW;
    this.centerCamera();
    for (const h of this.heroes) if (!h.dead) h.body.setX(this.viewLeft + 120 + (h.id - 1) * 50);
    for (const g of this.grunts.getChildren()) g.destroy();
    this.flashBanner("BOSS · THE BOTNET GATE");
    this.say("Take out the cannons, then the core. The core is a botnet's command server: a firewall cuts it off fastest.", NEON.amber, 3600);
    this.sfx("alarm");

    const gx = LEVEL_W - 130;
    const gate = this.add.image(gx, GROUND - 190, "ns-gate").setDepth(1);
    const core = this.physics.add.staticImage(gx - 70, GROUND - 70, "ns-core").setDepth(4).setScale(ART_SCALE);
    core.refreshBody();
    core.body.setSize(60, 60);
    const cannons = [GROUND - 320, GROUND - 200].map((y) => {
      const img = this.physics.add.staticImage(gx - 110, y, "ns-turret").setDepth(4).setScale(ART_SCALE);
      img.refreshBody();
      const barrel = this.add.image(gx - 110, y, "ns-barrel").setOrigin(0.1, 0.5).setDepth(5).setScale(ART_SCALE);
      return { img, barrel, hp: this.d.cannonHp, next: this.time.now + 1500 };
    });
    const coreHp = this.d.coreHp + (this.heroes.length > 1 ? 30 : 0);
    this.add.rectangle(gx - 120, GROUND - 400, 200, 8, 0x1e2c44).setOrigin(0, 0.5).setDepth(6);
    const coreBar = this.add.rectangle(gx - 120, GROUND - 400, 200, 8, 0xff2d6f).setOrigin(0, 0.5).setDepth(7);
    this.boss = { gate, core, coreHp, cannons, nextGrunt: this.time.now + 3000, nextSpread: this.time.now + 2500, coreBar };
    const maxHp = coreHp;

    for (const c of cannons) {
      this.physics.add.overlap(this.shots, c.img, (a, b) => {
        this.spend(this.split(a, b).shot);
        if (c.hp <= 0) return;
        c.hp--;
        this.flash(c.img);
        if (c.hp <= 0) {
          this.boom(c.img.x, c.img.y, 0xff2d6f, 30);
          this.sfx("explode");
          this.cameras.main.shake(200, 0.008);
          c.img.setAlpha(0.2);
          c.barrel.destroy();
        }
      });
    }
    this.physics.add.overlap(this.shots, core, (o1, o2) => {
      const { shot } = this.split(o1, o2);
      const fw = shot.getData("w") === "FW";
      this.spend(shot);
      const b = this.boss;
      if (!b || this.finished) return;
      const open = b.cannons.every((c) => c.hp <= 0);
      if (!open) {
        this.floatText(core.x, core.y - 40, "SHIELDED", "#ffffff");
        return;
      }
      b.coreHp -= fw ? 3 : 1;
      this.flash(core);
      b.coreBar.width = 200 * Math.max(0, b.coreHp / maxHp);
      if (b.coreHp <= 0) this.winBoss();
    });
  }

  private bossAct(time: number) {
    const b = this.boss!;
    for (const c of b.cannons) {
      if (c.hp <= 0) continue;
      const h = this.nearest(c.img.x, c.img.y);
      if (!h) continue;
      const a = Phaser.Math.Angle.Between(c.img.x, c.img.y, h.body.x, h.body.y);
      c.barrel.setRotation(a);
      if (time > c.next) {
        c.next = time + 1400 + Math.random() * 600;
        this.aimShot(c.img.x + Math.cos(a) * 26, c.img.y + Math.sin(a) * 26, h, 250);
      }
    }
    if (time > b.nextGrunt) {
      b.nextGrunt = time + (b.cannons.every((c) => c.hp <= 0) ? 2200 : 3400);
      this.spawnGrunt(b.gate.x - 140, GROUND - 40, -1);
    }
    if (b.cannons.every((c) => c.hp <= 0) && time > b.nextSpread) {
      b.nextSpread = time + 2000;
      for (let i = 0; i < 5; i++) {
        const a = Math.PI + (i - 2) * 0.22;
        const s = this.enemyShots.create(b.core.x - 30, b.core.y, "ns-eb") as Phaser.Physics.Arcade.Image;
        s.setVelocity(Math.cos(a) * 230, Math.sin(a) * 230).setData("born", time).setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
      }
      this.sfx("threat");
    }
  }

  private winBoss() {
    const b = this.boss!;
    this.finished = true;
    for (let i = 0; i < 10; i++) {
      this.time.delayedCall(i * 140, () => {
        this.boom(b.gate.x + Phaser.Math.Between(-110, 110), b.gate.y + Phaser.Math.Between(-170, 170), i % 2 ? 0xff2d6f : 0xffb84d, 30);
        this.cameras.main.shake(120, 0.01);
      });
    }
    this.sfx("explode");
    this.time.delayedCall(1500, () => {
      b.gate.setAlpha(0.15);
      b.core.destroy();
      this.flashBanner("MISSION COMPLETE · NETWORK SECURED");
      this.say(`${this.right} of ${this.threats.length} threats stopped with the right defense`, NEON.p1, 3200);
    });
    const items = this.threats.flatMap((t, i) => {
      const c = this.firstBy.get(i);
      const info = THREATS[t.kind];
      if (c === info.counter) return [];
      return [{
        title: `Threat ${i + 1}: ${info.name}`,
        yours: c === undefined || c === "X" ? "it got away" : `${WEAPON_INFO[c].name} first`,
        right: WEAPON_INFO[info.counter].name,
        why: `${lesson(t.kind)} (${WEAPON_INFO[info.counter].name}: ${WEAPON_INFO[info.counter].line}.)`,
      }];
    });
    this.time.delayedCall(3400, () => showReview(this, this.bridge, items, this.threats.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── HUD (in the game, bottom corners) ─────────────────────────── */

  private buildHud(id: 1 | 2) {
    const slots = WEAPONS.map((w, i) => {
      const c = this.add.container(0, 0).setScrollFactor(0).setDepth(70);
      const box = this.add.rectangle(0, 0, 54, 34, 0x03050f, 0.75).setStrokeStyle(2, WEAPON_INFO[w].color, 0.4);
      const label = this.add.text(0, -3, w, { fontFamily: "ui-monospace, monospace", fontSize: "13px", fontStyle: "bold", color: WEAPON_INFO[w].css }).setOrigin(0.5).setResolution(2);
      const key = this.add.text(0, 11, id === 1 ? String(i + 1) : "", { fontFamily: "ui-monospace, monospace", fontSize: "8px", color: "#8fa7c4" }).setOrigin(0.5).setResolution(2);
      c.add([box, label, key]);
      c.setSize(54, 34).setInteractive({ useHandCursor: true });
      c.on("pointerdown", () => {
        const h = this.heroes.find((x) => x.id === id);
        if (h) this.setWeapon(h, w);
      });
      this.hud.push(c);
      return c;
    });
    const lives = this.add.text(0, 0, "", { fontFamily: "ui-monospace, monospace", fontSize: "13px", fontStyle: "bold", color: id === 1 ? NEON.p1 : NEON.p2 })
      .setScrollFactor(0).setDepth(70).setResolution(2).setShadow(0, 0, "#000", 4, true, true);
    this.hud.push(lives);
    this.hudSlots[id] = { slots, lives };
    this.placeHud();
    this.updateHud();
  }

  private placeHud() {
    const cam = this.cameras.main;
    if (this.banner) {
      this.banner.setPosition(...this.screen(cam.width / 2, cam.height * 0.22));
      this.feed.setPosition(...this.screen(cam.width / 2, cam.height * 0.29));
    }
    const z = cam.zoom;
    for (const id of [1, 2] as const) {
      const h = this.hudSlots[id];
      if (!h) continue;
      const right = id === 2;
      h.slots.forEach((c, i) => {
        const sx = right ? cam.width - 20 - (3 - i) * 60 * z - 27 * z : 20 + i * 60 * z + 27 * z;
        c.setPosition(...this.screen(sx, cam.height - 24 * z));
      });
      const [lx, ly] = this.screen(right ? cam.width - 20 - 4 * 60 * z : 20, cam.height - 58 * z);
      h.lives.setPosition(lx, ly).setOrigin(right ? 0 : 0, 0.5);
    }
  }

  private updateHud() {
    for (const h of this.heroes) {
      const s = this.hudSlots[h.id];
      if (!s) continue;
      s.slots.forEach((c, i) => {
        const on = WEAPONS[i] === h.weapon;
        const box = c.list[0] as Phaser.GameObjects.Rectangle;
        box.setStrokeStyle(on ? 3 : 2, WEAPON_INFO[WEAPONS[i]].color, on ? 1 : 0.35).setFillStyle(on ? WEAPON_INFO[WEAPONS[i]].color : 0x03050f, on ? 0.22 : 0.75);
        c.setScale(on ? 1.08 : 1);
      });
      s.lives.setText(`P${h.id} ${"▮".repeat(Math.max(0, h.lives))}${h.rapid ? "  R" : ""}${h.spread ? "  S" : ""}  ${WEAPON_INFO[h.weapon].name.toUpperCase()}`);
    }
  }

  /* ─────────────────────────── effects and reporting ─────────────────────────── */

  private boom(x: number, y: number, tint: number, n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.add.image(x, y, "ns-px").setTint(tint).setDepth(20).setScale(Phaser.Math.FloatBetween(0.5, 1.3)).setBlendMode(Phaser.BlendModes.ADD);
      const a = Math.random() * Math.PI * 2;
      const d = 16 + Math.random() * 60;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, duration: 300 + Math.random() * 400, onComplete: () => p.destroy() });
    }
    const ring = this.add.circle(x, y, 6).setStrokeStyle(3, tint, 1).setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    /* Big ones get a Contra fireball. */
    if (n >= 14) {
      const fx = this.add.image(x, y, "ns-fire", "fire-0").setDepth(21).setScale(Math.min(1.1, 0.35 + n / 40)).setRotation(Math.random() * Math.PI);
      [1, 2, 3].forEach((k) => this.time.delayedCall(k * 75, () => fx.active && fx.setFrame(`fire-${k}`)));
      this.tweens.add({ targets: fx, alpha: 0, delay: 220, duration: 200, onComplete: () => fx.destroy() });
    }
  }

  private flash(o: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite) {
    o.setTintFill(0xffffff);
    this.time.delayedCall(50, () => o.active && o.clearTint());
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "12px", fontStyle: "800", color }).setOrigin(0.5).setDepth(30).setResolution(2).setStroke("#03050f", 3);
    this.tweens.add({ targets: t, y: y - 24, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  private flashBanner(text: string) {
    this.banner.setText(text).setAlpha(1);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 1800, duration: 700 });
  }

  private say(text: string, color: string, ms = 1800) {
    this.feed.setText(text).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private status() {
    const n = this.threats.length;
    this.bridge.emit("status", { text: `✓ ${this.right}  ✗ ${this.wrong + this.escaped}` });
    const where = this.arena ? "Boss: the botnet gate" : ZONE_LOOK[Math.max(0, this.zone)].name;
    const progress = this.arena ? 1 : Phaser.Math.Clamp((this.viewLeft + this.viewW) / PLAY_W, 0, 1);
    this.bridge.emit("progress", { value: progress, label: `${where} · threats ${this.resolved.size}/${n}` });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
