import Phaser from 'phaser';
import { generateGameTextures } from '../render';
import { SCENE_KEYS } from './keys';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.boot);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x03131d);
    generateGameTextures(this);
    this.scene.start(SCENE_KEYS.title);
  }
}

export default BootScene;
