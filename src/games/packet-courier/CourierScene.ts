import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  isDifficulty, LEVELS, lesson, makeParcels, makeTown, PLACES, PREFIX6, readLog, whoHas, whoHas6,
  type Difficulty, type Parcel, type Place, type Town,
} from "@/lib/skill/packet-courier";
import { ART_SCALE, makeArt, ROAD, WORLD_H, WORLD_W } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   PACKET COURIER (Module 6: Address Resolution), a top-down delivery
   driving game, single player

   Controls: arrows / WASD drive · type an IP (digits and dots) and
   press Enter to shout it through the megaphone (an ARP request) ·
   N or the NS key: a Neighbor Solicitation for an IPv6 parcel's
   address · R or the RS key: a Router Solicitation (IPv6) ·
   E or Space at a door: hand over the parcel / pick up the next one
   at the depot. Gamepad: stick or d-pad, A hand over. Touch: joystick
   drives, the keypad types and SHOUTs, Interact hands over.

   Every house shows its IP; its MAC is unknown until it answers a
   shout. A shout reaches the whole street (broadcast); only the owner
   of that IP answers, and its MAC goes in the notebook (ARP cache,
   entries fade). A parcel can only be handed to a door whose MAC is in
   the notebook. IPv6 parcels use ICMPv6 ND instead (NS/NA, RS/RA), and
   need the door in the neighbor cache. Where each parcel is handed over first is its grade
   ("3:PO"). A wrong door only says it's wrong; the working is in the
   review at the end. Traffic and bumps cost time, never the grade.
   ══════════════════════════════════════════════════════════════ */

const W = WORLD_W;
const H = WORLD_H;
const SPEED = 200;
const GRASS = 0.55;

const TOP_X = [250, 410, 570, 730, 890];
type Spot = { x: number; y: number; door: { x: number; y: number }; flip: boolean };
const SPOTS: Record<Place | "DEPOT", Spot> = {
  H0: { x: TOP_X[0], y: 165, door: { x: TOP_X[0], y: 200 }, flip: false },
  H1: { x: TOP_X[1], y: 165, door: { x: TOP_X[1], y: 200 }, flip: false },
  H2: { x: TOP_X[2], y: 165, door: { x: TOP_X[2], y: 200 }, flip: false },
  H3: { x: TOP_X[3], y: 165, door: { x: TOP_X[3], y: 200 }, flip: false },
  H4: { x: TOP_X[4], y: 165, door: { x: TOP_X[4], y: 200 }, flip: false },
  H5: { x: TOP_X[0], y: 655, door: { x: TOP_X[0], y: 612 }, flip: true },
  H6: { x: TOP_X[1], y: 655, door: { x: TOP_X[1], y: 612 }, flip: true },
  H7: { x: TOP_X[2], y: 655, door: { x: TOP_X[2], y: 612 }, flip: true },
  H8: { x: TOP_X[3], y: 655, door: { x: TOP_X[3], y: 612 }, flip: true },
  H9: { x: TOP_X[4], y: 655, door: { x: TOP_X[4], y: 612 }, flip: true },
  PO: { x: 1170, y: 300, door: { x: 1098, y: 350 }, flip: false },
  DEPOT: { x: 580, y: 372, door: { x: 580, y: 306 }, flip: true },
};

type Car = { img: Phaser.Physics.Arcade.Image; s: number; speed: number };

