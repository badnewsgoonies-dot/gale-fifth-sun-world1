import { describe, expect, it } from 'vitest';

import {
  applyEnemyDamage,
  createEnemyState,
  createXochipilliState,
  getBossBpmForPhase,
  getBossPhaseFromHp,
  getEnemyDefinition,
  isUnparryableAttack,
  isUnparryableAttackEvent,
  setBossActiveVineSummons,
  tickEnemyAI,
  tickStandardEnemyAI,
  tickXochipilliAI,
} from '../../src/enemies';
import { XOCHIPILLI_HP } from '../../src/shared/constants';
import type { EnemyState, XochipilliState } from '../../src/enemies';

const beatInput = (beat: 1 | 2 | 3 | 4) => ({ deltaMs: 16, measureBeat: beat, nowMs: 1000 });
type StandardEnemyId = Exclude<EnemyState['enemyId'], 'xochipilli'>;
type StandardEnemyStateById<TEnemyId extends StandardEnemyId> = Extract<EnemyState, { enemyId: TEnemyId }>;

const createStandardEnemyState = <TEnemyId extends StandardEnemyId>(
  enemyId: TEnemyId,
  options: Parameters<typeof createEnemyState>[1] = {},
): StandardEnemyStateById<TEnemyId> => createEnemyState(enemyId, options) as StandardEnemyStateById<TEnemyId>;

describe('enemy state creation', () => {
  it('creates petal sprite with patrol defaults', () => {
    const state = createEnemyState('petalSprite', { id: 'petal', x: 100, y: 200, patrolRadius: 32 });
    expect(state.enemyId).toBe('petalSprite');
    expect(state.position).toEqual({ x: 100, y: 200 });
    expect(state.aiState).toBe('patrolling');
    if (state.enemyId !== 'petalSprite') {
      throw new Error('Expected petal sprite');
    }
    expect(state.patrolBounds).toEqual({ minX: 68, maxX: 132 });
  });

  it('creates vine lasher as idle and stationary', () => {
    const state = createEnemyState('vineLasher', { id: 'vine', x: 80, y: 120 });
    expect(state.enemyId).toBe('vineLasher');
    expect(state.aiState).toBe('idle');
    expect(state.velocity).toEqual({ x: 0, y: 0 });
  });

  it('creates stone sentinel with patrol defaults', () => {
    const state = createEnemyState('stoneSentinel', { id: 'stone', x: 200, y: 220, direction: -1 });
    expect(state.enemyId).toBe('stoneSentinel');
    expect(state.aiState).toBe('patrolling');
    if (state.enemyId !== 'stoneSentinel') {
      throw new Error('Expected stone sentinel');
    }
    expect(state.direction).toBe(-1);
  });

  it('creates hummingbird with flight defaults', () => {
    const state = createEnemyState('hummingbird', { id: 'bird', x: 250, y: 140, patrolRadius: 80 });
    expect(state.enemyId).toBe('hummingbird');
    if (state.enemyId !== 'hummingbird') {
      throw new Error('Expected hummingbird');
    }
    expect(state.flightBounds).toEqual({ minX: 170, maxX: 330 });
    expect(state.aiState).toBe('patrolling');
  });

  it('creates xochipilli in phase 1 at full health', () => {
    const state = createXochipilliState({ id: 'boss' });
    expect(state.phase).toBe(1);
    expect(state.bpm).toBe(110);
  });

  it('creates xochipilli in phase 2 when hp is in second third', () => {
    const state = createXochipilliState({ id: 'boss', hp: 180 });
    expect(state.phase).toBe(2);
    expect(state.bpm).toBe(125);
  });

  it('creates xochipilli in phase 3 when hp is in final third', () => {
    const state = createXochipilliState({ id: 'boss', hp: 90 });
    expect(state.phase).toBe(3);
    expect(state.bpm).toBe(140);
  });
});

describe('shared helpers', () => {
  it('maps phase from hp thresholds', () => {
    expect(getBossPhaseFromHp(300)).toBe(1);
    expect(getBossPhaseFromHp(200)).toBe(2);
    expect(getBossPhaseFromHp(100)).toBe(3);
  });

  it('maps bpm from phase values', () => {
    expect(getBossBpmForPhase(1)).toBe(110);
    expect(getBossBpmForPhase(2)).toBe(125);
    expect(getBossBpmForPhase(3)).toBe(140);
  });

  it('reports unparryable attacks correctly', () => {
    const attack = { beatTarget: 1 as const, parryable: false, damage: 1, hitbox: { width: 1, height: 1, offsetX: 0, offsetY: 0 } };
    expect(isUnparryableAttack(attack)).toBe(true);
  });

  it('reports unparryable events correctly', () => {
    const state = createEnemyState('stoneSentinel', { id: 'stone', x: 10, y: 0 });
    const tick = tickEnemyAI(state, beatInput(1));
    expect(tick.attacks).toHaveLength(1);
    expect(isUnparryableAttackEvent(tick.attacks[0])).toBe(true);
  });

  it('returns enemy definition by id', () => {
    expect(getEnemyDefinition('vineLasher').label).toContain('Vine');
  });
});

