import * as Phaser from "phaser";
import { makeTextures } from "../textures";

/* Draws the art, then starts the maze. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "sm-boot" });
  }
  create() {
    makeTextures(this);
    this.scene.start("sm-maze");
  }
}
