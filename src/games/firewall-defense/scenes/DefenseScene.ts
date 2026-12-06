import * as Phaser from "phaser";
import type { BootConfig, GameBridge } from "../../core/bridge";
import { BaseAssessmentScene } from "../../core/BaseAssessmentScene";
import { HEX, PAL, burst, promptText, seededRng } from "../../core/art";
import { SAFE, THREATS } from "../textures";

/* ══════════════════════════════════════════════════════════════
   FIREWALL DEFENSE

   Threats travel four lanes from the internet toward your firewall.
   Move the scanner between lanes (↑/↓, W/S or the joystick) and press
   E to inspect the lead threat in that lane early, or let it reach the
   wall: it then waits there and its question opens by itself. Correct
   = blocked; wrong = it leaks into the network (network health is for
   show only, it never ends the game). After each wave you configure
   firewall rules at the console (rule-decision questions).

   Harmless traffic (HTTPS, DNS, mail) shares the lanes and is allowed
   through the firewall. Inspecting it is a false alarm: the scanner
   recalibrates for a moment. Tell safe from suspicious.

   Difficulty (admin setting) changes how busy it gets; on Hard, threats
   may switch lanes halfway. It never changes the pass mark.

   Everything freezes while a question is open.
   ══════════════════════════════════════════════════════════════ */

const VW = 960;
const VH = 540;
const LANES = [150, 240, 330, 420];
const SPAWN_X = 120;
const WALL_X = 620;
const HOLD_X = WALL_X - 34;

type Threat = {
  anchor: string;
  lane: number;
  kind: (typeof THREATS)[number];
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  wave: number;
  state: "waiting" | "moving" | "held" | "done";
  asked: boolean;
  switched: boolean;
};
type Rule = { anchor: string; wave: number; done: boolean; asked: boolean };
type Safe = {
  kind: (typeof SAFE)[number];
  lane: number;
  wave: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  state: "waiting" | "moving" | "gone";
};
type QueueItem = { threat?: Threat; safe?: Safe };

const SAFE_LABEL: Record<(typeof SAFE)[number], string> = { https: "HTTPS", dns: "DNS", mail: "SMTP" };
/* Threat speed setting: px/s across the arena, and ms between arrivals. */
const PACE: Record<string, { speed: number; every: number }> = {
  slow: { speed: 26, every: 3400 },
  normal: { speed: 40, every: 2400 },
  fast: { speed: 62, every: 1600 },
  rapid: { speed: 90, every: 1100 },
};
const DIFF = {
  easy: { spawn: 1.25, safePerThreat: 0.5, switchChance: 0 },
  normal: { spawn: 1, safePerThreat: 1, switchChance: 0 },
  hard: { spawn: 0.8, safePerThreat: 1.5, switchChance: 0.45 },
} as const;

const KIND_LABEL: Record<(typeof THREATS)[number], string> = {
  virus: "VIRUS",
  worm: "WORM",
  phish: "PHISH",
  scan: "PORT SCAN",
  ddos: "DDoS",
};

export class DefenseScene extends BaseAssessmentScene {
  private threats: Threat[] = [];
  private safes: Safe[] = [];
  private queue: QueueItem[][] = [];
  private switchChance = 0;
  private scannerLockedUntil = 0;
  private falseAlarms = 0;
  private rules: Rule[] = [];
  private waves = 1;
  private wave = 0;
  private phase: "spawning" | "rules" | "break" | "over" = "break";
  private spawnTimer = 0;
  private breakTimer = 1200;
  private speed = 30;
  private spawnEvery = 3000;
  private scanner!: Phaser.GameObjects.Image;
  private scanLane = 0;
  private stickY = 0;
  private console!: Phaser.GameObjects.Image;
  private prompt!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private health = 10;
  private blocked = 0;
  private ruleChips = 0;

  constructor(bridge: GameBridge, cfg: BootConfig) {
    super("fd-arena", bridge, cfg);
  }

