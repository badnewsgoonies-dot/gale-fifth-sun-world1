import type { BeatEvent } from '../shared/types';
import { BEAT_BPM_DEFAULT } from '../shared/constants';
import { createLoopingNoise, playNoiseBurst, playToneBurst, type LoopingNoiseHandle } from './synth';
import type {
  AudioContextLike,
  AudioLayer,
  AudioManagerOptions,
  AudioSfxId,
  BossMusicIntensity,
  BossMusicPhase,
  GainNodeLike,
  MusicMode,
  MusicStateSnapshot,
  PlaySfxOptions,
  WindSliceVariation,
} from './types';

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const EXPLORATION_BPM = BEAT_BPM_DEFAULT;

export const BOSS_PHASE_BPM: Record<BossMusicPhase, number> = {
  1: 110,
  2: 125,
  3: 140,
};

const BOSS_INTENSITY_BY_PHASE: Record<BossMusicPhase, BossMusicIntensity> = {
  1: 'percussion',
  2: 'bass',
  3: 'full',
};

export const AUDIO_SFX_IDS: readonly AudioSfxId[] = [
  'windSlice1',
  'windSlice2',
  'windSlice3',
  'windSlice4',
  'dash',
  'jump',
  'land',
  'parrySuccess',
  'parryFail',
  'playerHit',
  'petalSpriteHit',
  'petalSpriteDeath',
  'vineLasherHit',
  'vineLasherDeath',
  'stoneSentinelHit',
  'stoneSentinelDeath',
  'hummingbirdHit',
  'hummingbirdDeath',
  'bossPhaseChange',
  'artifactPickup',
  'savePointChime',
  'perfectBeatChime',
] as const;

const createDefaultAudioContext = (): AudioContextLike | null => {
  const root = globalThis as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };

  const Ctor = root.AudioContext ?? root.webkitAudioContext;
  if (Ctor === undefined) {
    return null;
  }

  return new Ctor();
};

interface AudioBuses {
  master: GainNodeLike;
  music: GainNodeLike;
  ambient: GainNodeLike;
  sfx: GainNodeLike;
}

type SfxSynth = (time: number, options: PlaySfxOptions) => void;
type ToneRecipeOptions = Omit<Parameters<typeof playToneBurst>[2], 'time'>;
type NoiseRecipeOptions = Omit<Parameters<typeof playNoiseBurst>[3], 'time'>;

interface AmbientLoopHandles {
  wind?: LoopingNoiseHandle;
  waterfall?: LoopingNoiseHandle;
}

export class AudioManager {
  private readonly context: AudioContextLike | null;

  private readonly random: () => number;

  private readonly onBpmChange?: (bpm: number) => void;

  private readonly musicBus: GainNodeLike | null;

  private readonly ambientBus: GainNodeLike | null;

  private readonly sfxBus: GainNodeLike | null;

  private readonly sfxSynths: Record<AudioSfxId, SfxSynth>;

  private readonly ambientLoops: AmbientLoopHandles = {};

  private ambientEnabled: boolean;

  private fluteUnlocked = false;

  private mode: MusicMode = 'exploration';

  private bossPhase: BossMusicPhase | null = null;

  private bossIntensity: BossMusicIntensity = 'percussion';

  private bpm = EXPLORATION_BPM;

  private nextBirdCallAt = 0;

  constructor(options: AudioManagerOptions = {}) {
    this.context = options.audioContext === undefined ? createDefaultAudioContext() : options.audioContext;
    this.random = options.random ?? Math.random;
    this.onBpmChange = options.onBpmChange;

    const buses = this.context === null
      ? null
      : this.createBuses({
        masterVolume: options.masterVolume,
        musicVolume: options.musicVolume,
        ambientVolume: options.ambientVolume,
        sfxVolume: options.sfxVolume,
      });

    this.musicBus = buses?.music ?? null;
    this.ambientBus = buses?.ambient ?? null;
    this.sfxBus = buses?.sfx ?? null;

    this.ambientEnabled = options.autoStartAmbient ?? true;
    if (this.ambientEnabled) {
      this.startAmbientLayer();
    }

    this.sfxSynths = this.createSfxSynths();
  }

  public async resume(): Promise<void> {
    if (this.context?.resume !== undefined) {
      await this.context.resume();
    }
  }

  public getAvailableSfx(): readonly AudioSfxId[] {
    return AUDIO_SFX_IDS;
  }

