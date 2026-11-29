import { describe, expect, it } from 'vitest';
import { createCharacter, poseCharacter } from '../src/map1/characterMotion';
import { MAP1, Map1Session } from '../src/map1/Map1Session';
import { createMotionDriver } from '../src/map1/motionDriver';

describe('motionDriver', () => {
  it('keeps cargo/passenger arm mode during a dash', () => {
    for (const kind of ['customer', 'goods'] as const) {
      const session = new Map1Session(() => .99);
      const driver = createMotionDriver();
      driver.step(session, 0);

      const order = session.waiting.find(item => item.kind === kind)!;
      Object.assign(session.player, order.position);
      driver.step(session, 0);
      session.pickPlace();
      const picked = driver.step(session, 0, { pick: true });
      const expectedMode = kind === 'customer' ? 'passenger' : 'cargo';
      expect(picked.mode).toBe(expectedMode);

      session.update(.4, { x: 0, z: 0 });
      driver.step(session, .4);

      session.dash();
      const dashed = driver.step(session, 0, { dash: true });
      expect(dashed.dash).toBe(1);
      expect(dashed.mode).toBe(expectedMode);

      session.update(.05, { x: -1, z: 0 });
      const midDash = driver.step(session, .05);
      expect(midDash.dash).toBeGreaterThan(0);
      expect(midDash.mode).toBe(expectedMode);

      // Verify poseCharacter keeps carrying arms instead of switching to empty dash swing.
      const staff = createCharacter('ti');
      poseCharacter(staff, midDash);
      const shoulderWhileCarryingDash = staff.getObjectByName('shoulder-1')!.rotation.x;
      poseCharacter(staff, { ...midDash, dash: 0 });
      expect(shoulderWhileCarryingDash).toBe(staff.getObjectByName('shoulder-1')!.rotation.x);
      expect(staff.getObjectByName('body')!.rotation.x).not.toBe(0);
    }
  });

  it('keeps step phase continuous without resetting to zero on direction reversal', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    session.update(.1, { x: 1, z: 0 });
    const first = driver.step(session, .1);
    expect(first.stride).toBeGreaterThan(0);
    expect(first.phase).toBeGreaterThan(0);

    session.update(.1, { x: 1, z: 0 });
    const forward = driver.step(session, .1);
    expect(forward.phase).toBeGreaterThan(first.phase);

    // Reverse direction mid-stride.
    session.update(.1, { x: -1, z: 0 });
    const reversed = driver.step(session, .1);
    expect(reversed.stride).toBeGreaterThan(0);
    expect(reversed.phase).toBeGreaterThan(forward.phase);
    expect(reversed.phase - forward.phase).toBeCloseTo(forward.phase - first.phase, 5);

    // Turn perpendicular.
    session.update(.1, { x: 0, z: -1 });
    const turned = driver.step(session, .1);
    expect(turned.phase).toBeGreaterThan(reversed.phase);
  });

  it('resets stride to zero immediately when joystick is released and does not step when blocked at wall', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    session.update(.1, { x: 1, z: 0 });
    const moving = driver.step(session, .1);
    expect(moving.stride).toBeGreaterThan(0);
    const phaseBeforeStop = moving.phase;

    // Release joystick -> stride must drop to 0 immediately.
    session.update(.05, { x: 0, z: 0 });
    const stopped = driver.step(session, .05);
    expect(stopped.stride).toBe(0);
    expect(stopped.phase).toBe(phaseBeforeStop);

    // Push against arena boundary where player position does not change -> stride stays 0 and phase stays fixed.
    session.player.x = 3.58;
    driver.step(session, 0);
    session.update(.1, { x: 1, z: 0 });
    const blocked = driver.step(session, .1);
    expect(blocked.stride).toBe(0);
    expect(blocked.phase).toBe(phaseBeforeStop);
  });

  it('handles immediate pick right after drop without getting stuck in drop pose', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    const passenger = session.waiting.find(item => item.kind === 'customer')!;
    Object.assign(session.player, passenger.position);
    driver.step(session, 0);

    // Pick from belt.
    session.pickPlace();
    const picked = driver.step(session, 0, { pick: true });
    expect(picked.mode).toBe('passenger');
    expect(picked.transfer?.dropping).toBe(false);
    expect(picked.crouch).toBe(1);

    // Complete pickup transfer.
    session.update(.4, { x: 0, z: 0 });
    const carried = driver.step(session, .4);
    expect(carried.mode).toBe('passenger');
    expect(carried.crouch).toBe(0);
    expect(carried.transfer).toBeNull();

    // Move away from belt/vehicles so pickPlace drops onto floor.
    Object.assign(session.player, { x: 0, z: 0 });
    driver.step(session, 0);
    session.pickPlace();
    const dropping = driver.step(session, 0, { pick: true });
    expect(session.held).toBeNull();
    expect(session.onFloor).toContain(passenger);
    expect(dropping.mode).toBe('passenger');
    expect(dropping.transfer?.dropping).toBe(true);
    expect(dropping.crouch).toBe(0);

    // Advance partway through the 0.34s drop, then immediately pick back up.
    session.update(.1, { x: 0, z: 0 });
    const midDrop = driver.step(session, .1);
    expect(midDrop.crouch).toBeCloseTo(.1 / .34, 5);
    expect(midDrop.transfer?.dropping).toBe(true);

    session.pickPlace();
    const repicked = driver.step(session, 0, { pick: true });
    expect(session.held?.kind).toBe('order');
    expect(repicked.mode).toBe('passenger');
    expect(repicked.transfer?.dropping).toBe(false);
    expect(repicked.carried).toBe(passenger);
    expect(repicked.crouch).toBe(1);

    // Finish pickup transfer -> settles cleanly at crouch = 0, mode = passenger.
    session.update(.4, { x: 0, z: 0 });
    const settled = driver.step(session, .4);
    expect(settled.mode).toBe('passenger');
    expect(settled.crouch).toBe(0);
    expect(settled.transfer).toBeNull();
  });

  it('returns mode to empty at the exact moment a carried order expires', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    const passenger = session.waiting.find(item => item.kind === 'customer')!;
    Object.assign(session.player, passenger.position);
    driver.step(session, 0);

    session.pickPlace();
    const picked = driver.step(session, 0, { pick: true });
    expect(picked.mode).toBe('passenger');

    session.update(.4, { x: 0, z: 0 });
    const carrying = driver.step(session, .4);
    expect(carrying.mode).toBe('passenger');

    // Advance right before deadline -> still held and still passenger.
    const almost = passenger.deadline - session.elapsed - .1;
    session.update(almost, { x: 0, z: 0 });
    const beforeExpire = driver.step(session, almost);
    expect(session.held).not.toBeNull();
    expect(beforeExpire.mode).toBe('passenger');

    // Cross deadline -> Map1Session drops held order and motion returns to empty immediately.
    session.update(.15, { x: 0, z: 0 });
    const afterExpire = driver.step(session, .15);
    expect(session.held).toBeNull();
    expect(session.onFloor).not.toContain(passenger);
    expect(afterExpire.mode).toBe('empty');
    expect(afterExpire.carried).toBeNull();
    expect(afterExpire.transfer).toBeNull();
    expect(afterExpire.crouch).toBe(0);
  });

  it('keeps scrub at zero when act/scrub is pressed without a dirty vehicle in the wash bay', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    // Stand at empty wash bay and press Scrub.
    Object.assign(session.player, MAP1.wash.position);
    driver.step(session, 0);
    session.act();
    const emptyWash = driver.step(session, 0, { act: true });
    expect(emptyWash.scrub).toBe(0);

    // Spawn a dirty vehicle and place it in wash -> scrubbing decreases dirt and activates scrub.
    session.spawnVehicle('bike');
    Object.assign(session.player, MAP1.intake.position);
    driver.step(session, 0);
    session.pickPlace();
    driver.step(session, 0, { pick: true });

    Object.assign(session.player, MAP1.wash.position);
    driver.step(session, 0);
    session.pickPlace();
    driver.step(session, 0, { pick: true });

    const washVehicle = session.vehicles.find(v => v.station === 'wash')!;
    const initialDirt = washVehicle.model.dirt;
    expect(initialDirt).toBeGreaterThan(0);

    session.act();
    const scrubbing = driver.step(session, 0, { act: true });
    expect(washVehicle.model.dirt).toBeLessThan(initialDirt);
    expect(scrubbing.scrub).toBe(1);

    // Scrub decays to 0 after 0.25s.
    session.update(.3, { x: 0, z: 0 });
    const afterScrub = driver.step(session, .3);
    expect(afterScrub.scrub).toBe(0);

    // Scrub remaining dirt to 0, then press act again when already clean -> scrub stays 0.
    while (washVehicle.model.dirt > 0) {
      session.act();
      driver.step(session, 0, { act: true });
      session.update(.3, { x: 0, z: 0 });
      driver.step(session, .3);
    }
    session.act();
    const cleanWash = driver.step(session, 0, { act: true });
    expect(cleanWash.scrub).toBe(0);
  });

  it('does not trigger dash when dash is pressed during cooldown', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    session.dash();
    const firstDash = driver.step(session, 0, { dash: true });
    expect(firstDash.dash).toBe(1);

    session.update(.2, { x: 0, z: 0 });
    const afterDash = driver.step(session, .2);
    expect(afterDash.dash).toBe(0);
    expect(session.dashReady).toBe(false);

    session.dash();
    const rejectedDash = driver.step(session, 0, { dash: true });
    expect(rejectedDash.dash).toBe(0);
  });

  it('uses heavy cadence and flag when carrying cow', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    // Advance until cow arrives (6th arrival = 4 * 8s = 32s).
    session.update(32, { x: 0, z: 0 });
    driver.step(session, 32);

    const cow = session.waiting.find(item => item.style === 'cow')!;
    Object.assign(session.player, cow.position);
    driver.step(session, 0);
    session.pickPlace();
    const picked = driver.step(session, 0, { pick: true });
    expect(picked.mode).toBe('cargo');
    expect(picked.heavy).toBe(true);

    session.update(.1, { x: -1, z: 0 });
    const walked = driver.step(session, .1);
    const travel = 3.6 * .1;
    expect(walked.phase).toBeCloseTo(travel * 6.2, 4);
  });
});
