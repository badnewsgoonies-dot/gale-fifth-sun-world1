import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioContextLike,
  ConnectableNodeLike,
  GainNodeLike,
  StereoPannerNodeLike,
} from './types';

export interface ToneBurstOptions {
  time: number;
  frequency: number;
  endFrequency?: number;
  gain: number;
  duration: number;
  attack?: number;
  release?: number;
  detune?: number;
  pan?: number;
  oscillatorType?: OscillatorType | string;
  filterType?: BiquadFilterType | string;
  filterFrequency?: number;
  filterQ?: number;
}

export interface NoiseBurstOptions {
  time: number;
  gain: number;
  duration: number;
  attack?: number;
  release?: number;
  pan?: number;
  playbackRate?: number;
  filterType?: BiquadFilterType | string;
  filterFrequency?: number;
  filterQ?: number;
  noiseLengthSeconds?: number;
}

export interface LoopingNoiseOptions {
  gain: number;
  playbackRate?: number;
  filterType?: BiquadFilterType | string;
  filterFrequency?: number;
  filterQ?: number;
  noiseLengthSeconds?: number;
}

export interface LoopingNoiseHandle {
  source: AudioBufferSourceNodeLike;
  gainNode: GainNodeLike;
  stop: (time?: number) => void;
}

const MIN_GAIN = 0.0001;
const MIN_TIME_SLICE = 0.001;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const connectNode = (source: ConnectableNodeLike, destination: ConnectableNodeLike): ConnectableNodeLike => {
  source.connect(destination);
  return destination;
};

const setParam = (param: { value: number; setValueAtTime(value: number, time: number): void }, value: number, time: number): void => {
  param.setValueAtTime(value, time);
};

const rampParam = (
  param: {
    value: number;
    linearRampToValueAtTime(value: number, time: number): void;
  },
  value: number,
  time: number,
): void => {
  param.linearRampToValueAtTime(value, time);
};

const maybeCreatePanner = (
  context: AudioContextLike,
  pan: number | undefined,
): StereoPannerNodeLike | null => {
  if (pan === undefined || context.createStereoPanner === undefined) {
    return null;
  }

  const node = context.createStereoPanner();
  setParam(node.pan, clamp(pan, -1, 1), context.currentTime);
  return node;
};

const noiseBufferCache = new WeakMap<object, Map<number, AudioBufferLike>>();

const getNoiseBuffer = (
  context: AudioContextLike,
  random: () => number,
  noiseLengthSeconds: number,
): AudioBufferLike => {
  const contextKey = context as unknown as object;
  const seconds = Math.max(0.05, noiseLengthSeconds);
  const length = Math.max(128, Math.floor(context.sampleRate * seconds));

  let byLength = noiseBufferCache.get(contextKey);
  if (byLength === undefined) {
    byLength = new Map<number, AudioBufferLike>();
    noiseBufferCache.set(contextKey, byLength);
  }

  const cached = byLength.get(length);
  if (cached !== undefined) {
    return cached;
  }

  const buffer = context.createBuffer(1, length, context.sampleRate);
  const channelData = buffer.getChannelData(0);

  for (let i = 0; i < channelData.length; i += 1) {
    channelData[i] = random() * 2 - 1;
  }

  byLength.set(length, buffer);
  return buffer;
};

const scheduleEnvelope = (
  gainParam: GainNodeLike['gain'],
  time: number,
  attack: number,
  duration: number,
  release: number,
  peakGain: number,
): number => {
  const safeAttack = Math.max(MIN_TIME_SLICE, attack);
  const safeDuration = Math.max(MIN_TIME_SLICE, duration);
  const safeRelease = Math.max(MIN_TIME_SLICE, release);

  setParam(gainParam, MIN_GAIN, time);
  rampParam(gainParam, Math.max(MIN_GAIN, peakGain), time + safeAttack);
  rampParam(gainParam, MIN_GAIN, time + safeDuration + safeRelease);

  return time + safeDuration + safeRelease + 0.01;
};

