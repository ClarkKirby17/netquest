import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { BootScene } from "./scenes/BootScene";
import { CorridorScene } from "./scenes/CorridorScene";

/* Door Challenge: a corridor of rooms, each sealed by a door with a
   question on it. Answer to open the door (a wrong answer opens it too,
   so nobody gets stuck); patrol drones push you back to the start of
   the room. Reach the vault through every door. */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#070d16",
    banner: false,
    pixelArt: true,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    physics: { default: "arcade", arcade: { debug: false } },
    scene: [new BootScene(), new CorridorScene(bridge, cfg)],
  });
