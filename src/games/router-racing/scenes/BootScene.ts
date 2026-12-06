import * as Phaser from "phaser";
import { makeTextures } from "../textures";

/* Draws the art, then starts the race. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "rr-boot" });
  }
  create() {
    makeTextures(this);
    this.scene.start("rr-race");
  }
}
