import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound } from "../core/bridge";
import { PAL, HEX } from "../core/art";
import {
  BROADCAST, explain, isDifficulty, makeScenario, readLog, replay,
  type Difficulty, type Scenario, type TableRow, type Why,
} from "@/lib/skill/mac-rush";

/* ══════════════════════════════════════════════════════════════
   MAC TABLE RUSH

   You are SW1. PCs hang off its ports (and on Medium/Hard a second
   switch, SW2, with three PCs behind one port). One frame at a time
   comes in: the switch learns its source MAC (the table row lights up),
   then you decide before the timer runs out:
     port key / click a port  → forward out that port
     F / Flood                → every port except the one it came in on
     D / Drop                 → filter it
   Every decision goes to the page as a log entry ("7:F"); the server
   rebuilds this exact run from the session id and grades it. The scene
   shows right/wrong straight away, from the same shared rules.
   ══════════════════════════════════════════════════════════════ */

const W = 1000;
const H = 600;
const SW_X0 = 40;
const SW_X1 = 700;
const SW_Y = 300;
const SW_H = 58;
const HOST_Y = 168;
const CARD_Y = 404;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const SANS = "Inter, system-ui, sans-serif";

type Step = ReturnType<typeof replay>[number];
type HostView = { name: string; mac: string; port: number; box: Phaser.GameObjects.Container };

export class RushScene extends Phaser.Scene {
  private scn: Scenario | null = null;
  private steps: Step[] = [];
  private difficulty: Difficulty = "easy";
  private index = 0;
  private right = 0;
  private wrong = 0;
  private ready = false;
  private inputOn = true;
  private deciding = false;
  private timeLeft = 0;
  private finished = false;
  private unsubs: (() => void)[] = [];

  private portX: number[] = [];
  private portBoxes: Phaser.GameObjects.Rectangle[] = [];
  private portLabels: Phaser.GameObjects.Text[] = [];
  private cables!: Phaser.GameObjects.Graphics;
  private hosts: HostView[] = [];
  private hostObjs: Phaser.GameObjects.GameObject[] = [];
  private where = new Map<string, number>();
  private tableTexts: Phaser.GameObjects.Text[] = [];
  private tableBg!: Phaser.GameObjects.Graphics;
  private card!: Phaser.GameObjects.Container;
  private cardTitle!: Phaser.GameObjects.Text;
  private cardSrc!: Phaser.GameObjects.Text;
  private cardDst!: Phaser.GameObjects.Text;
  private timerBar!: Phaser.GameObjects.Rectangle;
  private verdict!: Phaser.GameObjects.Text;
  private notice!: Phaser.GameObjects.Text;
  private envelope!: Phaser.GameObjects.Container;

  constructor(private bridge: GameBridge, private cfg: BootConfig) {
    super({ key: "mtr-play" });
  }

  /* ─────────────────────────── setup ─────────────────────────── */

  create() {
    this.cameras.main.setBackgroundColor(PAL.void);
    this.fit();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off("resize", this.onResize, this));

    this.unsubs.push(
      this.bridge.on("set-input", ({ enabled }) => {
        this.inputOn = enabled;
      }),
      this.bridge.on("set-ready", ({ ready }) => {
        this.ready = ready;
        if (ready && this.scn && !this.deciding && !this.finished) this.nextFrame();
      })
    );
    const off = () => {
      this.unsubs.forEach((u) => u());
      this.unsubs = [];
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    this.events.once(Phaser.Scenes.Events.DESTROY, off);

    if (!this.cfg.seed) {
      /* Quick Mission shows the world before a session exists; the page
         remounts the game with the session id once it starts. */
      this.add.text(W / 2, H / 2, "Booting the switch…", { fontFamily: SANS, fontSize: "20px", color: PAL.muted }).setOrigin(0.5);
      this.bridge.emit("ready", undefined);
      return;
    }

    /* The run: the difficulty in the saved log wins (a reload keeps it). */
    const saved = readLog(this.cfg.log ?? []);
    const picked = String(this.cfg.settings.difficulty ?? "easy");
    this.difficulty = saved.difficulty ?? (isDifficulty(picked) ? picked : "easy");
    this.scn = makeScenario(this.cfg.seed, this.difficulty);
    this.steps = replay(this.scn);
    /* Continue after the last logged decision; replay its score. */
    let last = -1;
    for (const [i, p] of saved.picks) {
      if (i >= this.steps.length) continue;
      last = Math.max(last, i);
      if (p === this.steps[i].action) this.right++;
      else this.wrong++;
    }
    this.index = last + 1;
    if (!saved.difficulty) this.log(`d:${this.difficulty}`);

    for (const h of this.scn.hosts) this.where.set(h.mac, h.port);
    for (let i = 0; i < this.index; i++) {
      const m = this.scn.frames[i]?.moved;
      if (m) this.where.set(this.scn.frames[i].src, m.to);
    }

    this.drawSwitch();
    this.drawHosts();
    this.drawTablePanel();
    this.drawCard();
    this.drawButtons();
    this.bindKeys();
    this.renderTable(this.index > 0 ? this.steps[this.index - 1].table : []);
    this.status();

    this.bridge.emit("ready", undefined);
  }

