import * as Phaser from "phaser";
import { makeTextures } from "../textures";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "ps-boot" });
  }
  create() {
    makeTextures(this);
    this.scene.start("ps-play");
  }
}
