import type { EnemyId } from '../shared/types';

export const TEXTURE_KEYS = {
  gale: 'gale-player',
  enemyPetalSprite: 'enemy-petal-sprite',
  enemyVineLasher: 'enemy-vine-lasher',
  enemyStoneSentinel: 'enemy-stone-sentinel',
  enemyHummingbird: 'enemy-hummingbird',
  enemyXochipilli: 'enemy-xochipilli',
  tileStone: 'tile-stone',
  tileGrass: 'tile-grass',
  tileFlower: 'tile-flower',
  tileWater: 'tile-water',
  tileWaterfall: 'tile-waterfall',
  uiHealthFrame: 'ui-health-frame',
  uiHealthFill: 'ui-health-fill',
  uiBeatRing: 'ui-beat-ring',
  particleWind: 'particle-wind',
  particleDash: 'particle-dash',
  particlePetal: 'particle-petal',
  particleWater: 'particle-water',
  particleHit: 'particle-hit',
} as const;

export type TextureKey = (typeof TEXTURE_KEYS)[keyof typeof TEXTURE_KEYS];

export const ENEMY_TEXTURE_BY_ID: Record<EnemyId, TextureKey> = {
  petalSprite: TEXTURE_KEYS.enemyPetalSprite,
  vineLasher: TEXTURE_KEYS.enemyVineLasher,
  stoneSentinel: TEXTURE_KEYS.enemyStoneSentinel,
  hummingbird: TEXTURE_KEYS.enemyHummingbird,
  xochipilli: TEXTURE_KEYS.enemyXochipilli,
};
