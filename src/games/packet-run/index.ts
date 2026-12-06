import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { BootScene } from "./scenes/BootScene";
import { RunScene } from "./scenes/RunScene";

/* Packet Run: you are the packet. Ride the wire, jump collisions, duck
   broadcast storms, and stop at each router checkpoint to answer its
   question. Hitting something only slows you down. */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#050b14",
    banner: false,
    pixelArt: true,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new BootScene(), new RunScene(bridge, cfg)],
  });
