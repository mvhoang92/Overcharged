import type { Map1Order, Map1Session } from './Map1Session';

export type CarryMode = 'empty' | 'cargo' | 'passenger';

export interface MotionEvents {
  pick?: boolean;
  act?: boolean;
  dash?: boolean;
}

export interface MotionTransfer {
  order: Map1Order;
  dropping: boolean;
  start: number;
  x: number;
  y: number;
  z: number;
}

export interface MotionState {
  mode: CarryMode;
  heavy: boolean;
  time: number;
  phase: number;
  stride: number;
  dash: number;
  scrub: number;
  crouch: number;
  carried: Map1Order | null;
  transfer: MotionTransfer | null;
}

export interface MotionDriver {
  step(session: Map1Session, dt: number, events?: MotionEvents): MotionState;
  reset(): void;
}

const RUN_REFERENCE_SPEED = 3.6;
const PHASE_RATE_NORMAL = 4.5;
const PHASE_RATE_COW = 6.2;
const TRANSFER_DURATION = 0.34;
const DASH_DURATION = 0.15;
const SCRUB_DURATION = 0.25;
const BELT_HEIGHT = 0.47;

function sameHeld(a: Map1Session['held'], b: Map1Session['held']): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'order' && b.kind === 'order') return a.order === b.order;
  if (a.kind === 'vehicle' && b.kind === 'vehicle') return a.vehicle === b.vehicle;
  return false;
}

function readWashSnapshot(session: Map1Session): { id: number; dirt: number } | null {
  const wash = session.vehicles.find(vehicle => vehicle.station === 'wash');
  return wash ? { id: wash.id, dirt: wash.model.dirt } : null;
}

export function createMotionDriver(): MotionDriver {
  let initialized = false;
  let prevSession: Map1Session | null = null;
  let prevElapsed = 0;
  let prevX = 0;
  let prevZ = 0;
  let prevHeld: Map1Session['held'] = null;
  let prevDashReady = true;
  let prevWaitingIds = new Set<number>();
  let prevWash: { id: number; dirt: number } | null = null;

  let stride = 0;
  let phase = 0;
  let dashUntil = 0;
  let scrubUntil = 0;
  let transfer: MotionTransfer | null = null;

  function reset(): void {
    initialized = false;
    prevSession = null;
    prevElapsed = 0;
    prevX = 0;
    prevZ = 0;
    prevHeld = null;
    prevDashReady = true;
    prevWaitingIds = new Set<number>();
    prevWash = null;
    stride = 0;
    phase = 0;
    dashUntil = 0;
    scrubUntil = 0;
    transfer = null;
  }

  function syncBaseline(session: Map1Session): void {
    initialized = true;
    prevSession = session;
    prevElapsed = session.elapsed;
    prevX = session.player.x;
    prevZ = session.player.z;
    prevHeld = session.held;
    prevDashReady = session.dashReady;
    prevWaitingIds = new Set(session.waiting.map(order => order.id));
    prevWash = readWashSnapshot(session);
  }

  function step(session: Map1Session, dt: number, _events?: MotionEvents): MotionState {
    if (!initialized || session !== prevSession || session.elapsed < prevElapsed) {
      reset();
      syncBaseline(session);
    }

    const wash = readWashSnapshot(session);

    // Trigger animations strictly from observed simulation results, never raw input flags.
    if (!sameHeld(prevHeld, session.held)) {
      transfer = null;
      const prevOrder = prevHeld?.kind === 'order' ? prevHeld.order : null;
      const dropping = prevOrder !== null;
      const order = prevOrder ?? (session.held?.kind === 'order' ? session.held.order : null);
      if (order && (!dropping || session.onFloor.includes(order))) {
        transfer = {
          order,
          dropping,
          start: session.elapsed,
          x: order.position.x,
          y: !dropping && prevWaitingIds.has(order.id) ? BELT_HEIGHT : 0,
          z: order.position.z,
        };
      }
      if (session.held !== null) scrubUntil = 0;
    }

    if (prevDashReady && !session.dashReady) {
      dashUntil = session.elapsed + DASH_DURATION;
    }

    if (wash && prevWash && wash.id === prevWash.id && wash.dirt < prevWash.dirt && session.held === null) {
      scrubUntil = session.elapsed + SCRUB_DURATION;
    }

    const heldOrder = session.held?.kind === 'order' ? session.held.order : null;
    if (transfer && !session.onFloor.includes(transfer.order) && heldOrder !== transfer.order) {
      transfer = null;
    }

    const fraction = transfer ? Math.min(1, Math.max(0, (session.elapsed - transfer.start) / TRANSFER_DURATION)) : 1;
    if (fraction >= 1) transfer = null;

    const carried = heldOrder ?? (transfer?.dropping ? transfer.order : null);
    const heavy = carried?.style === 'cow';

    if (dt > 0) {
      const travel = Math.hypot(session.player.x - prevX, session.player.z - prevZ);
      stride = Math.min(1, travel / (dt * RUN_REFERENCE_SPEED));
      phase += travel * (heavy ? PHASE_RATE_COW : PHASE_RATE_NORMAL);
    }

    const crouch = transfer ? (transfer.dropping ? fraction : 1 - fraction) : 0;
    const pose: CarryMode = !carried ? 'empty' : carried.kind === 'customer' ? 'passenger' : 'cargo';
    const mode: CarryMode = session.held?.kind === 'vehicle' ? 'cargo' : pose;

    prevElapsed = session.elapsed;
    prevX = session.player.x;
    prevZ = session.player.z;
    prevHeld = session.held;
    prevDashReady = session.dashReady;
    prevWaitingIds = new Set(session.waiting.map(order => order.id));
    prevWash = wash;

    return {
      mode,
      heavy,
      time: session.elapsed,
      phase,
      stride,
      dash: Math.max(0, Math.min(1, (dashUntil - session.elapsed) / DASH_DURATION)),
      scrub: Math.max(0, Math.min(1, (scrubUntil - session.elapsed) / SCRUB_DURATION)),
      crouch,
      carried,
      transfer,
    };
  }

  return { step, reset };
}
