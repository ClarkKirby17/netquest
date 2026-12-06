import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameSound, WorldAnswerResult, WorldQuestion } from "./bridge";

/* ══════════════════════════════════════════════════════════════
   BASE ASSESSMENT SCENE

   What every game scene shares, so the five games don't each
   re-implement it:
   • bridge wiring (mark-done, input on/off, ready) and cleanup
   • keyboard + touch movement vector, interact presses
   • turning Phaser's key capture off while a question is open
   Each game extends this and draws its own world and mechanics.
   ══════════════════════════════════════════════════════════════ */

export type MoveKeys = Record<"W" | "A" | "S" | "D" | "UP" | "DOWN" | "LEFT" | "RIGHT" | "E" | "SPACE", Phaser.Input.Keyboard.Key>;

export abstract class BaseAssessmentScene extends Phaser.Scene {
  protected ready = false;
  protected inputOn = true;
  protected keys!: MoveKeys;
  private unsubs: (() => void)[] = [];

  constructor(key: string, protected bridge: GameBridge, protected cfg: BootConfig) {
    super({ key });
  }

  /** Call at the end of create(), after the world exists. */
  protected connect() {
    this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE") as MoveKeys;

    for (const d of this.cfg.done) {
      this.countFinished(d.correct);
      this.onMarkDone(d.anchor, d.correct, false);
    }
    this.threatLevel = Math.floor(this.threat);
    this.events.on(Phaser.Scenes.Events.UPDATE, this.tickThreat, this);

    this.unsubs.push(
      this.bridge.on("mark-done", ({ anchor, correct }) => {
        this.countFinished(correct);
        this.onMarkDone(anchor, correct, true);
      }),
      this.bridge.on("set-input", ({ enabled }) => this.setInputEnabled(enabled)),
      this.bridge.on("set-ready", ({ ready }) => {
        this.ready = ready;
      }),
      this.bridge.on("question", (q) => {
        this.worldQuestion = q;
        this.onWorldQuestion(q);
      }),
      this.bridge.on("answer-result", (r) => {
        this.answerPending = false;
        /* Over: no more picks for this question, even while its objects fade out. */
        if (r.final && !r.failed && this.worldQuestion?.anchor === r.anchor) this.worldQuestion = null;
        if (!r.failed && !r.correct) this.wrongCount += 0.25;
        if (!r.failed) this.onAnswerResult(r);
      }),
      this.bridge.on("question-closed", ({ anchor }) => {
        if (this.worldQuestion?.anchor === anchor) this.worldQuestion = null;
        this.answerPending = false;
        this.onQuestionClosed(anchor);
      })
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.disconnect, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.disconnect, this);

    this.bridge.emit("ready", undefined);
  }

