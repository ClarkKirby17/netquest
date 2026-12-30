import type { AssessmentGame } from "@/db/schema";
import { gradeMacRush, isDifficulty, LEVELS, type Difficulty } from "./mac-rush";
import { gradeNetStrike, LEVELS as STRIKE } from "./net-strike";
import { gradeConsoleQuest, LEVELS as QUEST } from "./console-quest";
import { gradeStackDrop, pieceCount } from "./stack-drop";
import { gradeSignalRacer, LEVELS as RACER } from "./signal-racer";
import { gradeBitBlaster, LEVELS as BLASTER } from "./bit-blaster";
import { gradeCableCrew, jobCount } from "./cable-crew";
import { gradeArpBomber, roundCount as arpRounds } from "./arp-bomber";
import { gradeBinaryDead, zombieCount } from "./binary-dead";
import { gradePacketCourier, parcelCount } from "./packet-courier";
import { gradeFrameHero, momentCount } from "./frame-hero";
import { gradeFrameForge, itemCount } from "./frame-forge";
import { gradeNightShift, incidentCount } from "./night-shift";
import { gradeNetDefense, waveCount } from "./net-defense";
import { gradeFrameExpress, itemCount as expressItems } from "./frame-express";
import { gradeCollisionCourse, itemCount as courseItems } from "./collision-course";
import { gradeSwitchRush, itemCount as rushItems } from "./switch-rush";
import { gradeHopRunner, itemCount as hopItems } from "./hop-runner";
import { gradeRouteArchitect, itemCount as archItems } from "./route-architect";
import { gradeFrameSlicer, itemCount as slicerItems } from "./frame-slicer";

/* ══════════════════════════════════════════════════════════════
   SKILL GAMES: graded on play, not on questions

   Each entry rebuilds a run from the session's seed and grades the
   decisions the browser logged. Pure, so the server and tests share it.
   ══════════════════════════════════════════════════════════════ */

type Score = ReturnType<typeof gradeMacRush>;
type SkillGame = {
  /* How many decisions a run has at this difficulty (shown before a run). */
  rounds: (difficulty: string) => number;
  grade: (seed: string, log: string[], passingScore: number, defaultDifficulty: string) => Score;
};

const diff = (v: string): Difficulty => (isDifficulty(v) ? v : "easy");

export const SKILL_GAMES: Partial<Record<AssessmentGame, SkillGame>> = {
  "mac-table-rush": {
    rounds: (d) => LEVELS[diff(d)].frames,
    grade: (seed, log, pass, d) => gradeMacRush(seed, log, pass, diff(d)),
  },
  "net-strike": {
    rounds: (d) => STRIKE[diff(d)].threats,
    grade: (seed, log, pass, d) => gradeNetStrike(seed, log, pass, diff(d)),
  },
  "console-quest": {
    rounds: (d) => QUEST[diff(d)].jobs,
    grade: (seed, log, pass, d) => gradeConsoleQuest(seed, log, pass, diff(d)),
  },
  "stack-drop": {
    rounds: (d) => pieceCount(diff(d)),
    grade: (seed, log, pass, d) => gradeStackDrop(seed, log, pass, diff(d)),
  },
  "signal-racer": {
    rounds: (d) => RACER[diff(d)].gates,
    grade: (seed, log, pass, d) => gradeSignalRacer(seed, log, pass, diff(d)),
  },
  "bit-blaster": {
    rounds: (d) => BLASTER[diff(d)].rounds,
    grade: (seed, log, pass, d) => gradeBitBlaster(seed, log, pass, diff(d)),
  },
  "cable-crew": {
    rounds: (d) => jobCount(diff(d)),
    grade: (seed, log, pass, d) => gradeCableCrew(seed, log, pass, diff(d)),
  },
  "arp-bomber": {
    rounds: (d) => arpRounds(diff(d)),
    grade: (seed, log, pass, d) => gradeArpBomber(seed, log, pass, diff(d)),
  },
  "binary-dead": {
    rounds: (d) => zombieCount(diff(d)),
    grade: (seed, log, pass, d) => gradeBinaryDead(seed, log, pass, diff(d)),
  },
  "packet-courier": {
    rounds: (d) => parcelCount(diff(d)),
    grade: (seed, log, pass, d) => gradePacketCourier(seed, log, pass, diff(d)),
  },
  "frame-hero": {
    rounds: (d) => momentCount(diff(d)),
    grade: (seed, log, pass, d) => gradeFrameHero(seed, log, pass, diff(d)),
  },
  "frame-forge": {
    rounds: (d) => itemCount(diff(d)),
    grade: (seed, log, pass, d) => gradeFrameForge(seed, log, pass, diff(d)),
  },
  "night-shift": {
    rounds: (d) => incidentCount(diff(d)),
    grade: (seed, log, pass, d) => gradeNightShift(seed, log, pass, diff(d)),
  },
  "net-defense": {
    rounds: (d) => waveCount(diff(d)),
    grade: (seed, log, pass, d) => gradeNetDefense(seed, log, pass, diff(d)),
  },
  "frame-express": {
    rounds: (d) => expressItems(diff(d)),
    grade: (seed, log, pass, d) => gradeFrameExpress(seed, log, pass, diff(d)),
  },
  "collision-course": {
    rounds: (d) => courseItems(diff(d)),
    grade: (seed, log, pass, d) => gradeCollisionCourse(seed, log, pass, diff(d)),
  },
  "switch-rush": {
    rounds: (d) => rushItems(diff(d)),
    grade: (seed, log, pass, d) => gradeSwitchRush(seed, log, pass, diff(d)),
  },
  "hop-runner": {
    rounds: (d) => hopItems(diff(d)),
    grade: (seed, log, pass, d) => gradeHopRunner(seed, log, pass, diff(d)),
  },
  "route-architect": {
    rounds: (d) => archItems(diff(d)),
    grade: (seed, log, pass, d) => gradeRouteArchitect(seed, log, pass, diff(d)),
  },
  "frame-slicer": {
    rounds: (d) => slicerItems(diff(d)),
    grade: (seed, log, pass, d) => gradeFrameSlicer(seed, log, pass, diff(d)),
  },
};

export function skillGame(game: AssessmentGame) {
  return SKILL_GAMES[game] ?? null;
}