describe('petal sprite AI', () => {
  it('moves right while patrolling', () => {
    const state = createStandardEnemyState('petalSprite', { id: 'petal', x: 100, y: 200, patrolRadius: 20 });
    const tick = tickStandardEnemyAI(state, { deltaMs: 100, nowMs: 10 });
    expect(tick.state.position.x).toBeGreaterThan(100);
    expect(tick.state.aiState).toBe('patrolling');
  });

  it('reverses direction at max patrol bound', () => {
    const state = createStandardEnemyState('petalSprite', { id: 'petal', x: 100, y: 200, patrolRadius: 10 });
    const nearMax = { ...state, position: { ...state.position, x: state.patrolBounds.maxX - 1 } };
    const tick = tickStandardEnemyAI(nearMax, { deltaMs: 120, nowMs: 10 });
    expect(tick.state.position.x).toBe(state.patrolBounds.maxX);
    expect(tick.state.direction).toBe(-1);
  });

  it('attacks on player contact and starts cooldown', () => {
    const state = createStandardEnemyState('petalSprite', { id: 'petal', x: 100, y: 200 });
    const tick = tickStandardEnemyAI(state, { deltaMs: 16, playerContact: true, nowMs: 100 });
    expect(tick.attacks).toHaveLength(1);
    expect(tick.state.aiState).toBe('attacking');
    expect(tick.state.nextContactAttackAtMs).toBeGreaterThan(100);
  });

  it('respects contact attack cooldown', () => {
    const state = createStandardEnemyState('petalSprite', { id: 'petal', x: 100, y: 200 });
    const first = tickStandardEnemyAI(state, { deltaMs: 16, playerContact: true, nowMs: 100 });
    const second = tickStandardEnemyAI(first.state, { deltaMs: 16, playerContact: true, nowMs: 200 });
    expect(second.attacks).toHaveLength(0);
  });
});

describe('vine lasher AI', () => {
  it('attacks on beat 2', () => {
    const state = createStandardEnemyState('vineLasher', { id: 'vine', x: 0, y: 0 });
    const tick = tickStandardEnemyAI(state, beatInput(2));
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].attack.parryable).toBe(true);
    expect(tick.attacks[0].beat).toBe(2);
  });

  it('attacks on beat 4', () => {
    const state = createStandardEnemyState('vineLasher', { id: 'vine', x: 0, y: 0 });
    const tick = tickStandardEnemyAI(state, beatInput(4));
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].beat).toBe(4);
  });

  it('does not attack on beats 1 and 3', () => {
    const state = createStandardEnemyState('vineLasher', { id: 'vine', x: 0, y: 0 });
    expect(tickStandardEnemyAI(state, beatInput(1)).attacks).toHaveLength(0);
    expect(tickStandardEnemyAI(state, beatInput(3)).attacks).toHaveLength(0);
  });
});

describe('stone sentinel AI', () => {
  it('patrols slowly when not slamming', () => {
    const state = createStandardEnemyState('stoneSentinel', { id: 'stone', x: 100, y: 220, patrolRadius: 40 });
    const tick = tickStandardEnemyAI(state, beatInput(2));
    expect(tick.state.position.x).toBeGreaterThan(100);
    expect(tick.attacks).toHaveLength(0);
  });

  it('slams on beat 1', () => {
    const state = createStandardEnemyState('stoneSentinel', { id: 'stone', x: 100, y: 220 });
    const tick = tickStandardEnemyAI(state, beatInput(1));
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].moveId).toBe('heavySlam');
  });

  it('marks slam as unparryable', () => {
    const state = createStandardEnemyState('stoneSentinel', { id: 'stone', x: 100, y: 220 });
    const tick = tickStandardEnemyAI(state, beatInput(1));
    expect(tick.attacks[0].unparryable).toBe(true);
    expect(tick.attacks[0].attack.parryable).toBe(false);
  });

  it('stops horizontal movement while slamming', () => {
    const state = createStandardEnemyState('stoneSentinel', { id: 'stone', x: 100, y: 220, patrolRadius: 50 });
    const tick = tickStandardEnemyAI(state, beatInput(1));
    expect(tick.state.velocity.x).toBe(0);
  });
});

