import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { BootScene } from "./scenes/BootScene";
import { BossScene } from "./scenes/BossScene";

/* Botnet Boss: take down the botnet's command server. Wear its firewall
   down, then shoot the lettered shield with the right answer for a
   critical hit. One question per phase. */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#05030a",
    banner: false,
    pixelArt: true,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new BootScene(), new BossScene(bridge, cfg)],
  });