  public getSuggestedBpm(): number {
    return this.bpm;
  }

  public getState(): MusicStateSnapshot {
    const activeLayers: AudioLayer[] = ['percussion'];

    if (this.mode === 'boss' && (this.bossIntensity === 'bass' || this.bossIntensity === 'full')) {
      activeLayers.push('bass');
    }

    if (this.mode === 'boss' && this.bossIntensity === 'full') {
      activeLayers.push('full');
    }

    if (this.ambientEnabled) {
      activeLayers.push('ambientWind', 'ambientBirds', 'ambientWaterfall');
    }

    if (this.fluteUnlocked) {
      activeLayers.push('flute');
    }

    return {
      mode: this.mode,
      bpm: this.bpm,
      ambientEnabled: this.ambientEnabled,
      fluteUnlocked: this.fluteUnlocked,
      bossPhase: this.bossPhase,
      bossIntensity: this.bossIntensity,
      activeLayers,
    };
  }

  public handleBeat(event: Pick<BeatEvent, 'beatNumber' | 'measureBeat' | 'timestamp'>): void {
    const time = this.getNow() + 0.002;

    this.triggerPercussion(event.measureBeat, time, this.mode === 'boss' ? 1 : 0.8);

    if (this.mode === 'boss' && (this.bossIntensity === 'bass' || this.bossIntensity === 'full')) {
      this.triggerBossBass(event.measureBeat, time);
    }

    if (this.mode === 'boss' && this.bossIntensity === 'full') {
      this.triggerBossFull(event.measureBeat, time);
    }

    if (this.fluteUnlocked) {
      this.triggerFlute(event.measureBeat, time);
    }
  }

  public update(): void {
    if (!this.ambientEnabled || this.context === null) {
      return;
    }

    const now = this.context.currentTime;
    if (now < this.nextBirdCallAt) {
      return;
    }

    this.triggerBirdCall(now);
    this.nextBirdCallAt = now + 2.8 + this.random() * 2.4;
  }

  public setAmbientEnabled(enabled: boolean): void {
    if (enabled === this.ambientEnabled) {
      if (enabled) {
        this.startAmbientLayer();
      }
      return;
    }

    this.ambientEnabled = enabled;

    if (enabled) {
      this.startAmbientLayer();
      return;
    }

    this.stopAmbientLayer();
  }

  public setBossEncounterActive(active: boolean, phase: BossMusicPhase = 1): void {
    if (active) {
      this.setBossPhase(phase);
      return;
    }

    this.mode = 'exploration';
    this.bossPhase = null;
    this.bossIntensity = 'percussion';
    this.setBpm(EXPLORATION_BPM);
  }

  public setBossPhase(phase: BossMusicPhase): void {
    this.mode = 'boss';
    this.bossPhase = phase;
    this.bossIntensity = BOSS_INTENSITY_BY_PHASE[phase];
    this.setBpm(BOSS_PHASE_BPM[phase]);
  }

  public notifyBossDefeated(): void {
    this.fluteUnlocked = true;
    this.setBossEncounterActive(false);
  }

  public playWindSlice(variation?: WindSliceVariation, options: PlaySfxOptions = {}): AudioSfxId {
    const pickedVariation = variation ?? ((Math.floor(this.random() * 4) + 1) as WindSliceVariation);
    const id = `windSlice${pickedVariation}` as AudioSfxId;
    this.playSfx(id, options);
    return id;
  }

  public playSfx(id: AudioSfxId, options: PlaySfxOptions = {}): void {
    const synth = this.sfxSynths[id];
    synth(this.resolveTime(options.atTime), options);
  }

  public dispose(): void {
    this.ambientEnabled = false;
    this.stopAmbientLayer();
  }

  private createBuses(options: {
    masterVolume: number | undefined;
    musicVolume: number | undefined;
    ambientVolume: number | undefined;
    sfxVolume: number | undefined;
  }): AudioBuses {
    const context = this.context;
    if (context === null) {
      throw new Error('Cannot create buses without an audio context.');
    }

    const master = context.createGain();
    const music = context.createGain();
    const ambient = context.createGain();
    const sfx = context.createGain();

    master.gain.setValueAtTime(clamp(options.masterVolume ?? 0.9, 0, 1), context.currentTime);
    music.gain.setValueAtTime(clamp(options.musicVolume ?? 0.65, 0, 1), context.currentTime);
    ambient.gain.setValueAtTime(clamp(options.ambientVolume ?? 0.5, 0, 1), context.currentTime);
    sfx.gain.setValueAtTime(clamp(options.sfxVolume ?? 0.85, 0, 1), context.currentTime);

    music.connect(master);
    ambient.connect(master);
    sfx.connect(master);
    master.connect(context.destination);

    return {
      master,
      music,
      ambient,
      sfx,
    };
  }

