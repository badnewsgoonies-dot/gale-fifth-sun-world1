import { describe, expect, it } from 'vitest';
import { DASH_DURATION, HIT_MERCY_IFRAME, PARRY_WINDOW } from '../../src/shared/constants';
import {
  InputBuffer,
  InputStateManager,
  PLAYER_STATE_TRANSITIONS,
  PlayerStateMachine,
  createEmptyActionState,
  type PlayerStateMachineUpdate,
} from '../../src/input/index';
import type { PlayerState } from '../../src/shared/types';

const ALL_STATES: readonly PlayerState[] = [
  'idle',
  'running',
  'jumping',
  'falling',
  'wallSliding',
  'wallJumping',
  'dashing',
  'crouching',
  'attacking1',
  'attacking2',
  'attacking3',
  'attacking4',
  'heavyCharging',
  'parrying',
  'hurt',
  'dead',
];

function makeActions(overrides: Partial<ReturnType<typeof createEmptyActionState>> = {}) {
  const actions = createEmptyActionState();
  Object.assign(actions, overrides);
  return actions;
}

function pushFrame(
  buffer: InputBuffer,
  frame: number,
  actionOverrides: Partial<ReturnType<typeof createEmptyActionState>> = {},
  justPressedOverrides: Partial<ReturnType<typeof createEmptyActionState>> = {},
): void {
  buffer.pushFrame({
    frame,
    timestamp: frame * 16,
    actions: makeActions(actionOverrides),
    justPressed: makeActions(justPressedOverrides),
  });
}

function baseUpdate(
  buffer: InputBuffer,
  frame: number,
  now: number,
  overrides: Partial<PlayerStateMachineUpdate> = {},
): PlayerStateMachineUpdate {
  return {
    now,
    frame,
    actions: makeActions(),
    inputBuffer: buffer,
    abilities: [],
    grounded: true,
    touchingWall: false,
    verticalVelocity: 0,
    ...overrides,
  };
}

