import {
  CLOSE_MULT,
  CLOSE_WINDOW,
  COMBO_4_BONUS,
  CONSECUTIVE_PARRY_BONUS_COUNT,
  CONSECUTIVE_PARRY_HEAL,
  DASH_IFRAME_CLOSE,
  DASH_IFRAME_MISS,
  DASH_IFRAME_PERFECT,
  GALE_MAX_HP,
  GALE_START_HP,
  HIT_MERCY_IFRAME,
  PARRY_STAGGER,
  PARRY_WINDOW,
  PERFECT_MULT,
  PERFECT_WINDOW,
  WIND_SLICE_DAMAGE,
} from '../shared/constants';
import type {
  ComboState,
  DamageEvent,
  EnemyAttack,
  ParryState,
  TimingRating,
  TimingResult,
  Vector2,
} from '../shared/types';

export type Direction = DamageEvent['direction'];

export interface DirectionalInput {
  left?: boolean;
  right?: boolean;
  up?: boolean;
  down?: boolean;
}

export interface IframeState {
  active: boolean;
  dashActive: boolean;
  hitActive: boolean;
  dashUntil: number;
  hitUntil: number;
}

export interface CombatEngineOptions {
  sourceId?: string;
  health?: number;
  maxHealth?: number;
}

export interface WindSliceInput {
  target: string;
  timing: TimingResult;
  directionInput?: DirectionalInput;
  fallbackDirection?: Direction;
  baseDamage?: number;
  source?: string;
}

export interface WindSliceResult {
  damageEvent: DamageEvent;
  hitDamage: number;
  burstDamage: number;
  totalDamage: number;
  burstTriggered: boolean;
  comboState: ComboState;
}

export interface ParryInput {
  attack: EnemyAttack;
  attackTimestamp: number;
  inputTimestamp: number;
}

export interface ParryResult {
  success: boolean;
  timing: TimingResult;
  offsetMs: number;
  withinWindow: boolean;
  unparryable: boolean;
  staggerMs: number;
  rewardTriggered: boolean;
  burstDamage: number;
  healAmount: number;
  consecutiveOnBeat: number;
}

export interface DamageIntakeInput {
  damage: number;
  direction: Direction;
  timestamp: number;
  knockbackForce?: number;
}

export interface DamageIntakeResult {
  applied: boolean;
  reason: 'applied' | 'iframe' | 'noDamage';
  damageApplied: number;
  healthBefore: number;
  healthAfter: number;
  isDead: boolean;
  knockback: Vector2;
  iframeState: IframeState;
}

const MAX_COMBO_HITS = 4;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export const isOnBeat = (rating: TimingRating): boolean => rating !== 'miss';

export const getRhythmMultiplier = (rating: TimingRating): number => {
  if (rating === 'perfect') {
    return PERFECT_MULT;
  }
  if (rating === 'close') {
    return CLOSE_MULT;
  }
  return 1;
};

export const calculateRhythmDamage = (baseDamage: number, rhythmMultiplier: number): number =>
  baseDamage * rhythmMultiplier;

export const getTimingResult = (offsetMs: number): TimingResult => {
  const absoluteOffset = Math.abs(offsetMs);

  if (absoluteOffset <= PERFECT_WINDOW) {
    return { rating: 'perfect', offsetMs };
  }

  if (absoluteOffset <= CLOSE_WINDOW) {
    return { rating: 'close', offsetMs };
  }

  return { rating: 'miss', offsetMs };
};

export const resolveWindSliceDirection = (
  input: DirectionalInput = {},
  fallbackDirection: Direction = 'right',
): Direction => {
  const horizontal = Number(Boolean(input.right)) - Number(Boolean(input.left));
  const vertical = Number(Boolean(input.down)) - Number(Boolean(input.up));

  if (horizontal === 0 && vertical === 0) {
    return fallbackDirection;
  }

  if (Math.abs(horizontal) >= Math.abs(vertical) && horizontal !== 0) {
    return horizontal > 0 ? 'right' : 'left';
  }

  return vertical > 0 ? 'down' : 'up';
};

