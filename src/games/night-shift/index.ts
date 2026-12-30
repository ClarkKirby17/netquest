import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { ShiftScene } from "./ShiftScene";

/* Night Shift: a FNAF-style router-config survival night, single player (Module 7). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#05070a",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: false },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new ShiftScene(bridge, cfg)],
  });
