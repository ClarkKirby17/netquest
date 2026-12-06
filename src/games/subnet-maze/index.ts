import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { BootScene } from "./scenes/BootScene";
import { MazeScene } from "./scenes/MazeScene";

/* Subnet Maze: locked doors on the route, keys in dead ends, an exit
   that opens with enough keys. */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#05030d",
    banner: false,
    pixelArt: true,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    physics: { default: "arcade", arcade: { debug: false } },
    scene: [new BootScene(), new MazeScene(bridge, cfg)],
  });