describe('hummingbird AI', () => {
  it('flies within horizontal bounds', () => {
    const state = createStandardEnemyState('hummingbird', { id: 'bird', x: 200, y: 140, patrolRadius: 10 });
    const nearMax = { ...state, position: { ...state.position, x: state.flightBounds.maxX - 1 } };
    const tick = tickStandardEnemyAI(nearMax, { deltaMs: 200, nowMs: 1 });
    expect(tick.state.position.x).toBeLessThanOrEqual(state.flightBounds.maxX);
    expect(tick.state.direction).toBe(-1);
  });

  it('bobs in vertical axis when not divebombing', () => {
    const state = createStandardEnemyState('hummingbird', { id: 'bird', x: 200, y: 140 });
    const tick = tickStandardEnemyAI(state, { deltaMs: 250, nowMs: 1 });
    expect(tick.state.position.y).not.toBe(140);
  });

  it('divebombs on beat 3', () => {
    const state = createStandardEnemyState('hummingbird', { id: 'bird', x: 200, y: 140 });
    const tick = tickStandardEnemyAI(state, {
      deltaMs: 100,
      measureBeat: 3,
      nowMs: 1,
      playerPosition: { x: 220, y: 220 },
    });
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].moveId).toBe('divebomb');
    expect(tick.state.aiState).toBe('divebombing');
  });

  it('keeps divebomb parryable', () => {
    const state = createStandardEnemyState('hummingbird', { id: 'bird', x: 200, y: 140 });
    const tick = tickStandardEnemyAI(state, {
      deltaMs: 100,
      measureBeat: 3,
      nowMs: 1,
      playerPosition: { x: 220, y: 220 },
    });
    expect(tick.attacks[0].attack.parryable).toBe(true);
  });
});

describe('xochipilli boss AI', () => {
  it('phase 1 emits spin on beat 1 (unparryable)', () => {
    const state = createXochipilliState({ id: 'boss', hp: XOCHIPILLI_HP });
    const tick = tickXochipilliAI(state, beatInput(1));
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].moveId).toBe('spin');
    expect(tick.attacks[0].unparryable).toBe(true);
  });

  it('phase 1 emits strike on beat 2 (parryable)', () => {
    const state = createXochipilliState({ id: 'boss', hp: XOCHIPILLI_HP });
    const tick = tickXochipilliAI(state, beatInput(2));
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].attack.parryable).toBe(true);
  });

  it('phase 1 emits flower throw on beat 3', () => {
    const state = createXochipilliState({ id: 'boss', hp: XOCHIPILLI_HP });
    const tick = tickXochipilliAI(state, beatInput(3));
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].moveId).toBe('flowerThrow');
  });

  it('phase 1 emits strike on beat 4', () => {
    const state = createXochipilliState({ id: 'boss', hp: XOCHIPILLI_HP });
    const tick = tickXochipilliAI(state, beatInput(4));
    expect(tick.attacks).toHaveLength(1);
    expect(tick.attacks[0].moveId).toBe('sunStrikeB');
  });

  it('phase 2 emits petal storm on every beat', () => {
    const state = createXochipilliState({ id: 'boss', hp: 180 });
    const allBeats = [1, 2, 3, 4] as const;
    const attackCounts = allBeats.map((beat) => tickXochipilliAI(state, beatInput(beat)).attacks.length);
    expect(attackCounts).toEqual([1, 1, 1, 1]);
    const allUnparryable = allBeats.every((beat) => tickXochipilliAI(state, beatInput(beat)).attacks[0].unparryable);
    expect(allUnparryable).toBe(true);
  });

  it('phase 2 summons vine lashers on beat 2 until capped', () => {
    const state = createXochipilliState({ id: 'boss', hp: 180, activeVineSummons: 0, maxVineSummons: 2 });
    const first = tickXochipilliAI(state, beatInput(2));
    const second = tickXochipilliAI(first.state, beatInput(2));
    const third = tickXochipilliAI(second.state, beatInput(2));

    expect(first.summons).toHaveLength(1);
    expect(second.summons).toHaveLength(1);
    expect(third.summons).toHaveLength(0);
    expect(third.state.activeVineSummons).toBe(2);
  });

  it('phase 3 emits ground slam on beat 1', () => {
    const state = createXochipilliState({ id: 'boss', hp: 90 });
    const tick = tickXochipilliAI(state, beatInput(1));
    expect(tick.attacks.some((attack) => attack.moveId === 'groundSlam')).toBe(true);
  });

  it('phase 3 emits tracking flowers on beat 3', () => {
    const state = createXochipilliState({ id: 'boss', hp: 90 });
    const tick = tickXochipilliAI(state, {
      deltaMs: 16,
      measureBeat: 3,
      nowMs: 1,
      playerPosition: { x: 400, y: 180 },
    });
    expect(tick.attacks.some((attack) => attack.moveId.includes('trackingFlower'))).toBe(true);
  });

  it('phase 3 can emit multiple attacks on beat 2', () => {
    const state = createXochipilliState({ id: 'boss', hp: 90 });
    const tick = tickXochipilliAI(state, beatInput(2));
    expect(tick.attacks.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps idle state if ticked without beat', () => {
    const state = createXochipilliState({ id: 'boss' });
    const tick = tickXochipilliAI(state, { deltaMs: 16, nowMs: 1 });
    expect(tick.attacks).toHaveLength(0);
    expect(tick.state.aiState).toBe('idle');
  });

  it('clamps boss vine summon count helper', () => {
    const state = createXochipilliState({ id: 'boss', maxVineSummons: 2 });
    const clamped = setBossActiveVineSummons(state, 99);
    expect(clamped.activeVineSummons).toBe(2);
  });
});