  private startAmbientLayer(): void {
    if (this.context === null || this.ambientBus === null) {
      return;
    }

    if (this.ambientLoops.wind === undefined) {
      this.ambientLoops.wind = createLoopingNoise(this.context, this.ambientBus, this.random, {
        gain: 0.08,
        playbackRate: 0.55,
        filterType: 'bandpass',
        filterFrequency: 500,
        filterQ: 0.5,
      });
    }

    if (this.ambientLoops.waterfall === undefined) {
      this.ambientLoops.waterfall = createLoopingNoise(this.context, this.ambientBus, this.random, {
        gain: 0.06,
        playbackRate: 0.95,
        filterType: 'highpass',
        filterFrequency: 1100,
        filterQ: 0.8,
      });
    }

    this.nextBirdCallAt = this.context.currentTime + 0.8;
  }

  private stopAmbientLayer(): void {
    this.ambientLoops.wind?.stop();
    this.ambientLoops.waterfall?.stop();

    this.ambientLoops.wind = undefined;
    this.ambientLoops.waterfall = undefined;
  }

  private setBpm(nextBpm: number): void {
    if (this.bpm === nextBpm) {
      return;
    }

    this.bpm = nextBpm;
    this.onBpmChange?.(nextBpm);
  }

  private resolveTime(atTime: number | undefined): number {
    const now = this.getNow();
    if (atTime === undefined) {
      return now;
    }

    return Math.max(now, atTime);
  }

  private getNow(): number {
    return this.context?.currentTime ?? 0;
  }

  private velocityFrom(options: PlaySfxOptions): number {
    return clamp(options.velocity ?? 1, 0.1, 2);
  }

  private playMusicTone(
    time: number,
    options: ToneRecipeOptions,
  ): void {
    if (this.context === null || this.musicBus === null) {
      return;
    }

    playToneBurst(this.context, this.musicBus, {
      ...options,
      time,
    });
  }

  private playMusicNoise(
    time: number,
    options: NoiseRecipeOptions,
  ): void {
    if (this.context === null || this.musicBus === null) {
      return;
    }

    playNoiseBurst(this.context, this.musicBus, this.random, {
      ...options,
      time,
    });
  }

  private playAmbientTone(
    time: number,
    options: ToneRecipeOptions,
  ): void {
    if (this.context === null || this.ambientBus === null) {
      return;
    }

    playToneBurst(this.context, this.ambientBus, {
      ...options,
      time,
    });
  }

  private playSfxTone(
    time: number,
    options: ToneRecipeOptions,
  ): void {
    if (this.context === null || this.sfxBus === null) {
      return;
    }

    playToneBurst(this.context, this.sfxBus, {
      ...options,
      time,
    });
  }

  private playSfxNoise(
    time: number,
    options: NoiseRecipeOptions,
  ): void {
    if (this.context === null || this.sfxBus === null) {
      return;
    }

    playNoiseBurst(this.context, this.sfxBus, this.random, {
      ...options,
      time,
    });
  }

  private triggerPercussion(measureBeat: 1 | 2 | 3 | 4, time: number, intensity: number): void {
    const accent = measureBeat === 1 ? 1.2 : 1;

    this.playMusicNoise(time, {
      gain: 0.03 * intensity,
      duration: 0.028,
      release: 0.025,
      filterType: 'highpass',
      filterFrequency: 4500,
      playbackRate: 1.8,
    });

    if (measureBeat === 1 || measureBeat === 3) {
      this.playMusicTone(time, {
        frequency: 145,
        endFrequency: 52,
        gain: 0.18 * accent * intensity,
        duration: 0.12,
        oscillatorType: 'sine',
      });
    }

    if (measureBeat === 2 || measureBeat === 4) {
      this.playMusicNoise(time, {
        gain: 0.12 * intensity,
        duration: 0.09,
        release: 0.06,
        filterType: 'bandpass',
        filterFrequency: 1750,
        filterQ: 0.7,
      });
    }
  }

