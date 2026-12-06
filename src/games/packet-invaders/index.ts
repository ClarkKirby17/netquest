import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { BootScene } from "./scenes/BootScene";
import { InvadersScene } from "./scenes/InvadersScene";

/* Packet Invaders: you are the firewall. Waves of malware come down;
   shoot the ? capsule to call a question, then shoot the answer ship
   wearing the right letter. Getting hit never costs points. */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#03060c",
    banner: false,
    pixelArt: true,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new BootScene(), new InvadersScene(bridge, cfg)],
  });
