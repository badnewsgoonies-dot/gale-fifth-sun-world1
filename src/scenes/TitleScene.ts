import Phaser from 'phaser';
import { SCENE_KEYS } from './keys';

export class TitleScene extends Phaser.Scene {
  private started = false;

  constructor() {
    super(SCENE_KEYS.title);
  }

  create(): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(0x081923);

    this.add.rectangle(width / 2, height / 2, width, height, 0x0f3040, 0.5);
    this.add.rectangle(width / 2, height * 0.72, width * 0.68, 2, 0x65d8c9, 0.7);

    this.add.text(width / 2, height * 0.34, 'GALE OF THE\nFIFTH SUN', {
      fontFamily: 'Georgia, serif',
      fontSize: '56px',
      color: '#eaf6ef',
      align: 'center',
      fontStyle: 'bold',
      stroke: '#0e2f3d',
      strokeThickness: 6,
    }).setOrigin(0.5);

    const startButtonBg = this.add.rectangle(width / 2, height * 0.72, 320, 68, 0x1c7b64, 0.95);
    startButtonBg.setStrokeStyle(3, 0xe8c96f, 0.9);
    startButtonBg.setInteractive({ useHandCursor: true });

    const startLabel = this.add.text(width / 2, height * 0.72, 'START GAME', {
      fontFamily: 'Georgia, serif',
      fontSize: '26px',
      color: '#f7fbe6',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    startButtonBg.on('pointerover', () => {
      startButtonBg.setFillStyle(0x27a47f, 1);
      startLabel.setScale(1.03);
    });

    startButtonBg.on('pointerout', () => {
      startButtonBg.setFillStyle(0x1c7b64, 0.95);
      startLabel.setScale(1);
    });

    startButtonBg.on('pointerdown', () => this.startGame());
    this.input.keyboard?.once('keydown-ENTER', () => this.startGame());
  }

  private startGame(): void {
    if (this.started) {
      return;
    }

    this.started = true;
    this.scene.start(SCENE_KEYS.game);
  }
}

export default TitleScene;
