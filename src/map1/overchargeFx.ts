import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Map1Session } from './Map1Session';

export type OverchargePhase = 'idle' | 'charging' | 'warning' | 'overcharged';

export interface VehicleChargeFxState {
  phase: OverchargePhase;
  graceProgress: number;
  graceSecondsLeft: number;
  overchargeAge: number;
  smokeIntensity: number;
  fireIntensity: number;
}

export interface ShakeOffset {
  x: number;
  y: number;
  z: number;
}

export interface OverchargeFxSummary {
  chargerPhase: OverchargePhase;
  maxSmokeIntensity: number;
  maxFireIntensity: number;
  shake: ShakeOffset;
  vehicles: Map<number, VehicleChargeFxState>;
}

const PHASE_PRIORITY: Record<OverchargePhase, number> = {
  idle: 0,
  charging: 1,
  warning: 2,
  overcharged: 3,
};

const FIRE_RAMP_SEC = 2.2;

export function computeCameraShake(
  elapsed: number,
  fireIntensity: number,
  reducedMotion: boolean,
): ShakeOffset {
  if (reducedMotion || fireIntensity <= 0 || elapsed < 0) {
    return { x: 0, y: 0, z: 0 };
  }
  const clamped = Math.min(1, Math.max(0, fireIntensity));
  const amp = 0.045 + 0.055 * clamped;
  return {
    x: amp * (0.68 * Math.sin(elapsed * 43) + 0.32 * Math.cos(elapsed * 71)),
    y: 0,
    z: amp * (0.62 * Math.cos(elapsed * 47 + 1.3) + 0.38 * Math.sin(elapsed * 67)),
  };
}

export interface OverchargeTracker {
  step(
    session: Map1Session,
    options?: { running?: boolean; reducedMotion?: boolean },
  ): OverchargeFxSummary;
  reset(): void;
}

export function createOverchargeTracker(): OverchargeTracker {
  let prevSession: Map1Session | null = null;
  let prevElapsed = 0;
  const startedAt = new Map<number, number>();

  function reset(): void {
    prevSession = null;
    prevElapsed = 0;
    startedAt.clear();
  }

  function step(
    session: Map1Session,
    { running = true, reducedMotion = false }: { running?: boolean; reducedMotion?: boolean } = {},
  ): OverchargeFxSummary {
    if (session !== prevSession || session.elapsed < prevElapsed) {
      reset();
    }
    prevSession = session;
    prevElapsed = session.elapsed;

    const vehicles = new Map<number, VehicleChargeFxState>();
    const activeIds = new Set<number>();
    let chargerPhase: OverchargePhase = 'idle';
    let maxSmokeIntensity = 0;
    let maxFireIntensity = 0;

    for (const vehicle of session.vehicles) {
      activeIds.add(vehicle.id);
      const { model } = vehicle;
      let state: VehicleChargeFxState;

      if (vehicle.station !== 'charger') {
        startedAt.delete(vehicle.id);
        state = {
          phase: 'idle',
          graceProgress: 0,
          graceSecondsLeft: 0,
          overchargeAge: 0,
          smokeIntensity: 0,
          fireIntensity: 0,
        };
      } else if (model.battery < 100) {
        startedAt.delete(vehicle.id);
        state = {
          phase: 'charging',
          graceProgress: 0,
          graceSecondsLeft: 0,
          overchargeAge: 0,
          smokeIntensity: 0,
          fireIntensity: 0,
        };
      } else if (!model.isOvercharged) {
        startedAt.delete(vehicle.id);
        const graceProgress = 1 - Math.max(0, Math.min(1, model.overchargeTimer / CONFIG.overchargeGraceSec));
        state = {
          phase: 'warning',
          graceProgress,
          graceSecondsLeft: Math.max(1, Math.ceil(model.overchargeTimer)),
          overchargeAge: 0,
          smokeIntensity: 0.24 + 0.34 * graceProgress,
          fireIntensity: 0,
        };
      } else {
        if (!startedAt.has(vehicle.id)) {
          startedAt.set(vehicle.id, session.elapsed);
        }
        const overchargeAge = Math.max(0, session.elapsed - startedAt.get(vehicle.id)!);
        state = {
          phase: 'overcharged',
          graceProgress: 1,
          graceSecondsLeft: 0,
          overchargeAge,
          smokeIntensity: Math.min(1, 0.72 + overchargeAge * 0.28),
          fireIntensity: Math.min(1, overchargeAge / FIRE_RAMP_SEC),
        };
      }

      vehicles.set(vehicle.id, state);
      if (PHASE_PRIORITY[state.phase] > PHASE_PRIORITY[chargerPhase]) {
        chargerPhase = state.phase;
      }
      if (state.smokeIntensity > maxSmokeIntensity) maxSmokeIntensity = state.smokeIntensity;
      if (state.fireIntensity > maxFireIntensity) maxFireIntensity = state.fireIntensity;
    }

    for (const id of startedAt.keys()) {
      if (!activeIds.has(id)) startedAt.delete(id);
    }

    const shake = running && chargerPhase === 'overcharged'
      ? computeCameraShake(session.elapsed, Math.max(0.25, maxFireIntensity), reducedMotion)
      : { x: 0, y: 0, z: 0 };

    return {
      chargerPhase,
      maxSmokeIntensity,
      maxFireIntensity,
      shake,
      vehicles,
    };
  }

  return { step, reset };
}

