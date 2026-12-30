import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { RushScene } from "./RushScene";

/* MAC Table Rush: the player is the switch. No questions: each frame is
   forwarded, flooded or dropped, and the server grades those decisions. */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#040a10",
    banner: false,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new RushScene(bridge, cfg)],
  });