  private triggerBossBass(measureBeat: 1 | 2 | 3 | 4, time: number): void {
    if (measureBeat !== 1 && measureBeat !== 3) {
      return;
    }

    const frequency = measureBeat === 1 ? 55 : 62;
    this.playMusicTone(time, {
      frequency,
      endFrequency: frequency * 0.92,
      gain: 0.17,
      duration: 0.22,
      release: 0.12,
      oscillatorType: 'triangle',
      filterType: 'lowpass',
      filterFrequency: 220,
      filterQ: 0.8,
    });
  }

  private triggerBossFull(measureBeat: 1 | 2 | 3 | 4, time: number): void {
    const baseFrequency = measureBeat === 1 ? 330 : measureBeat === 2 ? 392 : measureBeat === 3 ? 440 : 494;

    this.playMusicTone(time + 0.004, {
      frequency: baseFrequency,
      endFrequency: baseFrequency * 1.01,
      gain: 0.06,
      duration: 0.16,
      release: 0.09,
      oscillatorType: 'sawtooth',
      filterType: 'bandpass',
      filterFrequency: 1400,
      filterQ: 1.2,
      pan: measureBeat % 2 === 0 ? 0.2 : -0.2,
    });

    this.playMusicTone(time + 0.012, {
      frequency: baseFrequency * 1.5,
      gain: 0.04,
      duration: 0.1,
      release: 0.06,
      oscillatorType: 'triangle',
      filterType: 'highpass',
      filterFrequency: 900,
    });
  }

  private triggerFlute(measureBeat: 1 | 2 | 3 | 4, time: number): void {
    const motif: Record<1 | 2 | 3 | 4, number> = {
      1: 659,
      2: 784,
      3: 880,
      4: 988,
    };

    const frequency = motif[measureBeat];

    this.playMusicTone(time + 0.016, {
      frequency,
      endFrequency: frequency * 1.015,
      gain: 0.07,
      duration: 0.2,
      release: 0.14,
      oscillatorType: 'sine',
      filterType: 'bandpass',
      filterFrequency: 1700,
      filterQ: 2.3,
      pan: measureBeat % 2 === 0 ? 0.16 : -0.16,
    });
  }

  private triggerBirdCall(time: number): void {
    if (!this.ambientEnabled) {
      return;
    }

    const base = 1050 + this.random() * 600;
    const pan = this.random() * 1.6 - 0.8;

    this.playAmbientTone(time, {
      frequency: base,
      endFrequency: base * 1.35,
      gain: 0.05,
      duration: 0.065,
      release: 0.05,
      oscillatorType: 'sine',
      filterType: 'highpass',
      filterFrequency: 1200,
      pan,
    });

    this.playAmbientTone(time + 0.09, {
      frequency: base * 1.1,
      endFrequency: base * 1.48,
      gain: 0.04,
      duration: 0.055,
      release: 0.045,
      oscillatorType: 'triangle',
      filterType: 'highpass',
      filterFrequency: 1500,
      pan: -pan,
    });
  }