  create() {
    const rng = seededRng(this.cfg.slots, "firewall-defense");
    const pace = PACE[String(this.cfg.settings.threatSpeed ?? "slow")] ?? PACE.slow;
    const diff = DIFF[(String(this.cfg.settings.difficulty ?? "normal") as keyof typeof DIFF)] ?? DIFF.normal;
    this.speed = pace.speed;
    this.spawnEvery = pace.every * diff.spawn;
    this.switchChance = diff.switchChance;

    const threatSlots = this.cfg.slots.filter((s) => s.anchor.startsWith("threat-"));
    const ruleSlots = this.cfg.slots.filter((s) => s.anchor.startsWith("rule-choice-"));
    this.waves = Math.max(1, Math.min(Number(this.cfg.settings.waves ?? 3) || 3, threatSlots.length || 1));

    this.drawArena();

    // threats: split across waves, random lane and look (seeded)
    threatSlots.forEach((slot, i) => {
      const wave = Math.floor((i * this.waves) / threatSlots.length);
      const kind = THREATS[rng.between(0, THREATS.length - 1)];
      const lane = rng.between(0, LANES.length - 1);
      const sprite = this.add.image(SPAWN_X, LANES[lane], "fd-threats", kind).setDepth(5).setVisible(false);
      const label = this.add
        .text(SPAWN_X, LANES[lane] - 24, KIND_LABEL[kind], { fontFamily: "monospace", fontSize: "9px", color: PAL.muted })
        .setOrigin(0.5)
        .setResolution(3)
        .setDepth(5)
        .setVisible(false);
      this.threats.push({ anchor: slot.anchor, lane, kind, sprite, label, wave, state: "waiting", asked: false, switched: false });
    });

    // harmless traffic for each wave, mixed into the arrival order (seeded)
    for (let w = 0; w < this.waves; w++) {
      const waveThreats = this.threats.filter((t) => t.wave === w);
      const n = Math.round(Math.max(1, waveThreats.length) * diff.safePerThreat);
      const items: QueueItem[] = waveThreats.map((t) => ({ threat: t }));
      for (let i = 0; i < n; i++) {
        const kind = SAFE[rng.between(0, SAFE.length - 1)];
        const lane = rng.between(0, LANES.length - 1);
        const sprite = this.add.image(SPAWN_X, LANES[lane], "fd-safe", kind).setDepth(5).setVisible(false);
        const label = this.add
          .text(SPAWN_X, LANES[lane] - 24, SAFE_LABEL[kind], { fontFamily: "monospace", fontSize: "9px", color: "#4ade80" })
          .setOrigin(0.5)
          .setResolution(3)
          .setDepth(5)
          .setVisible(false);
        const sf: Safe = { kind, lane, wave: w, sprite, label, state: "waiting" };
        this.safes.push(sf);
        items.push({ safe: sf });
      }
      this.queue.push(rng.shuffle(items));
    }
    // rules: after each wave, round-robin
    ruleSlots.forEach((slot, i) => {
      this.rules.push({ anchor: slot.anchor, wave: i % this.waves, done: false, asked: false });
    });

    this.scanner = this.add.image(WALL_X, LANES[0], "fd-scanner").setDepth(8);
    this.tweens.add({ targets: this.scanner, scale: { from: 1, to: 1.08 }, duration: 500, yoyo: true, repeat: -1 });

    this.prompt = promptText(this);
    this.banner = this.add
      .text(VW / 2, 64, "", { fontFamily: "monospace", fontSize: "20px", fontStyle: "bold", color: PAL.signal })
      .setOrigin(0.5)
      .setResolution(3)
      .setDepth(9500);

    const cam = this.cameras.main;
    cam.setBackgroundColor("#060b14");
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.connect();
    this.showBanner(`WAVE 1 / ${this.waves}`);
    this.pushStatus();
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Math.min(this.scale.width / VW, this.scale.height / VH));
    cam.centerOn(VW / 2, VH / 2);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  private drawArena() {
    const g = this.add.graphics().setDepth(0);
    g.lineStyle(1, 0x111d33, 1);
    for (let x = 0; x <= VW; x += 32) g.lineBetween(x, 0, x, VH);
    for (let y = 0; y <= VH; y += 32) g.lineBetween(0, y, VW, y);

    // lanes (cables) with packets flowing
    LANES.forEach((y, i) => {
      g.fillStyle(0x15233b, 1).fillRect(SPAWN_X, y - 3, WALL_X - SPAWN_X, 6);
      g.fillStyle(0x0f6c85, 1).fillRect(SPAWN_X, y - 1, WALL_X - SPAWN_X, 2);
      g.fillStyle(0x15233b, 1).fillRect(WALL_X + 16, y - 3, 120, 6);
      const dot = this.add.image(SPAWN_X, y, "fx-spark").setTint(HEX.wire).setAlpha(0.7).setDepth(1);
      this.tweens.add({ targets: dot, x: WALL_X - 20, duration: 2600, delay: i * 500, repeat: -1 });
      this.add
        .text(SPAWN_X - 8, y, `L${i + 1}`, { fontFamily: "monospace", fontSize: "10px", color: "#38506f" })
        .setOrigin(1, 0.5)
        .setResolution(3);
    });

    this.add.image(64, VH / 2, "fd-cloud").setDepth(1).setScale(0.9);
    this.add.tileSprite(WALL_X, LANES[0] - 50, 32, LANES[3] - LANES[0] + 100, "fd-wall").setOrigin(0.5, 0).setDepth(3);
    this.add
      .text(WALL_X, LANES[0] - 62, "FIREWALL", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: PAL.alert })
      .setOrigin(0.5)
      .setResolution(3);

