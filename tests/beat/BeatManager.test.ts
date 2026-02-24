import { describe, expect, it } from 'vitest';
import { BeatManager } from '../../src/beat';
import { BEAT_BPM_DEFAULT, CLOSE_WINDOW, PERFECT_WINDOW } from '../../src/shared/constants';
import type { BeatEvent } from '../../src/shared/types';

describe('BeatManager', () => {
  it('uses the shared default BPM', () => {
    const manager = new BeatManager();

    expect(manager.getBpm(0)).toBe(BEAT_BPM_DEFAULT);
  });

  it('supports custom constructor options', () => {
    const manager = new BeatManager({ bpm: 90, startTime: 10, latencyOffsetMs: 24 });

    expect(manager.getBpm(10)).toBe(90);
    expect(manager.getCurrentBeat(10)).toBe(1);
    expect(manager.getLatencyOffsetMs()).toBe(24);
  });

  it('throws for invalid constructor BPM', () => {
    expect(() => new BeatManager({ bpm: 0 })).toThrowError(/bpm/i);
  });

  it('returns perfect timing on an exact beat', () => {
    const manager = new BeatManager({ bpm: 120 });
    const result = manager.getTimingAccuracy(1);

    expect(result.rating).toBe('perfect');
    expect(result.offsetMs).toBeCloseTo(0, 10);
  });

  it('returns close timing inside the close window but outside perfect', () => {
    const manager = new BeatManager({ bpm: 120 });
    const lateByMs = PERFECT_WINDOW + 10;
    const result = manager.getTimingAccuracy(1 + lateByMs / 1000);

    expect(result.rating).toBe('close');
    expect(result.offsetMs).toBeCloseTo(lateByMs, 8);
  });

  it('returns miss timing outside the close window', () => {
    const manager = new BeatManager({ bpm: 120 });
    const lateByMs = CLOSE_WINDOW + 10;
    const result = manager.getTimingAccuracy(1 + lateByMs / 1000);

    expect(result.rating).toBe('miss');
    expect(result.offsetMs).toBeCloseTo(lateByMs, 8);
  });

  it('returns a negative offset for early input', () => {
    const manager = new BeatManager({ bpm: 120 });
    const result = manager.getTimingAccuracy(0.97);

    expect(result.offsetMs).toBeLessThan(0);
  });

  it('returns a positive offset for late input', () => {
    const manager = new BeatManager({ bpm: 120 });
    const result = manager.getTimingAccuracy(1.03);

    expect(result.offsetMs).toBeGreaterThan(0);
  });

  it('applies latency calibration to timing checks', () => {
    const manager = new BeatManager({ bpm: 120, latencyOffsetMs: 50 });
    const result = manager.getTimingAccuracy(0.95);

    expect(result.rating).toBe('perfect');
    expect(result.offsetMs).toBeCloseTo(0, 8);
  });

  it('supports updating latency calibration at runtime', () => {
    const manager = new BeatManager({ bpm: 120 });
    manager.setLatencyOffsetMs(-30);

    expect(manager.getLatencyOffsetMs()).toBe(-30);
  });

  it('emits beat events in order', () => {
    const manager = new BeatManager({ bpm: 60 });
    const beats: BeatEvent[] = [];

    manager.subscribe((event) => beats.push(event));
    manager.update(0);
    manager.update(2.2);

    expect(beats.map((event) => event.beatNumber)).toEqual([1, 2, 3]);
    expect(beats.map((event) => event.timestamp)).toEqual([0, 1, 2]);
  });

  it('stops emitting to an unsubscribed listener', () => {
    const manager = new BeatManager({ bpm: 60 });
    const beats: BeatEvent[] = [];

    const off = manager.subscribe((event) => beats.push(event));
    manager.update(0);
    off();
    manager.update(2);

    expect(beats).toHaveLength(1);
    expect(beats[0].beatNumber).toBe(1);
  });

  it('supports the onBeat alias', () => {
    const manager = new BeatManager({ bpm: 60 });
    const beats: BeatEvent[] = [];

    manager.onBeat((event) => beats.push(event));
    manager.update(1.01);

    expect(beats.map((event) => event.beatNumber)).toEqual([1, 2]);
  });

  it('cycles measure beats in 4/4', () => {
    const manager = new BeatManager({ bpm: 60 });
    const measureBeats: Array<1 | 2 | 3 | 4> = [];

    manager.subscribe((event) => measureBeats.push(event.measureBeat));
    manager.update(4.1);

    expect(measureBeats).toEqual([1, 2, 3, 4, 1]);
  });

  it('does not emit duplicate beat events for repeated timestamps', () => {
    const manager = new BeatManager({ bpm: 60 });
    const beats: BeatEvent[] = [];

    manager.subscribe((event) => beats.push(event));
    manager.update(1.4);
    manager.update(1.49);

    expect(beats.map((event) => event.beatNumber)).toEqual([1, 2]);
  });

  it('tracks current measure beat from timestamp', () => {
    const manager = new BeatManager({ bpm: 120 });

    expect(manager.getCurrentMeasureBeat(1.2)).toBe(3);
  });

  it('changes beat spacing after a BPM transition', () => {
    const manager = new BeatManager({ bpm: 120 });
    manager.setBpm(60, 1);

    const visual = manager.getVisualTiming(1.5);
    expect(visual.msToNextBeat).toBeCloseTo(500, 8);
  });

  it('preserves beat continuity when BPM changes', () => {
    const manager = new BeatManager({ bpm: 120 });
    manager.setBpm(60, 1);

    expect(manager.getCurrentBeat(1)).toBe(3);
    expect(manager.getTimingAccuracy(1).rating).toBe('perfect');
  });

  it('throws if BPM changes are added in the past', () => {
    const manager = new BeatManager({ bpm: 120 });

    manager.setBpm(100, 2);
    expect(() => manager.setBpm(80, 1)).toThrowError(/effectiveTimestamp/i);
  });

  it('ignores BPM changes when the new BPM matches current BPM', () => {
    const manager = new BeatManager({ bpm: 120 });

    manager.setBpm(120, 1);
    expect(manager.getVisualTiming(1.25).msToNextBeat).toBeCloseTo(250, 8);
  });

  it('returns the correct BPM at different timeline points', () => {
    const manager = new BeatManager({ bpm: 120 });

    manager.setBpm(90, 2);
    manager.setBpm(150, 4);

    expect(manager.getBpm(1.9)).toBe(120);
    expect(manager.getBpm(2)).toBe(90);
    expect(manager.getBpm(3.5)).toBe(90);
    expect(manager.getBpm(4)).toBe(150);
  });

  it('exports visual timing for UI beat indicators', () => {
    const manager = new BeatManager({ bpm: 120 });
    const visual = manager.getVisualTiming(1.25);

    expect(visual.msToNextBeat).toBeCloseTo(250, 8);
    expect(visual.beatProgress).toBeCloseTo(0.5, 8);
    expect(visual.currentBeatNumber).toBe(3);
    expect(visual.measureBeat).toBe(3);
  });

  it('returns zero ms-to-next on exact beats', () => {
    const manager = new BeatManager({ bpm: 120 });
    const visual = manager.getVisualTiming(1.5);

    expect(visual.msToNextBeat).toBeCloseTo(0, 8);
    expect(visual.beatProgress).toBeCloseTo(0, 8);
  });

  it('keeps visual timing aligned with latency calibration', () => {
    const manager = new BeatManager({ bpm: 120, latencyOffsetMs: 100 });
    const visual = manager.getVisualTiming(1.25);

    expect(visual.msToNextBeat).toBeCloseTo(150, 8);
  });

  it('supports exportVisualTiming as an alias', () => {
    const manager = new BeatManager({ bpm: 120 });

    expect(manager.exportVisualTiming(1.1)).toEqual(manager.getVisualTiming(1.1));
  });

  it('updates current beat correctly across a BPM change', () => {
    const manager = new BeatManager({ bpm: 120 });
    manager.setBpm(60, 1);

    expect(manager.getCurrentBeat(1.9)).toBe(3);
    expect(manager.getCurrentBeat(2.1)).toBe(4);
  });

  it('uses the provided high-precision clock when update is called without a timestamp', () => {
    let now = 0;
    const manager = new BeatManager({
      bpm: 60,
      getCurrentTime: () => now,
    });
    const beats: BeatEvent[] = [];

    manager.subscribe((event) => beats.push(event));
    manager.update();
    now = 1.1;
    manager.update();

    expect(beats.map((event) => event.beatNumber)).toEqual([1, 2]);
  });

  it('supports a non-zero timeline anchor', () => {
    const manager = new BeatManager({ bpm: 120, startTime: 10 });

    expect(manager.getCurrentBeat(10)).toBe(1);
    expect(manager.getTimingAccuracy(10.5).rating).toBe('perfect');
  });
});
