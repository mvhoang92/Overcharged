import * as THREE from 'three';
import { poseCharacter } from '../../src/map1/characterMotion.ts';
import {
  animateCargo, entries, person, playtestVehicle, cylinder,
  staffKeys, customerKeys, cargoSlots, populateArena, positionOverlay, staffPose, stage,
} from '../../src/map1/sceneModels.js';

const smoothstep = x => {
  const clamped = Math.min(1, Math.max(0, x));
  return clamped * clamped * (3 - 2 * clamped);
};

function projectedBounds(object, camera) {
  const box = new THREE.Box3().setFromObject(object);
  const point = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        point.set(x, y, z).project(camera);
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
        minZ = Math.min(minZ, point.z);
        maxZ = Math.max(maxZ, point.z);
      }
    }
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function boxGap(a, b) {
  const dx = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
  const dy = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
  const dz = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
  return Math.hypot(dx, dy, dz);
}

function measureRig(rig, camera, scene) {
  if (!rig?.userData?.rig) return null;
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const rigData = rig.userData.rig;
  const worldPos = new THREE.Vector3();

  const feet = rigData.limbs.map(limb => {
    const footBox = new THREE.Box3().setFromObject(limb.ankle);
    limb.ankle.getWorldPosition(worldPos);
    return {
      side: limb.side,
      minY: footBox.min.y,
      maxY: footBox.max.y,
      worldY: worldPos.y,
      hipX: limb.hip.rotation.x,
      kneeX: limb.knee.rotation.x,
      ankleX: limb.ankle.rotation.x,
    };
  });

  const load = rigData.socket.children[0] ?? null;
  let hands = null;
  let faceVisibility = null;

  if (load) {
    const loadBox = new THREE.Box3().setFromObject(load);
    hands = rigData.limbs.map(limb => {
      const handObj = limb.wrist.children[0] ?? limb.wrist;
      const handBox = new THREE.Box3().setFromObject(handObj);
      return {
        side: limb.side,
        gap: boxGap(handBox, loadBox),
      };
    });

    if (load.userData?.rig?.head) {
      const staffFaceWorld = rigData.head.localToWorld(new THREE.Vector3(0, 0, .20));
      const staffHeadCenter = rigData.head.getWorldPosition(new THREE.Vector3());
      const guestHeadCenter = load.userData.rig.head.getWorldPosition(new THREE.Vector3());
      const staffFaceNdc = staffFaceWorld.clone().project(camera);
      const staffHeadNdc = staffHeadCenter.clone().project(camera);
      const guestHeadNdc = guestHeadCenter.clone().project(camera);
      const staffBounds = projectedBounds(rigData.head, camera);
      const guestBounds = projectedBounds(load.userData.rig.head, camera);
      const screenOverlap = staffBounds.minX <= guestBounds.maxX && guestBounds.minX <= staffBounds.maxX
        && staffBounds.minY <= guestBounds.maxY && guestBounds.minY <= staffBounds.maxY;
      const guestCloserThanFace = guestHeadNdc.z < staffFaceNdc.z;
      // Real occlusion test: cast a ray from the camera to each eye and to the nose tip and
      // see whether any guest mesh is hit before the ray reaches Ti's face.
      const facePoints = [
        ...rigData.eyes.map(eye => eye.getWorldPosition(new THREE.Vector3())),
        rigData.head.localToWorld(new THREE.Vector3(0, -.035, .22)),
      ];
      const cameraPos = camera.getWorldPosition(new THREE.Vector3());
      const raycaster = new THREE.Raycaster();
      const blockedPoints = facePoints.filter(point => {
        const direction = point.clone().sub(cameraPos);
        const distance = direction.length();
        raycaster.set(cameraPos, direction.normalize());
        raycaster.far = distance - .01;
        return raycaster.intersectObject(load, true).length > 0;
      }).length;
      faceVisibility = {
        staffFaceZ: staffFaceNdc.z,
        staffHeadZ: staffHeadNdc.z,
        guestHeadZ: guestHeadNdc.z,
        guestCloserThanFace,
        screenOverlap,
        blockedFacePoints: blockedPoints,
        isBlocked: blockedPoints > 0,
      };
    }
  }

  return {
    feet,
    maxFootFloorGap: Math.max(...feet.map(f => Math.abs(f.minY))),
    hands,
    maxHandLoadGap: hands ? Math.max(...hands.map(h => h.gap)) : null,
    faceVisibility,
  };
}

