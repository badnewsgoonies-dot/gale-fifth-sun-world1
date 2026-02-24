import type { ComboState } from '../shared/types';

export const COMBO_MAX_HITS = 4;
export const DEFAULT_COMBO_TIMEOUT_MS = 900;

export class ComboCounter {
  private hitCount = 0;
  private allOnBeat = true;
  private lastHitAt: number | null = null;

  constructor(
    private readonly timeoutMs: number = DEFAULT_COMBO_TIMEOUT_MS,
    private readonly maxHits: number = COMBO_MAX_HITS,
  ) {}

  public update(now: number): ComboState {
    this.applyTimeout(now);
    return this.getState();
  }

  public registerHit(now: number, onBeat: boolean): ComboState {
    this.applyTimeout(now);

    this.hitCount = Math.min(this.hitCount + 1, this.maxHits);
    this.lastHitAt = now;

    if (this.hitCount === 1) {
      this.allOnBeat = onBeat;
    } else {
      this.allOnBeat = this.allOnBeat && onBeat;
    }

    return this.getState();
  }

  public registerMiss(): ComboState {
    this.reset();
    return this.getState();
  }

  public reset(): void {
    this.hitCount = 0;
    this.allOnBeat = true;
    this.lastHitAt = null;
  }

  public getState(): ComboState {
    return {
      hitCount: this.hitCount,
      allOnBeat: this.allOnBeat,
    };
  }

  private applyTimeout(now: number): void {
    if (this.lastHitAt === null) {
      return;
    }

    if (now - this.lastHitAt >= this.timeoutMs) {
      this.reset();
    }
  }
}