export class CourierScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private town!: Town;
  private parcels: Parcel[] = [];
  private calls = new Map<number, Place>();
  private idx = 0;
  private loaded = false;
  private finished = false;
  private review: ReviewItem[] = [];
  private practice: Practice | null = null;
  private pTarget: Place = "H2";
  private pV6 = false;
  private pDone = false;

  private van!: Phaser.Physics.Arcade.Image;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private cars: Car[] = [];
  private stunUntil = 0;
  private notebook = new Map<Place, number>();
  private notebook6 = new Map<Place, number>();
  private typed = "";
  private houseImg = new Map<Place | "DEPOT", Phaser.GameObjects.Image>();
  private doorMark = new Map<Place | "DEPOT", Phaser.GameObjects.Arc>();

  private hud!: {
    parcel: Phaser.GameObjects.Text;
    me: Phaser.GameObjects.Text;
    notebook: Phaser.GameObjects.Text;
    who: Phaser.GameObjects.Text;
    hint: Phaser.GameObjects.Text;
  };
  private parcelIcon!: Phaser.GameObjects.Image;
  private feed!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private prevUse = false;
  private keyPos: Record<string, { x: number; y: number }> = {};

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "pc-play" });
  }

  create() {
    makeArt(this);
    this.unsubs = [
      this.bridge.on("set-input", ({ enabled }) => {
        this.inputOn = enabled;
      }),
      this.bridge.on("set-ready", ({ ready }) => {
        this.ready = ready;
      }),
    ];
    const off = () => {
      this.unsubs.forEach((u) => u());
      this.unsubs = [];
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    this.events.once(Phaser.Scenes.Events.DESTROY, off);
    if (!this.cfg.seed) {
      this.add.text(W / 2, H / 2, "Loading…", { fontFamily: "Inter, sans-serif", fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.town = makeTown(this.cfg.seed);
    this.parcels = makeParcels(this.cfg.seed, this.difficulty);
    for (const [i, v] of saved.calls) if (i < this.parcels.length) this.calls.set(i, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    while (this.idx < this.parcels.length && this.calls.has(this.idx)) this.idx++;

    this.physics.world.setBounds(0, 0, W, H);
    this.add.image(0, 0, "pc-ground").setOrigin(0, 0).setScale(ART_SCALE).setDepth(-10);
    this.solids = this.physics.add.staticGroup();
    this.buildTown();
    const start = SPOTS.DEPOT.door;
    this.van = this.physics.add.image(start.x, start.y - 10, "pc-van").setScale(ART_SCALE).setDepth(20);
    this.van.setCircle(22, 26, 6).setCollideWorldBounds(true);
    this.physics.add.collider(this.van, this.solids);
    this.parcelIcon = this.add.image(0, 0, "pc-parcel").setScale(0.38).setDepth(21);
    this.spawnTraffic();
    this.buildHud();
    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,E,SPACE") as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard!.on("keydown", (e: KeyboardEvent) => this.onKey(e));
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    this.flashBanner("PACKET COURIER", 1600);
    if (this.idx >= this.parcels.length) this.finish();
    else if (this.calls.size === 0) this.startPractice();
    else {
      this.loaded = true;
      this.showParcel();
      this.say("Every house shows its IP, but not who lives there (its MAC). Type an IP and press Enter to shout through the megaphone: only the owner answers. Then hand the parcel over at a door (E).", "#e9fbff", 8000);
    }
    this.status();
    this.bridge.emit("ready", undefined);
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    const pad = Math.min(90, this.scale.height * 0.12);
    const zoom = Math.min(this.scale.width / W, (this.scale.height - pad) / H);
    cam.setZoom(zoom);
    cam.centerOn(W / 2, H / 2 - pad / (2 * zoom));
  }

  /* ─────────────────────────── the town ─────────────────────────── */

  private buildTown() {
    const S = ART_SCALE;
    const label = (x: number, y: number, s: string, color: string, size = 10) =>
      this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: `${size}px`, fontStyle: "900", color, stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(30).setResolution(2);
    (Object.keys(SPOTS) as (Place | "DEPOT")[]).forEach((id, k) => {
      const sp = SPOTS[id];
      const tex = id === "PO" ? "pc-post" : id === "DEPOT" ? "pc-depot" : `pc-house-${k % 6}`;
      const img = this.add.image(sp.x, sp.y, tex).setScale(S).setFlipY(sp.flip).setDepth(5);
      this.houseImg.set(id, img);
      const body = this.solids.create(sp.x, sp.y, "pc-ground") as Phaser.Physics.Arcade.Image;
      body.setVisible(false).setDisplaySize(img.displayWidth - 8, img.displayHeight - 10).refreshBody();
      const mark = this.add.circle(sp.door.x, sp.door.y, 9, 0xffd23d, 0.25).setStrokeStyle(2, 0xffd23d, 0.7).setDepth(4);
      this.doorMark.set(id, mark);
      if (id === "DEPOT") {
        label(sp.x, sp.y + 42, "DEPOT · PC-A", "#7dffb0");
      } else if (id === "PO") {
        label(sp.x, sp.y - 100, "192.168.10.1", "#ffd23d", 12);
        label(sp.x, sp.y - 86, this.town.ip6.PO, "#c9a8ff", 10);
        label(sp.x, sp.y + 88, "Post office · R1 (gateway)", "#ffd23d");
      } else {
        const p = id as Place;
        const yIp = sp.flip ? sp.y + 36 : sp.y - 48;
        const yIp6 = sp.flip ? sp.y + 49 : sp.y - 36;
        const yName = sp.flip ? sp.y + 62 : sp.y - 61;
        label(sp.x, yIp, this.town.ip[p], "#9ff0ff", 11);
        label(sp.x, yIp6, this.town.ip6[p], "#c9a8ff", 9);
        label(sp.x, yName, this.town.name[p], "#ffffff", 9);
      }
    });
  }

  private onRoad(x: number, y: number) {
    const R = ROAD;
    const h = R.w / 2 + 10;
    const inH = (yy: number) => Math.abs(y - yy) < h && x > R.left - h && x < R.right + h;
    const inV = (xx: number) => Math.abs(x - xx) < h && y > R.top - h && y < R.bottom + h;
    return inH(R.top) || inH(R.bottom) || inV(R.left) || inV(R.right) || (Math.abs(y - 405) < h && x > R.right);
  }

  /* Traffic drives round the ring road, clockwise, in the outer lane. */
  private loopPoint(s: number) {
    const R = ROAD;
    const o = 16;
    const x0 = R.left - o;
    const x1 = R.right + o;
    const y0 = R.top - o;
    const y1 = R.bottom + o;
    const w = x1 - x0;
    const h = y1 - y0;
    const per = 2 * (w + h);
    let d = ((s % per) + per) % per;
    if (d < w) return { x: x0 + d, y: y0, a: 0 };
    d -= w;
    if (d < h) return { x: x1, y: y0 + d, a: Math.PI / 2 };
    d -= h;
    if (d < w) return { x: x1 - d, y: y1, a: Math.PI };
    d -= w;
    return { x: x0, y: y1 - d, a: -Math.PI / 2 };
  }

  private spawnTraffic() {
    const n = LEVELS[this.difficulty].traffic;
    for (let i = 0; i < n; i++) {
      const p = this.loopPoint(i * 700 + 300);
      const img = this.physics.add.image(p.x, p.y, `pc-car-${i % 4}`).setScale(ART_SCALE).setDepth(18).setImmovable(true);
      (img.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setSize(80, 40);
      const car: Car = { img, s: i * 700 + 300, speed: 70 + i * 12 };
      this.cars.push(car);
      this.physics.add.collider(this.van, img, () => this.bump(img));
    }
  }

  private bump(img: Phaser.Physics.Arcade.Image) {
    if (this.time.now < this.stunUntil) return;
    this.stunUntil = this.time.now + 700;
    const a = Math.atan2(this.van.y - img.y, this.van.x - img.x);
    this.van.setVelocity(Math.cos(a) * 260, Math.sin(a) * 260);
    this.cameras.main.shake(140, 0.005);
    this.sfx("hurt");
    this.floatText(this.van.x, this.van.y - 24, "HONK!", "#ffd23d");
  }

  /* ─────────────────────────── the megaphone (ARP) ─────────────────────────── */

  private onKey(e: KeyboardEvent) {
    if (!this.ready || !this.inputOn || this.finished) return;
    if (e.key === "Enter") this.shout();
    else if (e.key === "Backspace") this.typeKey("⌫");
    else if (/^[0-9.]$/.test(e.key)) this.typeKey(e.key);
    else if (e.key === "n" || e.key === "N") this.solicit();
    else if (e.key === "r" || e.key === "R") this.routerSolicit();
  }

  private typeKey(ch: string) {
    if (ch === "⌫") this.typed = this.typed.slice(0, -1);
    else if (ch === "SHOUT") return this.shout();
    else if (ch === "NS") return this.solicit();
    else if (ch === "RS") return this.routerSolicit();
    else if (this.typed.length < 15) this.typed += ch;
    this.sfx("hit");
    this.drawWho();
  }

  private shout() {
    const ip = this.typed.trim();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
      this.say("Type a full IPv4 address to shout, like 192.168.10.37.", "#ffd3e2", 2400);
      this.sfx("bounce");
      return;
    }
    this.typed = "";
    this.drawWho();
    this.sfx("alarm");
    /* The broadcast: rings sweep the whole street, every house hears it. */
    for (let i = 0; i < 3; i++) {
      const r = this.add.circle(this.van.x, this.van.y, 10).setStrokeStyle(4, 0xffd23d, 0.8).setDepth(40);
      this.tweens.add({ targets: r, radius: 1300, alpha: 0, duration: 1100, delay: i * 180, onComplete: () => r.destroy() });
    }
    this.bubble(this.van.x, this.van.y - 30, `Who has ${ip}?`, "#ffd23d", 1600);
    for (const p of PLACES) {
      const img = this.houseImg.get(p)!;
      this.time.delayedCall(300 + Phaser.Math.Distance.Between(img.x, img.y, this.van.x, this.van.y) * 0.4, () => {
        this.tweens.add({ targets: img, scale: ART_SCALE * 1.06, yoyo: true, duration: 90 });
      });
    }
    const who = whoHas(this.town, ip);
    this.time.delayedCall(1000, () => {
      if (!who) {
        this.bubble(this.van.x, this.van.y - 30, "…no answer", "#8fa7c4", 1800);
        this.say(`Nobody on this street has ${ip}.`, "#ffd3e2", 2600);
        this.sfx("bounce");
        return;
      }
      const sp = SPOTS[who];
      this.notebook.set(who, this.time.now + LEVELS[this.difficulty].ttl * 1000);
      this.bubble(sp.door.x, sp.door.y - (sp.flip ? -10 : 34), `That's me! ${this.town.mac[who]}`, "#7dffb0", 2200);
      this.sfx("spotted");
      this.drawNotebook();
    });
  }

  /* ─────────────────────────── IPv6: ICMPv6 Neighbor Discovery ─────────────────────────── */

  /** The IPv6 address the van is carrying a parcel for (null: none, or an IPv4 parcel). */
  private parcel6(): string | null {
    if (this.practice?.active) return this.pV6 && this.loaded ? this.town.ip6[this.pTarget] : null;
    const p = this.parcels[this.idx];
    return this.loaded && p?.v6 ? p.dst : null;
  }

  private ndRings(color: number) {
    for (let i = 0; i < 2; i++) {
      const r = this.add.circle(this.van.x, this.van.y, 10).setStrokeStyle(3, color, 0.8).setDepth(40);
      this.tweens.add({ targets: r, radius: 1300, alpha: 0, duration: 1100, delay: i * 200, onComplete: () => r.destroy() });
    }
  }

  /** NS: a Neighbor Solicitation for the parcel's IPv6 address; only its owner answers (NA). */
  private solicit() {
    if (!this.ready || !this.inputOn || this.finished) return;
    const ip = this.parcel6();
    if (!ip) {
      this.say(this.loaded ? "NS is IPv6 Neighbor Discovery: this parcel is IPv4, so use the megaphone (ARP)." : "Load an IPv6 parcel first: NS asks for its address.", "#ffd3e2", 2800);
      this.sfx("bounce");
      return;
    }
    this.sfx("alarm");
    this.ndRings(0xc9a8ff);
    this.bubble(this.van.x, this.van.y - 30, `NS: who is ${ip}?`, "#c9a8ff", 1600);
    const who = whoHas6(this.town, ip);
    this.time.delayedCall(1000, () => {
      if (!who) {
        this.bubble(this.van.x, this.van.y - 30, "…no advertisement", "#8fa7c4", 1800);
        this.say(`No neighbor on this street has ${ip}.`, "#ffd3e2", 2600);
        this.sfx("bounce");
        return;
      }
      const sp = SPOTS[who];
      this.notebook6.set(who, this.time.now + LEVELS[this.difficulty].ttl * 1000);
      this.bubble(sp.door.x, sp.door.y - (sp.flip ? -10 : 34), `NA: that's me! ${this.town.mac[who]}`, "#d9c4ff", 2200);
      this.sfx("spotted");
      this.drawNotebook();
    });
  }

  /** RS: a Router Solicitation; the router answers with a Router Advertisement (RA). */
  private routerSolicit() {
    if (!this.ready || !this.inputOn || this.finished) return;
    this.sfx("alarm");
    this.ndRings(0xffd23d);
    this.bubble(this.van.x, this.van.y - 30, "RS: any routers here?", "#ffd23d", 1600);
    this.time.delayedCall(1000, () => {
      const sp = SPOTS.PO;
      this.notebook6.set("PO", this.time.now + LEVELS[this.difficulty].ttl * 1000);
      this.bubble(sp.door.x - 150, sp.door.y - 34, `RA: router here (${PREFIX6}/64), MAC ${this.town.mac.PO}`, "#ffe27a", 2600);
      this.sfx("spotted");
      this.drawNotebook();
    });
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const t = this.pTarget;
    const ip = this.town.ip[t];
    this.loaded = true;
    this.parcelIcon.setVisible(true);
    this.hud.parcel.setText(`PRACTICE PARCEL (not graded)\nfor ${ip}`);
    this.hud.hint.setText("Follow the steps at the top.");
    const door = () => ({ x: SPOTS[t].door.x, y: SPOTS[t].door.y - 26 });
    const t6: Place = "H6";
    const nsKey = () => ({ x: this.keyPos.NS.x, y: this.keyPos.NS.y - 8 });
    const rsKey = () => ({ x: this.keyPos.RS.x, y: this.keyPos.RS.y - 8 });
    this.practice = new Practice(this, [
      { text: `The practice parcel is for ${ip}. Every house shows its IP address, but you don't know who lives there (their MAC address). Type ${ip} and press Enter to shout it through the megaphone (that's an ARP request: the whole street hears it).`, focus: () => ({ x: 160, y: 446, w: 840, h: 66 }), done: () => (this.notebook.get(t) ?? 0) > this.time.now || this.pDone },
      { text: `Only the owner answered, with its MAC: the ${this.town.name[t]}. It's in your notebook now (notes fade after a while). Drive to their door: arrows / WASD.`, at: door, done: () => this.nearDoor() === t || this.pDone },
      { text: "Press E (or Space) to hand the parcel over. In the real run, the first door you hand each parcel to is what counts. Tip: if nobody answers a shout, think about where packets for other networks go.", at: door, done: () => this.pDone || this.pV6 },
      {
        text: `Some parcels are IPv6, like this one for ${this.town.ip6[t6]}. ARP is for IPv4 only: IPv6 uses ICMPv6 Neighbor Discovery. Press NS (or N) to send a Neighbor Solicitation for the parcel's address.`,
        at: nsKey,
        enter: () => {
          this.pV6 = true;
          this.pTarget = t6;
          this.pDone = false;
          this.loaded = true;
          this.parcelIcon.setVisible(true);
          this.hud.parcel.setText(`PRACTICE PARCEL (not graded)\nfor ${this.town.ip6[t6]}`);
        },
        done: () => (this.notebook6.get(t6) ?? 0) > this.time.now || this.pDone,
      },
      { text: `The owner answered with a Neighbor Advertisement (its MAC): the ${this.town.name[t6]}. It's in the neighbor cache. Drive there and hand it over (E).`, at: () => ({ x: SPOTS[t6].door.x, y: SPOTS[t6].door.y + 30 }), done: () => this.pDone },
      { text: "Last one: for another network, the frame goes to the router. Press RS (or R): a Router Solicitation. The post office answers with a Router Advertisement (its prefix and MAC). An NS for an address on another network gets no answer.", at: rsKey, done: () => (this.notebook6.get("PO") ?? 0) > this.time.now },
    ], () => {
      this.practice = null;
      this.pV6 = false;
      this.notebook.clear();
      this.notebook6.clear();
      this.drawNotebook();
      this.loaded = true;
      this.showParcel();
      this.say("The real parcels start now: graded from here.", "#ffe27a", 3600);
    }, { box: () => (this.pV6 ? { x: 300, y: 8, w: 660 } : { x: 300, y: 520, w: 660 }), spot: { w: 130, h: 110, dy: 26 } });
  }

  /* ─────────────────────────── parcels (graded) ─────────────────────────── */

  private nearDoor(): Place | "DEPOT" | null {
    let best: Place | "DEPOT" | null = null;
    let bd = 48;
    for (const id of Object.keys(SPOTS) as (Place | "DEPOT")[]) {
      const d = Phaser.Math.Distance.Between(this.van.x, this.van.y, SPOTS[id].door.x, SPOTS[id].door.y);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }

  private use() {
    const at = this.nearDoor();
    if (!at) {
      this.say("Pull up at a door (the yellow circles) to hand over a parcel.", "#8fa7c4", 2000);
      return;
    }
    if (at === "DEPOT") {
      if (this.practice?.active) return;
      if (this.loaded) this.say("You already have a parcel to deliver.", "#8fa7c4", 1600);
      else if (this.idx < this.parcels.length) {
        this.loaded = true;
        this.sfx("eat");
        this.showParcel();
        this.say("New parcel loaded.", "#7dffb0", 1600);
      }
      return;
    }
    if (!this.loaded) {
      this.say("Pick up the next parcel at the depot first.", "#8fa7c4", 2000);
      return;
    }
    const v6 = this.practice?.active ? this.pV6 : Boolean(this.parcels[this.idx]?.v6);
    const exp = (v6 ? this.notebook6 : this.notebook).get(at);
    if (!exp || exp < this.time.now) {
      const fade = exp ? " any more (your note faded)" : "";
      this.say(v6 ? `This is an IPv6 parcel: you need this door's MAC in the neighbor cache${fade}. Use ND (NS for an address, RS for the router).` : `You don't know who lives here${fade}: no MAC in your notebook. Shout for their IP first.`, "#ffe14d", 3400);
      this.sfx("bounce");
      return;
    }
    if (this.practice?.active) {
      if (at === this.pTarget) {
        this.pDone = true;
        this.loaded = false;
        this.parcelIcon.setVisible(false);
        this.sfx("power");
        this.say(`✓ Delivered to the ${this.town.name[at]}. (Practice: not graded.)`, "#3ddc84", 2400);
      } else {
        this.say(`Not this door: the practice parcel is for ${this.pV6 ? this.town.ip6[this.pTarget] : this.town.ip[this.pTarget]}.`, "#ff9ab4", 2400);
      }
      return;
    }
    const p = this.parcels[this.idx];
    const first = !this.calls.has(this.idx);
    if (first) {
      this.calls.set(this.idx, at);
      this.log(`${this.idx}:${at}`);
      if (at !== p.answer) {
        this.review.push({
          title: `Parcel ${this.idx + 1}: ${p.what} for ${p.dst}`,
          yours: `${this.town.name[at]} (${p.v6 ? this.town.ip6[at] : this.town.ip[at]})`,
          right: `${this.town.name[p.answer]} (${p.v6 ? this.town.ip6[p.answer] : this.town.ip[p.answer]})`,
          why: lesson(p, this.town),
        });
      }
    }
    this.status();
    if (at === p.answer) {
      this.loaded = false;
      this.parcelIcon.setVisible(false);
      const door = SPOTS[at].door;
      const box = this.add.image(this.van.x, this.van.y, "pc-parcel").setScale(0.4).setDepth(30);
      this.tweens.add({ targets: box, x: door.x, y: door.y, duration: 350, onComplete: () => box.destroy() });
      this.sfx("power");
      this.say(first ? `✓ Delivered to ${this.town.name[at]}.` : "✓ Delivered (your first try is the one that counts).", first ? "#3ddc84" : "#ffb84d", 2400);
      this.idx++;
      if (this.idx >= this.parcels.length) this.time.delayedCall(1200, () => this.finish());
      else {
        this.hud.parcel.setText("Parcel delivered.\nPick up the next one at the depot.");
        this.hud.hint.setText("Drive back to the DEPOT (green) and press E.");
      }
    } else {
      this.sfx("hurt");
      this.cameras.main.shake(150, 0.005);
      this.say(`✗ That isn't where this parcel should go. Try again (the answer is in the review at the end).`, "#ff9ab4", 3400);
    }
  }

  private showParcel() {
    const p = this.parcels[this.idx];
    this.parcelIcon.setVisible(true);
    this.hud.parcel.setText(`PARCEL ${this.idx + 1}/${this.parcels.length}\n${p.what} for ${p.dst}`);
    this.hud.hint.setText(p.v6 ? "IPv6: use ND (NS = N, RS = R), then hand the parcel over at a door (E)." : "Shout an IP (type it + Enter), then hand the parcel over at a door (E).");
    this.status();
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    let right = 0;
    this.parcels.forEach((p, i) => this.calls.get(i) === p.answer && right++);
    this.flashBanner("ALL PARCELS DELIVERED", 2000);
    this.say(`${right} of ${this.parcels.length} parcels handed to the right door first.`, "#3ddc84", 2400);
    this.status();
    this.time.delayedCall(2400, () => showReview(this, this.bridge, this.review, this.parcels.length, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, delta: number) {
    if (!this.cfg.seed || !this.keys || this.finished) return;
    this.practice?.update();
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    const on = this.ready && this.inputOn;
    let dx = 0;
    let dy = 0;
    if (on) {
      if (k.LEFT.isDown || k.A.isDown || btn(14)) dx -= 1;
      if (k.RIGHT.isDown || k.D.isDown || btn(15)) dx += 1;
      if (k.UP.isDown || k.W.isDown || btn(12)) dy -= 1;
      if (k.DOWN.isDown || k.S.isDown || btn(13)) dy += 1;
      if (Math.abs(axis(0)) > 0.3) dx = axis(0);
      if (Math.abs(axis(1)) > 0.3) dy = axis(1);
      if (Math.abs(t.x) > 0.25) dx = t.x;
      if (Math.abs(t.y) > 0.25) dy = t.y;
    }
    /* Arcade driving: steer toward the stick, slower on the grass. */
    if (time > this.stunUntil) {
      const len = Math.hypot(dx, dy);
      const top = SPEED * (this.onRoad(this.van.x, this.van.y) ? 1 : GRASS);
      const tx = len ? (dx / Math.max(1, len)) * top : 0;
      const ty = len ? (dy / Math.max(1, len)) * top : 0;
      const body = this.van.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(Phaser.Math.Linear(body.velocity.x, tx, 0.12), Phaser.Math.Linear(body.velocity.y, ty, 0.12));
      if (len > 0.2) {
        const want = Math.atan2(dy, dx);
        this.van.setRotation(Phaser.Math.Angle.RotateTo(this.van.rotation, want, 0.15));
      }
    }
    const use = on && (k.E.isDown || k.SPACE.isDown || btn(0) || this.bridge.consumeInteract());
    if (use && !this.prevUse) this.use();
    this.prevUse = Boolean(use);

    for (const c of this.cars) {
      c.s += (c.speed * delta) / 1000;
      const p = this.loopPoint(c.s);
      c.img.setPosition(p.x, p.y).setRotation(p.a);
      (c.img.body as Phaser.Physics.Arcade.Body).reset(p.x, p.y);
    }
    this.parcelIcon.setPosition(this.van.x, this.van.y - 22);
    const near = this.nearDoor();
    for (const [id, m] of this.doorMark) m.setFillStyle(0xffd23d, id === near ? 0.7 : 0.25);
    if (Math.floor(time / 300) !== Math.floor((time - delta) / 300)) {
      this.drawNotebook();
      this.drawWho();
    }
  }

  /* ─────────────────────────── HUD ─────────────────────────── */

  /* The HUD sits in the middle block of the town (over the parks), so no house is ever covered. */
  private buildHud() {
    const g = this.add.graphics().setDepth(80);
    const panel = (x: number, y: number, w: number, h: number, col: number) =>
      g.fillStyle(0x070b18, 0.93).fillRoundedRect(x, y, w, h, 10).lineStyle(2, col, 0.75).strokeRoundedRect(x, y, w, h, 10);
    panel(154, 300, 330, 140, 0xffd23d);
    panel(676, 300, 330, 140, 0x2fd6ff);
    panel(154, 448, 852, 64, 0xffd23d);
    const f = { fontFamily: "Inter, sans-serif" };
    const mono = { fontFamily: "ui-monospace, Menlo, monospace" };
    this.add.image(172, 322, "pc-parcel").setScale(0.42).setDepth(81);
    this.hud = {
      parcel: this.add.text(192, 308, "", { ...f, fontSize: "14px", fontStyle: "900", color: "#ffffff", lineSpacing: 3, wordWrap: { width: 284 } }).setDepth(81).setResolution(2),
      me: this.add.text(166, 360, `PC-A ${this.town.pcIp} /24 · gw ${this.town.gateway}\n     ${this.town.pcIp6}/64`, { ...mono, fontSize: "11px", color: "#7dffb0", lineSpacing: 2 }).setDepth(81).setResolution(2),
      hint: this.add.text(166, 402, "", { ...f, fontSize: "11px", fontStyle: "700", color: "#9fb4d8", wordWrap: { width: 308 } }).setDepth(81).setResolution(2),
      notebook: this.add.text(688, 326, "", { ...mono, fontSize: "11px", color: "#cfe0ff", lineSpacing: 3 }).setDepth(81).setResolution(2),
      who: this.add.text(326, 456, "", { ...mono, fontSize: "16px", fontStyle: "bold", color: "#ffd23d" }).setOrigin(0.5, 0).setDepth(81).setResolution(2),
    };
    this.add.text(688, 308, "NOTEBOOK: ARP CACHE (IPv4) · NEIGHBOR CACHE (IPv6)", { ...f, fontSize: "11px", fontStyle: "900", color: "#2fd6ff" }).setDepth(81).setResolution(2);
    this.add.image(176, 480, "pc-megaphone").setScale(0.5).setDepth(81);
    /* Keypad for touch and mouse. */
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", ".", "⌫", "SHOUT", "NS", "RS"];
    let x = 484;
    for (const kk of keys) {
      const w = kk === "SHOUT" ? 60 : kk === "NS" || kk === "RS" ? 40 : kk === "⌫" ? 30 : 26;
      const shout = kk === "SHOUT";
      const nd = kk === "NS" || kk === "RS";
      if (nd && kk === "NS") x += 4;
      const bg = this.add.rectangle(x + w / 2, 480, w, 30, shout ? 0xff6b4a : nd ? 0x6a3fc4 : 0x141c30, 1).setStrokeStyle(2, shout ? 0xffb89a : nd ? 0xd9c4ff : 0xffd23d, shout || nd ? 1 : 0.5).setDepth(82).setInteractive({ useHandCursor: true });
      this.add.text(x + w / 2, 480, kk, { ...mono, fontSize: shout || nd ? "12px" : "14px", fontStyle: "bold", color: "#ffffff" }).setOrigin(0.5).setDepth(83).setResolution(2);
      bg.on("pointerdown", () => this.ready && this.inputOn && !this.finished && this.typeKey(kk));
      this.keyPos[kk] = { x: x + w / 2, y: 462 };
      x += w + 4;
    }
    this.add.text(964, 497, "IPv6 ND", { ...f, fontSize: "9px", fontStyle: "800", color: "#c9a8ff" }).setOrigin(0.5, 0).setDepth(81).setResolution(2);
    this.add.text(326, 486, "type an IPv4 · Enter = shout (ARP)", { ...f, fontSize: "10px", fontStyle: "700", color: "#8fa7c4" }).setOrigin(0.5, 0).setDepth(81).setResolution(2);
    this.feed = this.add.text(W / 2, 262, "", { ...f, fontSize: "14px", fontStyle: "800", color: "#e9fbff", align: "center", wordWrap: { width: 820 }, stroke: "#04060c", strokeThickness: 5 })
      .setOrigin(0.5, 0.5).setDepth(90).setAlpha(0).setResolution(2);
    this.banner = this.add.text(W / 2, 405, "", { ...f, fontSize: "38px", fontStyle: "900", color: "#ffd23d", stroke: "#04060c", strokeThickness: 8 })
      .setOrigin(0.5).setDepth(95).setAlpha(0).setResolution(2);
    this.drawNotebook();
    this.drawWho();
  }

  private drawWho() {
    const cursor = Math.floor(this.time.now / 400) % 2 ? "▌" : " ";
    this.hud.who.setText(`Who has ${this.typed}${cursor}?`);
  }

  private drawNotebook() {
    const now = this.time.now;
    const rows: string[] = [];
    for (const p of PLACES) {
      const exp = this.notebook.get(p);
      if (!exp || exp < now) continue;
      const left = Math.ceil((exp - now) / 1000);
      rows.push(`${this.town.ip[p].padEnd(22)}${this.town.mac[p]}  ${String(left).padStart(2)}s`);
    }
    for (const p of PLACES) {
      const exp = this.notebook6.get(p);
      if (!exp || exp < now) continue;
      const left = Math.ceil((exp - now) / 1000);
      rows.push(`${this.town.ip6[p].padEnd(22)}${this.town.mac[p]}  ${String(left).padStart(2)}s`);
    }
    this.hud.notebook.setText(rows.length ? rows.slice(-7).join("\n") : "(empty: shout for an IP)");
  }

  private status() {
    let right = 0;
    for (const [i, v] of this.calls) if (this.parcels[i]?.answer === v) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.idx / Math.max(1, this.parcels.length)), label: `Parcel ${Math.min(this.idx + 1, this.parcels.length)}/${this.parcels.length}` });
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private bubble(x: number, y: number, s: string, color: string, ms: number) {
    const t = this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "900", color: "#04060c", backgroundColor: color, padding: { x: 6, y: 3 } })
      .setOrigin(0.5, 1).setDepth(60).setResolution(2);
    this.tweens.add({ targets: t, y: y - 10, alpha: 0, delay: ms, duration: 400, onComplete: () => t.destroy() });
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "12px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(60).setResolution(2);
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  private say(s: string, color: string, ms: number) {
    this.feed.setText(s).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private flashBanner(s: string, ms: number) {
    this.banner.setText(s).setAlpha(1);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, alpha: 0, delay: ms, duration: 400 });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}

