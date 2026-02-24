import { describe, expect, it } from 'vitest';

import {
  CLOSE_MULT,
  CLOSE_WINDOW,
  COMBO_4_BONUS,
  CONSECUTIVE_PARRY_HEAL,
  DASH_IFRAME_CLOSE,
  DASH_IFRAME_PERFECT,
  GALE_MAX_HP,
  GALE_START_HP,
  HIT_MERCY_IFRAME,
  PARRY_STAGGER,
  PARRY_WINDOW,
  PERFECT_MULT,
  PERFECT_WINDOW,
  WIND_SLICE_DAMAGE,
} from '../../src/shared/constants';
import type { EnemyAttack, TimingResult } from '../../src/shared/types';
import CombatEngine, {
  IframeManager,
  calculateKnockback,
  calculateRhythmDamage,
  getRhythmMultiplier,
  getTimingResult,
  resolveWindSliceDirection,
} from '../../src/combat/index';

const parryableAttack: EnemyAttack = {
  beatTarget: 1,
  parryable: true,
  damage: 12,
  hitbox: { width: 20, height: 20, offsetX: 0, offsetY: 0 },
};

const unparryableAttack: EnemyAttack = {
  ...parryableAttack,
  parryable: false,
};

const perfectTiming: TimingResult = { rating: 'perfect', offsetMs: 0 };
const closeTiming: TimingResult = { rating: 'close', offsetMs: PERFECT_WINDOW + 1 };
const missTiming: TimingResult = { rating: 'miss', offsetMs: CLOSE_WINDOW + 1 };

