"use client";

import type { AssessmentGame } from "@/db/schema";
import { isMuted } from "./sfx";

/* ══════════════════════════════════════════════════════════════
   GAME MUSIC

   An original chiptune loop for every game, played by a tiny
   sequencer on the Web Audio API: square-wave lead, triangle bass,
   noise drums. Nothing to download. The tunes are written below as
   16th-note steps (4 bars each), so they're easy to edit.

   Notation per step:  C5 = play a note   - = keep holding it   . = rest
   Drums per step:     k = kick   s = snare   h = hi-hat   . = nothing
   Bass styles turn one chord root per bar into a bass line.

   Off switch: the music button in the game bar, or Account →
   Preferences → "Game music". The sound mute silences it too.
   ══════════════════════════════════════════════════════════════ */

type BassStyle = "octaves" | "pulse" | "drive" | "drone" | "walk";
export type Song = {
  bpm: number;
  lead: string; // 64 steps
  leadWave: OscillatorType;
  chords: [string, string, string, string]; // bass root per bar
  bass: BassStyle;
  drums: string; // 16 steps, repeated each bar
  /* overall level, 0–1 (calm tunes sit lower) */
  level?: number;
};

export const SONGS: Record<AssessmentGame, Song> = {
  /* Explorer: an easy-going walk through the lab. C – Am – F – G */
  "network-explorer": {
    bpm: 124,
    leadWave: "square",
    lead:
      "E5 - G5 - C6 - - - B5 - G5 - E5 - - - | A5 - C6 - E6 - - - D6 - C6 - A5 - - - | " +
      "F5 - A5 - C6 - A5 - G5 - F5 - E5 - D5 - | D5 - G5 - B5 - D6 - - - C6 B5 A5 - G5 -",
    chords: ["C3", "A2", "F2", "G2"],
    bass: "octaves",
    drums: "k.h.s.h.k.h.s.hh",
  },
  /* Jumper: bouncy platformer. F – Dm – Bb – C */
  "packet-jumper": {
    bpm: 150,
    leadWave: "square",
    lead:
      "C6 . A5 . F5 . A5 . C6 . D6 . C6 - - . | D6 . A5 . F5 . A5 . D6 - C6 - A5 - - . | " +
      "Bb5 . D6 . F6 . D6 . Bb5 . A5 . G5 - - . | C6 . E6 . G6 - E6 . C6 . Bb5 . A5 . G5 .",
    chords: ["F2", "D2", "A#1", "C2"],
    bass: "pulse",
    drums: "k.h.s.hkk.h.s.h.",
  },
  /* Maze: rolling minor arpeggios, a little lost. Am – F – G – Em */
  "subnet-maze": {
    bpm: 112,
    leadWave: "triangle",
    lead:
      "A4 C5 E5 A5 E5 C5 A4 C5 E5 A5 B5 A5 E5 C5 A4 C5 | F4 A4 C5 F5 C5 A4 F4 A4 C5 F5 G5 F5 C5 A4 F4 A4 | " +
      "G4 B4 D5 G5 D5 B4 G4 B4 D5 G5 A5 G5 D5 B4 G4 B4 | E4 G4 B4 E5 B4 G4 E4 G4 B4 E5 G5 E5 D5 C5 B4 G4",
    chords: ["A2", "F2", "G2", "E2"],
    bass: "drone",
    drums: "k...h...s...h...",
    level: 0.85,
  },
  /* Firewall: tense and driving. Dm – Bb – C – A */
  "firewall-defense": {
    bpm: 140,
    leadWave: "square",
    lead:
      "D5 - - . F5 - - . A5 - G5 - F5 - E5 - | D5 - - . F5 - - . A#5 - A5 - G5 - F5 - | " +
      "E5 - - . G5 - - . C6 - A#5 - A5 - G5 - | A5 - - - C#6 - - - E6 - - - A5 - - -",
    chords: ["D2", "A#1", "C2", "A1"],
    bass: "drive",
    drums: "k.h.s.hkk.h.s.hs",
  },
  /* Racing: flat out. Em – C – D – B */
  "router-racing": {
    bpm: 172,
    leadWave: "square",
    lead:
      "E5 . G5 . B5 . E6 . D6 . B5 . G5 . A5 . | C6 . E5 . G5 . C6 . B5 . G5 . E5 . G5 . | " +
      "D6 . F#5 . A5 . D6 . C6 . A5 . F#5 . A5 . | B5 - - . D#6 - - . F#6 - E6 - D#6 - B5 -",
    chords: ["E2", "C2", "D2", "B1"],
    bass: "octaves",
    drums: "k.h.s.h.k.k.s.h.",
  },
  /* Doors: slow suspense, long notes and space. Bm – G – Em – F# */
  "door-challenge": {
    bpm: 100,
    leadWave: "triangle",
    lead:
      "F#5 - - - . . D5 - - - . . B4 - - - | G5 - - - . . D5 - - - . . B4 - - - | " +
      "E5 - - - . . G5 - - - . . B5 - - - | A#5 - - - - - - - F#5 - - - C#5 - - -",
    chords: ["B1", "G1", "E2", "F#1"],
    bass: "drone",
    drums: "k.......s.....h.",
    level: 0.9,
  },
  /* Packet Run: bright runner. G – Em – C – D */
  "packet-run": {
    bpm: 160,
    leadWave: "square",
    lead:
      "G5 . B5 . D6 . B5 . G5 . A5 . B5 - - . | E5 . G5 . B5 . G5 . E6 - D6 - B5 - - . | " +
      "C6 . E6 . G6 . E6 . C6 . D6 . E6 - C6 . | D6 . C6 . B5 . A5 . F#5 . A5 . D6 - - .",
    chords: ["G2", "E2", "C2", "D2"],
    bass: "pulse",
    drums: "k.hkh.s.k.hkh.s.",
  },
  /* Packet Invaders: arcade-shooter march, heroic minor. Cm – Ab – Bb – G */
  "packet-invaders": {
    bpm: 150,
    leadWave: "square",
    lead:
      "C5 . C5 . G5 - - . D#5 . F5 . G5 - - . | G#5 . G5 . F5 . D#5 . C5 - - - G4 - - . | " +
      "A#4 . D5 . F5 . A#5 - - . A5 . A#5 . C6 . | B5 - - . G5 - - . D5 - F5 - G5 - - .",
    chords: ["C2", "G#1", "A#1", "G1"],
    bass: "drive",
    drums: "k.hsk.hsk.hskshs",
  },
  /* Botnet Boss: driving boss-fight theme. Dm – Bb – C – A */
  "botnet-boss": {
    bpm: 168,
    leadWave: "sawtooth",
    lead:
      "D5 . D5 . A5 . D5 . C6 - A5 - F5 . E5 . | D5 . D5 . A#5 . D5 . A5 - G5 - F5 - - . | " +
      "E5 . E5 . C6 . E5 . A#5 - G5 - E5 . F5 . | C#5 . E5 . A5 . C#6 . E6 - - . A5 - - .",
    chords: ["D2", "A#1", "C2", "A1"],
    bass: "drive",
    drums: "kkhskkhskkhsk.ss",
  },
  /* Bit Breaker: bouncy, bright major. C – Am – F – G */
  "bit-breaker": {
    bpm: 140,
    leadWave: "square",
    lead:
      "E5 . G5 . C6 . G5 . E5 . G5 . C6 - - . | E5 . A5 . C6 . A5 . E5 . A5 . E6 - - . | " +
      "F5 . A5 . C6 . A5 . F5 . A5 . D6 - C6 . | D6 . B5 . G5 . B5 . D6 - - . G5 - - .",
    chords: ["C2", "A1", "F1", "G1"],
    bass: "pulse",
    drums: "k.h.s.h.k.k.s.hs",
  },
  /* Signal Snake: slinky minor groove. Em – C – D – B */
  "signal-snake": {
    bpm: 126,
    leadWave: "triangle",
    lead:
      "E5 . . G5 . . B5 . A5 . G5 . E5 - - . | E5 . . G5 . . C6 . B5 . A5 . G5 - - . | " +
      "F#5 . . A5 . . D6 . C6 . A5 . F#5 - D5 . | D#5 . F#5 . B5 . D#6 - - . B5 . F#5 - - .",
    chords: ["E2", "C2", "D2", "B1"],
    bass: "walk",
    drums: "k..hs.h.k.khs.h.",
  },
  /* Ping Pong: bouncy back-and-forth, A major. A – F#m – D – E */
  "ping-pong": {
    bpm: 150,
    leadWave: "square",
    lead:
      "A5 . E5 . A5 . E5 . C#6 . A5 . E6 - - . | F#5 . C#5 . F#5 . C#5 . A5 . F#5 . C#6 - - . | " +
      "D5 . A5 . D6 . A5 . F#5 . A5 . D6 - B5 . | E5 . G#5 . B5 . E6 . D6 - C#6 - B5 - - .",
    chords: ["A1", "F#1", "D2", "E2"],
    bass: "pulse",
    drums: "k.hsk.hsk.hsk.ss",
  },
  /* Packet Storm: fast action theme, F minor. Fm – Db – Eb – C */
  "packet-storm": {
    bpm: 172,
    leadWave: "sawtooth",
    lead:
      "F5 . F5 . G#5 . C6 . F5 . G#5 - C6 . D#6 . | F5 . F5 . G#5 . C#6 . F5 . G#5 - C#6 . F6 . | " +
      "D#5 . G5 . A#5 . D#6 . D6 . A#5 - G5 . A#5 . | C6 - - . G5 . C6 . E6 - - . C6 - G5 .",
    chords: ["F1", "C#2", "D#2", "C2"],
    bass: "drive",
    drums: "kshskshskshsksss",
  },
  /* Data Center Heist: sneaky spy loop, D minor, sparse. Dm – Bb – Gm – A */
  "data-center-chase": {
    bpm: 104,
    leadWave: "triangle",
    lead:
      "D5 . . . F5 . E5 . D5 . . . A4 . . . | D5 . . . F5 . G5 . A5 . . . F5 . . . | " +
      "G5 . . . A#5 . A5 . G5 . . . D5 . . . | E5 . . . G5 . F5 . E5 . C#5 . A4 . . .",
    chords: ["D2", "A#1", "G1", "A1"],
    bass: "walk",
    drums: "k...h.s.k.k.h.s.",
    level: 0.7,
  },
  /* MAC Table Rush: busy switch-room groove, E minor. Em – C – G – D */
  "mac-table-rush": {
    bpm: 132,
    leadWave: "square",
    lead:
      "E5 . G5 . B5 . G5 . E5 . B4 . E5 . G5 . | C5 . E5 . G5 . E5 . C5 . G4 . C5 . E5 . | " +
      "D5 . G5 . B5 . D6 . B5 . G5 . D5 . G5 . | F#5 . A5 . D6 - - . A5 . F#5 . D5 . . .",
    chords: ["E2", "C2", "G1", "D2"],
    bass: "pulse",
    drums: "k.h.s.h.k.k.s.h.",
    level: 0.75,
  },
  /* Net Strike: driving run-and-gun march, A minor. Am – F – G – E */
  "net-strike": {
    bpm: 150,
    leadWave: "square",
    lead:
      "A4 . A4 . C5 . E5 . A5 - G5 . E5 . C5 . | F4 . A4 . C5 . F5 . A5 - G5 . F5 . C5 . | " +
      "G4 . B4 . D5 . G5 . B5 - A5 . G5 . D5 . | E5 . G#5 . B5 . E6 - - . D6 . B5 . G#5 .",
    chords: ["A1", "F1", "G1", "E1"],
    bass: "drive",
    drums: "k.h.s.h.k.k.s.hk",
  },
  /* Console Quest: a dungeon march, minor and steady. Dm – Bb – C – A */
  "console-quest": {
    bpm: 132,
    leadWave: "triangle",
    lead:
      "D5 . A4 . D5 E5 F5 . E5 . D5 . C5 . A4 . | Bb4 . F4 . Bb4 C5 D5 . C5 . Bb4 . A4 . F4 . | " +
      "C5 . G4 . C5 D5 E5 . G5 . F5 . E5 . C5 . | A4 . C#5 . E5 . A5 - G5 . E5 . C#5 . A4 .",
    chords: ["D1", "A#0", "C1", "A0"],
    bass: "drive",
    drums: "k...s..kk...s...",
  },
  /* Stack Drop: quick rising arpeggios, an original tune. Am – F – G – E */
  "stack-drop": {
    bpm: 150,
    leadWave: "square",
    lead:
      "A4 . C5 E5 A5 . G5 E5 C5 . E5 . A4 . . . | F4 . A4 C5 F5 . E5 C5 A4 . C5 . F4 . . . | " +
      "G4 . B4 D5 G5 . F5 D5 B4 . D5 . G4 . . . | E4 . G#4 B4 E5 . D5 B4 G#4 . B4 . E5 - - .",
    chords: ["A0", "F0", "G0", "E0"],
    bass: "drive",
    drums: "k.h.s.h.k.h.s.hh",
  },
  /* Signal Racer: a driving synth line, sunset-highway mood. Em – C – G – D */
  "signal-racer": {
    bpm: 140,
    leadWave: "sawtooth",
    lead:
      "E5 . B4 . E5 . G5 . F#5 . E5 . B4 . . . | C5 . G4 . C5 . E5 . D5 . C5 . G4 . . . | " +
      "G4 . D5 . G5 . B5 . A5 . G5 . D5 . . . | D5 . F#5 . A5 . D6 . C#6 . A5 . F#5 . E5 .",
    chords: ["E1", "C1", "G0", "D1"],
    bass: "drive",
    drums: "k.h.s.hkk.h.s.h.",
  },
  /* Bit Blaster: bright space-arcade bleeps, in a hurry. Cm – Ab – Bb – G */
  "bit-blaster": {
    bpm: 168,
    leadWave: "square",
    lead:
      "C5 G5 C6 G5 Eb5 G5 C6 . D6 . C6 . Bb5 . G5 . | Ab4 Eb5 Ab5 Eb5 C5 Eb5 Ab5 . Bb5 . Ab5 . G5 . Eb5 . | " +
      "Bb4 F5 Bb5 F5 D5 F5 Bb5 . C6 . Bb5 . Ab5 . F5 . | G4 D5 G5 D5 B4 D5 G5 . B5 - - . D6 - - .",
    chords: ["C1", "G#0", "A#0", "G0"],
    bass: "drive",
    drums: "k.hhs.hhk.hhs.hh",
  },
  /* Cable Crew: a busy, bouncy work-shift groove. F – Dm – Bb – C */
  "cable-crew": {
    bpm: 128,
    leadWave: "triangle",
    lead:
      "F5 . A5 C6 . A5 G5 F5 . . C5 F5 G5 A5 . . | D5 . F5 A5 . F5 E5 D5 . . A4 D5 E5 F5 . . | " +
      "Bb4 . D5 F5 . D5 C5 Bb4 . . F5 . E5 D5 . . | C5 . E5 G5 . E5 F5 G5 A5 . G5 . E5 - - .",
    chords: ["F1", "D1", "A#0", "C1"],
    bass: "walk",
    drums: "k.h.s.hkk.h.s.h.",
  },
  /* Broadcast Bomber: a bouncy chiptune march for a maze. Am – F – C – G */
  "arp-bomber": {
    bpm: 150,
    leadWave: "square",
    lead:
      "A4 . C5 E5 . C5 A4 . E5 . D5 C5 B4 . . . | F4 . A4 C5 . A4 F4 . C5 . B4 A4 G4 . . . | " +
      "C5 . E5 G5 . E5 C5 . G5 . F5 E5 D5 . . . | G4 . B4 D5 . B4 G4 . D5 . E5 F5 G5 - - .",
    chords: ["A0", "F0", "C1", "G0"],
    bass: "drive",
    drums: "k.h.s.h.k.k.s.hh",
  },
  /* Binary of the Dead: a creepy, driving minor-key groove. Em – C – Am – B */
  "binary-dead": {
    bpm: 132,
    leadWave: "sawtooth",
    lead:
      "E4 . G4 . B4 . E5 . D#5 . B4 . G4 . F#4 . | C4 . E4 . G4 . C5 . B4 . G4 . E4 . D4 . | " +
      "A3 . C4 . E4 . A4 . G#4 . E4 . C4 . B3 . | B3 . D#4 . F#4 . B4 - - . A4 . F#4 . D#4 .",
    chords: ["E1", "C1", "A0", "B0"],
    bass: "drive",
    drums: "k...s..kk...s.h.",
  },
  /* Packet Courier: a sunny, bouncy driving tune. C – Am – F – G */
  "packet-courier": {
    bpm: 140,
    leadWave: "square",
    lead:
      "E5 . G5 . C6 . G5 E5 D5 . E5 . C5 . . . | E5 . A5 . C6 . A5 E5 D5 . C5 . A4 . . . | " +
      "F5 . A5 . C6 . A5 F5 E5 . F5 . A5 . . . | G5 . B5 . D6 . B5 G5 F5 . E5 . D5 - - .",
    chords: ["C1", "A0", "F0", "G0"],
    bass: "walk",
    drums: "k.h.s.hkk.h.s.h.",
  },
  /* Night Shift: a slow, uneasy music-box loop, very quiet. Am – F – Dm – E */
  "night-shift": {
    bpm: 72,
    leadWave: "triangle",
    lead:
      "A5 - . . C6 - . . E5 - - - . . . . | F5 - . . A5 - . . C6 - - - . . . . | " +
      "D5 - . . F5 - . . A5 - - - . . . . | E5 - . . G#5 - . . B5 - - - . . . .",
    chords: ["A1", "F1", "D1", "E1"],
    bass: "drone",
    drums: "k...............",
    level: 0.45,
  },
  /* Net Defense: a tense march, building to each wave. Em – C – D – B */
  "net-defense": {
    bpm: 118,
    leadWave: "square",
    lead:
      "E5 . . E5 G5 . B5 . A5 . G5 . F#5 . . . | E5 . . E5 G5 . C6 . B5 . A5 . G5 . . . | " +
      "F#5 . . F#5 A5 . D6 . C6 . B5 . A5 . . . | B5 - . . A5 . G5 . F#5 . D#5 . B4 . . .",
    chords: ["E1", "C1", "D1", "B0"],
    bass: "octaves",
    drums: "k..hs.h.k.khs.h.",
    level: 0.75,
  },
  /* Frame Slicer: a fast, bright arcade beat. Cm – Ab – Bb – G */
  "frame-slicer": {
    bpm: 148,
    leadWave: "square",
    lead:
      "C5 . G5 . C6 . G5 . D#5 . G5 . C6 . D#6 . | G#4 . C5 . D#5 . G#5 . D#5 . C5 . G#4 . C5 . | " +
      "A#4 . D5 . F5 . A#5 . F5 . D5 . A#4 . D5 . | G4 . B4 . D5 . G5 . D5 - - - . . . .",
    chords: ["C1", "G#0", "A#0", "G0"],
    bass: "octaves",
    drums: "k.hsk.hsk.hsk.hs",
    level: 0.7,
  },
  /* Route Architect: a calm, focused builder groove. Am – F – C – G */
  "route-architect": {
    bpm: 104,
    leadWave: "triangle",
    lead:
      "A4 . C5 . E5 . . . D5 . C5 . B4 . . . | F4 . A4 . C5 . . . E5 . D5 . C5 . . . | " +
      "C5 . E5 . G5 . . . F5 . E5 . D5 . . . | G4 . B4 . D5 . G5 . D5 - - - . . . .",
    chords: ["A0", "F0", "C1", "G0"],
    bass: "octaves",
    drums: "k...h...s...h.h.",
    level: 0.6,
  },
  /* Hop Runner: a driving synthwave run. Em – C – G – D */
  "hop-runner": {
    bpm: 128,
    leadWave: "sawtooth",
    lead:
      "E5 . G5 . B5 . G5 . E5 . B5 . D6 . B5 . | C5 . E5 . G5 . E5 . C5 . G5 . C6 . G5 . | " +
      "D5 . G5 . B5 . G5 . D5 . G5 . B5 . D6 . | D5 . F#5 . A5 . D6 . A5 - - - . . . .",
    chords: ["E1", "C1", "G0", "D1"],
    bass: "octaves",
    drums: "k.h.s.h.k.h.s.hs",
    level: 0.7,
  },
  /* Switch Rush: a busy, driving electro beat. Dm – Bb – C – A */
  "switch-rush": {
    bpm: 138,
    leadWave: "sawtooth",
    lead:
      "D5 . F5 . A5 . F5 . D5 . F5 . A5 . C6 . | A#4 . D5 . F5 . D5 . A#4 . D5 . F5 . A5 . | " +
      "C5 . E5 . G5 . E5 . C5 . E5 . G5 . C6 . | A4 . C#5 . E5 . A5 . E5 - - - . . . .",
    chords: ["D1", "A#0", "C1", "A0"],
    bass: "octaves",
    drums: "k.hsk.hsk.hsk.hs",
    level: 0.7,
  },
  /* Collision Course: a sneaky, ticking spy groove. Am – F – Dm – E */
  "collision-course": {
    bpm: 112,
    leadWave: "square",
    lead:
      "A4 . . C5 . . E5 . D5 . C5 . B4 . . . | A4 . . C5 . . F5 . E5 . D5 . C5 . . . | " +
      "D5 . . F5 . . A5 . G5 . F5 . E5 . . . | E5 . G#5 . B5 . G#5 . E5 - - - . . . .",
    chords: ["A1", "F1", "D1", "E1"],
    bass: "octaves",
    drums: "k.h.s.h.k.khs.h.",
    level: 0.7,
  },
  /* Frame Express: a chugging railway shuffle. G – C – D – G */
  "frame-express": {
    bpm: 126,
    leadWave: "triangle",
    lead:
      "G5 . B5 . D6 . B5 . G5 . A5 B5 . . A5 . | C6 . E6 . C6 . G5 . E5 . G5 . . . . . | " +
      "D5 . F#5 . A5 . F#5 . D5 . E5 F#5 . . A5 . | G5 . D5 . B4 . D5 . G5 - - - . . . .",
    chords: ["G1", "C1", "D1", "G1"],
    bass: "walk",
    drums: "khshkhshkhshkhsh",
    level: 0.7,
  },
  /* Frame Forge: a busy workshop shuffle. Dm – Bb – C – A */
  "frame-forge": {
    bpm: 132,
    leadWave: "square",
    lead:
      "D5 . F5 . A5 . F5 . D5 . E5 F5 . . E5 . | D5 . F5 . A#5 . A5 . G5 . F5 . . . . . | " +
      "E5 . G5 . C6 . G5 . E5 . F5 G5 . . F5 . | E5 . C#5 . E5 . A5 - - - G5 . E5 . . .",
    chords: ["D1", "A#0", "C1", "A0"],
    bass: "octaves",
    drums: "k.h.s.hkk.h.s.hh",
    level: 0.8,
  },
  /* Frame Hero: a driving rock riff at the chart's tempo (120). Em – C – G – D */
  "frame-hero": {
    bpm: 120,
    leadWave: "sawtooth",
    lead:
      "E5 . E5 G5 . E5 D5 . B4 . D5 . E5 - - . | C5 . C5 E5 . C5 B4 . G4 . B4 . C5 - - . | " +
      "G4 . B4 D5 . G5 F#5 . D5 . B4 . D5 - - . | D5 . F#5 A5 . F#5 E5 . D5 . A4 . B4 - - .",
    chords: ["E1", "C1", "G0", "D1"],
    bass: "drive",
    drums: "k.h.s.h.k.kks.h.",
    level: 0.8,
  },
  /* Net CLI: quiet lo-fi loop to think to. Am – Dm – G – C */
  "net-cli": {
    bpm: 88,
    leadWave: "triangle",
    lead:
      "E5 - - - C5 - - - D5 - E5 - - - . . | F5 - - - D5 - - - E5 - F5 - - - . . | " +
      "D5 - - - B4 - - - C5 - D5 - - - . . | C5 - E5 - G5 - - - E5 - - - . . . .",
    chords: ["A2", "D2", "G2", "C2"],
    bass: "walk",
    drums: "k...s..k..k.s...",
    level: 0.6,
  },
};

