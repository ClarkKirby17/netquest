import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  HOST_LANES, isDifficulty, LANE_LABEL, lesson, LEVELS, makeRun, readLog, ROUTER_LANES, routeLine,
  type Difficulty, type Gate, type Journey, type Lane, type Run,
} from "@/lib/skill/hop-runner";
import { BOT, H, HY, makeArt, W } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   HOP RUNNER (Module 10: Network Layer), a 4-lane runner, single player

   ← → (A D) change lanes, ↑ / Space jumps, ↓ slides. You're a packet
   on its way across the network. Gates are decisions: at the host gate,
   take the lane for itself, the local network or the default gateway;
   at a router gate, read the routing table (top right) and take the
   lane of the exit interface (longest match, else the default route,
   else DROP; TTL 1 arriving = DROP). Jump the noise canisters, slide
   under collision bars, dodge other packets. Each gate is graded the
   first time; a wrong lane sends you round to try it again.
   ══════════════════════════════════════════════════════════════ */

const FONT = "Inter, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, monospace";
const D = 8;
const PZ = 2;
const ZFAR = 70;
const LANE_W = 270;
const GAP = 22;
const GATE_H = 300;
const MEDIA = [
  { name: "copper (UTP)", color: 0xffb04a },
  { name: "fiber optic", color: 0x2fd6ff },
  { name: "wireless", color: 0xc9a2ff },
];

type Obj = {
  kind: "gate" | "canister" | "bar" | "crate" | "post";
  z: number;
  lane: number;
  gate?: Gate;
  retry?: boolean;
  img?: Phaser.GameObjects.Image;
  signs?: Phaser.GameObjects.Text[];
  title?: Phaser.GameObjects.Text;
  side?: number;
};
type Plan = { kind: "gate"; gate: Gate; retry?: boolean } | { kind: "canister" | "bar" | "crate" };

const proj = (z: number) => {
  const s = D / (D + Math.max(-D * 0.9, z));
  return { s, y: HY + (BOT - HY) * s };
};
const laneX = (l: number, s: number) => W / 2 + (l - 1.5) * LANE_W * s;

