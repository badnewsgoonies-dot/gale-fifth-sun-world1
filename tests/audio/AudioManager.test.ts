import { describe, expect, it } from 'vitest';
import { AUDIO_SFX_IDS, AudioManager } from '../../src/audio';
import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioContextLike,
  AudioParamLike,
  BiquadFilterNodeLike,
  ConnectableNodeLike,
  GainNodeLike,
  OscillatorNodeLike,
  StereoPannerNodeLike,
} from '../../src/audio';
import type { BeatEvent } from '../../src/shared/types';

interface ParamEvent {
  type: 'set' | 'linear' | 'expo' | 'cancel';
  value: number;
  time: number;
}

class FakeAudioParam implements AudioParamLike {
  public value: number;

  public readonly events: ParamEvent[] = [];

  constructor(initial: number) {
    this.value = initial;
  }

  setValueAtTime(value: number, time: number): void {
    this.value = value;
    this.events.push({ type: 'set', value, time });
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.value = value;
    this.events.push({ type: 'linear', value, time });
  }

  exponentialRampToValueAtTime(value: number, time: number): void {
    this.value = value;
    this.events.push({ type: 'expo', value, time });
  }

  cancelScheduledValues(time: number): void {
    this.events.push({ type: 'cancel', value: this.value, time });
  }
}

class FakeConnectableNode implements ConnectableNodeLike {
  public readonly connections: unknown[] = [];

  connect(destination: unknown): unknown {
    this.connections.push(destination);
    return destination;
  }

  disconnect(): void {
    this.connections.length = 0;
  }
}

class FakeGainNode extends FakeConnectableNode implements GainNodeLike {
  public readonly gain = new FakeAudioParam(1);
}

class FakeOscillatorNode extends FakeConnectableNode implements OscillatorNodeLike {
  public type: OscillatorType | string = 'sine';

  public readonly frequency = new FakeAudioParam(440);

  public readonly detune = new FakeAudioParam(0);

  public readonly started: number[] = [];

  public readonly stopped: number[] = [];

  start(when: number = 0): void {
    this.started.push(when);
  }

  stop(when: number = 0): void {
    this.stopped.push(when);
  }
}

class FakeBiquadFilterNode extends FakeConnectableNode implements BiquadFilterNodeLike {
  public type: BiquadFilterType | string = 'lowpass';

  public readonly frequency = new FakeAudioParam(1200);

  public readonly Q = new FakeAudioParam(1);

  public readonly gain = new FakeAudioParam(1);
}

class FakeStereoPannerNode extends FakeConnectableNode implements StereoPannerNodeLike {
  public readonly pan = new FakeAudioParam(0);
}

class FakeAudioBuffer implements AudioBufferLike {
  private readonly channels: Float32Array[];

  constructor(channelCount: number, length: number) {
    this.channels = Array.from({ length: channelCount }, () => new Float32Array(length));
  }

  getChannelData(channel: number): Float32Array {
    return this.channels[channel];
  }
}

class FakeBufferSourceNode extends FakeConnectableNode implements AudioBufferSourceNodeLike {
  public buffer: AudioBufferLike | null = null;

  public loop = false;

  public readonly playbackRate = new FakeAudioParam(1);

  public readonly started: number[] = [];

  public readonly stopped: number[] = [];

  start(when: number = 0): void {
    this.started.push(when);
  }

  stop(when: number = 0): void {
    this.stopped.push(when);
  }
}

class FakeAudioContext implements AudioContextLike {
  public currentTime = 0;

  public sampleRate = 48_000;

  public destination = new FakeConnectableNode();

  public readonly gains: FakeGainNode[] = [];

  public readonly oscillators: FakeOscillatorNode[] = [];

  public readonly filters: FakeBiquadFilterNode[] = [];

  public readonly panners: FakeStereoPannerNode[] = [];

  public readonly buffers: FakeAudioBuffer[] = [];

  public readonly bufferSources: FakeBufferSourceNode[] = [];

