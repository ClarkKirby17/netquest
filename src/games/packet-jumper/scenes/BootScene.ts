import * as Phaser from "phaser";
import { makeTextures } from "../textures";

/* Draws the art, then starts the level. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "pj-boot" });
  }
  create() {
    makeTextures(this);
    this.scene.start("pj-level");
  }
}
