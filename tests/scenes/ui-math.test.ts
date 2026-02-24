import { describe, expect, it } from 'vitest';
import {
  clamp01,
  colorForMeasureBeat,
  computeBeatPulseAlpha,
  computeBeatPulseScale,
  computeHealthFillWidth,
  computeHealthRatio,
  computeHealthTint,
} from '../../src/ui/math';

describe('ui math helpers', () => {
  it('clamp01 clamps values below zero', () => {
    expect(clamp01(-0.3)).toBe(0);
  });

  it('clamp01 clamps values above one', () => {
    expect(clamp01(2.4)).toBe(1);
  });

  it('clamp01 preserves values in range', () => {
    expect(clamp01(0.4)).toBe(0.4);
  });

  it('computeHealthRatio returns normalized ratio', () => {
    expect(computeHealthRatio(50, 100)).toBe(0.5);
  });

  it('computeHealthRatio clamps overflow health', () => {
    expect(computeHealthRatio(250, 100)).toBe(1);
  });

  it('computeHealthRatio returns 0 when max health is invalid', () => {
    expect(computeHealthRatio(50, 0)).toBe(0);
  });

  it('computeHealthRatio returns 0 for non-finite health', () => {
    expect(computeHealthRatio(Number.NaN, 100)).toBe(0);
  });

  it('computeHealthFillWidth scales a full width by ratio', () => {
    expect(computeHealthFillWidth(0.5, 154)).toBe(77);
  });

  it('computeHealthFillWidth returns zero for invalid width', () => {
    expect(computeHealthFillWidth(0.5, 0)).toBe(0);
  });

  it('computeHealthTint uses critical color when low', () => {
    expect(computeHealthTint(0.2)).toBe(0xe45454);
  });

  it('computeHealthTint uses warning color at mid health', () => {
    expect(computeHealthTint(0.4)).toBe(0xf2b955);
  });

  it('computeHealthTint uses healthy color when high', () => {
    expect(computeHealthTint(0.8)).toBe(0x53d87f);
  });

  it('computeBeatPulseScale is strongest at beat start', () => {
    expect(computeBeatPulseScale(0)).toBeGreaterThan(computeBeatPulseScale(0.5));
    expect(computeBeatPulseScale(0.5)).toBeGreaterThan(computeBeatPulseScale(1));
  });

  it('computeBeatPulseAlpha returns 1 on beat', () => {
    expect(computeBeatPulseAlpha(0, 500)).toBe(1);
  });

  it('computeBeatPulseAlpha softens when far from beat', () => {
    expect(computeBeatPulseAlpha(500, 500)).toBe(0.5);
  });

  it('computeBeatPulseAlpha falls back to full visibility with invalid beat duration', () => {
    expect(computeBeatPulseAlpha(120, 0)).toBe(1);
  });

  it('colorForMeasureBeat emphasizes beat 1', () => {
    expect(colorForMeasureBeat(1)).toBe(0xf3d56e);
  });

  it('colorForMeasureBeat emphasizes beat 3 with alternate tone', () => {
    expect(colorForMeasureBeat(3)).toBe(0x76ece0);
  });

  it('colorForMeasureBeat uses default pulse color for beats 2 and 4', () => {
    expect(colorForMeasureBeat(2)).toBe(0x65d6c8);
    expect(colorForMeasureBeat(4)).toBe(0x65d6c8);
  });
});
