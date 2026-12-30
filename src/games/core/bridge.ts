/* ══════════════════════════════════════════════════════════════
   REACT ↔ PHASER BRIDGE

   The only channel between the React shell (questions, overlays,
   server calls) and a Phaser scene (movement, objects). No Phaser
   import here, so React code can use it without loading Phaser.

   Phaser → React: "player wants to interact with anchor X", "ready".
   React → Phaser: "mark X done", "input on/off".
   Touch controls write straight into `input`, read every frame.
   ══════════════════════════════════════════════════════════════ */

export type Slot = { questionId: number; anchor: string; label: string };

/* In-game answering (games with inWorldAnswers): the question's answers
   become objects in the world, each wearing a letter. The scene never
   learns which one is right; React sends the pick to the server. */
export type WorldChoice = { id: number; letter: string; label: string };
export type WorldQuestion = {
  anchor: string;
  questionId: number;
  prompt: string;
  choices: WorldChoice[];
  triesLeft: number;
};
export type WorldAnswerResult = {
  anchor: string;
  choiceId: number;
  correct: boolean;
  /* The question is over (right, or out of tries). */
  final: boolean;
  /* Once it's over and was missed: the right choice(s), to show. */
  revealIds: number[];
  /* The pick didn't reach the server (network, paused…): nothing counted, pick again. */
  failed?: boolean;
};

/* In-game sound effects: the scene names one, React plays it (respecting mute). */
export type GameSound =
  | "shoot" | "hit" | "explode" | "power" | "jump" | "bounce" | "break"
  | "eat" | "spotted" | "alarm" | "reload" | "hurt" | "threat";

export type BridgeEvents = {
  /* Phaser → React */
  ready: undefined;
  interact: { anchor: string; questionId: number };
  /* The player reached the game's goal (exit, finish line…): finish now. */
  complete: undefined;
  /* A short game-specific line for the HUD, e.g. "♥ 3 · keys 1/2". */
  status: { text: string };
  /* A progress meter under the HUD (0–1), e.g. distance to the finish. */
  progress: { value: number; label: string };
  /* The player got hit (arcade games with lives: costs a heart). */
  hurt: { reason?: string };
  /* Play a sound effect. */
  sfx: { name: GameSound };
  /* The player picked an answer object in the world. */
  answer: { anchor: string; questionId: number; choiceId: number };
  /* Skill games: one decision for the server to grade (e.g. "4:F"). */
  log: { entry: string };
  /* React → Phaser */
  /* Spawn these answers in the world (the question banner is React's). */
  question: WorldQuestion;
  /* The server's verdict on a pick (also for picks made with keys 1–4). */
  "answer-result": WorldAnswerResult;
  /* Take the answer objects away (question over, or the session moved on). */
  "question-closed": { anchor: string };
  "mark-done": { anchor: string; correct: boolean };
  "set-input": { enabled: boolean };
  "set-ready": { ready: boolean };
};

type Handler<T> = (payload: T) => void;

export class GameBridge {
  /* Virtual joystick and buttons (touch). x/y in -1..1. */
  input = { x: 0, y: 0, interact: false };

  private handlers = new Map<keyof BridgeEvents, Set<Handler<never>>>();

  on<K extends keyof BridgeEvents>(event: K, fn: Handler<BridgeEvents[K]>): () => void {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(fn as Handler<never>);
    return () => this.handlers.get(event)?.delete(fn as Handler<never>);
  }

  emit<K extends keyof BridgeEvents>(event: K, payload: BridgeEvents[K]) {
    for (const fn of this.handlers.get(event) ?? []) {
      try {
        (fn as Handler<BridgeEvents[K]>)(payload);
      } catch (e) {
        console.error(`[bridge] ${String(event)}`, e);
      }
    }
  }

  /** One-shot interact press from the touch button. */
  consumeInteract() {
    const v = this.input.interact;
    this.input.interact = false;
    return v;
  }

  clear() {
    this.handlers.clear();
    this.input = { x: 0, y: 0, interact: false };
  }
}

/* What a game module receives when it boots. */
export type BootConfig = {
  slots: Slot[];
  /* Anchors already finished (resumed session). */
  done: { anchor: string; correct: boolean }[];
  settings: Record<string, unknown>;
  gameName: string;
  touch: boolean;
  /* Arcade games with lives: the page keeps the hearts and ends the run at 0.
     Scenes then skip their own "lives refill" / "reboot" safety nets. */
  lives?: number | null;
  /* Skill games: the session id (the run is built from it) and the
     decisions already logged (a reload continues from there). */
  seed?: string;
  log?: string[];
};

/* The slice of Phaser.Game the React side uses. */
export type HostedGame = {
  pause(): void;
  resume(): void;
  destroy(removeCanvas: boolean, noReturn?: boolean): void;
};

export type GameModule = {
  boot(parent: HTMLElement, bridge: GameBridge, config: BootConfig): HostedGame;
};
