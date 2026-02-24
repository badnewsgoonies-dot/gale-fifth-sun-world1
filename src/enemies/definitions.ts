import {
  HUMMINGBIRD_HP,
  PETAL_SPRITE_HP,
  STONE_SENTINEL_HP,
  VINE_LASHER_HP,
  XOCHIPILLI_HP,
} from '../shared/constants';
import type { EnemyAttack, EnemyId } from '../shared/types';
import type { EnemyDefinition, MeasureBeat } from './types';

export const PETAL_SPRITE_CONTACT_DAMAGE = 8;
export const VINE_LASHER_WHIP_DAMAGE = 14;
export const STONE_SENTINEL_SLAM_DAMAGE = 18;
export const HUMMINGBIRD_DIVE_DAMAGE = 16;

export const XOCHIPILLI_SPIN_DAMAGE = 20;
export const XOCHIPILLI_STRIKE_DAMAGE = 16;
export const XOCHIPILLI_FLOWER_DAMAGE = 14;
export const XOCHIPILLI_PETAL_STORM_DAMAGE = 12;
export const XOCHIPILLI_GROUND_SLAM_DAMAGE = 22;
export const XOCHIPILLI_TRACKING_FLOWER_DAMAGE = 18;

export const XOCHIPILLI_PHASE_BPM: Record<1 | 2 | 3, number> = {
  1: 110,
  2: 125,
  3: 140,
};

export const ENEMY_DEFINITIONS: Record<EnemyId, EnemyDefinition> = {
  petalSprite: {
    id: 'petalSprite',
    label: 'Petal Sprite',
    maxHp: PETAL_SPRITE_HP,
    defaultBpm: null,
    notes: 'Ground skirmisher that patrols and attacks on contact.',
  },
  vineLasher: {
    id: 'vineLasher',
    label: 'Vine Lasher',
    maxHp: VINE_LASHER_HP,
    defaultBpm: 120,
    notes: 'Stationary rhythm enemy that lashes on beats 2 and 4.',
  },
  stoneSentinel: {
    id: 'stoneSentinel',
    label: 'Stone Sentinel',
    maxHp: STONE_SENTINEL_HP,
    defaultBpm: 120,
    notes: 'Heavy patrol enemy with an unparryable beat-1 slam.',
  },
  hummingbird: {
    id: 'hummingbird',
    label: 'Hummingbird Darter',
    maxHp: HUMMINGBIRD_HP,
    defaultBpm: 120,
    notes: 'Flying enemy that divebombs on beat 3.',
  },
  xochipilli: {
    id: 'xochipilli',
    label: 'Xochipilli',
    maxHp: XOCHIPILLI_HP,
    defaultBpm: XOCHIPILLI_PHASE_BPM[1],
    notes: 'Three-phase boss with escalating rhythmic attack patterns.',
  },
};

export const createEnemyAttack = (
  beatTarget: MeasureBeat,
  parryable: boolean,
  damage: number,
  width: number,
  height: number,
  offsetX = 0,
  offsetY = 0,
): EnemyAttack => ({
  beatTarget,
  parryable,
  damage,
  hitbox: {
    width,
    height,
    offsetX,
    offsetY,
  },
});

export const PETAL_CONTACT_ATTACK = createEnemyAttack(1, false, PETAL_SPRITE_CONTACT_DAMAGE, 24, 18);
export const VINE_LASH_ATTACK = createEnemyAttack(2, true, VINE_LASHER_WHIP_DAMAGE, 46, 20, 12, 0);
export const STONE_SENTINEL_SLAM_ATTACK = createEnemyAttack(1, false, STONE_SENTINEL_SLAM_DAMAGE, 42, 28, 0, 8);
export const HUMMINGBIRD_DIVE_ATTACK = createEnemyAttack(3, true, HUMMINGBIRD_DIVE_DAMAGE, 22, 20);

export const XOCHIPILLI_SPIN_ATTACK = createEnemyAttack(1, false, XOCHIPILLI_SPIN_DAMAGE, 64, 56);
export const XOCHIPILLI_STRIKE_ATTACK = createEnemyAttack(2, true, XOCHIPILLI_STRIKE_DAMAGE, 40, 34, 8, 0);
export const XOCHIPILLI_FLOWER_THROW_ATTACK = createEnemyAttack(3, true, XOCHIPILLI_FLOWER_DAMAGE, 20, 20);
export const XOCHIPILLI_PETAL_STORM_ATTACK = createEnemyAttack(1, false, XOCHIPILLI_PETAL_STORM_DAMAGE, 80, 80);
export const XOCHIPILLI_GROUND_SLAM_ATTACK = createEnemyAttack(1, false, XOCHIPILLI_GROUND_SLAM_DAMAGE, 96, 26, 0, 16);
export const XOCHIPILLI_TRACKING_FLOWER_ATTACK = createEnemyAttack(2, true, XOCHIPILLI_TRACKING_FLOWER_DAMAGE, 24, 24);

export interface BossBeatPattern {
  moveId: string;
  beat: MeasureBeat;
  attack: EnemyAttack;
  tracksPlayer?: boolean;
}

export const XOCHIPILLI_PHASE_PATTERNS: Record<1 | 2 | 3, readonly BossBeatPattern[]> = {
  1: [
    { moveId: 'spin', beat: 1, attack: XOCHIPILLI_SPIN_ATTACK },
    { moveId: 'flowerThrow', beat: 3, attack: XOCHIPILLI_FLOWER_THROW_ATTACK, tracksPlayer: false },
    { moveId: 'sunStrikeA', beat: 2, attack: XOCHIPILLI_STRIKE_ATTACK },
    { moveId: 'sunStrikeB', beat: 4, attack: XOCHIPILLI_STRIKE_ATTACK },
  ],
  2: [
    { moveId: 'petalStorm1', beat: 1, attack: XOCHIPILLI_PETAL_STORM_ATTACK },
    { moveId: 'petalStorm2', beat: 2, attack: XOCHIPILLI_PETAL_STORM_ATTACK },
    { moveId: 'petalStorm3', beat: 3, attack: XOCHIPILLI_PETAL_STORM_ATTACK },
    { moveId: 'petalStorm4', beat: 4, attack: XOCHIPILLI_PETAL_STORM_ATTACK },
  ],
  3: [
    { moveId: 'groundSlam', beat: 1, attack: XOCHIPILLI_GROUND_SLAM_ATTACK },
    { moveId: 'trackingFlowerA', beat: 2, attack: XOCHIPILLI_TRACKING_FLOWER_ATTACK, tracksPlayer: true },
    { moveId: 'trackingFlowerB', beat: 3, attack: XOCHIPILLI_TRACKING_FLOWER_ATTACK, tracksPlayer: true },
    { moveId: 'trackingFlowerC', beat: 4, attack: XOCHIPILLI_TRACKING_FLOWER_ATTACK, tracksPlayer: true },
    { moveId: 'petalStorm', beat: 2, attack: XOCHIPILLI_PETAL_STORM_ATTACK },
  ],
};
