import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../render';
import { computeHealthFillWidth, computeHealthRatio, computeHealthTint } from './math';

const FRAME_WIDTH = 164;
const FRAME_HEIGHT = 22;
const FILL_LEFT_PADDING = 5;
const FILL_HEIGHT = 12;
const FILL_WIDTH = 154;

export class HealthBar {
  readonly container: Phaser.GameObjects.Container;

  private readonly fill: Phaser.GameObjects.Image;

  private readonly label: Phaser.GameObjects.Text;

  private readonly fullFillWidth: number;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    const frame = scene.add.image(0, 0, TEXTURE_KEYS.uiHealthFrame).setOrigin(0, 0.5);
    frame.setDisplaySize(FRAME_WIDTH, FRAME_HEIGHT);

    this.fill = scene.add.image(FILL_LEFT_PADDING, 0, TEXTURE_KEYS.uiHealthFill).setOrigin(0, 0.5);
    this.fill.setDisplaySize(FILL_WIDTH, FILL_HEIGHT);

    this.label = scene.add.text(8, 0, 'GALE', {
      fontFamily: 'Georgia, serif',
      fontSize: '11px',
      color: '#f6f6ec',
      fontStyle: 'bold',
    });
    this.label.setOrigin(0, 0.5);

    this.fullFillWidth = FILL_WIDTH;
    this.container = scene.add.container(x, y, [frame, this.fill, this.label]).setScrollFactor(0).setDepth(1000);
  }

  setHealth(health: number, maxHealth: number): void {
    const ratio = computeHealthRatio(health, maxHealth);
    this.fill.displayWidth = computeHealthFillWidth(ratio, this.fullFillWidth);
    this.fill.setTint(computeHealthTint(ratio));
  }

  destroy(): void {
    this.container.destroy(true);
  }
}
