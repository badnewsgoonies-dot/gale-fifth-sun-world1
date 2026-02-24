import { describe, expect, it } from 'vitest';
import {
  KeyboardInputMapper,
  createEmptyActionState,
  getJustPressedActions,
  normalizeKeyToken,
} from '../../src/input/index';

describe('KeyboardInputMapper', () => {
  it('maps WASD keys to directional actions', () => {
    const mapper = new KeyboardInputMapper();

    mapper.setKeyState('a', true);
    mapper.setKeyState('d', true);
    mapper.setKeyState('w', true);
    mapper.setKeyState('s', true);

    const state = mapper.getActionState();
    expect(state.moveLeft).toBe(true);
    expect(state.moveRight).toBe(true);
    expect(state.moveUp).toBe(true);
    expect(state.moveDown).toBe(true);
  });

  it('maps arrow keys to directional actions', () => {
    const mapper = new KeyboardInputMapper();

    mapper.setKeyState({ key: 'ArrowLeft' }, true);
    mapper.setKeyState({ key: 'ArrowRight' }, true);
    mapper.setKeyState({ key: 'ArrowUp' }, true);
    mapper.setKeyState({ key: 'ArrowDown' }, true);

    const state = mapper.getActionState();
    expect(state.moveLeft).toBe(true);
    expect(state.moveRight).toBe(true);
    expect(state.moveUp).toBe(true);
    expect(state.moveDown).toBe(true);
  });

  it('maps jump on W and space keys', () => {
    const mapper = new KeyboardInputMapper();

    mapper.setKeyState('w', true);
    expect(mapper.getActionState().jump).toBe(true);

    mapper.clear();
    mapper.setKeyState(' ', true);
    expect(mapper.getActionState().jump).toBe(true);
  });

  it('maps attack keys including key code aliases', () => {
    const mapper = new KeyboardInputMapper();

    mapper.setKeyState('j', true);
    expect(mapper.getActionState().attack).toBe(true);

    mapper.clear();
    mapper.setKeyState({ code: 'KeyZ' }, true);
    expect(mapper.getActionState().attack).toBe(true);
  });

  it('maps parry keys', () => {
    const mapper = new KeyboardInputMapper();

    mapper.setKeyState('k', true);
    expect(mapper.getActionState().parry).toBe(true);

    mapper.clear();
    mapper.setKeyState({ key: 'x' }, true);
    expect(mapper.getActionState().parry).toBe(true);
  });

  it('maps dash keys including shift', () => {
    const mapper = new KeyboardInputMapper();

    mapper.setKeyState('l', true);
    expect(mapper.getActionState().dash).toBe(true);

    mapper.clear();
    mapper.setKeyState({ code: 'ShiftLeft' }, true);
    expect(mapper.getActionState().dash).toBe(true);
  });

  it('supports keyup via applyKeyboardEvent', () => {
    const mapper = new KeyboardInputMapper();

    mapper.applyKeyboardEvent({ key: 'a', type: 'keydown' });
    expect(mapper.getActionState().moveLeft).toBe(true);

    mapper.applyKeyboardEvent({ key: 'a', type: 'keyup' });
    expect(mapper.getActionState().moveLeft).toBe(false);
  });

  it('calculates just-pressed actions from snapshots', () => {
    const previous = createEmptyActionState();
    const current = createEmptyActionState();
    current.attack = true;
    current.moveLeft = true;

    const justPressed = getJustPressedActions(previous, current);
    expect(justPressed.attack).toBe(true);
    expect(justPressed.moveLeft).toBe(true);
    expect(justPressed.moveRight).toBe(false);
  });

  it('normalizes space token variants to space', () => {
    expect(normalizeKeyToken(' ')).toBe('space');
    expect(normalizeKeyToken('Space')).toBe('space');
    expect(normalizeKeyToken('Spacebar')).toBe('space');
  });
});
