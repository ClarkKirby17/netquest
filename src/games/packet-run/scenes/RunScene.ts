import * as Phaser from "phaser";
import type { BootConfig, GameBridge, WorldAnswerResult, WorldQuestion } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { burst, HEX, marker, seededRng, setMarkerDone } from "../../core/art";

/* ══════════════════════════════════════════════════════════════
   PACKET RUN: THE WIRE

   An auto-runner in the spirit of the offline dinosaur game. The
   packet moves right on its own and speeds up as it goes. Jump
   (Up / W / Space; hold for a higher jump) over towers of red
   collisions, and read the broadcast storms flying in: duck (Down / S)
   under the middle ones, jump the low ones, run under the high ones.
   Hitting anything slows the packet for a moment: never points.
   At each router the packet runs in place while lettered packets come
   along the wire at jump height: jump to grab the right answer. The
   pick goes to the server, which grades it.
   Each router checkpoint stops the packet until its question is
   answered (any answer lets it through). The score is the server's.
   ══════════════════════════════════════════════════════════════ */

const GROUND = 300; // y of the wire's top
const WORLD_H = 380;
const START_X = 140;
const GRAVITY = 1900;
const JUMP_V = -700;
const PLAYER_W = 26;

type StormLevel = "low" | "duck" | "high";
type Token = { choiceId: number; img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; x: number; alive: boolean };
const TOKEN_Y = GROUND - 78; // centre: only a jump reaches it
const TOKEN_GAP = 190;
type Obstacle = {
  kind: "block" | "storm";
  x: number;
  w: number;
  top: number;
  bottom: number;
  img?: Phaser.GameObjects.Image;
  label?: Phaser.GameObjects.Text;
  drift?: number; // px a storm may still fly toward the packet
};

/* Tower sizes: [texture, width, height]. */
const TOWERS = {
  s: ["pr-block-s", 20, 36],
  m: ["pr-block-m", 24, 48],
  l: ["pr-block-l", 30, 60],
} as const;
/* Storm heights: y of the storm's top edge (it is 22 px tall). */
const STORM_TOP: Record<StormLevel, number> = { low: GROUND - 24, duck: GROUND - 40, high: GROUND - 72 };
const STORM_HINT: Record<StormLevel, string> = { low: "JUMP \u2191", duck: "DUCK \u2193", high: "RUN UNDER" };
const SHORT_HOP_V = -430; // releasing jump early cuts the rise to this
type Checkpoint = {
  anchor: string;
  x: number;
  gate: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Text;
  done: boolean;
  askedAt: number;
};

const SPACING: Record<string, number> = { short: 1500, medium: 2100, long: 2900 };
const DIFF = {
  easy: { speed: 210, ramp: 0.25, gap: [420, 680], cluster: 2, towers: "sm", storms: ["duck"], stormOdds: 0.25 },
  medium: { speed: 240, ramp: 0.35, gap: [340, 560], cluster: 3, towers: "sml", storms: ["duck", "low"], stormOdds: 0.3 },
  hard: { speed: 270, ramp: 0.45, gap: [280, 470], cluster: 3, towers: "sml", storms: ["duck", "low", "high"], stormOdds: 0.35 },
} as const;