export class RunScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private difficulty: Difficulty = "easy";
  private run!: Run;
  private calls = new Map<number, string>();
  private review: ReviewItem[] = [];
  private finished = false;

  private j = 0;
  private journey: Journey | null = null;
  private ttl = 0;
  private hop = 0;
  private plan: Plan[] = [];
  private objs: Obj[] = [];
  private speed = 14;
  private travel = 0;
  private lane = 1;
  private laneVis = 1;
  private jumpT = 0;
  private slideT = 0;
  private hearts = 3;
  private hurtUntil = 0;
  private pause = 0;
  private prevX = 0;
  private prevY = 0;
  private hudT = 0;

  private road!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private me!: Phaser.GameObjects.Image;
  private shadow!: Phaser.GameObjects.Ellipse;
  private header!: Phaser.GameObjects.Text;
  private tableTitle!: Phaser.GameObjects.Text;
  private table!: Phaser.GameObjects.Text;
  private ticket!: Phaser.GameObjects.Text;
  private heartsText!: Phaser.GameObjects.Text;
  private mediaText!: Phaser.GameObjects.Text;
  private feed!: Phaser.GameObjects.Text;

  /* Practice (never graded or logged). */
  private practice: Practice | null = null;
  private pJourney: Journey | null = null;
  private pStep = { dodged: false, host: false, router: false, at: 0 };

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "hr-play" });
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
      this.add.text(W / 2, H / 2, "Loading…", { fontFamily: FONT, fontSize: "20px", color: "#8fa7c4" }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }
    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.run = makeRun(this.cfg.seed, this.difficulty);
    for (const [k, v] of saved.calls) if (k < this.run.gates.length) this.calls.set(k, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    for (const g of this.run.gates) {
      const v = this.calls.get(g.g);
      if (v !== undefined && v !== g.right) this.review.push(this.reviewItem(g, v));
    }
    while (this.j < this.run.journeys.length && this.run.journeys[this.j].gates.every((g) => this.calls.has(g.g))) this.j++;

    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE") as Record<string, Phaser.Input.Keyboard.Key>;
    this.add.image(0, 0, "hr-sky").setOrigin(0).setScale(0.5).setDepth(0);
    this.road = this.add.graphics().setDepth(1);
    this.fx = this.add.graphics().setDepth(20);
    this.shadow = this.add.ellipse(0, 0, 70, 18, 0x000000, 0.45).setDepth(29);
    this.me = this.add.image(0, 0, "cc-me-ETH").setScale(0.75).setDepth(30);
    this.buildHud();
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    if (this.j >= this.run.journeys.length) this.finish();
    else if (this.calls.size === 0) this.startPractice();
    else this.startJourney();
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

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    const g = this.add.graphics().setDepth(50);
    g.fillStyle(0x070b18, 0.92).fillRoundedRect(10, 26, W - 20, 50, 12).lineStyle(2, 0xffd23d, 0.5).strokeRoundedRect(10, 26, W - 20, 50, 12);
    g.fillStyle(0x070b18, 0.88).fillRoundedRect(10, 84, 400, 196, 12).lineStyle(2, 0x7dfcff, 0.5).strokeRoundedRect(10, 84, 400, 196, 12);
    g.fillStyle(0x070b18, 0.88).fillRoundedRect(420, 84, W - 430, 196, 12).lineStyle(2, 0x7dff9a, 0.5).strokeRoundedRect(420, 84, W - 430, 196, 12);
    this.ticket = this.add.text(26, 40, "", { fontFamily: FONT, fontSize: "16px", fontStyle: "900", color: "#ffd23d" }).setDepth(51).setResolution(2);
    this.heartsText = this.add.text(W - 26, 40, "", { fontFamily: FONT, fontSize: "16px", fontStyle: "900", color: "#ff8fa6" }).setOrigin(1, 0).setDepth(51).setResolution(2);
    this.add.text(24, 92, "PACKET HEADER", { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color: "#7dfcff" }).setDepth(51).setResolution(2);
    this.header = this.add.text(24, 114, "", { fontFamily: MONO, fontSize: "13px", color: "#e9fbff", lineSpacing: 5, wordWrap: { width: 375 } }).setDepth(51).setResolution(2);
    this.tableTitle = this.add.text(434, 92, "", { fontFamily: FONT, fontSize: "12px", fontStyle: "900", color: "#7dff9a" }).setDepth(51).setResolution(2);
    this.table = this.add.text(434, 114, "", { fontFamily: MONO, fontSize: "12px", color: "#c8ffd8", lineSpacing: 4 }).setDepth(51).setResolution(2);
    this.mediaText = this.add.text(W / 2, H - 30, "", { fontFamily: FONT, fontSize: "12px", fontStyle: "800", color: "#8fa7c4", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0.5).setDepth(51).setResolution(2);
    this.add.text(26, H - 30, "← → lanes · ↑ jump · ↓ slide", { fontFamily: FONT, fontSize: "12px", fontStyle: "800", color: "#8fa7c4", stroke: "#04060c", strokeThickness: 4 }).setOrigin(0, 0.5).setDepth(51).setResolution(2);
    this.feed = this.add.text(W / 2, 300, "", { fontFamily: FONT, fontSize: "22px", fontStyle: "900", color: "#ffffff", stroke: "#04060c", strokeThickness: 6, align: "center", wordWrap: { width: 900 } })
      .setOrigin(0.5, 0).setDepth(9500).setResolution(2).setAlpha(0);
  }

  private refreshHud() {
    const jr = this.journey;
    if (!jr) return;
    const head = this.practice?.active ? "PRACTICE PACKET (not graded)" : `PACKET ${this.j + 1}/${this.run.journeys.length}`;
    this.ticket.setText(`${head} · ${jr.v6 ? "IPv6" : "IPv4"} · from ${jr.src} to ${jr.dst}`);
    this.header.setText(
      jr.v6
        ? `Version      6\nTraffic class 0  Flow label 0\nNext header  ${jr.protocol}\nHop limit    ${this.ttl}\nSource       ${jr.src}\nDestination  ${jr.dst}`
        : `Version      4\nDS           0    Protocol ${jr.protocol}\nTTL          ${this.ttl}\nSource       ${jr.src}\nDestination  ${jr.dst}`,
    );
    this.heartsText.setText(`${"♥".repeat(this.hearts)}${"♡".repeat(3 - this.hearts)}  integrity`);
    const g = this.upcoming();
    if (!g) {
      this.tableTitle.setText("NEXT STOP");
      this.table.setText("This packet's trip is over. The next packet is on its way.");
    } else if (g.kind === "host") {
      this.tableTitle.setText(`${g.host} · the source host decides`);
      this.table.setText(`${g.host}  ${g.hostIp}/${g.len}\nDefault gateway  ${g.gw}\n\nGate lanes: ITSELF (loopback) · LOCAL network · DEFAULT GATEWAY`);
    } else {
      this.tableTitle.setText(`${g.name}# show ${jr.v6 ? "ipv6 " : "ip "}route      (arriving ${jr.v6 ? "hop limit" : "TTL"} ${g.ttl})`);
      const head = jr.v6 ? "" : `Codes: L local, C connected, S static, O OSPF, D EIGRP, * default\n`;
      this.table.setText(head + g.table.map((rt) => routeLine(rt, jr.v6)).join("\n"));
    }
    this.mediaText.setText(`medium: ${MEDIA[this.hop % MEDIA.length].name} · the packet doesn't change`);
  }

  /** The gate the player is about to reach (on the road, or next in the plan). */
  private upcoming(): Gate | null {
    const onRoad = this.objs.filter((o) => o.kind === "gate" && o.z > 0).sort((a, b) => a.z - b.z)[0];
    if (onRoad) return onRoad.gate!;
    const p = this.plan.find((x) => x.kind === "gate") as { gate: Gate } | undefined;
    return p ? p.gate : null;
  }

  /* ─────────────────────────── journeys ─────────────────────────── */

  private startJourney() {
    const jr = this.pJourney ?? this.run.journeys[this.j];
    this.journey = jr;
    this.ttl = jr.ttl;
    this.hop = 0;
    this.plan = [];
    const obstacles = () => {
      const n = this.practice?.active ? 1 : 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) this.plan.push({ kind: (["canister", "bar", "crate"] as const)[Math.floor(Math.random() * (this.practice?.active ? 1 : 3))] });
    };
    for (const g of jr.gates) {
      if (!(this.practice?.active && g.kind === "router")) obstacles();
      if (!this.calls.has(g.g) || this.practice?.active) this.plan.push({ kind: "gate", gate: g });
    }
    const lv = LEVELS[this.difficulty];
    this.speed = this.practice?.active ? 12 : 16 * lv.speed;
    this.say(this.practice?.active ? "A packet is born at its source host." : `Packet ${this.j + 1}: ${jr.v6 ? "IPv6" : "IPv4"} to ${jr.dst}`, "#ffe27a", 1800);
    this.refreshHud();
    this.status();
  }

  private spawn(p: Plan) {
    const far = Math.max(ZFAR, ...this.objs.filter((o) => o.kind !== "post" && o.z > 0).map((o) => o.z + GAP));
    if (p.kind === "gate") {
      const g = p.gate;
      const lanes = g.kind === "host" ? [...HOST_LANES, null] : ROUTER_LANES;
      const signs = lanes.map((l) =>
        this.add.text(0, 0, l ? LANE_LABEL[l] : "▓ WALL ▓", { fontFamily: FONT, fontSize: "26px", fontStyle: "900", color: l === "DROP" ? "#ffb4c4" : l ? "#04060c" : "#c8d6f0", backgroundColor: l === "DROP" ? "#5a1a2a" : l ? "#ffd23d" : "#3a4462", padding: { x: 10, y: 6 }, align: "center" })
          .setOrigin(0.5, 1).setDepth(12).setResolution(2),
      );
      const title = this.add.text(0, 0, g.kind === "host" ? `${g.host} (source host)` : g.name, { fontFamily: FONT, fontSize: "34px", fontStyle: "900", color: "#7dfcff", stroke: "#04060c", strokeThickness: 8 }).setOrigin(0.5, 1).setDepth(12).setResolution(2);
      this.objs.push({ kind: "gate", z: far, lane: -1, gate: g, retry: p.retry, signs, title });
    } else {
      const lane = Math.floor(Math.random() * 4);
      const tex = p.kind === "canister" ? "hr-canister" : p.kind === "bar" ? "hr-bar" : "hr-crate";
      const img = this.add.image(0, 0, tex).setOrigin(0.5, 1).setDepth(10);
      this.objs.push({ kind: p.kind, z: far, lane, img });
    }
  }

  /* ─────────────────────────── crossing a gate ─────────────────────────── */

  private crossGate(o: Obj) {
    const g = o.gate!;
    const lanes = g.kind === "host" ? HOST_LANES : ROUTER_LANES;
    const pick = lanes[this.lane] as Lane | undefined;
    o.signs?.forEach((t) => t.destroy());
    o.title?.destroy();
    if (!pick) {
      this.hit("You ran into the wall: pick one of the three lanes.");
      this.plan.unshift({ kind: "gate", gate: g, retry: true });
      return;
    }
    if (!this.practice?.active && !o.retry && !this.calls.has(g.g)) {
      this.calls.set(g.g, pick);
      this.log(`${g.g}:${pick}`);
      if (pick !== g.right) this.review.push(this.reviewItem(g, pick));
      this.status();
    }
    if (pick !== g.right) {
      this.sfx("hurt");
      this.cameras.main.shake(200, 0.006);
      this.say("✗ Wrong way: the packet is lost there. Around again: try that gate once more.", "#ff8fa6", 2400);
      this.plan.unshift({ kind: "gate", gate: g, retry: true });
      return;
    }
    this.sfx("power");
    this.burst(laneX(this.lane, proj(PZ).s), proj(PZ).y - 60, 0x7dff9a);
    if (this.practice?.active) {
      if (g.kind === "host") this.pStep.host = true;
      else this.pStep.router = true;
    }
    if (pick === "DROP") {
      this.say(g.kind === "router" && g.why === "ttl" ? "✓ Dropped: its TTL ran out at this router." : "✓ Dropped: the router had no route for it.", "#7dff9a", 2200);
      return this.endJourney();
    }
    if (pick === "LO" || pick === "LOCAL") {
      this.say(pick === "LO" ? "✓ Loopback: the packet never left the host." : "✓ Delivered straight to a host on the local network.", "#7dff9a", 2200);
      return this.endJourney();
    }
    if (g.kind === "router") {
      this.ttl--;
      this.hop++;
    }
    const next = this.plan.find((x) => x.kind === "gate");
    if (!next && !this.objs.some((x) => x.kind === "gate" && x.z > 0)) {
      this.say(`✓ Delivered to ${this.journey!.dst}!`, "#7dff9a", 2200);
      return this.endJourney();
    }
    this.say(pick === "GW" ? "✓ To the default gateway: off to the router." : `✓ Out ${LANE_LABEL[pick]}. TTL ${this.ttl}.`, "#7dff9a", 1600);
    this.refreshHud();
  }

  private endJourney() {
    this.pause = 1.6;
    this.plan = [];
    this.time.delayedCall(1500, () => {
      if (this.practice?.active) return;
      this.j++;
      if (this.j >= this.run.journeys.length) this.finish();
      else this.startJourney();
    });
  }

  private hit(msg: string) {
    if (this.time.now < this.hurtUntil) return;
    this.hurtUntil = this.time.now + 1200;
    this.hearts--;
    this.sfx("hurt");
    this.cameras.main.shake(180, 0.008);
    this.me.setTint(0xff6b8e);
    this.time.delayedCall(300, () => this.me.clearTint());
    if (this.hearts <= 0) {
      this.hearts = 3;
      this.say("Packet lost! IP is best effort: nothing resends it for you. Here's a fresh copy.", "#ff8fa6", 2600);
    } else this.say(msg, "#ffb4c4", 1400);
    this.refreshHud();
  }

  private reviewItem(g: Gate, v: string): ReviewItem {
    const jr = this.run.journeys[g.journey];
    return {
      title: `Packet ${g.journey + 1} (${jr.v6 ? "IPv6" : "IPv4"} to ${jr.dst}): ${g.kind === "host" ? `${g.host}'s decision` : `router ${g.name}`}`,
      yours: LANE_LABEL[v as Lane] ?? v,
      right: LANE_LABEL[g.right],
      why: lesson(this.run, g, v),
    };
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.plan = [];
    this.ticket.setText("ALL PACKETS DONE");
    this.bridge.emit("progress", { value: 1, label: "Done" });
    this.time.delayedCall(1400, () => showReview(this, this.bridge, this.review, this.run.gates.length, () => this.bridge.emit("complete", undefined)));
  }

  private status() {
    let right = 0;
    for (const g of this.run.gates) if (this.calls.get(g.g) === g.right) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    this.bridge.emit("progress", { value: Math.min(1, this.calls.size / Math.max(1, this.run.gates.length)), label: `Packet ${Math.min(this.j + 1, this.run.journeys.length)}/${this.run.journeys.length}` });
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const host: Gate = { g: -1, journey: 0, kind: "host", host: "PC-A", hostIp: "192.168.12.45", len: 24, gw: "192.168.12.1", right: "GW" };
    const r1: Gate = {
      g: -2, journey: 0, kind: "router", name: "R1", ttl: 64, right: "G1", why: "longest",
      table: [
        { code: "S*", net: "0.0.0.0", len: 0, via: "209.165.200.225", iface: "S0" },
        { code: "S", net: "10.9.0.0", len: 16, via: "10.0.0.2", iface: "G0" },
        { code: "O", net: "10.9.149.0", len: 24, via: "10.0.1.2", iface: "G1" },
        { code: "C", net: "192.168.12.0", len: 24, via: null, iface: "G0" },
        { code: "L", net: "192.168.12.1", len: 32, via: null, iface: "G0" },
      ],
    };
    this.pJourney = { j: -1, v6: false, src: "192.168.12.45", dst: "10.9.149.27", ttl: 64, protocol: "TCP (6)", gates: [host, r1] };
    this.practice = new Practice(this, [
      { text: "You're a packet running across the network. ← → change lanes, ↑ (or Space) jumps, ↓ slides. Jump the yellow noise canister coming up.", focus: () => ({ x: W / 2 - 300, y: 470, w: 600, h: 230 }), done: () => this.pStep.dodged || this.pStep.host },
      { text: "Your header (left): the destination is 10.9.149.27. The host gate asks: is it this host itself, a host on its local network (192.168.12.0/24), or somewhere remote? Remote → take the DEFAULT GATEWAY lane.", focus: () => this.gateRect() ?? { x: 10, y: 84, w: 400, h: 196 }, done: () => this.pStep.host },
      { text: "R1's routing table (right): 10.9.149.27 matches BOTH 10.9.0.0/16 and 10.9.149.0/24. The router uses the best (longest) match: /24, out G0/0/1. Take the G0/0/1 lane.", focus: () => this.gateRect() ?? { x: 420, y: 84, w: W - 430, h: 196 }, done: () => this.pStep.router },
      { text: "No specific match? The default route (S* 0.0.0.0/0). No match and no default? DROP. Each router lowers the TTL by 1; a packet that arrives with TTL 1 is dropped. A wrong lane loses the packet and you try that gate again.", focus: () => ({ x: 10, y: 84, w: 400, h: 196 }), enter: () => (this.pStep.at = this.time.now), done: () => this.time.now - this.pStep.at > 7000 },
    ], () => {
      this.practice = null;
      this.pJourney = null;
      this.clearRoad();
      this.j = 0;
      this.startJourney();
      this.say("The real run starts now: graded from here.", "#ffe27a", 2600);
    });
    this.startJourney();
  }

  /** The gate about to be crossed, once it's close enough to read its lanes. */
  private gateRect() {
    const g = this.objs.find((o) => o.kind === "gate" && o.z > 0 && o.z < 26);
    if (!g) return null;
    const p = proj(g.z);
    const half = 2 * LANE_W * p.s + 40 * p.s;
    const top = p.y - GATE_H * p.s - 80 * p.s;
    return { x: W / 2 - half, y: top, w: half * 2, h: p.y - top + 20 };
  }

  private clearRoad() {
    for (const o of this.objs) {
      o.img?.destroy();
      o.signs?.forEach((t) => t.destroy());
      o.title?.destroy();
    }
    this.objs = this.objs.filter((o) => o.kind === "post");
    this.plan = [];
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(_time: number, delta: number) {
    if (!this.cfg.seed || !this.keys || !this.run) return;
    this.practice?.update();
    const playing = this.ready && this.inputOn && !this.finished;
    const dt = Math.min(0.05, delta / 1000);
    this.drawRoad();
    if (!playing) return this.drawObjs();

    /* Input (edges, so a held key changes lane once). */
    const k = this.keys;
    const t = this.bridge.input;
    const x = (k.LEFT.isDown || k.A.isDown ? -1 : 0) + (k.RIGHT.isDown || k.D.isDown ? 1 : 0) || (Math.abs(t.x) > 0.5 ? Math.sign(t.x) : 0);
    const y = (k.UP.isDown || k.W.isDown || k.SPACE.isDown ? -1 : 0) + (k.DOWN.isDown || k.S.isDown ? 1 : 0) || (Math.abs(t.y) > 0.5 ? Math.sign(t.y) : 0);
    if (x !== 0 && x !== this.prevX) {
      this.lane = Phaser.Math.Clamp(this.lane + x, 0, 3);
      this.sfx("reload");
    }
    if (y < 0 && this.prevY >= 0 && this.jumpT <= 0 && this.slideT <= 0) {
      this.jumpT = 0.75;
      this.sfx("spotted");
    }
    if (y > 0 && this.prevY <= 0 && this.slideT <= 0 && this.jumpT <= 0) this.slideT = 0.75;
    this.prevX = x;
    this.prevY = y;
    this.jumpT = Math.max(0, this.jumpT - dt);
    this.slideT = Math.max(0, this.slideT - dt);
    this.laneVis += (this.lane - this.laneVis) * Math.min(1, dt * 14);

    /* Move the world. */
    const v = this.pause > 0 ? 0 : this.speed;
    this.pause = Math.max(0, this.pause - dt);
    this.travel += v * dt;
    for (const o of this.objs) {
      const before = o.z;
      o.z -= v * dt;
      if (before >= PZ && o.z < PZ) this.pass(o);
    }
    this.objs = this.objs.filter((o) => {
      if (o.z > -6) return true;
      o.img?.destroy();
      o.signs?.forEach((s) => s.destroy());
      o.title?.destroy();
      return false;
    });
    /* Spawn from the plan: a gate only when no other gate is on the road. */
    const lastZ = Math.max(0, ...this.objs.filter((o) => o.kind !== "post").map((o) => o.z));
    if (this.plan.length && lastZ < ZFAR - GAP) {
      const gateOnRoad = this.objs.some((o) => o.kind === "gate" && o.z > 0);
      if (this.plan[0].kind !== "gate" || !gateOnRoad) this.spawn(this.plan.shift()!);
    }
    /* Side posts. */
    const posts = this.objs.filter((o) => o.kind === "post");
    if (!posts.length || Math.max(...posts.map((p) => p.z)) < ZFAR - 14) {
      for (const side of [-1, 1]) this.objs.push({ kind: "post", z: ZFAR, lane: -1, side, img: this.add.image(0, 0, "hr-post").setOrigin(0.5, 1).setDepth(5) });
    }
    this.drawObjs();
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.4;
      this.refreshHud();
    }
  }

  /** An object reaches the player. */
  private pass(o: Obj) {
    if (o.kind === "gate") {
      o.z = -100;
      return this.crossGate(o);
    }
    if (o.kind === "post" || o.lane !== this.lane) {
      if (o.kind !== "post" && this.practice?.active) this.pStep.dodged = true;
      return;
    }
    const jumping = this.jumpT > 0.1;
    const sliding = this.slideT > 0.1;
    const ok = (o.kind === "canister" && jumping) || (o.kind === "bar" && sliding);
    if (ok) {
      if (this.practice?.active) this.pStep.dodged = true;
      return;
    }
    this.hit(o.kind === "canister" ? "Noise hit! Jump the canisters (↑)." : o.kind === "bar" ? "Ouch! Slide under the bars (↓)." : "Collision with another packet! Change lanes.");
    if (this.practice?.active) this.pStep.dodged = true;
  }

  private drawRoad() {
    const g = this.road.clear();
    const near = proj(-1);
    const far = proj(ZFAR);
    const hw = (s: number) => 2 * LANE_W * s;
    g.fillStyle(0x0b0a1a, 1).fillRect(0, HY, W, H - HY);
    g.fillStyle(0x141028, 1).beginPath();
    g.moveTo(W / 2 - hw(far.s), far.y);
    g.lineTo(W / 2 + hw(far.s), far.y);
    g.lineTo(W / 2 + hw(near.s), near.y);
    g.lineTo(W / 2 - hw(near.s), near.y);
    g.closePath().fillPath();
    const media = MEDIA[this.hop % MEDIA.length].color;
    /* Edges. */
    for (const side of [-1, 1]) {
      g.lineStyle(6, media, 0.9).beginPath();
      g.moveTo(W / 2 + side * hw(far.s), far.y);
      g.lineTo(W / 2 + side * hw(near.s), near.y);
      g.strokePath();
    }
    /* Lane dashes, scrolling. */
    const step = 6;
    const off = this.travel % step;
    for (let l = 1; l <= 3; l++) {
      for (let z = -off; z < ZFAR; z += step) {
        const a = proj(z);
        const b = proj(z + step * 0.5);
        const xa = W / 2 + (l - 2) * LANE_W * a.s;
        const xb = W / 2 + (l - 2) * LANE_W * b.s;
        g.lineStyle(Math.max(1, 5 * a.s), 0x7dfcff, 0.5).lineBetween(xa, a.y, xb, b.y);
      }
    }
    /* Ground grid on the sides. */
    for (let z = -off * 2; z < ZFAR; z += step * 2) {
      const a = proj(z);
      g.lineStyle(1, 0xff6bd8, 0.18).lineBetween(0, a.y, W / 2 - hw(a.s), a.y).lineBetween(W / 2 + hw(a.s), a.y, W, a.y);
    }
  }

  private drawObjs() {
    const f = this.fx.clear();
    /* Far ones first. */
    const sorted = [...this.objs].sort((a, b) => b.z - a.z);
    let depth = 6;
    for (const o of sorted) {
      const p = proj(o.z);
      const alpha = Phaser.Math.Clamp((ZFAR - o.z) / 12, 0, 1);
      if (o.kind === "post") {
        o.img!.setPosition(W / 2 + o.side! * (2 * LANE_W + 70) * p.s, p.y).setScale(p.s * 0.9).setAlpha(alpha).setDepth(depth++);
        continue;
      }
      if (o.kind === "gate") {
        const left = W / 2 - 2 * LANE_W * p.s;
        const right = W / 2 + 2 * LANE_W * p.s;
        const top = p.y - GATE_H * p.s;
        const col = o.gate!.kind === "host" ? 0x7dfcff : 0xff6bd8;
        f.fillStyle(0x0b0f1e, 0.9 * alpha).fillRect(left - 22 * p.s, top, 22 * p.s, p.y - top).fillRect(right, top, 22 * p.s, p.y - top);
        f.fillStyle(col, 0.25 * alpha).fillRect(left - 22 * p.s, top - 70 * p.s, right - left + 44 * p.s, 70 * p.s);
        f.lineStyle(Math.max(1, 6 * p.s), col, alpha).strokeRect(left - 22 * p.s, top - 70 * p.s, right - left + 44 * p.s, 70 * p.s);
        f.lineStyle(Math.max(1, 4 * p.s), col, alpha).lineBetween(left - 11 * p.s, top, left - 11 * p.s, p.y).lineBetween(right + 11 * p.s, top, right + 11 * p.s, p.y);
        o.title!.setPosition(W / 2, top - 14 * p.s).setScale(p.s).setAlpha(alpha).setDepth(depth++);
        o.signs!.forEach((s, i) => s.setPosition(laneX(i, p.s), top + 70 * p.s).setScale(p.s * 1.4).setAlpha(alpha).setDepth(depth++));
        continue;
      }
      const lift = o.kind === "bar" ? 0 : 0;
      o.img!.setPosition(laneX(o.lane, p.s), p.y - lift).setScale(p.s * (o.kind === "bar" ? 1.3 : o.kind === "crate" ? 1.2 : 1.1)).setAlpha(alpha).setDepth(depth++);
    }
    /* The runner. */
    const p = proj(PZ);
    const jx = laneX(this.laneVis, p.s);
    const jump = this.jumpT > 0 ? Math.sin((1 - this.jumpT / 0.75) * Math.PI) * 120 : 0;
    const slide = this.slideT > 0;
    this.shadow.setPosition(jx, p.y + 4).setScale(1 - jump / 300, 1).setDepth(depth++);
    const run = Math.sin(this.time.now / 60);
    this.me
      .setPosition(jx, p.y - 40 - jump + (slide ? 22 : Math.abs(run) * 4))
      .setScale(slide ? 0.85 : 0.75, slide ? 0.45 : 0.75)
      .setAngle(slide ? 0 : run * 6)
      .setAlpha(this.time.now < this.hurtUntil && Math.floor(this.time.now / 90) % 2 ? 0.4 : 1)
      .setDepth(depth++);
  }

  /* ─────────────────────────── effects ─────────────────────────── */

  private burst(x: number, y: number, tint: number) {
    for (let i = 0; i < 14; i++) {
      const s = this.add.image(x, y, "hr-px").setTint(tint).setScale(2).setDepth(60);
      this.tweens.add({ targets: s, x: x + Phaser.Math.Between(-90, 90), y: y + Phaser.Math.Between(-70, 40), alpha: 0, duration: 500, onComplete: () => s.destroy() });
    }
  }

  private say(s: string, color: string, ms: number) {
    this.feed.setText(s).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feed);
    this.tweens.add({ targets: this.feed, alpha: 0, delay: ms, duration: 400 });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
