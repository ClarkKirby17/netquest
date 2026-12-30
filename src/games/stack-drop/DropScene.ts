import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import {
  APPS, isDifficulty, judge, makeStages, pduName, readLog, startBuilt,
  type Built, type Difficulty, type Drop, type Piece, type Stage,
} from "@/lib/skill/stack-drop";
import { ART_SCALE, LAYER_COLOR, makeArt, pieceTexture } from "./art";
import { showReview, type ReviewItem } from "../core/review";
import { Practice } from "../core/practice";

/* ══════════════════════════════════════════════════════════════
   STACK DROP (Module 3: Protocols and Models), a crane game where you
   build the PDU, single player

   Controls: ← → (A D) move the crane · Space, ↓ or Enter drop · C, ↑
   or Shift hold (swap with the held piece). Gamepad: stick or d-pad,
   A drop, Y hold. Touch: joystick left/right moves, Interact drops,
   joystick up holds.

   The application's data sits on the conveyor. Pieces come down the
   hopper in a jumbled order; drop each on the data's left end (a
   header), its right end (the trailer) or in a bin. Built in the right
   order the data becomes a segment, a packet, then a frame, which
   ships. For another network, the router stage follows: re-frame the
   same packet for the next network. Each piece's first drop is its
   grade ("7:OK"). On medium and hard the conveyor drifts.
   ══════════════════════════════════════════════════════════════ */

const W = 1100;
const H = 600;
const RAIL_Y = 150;
const HANG_Y = 236;
const BELT_Y = 520;
const PDU_Y = BELT_Y - 36;
const BIN_L = 58;
const BIN_R = W - 58;
const BIN_EDGE = 118;
const WIDTH = { data: 150, T: 104, IP: 104, EH: 104, ET: 72, X: 104 } as const;

const DIFF = {
  easy: { drift: 0, speed: 0 },
  medium: { drift: 50, speed: 2600 },
  hard: { drift: 80, speed: 1900 },
} as const;

type Part = { key: "data" | "T" | "IP" | "EH" | "ET"; sprite: Phaser.GameObjects.Image; w: number };

export class DropScene extends Phaser.Scene {
  private ready = false;
  private inputOn = true;
  private unsubs: (() => void)[] = [];

  private difficulty: Difficulty = "easy";
  private d: (typeof DIFF)[Difficulty] = DIFF.easy;
  private stages: Stage[] = [];
  private calls = new Map<number, boolean>();
  private si = 0;
  /* Practice round (never graded): its own stage, pieces numbered below 0. */
  private practice: Practice | null = null;
  private pStage: Stage | null = null;
  private pShipped = false;
  private pBinned = false;
  private built: Built = startBuilt("host");
  private queue: Piece[] = [];
  private current: Piece | null = null;
  private held: Piece | null = null;
  private busy = false;
  private finished = false;
  /** First-drop mistakes, for the review at the end. */
  private review: ReviewItem[] = [];

  private clawX = W / 2;
  private claw!: Phaser.GameObjects.Image;
  private cable!: Phaser.GameObjects.Graphics;
  private curSprite: Phaser.GameObjects.Image | null = null;
  private holdSprite: Phaser.GameObjects.Image | null = null;
  private nextSprites: Phaser.GameObjects.Image[] = [];
  private parts: Part[] = [];
  private pduX = 0;
  private pduLabel!: Phaser.GameObjects.Text;
  private rollers: Phaser.GameObjects.Image[] = [];
  private zoneGfx!: Phaser.GameObjects.Graphics;