describe('combat helpers', () => {
  it('returns perfect multiplier', () => {
    expect(getRhythmMultiplier('perfect')).toBe(PERFECT_MULT);
  });

  it('returns close multiplier', () => {
    expect(getRhythmMultiplier('close')).toBe(CLOSE_MULT);
  });

  it('returns miss multiplier as 1', () => {
    expect(getRhythmMultiplier('miss')).toBe(1);
  });

  it('calculates rhythm damage with base * multiplier', () => {
    expect(calculateRhythmDamage(10, PERFECT_MULT)).toBe(12.5);
  });

  it('classifies perfect timing within perfect window', () => {
    expect(getTimingResult(PERFECT_WINDOW - 1).rating).toBe('perfect');
  });

  it('classifies perfect timing at perfect boundary', () => {
    expect(getTimingResult(PERFECT_WINDOW).rating).toBe('perfect');
  });

  it('classifies close timing at close boundary', () => {
    expect(getTimingResult(CLOSE_WINDOW).rating).toBe('close');
  });

  it('classifies miss timing outside close window', () => {
    expect(getTimingResult(CLOSE_WINDOW + 1).rating).toBe('miss');
  });

  it('resolves fallback direction when no directional input', () => {
    expect(resolveWindSliceDirection({}, 'up')).toBe('up');
  });

  it('resolves left direction from input', () => {
    expect(resolveWindSliceDirection({ left: true }, 'right')).toBe('left');
  });

  it('resolves right direction from input', () => {
    expect(resolveWindSliceDirection({ right: true }, 'left')).toBe('right');
  });

  it('resolves up direction from input', () => {
    expect(resolveWindSliceDirection({ up: true }, 'down')).toBe('up');
  });

  it('resolves down direction from input', () => {
    expect(resolveWindSliceDirection({ down: true }, 'up')).toBe('down');
  });

  it('prefers horizontal on diagonal ties', () => {
    expect(resolveWindSliceDirection({ up: true, left: true }, 'down')).toBe('left');
  });

  it('uses fallback when opposing inputs cancel', () => {
    expect(resolveWindSliceDirection({ left: true, right: true }, 'down')).toBe('down');
  });

  it('calculates left knockback', () => {
    expect(calculateKnockback('left', 5)).toEqual({ x: -5, y: 0 });
  });

  it('calculates right knockback', () => {
    expect(calculateKnockback('right', 5)).toEqual({ x: 5, y: 0 });
  });

  it('calculates up knockback', () => {
    expect(calculateKnockback('up', 5)).toEqual({ x: 0, y: -5 });
  });

  it('calculates down knockback', () => {
    expect(calculateKnockback('down', 5)).toEqual({ x: 0, y: 5 });
  });

  it('normalizes negative knockback force as magnitude', () => {
    expect(calculateKnockback('down', -5)).toEqual({ x: 0, y: 5 });
  });

  it('returns zero vector for zero-magnitude knockback', () => {
    expect(calculateKnockback('up', 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('IframeManager', () => {
  it('does not activate dash iframes for miss timing', () => {
    const manager = new IframeManager();
    const duration = manager.grantDashIframes('miss', 0);

    expect(duration).toBe(0);
    expect(manager.isActive(1)).toBe(false);
  });

  it('activates close dash iframes for configured duration', () => {
    const manager = new IframeManager();
    manager.grantDashIframes('close', 10);

    expect(manager.isDashActive(10)).toBe(true);
    expect(manager.isDashActive(10 + DASH_IFRAME_CLOSE - 1)).toBe(true);
    expect(manager.isDashActive(10 + DASH_IFRAME_CLOSE)).toBe(false);
  });

  it('perfect dash iframes outlast close dash duration', () => {
    const manager = new IframeManager();
    manager.grantDashIframes('perfect', 0);

    expect(manager.isDashActive(DASH_IFRAME_CLOSE + 1)).toBe(true);
    expect(manager.isDashActive(DASH_IFRAME_PERFECT)).toBe(false);
  });

  it('activates hit iframes for mercy duration', () => {
    const manager = new IframeManager();
    manager.grantHitIframes(50);

    expect(manager.isHitActive(50)).toBe(true);
    expect(manager.isHitActive(50 + HIT_MERCY_IFRAME - 1)).toBe(true);
    expect(manager.isHitActive(50 + HIT_MERCY_IFRAME)).toBe(false);
  });

  it('tracks overlapping dash and hit iframes separately', () => {
    const manager = new IframeManager();
    manager.grantDashIframes('close', 0);
    manager.grantHitIframes(40);

    const duringBoth = manager.getState(50);
    expect(duringBoth.dashActive).toBe(true);
    expect(duringBoth.hitActive).toBe(true);

    const duringOnlyHit = manager.getState(DASH_IFRAME_CLOSE + 10);
    expect(duringOnlyHit.dashActive).toBe(false);
    expect(duringOnlyHit.hitActive).toBe(true);

    expect(manager.getState(300).active).toBe(false);
  });

  it('clear removes all iframe windows', () => {
    const manager = new IframeManager();
    manager.grantDashIframes('perfect', 0);
    manager.grantHitIframes(0);
    manager.clear();

    expect(manager.getState(1)).toEqual({
      active: false,
      dashActive: false,
      hitActive: false,
      dashUntil: 0,
      hitUntil: 0,
    });
  });
});

describe('CombatEngine', () => {
  it('uses gale defaults for health', () => {
    const engine = new CombatEngine();

    expect(engine.getHealth()).toBe(GALE_START_HP);
    expect(engine.getMaxHealth()).toBe(GALE_MAX_HP);
  });

  it('clamps starting health to maxHealth', () => {
    const engine = new CombatEngine({ health: 200, maxHealth: 120 });

    expect(engine.getHealth()).toBe(120);
    expect(engine.getMaxHealth()).toBe(120);
  });

  it('heals up to max and ignores negative healing', () => {
    const engine = new CombatEngine({ health: 90, maxHealth: 100 });

    engine.heal(30);
    expect(engine.getHealth()).toBe(100);

    engine.heal(-30);
    expect(engine.getHealth()).toBe(100);
  });

  it('calculates damage from timing result', () => {
    const engine = new CombatEngine();
    const damage = engine.calculateDamage(20, perfectTiming);

    expect(damage).toBe(20 * PERFECT_MULT);
  });

  it('increments wind-slice combo hit count', () => {
    const engine = new CombatEngine();

    const first = engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    const second = engine.windSlice({ target: 'enemy-1', timing: perfectTiming });

    expect(first.comboState.hitCount).toBe(1);
    expect(second.comboState.hitCount).toBe(2);
  });

  it('wraps combo hit count back to 1 after the fourth hit', () => {
    const engine = new CombatEngine();

    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    const fourth = engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    const fifth = engine.windSlice({ target: 'enemy-1', timing: perfectTiming });

    expect(fourth.comboState.hitCount).toBe(4);
    expect(fifth.comboState.hitCount).toBe(1);
  });

  it('tracks allOnBeat across perfect and close hits', () => {
    const engine = new CombatEngine();

    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    const second = engine.windSlice({ target: 'enemy-1', timing: closeTiming });

    expect(second.comboState.allOnBeat).toBe(true);
  });

  it('marks allOnBeat false once a miss happens', () => {
    const engine = new CombatEngine();

    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    const second = engine.windSlice({ target: 'enemy-1', timing: missTiming });

    expect(second.comboState.allOnBeat).toBe(false);
  });

  it('triggers burst damage on fourth perfect wind-slice hit', () => {
    const engine = new CombatEngine();

    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    const fourth = engine.windSlice({ target: 'enemy-1', timing: perfectTiming });

    expect(fourth.burstTriggered).toBe(true);
    expect(fourth.burstDamage).toBe(COMBO_4_BONUS);
    expect(fourth.totalDamage).toBe(WIND_SLICE_DAMAGE * PERFECT_MULT + COMBO_4_BONUS);
  });

  it('does not trigger burst if any hit is not perfect', () => {
    const engine = new CombatEngine();

    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    engine.windSlice({ target: 'enemy-1', timing: closeTiming });
    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    const fourth = engine.windSlice({ target: 'enemy-1', timing: perfectTiming });

    expect(fourth.burstTriggered).toBe(false);
    expect(fourth.burstDamage).toBe(0);
  });

  it('uses directional input and includes it in damage event', () => {
    const engine = new CombatEngine();
    const result = engine.windSlice({
      target: 'enemy-2',
      timing: perfectTiming,
      directionInput: { up: true },
      baseDamage: 20,
      source: 'gale-player',
    });

    expect(result.damageEvent.direction).toBe('up');
    expect(result.damageEvent.baseDamage).toBe(20);
    expect(result.damageEvent.rhythmMultiplier).toBe(PERFECT_MULT);
    expect(result.damageEvent.source).toBe('gale-player');
    expect(result.damageEvent.target).toBe('enemy-2');
  });

  it('falls back to supplied default direction for wind-slice', () => {
    const engine = new CombatEngine();
    const result = engine.windSlice({
      target: 'enemy-3',
      timing: perfectTiming,
      fallbackDirection: 'left',
    });

    expect(result.damageEvent.direction).toBe('left');
  });

  it('detects unparryable attacks via enemy attack flags', () => {
    const engine = new CombatEngine();

    expect(engine.isUnparryableAttack(parryableAttack)).toBe(false);
    expect(engine.isUnparryableAttack(unparryableAttack)).toBe(true);
  });

  it('succeeds parry in window and applies stagger', () => {
    const engine = new CombatEngine();
    const result = engine.attemptParry({
      attack: parryableAttack,
      attackTimestamp: 1000,
      inputTimestamp: 1000 + PERFECT_WINDOW,
    });

    expect(result.success).toBe(true);
    expect(result.withinWindow).toBe(true);
    expect(result.staggerMs).toBe(PARRY_STAGGER);
    expect(result.consecutiveOnBeat).toBe(1);
  });

  it('fails parry outside window and resets consecutive counter', () => {
    const engine = new CombatEngine();

    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 1000, inputTimestamp: 1000 });
    const fail = engine.attemptParry({
      attack: parryableAttack,
      attackTimestamp: 2000,
      inputTimestamp: 2000 + PARRY_WINDOW + 1,
    });

    expect(fail.success).toBe(false);
    expect(fail.withinWindow).toBe(false);
    expect(fail.consecutiveOnBeat).toBe(0);
    expect(engine.getParryState().consecutiveOnBeat).toBe(0);
  });

  it('fails parry for unparryable attacks even inside timing window', () => {
    const engine = new CombatEngine();
    const result = engine.attemptParry({
      attack: unparryableAttack,
      attackTimestamp: 100,
      inputTimestamp: 100,
    });

    expect(result.success).toBe(false);
    expect(result.unparryable).toBe(true);
    expect(result.staggerMs).toBe(0);
  });

  it('grants heal and burst reward on fourth consecutive on-beat parry', () => {
    const engine = new CombatEngine({ health: 40, maxHealth: 100 });

    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 0, inputTimestamp: 0 });
    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 100, inputTimestamp: 100 });
    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 200, inputTimestamp: 200 });
    const reward = engine.attemptParry({ attack: parryableAttack, attackTimestamp: 300, inputTimestamp: 300 });

    expect(reward.success).toBe(true);
    expect(reward.rewardTriggered).toBe(true);
    expect(reward.healAmount).toBe(CONSECUTIVE_PARRY_HEAL);
    expect(reward.burstDamage).toBe(COMBO_4_BONUS);
    expect(engine.getHealth()).toBe(40 + CONSECUTIVE_PARRY_HEAL);
    expect(engine.getParryState().consecutiveOnBeat).toBe(0);
  });

  it('clamps parry reward heal to max health', () => {
    const engine = new CombatEngine({ health: 95, maxHealth: 100 });

    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 0, inputTimestamp: 0 });
    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 100, inputTimestamp: 100 });
    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 200, inputTimestamp: 200 });
    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 300, inputTimestamp: 300 });

    expect(engine.getHealth()).toBe(100);
  });

  it('applies dash iframes and reports active window', () => {
    const engine = new CombatEngine();
    const duration = engine.applyDashIframes('close', 1000);

    expect(duration).toBe(DASH_IFRAME_CLOSE);
    expect(engine.hasActiveIframes(1050)).toBe(true);
    expect(engine.hasActiveIframes(1000 + DASH_IFRAME_CLOSE)).toBe(false);
  });

  it('applies damage and grants hit iframes', () => {
    const engine = new CombatEngine({ health: 80, maxHealth: 100 });
    const result = engine.takeDamage({ damage: 10, direction: 'left', timestamp: 500 });

    expect(result.applied).toBe(true);
    expect(result.reason).toBe('applied');
    expect(result.damageApplied).toBe(10);
    expect(result.healthAfter).toBe(70);
    expect(result.knockback).toEqual({ x: -10, y: 0 });
    expect(engine.hasActiveIframes(500 + HIT_MERCY_IFRAME - 1)).toBe(true);
  });

  it('prevents damage while iframes are active', () => {
    const engine = new CombatEngine({ health: 100, maxHealth: 100 });

    engine.takeDamage({ damage: 20, direction: 'right', timestamp: 0 });
    const blocked = engine.takeDamage({ damage: 20, direction: 'right', timestamp: 100 });

    expect(blocked.applied).toBe(false);
    expect(blocked.reason).toBe('iframe');
    expect(engine.getHealth()).toBe(80);
  });

  it('allows damage again after iframes expire', () => {
    const engine = new CombatEngine({ health: 100, maxHealth: 100 });

    engine.takeDamage({ damage: 20, direction: 'right', timestamp: 0 });
    const appliedAgain = engine.takeDamage({
      damage: 10,
      direction: 'right',
      timestamp: HIT_MERCY_IFRAME + 1,
    });

    expect(appliedAgain.applied).toBe(true);
    expect(engine.getHealth()).toBe(70);
  });

  it('returns noDamage for non-positive damage amounts', () => {
    const engine = new CombatEngine({ health: 80, maxHealth: 100 });
    const result = engine.takeDamage({ damage: 0, direction: 'up', timestamp: 0 });

    expect(result.applied).toBe(false);
    expect(result.reason).toBe('noDamage');
    expect(engine.getHealth()).toBe(80);
  });

  it('clamps health at zero and marks death', () => {
    const engine = new CombatEngine({ health: 5, maxHealth: 100 });
    const result = engine.takeDamage({ damage: 50, direction: 'down', timestamp: 0 });

    expect(result.healthAfter).toBe(0);
    expect(result.isDead).toBe(true);
  });

  it('uses custom knockback force when supplied', () => {
    const engine = new CombatEngine({ health: 100, maxHealth: 100 });
    const result = engine.takeDamage({
      damage: 10,
      direction: 'up',
      knockbackForce: 42,
      timestamp: 0,
    });

    expect(result.knockback).toEqual({ x: 0, y: -42 });
  });

  it('can reset combo and parry chain manually', () => {
    const engine = new CombatEngine();

    engine.windSlice({ target: 'enemy-1', timing: perfectTiming });
    engine.attemptParry({ attack: parryableAttack, attackTimestamp: 0, inputTimestamp: 0 });

    engine.resetCombo();
    engine.resetParryChain();

    expect(engine.getComboState()).toEqual({ hitCount: 0, allOnBeat: true });
    expect(engine.getParryState()).toEqual({ consecutiveOnBeat: 0 });
  });

  it('clearIframes removes active windows on engine', () => {
    const engine = new CombatEngine();

    engine.applyDashIframes('perfect', 0);
    expect(engine.hasActiveIframes(1)).toBe(true);

    engine.clearIframes();
    expect(engine.hasActiveIframes(1)).toBe(false);
  });
});
