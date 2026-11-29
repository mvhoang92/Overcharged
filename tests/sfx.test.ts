import { describe, expect, it } from 'vitest';
import { MAP1, Map1Session } from '../src/map1/Map1Session';
import { createOverchargeTracker } from '../src/map1/overchargeFx';
import {
  captureSfxSnapshot,
  createSfxDriver,
  createSfxPlayer,
  detectSfxEvents,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioNodeLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike,
  type SfxEvent,
  type StorageLike,
} from '../src/map1/sfx';

interface MockAudioRecorder {
  context: AudioContextLike;
  oscillatorsStarted: number;
  noiseStarted: number;
  masterGain: GainNodeLike;
  resumeCalls: number;
}

function createMockAudioContext(): MockAudioRecorder {
  let oscillatorsStarted = 0;
  let noiseStarted = 0;
  let resumeCalls = 0;

  const makeParam = (initial = 0): AudioParamLike => ({
    value: initial,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
  });

  const destination: AudioNodeLike = { connect: () => {} };
  const masterGain: GainNodeLike = {
    gain: makeParam(1),
    connect: () => {},
  };
  let createdFirstGain = false;

  const context: AudioContextLike = {
    currentTime: 0,
    sampleRate: 44100,
    state: 'suspended',
    destination,
    resume() {
      resumeCalls += 1;
      (context as { state: string }).state = 'running';
      return Promise.resolve();
    },
    createGain(): GainNodeLike {
      if (!createdFirstGain) {
        createdFirstGain = true;
        return masterGain;
      }
      return { gain: makeParam(1), connect: () => {} };
    },
    createOscillator(): OscillatorNodeLike {
      return {
        type: 'sine',
        frequency: makeParam(440),
        connect: () => {},
        start() {
          oscillatorsStarted += 1;
        },
        stop: () => {},
      };
    },
    createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
      const channelData = new Float32Array(length);
      return {
        length,
        numberOfChannels: channels,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: () => channelData,
        copyFromChannel: () => {},
        copyToChannel: () => {},
      } as unknown as AudioBuffer;
    },
    createBufferSource(): AudioBufferSourceNodeLike {
      return {
        buffer: null,
        connect: () => {},
        start() {
          noiseStarted += 1;
        },
        stop: () => {},
      };
    },
    createBiquadFilter(): BiquadFilterNodeLike {
      return {
        type: 'bandpass',
        frequency: makeParam(1000),
        Q: makeParam(1),
        connect: () => {},
      };
    },
  };

  return {
    context,
    get oscillatorsStarted() {
      return oscillatorsStarted;
    },
    get noiseStarted() {
      return noiseStarted;
    },
    masterGain,
    get resumeCalls() {
      return resumeCalls;
    },
  };
}

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe('detectSfxEvents & createSfxDriver', () => {
  it('emits pick, scrub, place, charged, overcharge, deliver, miss, dash, and shiftEnd once per real transition', () => {
    // random = 0.99 => vehicle starts dirty (100%) and low battery (20%).
    const session = new Map1Session(() => 0.99);
    const overcharge = createOverchargeTracker();
    const played: SfxEvent[] = [];
    const driver = createSfxDriver({
      unlock: () => {},
      play: event => played.push(event),
      isMuted: () => false,
      setMuted: () => {},
      toggleMuted: () => false,
      isUnlocked: () => true,
    });

    const step = () => driver.step(session, overcharge.step(session).chargerPhase);

    // Baseline frame emits nothing.
    expect(step()).toEqual([]);

    // Spawn and pick up vehicle -> 'pick' once.
    session.spawnVehicle('bike');
    expect(step()).toEqual([]);
    Object.assign(session.player, MAP1.intake.position);
    session.pickPlace();
    expect(step()).toEqual(['pick']);
    expect(step()).toEqual([]);

    // Place vehicle at wash -> 'place' once.
    Object.assign(session.player, MAP1.wash.position);
    session.pickPlace();
    expect(step()).toEqual(['place']);

    // Scrub down to 0% -> 'scrub' on each real dirt reduction, nothing once clean.
    while (session.vehicles[0].model.dirt > 0) {
      session.act();
      expect(step()).toEqual(['scrub']);
    }
    session.act(); // Already clean -> rejected.
    expect(step()).toEqual([]);

    // Pick clean bike and place on charger -> 'pick' then 'place'.
    session.pickPlace();
    expect(step()).toEqual(['pick']);
    Object.assign(session.player, MAP1.charger.position);
    session.pickPlace();
    expect(step()).toEqual(['place']);

    // Charge partially -> still charging, no sound.
    session.update(2, { x: 0, z: 0 });
    expect(step()).toEqual([]);

    // Reach 100% battery -> 'charged' bell once, no repeat during grace warning.
    session.update(6, { x: 0, z: 0 });
    expect(step()).toEqual(['charged']);
    session.update(1, { x: 0, z: 0 });
    expect(step()).toEqual([]);

    // Cross 3s grace into overcharge -> 'overcharge' warning once, no repeat on later frames.
    session.update(2.2, { x: 0, z: 0 });
    expect(step()).toEqual(['overcharge']);
    session.update(0.5, { x: 0, z: 0 });
    expect(step()).toEqual([]);

    // Pick bike off charger -> 'pick'.
    session.pickPlace();
    expect(step()).toEqual(['pick']);

    // Place bike on floor, dash, pick bike customer order, load, export -> 'place', 'dash', 'pick', 'place', 'deliver'.
    Object.assign(session.player, { x: 0, z: 1 });
    session.pickPlace();
    expect(step()).toEqual(['place']);

    session.dash();
    expect(step()).toEqual(['dash']);
    session.update(0.05, { x: 1, z: 0 });
    expect(step()).toEqual([]);

    const bikeOrder = session.waiting.find(order => order.vehicleType === 'bike')!;
    Object.assign(session.player, bikeOrder.position);
    session.pickPlace();
    expect(step()).toEqual(['pick']);

    const bike = session.vehicles[0];
    Object.assign(session.player, bike.position);
    session.pickPlace();
    expect(step()).toEqual(['place']);

    session.pickPlace();
    expect(step()).toEqual(['pick']);
    Object.assign(session.player, MAP1.export.position);
    session.pickPlace();
    expect(step()).toEqual(['deliver']);
    expect(session.delivered).toBe(1);

    // Let remaining orders expire -> 'miss' once when missed increments.
    const nextDeadline = Math.min(...session.waiting.map(order => order.deadline));
    const dtToExpire = nextDeadline - session.elapsed + 0.05;
    session.update(dtToExpire, { x: 0, z: 0 });
    expect(step()).toEqual(['miss']);

    // Advance to shift end -> 'shiftEnd' once, never repeats on subsequent frames.
    session.update(session.timeLeft, { x: 0, z: 0 });
    expect(session.timeLeft).toBe(0);
    expect(step()).toContain('shiftEnd');
    expect(step()).toEqual([]);

    expect(played).toContain('pick');
    expect(played).toContain('place');
    expect(played).toContain('scrub');
    expect(played).toContain('charged');
    expect(played).toContain('overcharge');
    expect(played).toContain('deliver');
    expect(played).toContain('miss');
    expect(played).toContain('dash');
    expect(played).toContain('shiftEnd');
  });

  it('does not emit sounds on rejected actions or on held-order expiration', () => {
    const session = new Map1Session(() => 0.99);
    const overcharge = createOverchargeTracker();
    let prev = captureSfxSnapshot(session, overcharge.step(session).chargerPhase);

    const check = () => {
      const phase = overcharge.step(session).chargerPhase;
      const events = detectSfxEvents(prev, session, phase);
      prev = captureSfxSnapshot(session, phase);
      return events;
    };

    // Empty-handed pick far from anything -> rejected.
    Object.assign(session.player, { x: 0, z: 0 });
    session.pickPlace();
    expect(check()).toEqual([]);

    // Scrub without vehicle at wash -> rejected.
    session.act();
    expect(check()).toEqual([]);

    // Spawn dirty bike, try placing on charger (rejected) and export (rejected).
    session.spawnVehicle('bike');
    Object.assign(session.player, MAP1.intake.position);
    session.pickPlace();
    expect(check()).toEqual(['pick']);

    Object.assign(session.player, MAP1.charger.position);
    session.pickPlace(); // Dirty vehicle cannot enter charger.
    expect(session.held?.kind).toBe('vehicle');
    expect(check()).toEqual([]);

    Object.assign(session.player, MAP1.export.position);
    session.pickPlace(); // Unready vehicle cannot export.
    expect(session.held?.kind).toBe('vehicle');
    expect(check()).toEqual([]);

    // Dash cooldown rejection.
    session.dash();
    expect(check()).toEqual(['dash']);
    session.dash();
    expect(check()).toEqual([]);

    // Drop bike, pick an order and let it expire while held -> emits 'miss', NOT 'place'.
    Object.assign(session.player, { x: 0, z: 0 });
    session.pickPlace();
    expect(check()).toEqual(['place']);

    const order = session.waiting[0];
    Object.assign(session.player, order.position);
    session.pickPlace();
    expect(check()).toEqual(['pick']);

    const toExpire = order.deadline - session.elapsed + 0.05;
    session.update(toExpire, { x: 0, z: 0 });
    expect(session.held).toBeNull();
    expect(check()).toEqual(['miss']);
  });

  it('returns empty events when session resets or changes', () => {
    const first = new Map1Session(() => 0.5);
    const second = new Map1Session(() => 0.5);
    const prev = captureSfxSnapshot(first, 'idle');
    second.spawnVehicle('bike');
    Object.assign(second.player, MAP1.intake.position);
    second.pickPlace();
    expect(detectSfxEvents(prev, second, 'idle')).toEqual([]);
  });
});