export class RunScene extends BaseAssessmentScene {
  private packet!: Phaser.GameObjects.Image;
  private x = START_X;
  private y = GROUND; // feet
  private vy = 0;
  private ducking = false;
  private slowUntil = 0;
  private safeUntil = 0;
  private obstacles: Obstacle[] = [];
  private checkpoints: Checkpoint[] = [];
  private finishX = 0;
  private baseSpeed = 230;
  private ramp = 0.3;
  private hintUntil = 0;
  private touchJumpArmed = true;
  private bg!: Phaser.GameObjects.TileSprite;
  private tokens: Token[] = [];
  private treadmill = 0; // how far the packet has "run in place" at a router
  private extraAt = 0; // x where the next threat obstacle may appear

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("pr-run", bridge, cfg);
  }

  create() {
    const slots = [...this.cfg.slots].sort(
      (a, b) => Number(a.anchor.split("-")[1]) - Number(b.anchor.split("-")[1])
    );
    const diffKey = String(this.cfg.settings.difficulty ?? "easy") as keyof typeof DIFF;
    const diff = DIFF[diffKey] ?? DIFF.easy;
    this.baseSpeed = this.speedFor(diff.speed);
    this.ramp = diff.ramp;
    const gap = SPACING[String(this.cfg.settings.spacing ?? "medium")] ?? SPACING.medium;
    const rng = seededRng(this.cfg.slots, "packet-run");

    this.finishX = START_X + gap * (slots.length + 0.6);
    const worldW = this.finishX + 400;

    /* ── backdrop: a faint grid that drifts slower than the wire ── */
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x050b14).fillRect(0, 0, 64, 64);
    g.lineStyle(1, 0x0f1d33).strokeRect(0, 0, 64, 64);
    g.fillStyle(0x12233d).fillRect(30, 30, 3, 3);
    g.generateTexture("pr-grid", 64, 64);
    g.destroy();
    this.bg = this.add.tileSprite(0, 0, 4000, WORLD_H, "pr-grid").setOrigin(0).setScrollFactor(0).setDepth(-10);

    this.add.tileSprite(0, GROUND, worldW, 20, "pr-wire").setOrigin(0).setDepth(1);
    this.add.rectangle(0, GROUND + 20, worldW, WORLD_H - GROUND - 20, 0x070d16).setOrigin(0).setDepth(1);

    /* little bumps on the wire, so the speed reads */
    const bumps = this.add.graphics().setDepth(1);
    bumps.fillStyle(0x1b3452);
    for (let x = 0; x < worldW; x += rng.between(18, 70)) bumps.fillRect(x, GROUND + 8 + rng.between(0, 8), rng.between(2, 6), 2);

    /* ── checkpoints, and obstacles in the stretch before each ── */
    const hinted = new Set<string>();
    const hint = (key: string, x: number, y: number) => {
      if (hinted.has(key)) return undefined;
      hinted.add(key);
      return this.add
        .text(x, y, key === "block" ? "JUMP \u2191" : STORM_HINT[key as StormLevel], {
          fontFamily: "monospace",
          fontSize: "11px",
          color: key === "block" ? "#ff8aa0" : "#ffd9a0",
        })
        .setOrigin(0.5, 1)
        .setResolution(3)
        .setDepth(6);
    };
    slots.forEach((slot, i) => {
      const cx = START_X + gap * (i + 1);
      let x = cx - gap + (i === 0 ? 420 : 260);
      const segEnd = cx - 300;
      while (x < segEnd) {
        if (rng.frac() < diff.stormOdds) {
          const level = diff.storms[rng.between(0, diff.storms.length - 1)] as StormLevel;
          const top = STORM_TOP[level];
          const img = this.add.image(x, top, "pr-storm", "a").setOrigin(0).setDepth(3);
          const label = hint(level, x + 24, top - 4);
          this.obstacles.push({ kind: "storm", x, w: 48, top, bottom: top + 22, img, label, drift: 180 });
          x += 48;
        } else {
          const n = rng.between(1, diff.cluster);
          const size = diff.towers[rng.between(0, diff.towers.length - 1)] as keyof typeof TOWERS;
          // big towers come at most in pairs, so every cluster is jumpable
          const count = size === "l" ? Math.min(n, 2) : n;
          const left = x;
          let tallest = 0;
          for (let j = 0; j < count; j++) {
            const [key, w, h] = TOWERS[size];
            this.add.image(x, GROUND, key).setOrigin(0, 1).setDepth(3);
            this.obstacles.push({ kind: "block", x, w, top: GROUND - h, bottom: GROUND });
            tallest = Math.max(tallest, h);
            x += w + 2;
          }
          const label = hint("block", (left + x) / 2, GROUND - tallest - 6);
          if (label) this.obstacles[this.obstacles.length - 1].label = label;
        }
        x += rng.between(diff.gap[0], diff.gap[1]);
      }
      this.add.image(cx + 12, GROUND, "pr-router").setOrigin(0, 1).setDepth(2);
      const gate = this.add.image(cx, GROUND, "pr-gate").setOrigin(0, 1).setDepth(4);
      this.tweens.add({ targets: gate, alpha: 0.5, duration: 420, yoyo: true, repeat: -1 });
      const m = marker(this, cx + 32, GROUND - 112);
      this.tweens.add({ targets: m, y: m.y - 5, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.checkpoints.push({ anchor: slot.anchor, x: cx, gate, marker: m, done: false, askedAt: -9999 });
    });

    this.add.image(this.finishX, GROUND, "pr-host").setOrigin(0, 1).setDepth(2);
    this.add
      .text(this.finishX + 36, GROUND - 96, "DESTINATION", { fontFamily: "monospace", fontSize: "11px", color: "#00f5a0" })
      .setOrigin(0.5)
      .setResolution(3);

    /* ── the packet ── */
    this.packet = this.add.image(this.x, this.y, "pr-packet", "run").setOrigin(0, 1).setDepth(10);

    /* ── camera ── */
    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldW, WORLD_H);
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    this.updateHud();
    this.hintUntil = this.time.now + 5000;
    this.setStatus("Jump: Up / W / Space (hold = higher). Duck: Down / S");
  }

  /* ─────────────── threat: extra obstacles ahead ───────────────
     From threat 1.5 more obstacles appear just out of view: storms at
     more heights, tall towers, and later jump-then-duck combos. Never
     close to a router, and always with room to land between them. */
  private spawnExtras(limitX: number) {
    const th = this.threat;
    if (th < 1.5 || this.x < this.extraAt) return;
    this.extraAt = this.x + Math.max(240, 680 - th * 45) * Phaser.Math.FloatBetween(0.8, 1.25);
    const x = this.x + Phaser.Math.Between(700, 820);
    if (x > limitX - 340) return;
    if (this.obstacles.some((o) => o.x > x - 170 && o.x < x + 230)) return;
    const levels: StormLevel[] = th >= 5 ? ["duck", "low", "high"] : th >= 3 ? ["duck", "low"] : ["duck"];
    const storm = (sx: number, level: StormLevel, drift: number) => {
      const top = STORM_TOP[level];
      const img = this.add.image(sx, top, "pr-storm", "a").setOrigin(0).setDepth(3);
      this.obstacles.push({ kind: "storm", x: sx, w: 48, top, bottom: top + 22, img, drift });
    };
    const tower = (tx: number, size: keyof typeof TOWERS) => {
      const [key, w, h] = TOWERS[size];
      this.add.image(tx, GROUND, key).setOrigin(0, 1).setDepth(3);
      this.obstacles.push({ kind: "block", x: tx, w, top: GROUND - h, bottom: GROUND });
      return w;
    };
    const roll = Math.random();
    if (th >= 5 && roll < 0.3) {
      /* combo: a tower, then a storm to duck right after landing */
      tower(x, "m");
      storm(x + 210, "duck", 0);
    } else if (roll < 0.55) {
      /* a fast storm (from threat 6 it rushes in) */
      storm(x, levels[Phaser.Math.Between(0, levels.length - 1)], th >= 6 ? 320 : 180);
    } else {
      const size: keyof typeof TOWERS = th >= 4 && Math.random() < 0.5 ? "l" : th >= 2.5 ? "m" : "s";
      const w = tower(x, size);
      if (th >= 3.5 && size !== "l" && Math.random() < 0.5) tower(x + w + 2, size);
    }
  }

  protected onThreatUp(level: number) {
    if (level < 2) return;
    this.hintUntil = this.time.now + 1800;
    this.setStatus(`Threat level ${level}: faster, more in the way`);
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(this.scale.height / WORLD_H, 1, 4));
    this.follow();
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  /* Keep the packet about a quarter of the way across the screen.
     centerOn accounts for zoom (Phaser zooms around the view's centre). */
  private follow() {
    const cam = this.cameras.main;
    const viewW = cam.width / cam.zoom;
    cam.centerOn(this.x + viewW * 0.22, WORLD_H / 2);
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const cp = this.checkpoints.find((c) => c.anchor === anchor);
    if (!cp || cp.done) return;
    cp.done = true;
    this.tweens.killTweensOf(cp.gate);
    cp.gate.setVisible(false);
    setMarkerDone(cp.marker, correct);
    if (animate) burst(this, cp.x, GROUND - 48, correct ? HEX.signal : HEX.warn, 22);
    this.updateHud();
  }

  private updateHud() {
    if (this.time.now < this.hintUntil) return;
    const done = this.checkpoints.filter((c) => c.done).length;
    this.setStatus(`Routers ${done}/${this.checkpoints.length} · threat ${Math.floor(this.threat)}`);
  }

  /* ─────────────── answering on the wire ─────────────── */

  protected onWorldQuestion(q: WorldQuestion) {
    this.clearTokens();
    q.choices.forEach((c, i) => {
      const x = this.x + 300 + i * TOKEN_GAP;
      const img = this.add.image(x, TOKEN_Y, "pr-token").setDepth(9);
      const label = this.add
        .text(x, TOKEN_Y, c.letter, { fontFamily: "monospace", fontSize: "15px", color: "#04202b", fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(10)
        .setResolution(3);
      this.tokens.push({ choiceId: c.id, img, label, x, alive: true });
    });
    this.hintUntil = this.time.now + 4000;
    this.setStatus("Jump to grab the right answer");
  }

  protected onAnswerResult(r: WorldAnswerResult) {
    const picked = this.tokens.find((t) => t.choiceId === r.choiceId);
    const cp = this.checkpoints.find((c) => !c.done);
    if (r.correct) {
      if (picked) burst(this, picked.img.x, picked.img.y, HEX.signal, 26);
      for (const t of this.tokens) this.popToken(t, t === picked ? HEX.signal : HEX.wire, cp?.x);
      return;
    }
    if (picked) {
      burst(this, picked.img.x, picked.img.y, HEX.alert, 18);
      this.popToken(picked, HEX.alert);
    }
    this.cameras.main.shake(120, 0.005);
    if (r.final) {
      for (const t of this.tokens) {
        if (!t.alive) continue;
        if (r.revealIds.includes(t.choiceId)) {
          t.img.setTint(0x00f5a0);
          this.tweens.add({ targets: [t.img, t.label], alpha: 0.4, duration: 200, yoyo: true, repeat: 5 });
        } else this.popToken(t, HEX.wire);
      }
    }
  }

  protected onQuestionClosed() {
    this.clearTokens();
  }

  private popToken(t: Token, tint: number, flyToX?: number) {
    if (!t.alive) return;
    t.alive = false;
    this.tweens.add({
      targets: [t.img, t.label],
      ...(flyToX !== undefined ? { x: flyToX + 20, y: GROUND - 48 } : { scale: 1.6 }),
      alpha: 0,
      duration: flyToX !== undefined ? 420 : 260,
      onComplete: () => {
        if (flyToX === undefined) burst(this, t.img.x, t.img.y, tint, 8);
        t.img.destroy();
        t.label.destroy();
      },
    });
  }

  private clearTokens() {
    for (const t of this.tokens) {
      this.tweens.killTweensOf([t.img, t.label]);
      t.img.destroy();
      t.label.destroy();
    }
    this.tokens = [];
  }

  update(_t: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 50) / 1000;
    const now = this.time.now;
    const running = this.ready && this.inputOn;

    /* ── input ── */
    const k = this.keys;
    const touchY = this.bridge.input.y;
    const jumpTouch = touchY < -0.5 && this.touchJumpArmed;
    if (touchY > -0.3) this.touchJumpArmed = true;
    const jump =
      Phaser.Input.Keyboard.JustDown(k.UP) || Phaser.Input.Keyboard.JustDown(k.W) ||
      Phaser.Input.Keyboard.JustDown(k.SPACE) || this.bridge.consumeInteract() || jumpTouch;
    if (jumpTouch) this.touchJumpArmed = false;
    const onGround = this.y >= GROUND;
    this.ducking = running && onGround && (k.DOWN.isDown || k.S.isDown || touchY > 0.5);
    if (running && jump && onGround) {
      this.vy = JUMP_V;
      this.sfx("jump");
    }
    const holding = k.UP.isDown || k.W.isDown || k.SPACE.isDown || touchY < -0.5;
    if (!holding && this.vy < SHORT_HOP_V) this.vy = SHORT_HOP_V;

    /* ── the next unanswered router holds the packet ── */
    const next = this.checkpoints.find((c) => !c.done);
    const stopX = next ? next.x - PLAYER_W - 6 : Infinity;

    const prevX = this.x;
    if (running) {
      const progress = (this.x - START_X) / Math.max(1, this.finishX - START_X);
      const speed = this.baseSpeed * (1 + this.ramp * progress + this.threat * 0.045) * (now < this.slowUntil ? 0.35 : 1);
      this.x = Math.min(this.x + speed * dt, stopX, this.finishX + 10);
    }

    /* Storms fly in toward the packet while it is moving. */
    const moving = this.x > prevX;
    const frame = Math.floor(now / 140) % 2 ? "b" : "a";
    for (const o of this.obstacles) {
      if (o.kind !== "storm" || !o.img) continue;
      o.img.setFrame(frame);
      const ahead = o.x - this.x;
      if (moving && o.drift! > 0 && ahead > 40 && ahead < 720) {
        const step = Math.min(o.drift!, (80 + this.threat * 14) * dt);
        o.x -= step;
        o.drift! -= step;
        o.img.x = o.x;
        if (o.label) o.label.x -= step;
      }
    }
    if (moving) this.spawnExtras(next ? next.x : this.finishX);

    /* Hints fade once passed. */
    for (const o of this.obstacles) {
      if (o.label && this.x > o.x + o.w + 30) {
        const l = o.label;
        o.label = undefined;
        this.tweens.add({ targets: l, alpha: 0, duration: 400, onComplete: () => l.destroy() });
      }
    }
    if (this.hintUntil && now >= this.hintUntil) {
      this.hintUntil = 0;
      this.updateHud();
    }
    this.vy += GRAVITY * dt;
    this.y = Math.min(GROUND, this.y + this.vy * dt);
    if (this.y >= GROUND) this.vy = 0;

    /* At the router: ask its question (again after a pause, if it was refused). */
    const answering = Boolean(this.worldQuestion) || this.tokens.length > 0;
    if (next && this.x >= stopX - 1 && onGround && running && !answering && now - next.askedAt > 1500) {
      next.askedAt = now;
      this.requestQuestion(next.anchor);
    }

    /* ── collisions (slow down, never fail) ── */
    const h = this.ducking ? 13 : 22;
    const top = this.y - h;
    if (running && now > this.safeUntil) {
      for (const o of this.obstacles) {
        const inset = o.kind === "storm" ? 5 : 3;
        if (this.x + PLAYER_W - 4 > o.x + inset && this.x + 4 < o.x + o.w - inset && top < o.bottom - 2 && this.y > o.top + 2) {
          this.safeUntil = now + 1100;
          this.slowUntil = now + 900;
          this.loseLife(o.kind);
          burst(this, this.x + 14, this.y - 10, o.kind === "block" ? HEX.alert : HEX.warn, 14);
          this.cameras.main.shake(140, 0.005);
          this.tweens.add({ targets: this.packet, alpha: 0.35, duration: 100, yoyo: true, repeat: 4 });
          this.hintUntil = 0;
          this.setStatus(
            o.kind === "block"
              ? "Collision! Jump the red towers (hold jump for the tall ones)."
              : o.top >= GROUND - 26
                ? "Low storm! Jump over it."
                : o.top <= GROUND - 60
                  ? "High storm! Stay on the wire and run under it."
                  : "Broadcast storm! Duck under it."
          );
          this.time.delayedCall(1300, () => this.updateHud());
          break;
        }
      }
    }

    /* ── answers on the wire: they stream in, the packet runs in place ── */
    if (this.tokens.length && running) {
      const speed = this.baseSpeed * 0.8;
      this.treadmill += speed * dt;
      const alive = this.tokens.filter((t) => t.alive);
      for (const t of alive) {
        t.x -= speed * dt;
        /* Passed it without grabbing: it comes round again, behind the others. */
        if (t.x < this.x - 40) t.x = Math.max(...alive.map((o) => o.x)) + TOKEN_GAP;
        t.img.setPosition(t.x, TOKEN_Y + Math.sin((now + t.choiceId * 300) / 260) * 4);
        t.label.setPosition(t.img.x, t.img.y);
        const hit =
          this.x + PLAYER_W - 2 > t.x - 14 && this.x + 2 < t.x + 14 && this.y - (this.ducking ? 13 : 22) < t.img.y + 12 && this.y > t.img.y - 12;
        if (hit && this.worldQuestion && this.pickAnswer(t.choiceId)) {
          t.img.setTint(0xffffff);
          this.tweens.add({ targets: t.img, scale: 1.3, duration: 120, yoyo: true });
        }
      }
    }

    /* ── draw ── */
    this.packet.setPosition(this.x, this.y).setFrame(this.ducking ? "duck" : "run");
    this.follow();
    this.bg.tilePositionX = this.cameras.main.scrollX * 0.4 + this.treadmill * 0.4;
    this.setProgress((this.x - START_X) / Math.max(1, this.finishX - START_X), "Distance");
  }
}