describe('PlayerStateMachine', () => {
  it('defines transition rules for every player state', () => {
    expect(Object.keys(PLAYER_STATE_TRANSITIONS).sort()).toEqual([...ALL_STATES].sort());
  });

  it('transitions idle -> running from horizontal input', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();

    pushFrame(buffer, 0, { moveRight: true });
    machine.update(baseUpdate(buffer, 0, 0, { actions: makeActions({ moveRight: true }) }));

    expect(machine.getState()).toBe('running');
  });

  it('transitions running -> idle when horizontal input stops', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine('running');

    pushFrame(buffer, 0);
    machine.update(baseUpdate(buffer, 0, 0));

    expect(machine.getState()).toBe('idle');
  });

  it('transitions idle -> jumping using buffered jump input', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();

    pushFrame(buffer, 0, { jump: true }, { jump: true });
    machine.update(baseUpdate(buffer, 0, 0, { actions: makeActions({ jump: true }), grounded: true }));

    expect(machine.getState()).toBe('jumping');
  });

  it('transitions jumping -> falling once upward velocity is gone', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine('jumping');

    pushFrame(buffer, 1);
    machine.update(baseUpdate(buffer, 1, 16, { grounded: false, verticalVelocity: 20 }));

    expect(machine.getState()).toBe('falling');
  });

  it('transitions falling -> wallSliding when touching a wall', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine('falling');

    pushFrame(buffer, 1);
    machine.update(
      baseUpdate(buffer, 1, 16, {
        grounded: false,
        touchingWall: true,
        verticalVelocity: 120,
      }),
    );

    expect(machine.getState()).toBe('wallSliding');
  });

  it('transitions wallSliding -> wallJumping on jump input', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine('wallSliding');

    pushFrame(buffer, 1, { jump: true }, { jump: true });
    machine.update(
      baseUpdate(buffer, 1, 16, {
        grounded: false,
        touchingWall: true,
        verticalVelocity: 120,
        actions: makeActions({ jump: true }),
      }),
    );

    expect(machine.getState()).toBe('wallJumping');
  });

  it('allows jumping -> dashing when dash ability is unlocked', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine('jumping');

    pushFrame(buffer, 1, { dash: true }, { dash: true });
    machine.update(
      baseUpdate(buffer, 1, 16, {
        grounded: false,
        verticalVelocity: -100,
        actions: makeActions({ dash: true }),
        abilities: ['dash'],
      }),
    );

    expect(machine.getState()).toBe('dashing');
  });

  it('blocks dashing when dash ability is missing', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine('jumping');

    pushFrame(buffer, 1, { dash: true }, { dash: true });
    machine.update(
      baseUpdate(buffer, 1, 16, {
        grounded: false,
        verticalVelocity: -100,
        actions: makeActions({ dash: true }),
        abilities: [],
      }),
    );

    expect(machine.getState()).toBe('jumping');
  });

  it('keeps dashing locked until DASH_DURATION and exits exactly on time', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();

    pushFrame(buffer, 0, { dash: true }, { dash: true });
    machine.update(
      baseUpdate(buffer, 0, 0, {
        actions: makeActions({ dash: true }),
        abilities: ['dash'],
      }),
    );
    expect(machine.getState()).toBe('dashing');

    pushFrame(buffer, 1);
    machine.update(
      baseUpdate(buffer, 1, DASH_DURATION - 1, {
        grounded: true,
      }),
    );
    expect(machine.getState()).toBe('dashing');

    pushFrame(buffer, 2);
    machine.update(
      baseUpdate(buffer, 2, DASH_DURATION, {
        grounded: true,
      }),
    );
    expect(machine.getState()).toBe('idle');
  });

  it('holds parry for PARRY_WINDOW and then recovers', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();

    pushFrame(buffer, 0, { parry: true }, { parry: true });
    machine.update(baseUpdate(buffer, 0, 0, { actions: makeActions({ parry: true }) }));
    expect(machine.getState()).toBe('parrying');

    pushFrame(buffer, 1);
    machine.update(baseUpdate(buffer, 1, PARRY_WINDOW - 1));
    expect(machine.getState()).toBe('parrying');

    pushFrame(buffer, 2);
    machine.update(baseUpdate(buffer, 2, PARRY_WINDOW));
    expect(machine.getState()).toBe('idle');
  });

  it('chains attacking1 -> attacking2 using buffered attack input', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();

    pushFrame(buffer, 0, { attack: true }, { attack: true });
    machine.update(baseUpdate(buffer, 0, 0, { actions: makeActions({ attack: true }) }));
    expect(machine.getState()).toBe('attacking1');

    pushFrame(buffer, 1, { attack: true }, { attack: true });
    machine.update(baseUpdate(buffer, 1, 119, { actions: makeActions({ attack: true }) }));
    expect(machine.getState()).toBe('attacking1');

    pushFrame(buffer, 2);
    machine.update(baseUpdate(buffer, 2, 120));
    expect(machine.getState()).toBe('attacking2');
  });

  it('recovers from attacking4 to locomotion state after duration', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine('attacking4');

    pushFrame(buffer, 1, { moveLeft: true });
    machine.update(baseUpdate(buffer, 1, 139, { actions: makeActions({ moveLeft: true }) }));
    expect(machine.getState()).toBe('attacking4');

    pushFrame(buffer, 2, { moveLeft: true });
    machine.update(baseUpdate(buffer, 2, 140, { actions: makeActions({ moveLeft: true }) }));
    expect(machine.getState()).toBe('running');
  });

  it('transitions to hurt and recovers after hurt duration', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();

    pushFrame(buffer, 0);
    machine.update(baseUpdate(buffer, 0, 0, { tookHit: true }));
    expect(machine.getState()).toBe('hurt');

    pushFrame(buffer, 1);
    machine.update(baseUpdate(buffer, 1, HIT_MERCY_IFRAME - 1));
    expect(machine.getState()).toBe('hurt');

    pushFrame(buffer, 2);
    machine.update(baseUpdate(buffer, 2, HIT_MERCY_IFRAME));
    expect(machine.getState()).toBe('idle');
  });

  it('keeps dead as terminal state', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();

    pushFrame(buffer, 0);
    machine.update(baseUpdate(buffer, 0, 0, { dead: true }));
    expect(machine.getState()).toBe('dead');

    pushFrame(buffer, 1, { moveRight: true }, { moveRight: true });
    machine.update(baseUpdate(buffer, 1, 16, { actions: makeActions({ moveRight: true }) }));
    expect(machine.getState()).toBe('dead');
  });

  it('canTransition enforces dash ability gate', () => {
    const buffer = new InputBuffer();
    const machine = new PlayerStateMachine();
    const inputWithoutDash = baseUpdate(buffer, 0, 0, { abilities: [] });
    const inputWithDash = baseUpdate(buffer, 0, 0, { abilities: ['dash'] });

    expect(machine.canTransition('dashing', inputWithoutDash)).toBe(false);
    expect(machine.canTransition('dashing', inputWithDash)).toBe(true);
  });
});

