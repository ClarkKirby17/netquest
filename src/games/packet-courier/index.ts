import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { CourierScene } from "./CourierScene";

/* Packet Courier: a top-down delivery driving game, single player (Module 6). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#2f6a2c",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    physics: { default: "arcade", arcade: { gravity: { x: 0, y: 0 }, debug: false } },
    scene: [new CourierScene(bridge, cfg)],
  });
