import type { AssessmentGame } from "@/db/schema";
import type { GameModule } from "./core/bridge";

/* Which code runs each game. Loaded on demand, so a student only
   downloads Phaser and the one game they're playing. Each game has its
   own scenes; they share BaseAssessmentScene and core/art.ts.

   The foundation test scene (./sandbox) is no longer used by any game;
   it's kept as a reference for building a new one. */
export const GAME_MODULES: Record<AssessmentGame, () => Promise<GameModule>> = {
  "network-explorer": () => import("./network-explorer"),
  "packet-jumper": () => import("./packet-jumper"),
  "subnet-maze": () => import("./subnet-maze"),
  "firewall-defense": () => import("./firewall-defense"),
  "router-racing": () => import("./router-racing"),
  "door-challenge": () => import("./door-challenge"),
  "packet-run": () => import("./packet-run"),
  /* Net CLI is a terminal (components/games/CliTerminal), never loaded here. */
  "packet-invaders": () => import("./packet-invaders"),
  "botnet-boss": () => import("./botnet-boss"),
  "bit-breaker": () => import("./bit-breaker"),
  "signal-snake": () => import("./signal-snake"),
  "ping-pong": () => import("./ping-pong"),
  "packet-storm": () => import("./packet-storm"),
  "data-center-chase": () => import("./data-center-chase"),
  "mac-table-rush": () => import("./mac-table-rush"),
  "net-strike": () => import("./net-strike"),
  "console-quest": () => import("./console-quest"),
  "stack-drop": () => import("./stack-drop"),
  "signal-racer": () => import("./signal-racer"),
  "bit-blaster": () => import("./bit-blaster"),
  "cable-crew": () => import("./cable-crew"),
  "arp-bomber": () => import("./arp-bomber"),
  "binary-dead": () => import("./binary-dead"),
  "packet-courier": () => import("./packet-courier"),
  "frame-hero": () => import("./frame-hero"),
  "frame-forge": () => import("./frame-forge"),
  "night-shift": () => import("./night-shift"),
  "net-defense": () => import("./net-defense"),
  "frame-express": () => import("./frame-express"),
  "collision-course": () => import("./collision-course"),
  "switch-rush": () => import("./switch-rush"),
  "hop-runner": () => import("./hop-runner"),
  "route-architect": () => import("./route-architect"),
  "frame-slicer": () => import("./frame-slicer"),
  "net-cli": () => Promise.reject(new Error("Net CLI is a terminal, not a Phaser game.")),
};
