import { describe, expect, it } from 'vitest';

import {
  ENEMY_DEFINITIONS,
  HUMMINGBIRD_DIVE_ATTACK,
  PETAL_CONTACT_ATTACK,
  STONE_SENTINEL_SLAM_ATTACK,
  VINE_LASH_ATTACK,
  XOCHIPILLI_FLOWER_THROW_ATTACK,
  XOCHIPILLI_GROUND_SLAM_ATTACK,
  XOCHIPILLI_PETAL_STORM_ATTACK,
  XOCHIPILLI_PHASE_BPM,
  XOCHIPILLI_PHASE_PATTERNS,
  XOCHIPILLI_SPIN_ATTACK,
  XOCHIPILLI_STRIKE_ATTACK,
  XOCHIPILLI_TRACKING_FLOWER_ATTACK,
  createEnemyAttack,
} from '../../src/enemies';
import {
  HUMMINGBIRD_HP,
  PETAL_SPRITE_HP,
  STONE_SENTINEL_HP,
  VINE_LASHER_HP,
  XOCHIPILLI_HP,
} from '../../src/shared/constants';

describe('enemy definitions', () => {
  it('maps petal sprite hp from shared constants', () => {
    expect(ENEMY_DEFINITIONS.petalSprite.maxHp).toBe(PETAL_SPRITE_HP);
  });

  it('maps vine lasher hp from shared constants', () => {
    expect(ENEMY_DEFINITIONS.vineLasher.maxHp).toBe(VINE_LASHER_HP);
  });

  it('maps stone sentinel hp from shared constants', () => {
    expect(ENEMY_DEFINITIONS.stoneSentinel.maxHp).toBe(STONE_SENTINEL_HP);
  });

  it('maps hummingbird hp from shared constants', () => {
    expect(ENEMY_DEFINITIONS.hummingbird.maxHp).toBe(HUMMINGBIRD_HP);
  });

  it('maps xochipilli hp from shared constants', () => {
    expect(ENEMY_DEFINITIONS.xochipilli.maxHp).toBe(XOCHIPILLI_HP);
  });

  it('includes expected xochipilli BPM per phase', () => {
    expect(XOCHIPILLI_PHASE_BPM).toEqual({
      1: 110,
      2: 125,
      3: 140,
    });
  });

  it('has beat-1 spin in phase 1', () => {
    const pattern = XOCHIPILLI_PHASE_PATTERNS[1].find((entry) => entry.moveId === 'spin');
    expect(pattern?.beat).toBe(1);
  });

  it('has beat-3 flower throw in phase 1', () => {
    const pattern = XOCHIPILLI_PHASE_PATTERNS[1].find((entry) => entry.moveId === 'flowerThrow');
    expect(pattern?.beat).toBe(3);
  });

  it('has beat-2 strike in phase 1', () => {
    const pattern = XOCHIPILLI_PHASE_PATTERNS[1].find((entry) => entry.moveId === 'sunStrikeA');
    expect(pattern?.beat).toBe(2);
  });

  it('has beat-4 strike in phase 1', () => {
    const pattern = XOCHIPILLI_PHASE_PATTERNS[1].find((entry) => entry.moveId === 'sunStrikeB');
    expect(pattern?.beat).toBe(4);
  });

  it('has petal storm entries on all beats in phase 2', () => {
    const beats = XOCHIPILLI_PHASE_PATTERNS[2].map((entry) => entry.beat);
    expect(beats).toEqual([1, 2, 3, 4]);
  });

  it('includes a ground slam entry in phase 3', () => {
    const pattern = XOCHIPILLI_PHASE_PATTERNS[3].find((entry) => entry.moveId === 'groundSlam');
    expect(pattern?.beat).toBe(1);
  });

  it('creates enemy attack payloads with hitbox and beat target', () => {
    expect(createEnemyAttack(4, true, 99, 10, 20, 3, -2)).toEqual({
      beatTarget: 4,
      parryable: true,
      damage: 99,
      hitbox: {
        width: 10,
        height: 20,
        offsetX: 3,
        offsetY: -2,
      },
    });
  });

  it('marks petal contact as unparryable', () => {
    expect(PETAL_CONTACT_ATTACK.parryable).toBe(false);
  });

  it('marks vine lash as parryable', () => {
    expect(VINE_LASH_ATTACK.parryable).toBe(true);
  });

  it('marks stone sentinel slam as unparryable', () => {
    expect(STONE_SENTINEL_SLAM_ATTACK.parryable).toBe(false);
  });

  it('marks hummingbird dive as parryable', () => {
    expect(HUMMINGBIRD_DIVE_ATTACK.parryable).toBe(true);
  });

  it('marks xochipilli spin as unparryable', () => {
    expect(XOCHIPILLI_SPIN_ATTACK.parryable).toBe(false);
  });

  it('marks xochipilli strike as parryable', () => {
    expect(XOCHIPILLI_STRIKE_ATTACK.parryable).toBe(true);
  });

  it('marks xochipilli phase-1 flower throw as parryable', () => {
    expect(XOCHIPILLI_FLOWER_THROW_ATTACK.parryable).toBe(true);
  });

  it('marks xochipilli phase-2 petal storm as unparryable', () => {
    expect(XOCHIPILLI_PETAL_STORM_ATTACK.parryable).toBe(false);
  });

  it('marks xochipilli phase-3 ground slam as unparryable', () => {
    expect(XOCHIPILLI_GROUND_SLAM_ATTACK.parryable).toBe(false);
  });

  it('marks xochipilli phase-3 tracking flowers as parryable', () => {
    expect(XOCHIPILLI_TRACKING_FLOWER_ATTACK.parryable).toBe(true);
  });
});
