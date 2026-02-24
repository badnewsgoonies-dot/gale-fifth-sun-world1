export type BossMusicPhase = 1 | 2 | 3;

export type MusicMode = 'exploration' | 'boss';

export type BossMusicIntensity = 'percussion' | 'bass' | 'full';

export type AudioLayer =
  | 'percussion'
  | 'bass'
  | 'full'
  | 'ambientWind'
  | 'ambientBirds'
  | 'ambientWaterfall'
  | 'flute';

export type WindSliceVariation = 1 | 2 | 3 | 4;

export type AudioSfxId =
  | 'windSlice1'
  | 'windSlice2'
  | 'windSlice3'
  | 'windSlice4'
  | 'dash'
  | 'jump'
  | 'land'
  | 'parrySuccess'
  | 'parryFail'
  | 'playerHit'
  | 'petalSpriteHit'
  | 'petalSpriteDeath'
  | 'vineLasherHit'
  | 'vineLasherDeath'
  | 'stoneSentinelHit'
  | 'stoneSentinelDeath'
  | 'hummingbirdHit'
  | 'hummingbirdDeath'
  | 'bossPhaseChange'
  | 'artifactPickup'
  | 'savePointChime'
  | 'perfectBeatChime';

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
  exponentialRampToValueAtTime?(value: number, time: number): void;
  cancelScheduledValues?(time: number): void;
}

export interface ConnectableNodeLike {
  connect(destination: unknown): unknown;
  disconnect?(): void;
}

export interface GainNodeLike extends ConnectableNodeLike {
  gain: AudioParamLike;
}

export interface OscillatorNodeLike extends ConnectableNodeLike {
  type: OscillatorType | string;
  frequency: AudioParamLike;
  detune: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike extends ConnectableNodeLike {
  type: BiquadFilterType | string;
  frequency: AudioParamLike;
  Q: AudioParamLike;
  gain: AudioParamLike;
}

export interface StereoPannerNodeLike extends ConnectableNodeLike {
  pan: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends ConnectableNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  playbackRate: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  currentTime: number;
  sampleRate: number;
  destination: ConnectableNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createStereoPanner?(): StereoPannerNodeLike;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume?(): Promise<void>;
}

export interface AudioManagerOptions {
  audioContext?: AudioContextLike | null;
  random?: () => number;
  autoStartAmbient?: boolean;
  masterVolume?: number;
  musicVolume?: number;
  ambientVolume?: number;
  sfxVolume?: number;
  onBpmChange?: (bpm: number) => void;
}

export interface PlaySfxOptions {
  atTime?: number;
  velocity?: number;
  detuneCents?: number;
  pan?: number;
}

export interface MusicStateSnapshot {
  mode: MusicMode;
  bpm: number;
  ambientEnabled: boolean;
  fluteUnlocked: boolean;
  bossPhase: BossMusicPhase | null;
  bossIntensity: BossMusicIntensity;
  activeLayers: AudioLayer[];
}