  private fit() {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width / W, this.scale.height / H), 0.4, 3));
    cam.centerOn(W / 2, H / 2 + 10);
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.resize(size.width, size.height);
    this.fit();
  }

  /* ─────────────────────────── drawing ─────────────────────────── */

  private text(x: number, y: number, s: string, size: number, color: string = PAL.text, font = MONO, bold = false) {
    return this.add
      .text(x, y, s, { fontFamily: font, fontSize: `${size}px`, color, fontStyle: bold ? "bold" : "normal" })
      .setResolution(2);
  }

  private drawSwitch() {
    const s = this.scn!;
    const g = this.add.graphics();
    g.fillStyle(0x151f31).fillRoundedRect(SW_X0, SW_Y, SW_X1 - SW_X0, SW_H, 10);
    g.lineStyle(2, 0x2b3d5c).strokeRoundedRect(SW_X0, SW_Y, SW_X1 - SW_X0, SW_H, 10);
    this.text(SW_X0 + 12, SW_Y + 6, "SW1  ·  you are this switch", 12, PAL.muted, SANS);

    const span = (SW_X1 - SW_X0) / s.ports;
    this.cables = this.add.graphics().setDepth(-1);
    for (let p = 1; p <= s.ports; p++) {
      const x = SW_X0 + span * (p - 0.5);
      this.portX[p] = x;
      const box = this.add
        .rectangle(x, SW_Y + SW_H - 16, 34, 22, 0x0a1220)
        .setStrokeStyle(2, 0x3d5378)
        .setInteractive({ useHandCursor: true });
      box.on("pointerdown", () => this.decide(String(p)));
      box.on("pointerover", () => this.deciding && box.setStrokeStyle(2, HEX.wire));
      box.on("pointerout", () => box.setStrokeStyle(2, 0x3d5378));
      this.portBoxes[p] = box;
      this.portLabels[p] = this.text(x, SW_Y + SW_H - 16, `${p}`, 14, PAL.text, MONO, true).setOrigin(0.5);
    }
  }

  private drawHosts() {
    const s = this.scn!;
    const byPort = new Map<number, { name: string; mac: string }[]>();
    for (const h of s.hosts) {
      const port = this.where.get(h.mac)!;
      byPort.set(port, [...(byPort.get(port) ?? []), { name: h.name, mac: h.mac }]);
    }
    this.hostObjs.forEach((o) => o.destroy());
    this.hostObjs = [];
    this.hosts = [];
    this.cables.clear();

    for (let p = 1; p <= s.ports; p++) {
      const x = this.portX[p];
      const list = byPort.get(p) ?? [];
      if (list.length === 0) {
        this.hostObjs.push(this.text(x, HOST_Y + 30, "empty", 11, "#5a6f8e", SANS).setOrigin(0.5));
        continue;
      }
      this.cables.lineStyle(2, 0x2b3d5c).lineBetween(x, HOST_Y + 44, x, SW_Y + SW_H - 28);

      const box = this.add.container(x, HOST_Y);
      this.hostObjs.push(box);
      if (p === s.uplinkPort) {
        /* SW2 with its PCs: several MACs live behind this one port. */
        const h = 26 + list.length * 18;
        const g = this.add.graphics();
        g.fillStyle(0x0f1826).fillRoundedRect(-52, 44 - h, 104, h, 8);
        g.lineStyle(1.5, HEX.wire, 0.6).strokeRoundedRect(-52, 44 - h, 104, h, 8);
        box.add(g);
        box.add(this.text(0, 44 - h + 5, "SW2", 12, PAL.wire, MONO, true).setOrigin(0.5, 0));
        list.forEach((pc, k) => {
          box.add(this.text(-46, 44 - h + 22 + k * 18, `${pc.name} ${pc.mac.slice(5)}`, 10, PAL.text).setOrigin(0, 0));
        });
      } else {
        const pc = list[0];
        const g = this.add.graphics();
        g.fillStyle(0x0f1826).fillRoundedRect(-30, 0, 60, 40, 6);
        g.lineStyle(1.5, 0x3d5378).strokeRoundedRect(-30, 0, 60, 40, 6);
        g.fillStyle(0x00c9ff, 0.18).fillRect(-22, 6, 44, 20);
        box.add(g);
        box.add(this.text(0, 16, pc.name, 12, PAL.text, MONO, true).setOrigin(0.5));
        /* Long MACs alternate rows so neighbours never overlap. */
        const below = s.ports > 6 && p % 2 === 0 ? 62 : 48;
        box.add(this.text(0, below, pc.mac, 10, PAL.muted).setOrigin(0.5, 0));
      }
      for (const pc of list) this.hosts.push({ name: pc.name, mac: pc.mac, port: p, box });
    }
  }

  private drawTablePanel() {
    const x = 730;
    this.tableBg = this.add.graphics();
    this.tableBg.fillStyle(0x0f1826).fillRoundedRect(x, 96, 240, 444, 10);
    this.tableBg.lineStyle(1.5, 0x1e2c44).strokeRoundedRect(x, 96, 240, 444, 10);
    this.text(x + 14, 108, "MAC address table", 14, PAL.text, SANS, true);
    const aging = this.scn!.aging;
    this.text(x + 14, 130, aging ? `entries expire after ${aging} frames unused` : "learned from source addresses", 10, PAL.muted, SANS);
    this.text(x + 14, 156, "MAC", 11, PAL.muted);
    this.text(x + 150, 156, "PORT", 11, PAL.muted);
    if (aging) this.text(x + 196, 156, "AGE", 11, PAL.muted);
  }

  private renderTable(rows: TableRow[]) {
    this.tableTexts.forEach((t) => t.destroy());
    this.tableTexts = [];
    const x = 730;
    const aging = this.scn!.aging;
    if (rows.length === 0) {
      this.tableTexts.push(this.text(x + 14, 182, "(empty)", 12, "#5a6f8e"));
      return;
    }
    rows.forEach((r, i) => {
      const y = 180 + i * 24;
      const color = r.fresh ? PAL.signal : PAL.text;
      const old = aging !== null && r.age >= aging - 2;
      this.tableTexts.push(this.text(x + 14, y, r.mac, 12, old ? PAL.warn : color));
      this.tableTexts.push(this.text(x + 162, y, String(r.port), 12, color, MONO, true));
      if (aging !== null) this.tableTexts.push(this.text(x + 202, y, String(r.age), 12, old ? PAL.warn : PAL.muted));
      if (r.fresh) {
        const glow = this.add.rectangle(x + 120, y + 8, 228, 22, HEX.signal, 0.12);
        this.tableTexts.push(glow as unknown as Phaser.GameObjects.Text);
        this.tweens.add({ targets: glow, alpha: 0, duration: 900, delay: 300 });
      }
    });
  }

  private drawCard() {
    this.card = this.add.container(0, 0);
    const g = this.add.graphics();
    g.fillStyle(0x0f1826).fillRoundedRect(SW_X0, CARD_Y, SW_X1 - SW_X0, 92, 10);
    g.lineStyle(1.5, 0x1e2c44).strokeRoundedRect(SW_X0, CARD_Y, SW_X1 - SW_X0, 92, 10);
    this.cardTitle = this.text(SW_X0 + 16, CARD_Y + 10, "", 13, PAL.muted, SANS);
    this.cardSrc = this.text(SW_X0 + 16, CARD_Y + 32, "", 15, PAL.text);
    this.cardDst = this.text(SW_X0 + 16, CARD_Y + 54, "", 15, PAL.text);
    const track = this.add.rectangle(SW_X0 + 16, CARD_Y + 82, SW_X1 - SW_X0 - 32, 4, 0x1e2c44).setOrigin(0, 0.5);
    this.timerBar = this.add.rectangle(SW_X0 + 16, CARD_Y + 82, SW_X1 - SW_X0 - 32, 4, HEX.signal).setOrigin(0, 0.5);
    this.card.add([g, this.cardTitle, this.cardSrc, this.cardDst, track, this.timerBar]);

    this.verdict = this.text((SW_X0 + SW_X1) / 2, CARD_Y + 100, "", 15, PAL.text, SANS, true).setOrigin(0.5, 0).setWordWrapWidth(SW_X1 - SW_X0);
    this.notice = this.text((SW_X0 + SW_X1) / 2, 92, "", 13, PAL.warn, SANS, true).setOrigin(0.5).setAlpha(0);

    /* The frame itself, travelling along the cables. */
    const env = this.add.graphics();
    env.fillStyle(0xe8f4ff).fillRect(-11, -8, 22, 16);
    env.lineStyle(1.5, 0x070d16).lineBetween(-11, -8, 0, 1).lineBetween(11, -8, 0, 1);
    this.envelope = this.add.container(0, 0, [env]).setDepth(5).setVisible(false);
  }

  private button(x: number, label: string, key: string, color: number, onClick: () => void) {
    const c = this.add.container(x, 548);
    const bg = this.add.rectangle(0, 0, 150, 38, 0x151f31).setStrokeStyle(2, color).setInteractive({ useHandCursor: true });
    bg.on("pointerdown", onClick);
    bg.on("pointerover", () => bg.setFillStyle(0x1e2c44));
    bg.on("pointerout", () => bg.setFillStyle(0x151f31));
    c.add([bg, this.text(-8, 0, label, 14, PAL.text, SANS, true).setOrigin(0.5), this.text(56, 0, key, 11, PAL.muted).setOrigin(0.5)]);
    return c;
  }

  private drawButtons() {
    const mid = (SW_X0 + SW_X1) / 2;
    this.button(mid - 90, "Flood", "F", HEX.wire, () => this.decide("F"));
    this.button(mid + 90, "Drop", "D", HEX.alert, () => this.decide("D"));
    this.text(mid, 580, "or press / click the port number to forward", 11, PAL.muted, SANS).setOrigin(0.5);
  }

  private bindKeys() {
    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "f") this.decide("F");
      else if (k === "d") this.decide("D");
      else if (/^[1-9]$/.test(k) && Number(k) <= this.scn!.ports) this.decide(k);
    });
  }

  /* ─────────────────────────── the loop ─────────────────────────── */

  private nextFrame() {
    const s = this.scn!;
    if (this.index >= s.frames.length) {
      this.finish();
      return;
    }
    const f = s.frames[this.index];
    const st = this.steps[this.index];

    if (f.moved) {
      this.where.set(f.src, f.moved.to);
      this.drawHosts();
      this.flash(`${f.moved.name} was unplugged and moved to port ${f.moved.to}`);
    }

    this.cardTitle.setText(`Frame ${this.index + 1} of ${s.frames.length}  ·  arrived on port ${f.inPort}`);
    this.cardSrc.setText(`SRC  ${f.src}`);
    this.cardDst.setText(`DST  ${f.dst}${f.dst === BROADCAST ? "   (broadcast)" : ""}`);
    this.verdict.setText("");
    this.portBoxes.forEach((b, p) => b?.setFillStyle(p === f.inPort ? 0x1c2a40 : 0x0a1220));

    /* The frame comes down its cable into the port; the switch learns the source. */
    const x = this.portX[f.inPort];
    this.envelope.setPosition(x, HOST_Y + 50).setVisible(true).setAlpha(1).setScale(1);
    this.tweens.add({
      targets: this.envelope,
      y: SW_Y + SW_H - 34,
      duration: 380,
      ease: "Sine.easeIn",
      onComplete: () => {
        this.renderTable(st.table);
        this.sfx("bounce");
        this.deciding = true;
        this.timeLeft = s.seconds * 1000;
      },
    });
  }

  update(_t: number, dt: number) {
    if (!this.deciding || !this.scn) return;
    if (!this.ready || !this.inputOn) return;
    this.timeLeft -= dt;
    const frac = Phaser.Math.Clamp(this.timeLeft / (this.scn.seconds * 1000), 0, 1);
    this.timerBar.width = (SW_X1 - SW_X0 - 32) * frac;
    this.timerBar.fillColor = frac > 0.5 ? HEX.signal : frac > 0.25 ? HEX.warn : HEX.alert;
    if (this.timeLeft <= 0) this.decide("T");
  }

  private decide(pick: string) {
    if (!this.deciding || !this.ready || !this.inputOn || this.finished) return;
    this.deciding = false;
    const i = this.index;
    const f = this.scn!.frames[i];
    const st = this.steps[i];
    this.log(`${i}:${pick}`);
    const ok = pick === st.action;
    if (ok) this.right++;
    else this.wrong++;
    this.index++;
    this.status();
    this.sfx(ok ? "power" : "hurt");

    const said = this.describe(st.action, st.why);
    if (pick === "T") this.verdict.setColor(PAL.alert).setText(`Too slow! ${said}`);
    else if (ok) this.verdict.setColor(PAL.signal).setText(`✓ ${this.doneText(pick)}`);
    else this.verdict.setColor(PAL.alert).setText(`✗ ${said}`);

    this.animate(st.action, f.inPort, ok);
    this.time.delayedCall(ok ? 900 : 2300, () => {
      if (this.index >= this.scn!.frames.length) this.finish();
      else this.nextFrame();
    });
  }

  private describe(action: string, why: Why) {
    return explain(why, action, this.scn!.frames[this.index - 1].inPort);
  }

  private doneText(pick: string) {
    if (pick === "F") return "Flooded";
    if (pick === "D") return "Dropped (filtered)";
    return `Forwarded out port ${pick}`;
  }

  /* Show where the frame really goes (the right answer), green or red. */
  private animate(action: string, inPort: number, ok: boolean) {
    const tint = ok ? HEX.signal : HEX.alert;
    const from = { x: this.portX[inPort], y: SW_Y + SW_H - 34 };
    this.envelope.setVisible(false);
    const ports =
      action === "F"
        ? this.portX.map((_, p) => p).filter((p) => p && p !== inPort)
        : action === "D"
          ? []
          : [Number(action)];
    if (ports.length === 0) {
      const x = this.add.text(from.x, from.y - 4, "✕", { fontFamily: SANS, fontSize: "26px", color: ok ? PAL.signal : PAL.alert }).setOrigin(0.5).setDepth(6);
      this.tweens.add({ targets: x, alpha: 0, y: from.y - 24, duration: 900, onComplete: () => x.destroy() });
      return;
    }
    for (const p of ports) {
      const dot = this.add.rectangle(from.x, from.y, 18, 12, tint).setDepth(6);
      this.tweens.add({
        targets: dot,
        x: this.portX[p],
        y: HOST_Y + 46,
        duration: 520,
        ease: "Sine.easeInOut",
        onComplete: () => this.tweens.add({ targets: dot, alpha: 0, duration: 300, onComplete: () => dot.destroy() }),
      });
      this.portBoxes[p]?.setFillStyle(ok ? 0x0f3a2c : 0x3a1420);
    }
  }

  private flash(msg: string) {
    this.notice.setText(msg).setAlpha(1);
    this.tweens.add({ targets: this.notice, alpha: 0, delay: 2600, duration: 600 });
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.deciding = false;
    this.envelope.setVisible(false);
    this.cardTitle.setText("Shift over");
    this.cardSrc.setText(`${this.right} of ${this.scn!.frames.length} frames handled right`);
    this.cardDst.setText("");
    this.time.delayedCall(900, () => {
      if (this.ready) this.bridge.emit("complete", undefined);
    });
  }

  private status() {
    const n = this.scn?.frames.length ?? 0;
    this.bridge.emit("status", { text: `✓ ${this.right}  ✗ ${this.wrong}` });
    this.bridge.emit("progress", { value: n ? this.index / n : 0, label: `Frame ${Math.min(this.index + 1, n)} of ${n}` });
  }

  private log(entry: string) {
    this.bridge.emit("log", { entry });
  }

  private sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }
}