describe('InputStateManager', () => {
  it('tracks frame index and stores buffered snapshots', () => {
    const manager = new InputStateManager();

    manager.setKeyState('a', true);
    const snapshot0 = manager.update({ now: 0, grounded: true, touchingWall: false, verticalVelocity: 0 });
    const snapshot1 = manager.update({ now: 16, grounded: true, touchingWall: false, verticalVelocity: 0 });

    expect(snapshot0.frame).toBe(0);
    expect(snapshot1.frame).toBe(1);
    expect(snapshot1.bufferedFrames.length).toBe(2);
  });

  it('computes justPressed only on edge frames', () => {
    const manager = new InputStateManager();

    manager.setKeyState('j', true);
    const first = manager.update({ now: 0, grounded: true, touchingWall: false, verticalVelocity: 0 });
    const second = manager.update({ now: 16, grounded: true, touchingWall: false, verticalVelocity: 0 });

    expect(first.justPressed.attack).toBe(true);
    expect(second.justPressed.attack).toBe(false);
  });

  it('updates combo state on hit and miss outcomes', () => {
    const manager = new InputStateManager();

    manager.update({ now: 0, grounded: true, touchingWall: false, verticalVelocity: 0, attackOutcome: 'hit', attackOnBeat: true });
    expect(manager.getComboState()).toEqual({ hitCount: 1, allOnBeat: true });

    manager.update({ now: 100, grounded: true, touchingWall: false, verticalVelocity: 0, attackOutcome: 'miss' });
    expect(manager.getComboState()).toEqual({ hitCount: 0, allOnBeat: true });
  });

  it('applies dash ability gating through manager update', () => {
    const manager = new InputStateManager();

    manager.setKeyState('l', true);
    manager.update({ now: 0, grounded: true, touchingWall: false, verticalVelocity: 0, abilities: [] });
    expect(manager.getCurrentState()).toBe('idle');

    const enabled = new InputStateManager();
    enabled.setKeyState('l', true);
    enabled.update({ now: 0, grounded: true, touchingWall: false, verticalVelocity: 0, abilities: ['dash'] });
    expect(enabled.getCurrentState()).toBe('dashing');
  });

  it('supports attack chaining via buffered input in manager flow', () => {
    const manager = new InputStateManager();

    manager.setKeyState('j', true);
    manager.update({ now: 0, grounded: true, touchingWall: false, verticalVelocity: 0 });
    manager.setKeyState('j', false);
    manager.update({ now: 40, grounded: true, touchingWall: false, verticalVelocity: 0 });

    manager.setKeyState('j', true);
    manager.update({ now: 90, grounded: true, touchingWall: false, verticalVelocity: 0 });
    manager.setKeyState('j', false);

    manager.update({ now: 120, grounded: true, touchingWall: false, verticalVelocity: 0 });
    expect(manager.getCurrentState()).toBe('attacking2');
  });

  it('resets combo on timeout in manager flow', () => {
    const manager = new InputStateManager({ comboTimeoutMs: 100 });

    manager.update({ now: 0, grounded: true, touchingWall: false, verticalVelocity: 0, attackOutcome: 'hit', attackOnBeat: true });
    expect(manager.getComboState().hitCount).toBe(1);

    manager.update({ now: 100, grounded: true, touchingWall: false, verticalVelocity: 0 });
    expect(manager.getComboState().hitCount).toBe(0);
  });
});
