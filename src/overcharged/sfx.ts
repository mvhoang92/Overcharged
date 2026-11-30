import { createSfxPlayer, type SfxPlayer, type SfxPlayerOptions, type SoundTable } from '../audio/sfxPlayer';
import type { GameEvent, Held, SlotKind } from './sim';

/** Every sound the station game can make. Synthesized, no audio files. */
export type OcSound =
  | 'pick' | 'place' | 'stow' | 'attach'
  | 'scrub' | 'repair' | 'fixed' | 'charged'
  | 'smoke' | 'fire' | 'spray' | 'extinguished'
  | 'throw' | 'throwMiss' | 'reject' | 'dash'
  | 'order' | 'served' | 'expired' | 'towed'
  | 'start' | 'tutorialDone' | 'endGreat' | 'endOk' | 'endFail';

const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5;

/** Sound design. pick/place/scrub/charged/smoke/served/expired/dash/end reuse map1's tuned recipes. */
export const OC_SOUNDS: SoundTable<OcSound> = {
  pick: [{ kind: 'tone', type: 'sine', freqStart: 390, freqEnd: 620, duration: 0.065, gain: 0.28 }],
  place: [{ kind: 'tone', type: 'triangle', freqStart: 340, freqEnd: 210, duration: 0.075, gain: 0.28 }],
  stow: [{ kind: 'tone', type: 'triangle', freqStart: 420, freqEnd: 300, duration: 0.06, gain: 0.22 }],
  attach: [ // click-snap of a strap / latch
    { kind: 'noise', filterFreqStart: 3200, q: 4, duration: 0.03, gain: 0.2 },
    { kind: 'tone', type: 'square', freqStart: 880, freqEnd: 1320, delay: 0.01, duration: 0.05, gain: 0.08 },
  ],
  scrub: [
    { kind: 'noise', filterFreqStart: 1700, filterFreqEnd: 2400, q: 1.8, duration: 0.075, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 640, freqEnd: 880, duration: 0.065, gain: 0.1 },
  ],
  repair: [ // wrench clank
    { kind: 'noise', filterFreqStart: 3400, q: 9, duration: 0.05, gain: 0.22 },
    { kind: 'tone', type: 'square', freqStart: 620, freqEnd: 560, duration: 0.05, gain: 0.07 },
    { kind: 'tone', type: 'triangle', freqStart: 1240, delay: 0.01, duration: 0.09, gain: 0.1 },
  ],
  fixed: [
    { kind: 'tone', type: 'sine', freqStart: G5, duration: 0.08, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 1174.66, delay: 0.07, duration: 0.18, gain: 0.24 },
  ],
  charged: [ // "chuông báo" at 100%
    { kind: 'tone', type: 'sine', freqStart: C6, duration: 0.18, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: E6, delay: 0.075, duration: 0.26, gain: 0.26 },
  ],
  smoke: [ // overcharge warning: double beep
    { kind: 'tone', type: 'triangle', freqStart: 540, freqEnd: 430, duration: 0.09, gain: 0.28 },
    { kind: 'tone', type: 'triangle', freqStart: 540, freqEnd: 430, delay: 0.11, duration: 0.11, gain: 0.28 },
  ],
  fire: [ // whoomp
    { kind: 'noise', filterFreqStart: 380, filterFreqEnd: 1300, q: 0.8, duration: 0.35, gain: 0.3 },
    { kind: 'tone', type: 'sawtooth', freqStart: 160, freqEnd: 80, duration: 0.3, gain: 0.1 },
  ],
  spray: [{ kind: 'noise', filterFreqStart: 2600, filterFreqEnd: 3400, q: 0.7, duration: 0.16, gain: 0.12 }],
  extinguished: [
    { kind: 'noise', filterFreqStart: 1800, filterFreqEnd: 500, q: 0.9, duration: 0.32, gain: 0.14 },
    { kind: 'tone', type: 'triangle', freqStart: 700, freqEnd: 500, delay: 0.05, duration: 0.12, gain: 0.18 },
  ],
  throw: [ // whoosh
    { kind: 'noise', filterFreqStart: 900, filterFreqEnd: 2200, q: 1.2, duration: 0.12, gain: 0.16 },
    { kind: 'tone', type: 'sine', freqStart: 500, freqEnd: 800, duration: 0.08, gain: 0.08 },
  ],
  throwMiss: [{ kind: 'tone', type: 'sine', freqStart: 190, freqEnd: 90, delay: 0.32, duration: 0.14, gain: 0.26 }], // thud on the floor
  reject: [
    { kind: 'tone', type: 'square', freqStart: 210, freqEnd: 180, duration: 0.07, gain: 0.1 },
    { kind: 'tone', type: 'square', freqStart: 210, freqEnd: 170, delay: 0.09, duration: 0.09, gain: 0.1 },
  ],
  dash: [
    { kind: 'noise', filterFreqStart: 650, filterFreqEnd: 1650, q: 1.4, duration: 0.11, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: 260, freqEnd: 430, duration: 0.09, gain: 0.14 },
  ],
  order: [ // app notification "ting-ting"
    { kind: 'tone', type: 'sine', freqStart: 880, duration: 0.07, gain: 0.18 },
    { kind: 'tone', type: 'sine', freqStart: E6, delay: 0.07, duration: 0.12, gain: 0.2 },
  ],
  served: [ // arpeggio + a friendly double horn as the car leaves
    { kind: 'tone', type: 'sine', freqStart: C5, duration: 0.11, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: E5, delay: 0.055, duration: 0.12, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: G5, delay: 0.11, duration: 0.18, gain: 0.26 },
    { kind: 'tone', type: 'square', freqStart: 440, delay: 0.32, duration: 0.07, gain: 0.05 },
    { kind: 'tone', type: 'square', freqStart: 554.37, delay: 0.32, duration: 0.07, gain: 0.05 },
    { kind: 'tone', type: 'square', freqStart: 440, delay: 0.43, duration: 0.09, gain: 0.05 },
    { kind: 'tone', type: 'square', freqStart: 554.37, delay: 0.43, duration: 0.09, gain: 0.05 },
  ],
  expired: [
    { kind: 'tone', type: 'triangle', freqStart: 330, freqEnd: 260, duration: 0.095, gain: 0.24 },
    { kind: 'tone', type: 'triangle', freqStart: 250, freqEnd: 185, delay: 0.09, duration: 0.13, gain: 0.24 },
  ],
  towed: [ // tow-truck engine grumble
    { kind: 'tone', type: 'sawtooth', freqStart: 110, freqEnd: 70, duration: 0.4, gain: 0.08 },
    { kind: 'tone', type: 'triangle', freqStart: 300, freqEnd: 200, duration: 0.12, gain: 0.16 },
  ],
  start: [
    { kind: 'tone', type: 'triangle', freqStart: C5, duration: 0.09, gain: 0.2 },
    { kind: 'tone', type: 'triangle', freqStart: E5, delay: 0.09, duration: 0.09, gain: 0.2 },
    { kind: 'tone', type: 'triangle', freqStart: G5, delay: 0.18, duration: 0.14, gain: 0.22 },
  ],
  tutorialDone: [
    { kind: 'tone', type: 'sine', freqStart: C5, duration: 0.14, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: E5, delay: 0.09, duration: 0.14, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: G5, delay: 0.18, duration: 0.18, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: C6, delay: 0.27, duration: 0.28, gain: 0.24 },
  ],
  endGreat: [
    { kind: 'tone', type: 'sine', freqStart: C5, duration: 0.14, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: E5, delay: 0.09, duration: 0.14, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: G5, delay: 0.18, duration: 0.18, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: C6, delay: 0.27, duration: 0.28, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: E6, delay: 0.4, duration: 0.34, gain: 0.2 },
  ],
  endOk: [
    { kind: 'tone', type: 'sine', freqStart: C5, duration: 0.11, gain: 0.22 },
    { kind: 'tone', type: 'sine', freqStart: E5, delay: 0.1, duration: 0.12, gain: 0.24 },
    { kind: 'tone', type: 'sine', freqStart: G5, delay: 0.2, duration: 0.22, gain: 0.26 },
  ],
  endFail: [
    { kind: 'tone', type: 'triangle', freqStart: 392, freqEnd: 370, duration: 0.16, gain: 0.22 },
    { kind: 'tone', type: 'triangle', freqStart: 330, freqEnd: 300, delay: 0.16, duration: 0.26, gain: 0.22 },
  ],
};

