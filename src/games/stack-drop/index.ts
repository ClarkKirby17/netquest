import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { DropScene } from "./DropScene";

/* Stack Drop: a falling-block puzzle, single player (Module 3). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#03050f",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new DropScene(bridge, cfg)],
  });
