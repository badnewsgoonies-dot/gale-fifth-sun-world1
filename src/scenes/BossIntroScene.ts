import Phaser from 'phaser';
import { SCENE_KEYS } from './keys';

export interface BossIntroSceneData {
  resumeScene?: string;
  durationMs?: number;
}

export class BossIntroScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.bossIntro);
  }

  create(data: BossIntroSceneData = {}): void {
    const { width, height } = this.scale;
    const durationMs = Math.max(1200, data.durationMs ?? 2200);
    const resumeScene = data.resumeScene ?? SCENE_KEYS.game;

    this.add.rectangle(width / 2, height / 2, width, height, 0x050102, 0.86);
    const subtitle = this.add.text(width / 2, height / 2 - 44, 'BOSS APPROACHES', {
      fontFamily: 'Georgia, serif',
      fontSize: '22px',
      color: '#f0d27a',
      letterSpacing: 3,
    }).setOrigin(0.5);

    const title = this.add.text(width / 2, height / 2 + 8, 'XOCHIPILLI', {
      fontFamily: 'Georgia, serif',
      fontSize: '74px',
      color: '#f4f1e4',
      fontStyle: 'bold',
      stroke: '#5c1e1d',
      strokeThickness: 8,
    }).setOrigin(0.5);

    title.setScale(1.2);
    subtitle.setAlpha(0);
    title.setAlpha(0);

    this.tweens.add({
      targets: [subtitle, title],
      alpha: { from: 0, to: 1 },
      scale: { from: 1.2, to: 1 },
      duration: 420,
      ease: 'Quad.Out',
    });

    this.time.delayedCall(durationMs, () => {
      this.scene.stop();
      this.scene.resume(resumeScene);
    });
  }
}

export default BossIntroScene;
