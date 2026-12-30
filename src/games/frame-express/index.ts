import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { ExpressScene } from "./ExpressScene";

/* Frame Express: a railway dispatcher on the data link layer, single player (Module 7). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#4f9a4a",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new ExpressScene(bridge, cfg)],
  });
