"use client";

/* ══════════════════════════════════════════════════════════════
   SOUND EFFECTS

   Plays your own retro sound files from /public/sounds when they
   exist, and falls back to short synthesized chiptune beeps when
   they don't, so nothing breaks before the files are added.

   Put these in public/sounds/ (mp3):
     countdown-tick.mp3   3, 2, 1
     countdown-go.mp3     GO!
     open.mp3             a question pops up
     correct.mp3          right answer
     wrong.mp3            wrong answer
     pause.mp3            game paused / interrupted
     pass.mp3             results: passed
     fail.mp3             results: not passed

   Students can mute with the speaker button (remembered per browser).
   ══════════════════════════════════════════════════════════════ */

export type SoundName = "tick" | "go" | "open" | "correct" | "wrong" | "pause" | "pass" | "fail";

const FILES: Record<SoundName, string> = {
  tick: "/sounds/countdown-tick.mp3",
  go: "/sounds/countdown-go.mp3",
  open: "/sounds/open.mp3",
  correct: "/sounds/correct.mp3",
  wrong: "/sounds/wrong.mp3",
  pause: "/sounds/pause.mp3",
  pass: "/sounds/pass.mp3",
  fail: "/sounds/fail.mp3",
};

const MUTE_KEY = "nq:sound-muted";
const VOLUME = 0.55;

let ctx: AudioContext | null = null;
const files = new Map<SoundName, HTMLAudioElement | "missing" | "loading">();

export function isMuted() {
  try {
    return typeof window !== "undefined" && localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* storage unavailable: stays for this page only */
  }
}

/** Start loading the sound files (call once when a game or countdown mounts). */
export function preloadSounds() {
  if (typeof window === "undefined") return;
  (Object.keys(FILES) as SoundName[]).forEach(load);
}

function load(name: SoundName) {
  if (files.has(name)) return;
  files.set(name, "loading");
  const a = new Audio();
  a.preload = "auto";
  a.volume = VOLUME;
  a.addEventListener("canplaythrough", () => files.set(name, a), { once: true });
  a.addEventListener("error", () => files.set(name, "missing"), { once: true });
  a.src = FILES[name];
  a.load();
}

function audioCtx() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, ms: number, type: OscillatorType = "square", gain = 0.05, delay = 0) {
  const a = audioCtx();
  if (!a) return;
  const t = a.currentTime + delay / 1000;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}

/* 8-bit style fallbacks. */
const SYNTH: Record<SoundName, () => void> = {
  tick: () => tone(660, 110),
  go: () => {
    tone(880, 110);
    tone(1320, 240, "square", 0.05, 100);
  },
  open: () => tone(520, 70, "triangle", 0.05),
  correct: () => {
    tone(740, 80, "square", 0.05);
    tone(988, 80, "square", 0.05, 80);
    tone(1480, 160, "square", 0.05, 160);
  },
  wrong: () => {
    tone(220, 140, "square", 0.045);
    tone(165, 220, "square", 0.045, 130);
  },
  pause: () => tone(330, 140, "triangle", 0.05),
  pass: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 320 : 120, "square", 0.05, i * 110)),
  fail: () => [392, 330, 262].forEach((f, i) => tone(f, i === 2 ? 320 : 140, "square", 0.045, i * 150)),
};

function sweep(f0: number, f1: number, ms: number, type: OscillatorType = "square", gain = 0.04, delay = 0) {
  const a = audioCtx();
  if (!a) return;
  const t = a.currentTime + delay / 1000;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + ms / 1000);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(ms: number, gain = 0.06, cutoff = 1800, delay = 0) {
  const a = audioCtx();
  if (!a) return;
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + delay / 1000;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(cutoff, t);
  f.frequency.exponentialRampToValueAtTime(120, t + ms / 1000);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
  src.stop(t + ms / 1000 + 0.02);
}

/* ───────────── in-game sounds (synthesized, throttled) ─────────────
   Short and quiet so they sit under the music; the same sound can't
   stack faster than its gap, so auto-fire never turns into a buzz. */
type GameSound = "shoot" | "hit" | "explode" | "power" | "jump" | "bounce" | "break" | "eat" | "spotted" | "alarm" | "reload" | "hurt" | "threat";
const GAME: Record<GameSound, { gap: number; play: () => void }> = {
  shoot: { gap: 70, play: () => sweep(1100, 420, 60, "square", 0.018) },
  hit: { gap: 40, play: () => tone(320, 45, "square", 0.025) },
  explode: { gap: 60, play: () => noise(260, 0.07, 2200) },
  power: { gap: 150, play: () => [660, 880, 1320].forEach((f, i) => tone(f, 70, "square", 0.035, i * 60)) },
  jump: { gap: 90, play: () => sweep(280, 760, 130, "square", 0.03) },
  bounce: { gap: 40, play: () => tone(520, 40, "triangle", 0.05) },
  break: { gap: 30, play: () => {
    tone(1250, 35, "square", 0.022);
    noise(70, 0.03, 3000);
  } },
  eat: { gap: 60, play: () => sweep(600, 1000, 70, "square", 0.03) },
  spotted: { gap: 400, play: () => {
    tone(1320, 70, "square", 0.04);
    tone(1320, 110, "square", 0.04, 110);
  } },
  alarm: { gap: 900, play: () => [0, 1, 2].forEach((i) => sweep(600, 950, 220, "sawtooth", 0.035, i * 240)) },
  reload: { gap: 300, play: () => {
    noise(30, 0.05, 4000);
    noise(30, 0.05, 4000, 160);
  } },
  hurt: { gap: 200, play: () => {
    sweep(420, 90, 260, "square", 0.05);
    noise(160, 0.05, 1200);
  } },
  threat: { gap: 1500, play: () => {
    tone(147, 180, "sawtooth", 0.035);
    tone(139, 260, "sawtooth", 0.035, 190);
  } },
};
const lastPlayed = new Map<GameSound, number>();

function playGame(name: GameSound) {
  if (typeof window === "undefined" || isMuted()) return;
  const s = GAME[name];
  if (!s) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1e9) < s.gap) return;
  lastPlayed.set(name, now);
  s.play();
}

function play(name: SoundName) {
  if (typeof window === "undefined" || isMuted()) return;
  const f = files.get(name);
  if (f instanceof HTMLAudioElement) {
    /* Clone so quick repeats overlap instead of cutting each other off. */
    const a = f.cloneNode(true) as HTMLAudioElement;
    a.volume = VOLUME;
    a.play().catch(() => SYNTH[name]());
    return;
  }
  if (!f) load(name);
  SYNTH[name]();
}

export const sfx = {
  tick: () => play("tick"),
  go: () => play("go"),
  open: () => play("open"),
  correct: () => play("correct"),
  wrong: () => play("wrong"),
  pause: () => play("pause"),
  pass: () => play("pass"),
  fail: () => play("fail"),
  /** An in-game sound named by the scene. */
  game: (name: GameSound) => playGame(name),
};