export const calculateKnockback = (direction: Direction, magnitude: number): Vector2 => {
  const force = Math.max(0, Math.abs(magnitude));
  if (force === 0) {
    return { x: 0, y: 0 };
  }

  if (direction === 'left') {
    return { x: -force, y: 0 };
  }
  if (direction === 'right') {
    return { x: force, y: 0 };
  }
  if (direction === 'up') {
    return { x: 0, y: -force };
  }
  return { x: 0, y: force };
};

const dashIframeDurationFromTiming = (timing: TimingRating): number => {
  if (timing === 'perfect') {
    return DASH_IFRAME_PERFECT;
  }
  if (timing === 'close') {
    return DASH_IFRAME_CLOSE;
  }
  return DASH_IFRAME_MISS;
};

export class IframeManager {
  private dashIframeUntil = 0;

  private hitIframeUntil = 0;

  grantDashIframes(timing: TimingRating, timestamp: number): number {
    const duration = dashIframeDurationFromTiming(timing);

    if (duration > 0) {
      this.dashIframeUntil = Math.max(this.dashIframeUntil, timestamp + duration);
    }

    return duration;
  }

  grantHitIframes(timestamp: number): number {
    this.hitIframeUntil = Math.max(this.hitIframeUntil, timestamp + HIT_MERCY_IFRAME);
    return HIT_MERCY_IFRAME;
  }

  isDashActive(timestamp: number): boolean {
    return timestamp < this.dashIframeUntil;
  }

  isHitActive(timestamp: number): boolean {
    return timestamp < this.hitIframeUntil;
  }

  isActive(timestamp: number): boolean {
    return this.isDashActive(timestamp) || this.isHitActive(timestamp);
  }

  getState(timestamp: number): IframeState {
    const dashActive = this.isDashActive(timestamp);
    const hitActive = this.isHitActive(timestamp);

    return {
      active: dashActive || hitActive,
      dashActive,
      hitActive,
      dashUntil: this.dashIframeUntil,
      hitUntil: this.hitIframeUntil,
    };
  }

  clear(): void {
    this.dashIframeUntil = 0;
    this.hitIframeUntil = 0;
  }
}

export class CombatEngine {
  private readonly sourceId: string;

  private readonly maxHealth: number;

  private health: number;

  private comboState: ComboState = { hitCount: 0, allOnBeat: true };

  private parryState: ParryState = { consecutiveOnBeat: 0 };

  private allPerfectInCurrentCombo = true;

  private readonly iframeManager = new IframeManager();

  constructor(options: CombatEngineOptions = {}) {
    this.sourceId = options.sourceId ?? 'gale';
    this.maxHealth = Math.max(1, options.maxHealth ?? GALE_MAX_HP);
    this.health = clamp(options.health ?? GALE_START_HP, 0, this.maxHealth);
  }

  getHealth(): number {
    return this.health;
  }

  getMaxHealth(): number {
    return this.maxHealth;
  }

  getComboState(): ComboState {
    return { ...this.comboState };
  }

  getParryState(): ParryState {
    return { ...this.parryState };
  }

  getIframeState(timestamp: number): IframeState {
    return this.iframeManager.getState(timestamp);
  }

  hasActiveIframes(timestamp: number): boolean {
    return this.iframeManager.isActive(timestamp);
  }

  applyDashIframes(timing: TimingRating, timestamp: number): number {
    return this.iframeManager.grantDashIframes(timing, timestamp);
  }

  clearIframes(): void {
    this.iframeManager.clear();
  }

  calculateDamage(baseDamage: number, timing: TimingResult): number {
    return calculateRhythmDamage(baseDamage, getRhythmMultiplier(timing.rating));
  }

  heal(amount: number): number {
    const validAmount = Math.max(0, amount);
    this.health = clamp(this.health + validAmount, 0, this.maxHealth);
    return this.health;
  }

  resetCombo(): void {
    this.comboState = { hitCount: 0, allOnBeat: true };
    this.allPerfectInCurrentCombo = true;
  }

  resetParryChain(): void {
    this.parryState = { consecutiveOnBeat: 0 };
  }

  isUnparryableAttack(attack: EnemyAttack): boolean {
    return !attack.parryable;
  }

  resolveWindSliceDirection(input: DirectionalInput = {}, fallbackDirection: Direction = 'right'): Direction {
    return resolveWindSliceDirection(input, fallbackDirection);
  }

