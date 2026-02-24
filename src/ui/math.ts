const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export const clamp01 = (value: number): number => clamp(value, 0, 1);

export const computeHealthRatio = (health: number, maxHealth: number): number => {
  if (!Number.isFinite(maxHealth) || maxHealth <= 0) {
    return 0;
  }

  if (!Number.isFinite(health)) {
    return 0;
  }

  return clamp01(health / maxHealth);
};

export const computeHealthFillWidth = (ratio: number, fullWidth: number): number => {
  if (!Number.isFinite(fullWidth) || fullWidth <= 0) {
    return 0;
  }

  return Math.round(clamp01(ratio) * fullWidth);
};

export const computeHealthTint = (ratio: number): number => {
  const normalized = clamp01(ratio);
  if (normalized <= 0.25) {
    return 0xe45454;
  }

  if (normalized <= 0.5) {
    return 0xf2b955;
  }

  return 0x53d87f;
};

export const computeBeatPulseScale = (
  beatProgress: number,
  minScale = 0.92,
  maxScale = 1.2,
): number => {
  const progress = clamp01(beatProgress);
  const envelope = (1 - progress) ** 2;
  return minScale + (maxScale - minScale) * envelope;
};

export const computeBeatPulseAlpha = (
  msToNextBeat: number,
  beatDurationMs: number,
): number => {
  if (!Number.isFinite(beatDurationMs) || beatDurationMs <= 0) {
    return 1;
  }

  const normalized = clamp01(msToNextBeat / beatDurationMs);
  return 0.5 + 0.5 * (1 - normalized);
};

export const colorForMeasureBeat = (measureBeat: 1 | 2 | 3 | 4): number => {
  if (measureBeat === 1) {
    return 0xf3d56e;
  }

  if (measureBeat === 3) {
    return 0x76ece0;
  }

  return 0x65d6c8;
};
