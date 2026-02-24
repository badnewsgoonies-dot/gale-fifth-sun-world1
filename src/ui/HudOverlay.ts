import Phaser from 'phaser';
import type { VisualTimingExport } from '../beat';
import type { RoomId } from '../shared/types';
import { BeatIndicator } from './BeatIndicator';
import { HealthBar } from './HealthBar';

const ROOM_LABELS: Record<RoomId, string> = {
  awakening: 'Awakening Terrace',
  flowerBridge: 'Flower Bridge',
  waterfallClimb: 'Waterfall Climb',
  shrine: 'Echoing Shrine',
  canopyCrossing: 'Canopy Crossing',
  templeApproach: 'Temple Approach',
  bossArena: 'Arena of Xochipilli',
};

export class HudOverlay {
  readonly healthBar: HealthBar;

  readonly beatIndicator: BeatIndicator;

  private readonly roomText: Phaser.GameObjects.Text;

  private readonly panel: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene) {
    this.panel = scene.add
      .rectangle(0, 0, scene.scale.width, 60, 0x03131d, 0.58)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(998);

    this.healthBar = new HealthBar(scene, 16, 22);
    this.beatIndicator = new BeatIndicator(scene, scene.scale.width - 42, 30);
    this.roomText = scene.add
      .text(scene.scale.width - 16, 12, '', {
        fontFamily: 'Georgia, serif',
        fontSize: '14px',
        color: '#e9f7f4',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(1000);
  }

  setHealth(health: number, maxHealth: number): void {
    this.healthBar.setHealth(health, maxHealth);
  }

  setBeat(visualTiming: VisualTimingExport, bpm: number): void {
    this.beatIndicator.update(visualTiming, bpm);
  }

  setRoomName(roomId: RoomId): void {
    this.roomText.setText(ROOM_LABELS[roomId]);
  }

  destroy(): void {
    this.panel.destroy();
    this.roomText.destroy();
    this.healthBar.destroy();
    this.beatIndicator.destroy();
  }
}