/* ───────────────────────────── notation ───────────────────────────── */

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C#5" → MIDI number (C4 = 60). Flats ("Bb5") work too. */
export function midi(name: string): number | null {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) return null;
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}
const freq = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

type NoteEvent = { step: number; note: number; len: number };

/** Turn the lead string into note events (and check it's 64 steps). */
export function parseLead(lead: string): { events: NoteEvent[]; steps: number } {
  const tokens = lead.split(/\s+/).filter((t) => t && t !== "|");
  const events: NoteEvent[] = [];
  tokens.forEach((t, step) => {
    if (t === "-" ) {
      const last = events[events.length - 1];
      if (last && last.step + last.len === step) last.len += 1;
      return;
    }
    if (t === ".") return;
    const n = midi(t);
    if (n !== null) events.push({ step, note: n, len: 1 });
  });
  return { events, steps: tokens.length };
}

/** One bar (16 steps) of bass for a chord root. */
export function bassBar(root: string, style: BassStyle): NoteEvent[] {
  const r = midi(root) ?? 45;
  switch (style) {
    case "octaves":
      return Array.from({ length: 8 }, (_, i) => ({ step: i * 2, note: i % 2 ? r + 12 : r, len: 2 }));
    case "pulse":
      return Array.from({ length: 8 }, (_, i) => ({ step: i * 2, note: r, len: 1 }));
    case "drive":
      return Array.from({ length: 16 }, (_, i) => ({ step: i, note: i % 4 === 3 ? r + 12 : r, len: 1 }));
    case "drone":
      return [{ step: 0, note: r, len: 12 }, { step: 12, note: r + 7, len: 4 }];
    case "walk":
      return [r, r + 7, r + 12, r + 7].map((n, i) => ({ step: i * 4, note: n, len: 3 }));
  }
}