const applyOptionalFilter = (
  context: AudioContextLike,
  source: ConnectableNodeLike,
  filterType: BiquadFilterType | string | undefined,
  filterFrequency: number | undefined,
  filterQ: number | undefined,
): ConnectableNodeLike => {
  if (filterType === undefined) {
    return source;
  }

  const filterNode = context.createBiquadFilter();
  filterNode.type = filterType;

  if (filterFrequency !== undefined) {
    setParam(filterNode.frequency, Math.max(30, filterFrequency), context.currentTime);
  }

  if (filterQ !== undefined) {
    setParam(filterNode.Q, Math.max(0.0001, filterQ), context.currentTime);
  }

  connectNode(source, filterNode);
  return filterNode;
};

export const playToneBurst = (
  context: AudioContextLike,
  destination: ConnectableNodeLike,
  options: ToneBurstOptions,
): void => {
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();
  const panner = maybeCreatePanner(context, options.pan);

  oscillator.type = options.oscillatorType ?? 'sine';
  setParam(oscillator.frequency, Math.max(20, options.frequency), options.time);

  if (options.endFrequency !== undefined) {
    rampParam(oscillator.frequency, Math.max(20, options.endFrequency), options.time + Math.max(MIN_TIME_SLICE, options.duration));
  }

  if (options.detune !== undefined) {
    setParam(oscillator.detune, options.detune, options.time);
  }

  const postFilterNode = applyOptionalFilter(
    context,
    oscillator,
    options.filterType,
    options.filterFrequency,
    options.filterQ,
  );

  connectNode(postFilterNode, gainNode);
  if (panner !== null) {
    connectNode(gainNode, panner);
    connectNode(panner, destination);
  } else {
    connectNode(gainNode, destination);
  }

  const stopTime = scheduleEnvelope(
    gainNode.gain,
    options.time,
    options.attack ?? 0.004,
    options.duration,
    options.release ?? 0.06,
    options.gain,
  );

  oscillator.start(options.time);
  oscillator.stop(stopTime);
};

export const playNoiseBurst = (
  context: AudioContextLike,
  destination: ConnectableNodeLike,
  random: () => number,
  options: NoiseBurstOptions,
): void => {
  const source = context.createBufferSource();
  source.buffer = getNoiseBuffer(context, random, options.noiseLengthSeconds ?? 1.5);
  source.loop = false;

  if (options.playbackRate !== undefined) {
    setParam(source.playbackRate, Math.max(0.05, options.playbackRate), options.time);
  }

  const gainNode = context.createGain();
  const panner = maybeCreatePanner(context, options.pan);

  const postFilterNode = applyOptionalFilter(
    context,
    source,
    options.filterType,
    options.filterFrequency,
    options.filterQ,
  );

  connectNode(postFilterNode, gainNode);
  if (panner !== null) {
    connectNode(gainNode, panner);
    connectNode(panner, destination);
  } else {
    connectNode(gainNode, destination);
  }

  const stopTime = scheduleEnvelope(
    gainNode.gain,
    options.time,
    options.attack ?? 0.003,
    options.duration,
    options.release ?? 0.08,
    options.gain,
  );

  source.start(options.time);
  source.stop(stopTime);
};

export const createLoopingNoise = (
  context: AudioContextLike,
  destination: ConnectableNodeLike,
  random: () => number,
  options: LoopingNoiseOptions,
): LoopingNoiseHandle => {
  const source = context.createBufferSource();
  source.buffer = getNoiseBuffer(context, random, options.noiseLengthSeconds ?? 2.5);
  source.loop = true;

  if (options.playbackRate !== undefined) {
    setParam(source.playbackRate, Math.max(0.05, options.playbackRate), context.currentTime);
  }

  const gainNode = context.createGain();
  setParam(gainNode.gain, clamp(options.gain, 0, 1), context.currentTime);

  const postFilterNode = applyOptionalFilter(
    context,
    source,
    options.filterType,
    options.filterFrequency,
    options.filterQ,
  );

  connectNode(postFilterNode, gainNode);
  connectNode(gainNode, destination);

  source.start(context.currentTime);

  return {
    source,
    gainNode,
    stop: (time?: number) => {
      const stopAt = Math.max(context.currentTime, time ?? context.currentTime);
      source.stop(stopAt);
      if (typeof source.disconnect === 'function') {
        source.disconnect();
      }
      if (typeof gainNode.disconnect === 'function') {
        gainNode.disconnect();
      }
    },
  };
};
