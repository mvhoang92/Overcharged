import { expect, it } from 'vitest';
import { Box3, Group, Mesh, BoxGeometry, MeshBasicMaterial, Scene, Vector3 } from 'three';
import { createCharacter, poseCharacter } from '../src/map1/characterMotion';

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

it('exposes all required rig joints and separate front/back load sockets with backward-compatible load', () => {
  const staff = createCharacter('ti');
  for (const name of ['body', 'head', 'load', 'load-front', 'load-back']) {
    expect(staff.getObjectByName(name), `missing joint ${name}`).toBeDefined();
  }
  for (const side of [-1, 1]) {
    for (const part of ['hip', 'knee', 'ankle', 'shoulder', 'elbow', 'wrist']) {
      expect(staff.getObjectByName(`${part}-${side}`), `missing ${part}-${side}`).toBeDefined();
    }
  }
  const load = staff.getObjectByName('load')!;
  const front = staff.getObjectByName('load-front')!;
  const back = staff.getObjectByName('load-back')!;
  expect(front.position.z).toBeGreaterThan(0);
  expect(back.position.z).toBeLessThan(0);

  poseCharacter(staff, { mode: 'cargo' });
  expect(load.position.distanceTo(front.position)).toBeLessThan(.00001);
  poseCharacter(staff, { mode: 'passenger' });
  expect(load.position.distanceTo(back.position)).toBeLessThan(.00001);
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

it('preserves world scale of customer (.72), vegetables and cow across attach, poses and detach', () => {
  const scene = new Scene();
  const staff = createCharacter('ti');
  staff.position.set(1.2, 0, -0.8);
  staff.rotation.y = .7;
  scene.add(staff);

  const makeCargo = (w: number, h: number, d: number, scale: number) => {
    const group = new Group();
    group.add(new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial()));
    group.scale.setScalar(scale);
    return group;
  };

  const customer = createCharacter('customer');
  customer.scale.setScalar(.72);
  const cases = [
    { item: customer, mode: 'passenger', heavy: false, socketName: 'load-back', expected: .72 },
    { item: makeCargo(.68, .47, .49, .72), mode: 'cargo', heavy: false, socketName: 'load-front', expected: .72 },
    { item: makeCargo(.84, .85, 1.03, .72), mode: 'cargo', heavy: true, socketName: 'load-front', expected: .72 },
    { item: makeCargo(.68, .47, .49, 1), mode: 'cargo', heavy: false, socketName: 'load', expected: 1 },
  ] as const;

  const poses = [
    { label: 'pickup', crouch: 1, stride: 0, dash: 0, phase: 0 },
    { label: 'run', crouch: 0, stride: 1, dash: 0, phase: 1.2 },
    { label: 'dash', crouch: 0, stride: 1, dash: 1, phase: 2.4 },
    { label: 'set-down', crouch: 1, stride: 0, dash: 0, phase: 3.1 },
  ];

  for (const { item, mode, heavy, socketName, expected } of cases) {
    const expectedScale = new Vector3(expected, expected, expected);
    scene.add(item);
    scene.updateMatrixWorld(true);
    const socket = staff.getObjectByName(socketName)!;
    socket.attach(item);

    for (const pose of poses) {
      poseCharacter(staff, { mode, heavy, ...pose });
      if (mode === 'passenger') poseCharacter(item, { seated: 1 - pose.crouch, phase: pose.phase, stride: pose.stride });
      scene.updateMatrixWorld(true);
      expect(item.getWorldScale(new Vector3()).distanceTo(expectedScale)).toBeLessThan(.00001);
    }

    scene.attach(item);
    scene.updateMatrixWorld(true);
    expect(item.getWorldScale(new Vector3()).distanceTo(expectedScale)).toBeLessThan(.00001);
    scene.remove(item);
  }
});

it('positions both wrists near the load point in cargo and passenger modes', () => {
  const staff = createCharacter('ti');
  const wristPos = new Vector3();
  const loadPos = new Vector3();

  for (const heavy of [false, true]) {
    poseCharacter(staff, { mode: 'cargo', heavy, stride: 1, phase: Math.PI / 3 });
    staff.updateMatrixWorld(true);
    staff.getObjectByName('load-front')!.getWorldPosition(loadPos);
    for (const side of [-1, 1]) {
      staff.getObjectByName(`wrist-${side}`)!.getWorldPosition(wristPos);
      expect(wristPos.z).toBeGreaterThan(0);
      expect(wristPos.distanceTo(loadPos)).toBeLessThan(.38);
    }
  }

  const passenger = createCharacter('customer');
  passenger.scale.setScalar(.72);
  staff.getObjectByName('load-back')!.add(passenger);
  poseCharacter(staff, { mode: 'passenger', stride: 1, phase: Math.PI / 3 });
  poseCharacter(passenger, { seated: true });
  staff.updateMatrixWorld(true);
  staff.getObjectByName('load-back')!.getWorldPosition(loadPos);
  const hipPos = new Vector3();
  for (const side of [-1, 1]) {
    staff.getObjectByName(`wrist-${side}`)!.getWorldPosition(wristPos);
    passenger.getObjectByName(`hip-${side}`)!.getWorldPosition(hipPos);
    expect(wristPos.z).toBeLessThan(0);
    expect(wristPos.distanceTo(loadPos)).toBeLessThan(.48);
    expect(wristPos.distanceTo(hipPos)).toBeLessThan(.24);
  }
});

it('keeps ankles and shoe soles above the floor when running at stride 1 across phases', () => {
  const staff = createCharacter('ti');
  const anklePos = new Vector3();
  const soleBox = new Box3();

  const motionVariants = [
    { mode: 'empty', heavy: false, dash: 0, crouch: 0 },
    { mode: 'cargo', heavy: false, dash: 0, crouch: 0 },
    { mode: 'cargo', heavy: true, dash: 0, crouch: 0 },
    { mode: 'passenger', heavy: false, dash: 0, crouch: 0 },
    { mode: 'empty', heavy: false, dash: 1, crouch: 0 },
    { mode: 'cargo', heavy: false, dash: 0, crouch: 1 },
  ];

  for (const variant of motionVariants) {
    for (let i = 0; i < 16; i++) {
      const phase = (i / 16) * Math.PI * 2;
      poseCharacter(staff, { ...variant, stride: 1, phase });
      staff.updateMatrixWorld(true);
      for (const side of [-1, 1]) {
        const ankle = staff.getObjectByName(`ankle-${side}`)!;
        ankle.getWorldPosition(anklePos);
        soleBox.setFromObject(ankle);
        expect(anklePos.y).toBeGreaterThanOrEqual(.08);
        expect(soleBox.min.y).toBeGreaterThanOrEqual(-.001);
      }
    }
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
