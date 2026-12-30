import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { QuestScene } from "./QuestScene";

/* Console Quest: a top-down dungeon game, single player (Module 2). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#03050f",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: true },
    physics: { default: "arcade", arcade: { gravity: { x: 0, y: 0 }, debug: false } },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new QuestScene(bridge, cfg)],
  });
