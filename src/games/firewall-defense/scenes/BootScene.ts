import * as Phaser from "phaser";
import { makeTextures } from "../textures";

/* Draws the art, then starts the arena. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "fd-boot" });
  }
  create() {
    makeTextures(this);
    this.scene.start("fd-arena");
  }
}
