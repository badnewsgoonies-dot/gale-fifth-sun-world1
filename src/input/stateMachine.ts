import { DASH_DURATION, HIT_MERCY_IFRAME, PARRY_WINDOW } from '../shared/constants';
import type { AbilityId, PlayerState } from '../shared/types';
import type { ActionState, InputAction } from './actions';
import type { InputBuffer } from './buffer';

const INPUT_BUFFER_WINDOW_FRAMES = 10;
const ATTACK_SEQUENCE: readonly PlayerState[] = ['attacking1', 'attacking2', 'attacking3', 'attacking4'];

export interface PlayerStateMachineUpdate {
  now: number;
  frame: number;
  actions: ActionState;
  inputBuffer: InputBuffer;
  abilities: readonly AbilityId[];
  grounded: boolean;
  touchingWall: boolean;
  verticalVelocity: number;
  tookHit?: boolean;
  dead?: boolean;
}

export const DEFAULT_STATE_DURATIONS: Readonly<Partial<Record<PlayerState, number>>> = {
  dashing: DASH_DURATION,
  attacking1: 120,
  attacking2: 120,
  attacking3: 120,
  attacking4: 140,
  parrying: PARRY_WINDOW,
  hurt: HIT_MERCY_IFRAME,
};

export const PLAYER_STATE_TRANSITIONS: Readonly<Record<PlayerState, readonly PlayerState[]>> = {
  idle: ['running', 'jumping', 'falling', 'crouching', 'attacking1', 'heavyCharging', 'parrying', 'dashing', 'hurt', 'dead'],
  running: ['idle', 'jumping', 'falling', 'crouching', 'attacking1', 'heavyCharging', 'parrying', 'dashing', 'hurt', 'dead'],
  jumping: ['falling', 'wallSliding', 'dashing', 'attacking1', 'parrying', 'hurt', 'dead'],
  falling: ['idle', 'running', 'crouching', 'wallSliding', 'dashing', 'attacking1', 'parrying', 'hurt', 'dead'],
  wallSliding: ['wallJumping', 'falling', 'idle', 'running', 'crouching', 'dashing', 'attacking1', 'parrying', 'hurt', 'dead'],
  wallJumping: ['jumping', 'falling', 'wallSliding', 'dashing', 'attacking1', 'parrying', 'hurt', 'dead'],
  dashing: ['idle', 'running', 'jumping', 'falling', 'wallSliding', 'crouching', 'hurt', 'dead'],
  crouching: ['idle', 'running', 'jumping', 'falling', 'attacking1', 'heavyCharging', 'parrying', 'dashing', 'hurt', 'dead'],
  attacking1: ['attacking2', 'idle', 'running', 'jumping', 'falling', 'wallSliding', 'crouching', 'hurt', 'dead'],
  attacking2: ['attacking3', 'idle', 'running', 'jumping', 'falling', 'wallSliding', 'crouching', 'hurt', 'dead'],
  attacking3: ['attacking4', 'idle', 'running', 'jumping', 'falling', 'wallSliding', 'crouching', 'hurt', 'dead'],
  attacking4: ['idle', 'running', 'jumping', 'falling', 'wallSliding', 'crouching', 'hurt', 'dead'],
  heavyCharging: ['attacking1', 'idle', 'running', 'jumping', 'falling', 'crouching', 'hurt', 'dead'],
  parrying: ['idle', 'running', 'jumping', 'falling', 'wallSliding', 'crouching', 'hurt', 'dead'],
  hurt: ['idle', 'running', 'jumping', 'falling', 'wallSliding', 'crouching', 'dead'],
  dead: ['dead'],
};

export function isAttackState(state: PlayerState): boolean {
  return ATTACK_SEQUENCE.includes(state);
}

function getNextAttackState(state: PlayerState): PlayerState | null {
  const index = ATTACK_SEQUENCE.indexOf(state);
  if (index < 0 || index === ATTACK_SEQUENCE.length - 1) {
    return null;
  }

  return ATTACK_SEQUENCE[index + 1];
}

export class PlayerStateMachine {
  private state: PlayerState;
  private stateEnteredAt: number;
  private stateEnteredFrame: number;
  private readonly durations: Partial<Record<PlayerState, number>>;
  private readonly lastConsumedPressFrame: Partial<Record<InputAction, number>> = {};

  constructor(
    initialState: PlayerState = 'idle',
    initialTimestamp: number = 0,
    initialFrame: number = -1,
    durations: Partial<Record<PlayerState, number>> = {},
  ) {
    this.state = initialState;
    this.stateEnteredAt = initialTimestamp;
    this.stateEnteredFrame = initialFrame;
    this.durations = { ...DEFAULT_STATE_DURATIONS, ...durations };
  }

  public getState(): PlayerState {
    return this.state;
  }

  public getStateEnteredAt(): number {
    return this.stateEnteredAt;
  }

  public getStateEnteredFrame(): number {
    return this.stateEnteredFrame;
  }

  public getStateElapsedMs(now: number): number {
    return now - this.stateEnteredAt;
  }

  public getStateDuration(state: PlayerState = this.state): number | null {
    const duration = this.durations[state];
    return duration === undefined ? null : duration;
  }