    LANES.forEach((y) => this.add.image(820, y, "fd-server").setDepth(2).setScale(0.8));
    this.add
      .text(820, LANES[0] - 62, "YOUR NETWORK", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: PAL.signal })
      .setOrigin(0.5)
      .setResolution(3);

    this.console = this.add.image(WALL_X + 150, VH - 40, "fd-console").setDepth(4).setAlpha(0.35);
    this.add
      .text(WALL_X + 150, VH - 12, "RULE CONSOLE", { fontFamily: "monospace", fontSize: "9px", color: PAL.muted })
      .setOrigin(0.5)
      .setResolution(3);
  }

  private showBanner(text: string) {
    this.banner.setText(text).setAlpha(1).setScale(0.6);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 300, ease: "Back.easeOut" });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 1400, duration: 500 });
  }

  private pushStatus() {
    const alarms = this.falseAlarms ? ` · false alarms ${this.falseAlarms}` : "";
    this.setStatus(`wave ${Math.min(this.wave + 1, this.waves)}/${this.waves} · blocked ${this.blocked} · network ${this.health}/10${alarms} · threat ${Math.floor(this.threat)}`);
  }

  /* Inspecting harmless traffic: no score change, the scanner just recalibrates. */
  private falseAlarm(sf: Safe) {
    this.falseAlarms++;
    this.scannerLockedUntil = this.time.now + 2500;
    this.scanner.setTint(0x667085);
    sf.label.setText(`${SAFE_LABEL[sf.kind]} ✓ safe`).setColor(PAL.signal);
    this.cameras.main.shake(90, 0.002);
    const t = this.add
      .text(this.scanner.x, this.scanner.y - 34, "FALSE ALARM · recalibrating", {
        fontFamily: "monospace",
        fontSize: "10px",
        color: "#070d16",
        backgroundColor: PAL.warn,
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(9600)
      .setResolution(3);
    this.tweens.add({ targets: t, y: t.y - 20, alpha: 0, delay: 1200, duration: 800, onComplete: () => t.destroy() });
    this.pushStatus();
  }

  protected onMarkDone(anchor: string, correct: boolean, animate: boolean) {
    const t = this.threats.find((x) => x.anchor === anchor);
    if (t && t.state !== "done") {
      t.state = "done";
      t.label.setText(correct ? "BLOCKED ✓" : "LEAKED ✗").setColor(correct ? PAL.signal : PAL.warn).setVisible(true);
      if (correct) {
        this.blocked++;
        if (animate) burst(this, t.sprite.x, t.sprite.y, HEX.signal, 20);
        t.sprite.setVisible(false);
        this.tweens.add({ targets: t.label, alpha: 0, delay: 900, duration: 500 });
      } else {
        this.health = Math.max(0, this.health - 1);
        if (animate) {
          t.sprite.setVisible(true);
          this.tweens.add({
            targets: [t.sprite, t.label],
            x: 820,
            duration: 900,
            ease: "Quad.easeIn",
            onComplete: () => {
              burst(this, 820, LANES[t.lane], HEX.alert, 14);
              t.sprite.setVisible(false);
              this.tweens.add({ targets: t.label, alpha: 0, duration: 500 });
            },
          });
          this.cameras.main.flash(140, 255, 77, 109, false);
        } else {
          t.sprite.setVisible(false);
          t.label.setVisible(false);
        }
      }
    }
    const r = this.rules.find((x) => x.anchor === anchor);
    if (r && !r.done) {
      r.done = true;
      const chip = this.add
        .text(WALL_X + 70 + (this.ruleChips % 3) * 62, VH - 96 - Math.floor(this.ruleChips / 3) * 18, correct ? "RULE ✓" : "RULE ✗", {
          fontFamily: "monospace",
          fontSize: "10px",
          color: "#070d16",
          backgroundColor: correct ? PAL.signal : PAL.warn,
          padding: { x: 4, y: 1 },
        })
        .setResolution(3)
        .setDepth(6);
      if (animate) {
        chip.setScale(0);
        this.tweens.add({ targets: chip, scale: 1, duration: 250, ease: "Back.easeOut" });
      }
      this.ruleChips++;
    }
    /* On resume, fast-forward the wave state to match what's already done. */
    if (!animate) this.syncWave();
    this.pushStatus();
  }

  /* Skip past waves already finished (resumed session). */
  private syncWave() {
    while (this.wave < this.waves) {
      const threatsLeft = this.threats.some((t) => t.wave === this.wave && t.state !== "done");
      const rulesLeft = this.rules.some((r) => r.wave === this.wave && !r.done);
      if (threatsLeft || rulesLeft) break;
      this.wave++;
    }
    if (this.wave >= this.waves) this.phase = "over";
  }

  update(_time: number, delta: number) {
    if (!this.inputOn) {
      this.prompt.setVisible(false);
      return;
    }

    /* scanner: one lane per press / stick flick */
    const k = this.keys;
    const stick = this.bridge.input.y;
    const stickEdge = (stick < -0.6 && this.stickY >= -0.6 ? -1 : 0) + (stick > 0.6 && this.stickY <= 0.6 ? 1 : 0);
    this.stickY = stick;
    const move =
      (Phaser.Input.Keyboard.JustDown(k.UP) || Phaser.Input.Keyboard.JustDown(k.W) ? -1 : 0) +
      (Phaser.Input.Keyboard.JustDown(k.DOWN) || Phaser.Input.Keyboard.JustDown(k.S) ? 1 : 0) +
      stickEdge;
    if (move) {
      this.scanLane = Phaser.Math.Clamp(this.scanLane + move, 0, LANES.length - 1);
      this.tweens.add({ targets: this.scanner, y: LANES[this.scanLane], duration: 90 });
    }
    const interact = this.interactPressed();

    /* wave flow */
    if (this.phase === "break") {
      this.breakTimer -= delta;
      if (this.breakTimer <= 0) {
        this.phase = this.wave < this.waves ? "spawning" : "over";
        this.spawnTimer = 0;
      }
    }

    if (this.phase === "spawning") {
      this.spawnTimer -= delta;
      const q = this.queue[this.wave] ?? [];
      const next = q.find((it) => (it.threat ? it.threat.state === "waiting" : it.safe!.state === "waiting"));
      if (next && this.spawnTimer <= 0) {
        if (next.threat) {
          next.threat.state = "moving";
          next.threat.sprite.setVisible(true);
          next.threat.label.setVisible(true);
        } else if (next.safe) {
          next.safe.state = "moving";
          next.safe.sprite.setVisible(true);
          next.safe.label.setVisible(true);
        }
        /* a little variety in the gaps */
        this.spawnTimer = this.spawnEvery * Math.max(0.5, 1 - this.threat * 0.05) * (0.75 + ((this.threats.length + this.safes.length + q.indexOf(next)) % 5) * 0.12);
      }
      const waveDone = this.threats.filter((t) => t.wave === this.wave).every((t) => t.state === "done");
      if (waveDone) {
        this.phase = "rules";
        if (this.rules.some((r) => r.wave === this.wave && !r.done)) {
          this.showBanner("CONFIGURE FIREWALL RULES");
          this.console.setAlpha(1);
        }
      }
    }

    /* move threats; hold them at the wall */
    for (const t of this.threats) {
      if (t.state !== "moving") continue;
      t.sprite.x += (this.speed * (1 + this.threat * 0.06) * delta) / 1000;
      /* Hard: some threats dodge into the next lane halfway across. */
      const midway = SPAWN_X + (HOLD_X - SPAWN_X) * 0.45;
      if (!t.switched && t.sprite.x > midway) {
        t.switched = true;
        const r = ((t.anchor.length * 31 + t.lane * 7) % 100) / 100; // stable per threat
        /* lane switching starts at threat 4 on any difficulty */
        const chance = Math.max(this.switchChance, this.threat >= 4 ? Math.min(0.6, (this.threat - 3) * 0.1) : 0);
        if (r < chance) t.lane = t.lane === 0 ? 1 : t.lane === LANES.length - 1 ? t.lane - 1 : t.lane + (r < chance / 2 ? -1 : 1);
      }
      const ty = LANES[t.lane] + Math.sin(t.sprite.x / 18) * 2;
      t.sprite.y = Phaser.Math.Linear(t.sprite.y, ty, Math.min(1, (delta / 1000) * 4));
      if (t.sprite.x >= HOLD_X) {
        t.sprite.x = HOLD_X;
        t.state = "held";
        this.tweens.add({ targets: t.sprite, angle: { from: -6, to: 6 }, duration: 120, yoyo: true, repeat: 3 });
      }
      t.label.setPosition(t.sprite.x, t.sprite.y - 24);
    }

    /* harmless traffic flows through the firewall into the network */
    for (const sf of this.safes) {
      if (sf.state !== "moving") continue;
      sf.sprite.x += (this.speed * 1.15 * (1 + this.threat * 0.06) * delta) / 1000;
      sf.sprite.y = LANES[sf.lane] + Math.sin(sf.sprite.x / 22) * 2;
      sf.label.setPosition(sf.sprite.x, sf.sprite.y - 24);
      if (sf.sprite.x > 800) {
        sf.state = "gone";
        this.tweens.add({ targets: [sf.sprite, sf.label], alpha: 0, duration: 300 });
      }
    }
    const locked = this.time.now < this.scannerLockedUntil;
    if (!locked && this.scanner.isTinted) this.scanner.clearTint();

    /* questions */
    if (this.ready) {
      // E in the scanner's lane inspects that lane's lead threat
      /* The scanner inspects whatever is closest to the wall in its lane:
         a threat, or harmless traffic (a false alarm). */
      const laneThreat = this.threats
        .filter((t) => t.lane === this.scanLane && (t.state === "moving" || t.state === "held"))
        .sort((a, b) => b.sprite.x - a.sprite.x)[0];
      const laneSafe = this.safes
        .filter((sf) => sf.lane === this.scanLane && sf.state === "moving" && sf.sprite.x < WALL_X)
        .sort((a, b) => b.sprite.x - a.sprite.x)[0];
      const leadIsSafe = Boolean(laneSafe && (!laneThreat || laneSafe.sprite.x > laneThreat.sprite.x));
      const lead = leadIsSafe ? null : laneThreat;
      const held = this.threats.find((t) => t.state === "held" && !t.asked);

      if (this.phase === "rules") {
        const rule = this.rules.find((r) => r.wave === this.wave && !r.done);
        if (rule) {
          this.prompt
            .setText(this.cfg.touch ? "Tap Interact to set the next rule" : "Press E to set the next rule")
            .setPosition(this.console.x, this.console.y - 26)
            .setVisible(true);
          if (!rule.asked || interact) {
            rule.asked = true;
            this.requestQuestion(rule.anchor);
          }
        } else {
          this.prompt.setVisible(false);
          this.console.setAlpha(0.35);
          this.wave++;
          this.pushStatus();
          if (this.wave < this.waves) {
            this.phase = "break";
            this.breakTimer = 1800;
            this.showBanner(`WAVE ${this.wave + 1} / ${this.waves}`);
          } else {
            this.phase = "over";
            this.showBanner("NETWORK SECURED");
          }
        }
      } else if (held) {
        // reached the wall: opens by itself once
        held.asked = true;
        this.requestQuestion(held.anchor);
      } else if (this.threats.some((t) => t.state === "held")) {
        // a held threat whose question was closed: E reopens it, from any lane
        const waiting = this.threats.find((t) => t.state === "held")!;
        this.prompt
          .setText(this.cfg.touch ? "Held at the firewall · tap Interact" : "Held at the firewall · press E")
          .setPosition(waiting.sprite.x, waiting.sprite.y - 36)
          .setVisible(true);
        if (interact) this.requestQuestion(waiting.anchor);
      } else if (locked) {
        this.prompt.setText("Scanner recalibrating…").setPosition(this.scanner.x, this.scanner.y - 30).setVisible(true);
      } else if (leadIsSafe && laneSafe) {
        this.prompt
          .setText(this.cfg.touch ? "Tap Interact to inspect" : "Press E to inspect")
          .setPosition(laneSafe.sprite.x, laneSafe.sprite.y - 36)
          .setVisible(true);
        if (interact) this.falseAlarm(laneSafe);
      } else if (lead) {
        this.prompt
          .setText(this.cfg.touch ? "Tap Interact to inspect" : "Press E to inspect")
          .setPosition(lead.sprite.x, lead.sprite.y - 36)
          .setVisible(true);
        if (interact) {
          lead.asked = true;
          this.requestQuestion(lead.anchor);
        }
      } else {
        this.prompt.setVisible(false);
      }
    }
  }
}