describe('generic tick and damage handlers', () => {
  it('tickEnemyAI delegates standard enemies', () => {
    const state = createEnemyState('vineLasher', { id: 'vine' });
    const tick = tickEnemyAI(state, beatInput(2));
    expect(tick.attacks).toHaveLength(1);
  });

  it('tickEnemyAI delegates boss enemies', () => {
    const state = createEnemyState('xochipilli', { id: 'boss' });
    const tick = tickEnemyAI(state as XochipilliState, beatInput(1));
    expect(tick.attacks).toHaveLength(1);
  });

  it('applyEnemyDamage reduces hp for normal enemies', () => {
    const state = createEnemyState('petalSprite', { id: 'petal' });
    const result = applyEnemyDamage(state, 5);
    expect(result.state.hp).toBe(state.hp - 5);
    expect(result.phaseChanged).toBeNull();
  });

  it('applyEnemyDamage defeats normal enemies at zero hp', () => {
    const state = createEnemyState('petalSprite', { id: 'petal' });
    const result = applyEnemyDamage(state, 999);
    expect(result.defeated).toBe(true);
    expect(result.state.alive).toBe(false);
    expect(result.state.aiState).toBe('defeated');
  });

  it('applyEnemyDamage transitions boss from phase 1 to 2', () => {
    const state = createXochipilliState({ id: 'boss', hp: 300 });
    const result = applyEnemyDamage(state, 120);
    expect(result.phaseChanged).toBe(2);
    expect(result.state.bpm).toBe(125);
  });

  it('applyEnemyDamage transitions boss from phase 2 to 3', () => {
    const state = createXochipilliState({ id: 'boss', hp: 180 });
    const result = applyEnemyDamage(state, 100);
    expect(result.phaseChanged).toBe(3);
    expect(result.state.bpm).toBe(140);
  });

  it('applyEnemyDamage marks boss defeated at zero hp', () => {
    const state = createXochipilliState({ id: 'boss', hp: 10 });
    const result = applyEnemyDamage(state, 50);
    expect(result.defeated).toBe(true);
    expect(result.state.alive).toBe(false);
    expect(result.state.aiState).toBe('defeated');
  });

  it('applyEnemyDamage ignores negative damage', () => {
    const state = createEnemyState('vineLasher', { id: 'vine' });
    const result = applyEnemyDamage(state, -10);
    expect(result.damageApplied).toBe(0);
    expect(result.state.hp).toBe(state.hp);
  });

  it('applyEnemyDamage is no-op when enemy already dead', () => {
    const state = createEnemyState('vineLasher', { id: 'vine', hp: 0 });
    const result = applyEnemyDamage(state, 10);
    expect(result.damageApplied).toBe(0);
    expect(result.state.hp).toBe(0);
  });

  it('returns typed enemy state from generic creator', () => {
    const enemies: EnemyState[] = [
      createEnemyState('petalSprite', { id: 'petal' }),
      createEnemyState('vineLasher', { id: 'vine' }),
      createEnemyState('stoneSentinel', { id: 'stone' }),
      createEnemyState('hummingbird', { id: 'bird' }),
      createEnemyState('xochipilli', { id: 'boss' }),
    ];

    expect(enemies.map((enemy) => enemy.enemyId)).toEqual([
      'petalSprite',
      'vineLasher',
      'stoneSentinel',
      'hummingbird',
      'xochipilli',
    ]);
  });
});
