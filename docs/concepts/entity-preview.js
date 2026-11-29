import * as THREE from 'three';
import { poseCharacter } from '../../src/map1/characterMotion.ts';
import { entries, person, playtestVehicle, cylinder, staffKeys, customerKeys, cargoSlots, populateArena, positionOverlay, staffPose, stage } from '../../src/map1/sceneModels.js';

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
  const poseButtons = [...document.querySelectorAll('[data-carry-pose]')];
  let activeStaff = 'ti';
  let carryMode = 'empty';
  let motionFrame = 0;
  const motionButton = document.querySelector('#motion-demo');

  function getStaffPose(cache) {
    const orderKey = selectedOrder[carryMode];
    const key = `${activeStaff}:${carryMode}:${orderKey ?? ''}`;
    if (!cache.has(key)) cache.set(key, staffPose(activeStaff, carryMode, orderKey));
    return cache.get(key);
  }

  function select(key) {
    cancelAnimationFrame(motionFrame);
    const [title, description, model] = entries[key];
    const isCargo = Object.hasOwn(cargoSlots, key);
    const isStaff = staffKeys.includes(key);
    if (isStaff) activeStaff = key;
    else carryMode = 'empty';
    motionButton.disabled = !isStaff;
    if (customerKeys.includes(key)) showOrder(guestSlot, key);
    if (isCargo) showOrder(cargoSlot, key);

    passengerBubble.hidden = carryMode === 'passenger';
    cargoBubble.hidden = carryMode === 'cargo';
    guestSlot.visible = !passengerBubble.hidden;
    cargoSlot.visible = !cargoBubble.hidden;
    cargoBadge.hidden = cargoBubble.hidden || cargoSlots[selectedOrder.cargo] === 1;
    staffSlot.clear();
    staffSlot.add(getStaffPose(staffSceneModels));
    arena.render();

    turntable.clear();
    turntable.rotation.y = 0;
    turntable.scale.setScalar(1);
    if (isStaff) {
      turntable.add(getStaffPose(models));
      for (const rig of [turntable.children[0], staffSlot.children[0]]) {
        poseCharacter(rig, { mode: carryMode, heavy: selectedOrder[carryMode] === 'cow' });
        const load = rig.userData.rig?.socket.children[0];
        if (load) {
          load.position.set(0, 0, 0);
          poseCharacter(load, { seated: true });
        }
      }
      arena.render();
    } else {
      if (!models.has(key)) models.set(key, model());
      turntable.add(models.get(key));
    }
    name.textContent = title;
    const carriedName = entries[selectedOrder[carryMode]]?.[0]?.toLowerCase();
    detail.textContent = carryMode === 'passenger'
      ? `Cõng ${carriedName}: khách ngồi sau vai, nhân viên đỡ bằng hai tay.`
      : carryMode === 'cargo' ? `Bê ${carriedName}: hai tay ôm phía trước, thấp hơn mặt.` : description;
    for (const [itemKey, button] of buttons) button.setAttribute('aria-pressed', String(itemKey === key));
    for (const button of poseButtons) button.setAttribute('aria-pressed', String(button.dataset.carryPose === carryMode));
    viewer.render();
  }

  motionButton.addEventListener('click', () => {
    cancelAnimationFrame(motionFrame);
    const start = performance.now();
    const carrying = carryMode !== 'empty';
    const heavy = selectedOrder[carryMode] === 'cow';
    function animate(now) {
      const t = (now - start) / 1000;
      const stride = Math.min(1, Math.max(0, (t - .55) * 5), Math.max(0, (2.55 - t) * 5));
      const reach = carrying ? Math.max(0, 1 - t / .55, Math.min(1, (t - 2.65) / .6)) : 0;
      const state = { mode: carryMode, heavy, time: t, phase: t * (heavy ? 19 : 14), stride,
        crouch: reach, dash: Math.max(0, 1 - Math.abs(t - 2) * 5),
        scrub: !carrying && t > 2.65 ? .55 + .43 * Math.sin(t * 18) : 0 };
      for (const rig of [turntable.children[0], staffSlot.children[0]]) {
        poseCharacter(rig, state);
        const mount = rig.userData.rig.socket;
        const load = mount.children[0];
        if (load) {
          const point = new THREE.Vector3(0, 0, carryMode === 'cargo' ? .59 : -.59);
          mount.worldToLocal(rig.localToWorld(point));
          load.position.copy(point).multiplyScalar(reach);
          poseCharacter(load, { seated: 1 - reach, phase: state.phase, stride });
        }
      }
      viewer.render();
      arena.render();
      if (t < 3.7) motionFrame = requestAnimationFrame(animate);
    }
    motionFrame = requestAnimationFrame(animate);
  });

  for (const button of poseButtons) {
    button.addEventListener('click', () => {
      carryMode = button.dataset.carryPose;
      select(activeStaff);
    });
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
}

if (document.querySelector('#choices')) {
  try {
    init();
  } catch (error) {
    document.querySelector('#error').hidden = false;
    console.error(error);
  }
}
