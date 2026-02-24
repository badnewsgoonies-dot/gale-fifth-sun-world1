import Phaser from 'phaser';
import { SCENE_KEYS } from './keys';

export class PauseScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.pause);
  }

  create(): void {
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.58);
    this.add.text(width / 2, height / 2 - 16, 'PAUSED', {
      fontFamily: 'Georgia, serif',
      fontSize: '52px',
      color: '#eef8f2',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(width / 2, height / 2 + 34, 'Press ESC to resume', {
      fontFamily: 'Georgia, serif',
      fontSize: '20px',
      color: '#9de3d5',
    }).setOrigin(0.5);

    this.input.keyboard?.once('keydown-ESC', () => {
      this.scene.stop();
      this.scene.resume(SCENE_KEYS.game);
    });
  }
}

export default PauseScene;