function bindDepartureDemo(arena, selectedOrder) {
  const vehicleSelect = document.querySelector('#departure-vehicle');
  const buttons = [...document.querySelectorAll('[data-departure]')];
  const status = document.querySelector('#departure-status');
  const badge = document.querySelector('#vehicle-load');
  const badgeIcon = badge.querySelector('use');
  const badgeCount = badge.querySelector('span');
  const badgePosition = new THREE.Vector3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const waitingDriver = person('driver');
  const vehicles = new Map();
  waitingDriver.visible = false;
  arena.scene.add(waitingDriver);
  let activeVehicle = null;

  function placeBadge() {
    if (!activeVehicle) return;
    const { position } = activeVehicle;
    badgePosition.set(position.x + 1.20, 1.43, position.z + .12).project(arena.camera);
    badge.hidden = badgePosition.y > .86;
    positionOverlay(badge, badgePosition);
  }

  function setRunning(running) {
    vehicleSelect.disabled = running;
    for (const button of buttons) button.disabled = running;
  }

  function play(kind) {
    if (activeVehicle) activeVehicle.visible = false;
    const isBike = vehicleSelect.value === 'bike';
    const isCargo = kind === 'cargo';
    const order = selectedOrder[kind];
    const count = isCargo ? cargoSlots[order] : 1;
    const capacity = isCargo ? (isBike ? 2 : 6) : (isBike ? 1 : 3);
    const unit = isCargo ? 'ô hàng' : 'chỗ khách';
    const key = `${vehicleSelect.value}:${order}`;
    if (!vehicles.has(key)) {
      const model = playtestVehicle(isBike ? 'bike' : 'vf5', [{ style: order, slots: count, kind: isCargo ? 'goods' : 'customer' }], true);
      model.rotation.y = Math.PI;
      arena.scene.add(model);
      vehicles.set(key, model);
    }
    const model = vehicles.get(key);
    const rider = model.getObjectByName('boarded-driver');
    const lamps = model.getObjectsByProperty('name', 'headlamp');
    activeVehicle = model;
    model.position.set(0, 0, -3.38);
    model.visible = true;
    rider.visible = false;
    for (const lamp of lamps) lamp.material.emissiveIntensity = 0;
    badge.dataset.kind = kind;
    badgeIcon.setAttribute('href', isCargo ? '#load-cargo' : '#load-passenger');
    badgeCount.textContent = `${count}/${capacity}`;
    badge.setAttribute('aria-label', `Xe đang dùng ${count} trên ${capacity} ${unit}`);
    placeBadge();

    const board = () => {
      waitingDriver.visible = false;
      rider.visible = true;
      for (const lamp of lamps) lamp.material.emissiveIntensity = 1.4;
      status.textContent = isCargo ? 'Tài xế lên xe · hàng đã sẵn sàng' : 'Tài xế lên xe · khách đã ngồi';
    };
    if (reducedMotion.matches) {
      board();
      arena.render();
      return;
    }

    setRunning(true);
    waitingDriver.position.set(1.4, 0, -3.35);
    waitingDriver.rotation.y = -Math.PI / 2;
    waitingDriver.visible = true;
    status.textContent = 'Đúng cổng · tài xế ra xe';
    const startedAt = performance.now();
    function animate(now) {
      const elapsed = now - startedAt;
      if (elapsed < 650) {
        const t = elapsed / 650;
        waitingDriver.position.set(1.4 - t * 1.4, 0, -3.35);
        poseCharacter(waitingDriver, { stride: 1, phase: 10 * t });
      } else if (elapsed < 2050) {
        if (waitingDriver.visible) board();
        const t = Math.max(0, (elapsed - 950) / 1100);
        model.position.z = -3.38 - t * t * 3.6;
        placeBadge();
      } else {
        waitingDriver.visible = false;
        model.visible = false;
        badge.hidden = true;
        activeVehicle = null;
        setRunning(false);
        status.textContent = 'Đã xuất chuyến';
        arena.render();
        return;
      }
      arena.render();
      requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  }

  for (const button of buttons) button.addEventListener('click', () => play(button.dataset.departure));
  return placeBadge;
}

function init() {
  const arenaHost = document.querySelector('#arena');
  const arena = stage(arenaHost, 10.8, [0, 16, 10]);
  const { anchors, guestSlot, cargoSlot, staffSlot } = populateArena(arena.scene);
  const cargoBadge = arenaHost.querySelector('[data-anchor="cargo-size"]');
  const passengerBubble = arenaHost.querySelector('[data-anchor="customer"]');
  const cargoBubble = arenaHost.querySelector('[data-anchor="parcel"]');
  const orderModels = new Map();
  const selectedOrder = { passenger: 'customer', cargo: 'vegetables' };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function showOrder(slot, key) {
    if (!orderModels.has(key)) orderModels.set(key, entries[key][2]());
    slot.clear();
    slot.add(orderModels.get(key));
    if (slot === cargoSlot) {
      selectedOrder.cargo = key;
      cargoBadge.textContent = `${cargoSlots[key]} ô`;
    } else {
      selectedOrder.passenger = key;
    }
  }

  showOrder(guestSlot, selectedOrder.passenger);
  showOrder(cargoSlot, selectedOrder.cargo);
  const placeLoadBadge = bindDepartureDemo(arena, selectedOrder);
  const renderArena = () => {
    arena.resize();
    arena.render();
    for (const element of arenaHost.querySelectorAll('[data-anchor]')) {
      positionOverlay(element, anchors[element.dataset.anchor].clone().project(arena.camera));
    }
    placeLoadBadge();
  };
  new ResizeObserver(renderArena).observe(arenaHost);
  renderArena();

  const viewerHost = document.querySelector('#viewer');
  const viewer = stage(viewerHost, 3.48, [3.5, 4.3, 7.7]);
  viewer.camera.lookAt(0, .68, 0);
  viewer.scene.background = new THREE.Color(0x2c5145);
  cylinder(viewer.scene, 0x6d9180, 0, -.13, 0, 1.72, 1.63, .25, 32);
  const turntable = new THREE.Group();
  viewer.scene.add(turntable);
  const choices = document.querySelector('#choices');
  const [name, detail] = [document.querySelector('#entity-name'), document.querySelector('#entity-detail')];
  const buttons = new Map();
  const models = new Map();
  const staffSceneModels = new Map();
  const carryButtons = [...document.querySelectorAll('[data-carry-state]')];
  const motionButtons = [...document.querySelectorAll('[data-motion]')];
  let activeStaff = 'ti';
  let carryMode = 'empty';
  let viewingStaff = true;
  let activeMotion = 'idle';
  let motionFrame = 0;
  let lastMotionState = { mode: 'empty', heavy: false, time: 0, phase: 0, stride: 0, dash: 0, scrub: 0, crouch: 0 };

  function getStaffPose(cache) {
    const orderKey = selectedOrder[carryMode];
    const key = `${activeStaff}:${carryMode}:${orderKey ?? ''}`;
    if (!cache.has(key)) cache.set(key, staffPose(activeStaff, carryMode, orderKey));
    return cache.get(key);
  }

  function updateMotionButtons() {
    for (const button of motionButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.motion === activeMotion));
    }
  }

  function updateCarryButtons() {
    const stateKey = !viewingStaff ? '' : carryMode === 'cargo' ? selectedOrder.cargo : carryMode;
    for (const button of carryButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.carryState === stateKey));
    }
  }

  function applyPoseToBoth(state, reach = 0, animTime = 0) {
    lastMotionState = { ...state };
    const rigs = viewingStaff ? [turntable.children[0], staffSlot.children[0]] : [staffSlot.children[0]];
    for (const rig of rigs) {
      if (!rig) continue;
      poseCharacter(rig, state);
      const mount = rig.userData.rig?.socket;
      const load = mount?.children[0];
      if (load) {
        if (reach > 0) {
          const point = new THREE.Vector3(0, 0, carryMode === 'cargo' ? .59 : -.59);
          mount.worldToLocal(rig.localToWorld(point));
          load.position.copy(point).multiplyScalar(reach);
        } else {
          load.position.set(0, 0, 0);
        }
        poseCharacter(load, { seated: 1 - reach, phase: state.phase ?? 0, stride: state.stride ?? 0 });
        if (carryMode === 'cargo' && !reducedMotion.matches) animateCargo(load, animTime);
      }
    }
    if (viewingStaff) viewer.render();
    arena.render();
  }

  function idlePoseState() {
    return {
      mode: carryMode,
      heavy: carryMode === 'cargo' && selectedOrder.cargo === 'cow',
      time: 0,
      phase: 0,
      stride: 0,
      dash: 0,
      scrub: 0,
      crouch: 0,
    };
  }

  function select(key) {
    cancelAnimationFrame(motionFrame);
    activeMotion = 'idle';
    const [title, description, model] = entries[key];
    const isCargo = Object.hasOwn(cargoSlots, key);
    const isStaff = staffKeys.includes(key);
    viewingStaff = isStaff;
    if (isStaff) activeStaff = key;
    else carryMode = 'empty';
    if (customerKeys.includes(key)) showOrder(guestSlot, key);
    if (isCargo) showOrder(cargoSlot, key);

    passengerBubble.hidden = carryMode === 'passenger';
    cargoBubble.hidden = carryMode === 'cargo';
    guestSlot.visible = !passengerBubble.hidden;
    cargoSlot.visible = !cargoBubble.hidden;
    cargoBadge.hidden = cargoBubble.hidden || cargoSlots[selectedOrder.cargo] === 1;
    staffSlot.clear();
    staffSlot.add(getStaffPose(staffSceneModels));

    turntable.clear();
    turntable.rotation.y = 0;
    turntable.scale.setScalar(1);
    if (isStaff) {
      turntable.add(getStaffPose(models));
    } else {
      if (!models.has(key)) models.set(key, model());
      turntable.add(models.get(key));
    }
    applyPoseToBoth(idlePoseState(), 0, 0);

    name.textContent = title;
    const carriedName = entries[selectedOrder[carryMode]]?.[0]?.toLowerCase();
    detail.textContent = carryMode === 'passenger'
      ? `Cõng ${carriedName}: khách ngồi sau vai, nhân viên đỡ bằng hai tay.`
      : carryMode === 'cargo' ? `Bê ${carriedName}: hai tay ôm phía trước, thấp hơn mặt.` : description;
    for (const [itemKey, button] of buttons) button.setAttribute('aria-pressed', String(itemKey === key));
    updateCarryButtons();
    updateMotionButtons();
    viewer.render();
  }

  function computeMotion(motionKey, t, carrying, heavy) {
    switch (motionKey) {
      case 'run': {
        const stride = Math.min(1, t * 6);
        const phase = t * (heavy ? 19 : 14);
        return {
          state: { mode: carryMode, heavy, time: t, phase, stride, dash: 0, crouch: 0, scrub: 0 },
          reach: 0,
          done: false,
        };
      }
      case 'dash': {
        const dash = Math.sin(Math.min(1, t / .72) * Math.PI);
        const stride = .45 * dash;
        return {
          state: { mode: carryMode, heavy, time: t, phase: 1.1, stride, dash, crouch: 0, scrub: 0 },
          reach: 0,
          done: t >= .9,
        };
      }
      case 'pickup': {
        const reach = t < .45 ? smoothstep(t / .45)
          : t < .85 ? 1
          : t < 1.45 ? 1 - smoothstep((t - .85) / .6) : 0;
        return {
          state: { mode: carryMode, heavy, time: t, phase: 0, stride: 0, dash: 0, crouch: reach, scrub: 0 },
          reach: carrying ? reach : 0,
          done: t >= 1.7,
        };
      }
      case 'scrub': {
        const env = t < .15 ? smoothstep(t / .15) : t > 1.15 ? 1 - smoothstep((t - 1.15) / .25) : 1;
        const scrub = env * (.55 + .43 * Math.sin(t * 18));
        return {
          state: { mode: 'empty', heavy: false, time: t, phase: 0, stride: 0, dash: 0, crouch: 0, scrub },
          reach: 0,
          done: t >= 1.4,
        };
      }
      default: {
        const stride = Math.min(1, Math.max(0, (t - .55) * 5), Math.max(0, (2.55 - t) * 5));
        const reach = carrying
          ? Math.max(0, 1 - t / .55, t < 3.25 ? Math.min(1, (t - 2.65) / .5) : Math.max(0, 1 - (t - 3.25) / .45))
          : 0;
        const scrub = !carrying && t > 2.65 && t < 3.6
          ? (t > 3.35 ? 1 - smoothstep((t - 3.35) / .25) : 1) * (.55 + .43 * Math.sin(t * 18))
          : 0;
        const dash = Math.max(0, 1 - Math.abs(t - 2) * 5);
        return {
          state: { mode: carryMode, heavy, time: t, phase: t * (heavy ? 19 : 14), stride, crouch: reach, dash, scrub },
          reach,
          done: t >= 3.8,
        };
      }
    }
  }

  function playMotion(motionKey) {
    if (!viewingStaff) select(activeStaff);
    if (motionKey === 'scrub' && carryMode !== 'empty') {
      carryMode = 'empty';
      select(activeStaff);
    }
    cancelAnimationFrame(motionFrame);
    if (motionKey === 'idle') {
      activeMotion = 'idle';
      updateMotionButtons();
      applyPoseToBoth(idlePoseState(), 0, 0);
      return;
    }
    activeMotion = motionKey;
    updateMotionButtons();
    const start = performance.now();
    const carrying = carryMode !== 'empty';
    const heavy = carryMode === 'cargo' && selectedOrder.cargo === 'cow';
    function animate(now) {
      const t = (now - start) / 1000;
      const { state, reach, done } = computeMotion(motionKey, t, carrying, heavy);
      if (done) {
        playMotion('idle');
        return;
      }
      applyPoseToBoth(state, reach, t);
      motionFrame = requestAnimationFrame(animate);
    }
    motionFrame = requestAnimationFrame(animate);
  }

  for (const button of carryButtons) {
    button.addEventListener('click', () => {
      const stateKey = button.dataset.carryState;
      if (stateKey === 'empty') {
        carryMode = 'empty';
      } else if (stateKey === 'passenger') {
        carryMode = 'passenger';
      } else {
        carryMode = 'cargo';
        showOrder(cargoSlot, stateKey);
      }
      select(activeStaff);
    });
  }

  for (const button of motionButtons) {
    button.addEventListener('click', () => playMotion(button.dataset.motion));
  }

  for (const [title, keys] of [
    ['Nhân viên', staffKeys],
    ['Tài xế NPC', ['driver']],
    ['Phương tiện', ['bike', 'taxi']],
    ['Khách', customerKeys],
    ['Hàng', Object.keys(cargoSlots)],
    ['Trạm', ['intake', 'wash', 'charge', 'belt', 'exit']],
  ]) {
    const heading = document.createElement('h3');
    heading.textContent = title;
    const row = document.createElement('div');
    row.className = 'choice-row';
    for (const key of keys) {
      const button = document.createElement('button');
      button.textContent = entries[key][0];
      button.addEventListener('click', () => select(key));
      buttons.set(key, button);
      row.append(button);
    }
    choices.append(heading, row);
  }
  select('ti');
  new ResizeObserver(() => { viewer.resize(); viewer.render(); }).observe(viewerHost);

  function rotate(angle) {
    turntable.rotation.y += angle;
    viewer.render();
  }
  document.querySelector('#left').addEventListener('click', () => rotate(-Math.PI / 5));
  document.querySelector('#right').addEventListener('click', () => rotate(Math.PI / 5));
  let lastX = 0;
  const viewerCanvas = viewerHost.querySelector('canvas');
  viewerCanvas.addEventListener('pointerdown', (event) => {
    lastX = event.clientX;
    viewerCanvas.setPointerCapture(event.pointerId);
  });
  viewerCanvas.addEventListener('pointermove', (event) => {
    if (!viewerCanvas.hasPointerCapture(event.pointerId)) return;
    rotate((event.clientX - lastX) * .018);
    lastX = event.clientX;
  });

  window.__preview = {
    getState: () => ({
      activeStaff,
      carryMode,
      selectedOrder: { ...selectedOrder },
      activeMotion,
      viewingStaff,
      motionState: { ...lastMotionState },
    }),
    setCarryState: (stateKey) => {
      document.querySelector(`[data-carry-state="${stateKey}"]`)?.click();
    },
    playMotion: (motionKey) => {
      document.querySelector(`[data-motion="${motionKey}"]`)?.click();
    },
    measure: () => ({
      viewer: viewingStaff ? measureRig(turntable.children[0], viewer.camera, viewer.scene) : null,
      arena: measureRig(staffSlot.children[0], arena.camera, arena.scene),
    }),
    // Right (washing) arm joint angles of the arena rig, to prove a motion really moves the arm.
    armAngles: () => {
      const rig = staffSlot.children[0]?.userData?.rig;
      const arm = rig?.limbs.find(limb => limb.side === 1);
      return arm ? { shoulder: arm.shoulder.rotation.x, elbow: arm.elbow.rotation.x } : null;
    },
  };
}

if (document.querySelector('#choices')) {
  try {
    init();
  } catch (error) {
    document.querySelector('#error').hidden = false;
    console.error(error);
  }
}
