import { describe, expect, it } from 'vitest';
import { MAP1, Map1Session } from '../src/map1/Map1Session';
import { computeCameraShake, createOverchargeTracker } from '../src/map1/overchargeFx';

function placeLowBatteryBikeOnCharger(session: Map1Session) {
  session.spawnVehicle('bike');
  Object.assign(session.player, MAP1.intake.position);
  session.pickPlace();
  Object.assign(session.player, MAP1.charger.position);
  session.pickPlace();
  return session.vehicles[0];
}

describe('overchargeFx', () => {
  it('tracks charging -> 3s grace warning -> smoke-to-fire escalation -> stop on pickup', () => {
    // 0.50 roll -> clean vehicle with 0% battery
    const session = new Map1Session(() => 0.5);
    const tracker = createOverchargeTracker();
    const bike = placeLowBatteryBikeOnCharger(session);

    const charging = tracker.step(session);
    const chargingState = charging.vehicles.get(bike.id)!;
    expect(charging.chargerPhase).toBe('charging');
    expect(chargingState.phase).toBe('charging');
    expect(chargingState.smokeIntensity).toBe(0);
    expect(chargingState.fireIntensity).toBe(0);
    expect(charging.shake).toEqual({ x: 0, y: 0, z: 0 });

    // 8s reaches 100% battery and enters 3s grace warning (no fire, no shake yet)
    session.update(8, { x: 0, z: 0 });
    const warnStart = tracker.step(session);
    const warnStartState = warnStart.vehicles.get(bike.id)!;
    expect(warnStart.chargerPhase).toBe('warning');
    expect(warnStartState.phase).toBe('warning');
    expect(warnStartState.graceSecondsLeft).toBe(3);
    expect(warnStartState.smokeIntensity).toBeGreaterThan(0);
    expect(warnStartState.fireIntensity).toBe(0);
    expect(warnStart.shake).toEqual({ x: 0, y: 0, z: 0 });

    // 2.1s into grace -> countdown at 1s, warning smoke intensifies
    session.update(2.1, { x: 0, z: 0 });
    const warnLate = tracker.step(session);
    const warnLateState = warnLate.vehicles.get(bike.id)!;
    expect(warnLateState.phase).toBe('warning');
    expect(warnLateState.graceSecondsLeft).toBe(1);
    expect(warnLateState.smokeIntensity).toBeGreaterThan(warnStartState.smokeIntensity);
    expect(warnLateState.fireIntensity).toBe(0);

    // Cross 3s grace -> enters overcharged: smoke spikes and camera shake begins immediately
    session.update(1.0, { x: 0, z: 0 });
    const overStart = tracker.step(session);
    const overStartState = overStart.vehicles.get(bike.id)!;
    expect(overStart.chargerPhase).toBe('overcharged');
    expect(overStartState.phase).toBe('overcharged');
    expect(overStartState.smokeIntensity).toBeGreaterThanOrEqual(0.7);
    expect(overStartState.fireIntensity).toBeCloseTo(0, 5);
    expect(Math.hypot(overStart.shake.x, overStart.shake.z)).toBeGreaterThan(0);

    // 2.2s later -> smoke -> fire escalates to full intensity
    session.update(2.2, { x: 0, z: 0 });
    const overFire = tracker.step(session);
    const overFireState = overFire.vehicles.get(bike.id)!;
    expect(overFireState.fireIntensity).toBe(1);
    expect(overFireState.smokeIntensity).toBe(1);
    expect(Math.hypot(overFire.shake.x, overFire.shake.z)).toBeGreaterThan(0);

    // Picking up the vehicle immediately stops overcharge FX and camera shake
    session.pickPlace();
    const pickedUp = tracker.step(session);
    const pickedState = pickedUp.vehicles.get(bike.id)!;
    expect(pickedUp.chargerPhase).toBe('idle');
    expect(pickedState.phase).toBe('idle');
    expect(pickedState.smokeIntensity).toBe(0);
    expect(pickedState.fireIntensity).toBe(0);
    expect(pickedUp.shake).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('suppresses camera shake when reducedMotion is enabled or session is paused', () => {
    const session = new Map1Session(() => 0.5);
    const tracker = createOverchargeTracker();
    placeLowBatteryBikeOnCharger(session);
    session.update(12, { x: 0, z: 0 });

    const reduced = tracker.step(session, { running: true, reducedMotion: true });
    expect(reduced.chargerPhase).toBe('overcharged');
    expect(reduced.maxFireIntensity).toBe(0);
    expect(reduced.shake).toEqual({ x: 0, y: 0, z: 0 });

    const paused = tracker.step(session, { running: false, reducedMotion: false });
    expect(paused.shake).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('resets overcharge age when a new session begins', () => {
    const first = new Map1Session(() => 0.5);
    const tracker = createOverchargeTracker();
    placeLowBatteryBikeOnCharger(first);
    first.update(11.5, { x: 0, z: 0 });
    tracker.step(first);
    first.update(2.0, { x: 0, z: 0 });
    expect(tracker.step(first).maxFireIntensity).toBeGreaterThan(0.5);

    const second = new Map1Session(() => 0.5);
    const bike2 = placeLowBatteryBikeOnCharger(second);
    second.update(11.1, { x: 0, z: 0 });
    const fresh = tracker.step(second);
    expect(fresh.vehicles.get(bike2.id)!.overchargeAge).toBe(0);
    expect(fresh.vehicles.get(bike2.id)!.fireIntensity).toBe(0);
  });

  it('computes bounded deterministic shake offsets only for positive fire intensity', () => {
    expect(computeCameraShake(1.5, 0, false)).toEqual({ x: 0, y: 0, z: 0 });
    expect(computeCameraShake(1.5, 1, true)).toEqual({ x: 0, y: 0, z: 0 });
    const a = computeCameraShake(1.23, 0.8, false);
    const b = computeCameraShake(1.23, 0.8, false);
    expect(a).toEqual(b);
    expect(Math.abs(a.x)).toBeLessThanOrEqual(0.11);
    expect(Math.abs(a.z)).toBeLessThanOrEqual(0.11);
    expect(a.y).toBe(0);
  });
});
