import { describe, expect, it } from 'vitest';
import { createCharacter, poseCharacter } from '../src/map1/characterMotion';
import { MAP1, Map1Session } from '../src/map1/Map1Session';
import { createMotionDriver, type MotionDriver } from '../src/map1/motionDriver';

function pickPlaceAt(session: Map1Session, driver: MotionDriver, point: { x: number; z: number }) {
  Object.assign(session.player, point);
  driver.step(session, 0);
  session.pickPlace();
  return driver.step(session, 0, { pick: true });
}

function placeBikeAtWash(session: Map1Session, driver: MotionDriver) {
  session.spawnVehicle('bike');
  pickPlaceAt(session, driver, MAP1.intake.position);
  pickPlaceAt(session, driver, MAP1.wash.position);
}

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

  it('uses cargo mode with no carried order or transfer while holding a vehicle', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    session.spawnVehicle('bike');
    const picked = pickPlaceAt(session, driver, MAP1.intake.position);
    expect(session.held?.kind).toBe('vehicle');
    expect(picked.mode).toBe('cargo');
    expect(picked.carried).toBeNull();
    expect(picked.transfer).toBeNull();
    expect(picked.crouch).toBe(0);
    expect(picked.heavy).toBe(false);

    session.update(.1, { x: 1, z: 0 });
    const moving = driver.step(session, .1);
    expect(moving.mode).toBe('cargo');
    expect(moving.carried).toBeNull();
    expect(moving.transfer).toBeNull();

    const placed = pickPlaceAt(session, driver, { x: 0, z: 0 });
    expect(session.held).toBeNull();
    expect(placed.mode).toBe('empty');
    expect(placed.carried).toBeNull();
    expect(placed.transfer).toBeNull();
  });

  it('returns to empty immediately without a drop transfer when throwing an order with act()', () => {
    for (const kind of ['customer', 'goods'] as const) {
      const session = new Map1Session(() => .99);
      const driver = createMotionDriver();
      driver.step(session, 0);

      const order = session.waiting.find(item => item.kind === kind)!;
      pickPlaceAt(session, driver, order.position);
      session.update(.4, { x: 0, z: 0 });
      const carrying = driver.step(session, .4);
      expect(carrying.mode).toBe(kind === 'customer' ? 'passenger' : 'cargo');

      session.act();
      const thrown = driver.step(session, 0, { act: true });
      expect(session.held).toBeNull();
      expect(session.flying.some(flight => flight.order === order)).toBe(true);
      expect(session.onFloor).not.toContain(order);
      expect(thrown.mode).toBe('empty');
      expect(thrown.carried).toBeNull();
      expect(thrown.transfer).toBeNull();
      expect(thrown.crouch).toBe(0);
    }
  });

  it('keeps scrub at zero when act() is rejected while holding and resets scrub when picking up an item', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    placeBikeAtWash(session, driver);
    const washVehicle = session.vehicles.find(v => v.station === 'wash')!;
    const dirtBefore = washVehicle.model.dirt;

    // Spawn a second vehicle, hold it, stand at the dirty wash bay, and press act().
    session.spawnVehicle('vf5');
    pickPlaceAt(session, driver, MAP1.intake.position);
    expect(session.held?.kind).toBe('vehicle');

    Object.assign(session.player, MAP1.wash.position);
    driver.step(session, 0);
    session.act();
    const rejected = driver.step(session, 0, { act: true });
    expect(washVehicle.model.dirt).toBe(dirtBefore);
    expect(rejected.scrub).toBe(0);

    // Put the second vehicle on the floor away from all stations, then drop an order on the floor away from vehicles.
    pickPlaceAt(session, driver, { x: -2, z: 0 });

    const order = session.waiting[0];
    pickPlaceAt(session, driver, order.position);
    pickPlaceAt(session, driver, { x: .8, z: MAP1.wash.position.z });
    expect(session.onFloor).toContain(order);
    session.update(.4, { x: 0, z: 0 });
    driver.step(session, .4);

    // Scrub empty-handed -> activates scrub, then pick up the order before 0.25s elapses.
    Object.assign(session.player, MAP1.wash.position);
    driver.step(session, 0);
    session.act();
    const scrubbing = driver.step(session, 0, { act: true });
    expect(scrubbing.scrub).toBe(1);

    session.update(.05, { x: 0, z: 0 });
    const midScrub = driver.step(session, .05);
    expect(midScrub.scrub).toBeGreaterThan(0);

    const pickedWhileScrubbing = pickPlaceAt(session, driver, order.position);
    expect(session.held?.kind).toBe('order');
    expect(pickedWhileScrubbing.scrub).toBe(0);

    // Dropping the order immediately still leaves scrub at 0 (scrubUntil was cleared, not masked).
    const droppedAfter = pickPlaceAt(session, driver, { x: 0, z: 0 });
    expect(droppedAfter.scrub).toBe(0);
  });

  it('auto-resets state when switching to a new session or when session.elapsed rewinds', () => {
    const sessionA = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(sessionA, 0);

    pickPlaceAt(sessionA, driver, sessionA.waiting[0].position);
    sessionA.dash();
    driver.step(sessionA, 0, { dash: true });
    sessionA.update(.05, { x: -1, z: 0 });
    const active = driver.step(sessionA, .05);
    expect(active.phase).toBeGreaterThan(0);
    expect(active.stride).toBeGreaterThan(0);
    expect(active.dash).toBeGreaterThan(0);
    expect(active.transfer).not.toBeNull();

    // Switching to a fresh session resets driver state.
    const sessionB = new Map1Session(() => .99);
    const switched = driver.step(sessionB, 0);
    expect(switched.phase).toBe(0);
    expect(switched.stride).toBe(0);
    expect(switched.dash).toBe(0);
    expect(switched.transfer).toBeNull();
    expect(switched.crouch).toBe(0);

    // Build active state on sessionB, then rewind sessionB.elapsed.
    pickPlaceAt(sessionB, driver, sessionB.waiting[0].position);
    sessionB.dash();
    driver.step(sessionB, 0, { dash: true });
    sessionB.update(.05, { x: 1, z: 0 });
    const activeB = driver.step(sessionB, .05);
    expect(activeB.phase).toBeGreaterThan(0);
    expect(activeB.stride).toBeGreaterThan(0);
    expect(activeB.dash).toBeGreaterThan(0);
    expect(activeB.transfer).not.toBeNull();

    sessionB.elapsed = 0;
    const rewound = driver.step(sessionB, 0);
    expect(rewound.phase).toBe(0);
    expect(rewound.stride).toBe(0);
    expect(rewound.dash).toBe(0);
    expect(rewound.transfer).toBeNull();
    expect(rewound.crouch).toBe(0);
  });

  it('clears all motion state when driver.reset() is called directly', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    // Activate scrub, stride, phase, and dash.
    placeBikeAtWash(session, driver);
    session.act();
    driver.step(session, 0, { act: true });
    session.dash();
    driver.step(session, 0, { dash: true });
    session.update(.05, { x: -1, z: 0 });
    const active = driver.step(session, .05);
    expect(active.phase).toBeGreaterThan(0);
    expect(active.stride).toBeGreaterThan(0);
    expect(active.dash).toBeGreaterThan(0);
    expect(active.scrub).toBeGreaterThan(0);
    expect(session.dashReady).toBe(false);

    driver.reset();
    const afterReset = driver.step(session, 0);
    expect(afterReset.phase).toBe(0);
    expect(afterReset.stride).toBe(0);
    expect(afterReset.dash).toBe(0);
    expect(afterReset.scrub).toBe(0);
    expect(afterReset.transfer).toBeNull();
    expect(afterReset.crouch).toBe(0);

    // Also verify reset clears an active pickup transfer.
    const picking = pickPlaceAt(session, driver, session.waiting[0].position);
    expect(picking.transfer).not.toBeNull();
    expect(picking.crouch).toBe(1);

    driver.reset();
    const afterTransferReset = driver.step(session, 0);
    expect(afterTransferReset.transfer).toBeNull();
    expect(afterTransferReset.crouch).toBe(0);
    expect(afterTransferReset.phase).toBe(0);
    expect(afterTransferReset.stride).toBe(0);
    expect(afterTransferReset.dash).toBe(0);
  });

  it('sets transfer.y to 0.47 when picking from conveyor and 0 when picking from floor', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    const order = session.waiting[0];
    const fromBelt = pickPlaceAt(session, driver, order.position);
    expect(fromBelt.transfer?.dropping).toBe(false);
    expect(fromBelt.transfer?.y).toBe(.47);

    session.update(.4, { x: 0, z: 0 });
    driver.step(session, .4);

    // Drop onto floor away from conveyor/vehicles, let drop finish, then pick back up from onFloor.
    pickPlaceAt(session, driver, { x: 0, z: 0 });
    session.update(.4, { x: 0, z: 0 });
    driver.step(session, .4);
    expect(session.onFloor).toContain(order);

    const fromFloor = pickPlaceAt(session, driver, order.position);
    expect(fromFloor.transfer?.dropping).toBe(false);
    expect(fromFloor.transfer?.y).toBe(0);
  });

  it('ignores raw input event flags when session state has not changed', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    placeBikeAtWash(session, driver);

    const actOnly = driver.step(session, 0, { act: true });
    expect(actOnly.scrub).toBe(0);
    expect(actOnly.dash).toBe(0);
    expect(actOnly.transfer).toBeNull();
    expect(actOnly.crouch).toBe(0);

    // Stand directly on a waiting order and pass raw pick/dash/act flags without mutating session.
    Object.assign(session.player, session.waiting[0].position);
    driver.step(session, 0);

    const dashOnly = driver.step(session, 0, { dash: true });
    expect(dashOnly.dash).toBe(0);
    expect(dashOnly.scrub).toBe(0);
    expect(dashOnly.transfer).toBeNull();
    expect(dashOnly.crouch).toBe(0);

    const pickOnly = driver.step(session, 0, { pick: true });
    expect(pickOnly.dash).toBe(0);
    expect(pickOnly.scrub).toBe(0);
    expect(pickOnly.transfer).toBeNull();
    expect(pickOnly.crouch).toBe(0);

    const allFlags = driver.step(session, 0, { dash: true, act: true, pick: true });
    expect(allFlags.dash).toBe(0);
    expect(allFlags.scrub).toBe(0);
    expect(allFlags.transfer).toBeNull();
    expect(allFlags.crouch).toBe(0);
  });

  it('decays dash linearly to zero over 0.15s of session time without extending order deadlines', () => {
    const session = new Map1Session(() => .99);
    const driver = createMotionDriver();
    driver.step(session, 0);

    const carriedOrder = session.waiting[0];
    const initialDeadlines = session.waiting.map(order => ({ order, deadline: order.deadline }));
    pickPlaceAt(session, driver, carriedOrder.position);

    session.dash();
    const start = driver.step(session, 0, { dash: true });
    expect(start.dash).toBe(1);

    // Advancing driver dt without advancing session.elapsed does not decay dash.
    const frozenSession = driver.step(session, .1);
    expect(frozenSession.dash).toBe(1);

    session.update(.05, { x: 1, z: 0 });
    const third = driver.step(session, .05);
    expect(third.dash).toBeCloseTo(2 / 3, 5);

    session.update(.05, { x: 1, z: 0 });
    const twoThirds = driver.step(session, .05);
    expect(twoThirds.dash).toBeCloseTo(1 / 3, 5);

    session.update(.049, { x: 1, z: 0 });
    const almostDone = driver.step(session, .049);
    expect(almostDone.dash).toBeGreaterThan(0);
    expect(almostDone.dash).toBeCloseTo(.001 / .15, 5);

    session.update(.001, { x: 1, z: 0 });
    const done = driver.step(session, .001);
    expect(done.dash).toBeCloseTo(0, 9);

    for (const { order, deadline } of initialDeadlines) {
      expect(order.deadline).toBe(deadline);
    }
  });
});
