/**
 * Shared Web Audio synthesizer (no audio files): unlock-on-first-gesture, iOS
 * resume after interruptions, and a persisted mute flag. Extracted from
 * `src/map1/sfx.ts` (originally by Khải) so every game entry can reuse it with
 * its own sound table.
 */

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime?(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBuffer | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state?: AudioContextState | string;
  readonly destination: AudioNodeLike;
  resume?(): Promise<void> | void;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBuffer?(channels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource?(): AudioBufferSourceNodeLike;
  createBiquadFilter?(): BiquadFilterNodeLike;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** One layer of a sound: a pitched oscillator sweep or a band-passed noise burst. */
export type SoundStep =
  | { kind: 'tone'; type?: OscillatorType; freqStart: number; freqEnd?: number; delay?: number; duration: number; gain?: number }
  | { kind: 'noise'; filterFreqStart: number; filterFreqEnd?: number; q?: number; delay?: number; duration: number; gain?: number };

export type SoundTable<E extends string> = Record<E, readonly SoundStep[]>;

export interface SfxPlayer<E extends string = string> {
  unlock(): void;
  play(event: E): void;
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  toggleMuted(): boolean;
  isUnlocked(): boolean;
}

export interface SfxPlayerOptions {
  storage?: StorageLike | null;
  storageKey?: string;
  createContext?: () => AudioContextLike | null;
  masterVolume?: number;
}

const DEFAULT_STORAGE_KEY = 'overcharged:muted';
const DEFAULT_MASTER_VOLUME = 0.22;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function defaultCreateContext(): AudioContextLike | null {
  try {
    const scope = globalThis as unknown as {
      AudioContext?: new () => AudioContextLike;
      webkitAudioContext?: new () => AudioContextLike;
    };
    const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
    return Ctor ? new Ctor() : null;
  } catch {
    return null;
  }
}

function readMutedFlag(storage: StorageLike | null, key: string): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(key);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

function writeMutedFlag(storage: StorageLike | null, key: string, muted: boolean): void {
  if (!storage) return;
  try {
    storage.setItem(key, muted ? '1' : '0');
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function playTone(ctx: AudioContextLike, destination: AudioNodeLike, step: Extract<SoundStep, { kind: 'tone' }>): void {
  const { type = 'sine', freqStart, freqEnd = freqStart, delay = 0, duration, gain = 0.25 } = step;
  const start = ctx.currentTime + delay;
  const end = start + duration;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), end);
  }
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime?.(gain, start + Math.min(0.012, duration * 0.25));
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(env);
  env.connect(destination);
  osc.start(start);
  osc.stop(end + 0.01);
}

function playNoise(
  ctx: AudioContextLike,
  destination: AudioNodeLike,
  noiseBuffer: AudioBuffer | null,
  step: Extract<SoundStep, { kind: 'noise' }>,
): void {
  if (!noiseBuffer || !ctx.createBufferSource || !ctx.createBiquadFilter) return;
  const { filterFreqStart, filterFreqEnd = filterFreqStart, q = 1.6, delay = 0, duration, gain = 0.16 } = step;
  const start = ctx.currentTime + delay;
  const end = start + duration;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreqStart, start);
  if (filterFreqEnd !== filterFreqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqEnd), end);
  }
  filter.Q.setValueAtTime(q, start);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime?.(gain, start + Math.min(0.012, duration * 0.25));
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(filter);
  filter.connect(env);
  env.connect(destination);
  source.start(start);
  source.stop(end + 0.01);
}

function buildNoiseBuffer(ctx: AudioContextLike): AudioBuffer | null {
  if (!ctx.createBuffer) return null;
  const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
  const length = Math.floor(sampleRate * 0.4);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function resumeIfSuspended(ctx: AudioContextLike): void {
  // iOS can leave the context "suspended"/"interrupted" after a call or app switch.
  if (ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) {
    const result = ctx.resume();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
  }
}

/** Create a synthesizer that plays the named sounds of `sounds`. */
export function createSfxPlayer<E extends string>(sounds: SoundTable<E>, options: SfxPlayerOptions = {}): SfxPlayer<E> {
  const storage = options.storage !== undefined ? options.storage : defaultStorage();
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const createContext = options.createContext ?? defaultCreateContext;
  const volume = options.masterVolume ?? DEFAULT_MASTER_VOLUME;

  let muted = readMutedFlag(storage, storageKey);
  let unlocked = false;
  let ctx: AudioContextLike | null = null;
  let master: GainNodeLike | null = null;
  let noiseBuffer: AudioBuffer | null = null;

  function syncMasterGain(): void {
    if (!master) return;
    try {
      master.gain.value = muted ? 0 : volume;
    } catch {
      // Ignore Web Audio gain errors.
    }
  }

  function unlock(): void {
    unlocked = true;
    try {
      if (!ctx) {
        ctx = createContext();
        if (!ctx) return;
        master = ctx.createGain();
        master.connect(ctx.destination);
        syncMasterGain();
        noiseBuffer = buildNoiseBuffer(ctx);
      }
      resumeIfSuspended(ctx);
    } catch {
      ctx = null;
      master = null;
      noiseBuffer = null;
    }
  }

  function play(event: E): void {
    if (muted || !unlocked || !ctx || !master) return;
    try {
      resumeIfSuspended(ctx);
      for (const step of sounds[event] ?? []) {
        if (step.kind === 'tone') playTone(ctx, master, step);
        else playNoise(ctx, master, noiseBuffer, step);
      }
    } catch {
      // Never crash gameplay on Web Audio failure.
    }
  }

  function setMuted(next: boolean): void {
    muted = Boolean(next);
    writeMutedFlag(storage, storageKey, muted);
    syncMasterGain();
  }

  return {
    unlock,
    play,
    isMuted: () => muted,
    setMuted,
    toggleMuted: () => { setMuted(!muted); return muted; },
    isUnlocked: () => unlocked,
  };
}
