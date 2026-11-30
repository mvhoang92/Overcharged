import type { Map1Session } from './Map1Session';
import type { OverchargePhase } from './overchargeFx';
import {
  createSfxPlayer as createSharedSfxPlayer,
  type SfxPlayer as SharedSfxPlayer,
  type SfxPlayerOptions,
  type SoundTable,
} from '../audio/sfxPlayer';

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

export type {
  AudioBufferSourceNodeLike,
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  BiquadFilterNodeLike,
  GainNodeLike,
  OscillatorNodeLike,
  StorageLike,
} from '../audio/sfxPlayer';

export type SfxPlayer = SharedSfxPlayer<SfxEvent>;
export type { SfxPlayerOptions };

export interface SfxDriver {
  step(session: Map1Session, chargerPhase: OverchargePhase): SfxEvent[];
  reset(): void;
}

const DEFAULT_STORAGE_KEY = 'overcharged:map1:muted';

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

/** Map 1 sounds (unchanged from the original inline synth). */
export const MAP1_SOUNDS: SoundTable<SfxEvent> = {
  pick: [{ kind: 'tone', type: 'sine', freqStart: 390, freqEnd: 620, duration: 0.065, gain: 0.28 }],
  place: [{ kind: 'tone', type: 'triangle', freqStart: 340, freqEnd: 210, duration: 0.075, gain: 0.28 }],
  scrub: [
    { kind: 'noise', filterFreqStart: 1700, filterFreqEnd: 2400, q: 1.8, duration: 0.075, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 640, freqEnd: 880, duration: 0.065, gain: 0.1 },
  ],
  // Spec: "chuông báo" when battery reaches 100%.
  charged: [
    { kind: 'tone', type: 'sine', freqStart: 1046.5, delay: 0, duration: 0.18, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: 1318.5, delay: 0.075, duration: 0.26, gain: 0.26 },
  ],
  overcharge: [
    { kind: 'tone', type: 'triangle', freqStart: 540, freqEnd: 430, delay: 0, duration: 0.09, gain: 0.28 },
    { kind: 'tone', type: 'triangle', freqStart: 540, freqEnd: 430, delay: 0.11, duration: 0.11, gain: 0.28 },
  ],
  deliver: [
    { kind: 'tone', type: 'sine', freqStart: 523.25, delay: 0, duration: 0.11, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 659.25, delay: 0.055, duration: 0.12, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: 783.99, delay: 0.11, duration: 0.18, gain: 0.26 },
  ],
  miss: [
    { kind: 'tone', type: 'triangle', freqStart: 330, freqEnd: 260, delay: 0, duration: 0.095, gain: 0.24 },
    { kind: 'tone', type: 'triangle', freqStart: 250, freqEnd: 185, delay: 0.09, duration: 0.13, gain: 0.24 },
  ],
  dash: [
    { kind: 'noise', filterFreqStart: 650, filterFreqEnd: 1650, q: 1.4, duration: 0.11, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 260, freqEnd: 430, duration: 0.09, gain: 0.14 },
  ],
  shiftEnd: [
    { kind: 'tone', type: 'sine', freqStart: 523.25, delay: 0, duration: 0.14, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 659.25, delay: 0.09, duration: 0.14, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 783.99, delay: 0.18, duration: 0.18, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: 1046.5, delay: 0.27, duration: 0.28, gain: 0.24 },
  ],
};

/**
 * Create a Web Audio API sound synthesizer with unlock-on-first-touch and
 * localStorage mute persistence (shared engine in `src/audio/sfxPlayer.ts`).
 */
export function createSfxPlayer(options: SfxPlayerOptions = {}): SfxPlayer {
  return createSharedSfxPlayer(MAP1_SOUNDS, { storageKey: DEFAULT_STORAGE_KEY, ...options });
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
