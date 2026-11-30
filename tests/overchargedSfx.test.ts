import { describe, expect, it } from 'vitest';
import type { AudioContextLike, AudioParamLike, StorageLike } from '../src/audio/sfxPlayer';
import { createOcSfx, endSound, grabSound, OC_SOUNDS, soundForEvent, tapSound, type OcSound } from '../src/overcharged/sfx';
import { createState, target, useTap, type GameEvent, type Slot, type State } from '../src/overcharged/sim';

function mockContext() {
  const rec = { tones: 0, noises: 0, resumes: 0, state: 'suspended' as string };
  const param = (): AudioParamLike => ({ value: 0, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} });
  const node = { connect: () => {} };
  const ctx: AudioContextLike = {
    currentTime: 0, sampleRate: 8000, destination: node,
    get state() { return rec.state; },
    resume: () => { rec.resumes++; rec.state = 'running'; },
    createGain: () => ({ ...node, gain: param() }),
    createOscillator: () => ({ ...node, type: 'sine', frequency: param(), start: () => { rec.tones++; }, stop: () => {} }),
    createBuffer: (_c, len) => ({ getChannelData: () => new Float32Array(len) }) as unknown as AudioBuffer,
    createBufferSource: () => ({ ...node, buffer: null, start: () => { rec.noises++; }, stop: () => {} }),
    createBiquadFilter: () => ({ ...node, type: 'bandpass', frequency: param(), Q: param() }),
  };
  return { ctx, rec };
}
const memStorage = (): StorageLike & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
};

describe('overcharged sfx', () => {
  it('every sound plays its layers once unlocked; nothing plays before unlock or while muted', () => {
    const { ctx, rec } = mockContext();
    const sfx = createOcSfx({ storage: memStorage(), createContext: () => ctx });
    sfx.play('served');
    expect(rec.tones + rec.noises).toBe(0); // locked until first gesture
    sfx.unlock();
    expect(rec.resumes).toBe(1);
    for (const name of Object.keys(OC_SOUNDS) as OcSound[]) {
      const before = rec.tones + rec.noises;
      sfx.play(name);
      expect(rec.tones + rec.noises - before, name).toBe(OC_SOUNDS[name].length);
    }
    sfx.setMuted(true);
    const n = rec.tones + rec.noises;
    sfx.play('fire');
    expect(rec.tones + rec.noises).toBe(n);
  });

  it('mute persists under its own key, separate from map1', () => {
    const storage = memStorage();
    createOcSfx({ storage, createContext: () => null }).toggleMuted();
    expect(storage.data['overcharged:muted']).toBe('1');
    expect(storage.data['overcharged:map1:muted']).toBeUndefined();
    expect(createOcSfx({ storage, createContext: () => null }).isMuted()).toBe(true);
  });

  it('resumes an interrupted (iOS) context on play', () => {
    const { ctx, rec } = mockContext();
    const sfx = createOcSfx({ storage: null, createContext: () => ctx });
    sfx.unlock();
    rec.state = 'interrupted';
    sfx.play('pick');
    expect(rec.resumes).toBe(2);
  });

  it('maps sim events to sounds', () => {
    const cases: [GameEvent['type'], OcSound | null][] = [
      ['served', 'served'], ['returned', 'towed'], ['expired', 'expired'], ['newOrder', 'order'],
      ['reject', 'reject'], ['fire', 'fire'], ['extinguished', 'extinguished'], ['throw', 'throw'], ['tutorialDone', 'tutorialDone'],
    ];
    for (const [type, snd] of cases) expect(soundForEvent({ type } as GameEvent)).toBe(snd);
  });

  it('grab sounds: pick, place, attach, stow, and silence when the sim already sounded', () => {
    const veh = { type: 'vehicle', id: 1 } as const, helmet = { type: 'item', kind: 'helmet' } as const;
    expect(grabSound(null, veh, false)).toBe('pick');
    expect(grabSound(veh, null, false)).toBe('place');
    expect(grabSound(helmet, null, false, 'gate')).toBe('attach');
    expect(grabSound(helmet, null, false, 'crate')).toBe('stow');
    expect(grabSound(helmet, { type: 'item', kind: 'box' }, false, 'wash')).toBe('attach'); // swapped on a full vehicle
    expect(grabSound(veh, null, true)).toBeNull(); // served / towed / rejected
    expect(grabSound(null, null, false)).toBeNull();
  });

  it('tap sounds follow real progress on the station in front of the player', () => {
    const st: State = createState(1);
    const wash = st.slots.find(s => s.kind === 'wash') as Slot;
    st.vehicles.set(9, { id: 9, kind: 'bike', dirt: 1, battery: 1, broken: true, repair: 0, items: [], overcharge: 0 });
    wash.vehicle = 9;
    st.player.x = wash.x + wash.w / 2 + .3; st.player.z = wash.z; st.player.face = -Math.PI / 2;
    expect(target(st)?.id).toBe(wash.id);
    const v = st.vehicles.get(9)!;
    const snap = () => ({ dirt: v.dirt, broken: v.broken, repair: v.repair });
    const b = snap(); useTap(st);
    expect(tapSound(b, snap())).toBe('scrub');
    expect(tapSound({ dirt: 0, broken: true, repair: .5 }, { dirt: 0, broken: true, repair: .625 })).toBe('repair');
    expect(tapSound({ dirt: 0, broken: true, repair: .875 }, { dirt: 0, broken: false, repair: 0 })).toBe('fixed');
    expect(tapSound(b, b)).toBeNull();
    expect(tapSound(null, null)).toBeNull();
  });

  it('end jingle by stars', () => {
    expect(endSound(0)).toBe('endFail');
    expect(endSound(2)).toBe('endOk');
    expect(endSound(5)).toBe('endGreat');
  });
});
