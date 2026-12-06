import * as Phaser from "phaser";
import { DIRS, makeTextures } from "../textures";

/* Draws the pixel art and sets up animations, then hands over to the world. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "nx-boot" });
  }

  create() {
    makeTextures(this);
    for (const dir of DIRS) {
      const key = `nx-walk-${dir}`;
      if (this.anims.exists(key)) continue;
      this.anims.create({
        key,
        frames: [1, 0, 2, 0].map((f) => ({ key: "nx-player", frame: `${dir}-${f}` })),
        frameRate: 8,
        repeat: -1,
      });
    }
    this.scene.start("nx-world");
  }
}