  private card!: Phaser.GameObjects.Container;
  private feed!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private prevDrop = false;
  private prevHold = false;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "sd-play" });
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
    this.d = DIFF[this.difficulty];
    this.stages = makeStages(this.cfg.seed, this.difficulty);
    for (const [k, v] of saved.calls) this.calls.set(k, v);
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);
    /* A reloaded session picks up at the first stage with an unanswered piece. */
    while (this.si < this.stages.length && this.stages[this.si].pieces.every((p) => this.calls.has(p.k))) this.si++;

    this.buildRoom();
    this.buildHud();
    this.keys = this.input.keyboard!.addKeys("LEFT,RIGHT,A,D,SPACE,DOWN,S,ENTER,C,UP,W,SHIFT") as Record<string, Phaser.Input.Keyboard.Key>;
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.fit, this));

    this.flashBanner("STACK DROP", 1600);
    this.say("Build the PDU: drop headers on the data's left end, the trailer on its right end, and anything that doesn't belong in a bin.", "#e9fbff", 6000);
    if (this.si >= this.stages.length) this.finish();
    else if (this.calls.size === 0) this.time.delayedCall(600, () => this.startPractice());
    else this.time.delayedCall(600, () => this.startStage());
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

  /* ─────────────────────────── the room ─────────────────────────── */

  private buildRoom() {
    /* The back wall, in pieces (one huge tile sprite can exceed a texture limit). */
    for (let x = -640; x < W + 640; x += 640) this.add.tileSprite(x, -400, 640, H + 800, "sd-wall").setOrigin(0, 0).setDepth(-50).setTileScale(0.5);
    /* Crane rail. */
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x2a3346, 1).fillRect(30, RAIL_Y - 10, W - 60, 14);
    g.fillStyle(0xffd23d, 1);
    for (let x = 30; x < W - 30; x += 28) g.fillRect(x, RAIL_Y + 4, 14, 4);
    g.lineStyle(3, 0x04060c, 1).strokeRect(30, RAIL_Y - 10, W - 60, 14);
    /* Floor and belt. */
    g.fillStyle(0x0a0f1a, 1).fillRect(-640, BELT_Y + 40, W + 1280, 400);
    g.fillStyle(0x1a2234, 1).fillRect(0, BELT_Y + 36, W, 6);
    for (let x = 140; x < W - 140; x += 32) {
      const r = this.add.image(x + 16, BELT_Y + 20, "sd-roller", "r-0").setScale(ART_SCALE).setDepth(2);
      this.rollers.push(r);
    }
    this.add.image(BIN_L, BELT_Y - 12, "sd-bin").setScale(ART_SCALE).setDepth(6);
    this.add.image(BIN_R, BELT_Y - 12, "sd-bin").setScale(ART_SCALE).setDepth(6);
    this.zoneGfx = this.add.graphics().setDepth(3);
    this.cable = this.add.graphics().setDepth(7);
    this.claw = this.add.image(this.clawX, RAIL_Y + 30, "sd-claw", "shut").setScale(ART_SCALE).setDepth(9);
    this.pduLabel = this.add.text(W / 2, BELT_Y + 64, "", { fontFamily: "Inter, sans-serif", fontSize: "18px", fontStyle: "900", color: "#ffe14d", stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(10);
    /* Hold and next boxes. */
    const box = (x: number, label: string) => {
      g.fillStyle(0x0a1020, 0.9).fillRoundedRect(x - 78, 18, 156, 98, 10).lineStyle(2, 0x2fd6ff, 0.6).strokeRoundedRect(x - 78, 18, 156, 98, 10);
      this.add.text(x, 28, label, { fontFamily: "Inter, sans-serif", fontSize: "11px", fontStyle: "900", color: "#2fd6ff" }).setOrigin(0.5).setDepth(2);
    };
    box(W - 270, "HOLD (C / ↑)");
    box(W - 100, "NEXT");
  }

  /* ─────────────────────────── stages ─────────────────────────── */

  private stage() {
    return this.pStage ?? this.stages[this.si];
  }

  /* ─────────────────────────── practice (never graded) ─────────────────────────── */

  private startPractice() {
    const app = APPS[0];
    const dstIp = "192.168.1.30";
    const piece = (k: number, p: Omit<Piece, "k">): Piece => ({ ...p, k });
    this.pStage = {
      packet: -1, where: "host", remote: false, app, srcIp: "192.168.1.10", dstIp, gatewayIp: "192.168.1.1",
      pieces: [
        piece(-1, { kind: "T", layer: "transport", title: "TCP header", detail: "to port 80", why: "" }),
        piece(-2, { kind: "IP", layer: "network", title: "IP header", detail: `to ${dstIp}`, why: "" }),
        piece(-3, { kind: "X", layer: "transport", title: "UDP header", detail: "to port 80", why: "HTTP runs over TCP, not UDP." }),
        piece(-4, { kind: "EH", layer: "link", title: "Ethernet header", detail: "to MAC of Web server", why: "" }),
        piece(-5, { kind: "ET", layer: "link", title: "Ethernet trailer", detail: "FCS error check", why: "" }),
      ],
    };
    const leftEnd = () => ({ x: this.pduBounds().left - 30, y: PDU_Y - 50 });
    const rightEnd = () => ({ x: this.pduBounds().right + 30, y: PDU_Y - 50 });
    const startX = this.clawX;
    this.startStage();
    this.practice = new Practice(this, [
      { text: "The crane holds the next piece (top right shows what's coming). Move the crane with ← → (or A D).", at: () => ({ x: this.clawX, y: HANG_Y - 40 }), done: () => Math.abs(this.clawX - startX) > 60 },
      { text: "This web page request (HTTP) starts as DATA on the conveyor. Headers go on the DATA's LEFT end. Move over the left end and drop the TCP header (Space or ↓): data + transport header = a segment.", at: leftEnd, done: () => this.built.T },
      { text: "Next the IP header, also on the left end: segment + IP header = a packet.", at: leftEnd, done: () => this.built.IP },
      { text: "A UDP header? HTTP runs over TCP, so this piece doesn't belong. Drop it in a bin (far left or far right).", at: () => ({ x: BIN_L, y: BELT_Y - 70 }), done: () => this.pBinned },
      { text: "The Ethernet header goes on the left end too: packet + Ethernet header… (the frame isn't finished yet).", at: leftEnd, done: () => this.built.EH },
      { text: "…and the Ethernet trailer (the FCS) goes on the RIGHT end. Then the frame ships.", at: rightEnd, done: () => this.pShipped },
    ], () => {
      this.practice = null;
      this.pStage = null;
      this.startStage();
      this.say("The real packets start now: each piece's first drop is graded.", "#ffe27a", 3600);
    }, { box: () => ({ x: W / 2 - 320, y: 296, w: 640 }) });
  }

  private startStage() {
    const st = this.stage();
    this.built = startBuilt(st.where);
    this.queue = [...st.pieces];
    this.held = null;
    this.current = null;
    this.parts.forEach((p) => p.sprite.destroy());
    this.parts = [];
    this.holdSprite?.destroy();
    this.holdSprite = null;
    const dataKey = pieceTexture(this, WIDTH.data, "app", st.app.name, st.app.data.replace(/^[A-Z]+: ?/, ""), "DATA");
    this.addPart("data", dataKey, WIDTH.data, -400);
    if (st.where === "router") {
      this.addPart("T", pieceTexture(this, WIDTH.T, "transport", `${st.app.proto} header`, `to port ${st.app.port}`, "L4"), WIDTH.T, -400);
      this.addPart("IP", pieceTexture(this, WIDTH.IP, "network", "IP header", `to ${st.dstIp}`, "L3"), WIDTH.IP, -400);
      this.say(`R1 got the frame, stripped the old Ethernet header and trailer, and routes the packet toward ${st.dstIp}. Frame it for the next network.`, "#bff6ff", 6500);
      this.flashBanner(`PACKET ${st.packet + 1} · ROUTER R1`, 1400);
    } else {
      this.flashBanner(st.packet < 0 ? "PRACTICE PACKET · NOT GRADED" : `PACKET ${st.packet + 1} · PC-A SENDS`, 1400);
    }
    this.drawCard();
    this.layout(true);
    this.time.delayedCall(700, () => this.nextPiece());
    this.status();
  }

  private addPart(key: Part["key"], tex: string, w: number, fromX: number) {
    const s = this.add.image(fromX, PDU_Y, tex).setScale(ART_SCALE).setDepth(5);
    const order: Part["key"][] = ["EH", "IP", "T", "data", "ET"];
    this.parts.push({ key, sprite: s, w });
    this.parts.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }

  private pduBounds() {
    const total = this.parts.reduce((n, p) => n + p.w, 0);
    const cx = W / 2 + this.pduX;
    return { left: cx - total / 2, right: cx + total / 2, cx };
  }

  /** Places the PDU's parts side by side (tweened when the PDU changes). */
  private layout(tween: boolean) {
    const { left } = this.pduBounds();
    let x = left;
    for (const p of this.parts) {
      const tx = x + p.w / 2;
      if (tween) this.tweens.add({ targets: p.sprite, x: tx, y: PDU_Y, duration: 420, ease: "Back.out" });
      else p.sprite.setPosition(tx, PDU_Y);
      x += p.w;
    }
    this.pduLabel.setText(pduName(this.built));
  }

  private nextPiece() {
    if (this.finished) return;
    this.current = this.queue.shift() ?? null;
    this.curSprite?.destroy();
    this.curSprite = null;
    if (this.current) {
      this.curSprite = this.add.image(W - 100, 70, this.texFor(this.current)).setScale(ART_SCALE * 0.4).setDepth(8);
      this.tweens.add({ targets: this.curSprite, x: this.clawX, y: HANG_Y, scale: ART_SCALE, duration: 380, ease: "Sine.out" });
      this.claw.setFrame("shut");
      this.sfx("reload");
    } else if (this.held) {
      this.say("Last one is in HOLD: press C (or ↑) to take it back.", "#ffe14d", 3000);
    }
    this.drawNext();
    this.checkDone();
  }

  private texFor(p: Piece) {
    const tag = p.layer === "transport" ? "L4" : p.layer === "network" ? "L3" : "L2";
    const w = p.kind === "ET" ? WIDTH.ET : WIDTH.T;
    return pieceTexture(this, w, p.layer, p.title, p.detail, tag);
  }

  private widthFor(p: Piece) {
    return p.kind === "ET" ? WIDTH.ET : WIDTH.T;
  }

  private drawNext() {
    this.nextSprites.forEach((s) => s.destroy());
    this.nextSprites = this.queue.slice(0, 2).map((p, i) => this.add.image(W - 100, 58 + i * 34, this.texFor(p)).setScale(ART_SCALE * 0.42).setDepth(3).setAlpha(i ? 0.6 : 1));
    this.holdSprite?.destroy();
    this.holdSprite = this.held ? this.add.image(W - 270, 72, this.texFor(this.held)).setScale(ART_SCALE * 0.55).setDepth(3) : null;
  }

  private hold() {
    if (this.busy || !this.current && !this.held) return;
    const cur = this.current;
    this.current = this.held;
    this.held = cur;
    this.curSprite?.destroy();
    this.curSprite = this.current ? this.add.image(this.clawX, HANG_Y, this.texFor(this.current)).setScale(ART_SCALE).setDepth(8) : null;
    if (!this.current) this.nextPiece();
    else this.drawNext();
    this.sfx("bounce");
  }

  /* ─────────────────────────── dropping (graded) ─────────────────────────── */

  private drop() {
    if (this.busy || !this.current || !this.curSprite) return;
    const p = this.current;
    const s = this.curSprite;
    const x = this.clawX;
    const { left, right } = this.pduBounds();
    const w = this.widthFor(p);
    let where: Drop | "top" | "floor";
    if (x < BIN_EDGE || x > W - BIN_EDGE) where = "bin";
    else if (x > left - 150 && x < left + 18) where = "left";
    else if (x > right - 18 && x < right + 150) where = "right";
    else if (x >= left && x <= right) where = "top";
    else where = "floor";
    this.busy = true;
    this.claw.setFrame("open");
    this.sfx("jump");
    if (where === "top" || where === "floor") {
      /* Not a drop that means anything: it bounces back up, ungraded. */
      this.tweens.add({
        targets: s, y: where === "top" ? PDU_Y - 70 : PDU_Y, duration: 260, ease: "Quad.in", yoyo: true,
        onComplete: () => {
          this.busy = false;
          this.claw.setFrame("shut");
        },
      });
      this.say(where === "top" ? "That landed on top of the PDU. Drop at its left end (headers), right end (trailer), or in a bin." : "Drop it right at an end of the PDU, or in a bin.", "#ffe14d", 2600);
      return;
    }
    const v = judge(p, this.built, where);
    const first = p.k >= 0 && !this.calls.has(p.k);
    if (p.k < 0 && p.kind === "X" && where === "bin") this.pBinned = true;
    if (first) {
      this.calls.set(p.k, v.ok);
      this.log(`${p.k}:${v.ok ? "OK" : "NO"}`);
      if (!v.ok) {
        const st = this.stage();
        const did = where === "bin" ? "binned it" : where === "left" ? "dropped it on the left end (header side)" : "dropped it on the right end (trailer side)";
        const right =
          p.kind === "X" ? "the bin: it doesn't belong in this frame" :
          p.kind === "ET" ? "the right end, after the IP header is on" :
          p.kind === "T" ? "the left end, first (data → segment)" :
          p.kind === "IP" ? "the left end, after the transport header (segment → packet)" :
          "the left end, after the IP header (packet → frame)";
        this.review.push({
          title: `Packet ${st.packet + 1}${st.where === "router" ? " at R1" : ""} (${st.app.name} to ${st.dstIp}): ${p.title}, ${p.detail}`,
          yours: did,
          right,
          why: v.why,
        });
      }
    }
    this.current = null;
    this.curSprite = null;
    this.status();
    if (where === "bin") {
      const bx = x < W / 2 ? BIN_L : BIN_R;
      this.tweens.add({
        targets: s, x: bx, y: BELT_Y - 20, scale: ART_SCALE * 0.5, angle: 25, alpha: 0.2, duration: 420, ease: "Quad.in",
        onComplete: () => {
          s.destroy();
          this.afterDrop(p, v, false);
        },
      });
      return;
    }
    /* Onto the PDU's end. */
    const tx = where === "left" ? left - w / 2 : right + w / 2;
    this.tweens.add({
      targets: s, x: tx, y: PDU_Y, duration: 340, ease: "Quad.in",
      onComplete: () => {
        if (v.ok) {
          const k = p.kind as "T" | "IP" | "EH" | "ET";
          this.built = { ...this.built, [k]: true };
          this.addPart(k, s.texture.key, w, s.x);
          s.destroy();
          this.layout(true);
          this.burst(tx, PDU_Y, LAYER_COLOR[p.layer][2]);
          this.afterDrop(p, v, true);
        } else {
          /* Bounces off. */
          this.cameras.main.shake(140, 0.005);
          this.tweens.add({
            targets: s, x: tx + (where === "left" ? -120 : 120), y: PDU_Y - 90, angle: where === "left" ? -30 : 30, alpha: 0, duration: 420,
            onComplete: () => {
              s.destroy();
              this.afterDrop(p, v, false, where as Drop);
            },
          });
        }
      },
    });
  }

  private afterDrop(p: Piece, v: { ok: boolean; why: string }, attached: boolean, where: Drop = attached ? "left" : "bin") {
    this.busy = false;
    this.claw.setFrame("shut");
    if (v.ok) {
      this.sfx(attached ? "power" : "break");
      this.say(`✓ ${v.why}`, "#3ddc84", 2400);
      if (attached) this.floatText(W / 2 + this.pduX, PDU_Y - 70, pduName(this.built), "#ffe14d");
    } else {
      this.sfx("hurt");
      /* A needed piece comes round again; a decoy just goes to the bin. */
      if (p.kind !== "X") this.queue.push(p);
      if (p.k < 0) this.say(`✗ Not there. ${p.kind === "X" ? v.why : "Look at the step at the top."} (Practice: not graded.)`, "#ff9ab4", 3200);
      else this.say(p.kind === "X" ? "✗ Wrong move: it went to the bin." : where === "bin" ? "✗ Wrong move. That piece will come round again." : "✗ Wrong move: it bounced off.", "#ff9ab4", 2800);
    }
    this.nextPiece();
  }

  private checkDone() {
    const b = this.built;
    if (this.finished || this.current || this.held || this.queue.length || !(b.T && b.IP && b.EH && b.ET)) return;
    this.busy = true;
    const st = this.stage();
    this.flashBanner("FRAME SHIPPED", 1200);
    if (this.pStage) {
      this.sfx("power");
      for (const p of this.parts) this.tweens.add({ targets: p.sprite, x: p.sprite.x + W, duration: 1100, delay: 300, ease: "Sine.in" });
      this.time.delayedCall(1500, () => {
        this.busy = false;
        this.pShipped = true;
      });
      return;
    }
    this.sfx("power");
    for (const p of this.parts) this.tweens.add({ targets: p.sprite, x: p.sprite.x + W, duration: 1100, delay: 300, ease: "Sine.in" });
    const remoteNext = st.where === "host" && st.remote;
    const deliver = remoteNext
      ? `→ to R1 (the default gateway). Its MAC is on the frame; ${st.dstIp} stays in the IP header.`
      : `${st.app.server} receives it: Ethernet header and trailer off (frame → packet), IP header off (→ segment), ${st.app.proto} header off → the data goes to port ${st.app.port} (${st.app.name}).`;
    this.time.delayedCall(700, () => this.say(deliver, "#bff6ff", 4200));
    this.time.delayedCall(remoteNext ? 3400 : 4600, () => {
      this.busy = false;
      this.si++;
      this.status();
      if (this.si >= this.stages.length) this.finish();
      else this.startStage();
    });
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    let right = 0;
    for (const v of this.calls.values()) if (v) right++;
    const total = this.stages.reduce((n, s) => n + s.pieces.length, 0);
    this.flashBanner("ALL FRAMES DELIVERED", 2000);
    this.say(`${right} of ${total} pieces placed right on the first drop.`, "#3ddc84", 2400);
    this.status();
    this.time.delayedCall(2400, () => showReview(this, this.bridge, this.review, total, () => this.bridge.emit("complete", undefined)));
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  update(time: number, delta: number) {
    if (!this.keys || !this.cfg.seed) return;
    this.practice?.update();
    /* The conveyor drifts on medium and hard. */
    if (this.d.drift && !this.finished) {
      this.pduX = Math.sin(time / this.d.speed) * this.d.drift;
      if (!this.busy || this.parts.every((p) => !this.tweens.isTweening(p.sprite))) {
        const { left } = this.pduBounds();
        let x = left;
        for (const p of this.parts) {
          if (!this.tweens.isTweening(p.sprite)) p.sprite.setX(x + p.w / 2);
          x += p.w;
        }
      }
      this.pduLabel.setX(W / 2 + this.pduX);
      const f = Math.floor(time / 90) % 4;
      for (const r of this.rollers) r.setFrame(`r-${Math.cos(time / this.d.speed) > 0 ? f : 3 - f}`);
    }
    const k = this.keys;
    const t = this.bridge.input;
    const gp = this.input.gamepad?.getPad(0);
    const axis = (i: number) => (gp?.axes[i] ? gp.axes[i].getValue() : 0);
    const btn = (i: number) => Boolean(gp?.buttons[i]?.pressed);
    const on = this.ready && this.inputOn && !this.finished;
    let dir = 0;
    if (on) {
      if (k.LEFT.isDown || k.A.isDown || btn(14) || axis(0) < -0.3 || t.x < -0.3) dir -= 1;
      if (k.RIGHT.isDown || k.D.isDown || btn(15) || axis(0) > 0.3 || t.x > 0.3) dir += 1;
    }
    if (!this.busy) this.clawX = Phaser.Math.Clamp(this.clawX + dir * delta * 0.42, 40, W - 40);
    this.claw.setX(this.clawX);
    if (this.curSprite && !this.busy && !this.tweens.isTweening(this.curSprite)) this.curSprite.setPosition(this.clawX, HANG_Y + Math.sin(time / 260) * 2);
    this.cable.clear().lineStyle(3, 0x8a96ae, 1).lineBetween(this.clawX, RAIL_Y + 4, this.clawX, RAIL_Y + 10);
    const dropKey = on && (k.SPACE.isDown || k.DOWN.isDown || k.S.isDown || k.ENTER.isDown || btn(0) || this.bridge.consumeInteract());
    if (dropKey && !this.prevDrop) this.drop();
    this.prevDrop = Boolean(dropKey);
    const holdKey = on && (k.C.isDown || k.UP.isDown || k.W.isDown || k.SHIFT.isDown || btn(3) || t.y < -0.6);
    if (holdKey && !this.prevHold) this.hold();
    this.prevHold = Boolean(holdKey);
    this.drawZones();
  }

  /** Shows where the piece would go: the PDU's ends and the bins. */
  private drawZones() {
    const g = this.zoneGfx.clear();
    if (!this.current || this.busy || this.finished) return;
    const { left, right } = this.pduBounds();
    const x = this.clawX;
    const zone = (x0: number, x1: number, color: number, active: boolean) => {
      g.fillStyle(color, active ? 0.22 : 0.06).fillRect(x0, BELT_Y - 110, x1 - x0, 110);
      g.lineStyle(2, color, active ? 0.9 : 0.25).strokeRect(x0, BELT_Y - 110, x1 - x0, 110);
    };
    zone(Math.max(BIN_EDGE, left - 150), left + 18, 0x2fd6ff, x > left - 150 && x < left + 18 && x >= BIN_EDGE);
    zone(right - 18, Math.min(W - BIN_EDGE, right + 150), 0x2fd6ff, x > right - 18 && x < right + 150 && x <= W - BIN_EDGE);
    zone(10, BIN_EDGE, 0xff6b6b, x < BIN_EDGE);
    zone(W - BIN_EDGE, W - 10, 0xff6b6b, x > W - BIN_EDGE);
    g.lineStyle(2, 0xffffff, 0.15).lineBetween(x, HANG_Y + 40, x, BELT_Y - 110);
  }

  /* ─────────────────────────── HUD ─────────────────────────── */

  private buildHud() {
    this.card = this.add.container(0, 0).setDepth(20);
    this.feed = this.add.text(W / 2, 300, "", { fontFamily: "Inter, sans-serif", fontSize: "15px", fontStyle: "800", color: "#e9fbff", align: "center", wordWrap: { width: 720 }, stroke: "#04060c", strokeThickness: 5 })
      .setOrigin(0.5, 0).setDepth(30).setAlpha(0);
    this.banner = this.add.text(W / 2, 360, "", { fontFamily: "Inter, sans-serif", fontSize: "34px", fontStyle: "900", color: "#ffe14d", stroke: "#04060c", strokeThickness: 8 })
      .setOrigin(0.5).setDepth(35).setAlpha(0);
    this.add.text(W / 2, H - 10, "← → move the crane · Space / ↓ drop · C / ↑ hold", { fontFamily: "Inter, sans-serif", fontSize: "13px", fontStyle: "700", color: "#5a6a88" }).setOrigin(0.5, 1).setDepth(20);
  }

  /** The scenario: who sends what to whom, and which hop this is. */
  private drawCard() {
    const st = this.stage();
    this.card.removeAll(true);
    const g = this.add.graphics();
    g.fillStyle(0x0a1020, 0.92).fillRoundedRect(14, 12, 560, 116, 12).lineStyle(2, 0x2fd6ff, 0.6).strokeRoundedRect(14, 12, 560, 116, 12);
    this.card.add(g);
    const f = { fontFamily: "Inter, sans-serif" };
    const icon = (x: number, key: string, label: string, sub: string, hot: boolean) => {
      if (hot) this.card.add(this.add.circle(x, 46, 22, 0xffe14d, 0.18).setStrokeStyle(2, 0xffe14d));
      this.card.add(this.add.image(x, 46, key).setScale(0.55));
      this.card.add(this.add.text(x, 72, label, { ...f, fontSize: "11px", fontStyle: "900", color: hot ? "#ffe14d" : "#cfe0ff" }).setOrigin(0.5, 0));
      this.card.add(this.add.text(x, 86, sub, { ...f, fontSize: "10px", color: "#8fa7c4" }).setOrigin(0.5, 0));
    };
    const link = (x0: number, x1: number) => this.card.add(this.add.rectangle((x0 + x1) / 2, 46, x1 - x0 - 44, 3, 0x3a4a6a));
    if (st.remote) {
      icon(60, "sd-pc", "PC-A", st.srcIp, st.where === "host");
      link(60, 180);
      icon(180, "sd-switch", "S1", "", false);
      link(180, 300);
      icon(300, "sd-router", "R1", `gateway ${st.gatewayIp}`, st.where === "router");
      link(300, 440);
      icon(440, "sd-server", st.app.server, st.dstIp, false);
      this.card.add(this.add.text(296, 108, st.where === "host" ? `${st.app.server} is on ANOTHER network (172.16.x.x)` : "R1 → the server's network: new frame, same packet", { ...f, fontSize: "12px", fontStyle: "800", color: "#ffb84d" }).setOrigin(0.5));
    } else {
      icon(80, "sd-pc", "PC-A", st.srcIp, true);
      link(80, 260);
      icon(260, "sd-switch", "S1", "", false);
      link(260, 440);
      icon(440, "sd-server", st.app.server, st.dstIp, false);
      this.card.add(this.add.text(296, 108, `${st.app.server} is on the SAME network (192.168.1.x)`, { ...f, fontSize: "12px", fontStyle: "800", color: "#7dffb0" }).setOrigin(0.5));
    }
    this.card.add(this.add.text(520, 30, st.app.name, { ...f, fontSize: "18px", fontStyle: "900", color: "#b48cff" }).setOrigin(0.5));
    this.card.add(this.add.text(520, 52, st.where === "host" ? "PC-A sends" : "R1 forwards", { ...f, fontSize: "11px", fontStyle: "800", color: "#8fa7c4" }).setOrigin(0.5));
  }

  private status() {
    let right = 0;
    for (const v of this.calls.values()) if (v) right++;
    this.bridge.emit("status", { text: `✓ ${right}  ✗ ${this.calls.size - right}` });
    const total = this.stages.length || 1;
    this.bridge.emit("progress", { value: Math.min(1, this.si / total), label: `Packet ${Math.min((this.stages[this.si]?.packet ?? this.stages.length) + 1, (this.stages[this.stages.length - 1]?.packet ?? 0) + 1)}/${(this.stages[this.stages.length - 1]?.packet ?? 0) + 1}` });
  }

  private burst(x: number, y: number, color: number) {
    for (let i = 0; i < 14; i++) {
      const p = this.add.image(x, y, "sd-px").setTint(color).setDepth(12).setBlendMode(Phaser.BlendModes.ADD);
      const a = Math.random() * Math.PI * 2;
      this.tweens.add({ targets: p, x: x + Math.cos(a) * 60, y: y + Math.sin(a) * 40, alpha: 0, duration: 500, onComplete: () => p.destroy() });
    }
  }

  private floatText(x: number, y: number, s: string, color: string) {
    const t = this.add.text(x, y, s, { fontFamily: "Inter, sans-serif", fontSize: "20px", fontStyle: "900", color, stroke: "#04060c", strokeThickness: 5 }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 500, duration: 700, onComplete: () => t.destroy() });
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
