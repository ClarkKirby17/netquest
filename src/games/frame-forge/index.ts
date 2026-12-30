import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { ForgeScene } from "./ForgeScene";

/* Frame Forge: a top-down frame workshop on the data link layer, single player (Module 7). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#1a1f2a",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new ForgeScene(bridge, cfg)],
  });