/** Sound for a simulation event (null = silent; grabs/taps are sounded by the input layer). */
export function soundForEvent(e: GameEvent): OcSound | null {
  switch (e.type) {
    case 'served': return 'served';
    case 'returned': return 'towed';
    case 'expired': return 'expired';
    case 'newOrder': return 'order';
    case 'tutorialDone': return 'tutorialDone';
    case 'reject': return 'reject';
    case 'fire': return 'fire';
    case 'extinguished': return 'extinguished';
    case 'throw': return 'throw';
    default: return null;
  }
}

/**
 * Sound for a CẦM press, from what the hands held before/after. `eventSounded`
 * = the press already produced a sim event with its own sound (reject, served,
 * towed), so stay quiet to avoid double sounds.
 */
export function grabSound(before: Held, after: Held, eventSounded: boolean, targetKind?: SlotKind): OcSound | null {
  if (eventSounded) return null;
  if (!before && after) return 'pick';
  if (before?.type === 'item' && after?.type === 'item' && after.kind !== before.kind) return 'attach'; // swapped onto a full vehicle
  if (before && !after) {
    if (before.type === 'item') return targetKind === 'crate' ? 'stow' : 'attach';
    return 'place';
  }
  return null;
}

/** Sound for a THAO TÁC tap, from the targeted vehicle's dirt/repair before and after. */
export function tapSound(
  before: { dirt: number; broken: boolean; repair: number } | null,
  after: { dirt: number; broken: boolean; repair: number } | null,
): OcSound | null {
  if (!before || !after) return null;
  if (after.dirt < before.dirt) return 'scrub';
  if (before.broken && !after.broken) return 'fixed';
  if (after.repair > before.repair) return 'repair';
  return null;
}

/** End-of-shift jingle by stars earned (max 5). */
export function endSound(stars: number): OcSound {
  return stars >= 3 ? 'endGreat' : stars >= 1 ? 'endOk' : 'endFail';
}

export function createOcSfx(options: SfxPlayerOptions = {}): SfxPlayer<OcSound> {
  return createSfxPlayer(OC_SOUNDS, { storageKey: 'overcharged:muted', ...options });
}
