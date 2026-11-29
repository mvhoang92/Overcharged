import type { Map1Session } from './Map1Session';
import type { OverchargePhase } from './overchargeFx';

export type SfxEvent =
  | 'pick'
  | 'place'
  | 'scrub'
  | 'charged'
  | 'overcharge'
  | 'deliver'
  | 'miss'
  | 'dash'
  | 'shiftEnd';

export interface SfxSnapshot {
  session: Map1Session;
  elapsed: number;
  timeLeft: number;
  heldKind: 'vehicle' | 'order' | null;
  heldId: number | null;
  dashReady: boolean;
  delivered: number;
  missed: number;
  washVehicleId: number | null;
  washDirt: number | null;
  chargerPhase: OverchargePhase;
}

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

export interface SfxPlayer {
  unlock(): void;
  play(event: SfxEvent): void;
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  toggleMuted(): boolean;
  isUnlocked(): boolean;
}

export interface SfxPlayerOptions {
  storage?: StorageLike | null;
  storageKey?: string;
  createContext?: () => AudioContextLike | null;
}

export interface SfxDriver {
  step(session: Map1Session, chargerPhase: OverchargePhase): SfxEvent[];
  reset(): void;
}

const DEFAULT_STORAGE_KEY = 'overcharged:map1:muted';
const MASTER_VOLUME = 0.22;

function readWashState(session: Map1Session): { id: number | null; dirt: number | null } {
  const wash = session.vehicles.find(vehicle => vehicle.station === 'wash');
  return wash ? { id: wash.id, dirt: wash.model.dirt } : { id: null, dirt: null };
}

/** Capture a lightweight state snapshot for pure SFX event diffing. */
export function captureSfxSnapshot(session: Map1Session, chargerPhase: OverchargePhase): SfxSnapshot {
  const wash = readWashState(session);
  const heldKind = session.held?.kind ?? null;
  const heldId = session.held
    ? (session.held.kind === 'vehicle' ? session.held.vehicle.id : session.held.order.id)
    : null;
  return {
    session,
    elapsed: session.elapsed,
    timeLeft: session.timeLeft,
    heldKind,
    heldId,
    dashReady: session.dashReady,
    delivered: session.delivered,
    missed: session.missed,
    washVehicleId: wash.id,
    washDirt: wash.dirt,
    chargerPhase,
  };
}

/**
 * Derive genuine gameplay SFX events by comparing the previous snapshot with
 * the current Map1Session state and overcharge phase.
 */
export function detectSfxEvents(
  prev: SfxSnapshot | null,
  session: Map1Session,
  chargerPhase: OverchargePhase,
): SfxEvent[] {
  if (!prev || prev.session !== session || session.elapsed < prev.elapsed) {
    return [];
  }

  const events: SfxEvent[] = [];
  const delivered = session.delivered > prev.delivered;
  if (delivered) {
    events.push('deliver');
  }

  const currHeldKind = session.held?.kind ?? null;
  if (prev.heldKind === null && currHeldKind !== null) {
    events.push('pick');
  } else if (prev.heldKind !== null && currHeldKind === null && prev.heldId !== null) {
    if (prev.heldKind === 'vehicle') {
      if (!delivered && session.vehicles.some(vehicle => vehicle.id === prev.heldId)) {
        events.push('place');
      }
    } else {
      const orderSurvived = session.onFloor.some(order => order.id === prev.heldId)
        || session.flying.some(flight => flight.order.id === prev.heldId)
        || session.vehicles.some(vehicle => vehicle.orders.some(order => order.id === prev.heldId));
      if (orderSurvived) {
        events.push('place');
      }
    }
  }

  const wash = readWashState(session);
  if (
    prev.washVehicleId !== null
    && wash.id === prev.washVehicleId
    && prev.washDirt !== null
    && wash.dirt !== null
    && wash.dirt < prev.washDirt
    && session.held === null
  ) {
    events.push('scrub');
  }

  if (prev.chargerPhase === 'charging' && (chargerPhase === 'warning' || chargerPhase === 'overcharged')) {
    events.push('charged');
  }
  if (prev.chargerPhase !== 'overcharged' && chargerPhase === 'overcharged') {
    events.push('overcharge');
  }

  if (session.missed > prev.missed) {
    events.push('miss');
  }

  if (prev.dashReady && !session.dashReady) {
    events.push('dash');
  }

  if (prev.timeLeft > 0 && session.timeLeft <= 0) {
    events.push('shiftEnd');
  }

  return events;
}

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