  windSlice(input: WindSliceInput): WindSliceResult {
    const hitCount = this.comboState.hitCount >= MAX_COMBO_HITS ? 1 : this.comboState.hitCount + 1;
    const onBeatHit = isOnBeat(input.timing.rating);

    this.comboState = {
      hitCount,
      allOnBeat: hitCount === 1 ? onBeatHit : this.comboState.allOnBeat && onBeatHit,
    };

    this.allPerfectInCurrentCombo =
      hitCount === 1
        ? input.timing.rating === 'perfect'
        : this.allPerfectInCurrentCombo && input.timing.rating === 'perfect';

    const burstTriggered = hitCount === MAX_COMBO_HITS && this.allPerfectInCurrentCombo;
    const burstDamage = burstTriggered ? COMBO_4_BONUS : 0;

    const baseDamage = input.baseDamage ?? WIND_SLICE_DAMAGE;
    const rhythmMultiplier = getRhythmMultiplier(input.timing.rating);
    const hitDamage = calculateRhythmDamage(baseDamage, rhythmMultiplier);

    const damageEvent: DamageEvent = {
      source: input.source ?? this.sourceId,
      target: input.target,
      baseDamage,
      rhythmMultiplier,
      direction: resolveWindSliceDirection(input.directionInput, input.fallbackDirection),
    };

    return {
      damageEvent,
      hitDamage,
      burstDamage,
      totalDamage: hitDamage + burstDamage,
      burstTriggered,
      comboState: { ...this.comboState },
    };
  }

  attemptParry(input: ParryInput): ParryResult {
    const offsetMs = input.inputTimestamp - input.attackTimestamp;
    const timing = getTimingResult(offsetMs);
    const withinWindow = Math.abs(offsetMs) <= PARRY_WINDOW;
    const unparryable = this.isUnparryableAttack(input.attack);

    if (!withinWindow || unparryable) {
      this.parryState = { consecutiveOnBeat: 0 };

      return {
        success: false,
        timing,
        offsetMs,
        withinWindow,
        unparryable,
        staggerMs: 0,
        rewardTriggered: false,
        burstDamage: 0,
        healAmount: 0,
        consecutiveOnBeat: 0,
      };
    }

    const nextConsecutiveParry = this.parryState.consecutiveOnBeat + 1;
    const rewardTriggered = nextConsecutiveParry >= CONSECUTIVE_PARRY_BONUS_COUNT;
    const healAmount = rewardTriggered ? CONSECUTIVE_PARRY_HEAL : 0;
    const burstDamage = rewardTriggered ? COMBO_4_BONUS : 0;

    if (healAmount > 0) {
      this.heal(healAmount);
    }

    this.parryState = {
      consecutiveOnBeat: rewardTriggered ? 0 : nextConsecutiveParry,
    };

    return {
      success: true,
      timing,
      offsetMs,
      withinWindow,
      unparryable,
      staggerMs: PARRY_STAGGER,
      rewardTriggered,
      burstDamage,
      healAmount,
      consecutiveOnBeat: this.parryState.consecutiveOnBeat,
    };
  }

  takeDamage(input: DamageIntakeInput): DamageIntakeResult {
    const healthBefore = this.health;
    const damage = Math.max(0, input.damage);
    const knockback = calculateKnockback(input.direction, input.knockbackForce ?? damage);

    if (damage <= 0) {
      return {
        applied: false,
        reason: 'noDamage',
        damageApplied: 0,
        healthBefore,
        healthAfter: this.health,
        isDead: this.health <= 0,
        knockback,
        iframeState: this.iframeManager.getState(input.timestamp),
      };
    }

    if (this.iframeManager.isActive(input.timestamp)) {
      return {
        applied: false,
        reason: 'iframe',
        damageApplied: 0,
        healthBefore,
        healthAfter: this.health,
        isDead: this.health <= 0,
        knockback,
        iframeState: this.iframeManager.getState(input.timestamp),
      };
    }

    this.health = clamp(this.health - damage, 0, this.maxHealth);
    this.iframeManager.grantHitIframes(input.timestamp);

    return {
      applied: true,
      reason: 'applied',
      damageApplied: damage,
      healthBefore,
      healthAfter: this.health,
      isDead: this.health <= 0,
      knockback,
      iframeState: this.iframeManager.getState(input.timestamp),
    };
  }
}

export default CombatEngine;
