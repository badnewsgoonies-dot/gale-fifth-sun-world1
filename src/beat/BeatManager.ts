import { BEAT_BPM_DEFAULT, CLOSE_WINDOW, PERFECT_WINDOW } from '../shared/constants';
import type { BeatEvent, TimingResult } from '../shared/types';

export interface BeatManagerOptions {
  bpm?: number;
  startTime?: number;
  latencyOffsetMs?: number;
  getCurrentTime?: () => number;
}

export interface VisualTimingExport {
  msToNextBeat: number;
  beatProgress: number;
  currentBeatNumber: number;
  measureBeat: 1 | 2 | 3 | 4;
}

export type BeatListener = (event: BeatEvent) => void;

interface TempoSegment {
  startTime: number;
  bpm: number;
  startBeatPosition: number;
}

const FLOAT_EPSILON = 1e-9;
const MS_PER_SECOND = 1000;

const defaultClock = (): number => {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now() / MS_PER_SECOND;
  }

  return Date.now() / MS_PER_SECOND;
};

const assertPositiveFinite = (value: number, label: string): void => {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a finite number greater than 0.`);
  }
};

const assertFinite = (value: number, label: string): void => {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }
};

const normalizeMeasureBeat = (beatIndex: number): 1 | 2 | 3 | 4 => {
  const normalized = ((beatIndex % 4) + 4) % 4;
  return (normalized + 1) as 1 | 2 | 3 | 4;
};

export class BeatManager {
  private readonly getCurrentTimeFn: () => number;

  private readonly listeners = new Set<BeatListener>();

  private readonly tempoSegments: TempoSegment[];

  private latencyOffsetMs: number;

  private lastEmittedBeatIndex: number;

  constructor(options: BeatManagerOptions = {}) {
    const bpm = options.bpm ?? BEAT_BPM_DEFAULT;
    const startTime = options.startTime ?? 0;
    const latencyOffsetMs = options.latencyOffsetMs ?? 0;

    assertPositiveFinite(bpm, 'bpm');
    assertFinite(startTime, 'startTime');
    assertFinite(latencyOffsetMs, 'latencyOffsetMs');

    this.getCurrentTimeFn = options.getCurrentTime ?? defaultClock;
    this.latencyOffsetMs = latencyOffsetMs;
    this.tempoSegments = [
      {
        startTime,
        bpm,
        startBeatPosition: 0,
      },
    ];
    this.lastEmittedBeatIndex = -1;
  }

  subscribe(listener: BeatListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onBeat(listener: BeatListener): () => void {
    return this.subscribe(listener);
  }

  unsubscribe(listener: BeatListener): void {
    this.listeners.delete(listener);
  }

  update(timestamp: number = this.getCurrentTimeFn()): void {
    assertFinite(timestamp, 'timestamp');

    const currentBeatIndex = Math.floor(this.getBeatPosition(timestamp));

    if (currentBeatIndex <= this.lastEmittedBeatIndex) {
      return;
    }

    for (let beatIndex = this.lastEmittedBeatIndex + 1; beatIndex <= currentBeatIndex; beatIndex += 1) {
      const event: BeatEvent = {
        beatNumber: beatIndex + 1,
        measureBeat: normalizeMeasureBeat(beatIndex),
        timestamp: this.getTimeForBeatPosition(beatIndex),
      };

      for (const listener of [...this.listeners]) {
        listener(event);
      }
    }

    this.lastEmittedBeatIndex = currentBeatIndex;
  }

  getTimingAccuracy(timestamp: number): TimingResult {
    assertFinite(timestamp, 'timestamp');

    const adjustedTimestamp = this.applyLatencyOffset(timestamp);
    const beatPosition = this.getBeatPosition(adjustedTimestamp);
    const nearestBeatPosition = Math.round(beatPosition);
    const nearestBeatTimestamp = this.getTimeForBeatPosition(nearestBeatPosition);
    const offsetMs = (adjustedTimestamp - nearestBeatTimestamp) * MS_PER_SECOND;
    const absoluteOffsetMs = Math.abs(offsetMs);

    if (absoluteOffsetMs <= PERFECT_WINDOW) {
      return { rating: 'perfect', offsetMs };
    }

    if (absoluteOffsetMs <= CLOSE_WINDOW) {
      return { rating: 'close', offsetMs };
    }

    return { rating: 'miss', offsetMs };
  }

  getCurrentBeat(timestamp: number = this.getCurrentTimeFn()): number {
    assertFinite(timestamp, 'timestamp');
    return Math.floor(this.getBeatPosition(timestamp)) + 1;
  }

  getCurrentMeasureBeat(timestamp: number = this.getCurrentTimeFn()): 1 | 2 | 3 | 4 {
    assertFinite(timestamp, 'timestamp');
    return normalizeMeasureBeat(Math.floor(this.getBeatPosition(timestamp)));
  }

  setBpm(bpm: number, effectiveTimestamp: number = this.getCurrentTimeFn()): void {
    assertPositiveFinite(bpm, 'bpm');
    assertFinite(effectiveTimestamp, 'effectiveTimestamp');

    const lastSegment = this.tempoSegments[this.tempoSegments.length - 1];
    if (effectiveTimestamp + FLOAT_EPSILON < lastSegment.startTime) {
      throw new Error('effectiveTimestamp cannot be earlier than the latest BPM change.');
    }

    const beatPosition = this.getBeatPosition(effectiveTimestamp);
    const currentBpm = this.getBpm(effectiveTimestamp);
    if (Math.abs(currentBpm - bpm) <= FLOAT_EPSILON) {
      return;
    }

    if (Math.abs(effectiveTimestamp - lastSegment.startTime) <= FLOAT_EPSILON) {
      lastSegment.bpm = bpm;
      lastSegment.startBeatPosition = beatPosition;
      return;
    }

    this.tempoSegments.push({
      startTime: effectiveTimestamp,
      bpm,
      startBeatPosition: beatPosition,
    });
  }

  getBpm(timestamp: number = this.getCurrentTimeFn()): number {
    assertFinite(timestamp, 'timestamp');
    return this.getSegmentByTime(timestamp).bpm;
  }

  setLatencyOffsetMs(offsetMs: number): void {
    assertFinite(offsetMs, 'offsetMs');
    this.latencyOffsetMs = offsetMs;
  }

  getLatencyOffsetMs(): number {
    return this.latencyOffsetMs;
  }

  getVisualTiming(timestamp: number = this.getCurrentTimeFn()): VisualTimingExport {
    assertFinite(timestamp, 'timestamp');

    const adjustedTimestamp = this.applyLatencyOffset(timestamp);
    const beatPosition = this.getBeatPosition(adjustedTimestamp);
    const roundedBeatPosition = Math.round(beatPosition);
    const isExactlyOnBeat = Math.abs(beatPosition - roundedBeatPosition) <= FLOAT_EPSILON;
    const nextBeatPosition = isExactlyOnBeat ? roundedBeatPosition : Math.floor(beatPosition) + 1;
    const nextBeatTimestamp = this.getTimeForBeatPosition(nextBeatPosition);
    const msToNextBeat = Math.max(0, (nextBeatTimestamp - adjustedTimestamp) * MS_PER_SECOND);
    const rawProgress = beatPosition - Math.floor(beatPosition);
    const beatProgress = rawProgress < 0 ? rawProgress + 1 : rawProgress;

    return {
      msToNextBeat,
      beatProgress,
      currentBeatNumber: Math.floor(beatPosition) + 1,
      measureBeat: normalizeMeasureBeat(Math.floor(beatPosition)),
    };
  }

  exportVisualTiming(timestamp: number = this.getCurrentTimeFn()): VisualTimingExport {
    return this.getVisualTiming(timestamp);
  }

  private applyLatencyOffset(timestamp: number): number {
    return timestamp + this.latencyOffsetMs / MS_PER_SECOND;
  }

  private getBeatPosition(timestamp: number): number {
    const segment = this.getSegmentByTime(timestamp);
    return segment.startBeatPosition + (timestamp - segment.startTime) / this.getBeatDurationSeconds(segment.bpm);
  }

  private getTimeForBeatPosition(beatPosition: number): number {
    const segment = this.getSegmentByBeatPosition(beatPosition);
    return segment.startTime + (beatPosition - segment.startBeatPosition) * this.getBeatDurationSeconds(segment.bpm);
  }

  private getBeatDurationSeconds(bpm: number): number {
    return 60 / bpm;
  }

  private getSegmentByTime(timestamp: number): TempoSegment {
    for (let index = this.tempoSegments.length - 1; index >= 0; index -= 1) {
      const segment = this.tempoSegments[index];
      if (timestamp + FLOAT_EPSILON >= segment.startTime) {
        return segment;
      }
    }

    return this.tempoSegments[0];
  }

  private getSegmentByBeatPosition(beatPosition: number): TempoSegment {
    for (let index = this.tempoSegments.length - 1; index >= 0; index -= 1) {
      const segment = this.tempoSegments[index];
      if (beatPosition + FLOAT_EPSILON >= segment.startBeatPosition) {
        return segment;
      }
    }

    return this.tempoSegments[0];
  }
}

export default BeatManager;
