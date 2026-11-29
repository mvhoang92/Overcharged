import * as THREE from 'three';
import { animateCargo, entries, person, playtestVehicle, populateArena, positionOverlay, staffKeys, staffPose, stage } from './sceneModels.js';
import { CONFIG } from '../config.ts';
import { MAP1_STAR_THRESHOLDS } from '../data/levels.ts';
import { capacity, MAP1, Map1Session } from './Map1Session.ts';
import { bindControls } from './controls.js';
import { poseCharacter } from './characterMotion.ts';
import { createMotionDriver } from './motionDriver.ts';
import { createOverchargeTracker, createOverchargeVisuals } from './overchargeFx.ts';
import { createSfxDriver, createSfxPlayer } from './sfx.ts';
import { normalizeScore, pointsToNextStar, starRating, updateBestScore } from './starRating.ts';
import { coatVehicle } from './vehicleMud.js';

const labels = { exit: 'XUẤT BẾN', charge: 'SẠC V-GREEN', wash: 'RỬA XE', intake: 'NHẬP XE', belt: 'BĂNG CHUYỀN' };
const ORDER_SCALE = .72;
const byId = id => document.getElementById(id);

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#icon-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}

function marker(layer, type) {
  const element = document.createElement('span');
  element.className = `marker ${type}`;
  layer.append(element);
  return element;
}

function releaseModel(model, scene) {
  if (!model) return;
  model.userData.coat?.dispose();
  scene.remove(model);
  model.traverse(object => {
    if (object.isMesh) object.geometry.dispose();
    if (object.name === 'headlamp' && object.material.emissiveIntensity > 1) object.material.dispose();
    if (object.name === 'ground-shadow') object.material.dispose();
  });
}

