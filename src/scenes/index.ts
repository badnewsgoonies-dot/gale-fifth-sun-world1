import Phaser from 'phaser';
import { TILE_SIZE } from '../shared/constants';
import { BossIntroScene } from './BossIntroScene';
import { BootScene } from './BootScene';
import { GameScene } from './GameScene';
import { MusicianScene } from './MusicianScene';
import { PauseScene } from './PauseScene';
import { TitleScene } from './TitleScene';

export * from './keys';
export * from './sceneMath';
export { BootScene } from './BootScene';
export { TitleScene } from './TitleScene';
export { GameScene } from './GameScene';
export { PauseScene } from './PauseScene';
export { BossIntroScene } from './BossIntroScene';
export { MusicianScene } from './MusicianScene';

export const gameScenes = [
  BootScene,
  TitleScene,
  GameScene,
  PauseScene,
  BossIntroScene,
  MusicianScene,
];

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 960,
  height: 640,
  parent: 'app',
  backgroundColor: '#071c27',
  pixelArt: true,
  scene: gameScenes,
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
      tileBias: TILE_SIZE / 8,
    },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    antialias: false,
    roundPixels: true,
  },
};

export default gameConfig;