describe('createSfxPlayer', () => {
  it('unlocks AudioContext only on first touch, synthesizes all events, and respects mute + storage', () => {
    let contextCreated = 0;
    const mock = createMockAudioContext();
    const storage = createMemoryStorage();
    const sfx = createSfxPlayer({
      storage,
      createContext: () => {
        contextCreated += 1;
        return mock.context;
      },
    });

    expect(sfx.isMuted()).toBe(false);
    expect(sfx.isUnlocked()).toBe(false);

    // Before first touch: must NOT create AudioContext or play sound.
    sfx.play('deliver');
    expect(contextCreated).toBe(0);
    expect(mock.oscillatorsStarted).toBe(0);

    // Unlock on first touch (#start).
    sfx.unlock();
    expect(sfx.isUnlocked()).toBe(true);
    expect(contextCreated).toBe(1);
    expect(mock.resumeCalls).toBe(1);

    const events: SfxEvent[] = [
      'pick', 'place', 'scrub', 'charged', 'overcharge', 'deliver', 'miss', 'dash', 'shiftEnd',
    ];
    for (const event of events) {
      sfx.play(event);
    }
    expect(mock.oscillatorsStarted).toBeGreaterThan(0);
    expect(mock.noiseStarted).toBe(2); // scrub + dash

    // Muting stops playback and persists in storage.
    const countBeforeMute = mock.oscillatorsStarted;
    expect(sfx.toggleMuted()).toBe(true);
    expect(sfx.isMuted()).toBe(true);
    expect(storage.data['overcharged:map1:muted']).toBe('1');
    expect(mock.masterGain.gain.value).toBe(0);

    sfx.play('deliver');
    expect(mock.oscillatorsStarted).toBe(countBeforeMute);

    // Unmuting restores gain and persists.
    expect(sfx.toggleMuted()).toBe(false);
    expect(storage.data['overcharged:map1:muted']).toBe('0');
    expect(mock.masterGain.gain.value).toBeGreaterThan(0);

    // Reloading reads persisted mute flag.
    sfx.setMuted(true);
    const reloaded = createSfxPlayer({ storage, createContext: () => mock.context });
    expect(reloaded.isMuted()).toBe(true);
  });

  it('never crashes when Web Audio API or storage is unavailable or throws', () => {
    const brokenStorage: StorageLike = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('quota');
      },
    };

    const noAudio = createSfxPlayer({
      storage: brokenStorage,
      createContext: () => null,
    });
    expect(() => noAudio.unlock()).not.toThrow();
    expect(() => noAudio.play('charged')).not.toThrow();
    expect(() => noAudio.toggleMuted()).not.toThrow();
    expect(noAudio.isMuted()).toBe(true);

    const throwingAudio = createSfxPlayer({
      storage: null,
      createContext: () => {
        throw new Error('AudioContext unsupported');
      },
    });
    expect(() => throwingAudio.unlock()).not.toThrow();
    expect(() => throwingAudio.play('overcharge')).not.toThrow();
  });
});