interface EmitterPool {
  group: THREE.Group;
  smoke: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  flames: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

export interface OverchargeVisuals {
  updateVehicle(
    vehicleId: number,
    x: number,
    y: number,
    z: number,
    fx: VehicleChargeFxState | undefined,
    elapsed: number,
    reducedMotion: boolean,
  ): void;
  prune(activeIds: Set<number>): void;
  dispose(): void;
}

const SMOKE_COUNT = 8;
const FLAME_COUNT = 8;
const COLOR_STEAM = 0xd6e1e6;
const COLOR_SOOT = 0x353b40;
const COLOR_CHAR = 0x1e2226;
const COLOR_FLAME_GOLD = 0xffe066;
const COLOR_FLAME_ORANGE = 0xff621f;
const COLOR_FLAME_RED = 0xff3014;

export function createOverchargeVisuals(scene: THREE.Scene): OverchargeVisuals {
  const smokeGeometry = new THREE.SphereGeometry(0.19, 8, 6);
  const flameGeometry = new THREE.OctahedronGeometry(0.15, 0);
  const glowGeometry = new THREE.CircleGeometry(0.95, 18);
  const emitters = new Map<number, EmitterPool>();
  const steamColor = new THREE.Color(COLOR_STEAM);
  const sootColor = new THREE.Color(COLOR_SOOT);
  const charColor = new THREE.Color(COLOR_CHAR);

  function createEmitter(): EmitterPool {
    const group = new THREE.Group();
    group.visible = false;

    const glow = new THREE.Mesh(
      glowGeometry,
      new THREE.MeshBasicMaterial({
        color: 0xff4d1a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.04;
    group.add(glow);

    const smoke: EmitterPool['smoke'] = [];
    for (let i = 0; i < SMOKE_COUNT; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: COLOR_SOOT,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeGeometry, mat);
      group.add(mesh);
      smoke.push(mesh);
    }

    const flames: EmitterPool['flames'] = [];
    for (let i = 0; i < FLAME_COUNT; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? COLOR_FLAME_ORANGE : COLOR_FLAME_GOLD,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(flameGeometry, mat);
      group.add(mesh);
      flames.push(mesh);
    }

    scene.add(group);
    return { group, smoke, flames, glow };
  }

  function removeEmitter(id: number): void {
    const emitter = emitters.get(id);
    if (!emitter) return;
    scene.remove(emitter.group);
    emitter.glow.material.dispose();
    for (const puff of emitter.smoke) puff.material.dispose();
    for (const flame of emitter.flames) flame.material.dispose();
    emitters.delete(id);
  }

  function updateVehicle(
    vehicleId: number,
    x: number,
    y: number,
    z: number,
    fx: VehicleChargeFxState | undefined,
    elapsed: number,
    reducedMotion: boolean,
  ): void {
    if (!fx || (fx.smokeIntensity <= 0 && fx.fireIntensity <= 0)) {
      const existing = emitters.get(vehicleId);
      if (existing) existing.group.visible = false;
      return;
    }

    let emitter = emitters.get(vehicleId);
    if (!emitter) {
      emitter = createEmitter();
      emitters.set(vehicleId, emitter);
    }

    emitter.group.visible = true;
    emitter.group.position.set(x, y, z);

    const isWarning = fx.phase === 'warning';
    const animTime = reducedMotion ? 0.35 : elapsed;

    for (let i = 0; i < SMOKE_COUNT; i += 1) {
      const puff = emitter.smoke[i];
      if (isWarning && i >= 4) {
        puff.visible = false;
        continue;
      }
      puff.visible = true;
      const t = (animTime * (isWarning ? 0.55 : 0.95) + i / SMOKE_COUNT) % 1;
      const swirl = i * 2.1 + t * 2.4;
      const radius = (isWarning ? 0.14 : 0.22) + 0.34 * t;
      puff.position.set(
        Math.cos(swirl) * radius,
        0.78 + (isWarning ? 1.05 : 1.75) * t,
        Math.sin(i * 1.7 + t * 2.1) * radius,
      );
      const scale = (0.62 + 1.2 * t) * (0.65 + 0.6 * fx.smokeIntensity);
      puff.scale.setScalar(scale);
      if (isWarning) {
        puff.material.color.copy(steamColor);
      } else {
        puff.material.color.copy(sootColor).lerp(charColor, t * 0.8);
      }
      puff.material.opacity = Math.sin(Math.PI * t) * (0.42 + 0.44 * fx.smokeIntensity);
    }

    const showFire = fx.fireIntensity > 0.02;
    emitter.glow.visible = showFire;
    if (showFire) {
      const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(elapsed * 16);
      emitter.glow.scale.setScalar(0.85 + 0.35 * fx.fireIntensity);
      emitter.glow.material.opacity = 0.42 * fx.fireIntensity * pulse;
    }

    for (let i = 0; i < FLAME_COUNT; i += 1) {
      const flame = emitter.flames[i];
      flame.visible = showFire;
      if (!showFire) continue;
      const t = (animTime * 2.3 + i / FLAME_COUNT) % 1;
      const angle = i * ((Math.PI * 2) / FLAME_COUNT) + animTime * 1.8;
      const radius = (0.28 + 0.14 * Math.sin(i * 3.1 + animTime * 6)) * (1 - 0.25 * t);
      flame.position.set(
        Math.cos(angle) * radius,
        0.65 + (0.6 + 0.65 * fx.fireIntensity) * t,
        Math.sin(angle) * radius,
      );
      const xz = (0.78 + 0.62 * fx.fireIntensity) * (1 - 0.55 * t);
      const sy = (1.35 + 1.05 * fx.fireIntensity) * (1 - 0.42 * t);
      flame.scale.set(xz, sy, xz);
      flame.rotation.y = animTime * 3 + i;
      flame.material.color.setHex(
        i % 3 === 0 ? COLOR_FLAME_GOLD : i % 3 === 1 ? COLOR_FLAME_ORANGE : COLOR_FLAME_RED,
      );
      flame.material.opacity = (1 - t) * (0.68 + 0.32 * fx.fireIntensity);
    }
  }

  function prune(activeIds: Set<number>): void {
    for (const id of emitters.keys()) {
      if (!activeIds.has(id)) removeEmitter(id);
    }
  }

  function dispose(): void {
    for (const id of [...emitters.keys()]) {
      removeEmitter(id);
    }
    smokeGeometry.dispose();
    flameGeometry.dispose();
    glowGeometry.dispose();
  }

  return { updateVehicle, prune, dispose };
}
