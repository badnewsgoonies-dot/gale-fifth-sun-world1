import Phaser from 'phaser';
import { gameConfig } from './scenes';

type GlobalGameStore = typeof globalThis & {
  __GALE_FIFTH_SUN_GAME__?: Phaser.Game;
};

type ImportMetaWithHot = ImportMeta & {
  hot?: {
    dispose(callback: () => void): void;
  };
};

const root = globalThis as GlobalGameStore;

if (root.__GALE_FIFTH_SUN_GAME__) {
  root.__GALE_FIFTH_SUN_GAME__.destroy(true);
}

const game = new Phaser.Game(gameConfig);
root.__GALE_FIFTH_SUN_GAME__ = game;

const hot = (import.meta as ImportMetaWithHot).hot;
if (hot) {
  hot.dispose(() => {
    game.destroy(true);
    if (root.__GALE_FIFTH_SUN_GAME__ === game) {
      delete root.__GALE_FIFTH_SUN_GAME__;
    }
  });
}

export default game;
