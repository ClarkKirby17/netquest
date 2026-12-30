import * as Phaser from "phaser";
import type { BootConfig, GameBridge, GameModule } from "../core/bridge";
import { StrikeScene } from "./StrikeScene";

/* Net Strike: a Contra-style run-and-gun for one or two players (Module 1). */
export const boot: GameModule["boot"] = (parent: HTMLElement, bridge: GameBridge, cfg: BootConfig) =>
  new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#040a10",
    banner: false,
    antialias: true,
    audio: { noAudio: true },
    input: { gamepad: true },
    physics: { default: "arcade", arcade: { gravity: { x: 0, y: 1400 }, debug: false } },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [new StrikeScene(bridge, cfg)],
  });
