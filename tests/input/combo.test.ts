import { describe, expect, it } from 'vitest';
import { COMBO_MAX_HITS, ComboCounter } from '../../src/input/index';

describe('ComboCounter', () => {
  it('starts at zero hits', () => {
    const combo = new ComboCounter();
    expect(combo.getState()).toEqual({ hitCount: 0, allOnBeat: true });
  });

  it('increments on hit and tracks on-beat streak', () => {
    const combo = new ComboCounter();

    combo.registerHit(0, true);
    combo.registerHit(100, true);

    expect(combo.getState()).toEqual({ hitCount: 2, allOnBeat: true });
  });

  it('marks allOnBeat false after any off-beat hit', () => {
    const combo = new ComboCounter();

    combo.registerHit(0, true);
    combo.registerHit(100, false);

    expect(combo.getState()).toEqual({ hitCount: 2, allOnBeat: false });
  });

  it('resets on miss', () => {
    const combo = new ComboCounter();

    combo.registerHit(0, true);
    combo.registerMiss();

    expect(combo.getState()).toEqual({ hitCount: 0, allOnBeat: true });
  });

  it('resets on timeout', () => {
    const combo = new ComboCounter(200);

    combo.registerHit(0, true);
    combo.update(200);

    expect(combo.getState()).toEqual({ hitCount: 0, allOnBeat: true });
  });

  it('caps hit count at max combo size', () => {
    const combo = new ComboCounter(1000, COMBO_MAX_HITS);

    for (let i = 0; i < 10; i += 1) {
      combo.registerHit(i * 10, true);
    }

    expect(combo.getState().hitCount).toBe(COMBO_MAX_HITS);
  });
});