function playTone(
  ctx: AudioContextLike,
  destination: AudioNodeLike,
  {
    type = 'sine',
    freqStart,
    freqEnd = freqStart,
    delay = 0,
    duration,
    gain = 0.25,
  }: {
    type?: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    delay?: number;
    duration: number;
    gain?: number;
  },
): void {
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
  {
    filterFreqStart,
    filterFreqEnd = filterFreqStart,
    q = 1.6,
    duration,
    gain = 0.16,
  }: {
    filterFreqStart: number;
    filterFreqEnd?: number;
    q?: number;
    duration: number;
    gain?: number;
  },
): void {
  if (!noiseBuffer || !ctx.createBufferSource || !ctx.createBiquadFilter) return;
  const start = ctx.currentTime;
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
  const length = Math.floor(sampleRate * 0.18);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Create a Web Audio API sound synthesizer with unlock-on-first-touch and
 * localStorage mute persistence.
 */
export function createSfxPlayer(options: SfxPlayerOptions = {}): SfxPlayer {
  const storage = options.storage !== undefined ? options.storage : defaultStorage();
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const createContext = options.createContext ?? defaultCreateContext;

  let muted = readMutedFlag(storage, storageKey);
  let unlocked = false;
  let ctx: AudioContextLike | null = null;
  let master: GainNodeLike | null = null;
  let noiseBuffer: AudioBuffer | null = null;

  function syncMasterGain(): void {
    if (!master) return;
    try {
      master.gain.value = muted ? 0 : MASTER_VOLUME;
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
      if (ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) {
        const result = ctx.resume();
        if (result && typeof result.catch === 'function') {
          result.catch(() => {});
        }
      }
    } catch {
      ctx = null;
      master = null;
      noiseBuffer = null;
    }
  }

  function play(event: SfxEvent): void {
    if (muted || !unlocked || !ctx || !master) return;
    try {
      if (ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) {
        const result = ctx.resume();
        if (result && typeof result.catch === 'function') {
          result.catch(() => {});
        }
      }
      switch (event) {
        case 'pick':
          playTone(ctx, master, { type: 'sine', freqStart: 390, freqEnd: 620, duration: 0.065, gain: 0.28 });
          break;
        case 'place':
          playTone(ctx, master, { type: 'triangle', freqStart: 340, freqEnd: 210, duration: 0.075, gain: 0.28 });
          break;
        case 'scrub':
          playNoise(ctx, master, noiseBuffer, { filterFreqStart: 1700, filterFreqEnd: 2400, q: 1.8, duration: 0.075, gain: 0.22 });
          playTone(ctx, master, { type: 'sine', freqStart: 640, freqEnd: 880, duration: 0.065, gain: 0.1 });
          break;
        case 'charged':
          // Spec: "chuông báo" when battery reaches 100%.
          playTone(ctx, master, { type: 'sine', freqStart: 1046.5, delay: 0, duration: 0.18, gain: 0.24 });
          playTone(ctx, master, { type: 'sine', freqStart: 1318.5, delay: 0.075, duration: 0.26, gain: 0.26 });
          break;
        case 'overcharge':
          playTone(ctx, master, { type: 'triangle', freqStart: 540, freqEnd: 430, delay: 0, duration: 0.09, gain: 0.28 });
          playTone(ctx, master, { type: 'triangle', freqStart: 540, freqEnd: 430, delay: 0.11, duration: 0.11, gain: 0.28 });
          break;
        case 'deliver':
          playTone(ctx, master, { type: 'sine', freqStart: 523.25, delay: 0, duration: 0.11, gain: 0.22 });
          playTone(ctx, master, { type: 'sine', freqStart: 659.25, delay: 0.055, duration: 0.12, gain: 0.24 });
          playTone(ctx, master, { type: 'sine', freqStart: 783.99, delay: 0.11, duration: 0.18, gain: 0.26 });
          break;
        case 'miss':
          playTone(ctx, master, { type: 'triangle', freqStart: 330, freqEnd: 260, delay: 0, duration: 0.095, gain: 0.24 });
          playTone(ctx, master, { type: 'triangle', freqStart: 250, freqEnd: 185, delay: 0.09, duration: 0.13, gain: 0.24 });
          break;
        case 'dash':
          playNoise(ctx, master, noiseBuffer, { filterFreqStart: 650, filterFreqEnd: 1650, q: 1.4, duration: 0.11, gain: 0.22 });
          playTone(ctx, master, { type: 'sine', freqStart: 260, freqEnd: 430, duration: 0.09, gain: 0.14 });
          break;
        case 'shiftEnd':
          playTone(ctx, master, { type: 'sine', freqStart: 523.25, delay: 0, duration: 0.14, gain: 0.22 });
          playTone(ctx, master, { type: 'sine', freqStart: 659.25, delay: 0.09, duration: 0.14, gain: 0.22 });
          playTone(ctx, master, { type: 'sine', freqStart: 783.99, delay: 0.18, duration: 0.18, gain: 0.24 });
          playTone(ctx, master, { type: 'sine', freqStart: 1046.5, delay: 0.27, duration: 0.28, gain: 0.24 });
          break;
      }
    } catch {
      // Never crash gameplay on Web Audio failure.
    }
  }

  function isMuted(): boolean {
    return muted;
  }

  function setMuted(next: boolean): void {
    muted = Boolean(next);
    writeMutedFlag(storage, storageKey, muted);
    syncMasterGain();
  }

  function toggleMuted(): boolean {
    setMuted(!muted);
    return muted;
  }

  function isUnlocked(): boolean {
    return unlocked;
  }

  return { unlock, play, isMuted, setMuted, toggleMuted, isUnlocked };
}

/** Stateful wrapper connecting pure SFX event detection to an SfxPlayer. */
export function createSfxDriver(player: SfxPlayer): SfxDriver {
  let prev: SfxSnapshot | null = null;

  function reset(): void {
    prev = null;
  }

  function step(session: Map1Session, chargerPhase: OverchargePhase): SfxEvent[] {
    const events = detectSfxEvents(prev, session, chargerPhase);
    prev = captureSfxSnapshot(session, chargerPhase);
    for (const event of events) {
      player.play(event);
    }
    return events;
  }

  return { step, reset };
}