  private disconnect() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.events.off(Phaser.Scenes.Events.UPDATE, this.tickThreat, this);
  }

  /* ── threat: how hard the game is right now ──
     Every action game reads `threat` (0–10) for its own kind of
     pressure: more enemies, faster traffic, new attack patterns. It
     rises with each finished question, with wrong answers and with
     time played. Difficulty sets where it starts and how fast it climbs. */
  private finishedCount = 0;
  private wrongCount = 0;
  private playMs = 0;
  private threatLevel = 0;

  /** easy | medium | hard ("normal" counts as medium). */
  protected get difficulty(): "easy" | "medium" | "hard" {
    const d = String(this.cfg.settings.difficulty ?? "easy");
    return d === "hard" ? "hard" : d === "medium" || d === "normal" ? "medium" : "easy";
  }

  /** 0 (calm) to 10 (everything at once). */
  protected get threat() {
    const start = { easy: 0, medium: 1, hard: 2 }[this.difficulty];
    const rate = { easy: 0.4, medium: 0.55, hard: 0.7 }[this.difficulty];
    const progress = this.finishedCount + this.wrongCount + this.playMs / 75000;
    return Math.min(10, start + rate * progress);
  }

  /** Called when threat passes a whole number (2, 3, …): show it if you like. */
  protected onThreatUp(_level: number): void {}

  private countFinished(correct: boolean) {
    this.finishedCount += 1;
    if (!correct) this.wrongCount += 0.5;
  }

  private tickThreat(_time: number, delta: number) {
    if (!this.ready || !this.inputOn) return;
    this.playMs += Math.min(delta, 100);
    const level = Math.floor(this.threat);
    if (level > this.threatLevel) {
      this.threatLevel = level;
      if (level >= 2) this.sfx("threat");
      this.onThreatUp(level);
    }
  }

  /** A question was finished (or was already, on resume). */
  protected abstract onMarkDone(anchor: string, correct: boolean, animate: boolean): void;

  /* ── in-game answering (only games with inWorldAnswers use these) ── */

  /** The question whose answers are out in the world right now, if any. */
  protected worldQuestion: WorldQuestion | null = null;
  /** A pick is on its way to the server: ignore further picks until it's back. */
  protected answerPending = false;

  /** Spawn answer objects for this question. */
  protected onWorldQuestion(_q: WorldQuestion): void {}
  /** React the pick (burst, reward, penalty); remove objects when final. */
  protected onAnswerResult(_r: WorldAnswerResult): void {}
  /** Remove any answer objects for this anchor. */
  protected onQuestionClosed(_anchor: string): void {}

  /** The player chose this answer object. */
  protected pickAnswer(choiceId: number) {
    const q = this.worldQuestion;
    if (!q || this.answerPending || !this.ready || !this.inputOn) return false;
    if (!q.choices.some((c) => c.id === choiceId)) return false;
    this.answerPending = true;
    this.bridge.emit("answer", { anchor: q.anchor, questionId: q.questionId, choiceId });
    return true;
  }

  protected setInputEnabled(enabled: boolean) {
    this.inputOn = enabled;
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.enabled = enabled;
    kb.resetKeys(); // nothing stays "held" after a pause
    if (enabled) kb.enableGlobalCapture();
    else kb.disableGlobalCapture(); // the question overlay needs Space / arrows / Enter
    this.bridge.input.x = 0;
    this.bridge.input.y = 0;
  }

  /** Keyboard + joystick, length ≤ 1. */
  protected moveVector() {
    const k = this.keys;
    let x = (k.LEFT.isDown || k.A.isDown ? -1 : 0) + (k.RIGHT.isDown || k.D.isDown ? 1 : 0);
    let y = (k.UP.isDown || k.W.isDown ? -1 : 0) + (k.DOWN.isDown || k.S.isDown ? 1 : 0);
    x += this.bridge.input.x;
    y += this.bridge.input.y;
    const len = Math.hypot(x, y);
    if (len < 0.08) return { x: 0, y: 0 };
    const s = Math.min(1, len) / len;
    return { x: x * s, y: y * s };
  }

  /** E / Space / touch Interact, once per press. */
  protected interactPressed() {
    const k = this.keys;
    return (
      Phaser.Input.Keyboard.JustDown(k.E) ||
      Phaser.Input.Keyboard.JustDown(k.SPACE) ||
      this.bridge.consumeInteract()
    );
  }

  protected speedFor(normal: number) {
    const s = String(this.cfg.settings.moveSpeed ?? "normal");
    return s === "slow" ? normal * 0.72 : s === "fast" ? normal * 1.28 : normal;
  }

  /** Lives are kept by the page (arcade runs). */
  protected get hasLives() {
    return typeof this.cfg.lives === "number" && this.cfg.lives > 0;
  }

  /** The player got hit: costs a heart when the run has lives. */
  protected loseLife(reason?: string) {
    if (this.ready && this.inputOn) this.bridge.emit("hurt", { reason });
  }

  /** A sound effect (React plays it, so the mute button covers it). */
  protected sfx(name: GameSound) {
    if (this.ready && this.inputOn) this.bridge.emit("sfx", { name });
  }

  /** Tell React the goal was reached (goal-based games). */
  protected reachGoal() {
    if (this.ready) this.bridge.emit("complete", undefined);
  }

  /** A short game-specific line in the HUD. */
  protected setStatus(text: string) {
    this.bridge.emit("status", { text });
  }

  /** A progress meter under the HUD (value 0–1). */
  protected setProgress(value: number, label: string) {
    this.bridge.emit("progress", { value: Math.max(0, Math.min(1, value)), label });
  }

  /** Ask React to open the question attached to this anchor. */
  protected requestQuestion(anchor: string) {
    const slot = this.cfg.slots.find((s) => s.anchor === anchor);
    if (slot && this.ready && this.inputOn) {
      this.bridge.emit("interact", { anchor, questionId: slot.questionId });
    }
  }
}
