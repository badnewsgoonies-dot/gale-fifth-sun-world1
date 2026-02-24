import { describe, expect, it } from 'vitest';
import { InputBuffer, createEmptyActionState } from '../../src/input/index';

function makeFrame(frame: number) {
  const actions = createEmptyActionState();
  const justPressed = createEmptyActionState();

  if (frame % 2 === 0) {
    actions.attack = true;
  }

  if (frame % 3 === 0) {
    justPressed.attack = true;
  }

  return {
    frame,
    timestamp: frame * 16,
    actions,
    justPressed,
  };
}

describe('InputBuffer', () => {
  it('stores only the last 10 frames by default', () => {
    const buffer = new InputBuffer();

    for (let frame = 0; frame < 15; frame += 1) {
      buffer.pushFrame(makeFrame(frame));
    }

    const frames = buffer.getFrames();
    expect(frames).toHaveLength(10);
    expect(frames[0].frame).toBe(5);
    expect(frames[frames.length - 1]?.frame).toBe(14);
  });

  it('returns the latest frame snapshot', () => {
    const buffer = new InputBuffer();
    buffer.pushFrame(makeFrame(1));
    buffer.pushFrame(makeFrame(2));

    const latest = buffer.getLatestFrame();
    expect(latest?.frame).toBe(2);
  });

  it('detects held actions in recent frames', () => {
    const buffer = new InputBuffer();

    buffer.pushFrame(makeFrame(1));
    buffer.pushFrame(makeFrame(2));

    expect(buffer.wasActionPressed('attack')).toBe(true);
  });

  it('limits held-action lookup by withinFrames', () => {
    const buffer = new InputBuffer();

    for (let frame = 0; frame < 10; frame += 1) {
      const data = makeFrame(frame);
      data.actions.attack = frame === 0;
      buffer.pushFrame(data);
    }

    expect(buffer.wasActionPressed('attack', 3)).toBe(false);
    expect(buffer.wasActionPressed('attack', 10)).toBe(true);
  });

  it('finds most recent just-pressed frame with query bounds', () => {
    const buffer = new InputBuffer();

    for (let frame = 0; frame < 10; frame += 1) {
      const data = makeFrame(frame);
      data.justPressed.attack = frame === 4 || frame === 8;
      buffer.pushFrame(data);
    }

    expect(buffer.getMostRecentJustPressedFrame('attack')).toBe(8);
    expect(buffer.getMostRecentJustPressedFrame('attack', { afterFrame: 8 })).toBe(null);
    expect(buffer.getMostRecentJustPressedFrame('attack', { afterFrame: 4 })).toBe(8);
    expect(buffer.getMostRecentJustPressedFrame('attack', { beforeOrAtFrame: 7 })).toBe(4);
  });

  it('returns cloned frame data to avoid outside mutation', () => {
    const buffer = new InputBuffer();
    buffer.pushFrame(makeFrame(2));

    const frames = buffer.getFrames();
    frames[0].actions.attack = false;

    const stored = buffer.getFrames();
    expect(stored[0].actions.attack).toBe(true);
  });
});
