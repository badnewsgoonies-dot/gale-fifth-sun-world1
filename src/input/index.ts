import type { AbilityId, ComboState, PlayerState } from '../shared/types';
import {
  cloneActionState,
  createEmptyActionState,
  getJustPressedActions,
  KeyboardInputMapper,
  type ActionState,
  type KeyBindings,
  type KeyInput,
} from './actions';
import { InputBuffer, type BufferedInputFrame } from './buffer';
import { ComboCounter, DEFAULT_COMBO_TIMEOUT_MS } from './combo';
import { DEFAULT_STATE_DURATIONS, PlayerStateMachine } from './stateMachine';

export * from './actions';
export * from './buffer';
export * from './combo';
export * from './stateMachine';

export type AttackOutcome = 'hit' | 'miss';

export interface InputStateManagerConfig {
  inputBufferFrames?: number;
  comboTimeoutMs?: number;
  keyBindings?: Partial<KeyBindings>;
  initialState?: PlayerState;
  stateDurations?: Partial<Record<PlayerState, number>>;
}

export interface InputStateUpdate {
  now: number;
  grounded: boolean;
  touchingWall: boolean;
  verticalVelocity: number;
  abilities?: readonly AbilityId[];
  tookHit?: boolean;
  dead?: boolean;
  attackOutcome?: AttackOutcome;
  attackOnBeat?: boolean;
}

export interface InputStateSnapshot {
  frame: number;
  state: PlayerState;
  stateElapsedMs: number;
  actions: ActionState;
  justPressed: ActionState;
  combo: ComboState;
  bufferedFrames: BufferedInputFrame[];
}

export class InputStateManager {
  public readonly keyboard: KeyboardInputMapper;
  public readonly buffer: InputBuffer;
  public readonly combo: ComboCounter;
  public readonly stateMachine: PlayerStateMachine;

  private frame = 0;
  private previousActions = createEmptyActionState();

  constructor(config: InputStateManagerConfig = {}) {
    this.keyboard = new KeyboardInputMapper(config.keyBindings);
    this.buffer = new InputBuffer(config.inputBufferFrames ?? 10);
    this.combo = new ComboCounter(config.comboTimeoutMs ?? DEFAULT_COMBO_TIMEOUT_MS);
    this.stateMachine = new PlayerStateMachine(
      config.initialState ?? 'idle',
      0,
      -1,
      config.stateDurations ?? DEFAULT_STATE_DURATIONS,
    );
  }

  public setKeyState(input: string | KeyInput, pressed: boolean): void {
    this.keyboard.setKeyState(input, pressed);
  }

  public applyKeyboardEvent(event: KeyInput & { type: 'keydown' | 'keyup' }): void {
    this.keyboard.applyKeyboardEvent(event);
  }

  public reportAttackResult(outcome: AttackOutcome, now: number, onBeat: boolean = false): ComboState {
    if (outcome === 'hit') {
      return this.combo.registerHit(now, onBeat);
    }

    return this.combo.registerMiss();
  }

  public update(input: InputStateUpdate): InputStateSnapshot {
    const actions = this.keyboard.getActionState();
    const justPressed = getJustPressedActions(this.previousActions, actions);

    this.buffer.pushFrame({
      frame: this.frame,
      timestamp: input.now,
      actions,
      justPressed,
    });

    const state = this.stateMachine.update({
      now: input.now,
      frame: this.frame,
      actions,
      inputBuffer: this.buffer,
      abilities: input.abilities ?? [],
      grounded: input.grounded,
      touchingWall: input.touchingWall,
      verticalVelocity: input.verticalVelocity,
      tookHit: input.tookHit,
      dead: input.dead,
    });

    this.combo.update(input.now);
    if (input.attackOutcome !== undefined) {
      this.reportAttackResult(input.attackOutcome, input.now, input.attackOnBeat ?? false);
    }

    const snapshot: InputStateSnapshot = {
      frame: this.frame,
      state,
      stateElapsedMs: this.stateMachine.getStateElapsedMs(input.now),
      actions: cloneActionState(actions),
      justPressed: cloneActionState(justPressed),
      combo: this.combo.getState(),
      bufferedFrames: this.buffer.getFrames(),
    };

    this.previousActions = cloneActionState(actions);
    this.frame += 1;

    return snapshot;
  }

  public getCurrentState(): PlayerState {
    return this.stateMachine.getState();
  }

  public getComboState(): ComboState {
    return this.combo.getState();
  }

  public clearInputs(): void {
    this.keyboard.clear();
  }

  public reset(now: number = 0): void {
    this.frame = 0;
    this.previousActions = createEmptyActionState();
    this.keyboard.clear();
    this.buffer.clear();
    this.combo.reset();
    this.stateMachine.reset(now, -1);
  }
}

export default InputStateManager;