  public resumeCalls = 0;

  createGain(): GainNodeLike {
    const node = new FakeGainNode();
    this.gains.push(node);
    return node;
  }

  createOscillator(): OscillatorNodeLike {
    const node = new FakeOscillatorNode();
    this.oscillators.push(node);
    return node;
  }

  createBiquadFilter(): BiquadFilterNodeLike {
    const node = new FakeBiquadFilterNode();
    this.filters.push(node);
    return node;
  }

  createStereoPanner(): StereoPannerNodeLike {
    const node = new FakeStereoPannerNode();
    this.panners.push(node);
    return node;
  }

  createBuffer(channels: number, length: number, _sampleRate: number): AudioBufferLike {
    const buffer = new FakeAudioBuffer(channels, length);
    this.buffers.push(buffer);
    return buffer;
  }

  createBufferSource(): AudioBufferSourceNodeLike {
    const node = new FakeBufferSourceNode();
    this.bufferSources.push(node);
    return node;
  }

  async resume(): Promise<void> {
    this.resumeCalls += 1;
  }
}

const createDeterministicRandom = (...values: number[]): (() => number) => {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0.5;
    index += 1;
    return value;
  };
};

const createBeat = (measureBeat: 1 | 2 | 3 | 4, beatNumber = measureBeat): BeatEvent => ({
  beatNumber,
  measureBeat,
  timestamp: beatNumber,
});

const countOscStarts = (context: FakeAudioContext): number => context.oscillators.reduce((sum, node) => sum + node.started.length, 0);

const countBufferStarts = (context: FakeAudioContext): number => context.bufferSources.reduce((sum, node) => sum + node.started.length, 0);

const countBufferStops = (context: FakeAudioContext): number => context.bufferSources.reduce((sum, node) => sum + node.stopped.length, 0);

