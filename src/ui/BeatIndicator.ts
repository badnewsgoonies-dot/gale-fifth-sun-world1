import Phaser from 'phaser';
import type { VisualTimingExport } from '../beat';
import { TEXTURE_KEYS } from '../render';
import { colorForMeasureBeat, computeBeatPulseAlpha, computeBeatPulseScale } from './math';

export class BeatIndicator {
  readonly container: Phaser.GameObjects.Container;

  private readonly ring: Phaser.GameObjects.Image;

  private readonly core: Phaser.GameObjects.Arc;

  private readonly beatText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.ring = scene.add.image(0, 0, TEXTURE_KEYS.uiBeatRing).setDepth(2);
    this.ring.setBlendMode(Phaser.BlendModes.ADD);

    this.core = scene.add.circle(0, 0, 7, 0x6ee3d6, 0.8).setDepth(3);
    this.beatText = scene.add.text(0, 0, '1', {
      fontFamily: 'Georgia, serif',
      fontSize: '10px',
      color: '#ffffff',
      fontStyle: 'bold',
    });
    this.beatText.setOrigin(0.5);

    this.container = scene.add.container(x, y, [this.ring, this.core, this.beatText]).setScrollFactor(0).setDepth(1000);
  }

  update(visualTiming: VisualTimingExport, bpm: number): void {
    const beatDurationMs = bpm > 0 ? 60000 / bpm : 500;
    const scale = computeBeatPulseScale(visualTiming.beatProgress);
    const alpha = computeBeatPulseAlpha(visualTiming.msToNextBeat, beatDurationMs);
    const color = colorForMeasureBeat(visualTiming.measureBeat);

    this.ring.setScale(scale);
    this.ring.setAlpha(alpha);
    this.ring.setTint(color);

    this.core.setScale(0.9 + (scale - 0.9) * 0.5);
    this.core.setFillStyle(color, Math.min(1, alpha + 0.05));
    this.beatText.setText(String(visualTiming.measureBeat));
  }

  destroy(): void {
    this.container.destroy(true);
  }
}