  private createSfxSynths(): Record<AudioSfxId, SfxSynth> {
    return {
      windSlice1: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxNoise(time, {
          gain: 0.2 * velocity,
          duration: 0.16,
          release: 0.08,
          filterType: 'bandpass',
          filterFrequency: 1200,
          filterQ: 0.9,
          playbackRate: 1.2,
          pan: options.pan ?? -0.28,
        });
        this.playSfxTone(time + 0.01, {
          frequency: 720,
          endFrequency: 390,
          gain: 0.07 * velocity,
          duration: 0.12,
          oscillatorType: 'triangle',
          detune: options.detuneCents,
          pan: options.pan,
        });
      },
      windSlice2: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxNoise(time, {
          gain: 0.22 * velocity,
          duration: 0.17,
          release: 0.08,
          filterType: 'bandpass',
          filterFrequency: 1450,
          filterQ: 1.1,
          playbackRate: 1.35,
          pan: options.pan ?? 0.22,
        });
        this.playSfxTone(time + 0.012, {
          frequency: 780,
          endFrequency: 420,
          gain: 0.075 * velocity,
          duration: 0.12,
          oscillatorType: 'sawtooth',
          detune: options.detuneCents,
          pan: options.pan,
        });
      },
      windSlice3: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxNoise(time, {
          gain: 0.19 * velocity,
          duration: 0.14,
          release: 0.07,
          filterType: 'highpass',
          filterFrequency: 980,
          playbackRate: 1.15,
          pan: options.pan ?? -0.12,
        });
        this.playSfxTone(time + 0.008, {
          frequency: 650,
          endFrequency: 320,
          gain: 0.065 * velocity,
          duration: 0.1,
          oscillatorType: 'triangle',
          detune: options.detuneCents,
          pan: options.pan,
        });
      },
      windSlice4: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxNoise(time, {
          gain: 0.24 * velocity,
          duration: 0.18,
          release: 0.09,
          filterType: 'bandpass',
          filterFrequency: 1650,
          filterQ: 1.4,
          playbackRate: 1.45,
          pan: options.pan ?? 0.3,
        });
        this.playSfxTone(time + 0.015, {
          frequency: 840,
          endFrequency: 450,
          gain: 0.08 * velocity,
          duration: 0.13,
          oscillatorType: 'sawtooth',
          detune: options.detuneCents,
          pan: options.pan,
        });
      },
      dash: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxNoise(time, {
          gain: 0.16 * velocity,
          duration: 0.09,
          release: 0.05,
          filterType: 'highpass',
          filterFrequency: 1900,
          playbackRate: 1.5,
          pan: options.pan,
        });
        this.playSfxTone(time + 0.005, {
          frequency: 180,
          endFrequency: 260,
          gain: 0.09 * velocity,
          duration: 0.07,
          oscillatorType: 'triangle',
          detune: options.detuneCents,
          pan: options.pan,
        });
      },
      jump: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 260,
          endFrequency: 520,
          gain: 0.1 * velocity,
          duration: 0.12,
          release: 0.07,
          oscillatorType: 'square',
          detune: options.detuneCents,
          pan: options.pan,
        });
        this.playSfxNoise(time + 0.02, {
          gain: 0.06 * velocity,
          duration: 0.05,
          release: 0.03,
          filterType: 'highpass',
          filterFrequency: 2400,
          playbackRate: 1.6,
          pan: options.pan,
        });
      },
      land: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 130,
          endFrequency: 60,
          gain: 0.14 * velocity,
          duration: 0.09,
          release: 0.07,
          oscillatorType: 'sine',
          pan: options.pan,
        });
        this.playSfxNoise(time, {
          gain: 0.12 * velocity,
          duration: 0.06,
          release: 0.04,
          filterType: 'lowpass',
          filterFrequency: 700,
          playbackRate: 0.9,
          pan: options.pan,
        });
      },
      parrySuccess: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 940,
          endFrequency: 1290,
          gain: 0.09 * velocity,
          duration: 0.09,
          release: 0.07,
          oscillatorType: 'sine',
          detune: options.detuneCents,
          pan: options.pan,
        });
        this.playSfxTone(time + 0.035, {
          frequency: 1410,
          endFrequency: 1620,
          gain: 0.06 * velocity,
          duration: 0.06,
          release: 0.05,
          oscillatorType: 'triangle',
          pan: options.pan,
        });
      },
      parryFail: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 330,
          endFrequency: 220,
          gain: 0.12 * velocity,
          duration: 0.1,
          release: 0.08,
          oscillatorType: 'sawtooth',
          pan: options.pan,
        });
      },
      playerHit: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxNoise(time, {
          gain: 0.22 * velocity,
          duration: 0.12,
          release: 0.1,
          filterType: 'bandpass',
          filterFrequency: 980,
          filterQ: 0.9,
          playbackRate: 0.95,
          pan: options.pan,
        });
        this.playSfxTone(time + 0.01, {
          frequency: 240,
          endFrequency: 110,
          gain: 0.1 * velocity,
          duration: 0.12,
          release: 0.09,
          oscillatorType: 'square',
          pan: options.pan,
        });
      },
      petalSpriteHit: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 780,
          endFrequency: 620,
          gain: 0.08 * velocity,
          duration: 0.07,
          oscillatorType: 'triangle',
          pan: options.pan,
        });
      },
      petalSpriteDeath: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 920,
          endFrequency: 410,
          gain: 0.1 * velocity,
          duration: 0.16,
          release: 0.12,
          oscillatorType: 'sine',
          pan: options.pan,
        });
        this.playSfxNoise(time + 0.02, {
          gain: 0.12 * velocity,
          duration: 0.1,
          release: 0.08,
          filterType: 'highpass',
          filterFrequency: 2100,
          playbackRate: 1.4,
          pan: options.pan,
        });
      },
      vineLasherHit: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 520,
          endFrequency: 280,
          gain: 0.1 * velocity,
          duration: 0.1,
          oscillatorType: 'sawtooth',
          pan: options.pan,
        });
      },
      vineLasherDeath: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxNoise(time, {
          gain: 0.2 * velocity,
          duration: 0.16,
          release: 0.12,
          filterType: 'bandpass',
          filterFrequency: 760,
          playbackRate: 0.8,
          pan: options.pan,
        });
        this.playSfxTone(time + 0.018, {
          frequency: 410,
          endFrequency: 150,
          gain: 0.1 * velocity,
          duration: 0.15,
          release: 0.1,
          oscillatorType: 'triangle',
          pan: options.pan,
        });
      },
      stoneSentinelHit: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 180,
          endFrequency: 120,
          gain: 0.14 * velocity,
          duration: 0.08,
          oscillatorType: 'square',
          pan: options.pan,
        });
      },
      stoneSentinelDeath: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 180,
          endFrequency: 60,
          gain: 0.16 * velocity,
          duration: 0.2,
          release: 0.14,
          oscillatorType: 'triangle',
          pan: options.pan,
        });
        this.playSfxNoise(time + 0.015, {
          gain: 0.18 * velocity,
          duration: 0.15,
          release: 0.12,
          filterType: 'lowpass',
          filterFrequency: 450,
          playbackRate: 0.75,
          pan: options.pan,
        });
      },
      hummingbirdHit: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 1250,
          endFrequency: 980,
          gain: 0.08 * velocity,
          duration: 0.06,
          oscillatorType: 'sine',
          pan: options.pan,
        });
      },
      hummingbirdDeath: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 1320,
          endFrequency: 420,
          gain: 0.11 * velocity,
          duration: 0.14,
          release: 0.1,
          oscillatorType: 'triangle',
          pan: options.pan,
        });
        this.playSfxNoise(time + 0.015, {
          gain: 0.11 * velocity,
          duration: 0.1,
          release: 0.07,
          filterType: 'highpass',
          filterFrequency: 2400,
          playbackRate: 1.3,
          pan: options.pan,
        });
      },
      bossPhaseChange: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 180,
          endFrequency: 620,
          gain: 0.15 * velocity,
          duration: 0.23,
          release: 0.12,
          oscillatorType: 'sawtooth',
          pan: options.pan,
        });
        this.playSfxNoise(time + 0.04, {
          gain: 0.16 * velocity,
          duration: 0.14,
          release: 0.1,
          filterType: 'bandpass',
          filterFrequency: 1900,
          playbackRate: 1.2,
          pan: options.pan,
        });
      },
      artifactPickup: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 600,
          endFrequency: 730,
          gain: 0.09 * velocity,
          duration: 0.08,
          oscillatorType: 'triangle',
          pan: options.pan,
        });
        this.playSfxTone(time + 0.07, {
          frequency: 900,
          endFrequency: 1150,
          gain: 0.08 * velocity,
          duration: 0.08,
          oscillatorType: 'sine',
          pan: options.pan,
        });
        this.playSfxTone(time + 0.14, {
          frequency: 1200,
          endFrequency: 1450,
          gain: 0.07 * velocity,
          duration: 0.1,
          release: 0.08,
          oscillatorType: 'sine',
          pan: options.pan,
        });
      },
      savePointChime: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 523,
          gain: 0.08 * velocity,
          duration: 0.16,
          release: 0.18,
          oscillatorType: 'sine',
          pan: options.pan,
        });
        this.playSfxTone(time + 0.03, {
          frequency: 659,
          gain: 0.07 * velocity,
          duration: 0.16,
          release: 0.18,
          oscillatorType: 'sine',
          pan: options.pan,
        });
        this.playSfxTone(time + 0.06, {
          frequency: 784,
          gain: 0.06 * velocity,
          duration: 0.16,
          release: 0.2,
          oscillatorType: 'triangle',
          pan: options.pan,
        });
      },
      perfectBeatChime: (time, options) => {
        const velocity = this.velocityFrom(options);
        this.playSfxTone(time, {
          frequency: 1046,
          endFrequency: 1180,
          gain: 0.1 * velocity,
          duration: 0.06,
          release: 0.05,
          oscillatorType: 'sine',
          detune: options.detuneCents,
          pan: options.pan,
        });
      },
    };
  }
}

export default AudioManager;