  public canTransition(nextState: PlayerState, input: PlayerStateMachineUpdate): boolean {
    if (nextState === this.state) {
      return true;
    }

    if (this.state === 'dead') {
      return nextState === 'dead';
    }

    if (this.isStateLocked(input.now) && nextState !== 'dead') {
      return false;
    }

    const allowed = PLAYER_STATE_TRANSITIONS[this.state];
    if (!allowed.includes(nextState)) {
      return false;
    }

    if (nextState === 'dashing' && !input.abilities.includes('dash')) {
      return false;
    }

    return true;
  }

  public forceState(state: PlayerState, now: number, frame: number): void {
    this.enterState(state, now, frame);
  }

  public reset(now: number = 0, frame: number = -1): void {
    this.enterState('idle', now, frame);
    for (const key of Object.keys(this.lastConsumedPressFrame) as InputAction[]) {
      delete this.lastConsumedPressFrame[key];
    }
  }

  public update(input: PlayerStateMachineUpdate): PlayerState {
    if (this.state === 'dead') {
      return this.state;
    }

    if (input.dead) {
      this.enterState('dead', input.now, input.frame);
      return this.state;
    }

    if (this.isStateLocked(input.now)) {
      return this.state;
    }

    if (input.tookHit && this.tryTransition('hurt', input)) {
      return this.state;
    }

    if (isAttackState(this.state)) {
      const nextAttackState = getNextAttackState(this.state);
      if (nextAttackState !== null) {
        const chained = this.tryBufferedTransition('attack', nextAttackState, input, this.stateEnteredFrame);
        if (chained) {
          return this.state;
        }
      }

      this.transitionToMovementState(input);
      return this.state;
    }

    if (this.state === 'dashing' || this.state === 'parrying' || this.state === 'hurt') {
      this.transitionToMovementState(input);
      return this.state;
    }

    if (this.state === 'heavyCharging') {
      if (input.actions.heavyAttack) {
        return this.state;
      }

      if (this.tryTransition('attacking1', input)) {
        return this.state;
      }

      this.transitionToMovementState(input);
      return this.state;
    }

    if (this.tryBufferedTransition('dash', 'dashing', input, this.stateEnteredFrame)) {
      return this.state;
    }

    if (this.tryBufferedTransition('parry', 'parrying', input, this.stateEnteredFrame)) {
      return this.state;
    }

    if (this.tryBufferedTransition('attack', 'attacking1', input, this.stateEnteredFrame)) {
      return this.state;
    }

    if (input.actions.heavyAttack && this.tryTransition('heavyCharging', input)) {
      return this.state;
    }

    if (this.state === 'wallSliding' && this.tryBufferedTransition('jump', 'wallJumping', input, this.stateEnteredFrame)) {
      return this.state;
    }

    if (input.grounded && this.tryBufferedTransition('jump', 'jumping', input, this.stateEnteredFrame)) {
      return this.state;
    }

    this.transitionToMovementState(input);
    return this.state;
  }

  private transitionToMovementState(input: PlayerStateMachineUpdate): void {
    const movementState = this.resolveMovementState(input);
    this.tryTransition(movementState, input);
  }

  private resolveMovementState(input: PlayerStateMachineUpdate): PlayerState {
    if (!input.grounded) {
      if (input.touchingWall && input.verticalVelocity > 0) {
        return 'wallSliding';
      }

      if (input.verticalVelocity < 0) {
        return 'jumping';
      }

      return 'falling';
    }

    if (input.actions.moveDown) {
      return 'crouching';
    }

    const movingHorizontally = input.actions.moveLeft !== input.actions.moveRight;
    return movingHorizontally ? 'running' : 'idle';
  }

  private tryTransition(nextState: PlayerState, input: PlayerStateMachineUpdate): boolean {
    if (nextState === this.state) {
      return true;
    }

    if (!this.canTransition(nextState, input)) {
      return false;
    }

    this.enterState(nextState, input.now, input.frame);
    return true;
  }

  private tryBufferedTransition(
    action: InputAction,
    nextState: PlayerState,
    input: PlayerStateMachineUpdate,
    afterFrame: number,
  ): boolean {
    const pressFrame = this.findBufferedPressFrame(action, input, afterFrame);
    if (pressFrame === null) {
      return false;
    }

    if (!this.canTransition(nextState, input)) {
      return false;
    }

    this.lastConsumedPressFrame[action] = pressFrame;
    this.enterState(nextState, input.now, input.frame);
    return true;
  }

  private findBufferedPressFrame(
    action: InputAction,
    input: PlayerStateMachineUpdate,
    afterFrame: number,
  ): number | null {
    const lastConsumed = this.lastConsumedPressFrame[action] ?? Number.NEGATIVE_INFINITY;
    const threshold = Math.max(afterFrame, lastConsumed);

    return input.inputBuffer.getMostRecentJustPressedFrame(action, {
      afterFrame: threshold,
      beforeOrAtFrame: input.frame,
      withinFrames: INPUT_BUFFER_WINDOW_FRAMES,
    });
  }

  private isStateLocked(now: number): boolean {
    const duration = this.durations[this.state];
    if (duration === undefined) {
      return false;
    }

    return now - this.stateEnteredAt < duration;
  }

  private enterState(nextState: PlayerState, now: number, frame: number): void {
    this.state = nextState;
    this.stateEnteredAt = now;
    this.stateEnteredFrame = frame;
  }
}