function buildGame() {
  const arenaHost = byId('arena');
  const markers = byId('markers');
  const EYE = [0, 16, 10];
  const arena = stage(arenaHost, 10.8, EYE);
  let lastChargerPhase = 'idle';
  const { anchors, stations } = populateArena(arena.scene, false, MAP1);
  const stationMarkers = Object.entries(labels).map(([key, label]) => {
    const element = marker(markers, 'station');
    element.textContent = label;
    return { element, anchor: anchors[key] };
  });
  const clock = byId('clock');
  const score = byId('score');
  const combo = byId('combo');
  const hint = byId('hint');
  const dashButton = byId('dash');
  const actButton = byId('act');
  const screen = byId('screen');
  const start = byId('start');
  const endStars = byId('end-stars');
  const endStarIcons = [...endStars.querySelectorAll('.end-star')];
  const endBest = byId('end-best');
  const endNextStar = byId('end-next-star');
  const muteButton = byId('mute');
  const staffSelect = byId('staff-select');
  for (const key of staffKeys) staffSelect.add(new Option(entries[key][0], key));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const anchorsPoint = new THREE.Vector3();
  const orderViews = new Map();
  const vehicleViews = new Map();
  const playControls = [...document.querySelectorAll('.controls button')];
  let game = new Map1Session();
  let running = false;
  let lastFrame;
  let staffMesh;
  let staffPoseId;
  const motionDriver = createMotionDriver();
  let motion = motionDriver.step(game, 0);
  const overchargeTracker = createOverchargeTracker();
  const overchargeVisuals = createOverchargeVisuals(arena.scene);
  let overchargeFx = overchargeTracker.step(game, { running, reducedMotion: reducedMotion.matches });
  const sfx = createSfxPlayer();
  const sfxDriver = createSfxDriver(sfx);
  const chargeBeacon = stations.charge.userData.beacon;
  chargeBeacon.material = chargeBeacon.material.clone();
  const handoff = new THREE.Vector3();

  function syncMuteButton() {
    if (!muteButton) return;
    const muted = sfx.isMuted();
    setText(muteButton, muted ? '🔇' : '🔊');
    muteButton.setAttribute('aria-pressed', String(muted));
    muteButton.setAttribute('aria-label', muted ? 'Bật âm thanh' : 'Tắt âm thanh');
  }

  function placeMarker(element, x, y, z) {
    anchorsPoint.set(x, y, z).project(arena.camera);
    positionOverlay(element, anchorsPoint);
    element.hidden = Math.abs(anchorsPoint.x) > .98 || anchorsPoint.y > .97 || anchorsPoint.y < -.97;
  }

  function drawStaff() {
    const { carried, transfer } = motion;
    const pose = !carried ? 'empty' : carried.kind === 'customer' ? 'passenger' : 'cargo';
    const poseId = `${staffSelect.value}:${carried?.style ?? ''}`;
    if (staffPoseId !== poseId || !staffMesh) {
      releaseModel(staffMesh, arena.scene);
      staffMesh = staffPose(staffSelect.value, pose, carried?.style, ORDER_SCALE);
      arena.scene.add(staffMesh);
      staffPoseId = poseId;
    }
    staffMesh.position.set(game.player.x, 0, game.player.z);
    staffMesh.rotation.y = Math.atan2(game.facing.x, game.facing.z);
    if (motion.scrub && !motion.stride) staffMesh.rotation.y = Math.atan2(MAP1.wash.position.x - game.player.x, MAP1.wash.position.z - game.player.z);
    poseCharacter(staffMesh, motion);
    const mount = staffMesh.userData.rig.socket;
    const load = mount.children[0];
    if (load) {
      load.position.set(0, 0, 0);
      if (transfer) {
        handoff.set(transfer.x, transfer.y, transfer.z);
        mount.worldToLocal(handoff);
        load.position.lerp(handoff, motion.crouch * motion.crouch * (3 - 2 * motion.crouch));
      }
      poseCharacter(load, { seated: 1 - motion.crouch, phase: motion.phase, stride: motion.stride });
      if (pose === 'cargo' && !reducedMotion.matches) animateCargo(load, game.elapsed);
    }
  }

  function drawOrder(order, state, flightHeight = 0) {
    if (!orderViews.has(order.id)) {
      const tag = marker(markers, 'order');
      const progress = document.createElement('progress');
      const type = order.vehicleType === 'bike' ? 'bike' : 'car';
      progress.max = order.patience;
      tag.classList.toggle('vip', order.tier === 'vip');
      tag.title = order.vehicleType === 'bike' ? 'Cần xe máy' : 'Cần ô tô';
      tag.append(icon(type));
      if (order.slots > 1) tag.append(String(order.slots));
      tag.append(progress);
      const mesh = entries[order.style][2]();
      mesh.scale.setScalar(ORDER_SCALE);
      arena.scene.add(mesh);
      orderViews.set(order.id, { tag, progress, mesh });
    }
    const { tag, progress, mesh } = orderViews.get(order.id);
    const held = state === 'held';
    const x = held ? game.player.x + .23 : order.position.x;
    const z = held ? game.player.z : order.position.z;
    const y = state === 'belt' ? .47 : flightHeight;
    mesh.visible = !held && !(motion.transfer?.dropping && motion.transfer.order === order);
    mesh.position.set(x, y, z);
    mesh.rotation.y = state === 'belt' ? -.12 : 0;
    if (order.kind === 'goods' && !reducedMotion.matches) {
      animateCargo(mesh, game.elapsed + order.id);
      const beat = game.elapsed * 3 + order.id;
      const live = order.style === 'chicken' || order.style === 'cow';
      mesh.rotation.z = state === 'flying' ? Math.sin(beat * 2) * .32 : live ? Math.sin(beat) * .035 : 0;
      if (live) mesh.position.y += .022 * (1 + Math.sin(beat));
    }
    if (mesh.visible && order.kind === 'customer') poseCharacter(mesh, { time: reducedMotion.matches ? 0 : game.elapsed + order.id });
    const left = Math.max(0, order.deadline - game.elapsed);
    progress.value = left;
    tag.classList.toggle('urgent', left < 10);
    placeMarker(tag, x, held ? 1.65 : y + (order.kind === 'customer' ? 1.46 : .83), z);
    if (state === 'flying') tag.hidden = true;
  }

  function drawVehicle(vehicle, departure = null) {
    const departing = departure !== null;
    const departureAge = departing ? game.elapsed - departure.startedAt : 0;
    const boarded = departing && (departureAge >= .38 || reducedMotion.matches);
    const visualKey = `${departing}:${boarded}:${vehicle.orders.map(order => order.id).join(',')}`;
    let view = vehicleViews.get(vehicle.id);
    if (!view) {
      view = { tag: marker(markers, 'vehicle'), text: document.createElement('span'), battery: icon('battery-low') };
      view.battery.classList.add('battery-status');
      view.tag.append(view.text);
      vehicleViews.set(vehicle.id, view);
    }
    if (view.key !== visualKey) {
      releaseModel(view.mesh, arena.scene);
      view.mesh = playtestVehicle(vehicle.type, vehicle.orders, boarded);
      view.walkingDriver = null;
      if (departing && !boarded) {
        view.walkingDriver = person('driver');
        view.mesh.add(view.walkingDriver);
        view.walkingDriver.rotation.y = Math.PI / 2;
      }
      if (vehicle.model.dirt > 0) view.mesh.userData.coat = coatVehicle(view.mesh, vehicle.id);
      arena.scene.add(view.mesh);
      view.key = visualKey;
      view.tag.className = 'marker vehicle';
      view.tag.replaceChildren(view.battery, view.text);
      if (vehicle.orders.length) {
        const cargo = vehicle.orders[0].kind === 'goods';
        view.tag.classList.add('loaded');
        view.tag.classList.toggle('cargo', cargo);
        view.tag.prepend(icon(cargo ? 'cargo' : 'person'));
      }
    }
    let { x, z } = vehicle.position;
    let height = 0;
    const held = game.held?.kind === 'vehicle' && game.held.vehicle === vehicle;
    if (held) {
      x = game.player.x + game.facing.x * .55;
      z = game.player.z + game.facing.z * .55;
      height = .71;
    } else if (boarded && !reducedMotion.matches) {
      const progress = Math.max(0, (departureAge - .44) / 1.06);
      z -= progress * progress * 3.3;
    } else if (vehicle.station) {
      height = .13;
    }
    view.mesh.position.set(x, height, z);
    const angle = held ? Math.atan2(game.facing.x, game.facing.z) : departing ? Math.PI
      : vehicle.station === 'intake' ? Math.PI / 2 : 0;
    view.mesh.rotation.y = angle;
    if (!reducedMotion.matches) {
      const roll = boarded ? Math.max(0, departureAge - .44) : 0;
      view.mesh.rotation.z = held ? .045 * Math.sin(motion.phase) * motion.stride : 0;
      view.mesh.rotation.x = -.065 * Math.sin(Math.min(1, roll * 3) * Math.PI);
      for (const hub of view.mesh.userData.hubcaps) hub.rotation.x = roll * 15;
    }
    if (view.walkingDriver) {
      const fraction = departureAge / .38;
      view.walkingDriver.position.set(-1.15 + .87 * fraction, 0, .10);
      poseCharacter(view.walkingDriver, { stride: 1, phase: fraction * 8 });
    }
    const loaded = vehicle.orders.length > 0;
    const time = loaded ? Math.ceil(Math.min(...vehicle.orders.map(order => order.deadline)) - game.elapsed) : 0;
    const used = loaded ? vehicle.orders.reduce((total, order) => total + order.slots, 0) : 0;
    const { dirt, battery, isOvercharged } = vehicle.model;
    const vehicleFx = departure ? undefined : overchargeFx.vehicles.get(vehicle.id);
    const warning = vehicleFx?.phase === 'warning';
    overchargeVisuals.updateVehicle(vehicle.id, x, height, z, vehicleFx, game.elapsed, reducedMotion.matches);
    if (view.mesh.userData.coat) view.mesh.userData.coat.amount.value = dirt / 100;
    view.battery.style.display = battery <= 20 ? 'inline-block' : 'none';
    view.tag.title = `Bùn ${dirt}% · Pin ${Math.floor(battery)}%`;
    setText(view.text, loaded ? `${used}/${capacity(vehicle.type, vehicle.orders[0].kind)}${boarded ? '' : ` · ${Math.max(0, time)}s`}`
      : isOvercharged ? 'QUÁ SẠC'
        : warning ? `Pin 100% · ${vehicleFx.graceSecondsLeft}s!`
          : dirt ? `Bùn ${dirt}%`
            : `Pin ${Math.min(100, Math.floor(battery + 1e-6))}%`);
    view.tag.classList.toggle('warning', warning);
    view.tag.classList.toggle('urgent', isOvercharged || (loaded && time < 10));
    view.tag.classList.toggle('overcharged', isOvercharged);
    placeMarker(view.tag, x + (boarded ? .79 : .36), height + (loaded ? 1.25 : 1.13), z);
  }

  function removeMissing(views, keep) {
    for (const [id, view] of views) {
      if (keep.has(id)) continue;
      releaseModel(view.mesh, arena.scene);
      view.tag.remove();
      views.delete(id);
    }
  }

  function draw() {
    overchargeFx = overchargeTracker.step(game, { running, reducedMotion: reducedMotion.matches });
    sfxDriver.step(game, overchargeFx.chargerPhase);
    // Spec: "rung máy" — buzz the phone once when a vehicle tips into overcharge.
    if (overchargeFx.chargerPhase === 'overcharged' && lastChargerPhase !== 'overcharged' && running && !reducedMotion.matches) {
      try { navigator.vibrate?.([80, 40, 80]); } catch { /* vibration unsupported */ }
    }
    lastChargerPhase = overchargeFx.chargerPhase;
    arena.camera.position.set(EYE[0] + overchargeFx.shake.x, EYE[1] + overchargeFx.shake.y, EYE[2] + overchargeFx.shake.z);
    arena.camera.lookAt(overchargeFx.shake.x, 0, overchargeFx.shake.z);
    arena.camera.updateMatrixWorld();
    for (const { element, anchor } of stationMarkers) placeMarker(element, anchor.x, anchor.y, anchor.z);
    drawStaff();
    const washing = !reducedMotion.matches && motion.scrub > 0;
    stations.wash.userData.foam.forEach((bubble, i) => {
      bubble.visible = washing;
      if (!washing) return;
      const t = 1 - motion.scrub;
      const a = i * 2.4;
      bubble.position.set(Math.cos(a) * (.42 + t * .30), .42 + t * .83, Math.sin(a) * .59);
      bubble.scale.setScalar(.045 + .05 * (1 - t));
    });
    const phase = overchargeFx.chargerPhase;
    if (phase === 'overcharged') {
      chargeBeacon.material.color.setHex(0xff382e);
      chargeBeacon.material.emissive.setHex(0xff2211);
      chargeBeacon.material.emissiveIntensity = reducedMotion.matches ? .9 : .55 + .85 * (.5 + .5 * Math.sin(game.elapsed * 24));
      chargeBeacon.position.y = 1.32 + (reducedMotion.matches ? 0 : .11 * Math.sin(game.elapsed * 24));
    } else if (phase === 'warning') {
      chargeBeacon.material.color.setHex(0xff9a1f);
      chargeBeacon.material.emissive.setHex(0xff7a00);
      chargeBeacon.material.emissiveIntensity = reducedMotion.matches ? .6 : .35 + .55 * (.5 + .5 * Math.sin(game.elapsed * 14));
      chargeBeacon.position.y = 1.32 + (reducedMotion.matches ? 0 : .09 * Math.sin(game.elapsed * 14));
    } else if (phase === 'charging') {
      chargeBeacon.material.color.setHex(0xffc54e);
      chargeBeacon.material.emissive.setHex(0xffc54e);
      chargeBeacon.material.emissiveIntensity = .22;
      chargeBeacon.position.y = 1.32 + (reducedMotion.matches ? 0 : .08 * Math.sin(game.elapsed * 6));
    } else {
      chargeBeacon.material.color.setHex(0xffc54e);
      chargeBeacon.material.emissive.setHex(0x000000);
      chargeBeacon.material.emissiveIntensity = 0;
      chargeBeacon.position.y = 1.32;
    }
    const orderIds = new Set();
    const drawActive = (order, state, height) => {
      orderIds.add(order.id);
      drawOrder(order, state, height);
    };
    for (const order of game.waiting) drawActive(order, 'belt');
    for (const order of game.onFloor) drawActive(order, 'floor');
    for (const { order, distance } of game.flying) drawActive(order, 'flying', .25 + .8 * Math.sin(Math.PI * distance / CONFIG.throwRange));
    if (game.held?.kind === 'order') drawActive(game.held.order, 'held');
    removeMissing(orderViews, orderIds);
    const vehicleIds = new Set();
    for (const vehicle of game.vehicles) {
      vehicleIds.add(vehicle.id);
      drawVehicle(vehicle);
    }
    for (const departure of game.departures) {
      vehicleIds.add(departure.vehicle.id);
      drawVehicle(departure.vehicle, departure);
    }
    removeMissing(vehicleViews, vehicleIds);
    overchargeVisuals.prune(vehicleIds);
    const seconds = Math.ceil(game.timeLeft);
    setText(clock, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
    setText(score, `${Math.floor(game.score.score)} điểm`);
    combo.hidden = game.combo.streak < 1;
    if (!combo.hidden) setText(combo, `Combo ×${game.combo.multiplier}`);
    setText(hint, game.hint);
    setText(actButton, game.held?.kind === 'order' ? 'NÉM' : 'CỌ');
    dashButton.disabled = !running || !game.dashReady;
    arena.render();
  }

  function withGame(action, events) {
    if (!running) return;
    action();
    motion = motionDriver.step(game, 0, events);
    draw();
  }
  const moves = bindControls({
    spawn: type => withGame(() => game.spawnVehicle(type)),
    pick: () => withGame(() => game.pickPlace(), { pick: true }),
    act: () => withGame(() => game.act(), { act: true }),
    dash: () => withGame(() => game.dash(), { dash: true }),
  });

  function setControls(enabled) {
    for (const button of playControls) button.disabled = !enabled;
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(.075, (now - (lastFrame ?? now)) / 1000);
    game.update(dt, moves());
    motion = motionDriver.step(game, dt);
    lastFrame = now;
    if (!game.timeLeft) {
      running = false;
      setControls(false);
      const finalScore = normalizeScore(game.score.score);
      const stars = starRating(finalScore, MAP1_STAR_THRESHOLDS);
      const nextTarget = pointsToNextStar(finalScore, MAP1_STAR_THRESHOLDS);
      const { best, isNewBest } = updateBestScore(finalScore);
      endStarIcons.forEach((star, index) => star.classList.toggle('filled', index < stars));
      endStars.setAttribute('aria-label', `Xếp hạng: ${stars}/3 sao`);
      endStars.hidden = false;
      endStars.classList.remove('animate');
      if (!reducedMotion.matches) {
        void endStars.offsetWidth;
        endStars.classList.add('animate');
      }
      screen.hidden = false;
      setText(byId('screen-title'), 'Hết ca!');
      setText(byId('screen-copy'), `${finalScore} điểm · Giao ${game.delivered} đơn · Mất ${game.missed} đơn.`);
      endBest.hidden = false;
      setText(endBest, isNewBest ? `Kỷ lục mới: ${best} điểm!` : `Kỷ lục: ${best} điểm`);
      if (nextTarget) {
        endNextStar.hidden = false;
        setText(endNextStar, `Cần thêm ${nextTarget.remaining} điểm để đạt ${nextTarget.nextStar} sao`);
      } else {
        endNextStar.hidden = true;
      }
      setText(start, 'Chơi lại');
    }
    draw();
    if (running) requestAnimationFrame(frame);
  }

  // Re-resume audio from real gestures / when returning to the tab (iOS suspends or interrupts it).
  document.addEventListener('pointerdown', () => { if (sfx.isUnlocked()) sfx.unlock(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && sfx.isUnlocked()) sfx.unlock(); });

  start.addEventListener('click', () => {
    sfx.unlock();
    removeMissing(orderViews, new Set());
    removeMissing(vehicleViews, new Set());
    overchargeVisuals.prune(new Set());
    game = new Map1Session();
    motionDriver.reset();
    overchargeTracker.reset();
    sfxDriver.reset();
    motion = motionDriver.step(game, 0);
    running = true;
    lastFrame = undefined;
    endStars.hidden = true;
    endStars.classList.remove('animate');
    endBest.hidden = true;
    endNextStar.hidden = true;
    screen.hidden = true;
    setControls(true);
    draw();
    requestAnimationFrame(frame);
  });
  muteButton?.addEventListener('click', () => {
    const muted = sfx.toggleMuted();
    if (!muted) sfx.unlock();
    syncMuteButton();
  });
  staffSelect.addEventListener('change', draw);
  new ResizeObserver(() => {
    arena.resize();
    for (const { element, anchor } of stationMarkers) placeMarker(element, anchor.x, anchor.y, anchor.z);
    draw();
  }).observe(arenaHost);
  syncMuteButton();
  setControls(false);
  draw();

  if (import.meta.env.DEV || new URLSearchParams(location.search).get('e2e') === '1') {
    window.__map1 = {
      get state() {
        return {
          running,
          elapsed: game.elapsed,
          timeLeft: game.timeLeft,
          score: game.score.score,
          stars: starRating(normalizeScore(game.score.score), MAP1_STAR_THRESHOLDS),
          starThresholds: [...MAP1_STAR_THRESHOLDS],
          delivered: game.delivered,
          missed: game.missed,
          combo: game.combo.streak,
          dashReady: game.dashReady,
          hint: game.hint,
          player: { x: game.player.x, z: game.player.z },
          facing: { x: game.facing.x, z: game.facing.z },
          held: game.held
            ? game.held.kind === 'vehicle'
              ? { kind: 'vehicle', vehicleId: game.held.vehicle.id }
              : { kind: 'order', orderId: game.held.order.id }
            : null,
          stations: Object.fromEntries(
            Object.entries(MAP1).map(([key, st]) => [key, { x: st.position.x, z: st.position.z }]),
          ),
          vehicles: game.vehicles.map(v => ({
            id: v.id,
            type: v.type,
            station: v.station,
            position: { x: v.position.x, z: v.position.z },
            dirt: v.model.dirt,
            battery: v.model.battery,
            overchargeTimer: v.model.overchargeTimer,
            isOvercharged: v.model.isOvercharged,
            state: v.model.state,
            canExport: v.model.canExport,
            orders: v.orders.map(o => ({
              id: o.id,
              kind: o.kind,
              vehicleType: o.vehicleType,
              tier: o.tier,
              slots: o.slots,
              deadline: o.deadline,
            })),
          })),
          waiting: game.waiting.map(o => ({
            id: o.id,
            kind: o.kind,
            vehicleType: o.vehicleType,
            tier: o.tier,
            slots: o.slots,
            deadline: o.deadline,
            position: { x: o.position.x, z: o.position.z },
          })),
          onFloor: game.onFloor.map(o => ({
            id: o.id,
            kind: o.kind,
            vehicleType: o.vehicleType,
            tier: o.tier,
            slots: o.slots,
            deadline: o.deadline,
            position: { x: o.position.x, z: o.position.z },
          })),
          departures: game.departures.length,
        };
      },
    };
  }
}

try {
  buildGame();
} catch (error) {
  setText(byId('screen-title'), 'Không mở được sân 3D');
  setText(byId('screen-copy'), 'Bản chơi thử cần một trình duyệt có WebGL 2.');
  byId('start').disabled = true;
  console.error(error);
}
