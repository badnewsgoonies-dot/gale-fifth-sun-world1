import Phaser from 'phaser';
import { SCENE_KEYS } from './keys';

export interface MusicianSceneData {
  resumeScene?: string;
}

export class MusicianScene extends Phaser.Scene {
  private lineIndex = 0;

  private readonly lines = [
    'The lattice of vines falls silent.',
    'A hidden musician steps from the altar shadows.',
    '"Your rhythm broke the cage. The Fifth Sun sings again."',
  ];

  constructor() {
    super(SCENE_KEYS.musician);
  }

  create(data: MusicianSceneData = {}): void {
    const { width, height } = this.scale;
    const resumeScene = data.resumeScene ?? SCENE_KEYS.game;

    this.add.rectangle(width / 2, height / 2, width, height, 0x041924, 0.9);
    this.add.text(width / 2, 92, 'MUSICIAN FREED', {
      fontFamily: 'Georgia, serif',
      fontSize: '38px',
      color: '#f2e6bd',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    const dialogueText = this.add.text(width / 2, height / 2, this.lines[this.lineIndex], {
      fontFamily: 'Georgia, serif',
      fontSize: '24px',
      color: '#e7f6f1',
      align: 'center',
      wordWrap: { width: width * 0.82 },
    }).setOrigin(0.5);

    const prompt = this.add.text(width / 2, height - 72, 'Press SPACE to continue', {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: '#88dcca',
    }).setOrigin(0.5);

    const advance = (): void => {
      this.lineIndex += 1;
      if (this.lineIndex >= this.lines.length) {
        this.lineIndex = 0;
        this.scene.stop();
        this.scene.resume(resumeScene);
        return;
      }

      dialogueText.setText(this.lines[this.lineIndex]);
      this.tweens.add({
        targets: dialogueText,
        alpha: { from: 0.3, to: 1 },
        duration: 220,
        ease: 'Quad.Out',
      });
    };

    this.input.keyboard?.on('keydown-SPACE', advance);
    prompt.setAlpha(0.7);
    this.tweens.add({
      targets: prompt,
      alpha: 1,
      yoyo: true,
      repeat: -1,
      duration: 620,
    });
  }
}

export default MusicianScene;