/* ───────────────────────────── player ───────────────────────────── */

const MUSIC_KEY = "nq:music-off";
const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;
const BASE_LEVEL = 0.32;

export function isMusicOn() {
  try {
    return typeof window !== "undefined" && localStorage.getItem(MUSIC_KEY) !== "1" && !isMuted();
  } catch {
    return true;
  }
}
export function setMusicOn(on: boolean) {
  try {
    localStorage.setItem(MUSIC_KEY, on ? "0" : "1");
  } catch {
    /* storage unavailable */
  }
  if (!on) music.stop();
}

class Player {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private game: AssessmentGame | null = null;
  private song: Song | null = null;
  private lead: NoteEvent[] = [];
  private bass: NoteEvent[][] = [];
  private step = 0;
  private nextTime = 0;
  private ducked = false;

  private audio() {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(this.ctx.destination);
        this.noise = makeNoise(this.ctx);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private targetLevel() {
    if (!this.song) return 0;
    return BASE_LEVEL * (this.song.level ?? 1) * (this.ducked ? 0.35 : 1);
  }

  private fadeTo(level: number, seconds = 0.4) {
    if (!this.ctx || !this.master) return;
    const g = this.master.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(level, now + seconds);
  }

  /** Start (or keep playing) this game's tune. Call after a click so the browser allows sound. */
  start(game: AssessmentGame) {
    if (!isMusicOn()) return;
    const ctx = this.audio();
    if (!ctx) return;
    if (this.game !== game) {
      this.halt();
      this.game = game;
      this.song = SONGS[game];
      this.lead = parseLead(this.song.lead).events;
      this.bass = this.song.chords.map((c) => bassBar(c, this.song!.bass));
      this.step = 0;
      this.nextTime = ctx.currentTime + 0.08;
    }
    if (this.timer === null) {
      this.nextTime = Math.max(this.nextTime, ctx.currentTime + 0.05);
      this.timer = window.setInterval(() => this.schedule(), TICK_MS);
    }
    this.fadeTo(this.targetLevel());
  }

  /** Quieter while a question is open, so it's easy to concentrate. */
  duck(on: boolean) {
    if (this.ducked === on) return;
    this.ducked = on;
    if (this.timer !== null) this.fadeTo(this.targetLevel(), 0.3);
  }

  /** Pause (keeps the place in the tune). */
  pause() {
    if (this.timer === null) return;
    window.clearInterval(this.timer);
    this.timer = null;
    this.fadeTo(0, 0.15);
  }

  /** Stop and forget the tune. */
  stop() {
    this.fadeTo(0, 0.3);
    this.halt();
    this.game = null;
  }

  private halt() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const ctx = this.ctx;
    const song = this.song;
    if (!ctx || !song || !this.master || !this.noise) return;
    if (!isMusicOn()) {
      this.stop();
      return;
    }
    const stepDur = 60 / song.bpm / 4;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD_S) {
      playStep({ ctx, out: this.master, noise: this.noise }, song, this.lead, this.bass, this.step, this.nextTime);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }
}