describe('AudioManager', () => {
  it('starts in exploration mode with ambient and percussion layers active', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, random: createDeterministicRandom(0.25) });

    const state = manager.getState();

    expect(state.mode).toBe('exploration');
    expect(state.bpm).toBe(120);
    expect(state.fluteUnlocked).toBe(false);
    expect(state.activeLayers).toContain('percussion');
    expect(state.activeLayers).toContain('ambientWind');
    expect(state.activeLayers).toContain('ambientBirds');
    expect(state.activeLayers).toContain('ambientWaterfall');
  });

  it('starts wind and waterfall ambient loops when enabled', () => {
    const context = new FakeAudioContext();
    new AudioManager({ audioContext: context, random: createDeterministicRandom(0.2) });

    const loopingSources = context.bufferSources.filter((source) => source.loop);
    expect(loopingSources).toHaveLength(2);
    expect(loopingSources.every((source) => source.started.length > 0)).toBe(true);
  });

  it('can start with ambient disabled', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({
      audioContext: context,
      autoStartAmbient: false,
      random: createDeterministicRandom(0.2),
    });

    expect(manager.getState().ambientEnabled).toBe(false);
    expect(context.bufferSources.filter((source) => source.loop)).toHaveLength(0);
  });

  it('disabling ambient stops existing loop sources', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, random: createDeterministicRandom(0.3) });

    manager.setAmbientEnabled(false);

    expect(manager.getState().ambientEnabled).toBe(false);
    expect(countBufferStops(context)).toBeGreaterThanOrEqual(2);
  });

  it('re-enabling ambient starts loop sources again', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, random: createDeterministicRandom(0.4) });

    manager.setAmbientEnabled(false);
    const stopsAfterDisable = countBufferStops(context);

    manager.setAmbientEnabled(true);

    const loopingSources = context.bufferSources.filter((source) => source.loop);
    expect(stopsAfterDisable).toBeGreaterThanOrEqual(2);
    expect(loopingSources.length).toBeGreaterThanOrEqual(4);
  });

  it('update emits ambient bird calls once timer elapses', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, random: createDeterministicRandom(0.1, 0.9) });

    const before = countOscStarts(context);
    context.currentTime = 1.1;
    manager.update();

    expect(countOscStarts(context)).toBeGreaterThan(before);
  });

  it('handleBeat synthesizes base percussion', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false, random: createDeterministicRandom(0.5) });

    const beforeOsc = countOscStarts(context);
    const beforeNoise = countBufferStarts(context);

    manager.handleBeat(createBeat(1));

    expect(countOscStarts(context)).toBeGreaterThan(beforeOsc);
    expect(countBufferStarts(context)).toBeGreaterThan(beforeNoise);
  });

  it('boss phase 1 sets expected bpm and intensity', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    manager.setBossPhase(1);

    const state = manager.getState();
    expect(state.mode).toBe('boss');
    expect(state.bpm).toBe(110);
    expect(state.bossIntensity).toBe('percussion');
  });

  it('boss phase 2 sets expected bpm and intensity', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    manager.setBossPhase(2);

    const state = manager.getState();
    expect(state.mode).toBe('boss');
    expect(state.bpm).toBe(125);
    expect(state.bossIntensity).toBe('bass');
  });

  it('boss phase 3 sets expected bpm and intensity', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    manager.setBossPhase(3);

    const state = manager.getState();
    expect(state.mode).toBe('boss');
    expect(state.bpm).toBe(140);
    expect(state.bossIntensity).toBe('full');
  });

  it('phase 2 boss beat adds bass synthesis compared with phase 1', () => {
    const contextPhase1 = new FakeAudioContext();
    const phase1 = new AudioManager({ audioContext: contextPhase1, autoStartAmbient: false });
    phase1.setBossPhase(1);
    phase1.handleBeat(createBeat(1));

    const contextPhase2 = new FakeAudioContext();
    const phase2 = new AudioManager({ audioContext: contextPhase2, autoStartAmbient: false });
    phase2.setBossPhase(2);
    phase2.handleBeat(createBeat(1));

    expect(countOscStarts(contextPhase2)).toBeGreaterThan(countOscStarts(contextPhase1));
  });

  it('phase 3 boss beat adds full texture compared with phase 2', () => {
    const contextPhase2 = new FakeAudioContext();
    const phase2 = new AudioManager({ audioContext: contextPhase2, autoStartAmbient: false });
    phase2.setBossPhase(2);
    phase2.handleBeat(createBeat(1));

    const contextPhase3 = new FakeAudioContext();
    const phase3 = new AudioManager({ audioContext: contextPhase3, autoStartAmbient: false });
    phase3.setBossPhase(3);
    phase3.handleBeat(createBeat(1));

    expect(countOscStarts(contextPhase3)).toBeGreaterThan(countOscStarts(contextPhase2));
  });

  it('deactivating boss mode returns to exploration bpm', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    manager.setBossPhase(3);
    manager.setBossEncounterActive(false);

    const state = manager.getState();
    expect(state.mode).toBe('exploration');
    expect(state.bpm).toBe(120);
    expect(state.bossPhase).toBeNull();
  });

  it('notifyBossDefeated unlocks flute permanently', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    manager.notifyBossDefeated();
    manager.setBossPhase(3);
    manager.setBossEncounterActive(false);

    const state = manager.getState();
    expect(state.fluteUnlocked).toBe(true);
    expect(state.activeLayers).toContain('flute');
  });

  it('unlocked flute layer adds extra synthesis on beat', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    manager.handleBeat(createBeat(2));
    const withoutFlute = countOscStarts(context);

    manager.notifyBossDefeated();
    manager.handleBeat(createBeat(2));
    const withFlute = countOscStarts(context);

    expect(withFlute - withoutFlute).toBeGreaterThan(0);
  });

  it('playWindSlice chooses deterministic random variation when omitted', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({
      audioContext: context,
      autoStartAmbient: false,
      random: createDeterministicRandom(0.76),
    });

    const result = manager.playWindSlice();

    expect(result).toBe('windSlice4');
  });

  it('playWindSlice uses explicit variation when provided', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    const result = manager.playWindSlice(2);

    expect(result).toBe('windSlice2');
  });

  it('exports at least 18 synthesized SFX identifiers including required categories', () => {
    expect(AUDIO_SFX_IDS.length).toBeGreaterThanOrEqual(18);
    expect(AUDIO_SFX_IDS).toContain('windSlice1');
    expect(AUDIO_SFX_IDS).toContain('windSlice4');
    expect(AUDIO_SFX_IDS).toContain('dash');
    expect(AUDIO_SFX_IDS).toContain('jump');
    expect(AUDIO_SFX_IDS).toContain('land');
    expect(AUDIO_SFX_IDS).toContain('parrySuccess');
    expect(AUDIO_SFX_IDS).toContain('parryFail');
    expect(AUDIO_SFX_IDS).toContain('playerHit');
    expect(AUDIO_SFX_IDS).toContain('petalSpriteHit');
    expect(AUDIO_SFX_IDS).toContain('petalSpriteDeath');
    expect(AUDIO_SFX_IDS).toContain('vineLasherHit');
    expect(AUDIO_SFX_IDS).toContain('vineLasherDeath');
    expect(AUDIO_SFX_IDS).toContain('stoneSentinelHit');
    expect(AUDIO_SFX_IDS).toContain('stoneSentinelDeath');
    expect(AUDIO_SFX_IDS).toContain('hummingbirdHit');
    expect(AUDIO_SFX_IDS).toContain('hummingbirdDeath');
    expect(AUDIO_SFX_IDS).toContain('bossPhaseChange');
    expect(AUDIO_SFX_IDS).toContain('artifactPickup');
    expect(AUDIO_SFX_IDS).toContain('savePointChime');
    expect(AUDIO_SFX_IDS).toContain('perfectBeatChime');
  });

  it('can synthesize each registered SFX id', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    const before = countOscStarts(context) + countBufferStarts(context);

    for (const id of manager.getAvailableSfx()) {
      manager.playSfx(id);
    }

    const after = countOscStarts(context) + countBufferStarts(context);
    expect(after - before).toBeGreaterThanOrEqual(manager.getAvailableSfx().length);
  });

  it('perfectBeatChime schedules oscillator playback', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    const before = countOscStarts(context);
    manager.playSfx('perfectBeatChime');

    expect(countOscStarts(context)).toBeGreaterThan(before);
  });

  it('invokes bpm callback on boss phase changes and reset', () => {
    const context = new FakeAudioContext();
    const bpmEvents: number[] = [];
    const manager = new AudioManager({
      audioContext: context,
      autoStartAmbient: false,
      onBpmChange: (bpm) => bpmEvents.push(bpm),
    });

    manager.setBossPhase(1);
    manager.setBossPhase(2);
    manager.setBossPhase(3);
    manager.setBossEncounterActive(false);

    expect(bpmEvents).toEqual([110, 125, 140, 120]);
  });

  it('resume forwards to the underlying audio context', async () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, autoStartAmbient: false });

    await manager.resume();

    expect(context.resumeCalls).toBe(1);
  });

  it('remains safe when no audio context is available', () => {
    const manager = new AudioManager({ audioContext: null, autoStartAmbient: true });

    expect(() => manager.handleBeat(createBeat(1))).not.toThrow();
    expect(() => manager.playSfx('dash')).not.toThrow();
    manager.notifyBossDefeated();

    expect(manager.getState().fluteUnlocked).toBe(true);
    expect(manager.getSuggestedBpm()).toBe(120);
  });

  it('dispose stops ambient loops and marks ambient disabled', () => {
    const context = new FakeAudioContext();
    const manager = new AudioManager({ audioContext: context, random: createDeterministicRandom(0.2) });

    manager.dispose();

    expect(manager.getState().ambientEnabled).toBe(false);
    expect(countBufferStops(context)).toBeGreaterThanOrEqual(2);
  });
});
