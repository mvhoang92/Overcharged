import { expect, it } from 'vitest';
import type { Group } from 'three';
import { createCharacter, poseCharacter } from '../src/map1/characterMotion';
import { Vector3 } from 'three';

it.each(['ti', 'na', 'hung', 'thao'] as const)('%s carries the same passenger on the shared back socket', style => {
  const staff = createCharacter(style);
  const passenger = createCharacter('schoolgirl');
  const socket = staff.getObjectByName('load')!;
  socket.add(passenger);
  poseCharacter(staff, { mode: 'passenger', dash: 1, stride: 1 });
  poseCharacter(passenger, { seated: true });
  expect(socket.position.z).toBeLessThan(0);
  expect(passenger.getObjectByName('hip-1')!.rotation.x).toBeLessThan(-1);
  expect(passenger.getWorldScale(new Vector3()).distanceTo(new Vector3(1, 1, 1))).toBeLessThan(.00001);
});

it('keeps the carrying hands steady as the feet alternate', () => {
  const rig: Group = createCharacter();
  poseCharacter(rig, { mode: 'cargo', stride: 1, phase: Math.PI / 2 });
  const hand = rig.getObjectByName('elbow-1')!.rotation.x;
  const hip = rig.getObjectByName('hip-1')!.rotation.x;
  poseCharacter(rig, { mode: 'cargo', stride: 1, phase: -Math.PI / 2 });
  expect(rig.getObjectByName('elbow-1')!.rotation.x).toBe(hand);
  expect(rig.getObjectByName('hip-1')!.rotation.x).not.toBe(hip);
});

it('keeps the passenger at belt scale through pickup, dash and set-down', () => {
  const staff = createCharacter();
  const passenger = createCharacter('customer');
  passenger.scale.setScalar(.72);
  staff.getObjectByName('load')!.add(passenger);
  for (const amount of [0, .5, 1]) {
    poseCharacter(staff, { mode: 'passenger', crouch: amount, dash: 1 - amount });
    poseCharacter(passenger, { seated: amount });
    const scale = passenger.getWorldScale(new Vector3());
    expect(scale.distanceTo(new Vector3(.72, .72, .72))).toBeLessThan(.00001);
  }
});

it('returns the legs and washing arm to idle as soon as movement ends', () => {
  const rig = createCharacter();
  poseCharacter(rig);
  const elbow = rig.getObjectByName('elbow-1')!;
  const idle = elbow.rotation.x;
  poseCharacter(rig, { phase: 2, stride: 1, scrub: .8 });
  expect(elbow.rotation.x).not.toBe(idle);
  poseCharacter(rig, { phase: 2, stride: 0 });
  expect(elbow.rotation.x).toBe(idle);
  expect(Math.abs(rig.getObjectByName('hip-1')!.rotation.x)).toBe(0);
});