/* ───────────────────────────── voices ───────────────────────────── */

type Voices = { ctx: BaseAudioContext; out: AudioNode; noise: AudioBuffer };

/** Schedule everything that sounds on one 16th-note step at time t. */
export function playStep(v: Voices, song: Song, lead: NoteEvent[], bass: NoteEvent[][], step: number, t: number) {
  const stepDur = 60 / song.bpm / 4;
  const s = step % 64;
  for (const e of lead) if (e.step === s) tone(v, song.leadWave, freq(e.note), t, e.len * stepDur * 0.92, 0.07);
  for (const e of bass[Math.floor(s / 16)]) if (e.step === s % 16) tone(v, "triangle", freq(e.note), t, e.len * stepDur * 0.95, 0.16);
  const d = song.drums[s % 16];
  if (d === "k") kick(v, t);
  else if (d === "s") noiseHit(v, t, 0.12, 0.22, "bandpass", 1800);
  else if (d === "h") noiseHit(v, t, 0.04, 0.08, "highpass", 7000);
}

export function makeNoise(ctx: BaseAudioContext) {
  const len = Math.floor(ctx.sampleRate * 0.3);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function tone(v: Voices, type: OscillatorType, f: number, t: number, dur: number, gain: number) {
  const o = v.ctx.createOscillator();
  const g = v.ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.005);
  g.gain.setValueAtTime(gain * 0.8, t + Math.max(0.01, dur - 0.03));
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g).connect(v.out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function kick(v: Voices, t: number) {
  const o = v.ctx.createOscillator();
  const g = v.ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  o.connect(g).connect(v.out);
  o.start(t);
  o.stop(t + 0.16);
}

function noiseHit(v: Voices, t: number, dur: number, gain: number, filterType: BiquadFilterType, cutoff: number) {
  const src = v.ctx.createBufferSource();
  src.buffer = v.noise;
  const f = v.ctx.createBiquadFilter();
  f.type = filterType;
  f.frequency.value = cutoff;
  const g = v.ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(v.out);
  src.start(t);
  src.stop(t + dur + 0.01);
}

/** Render a song into any audio context (used for previews and tests). */
export function renderSong(ctx: BaseAudioContext, out: AudioNode, song: Song, loops = 1) {
  const noise = makeNoise(ctx);
  const lead = parseLead(song.lead).events;
  const bass = song.chords.map((c) => bassBar(c, song.bass));
  const stepDur = 60 / song.bpm / 4;
  for (let i = 0; i < 64 * loops; i++) playStep({ ctx, out, noise }, song, lead, bass, i, 0.05 + i * stepDur);
}

/** The one music player for the page. */
export const music = new Player();
