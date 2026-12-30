import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { ArchitectScene } from "./ArchitectScene";

/* Route Architect: build the routing on a network map, single player (Module 10). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#070a14",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new ArchitectScene(bridge, cfg)],
  });
