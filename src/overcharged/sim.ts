// Overcharged — pure gameplay simulation (no Three.js / DOM). Rendering reads this state.

export type VehicleKind = 'bike' | 'vf5' | 'vf9';
export type Dest = 'airport' | 'express' | 'oldtown' | 'beach';
export type Cargo = 'passenger' | 'dog' | 'goods' | 'fresh' | 'family' | 'peach' | 'kumquat';
export type ItemKind = 'helmet' | 'petCarrier' | 'box' | 'coldBox' | 'childSeat' | 'raincoat' | 'peachBranch' | 'kumquatTree';
export type SlotKind = 'garage' | 'crate' | 'wash' | 'charger' | 'repair' | 'park' | 'return' | 'gate' | 'extinguisher';

export interface Vehicle {
  id: number; kind: VehicleKind;
  dirt: number; battery: number; broken: boolean; repair: number;
  /** attachments on the vehicle (rack / roof), up to CAPACITY[kind] */
  items: ItemKind[]; overcharge: number;
  /** 1 → 0 while burning (sprayed down by the extinguisher) */
  fire?: number;
  /** burnt out: can only go to the tow truck */
  charred?: boolean;
}
export interface Order { id: number; vehicle: VehicleKind; dest: Dest; cargo: Cargo; /** everything that must be attached (may be empty) */ items: ItemKind[]; timeLeft: number; total: number }
export interface Slot {
  id: number; kind: SlotKind; x: number; z: number; w: number; d: number;
  vehicle: number | null; dest?: Dest; spawns?: VehicleKind; item?: ItemKind;
  /** garage only: seconds until the next vehicle rolls out */
  refill?: number;
  /** return only: seconds until the tow truck has hauled the dropped vehicle away */
  towT?: number;
}
export type Held = { type: 'vehicle'; id: number } | { type: 'item'; kind: ItemKind } | { type: 'tool' } | null;
export interface Player { x: number; z: number; face: number; held: Held; dashT: number; dashCd: number; moving: boolean }
export type GameEvent =
  | { type: 'served'; order: Order; vehicle: Vehicle; slot: Slot; points: number }
  | { type: 'expired'; order: Order }
  | { type: 'newOrder'; order: Order }
  | { type: 'returned'; vehicle: Vehicle; slot: Slot }
  | { type: 'throw'; kind: ItemKind; from: { x: number; z: number }; to: { x: number; z: number } | null; hit: number | null }
  | { type: 'fire'; vehicle: Vehicle }
  | { type: 'extinguished'; vehicle: Vehicle; slot: Slot }
  | { type: 'reject'; reason: string }
  | { type: 'tutorialDone' };

export interface State {
  time: number; duration: number; score: number; combo: number; served: number; missed: number;
  orders: Order[]; vehicles: Map<number, Vehicle>; slots: Slot[]; player: Player;
  nextOrderIn: number; nextId: number; ordersMade: number; events: GameEvent[]; over: boolean; rand: () => number;
  /** Level 1 opens with TUTORIAL_ORDERS guided orders; the shift clock is frozen until they are served. */
  tutorial: boolean;
  level: Level;
  /** first order of levels 2+: showcases the new item, extra time, guided by the arrow */
  introOrderId?: number;
}

export interface Level {
  id: number; name: string; sub: string;
  dests: Dest[]; cargo: Cargo[]; items: ItemKind[]; newItems: ItemKind[];
  tutorial: boolean; maxProblems: 1 | 2; rain?: boolean; tet?: boolean;
  spawnEvery: [number, number];
  /** score needed for 1…5 stars */
  stars: [number, number, number, number, number];
}
const BASE_ITEMS: ItemKind[] = ['helmet', 'petCarrier', 'box'];
export const LEVELS: Level[] = [
  { id: 1, name: 'Trạm Quận 1', sub: 'Học việc ca sáng', dests: ['airport', 'oldtown'], cargo: ['passenger', 'dog', 'goods'],
    items: BASE_ITEMS, newItems: BASE_ITEMS, tutorial: true, maxProblems: 1, spawnEvery: [11, 19], stars: [200, 400, 600, 800, 1000] },
  { id: 2, name: 'Kho Express', sub: 'Hàng tươi phải đi thùng lạnh', dests: ['airport', 'express', 'oldtown'], cargo: ['passenger', 'dog', 'goods', 'fresh'],
    items: [...BASE_ITEMS, 'coldBox'], newItems: ['coldBox'], tutorial: false, maxProblems: 1, spawnEvery: [10, 17], stars: [250, 480, 720, 960, 1200] },
  { id: 3, name: 'Bãi biển', sub: 'Cả nhà đi chơi, có em bé', dests: ['airport', 'express', 'oldtown', 'beach'], cargo: ['passenger', 'dog', 'goods', 'fresh', 'family'],
    items: [...BASE_ITEMS, 'coldBox', 'childSeat'], newItems: ['childSeat'], tutorial: false, maxProblems: 2, spawnEvery: [10, 16], stars: [280, 560, 840, 1120, 1400] },
  { id: 4, name: 'Ngày mưa', sub: 'Xe máy nào cũng cần áo mưa', dests: ['airport', 'express', 'oldtown', 'beach'], cargo: ['passenger', 'dog', 'goods', 'fresh', 'family'],
    items: [...BASE_ITEMS, 'coldBox', 'childSeat', 'raincoat'], newItems: ['raincoat'], tutorial: false, maxProblems: 2, rain: true, spawnEvery: [10, 16], stars: [280, 560, 840, 1120, 1400] },
  { id: 5, name: 'Chợ Tết', sub: 'Chở đào, chở quất về nhà', dests: ['airport', 'express', 'oldtown', 'beach'], cargo: ['passenger', 'dog', 'goods', 'peach', 'kumquat', 'peach', 'kumquat'],
    items: [...BASE_ITEMS, 'peachBranch', 'kumquatTree'], newItems: ['peachBranch', 'kumquatTree'], tutorial: false, maxProblems: 2, tet: true, spawnEvery: [8, 14], stars: [320, 640, 960, 1280, 1600] },
];
export const CAPACITY: Record<VehicleKind, number> = { bike: 2, vf5: 2, vf9: 3 };
export const TUTORIAL_ORDERS = 3;
export type Problem = 'dirt' | 'battery' | 'broken';

export const CFG = {
  duration: 180, maxOrders: 3, speed: 5.2, dashSpeed: 11, dashTime: .16, dashCooldown: 1.1,
  scrubPerTap: .125, chargeSeconds: 6, overchargeGrace: 4, overchargeBurn: 14, overchargePenalty: 2, firePenalty: 5, extinguishSeconds: 1.6, sprayReach: 1.9,
  repairPerTap: .125, garageRefill: 1.0, towSeconds: 2.8, reach: .95, returnFee: 10, missPenalty: 20, tipBonus: 20,
  bounds: { minX: -3.95, maxX: 3.95, minZ: -5.55, maxZ: 4.9 }, radius: .3,
};
export const BASE_POINTS: Record<VehicleKind, number> = { bike: 40, vf5: 60, vf9: 90 };
export const COMBO_MULT = [1, 1.5, 2, 3, 5];
export const VEHICLE_NAME: Record<VehicleKind, string> = { bike: 'Xe máy', vf5: 'VF 5', vf9: 'VF 9' };
export const DEST_NAME: Record<Dest, string> = { airport: 'Sân bay', express: 'Express', oldtown: 'Phố cổ', beach: 'Biển' };
export const ITEM_NAME: Record<ItemKind, string> = { helmet: 'Mũ bảo hiểm', petCarrier: 'Lồng thú cưng', box: 'Hộp đựng đồ', coldBox: 'Thùng giữ lạnh', childSeat: 'Ghế trẻ em', raincoat: 'Áo mưa', peachBranch: 'Cành đào', kumquatTree: 'Cây quất' };

const CARGO_ITEM: Record<Cargo, ItemKind | null> = { passenger: null, dog: 'petCarrier', goods: 'box', fresh: 'coldBox', family: 'childSeat', peach: 'peachBranch', kumquat: 'kumquatTree' };
/** Everything an order needs attached. Rain adds a raincoat to every motorbike order. */
export function requiredItems(cargo: Cargo, vehicle: VehicleKind, rain = false): ItemKind[] {
  const out: ItemKind[] = [];
  if (cargo === 'passenger') { if (vehicle === 'bike') out.push('helmet'); }
  else out.push(CARGO_ITEM[cargo]!);
  if (rain && vehicle === 'bike') out.push('raincoat');
  return out;
}
/** Which vehicles can carry each cargo. */
const CARGO_VEHICLES: Record<Cargo, VehicleKind[]> = {
  passenger: ['bike', 'vf5', 'vf9'], dog: ['bike', 'vf5', 'vf9'], goods: ['bike', 'vf5'], fresh: ['bike', 'vf5', 'vf9'],
  family: ['vf9'], peach: ['bike'], kumquat: ['bike'],
};
/** Which vehicles may serve each destination (no motorbikes to the airport). */
const DEST_VEHICLES: Record<Dest, VehicleKind[]> = { airport: ['vf5', 'vf9'], express: ['bike', 'vf5'], oldtown: ['bike', 'vf5', 'vf9'], beach: ['bike', 'vf5', 'vf9'] };
const vehiclesFor = (c: Cargo, d: Dest) => CARGO_VEHICLES[c].filter(v => DEST_VEHICLES[d].includes(v));
/** Which cargo makes sense per destination (duplicates = weighting). */
const DEST_CARGO: Record<Dest, Cargo[]> = {
  airport: ['passenger', 'passenger', 'dog', 'family'],
  express: ['goods', 'fresh', 'fresh'],
  oldtown: ['passenger', 'dog', 'goods', 'peach', 'kumquat'],
  beach: ['passenger', 'family', 'dog', 'fresh'],
};

/**
 * Map 1 — one-way flow, bottom → top:
 *   bottom row: vehicle bays (input) + tow truck
 *   left/right edges: wash · repair · park  |  charger · charger · park
 *   centre island: item crates
 *   top: exit gates (output)
 * Edge columns face the open centre; every corridor is ≥ 1.1 wide.
 */
export const EDGE_X = 3.25;
const GATE_ORDER: Dest[] = ['airport', 'express', 'oldtown', 'beach'];
export function layout(level: Level = LEVELS[0]): Slot[] {
  let id = 1;
  const s = (kind: SlotKind, x: number, z: number, w: number, d: number, extra: Partial<Slot> = {}): Slot =>
    ({ id: id++, kind, x, z, w, d, vehicle: null, ...extra });
  const E = EDGE_X;
  const dests = GATE_ORDER.filter(d => level.dests.includes(d));
  const gx = dests.length === 2 ? [-1.7, 1.7] : dests.length === 3 ? [-2.6, 0, 2.6] : [-3.0, -1.0, 1.0, 3.0];
  const gw = dests.length === 2 ? 2.0 : dests.length === 3 ? 1.7 : 1.6;
  // crates: one row for ≤3 items, two rows otherwise (island stays ≤ 2.6 wide)
  const items = level.items, rows = items.length <= 3 ? [items] : [items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))];
  const crates = rows.flatMap((row, r) => row.map((item, i) => s('crate', (i - (row.length - 1) / 2) * .9, rows.length === 1 ? -.95 : -1.35 + r * .8, .85, .8, { item })));
  return [
    ...dests.map((dest, i) => s('gate', gx[i], -6.15, gw, 1.3, { dest })),
    s('wash', -E, -3.55, 1.5, 2.0),
    s('repair', -E, -1.3, 1.5, 2.0),
    s('park', -E, .95, 1.4, 2.0),
    s('charger', E, -3.55, 1.5, 2.0),
    s('charger', E, -1.3, 1.5, 2.0),
    s('park', E, .95, 1.4, 2.0),
    ...crates,
    s('garage', -2.2, 3.95, 1.3, 1.7, { spawns: 'bike' }),
    s('garage', -.8, 3.95, 1.3, 1.7, { spawns: 'vf5' }),
    s('garage', .6, 3.95, 1.3, 1.7, { spawns: 'vf9' }),
    s('return', 2.4, 3.95, 1.5, 1.7),
    s('extinguisher', 3.6, 3.95, .6, .8),
  ];
}

export function mulberry32(seed: number) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function createState(seed = Date.now(), levelIndex = 0): State {
  const level = LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
  const st: State = {
    time: 0, duration: CFG.duration, score: 0, combo: 0, served: 0, missed: 0,
    orders: [], vehicles: new Map(), slots: layout(level), level,
    player: { x: 0, z: 1.6, face: Math.PI, held: null, dashT: 0, dashCd: 0, moving: false },
    nextOrderIn: .8, nextId: 1, ordersMade: 0, events: [], over: false, rand: mulberry32(seed), tutorial: level.tutorial,
  };
  // Every garage starts with a vehicle waiting, so players can see its condition before taking it.
  // Tutorial vehicles: each one teaches exactly one fix.
  const firstProblem: Record<VehicleKind, Problem> = { bike: 'dirt', vf5: 'battery', vf9: 'broken' };
  for (const g of st.slots) if (g.kind === 'garage') g.vehicle = spawnVehicle(st, g.spawns!, level.tutorial ? firstProblem[g.spawns!] : undefined).id;
  return st;
}

const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];

export function makeOrder(st: State): Order {
  const n = st.ordersMade++, L = st.level;
  let vehicle: VehicleKind, dest: Dest, cargo: Cargo;
  if (L.tutorial && n === 0) { vehicle = 'bike'; dest = 'oldtown'; cargo = 'passenger'; } // tutorial 1: wash
  else if (L.tutorial && n === 1) { vehicle = 'vf5'; dest = 'oldtown'; cargo = 'goods'; } // tutorial 2: charge
  else if (L.tutorial && n === 2) { vehicle = 'vf9'; dest = 'airport'; cargo = 'passenger'; } // tutorial 3: repair
  else if (!L.tutorial && n === 0) {
    // intro order: teaches this level's new item without time pressure
    const it = L.newItems[0];
    cargo = it === 'raincoat' ? 'passenger' : (Object.keys(CARGO_ITEM) as Cargo[]).find(c => CARGO_ITEM[c] === it) ?? 'passenger';
    dest = L.dests.find(d => DEST_CARGO[d].includes(cargo) && (it !== 'raincoat' || DEST_VEHICLES[d].includes('bike'))) ?? 'oldtown';
    vehicle = it === 'raincoat' ? 'bike' : vehiclesFor(cargo, dest)[0];
  } else {
    dest = pick(st.rand, L.dests);
    const options = DEST_CARGO[dest].filter(c => L.cargo.includes(c) && vehiclesFor(c, dest).length);
    // the newest cargo of this level shows up more often so players practise the new item
    const fresh = options.filter(c => { const it = CARGO_ITEM[c]; return it && L.newItems.includes(it) && !L.tutorial; });
    cargo = pick(st.rand, [...options, ...fresh]) ?? 'passenger';
    vehicle = pick(st.rand, vehiclesFor(cargo, dest));
  }
  const intro = (L.tutorial && n < TUTORIAL_ORDERS) || (!L.tutorial && n === 0);
  const items = requiredItems(cargo, vehicle, L.rain);
  // fairness: every extra item to fetch buys 6 more seconds
  const total = intro ? 100 : 62 + Math.floor(st.rand() * 16) + (vehicle === 'vf9' ? 8 : 0) + items.length * 6;
  const id = st.nextId++;
  if (!L.tutorial && n === 0) st.introOrderId = id;
  return { id, vehicle, dest, cargo, items, timeLeft: total, total };
}

/** Early levels: exactly one problem per vehicle; later levels sometimes two. Rain makes mud more likely. */
export function spawnVehicle(st: State, kind: VehicleKind, force?: Problem): Vehicle {
  const rollOne = (exclude: Problem[] = []): Problem => {
    const opts: [Problem, number][] = ([['dirt', st.level.rain ? .6 : .4], ['battery', .35], ['broken', .25]] as [Problem, number][]).filter(([p]) => !exclude.includes(p));
    let r = st.rand() * opts.reduce((a, [, w]) => a + w, 0);
    for (const [p, w] of opts) { if ((r -= w) <= 0) return p; }
    return opts[0][0];
  };
  const set = new Set<Problem>([force ?? rollOne()]);
  if (!force && st.level.maxProblems > 1 && st.rand() < .35) set.add(rollOne([...set]));
  const dirt = set.has('dirt') ? 1 : 0, battery = set.has('battery') ? .15 : 1, broken = set.has('broken');
  const v: Vehicle = { id: st.nextId++, kind, dirt, battery, broken, repair: 0, items: [], overcharge: 0 };
  st.vehicles.set(v.id, v);
  return v;
}

export function problems(v: Vehicle) {
  return { dirty: v.dirt > 0.001, lowBattery: v.battery < .999, broken: v.broken, smoking: v.overcharge > CFG.overchargeGrace,
    burning: (v.fire ?? 0) > 0, charred: !!v.charred };
}
export function isReady(v: Vehicle) { const p = problems(v); return !p.dirty && !p.lowBattery && !p.broken && !p.burning && !p.charred; }

/** What a vehicle parked at a gate still lacks for the best-matching order. */
export function gateNeeds(st: State, v: Vehicle, dest: Dest): string[] {
  const needs: string[] = [];
  const p = problems(v);
  if (p.charred) needs.push('charred');
  if (p.dirty) needs.push('dirty');
  if (p.lowBattery) needs.push('battery');
  if (p.broken) needs.push('broken');
  const candidates = st.orders.filter(o => o.dest === dest && o.vehicle === v.kind);
  if (!candidates.length) needs.push('noOrder');
  else if (!candidates.some(o => itemOk(o, v))) for (const it of missingItems(candidates[0], v)) needs.push('item:' + it);
  return needs;
}

function matchOrder(st: State, v: Vehicle, dest: Dest) {
  if (!isReady(v)) return null;
  return st.orders.filter(o => o.dest === dest && o.vehicle === v.kind && itemOk(o, v))
    .sort((a, b) => a.timeLeft - b.timeLeft)[0] ?? null;
}

export function missingItems(o: Order, v: Vehicle) { return o.items.filter(i => !v.items.includes(i)); }
/** Every required item is on the vehicle (extras are tolerated). */
export function itemOk(o: Order, v: Vehicle) { return missingItems(o, v).length === 0; }

/** Put an item on a vehicle. Full vehicle → the last attached item pops off and is returned. */
export function attach(v: Vehicle, kind: ItemKind): { ok: boolean; bounced?: ItemKind } {
  if (v.items.includes(kind)) return { ok: false };
  let bounced: ItemKind | undefined;
  if (v.items.length >= CAPACITY[v.kind]) bounced = v.items.pop();
  v.items.push(kind);
  return { ok: true, bounced };
}

export function slotAt(st: State, id: number) { return st.slots.find(s => s.id === id)!; }

/** Distance from player to a slot's footprint edge. */
function edgeDist(p: Player, s: Slot) {
  const dx = Math.max(Math.abs(p.x - s.x) - s.w / 2, 0), dz = Math.max(Math.abs(p.z - s.z) - s.d / 2, 0);
  return Math.hypot(dx, dz);
}

export function target(st: State): Slot | null {
  const p = st.player;
  const fx = Math.sin(p.face), fz = Math.cos(p.face);
  let best: Slot | null = null, bestScore = Infinity;
  for (const s of st.slots) {
    const d = edgeDist(p, s);
    if (d > CFG.reach) continue;
    const vx = s.x - p.x, vz = s.z - p.z, len = Math.hypot(vx, vz) || 1;
    const facing = (vx * fx + vz * fz) / len;
    if (facing < -.35 && d > .3) continue;
    const score = d - facing * .45;
    if (score < bestScore) { bestScore = score; best = s; }
  }
  return best;
}

const accepts = (s: Slot) => !['garage', 'crate', 'extinguisher'].includes(s.kind);

/** CẦM / ĐẶT */
export function grab(st: State) {
  if (st.over) return;
  const p = st.player, s = target(st);
  if (!s) { if (p.held) st.events.push({ type: 'reject', reason: 'Không có chỗ đặt' }); return; }
  p.face = Math.atan2(s.x - p.x, s.z - p.z); // turn toward the station
  const held = p.held;
  if (!held) {
    if (s.kind === 'garage' && s.vehicle == null) return;
    if (s.kind === 'garage') s.refill = CFG.garageRefill;
    if (s.kind === 'crate') { p.held = { type: 'item', kind: s.item! }; return; }
    if (s.kind === 'extinguisher') { p.held = { type: 'tool' }; return; }
    if (s.kind === 'return') return; // already called the tow truck
    if (s.vehicle != null && problems(st.vehicles.get(s.vehicle)!).burning) { st.events.push({ type: 'reject', reason: 'Xe đang cháy! Lấy bình cứu hoả 🧯' }); return; }
    if (s.vehicle != null) { p.held = { type: 'vehicle', id: s.vehicle }; const v = st.vehicles.get(s.vehicle)!; v.overcharge = 0; s.vehicle = null; return; }
    return;
  }
  if (held.type === 'tool') {
    if (s.kind === 'extinguisher') p.held = null;
    else st.events.push({ type: 'reject', reason: 'Đang cầm bình: giữ nút XỊT, cất ở giá đỏ' });
    return;
  }
  if (held.type === 'vehicle') {
    if (!accepts(s)) { st.events.push({ type: 'reject', reason: 'Không đặt xe ở đây' }); return; }
    if (s.vehicle != null) { st.events.push({ type: 'reject', reason: 'Chỗ này đã có xe' }); return; }
    const v = st.vehicles.get(held.id)!;
    p.held = null;
    if (s.kind === 'return') {
      // vehicle waits on the striped pad until the tow truck arrives and hauls it off
      s.vehicle = v.id; s.towT = CFG.towSeconds; st.score -= CFG.returnFee;
      st.events.push({ type: 'returned', vehicle: v, slot: s });
      return;
    }
    s.vehicle = v.id;
    if (s.kind === 'gate') tryDispatch(st, s);
    return;
  }
  // holding an item
  if (s.kind === 'crate' && s.item === held.kind) { p.held = null; return; }
  if (s.vehicle != null && s.kind !== 'garage') {
    const v = st.vehicles.get(s.vehicle)!;
    if (s.kind === 'return') { st.events.push({ type: 'reject', reason: 'Xe này đang chờ cẩu đi rồi' }); return; }
    if (problems(v).charred) { st.events.push({ type: 'reject', reason: 'Xe cháy rụi rồi, gắn đồ làm gì nữa' }); return; }
    const r = attach(v, held.kind);
    if (!r.ok) { st.events.push({ type: 'reject', reason: 'Xe đã có món này rồi' }); return; }
    p.held = r.bounced ? { type: 'item', kind: r.bounced } : null;
    if (s.kind === 'gate') tryDispatch(st, s);
    return;
  }
  st.events.push({ type: 'reject', reason: 'Gắn đồ lên xe nhé' });
}

/** THAO TÁC tap: scrub / throw */
export function useTap(st: State) {
  if (st.over) return;
  const p = st.player;
  if (p.held?.type === 'item') { if (throwItem(st, p.held.kind)) p.held = null; return; }
  if (p.held) return;
  const s = target(st);
  if (s?.kind === 'wash' && s.vehicle != null) {
    const v = st.vehicles.get(s.vehicle)!;
    v.dirt = Math.max(0, v.dirt - CFG.scrubPerTap);
  }
  // repair is tap-tap-tap too (~8 taps), like scrubbing
  if (s?.kind === 'repair' && s.vehicle != null) {
    const v = st.vehicles.get(s.vehicle)!;
    if (v.broken) { v.repair += CFG.repairPerTap; if (v.repair >= .999) { v.broken = false; v.repair = 0; } }
  }
}

/** THAO TÁC hold: only the extinguisher sprays while held. Returns true while hitting a fire. */
export function useHold(st: State, dt: number) {
  if (st.over || st.player.held?.type !== 'tool') return false;
  return spray(st, dt);
}

/** Extinguisher: douse the nearest burning vehicle within reach. Returns true while hitting a fire. */
function spray(st: State, dt: number) {
  const p = st.player;
  let hit: Slot | null = null, best = Infinity;
  for (const s of st.slots) {
    if (s.vehicle == null || !problems(st.vehicles.get(s.vehicle)!).burning) continue;
    const d = edgeDist(p, s);
    if (d <= CFG.sprayReach && d < best) { best = d; hit = s; }
  }
  if (!hit) return false;
  p.face = Math.atan2(hit.x - p.x, hit.z - p.z);
  const v = st.vehicles.get(hit.vehicle!)!;
  v.fire = Math.max(0, (v.fire ?? 0) - dt / CFG.extinguishSeconds);
  if (v.fire === 0) { v.charred = true; v.overcharge = 0; st.events.push({ type: 'extinguished', vehicle: v, slot: hit }); }
  return true;
}

/** Throw the held item forward. Returns false (item stays in hand) when the vehicle in the line of fire can't take it. */
function throwItem(st: State, kind: ItemKind): boolean {
  const p = st.player;
  const fx = Math.sin(p.face), fz = Math.cos(p.face);
  let hit: Slot | null = null, best = Infinity;
  for (const s of st.slots) {
    // garages, the tow pad and burnt/burning vehicles never take items: throws fly past them
    if (s.vehicle == null || s.kind === 'garage' || s.kind === 'return') continue;
    const pr = problems(st.vehicles.get(s.vehicle)!);
    if (pr.charred || pr.burning) continue;
    const vx = s.x - p.x, vz = s.z - p.z;
    const along = vx * fx + vz * fz; if (along <= 0 || along > 6.5) continue;
    const side = Math.abs(vx * fz - vz * fx);
    if (side > Math.max(s.w, s.d) / 2 + .35) continue;
    if (along < best) { best = along; hit = s; }
  }
  if (hit) {
    const v = st.vehicles.get(hit.vehicle!)!;
    // forgiving: never silently lose an item mid-air — refuse the throw instead
    if (v.items.includes(kind)) { st.events.push({ type: 'reject', reason: 'Xe đã có món này rồi' }); return false; }
    if (v.items.length >= CAPACITY[v.kind]) { st.events.push({ type: 'reject', reason: 'Xe đầy đồ rồi, lại gần để đổi món' }); return false; }
    attach(v, kind);
    st.events.push({ type: 'throw', kind, from: { x: p.x, z: p.z }, to: { x: hit.x, z: hit.z }, hit: v.id });
    if (hit.kind === 'gate') tryDispatch(st, hit);
  } else {
    st.events.push({ type: 'throw', kind, from: { x: p.x, z: p.z }, to: { x: p.x + fx * 5, z: p.z + fz * 5 }, hit: null });
  }
  return true;
}

function tryDispatch(st: State, s: Slot) {
  if (s.vehicle == null) return;
  const v = st.vehicles.get(s.vehicle)!;
  const o = matchOrder(st, v, s.dest!);
  if (!o) return;
  const mult = COMBO_MULT[Math.min(st.combo, COMBO_MULT.length - 1)];
  const tip = o.timeLeft / o.total > .5 ? CFG.tipBonus : 0;
  const points = Math.round((BASE_POINTS[v.kind] + tip) * mult);
  st.score += points; st.combo++; st.served++;
  st.orders = st.orders.filter(x => x !== o);
  st.vehicles.delete(v.id); s.vehicle = null;
  st.events.push({ type: 'served', order: o, vehicle: v, slot: s, points });
}

export interface Input { mx: number; mz: number; dash: boolean }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Push a circle (player) out of every station footprint; resolving per-axis lets the player slide along edges. */
export function resolve(st: State, x: number, z: number) {
  const R = CFG.radius, b = CFG.bounds;
  for (let pass = 0; pass < 2; pass++) {
    for (const s of st.slots) {
      const hx = s.w / 2, hz = s.d / 2;
      const cx = clamp(x, s.x - hx, s.x + hx), cz = clamp(z, s.z - hz, s.z + hz);
      const ox = x - cx, oz = z - cz, d = Math.hypot(ox, oz);
      if (d >= R) continue;
      if (d > 1e-6) { x = cx + ox / d * R; z = cz + oz / d * R; }
      else {
        const px = hx + R - Math.abs(x - s.x), pz = hz + R - Math.abs(z - s.z);
        if (px < pz) x += Math.sign(x - s.x || 1) * px; else z += Math.sign(z - s.z || 1) * pz;
      }
    }
    x = clamp(x, b.minX, b.maxX); z = clamp(z, b.minZ, b.maxZ);
  }
  return [x, z] as const;
}

export function tick(st: State, dt: number, input: Input) {
  if (st.over) return;
  if (st.tutorial && st.served >= TUTORIAL_ORDERS) { st.tutorial = false; st.nextOrderIn = 2; st.events.push({ type: 'tutorialDone' }); }
  if (!st.tutorial) st.time += dt;
  if (st.time >= st.duration) { st.over = true; return; }
  // player
  const p = st.player;
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (input.dash && p.dashCd <= 0) { p.dashT = CFG.dashTime; p.dashCd = CFG.dashCooldown; }
  const len = Math.hypot(input.mx, input.mz);
  p.moving = len > .1;
  if (p.moving) p.face = Math.atan2(input.mx, input.mz);
  const speed = p.dashT > 0 ? CFG.dashSpeed : CFG.speed * Math.min(1, len);
  p.dashT = Math.max(0, p.dashT - dt);
  if (p.moving || p.dashT > 0) {
    const dx = Math.sin(p.face) * speed * dt, dz = Math.cos(p.face) * speed * dt;
    [p.x, p.z] = resolve(st, p.x + dx, p.z + dz);
  }
  // stations
  for (const s of st.slots) {
    if (s.kind === 'garage' && s.vehicle == null && s.refill != null) {
      s.refill -= dt;
      if (s.refill <= 0) { s.refill = undefined; s.vehicle = spawnVehicle(st, s.spawns!).id; }
    }
    if (s.vehicle == null || s.kind === 'garage') continue;
    const v = st.vehicles.get(s.vehicle)!;
    if (s.kind === 'return') {
      s.towT = (s.towT ?? 0) - dt;
      if (s.towT <= 0) { st.vehicles.delete(v.id); s.vehicle = null; s.towT = undefined; }
      continue;
    }
    if (problems(v).burning) { st.score -= CFG.firePenalty * dt; continue; }
    if (s.kind === 'charger' && !v.charred) {
      if (v.battery < 1) v.battery = Math.min(1, v.battery + dt / CFG.chargeSeconds);
      else {
        v.overcharge += dt;
        if (v.overcharge > CFG.overchargeGrace) st.score -= CFG.overchargePenalty * dt;
        if (v.overcharge > CFG.overchargeBurn) { v.fire = 1; st.events.push({ type: 'fire', vehicle: v }); }
      }
    }
    if (s.kind === 'gate') tryDispatch(st, s);
  }
  // orders
  if (!st.tutorial) for (const o of st.orders) o.timeLeft -= dt;
  for (const o of st.orders.filter(o => o.timeLeft <= 0)) {
    st.orders = st.orders.filter(x => x !== o);
    st.combo = 0; st.missed++; st.score -= CFG.missPenalty;
    st.events.push({ type: 'expired', order: o });
  }
  st.nextOrderIn -= dt;
  const tutorialWaiting = st.tutorial && (st.orders.length > 0 || st.ordersMade >= TUTORIAL_ORDERS);
  if (tutorialWaiting) st.nextOrderIn = 1.2; // next lesson starts ~1s after the previous one is served
  if (st.nextOrderIn <= 0 && !tutorialWaiting && st.orders.length < CFG.maxOrders && st.time < st.duration - 25) {
    const o = makeOrder(st); st.orders.push(o); st.events.push({ type: 'newOrder', order: o });
    const [lo, hi] = st.level.spawnEvery;
    st.nextOrderIn = st.tutorial ? 1.2 : lo + st.rand() * (hi - lo);
  }
}

export const MAX_STARS = 5;
/** 0…5 stars for a score on a level. */
export function stars(score: number, level: Level = LEVELS[0]) { return level.stars.filter(t => score >= t).length; }

export interface Guide { text: string; slot?: Slot; vehicle?: number; button?: 'grab' | 'use' | 'hold' }

/** Next step for the most urgent order — drives the hint text, the tutorial arrow and the glowing button. */
export function guide(st: State): Guide | null {
  const o = [...st.orders].sort((a, b) => a.timeLeft - b.timeLeft)[0];
  const p = st.player;
  const slotOf = (id: number) => st.slots.find(s => s.vehicle === id);
  const rack = st.slots.find(s => s.kind === 'extinguisher');
  const burning = st.slots.find(s => s.vehicle != null && problems(st.vehicles.get(s.vehicle)!).burning);
  if (burning) return p.held?.type === 'tool'
    ? { text: 'Đứng gần xe cháy, giữ nút XỊT!', slot: burning, button: 'hold' }
    : { text: p.held ? 'Xe cháy! Đặt đồ xuống rồi lấy bình cứu hoả' : 'Xe cháy! Lấy bình cứu hoả ở giá đỏ 🧯', slot: p.held ? undefined : rack, button: 'grab' };
  if (p.held?.type === 'tool') return { text: 'Dập xong rồi: cất bình về giá đỏ', slot: rack, button: 'grab' };
  const charred = [...st.vehicles.values()].find(x => x.charred && slotOf(x.id)?.kind !== 'return');
  if (charred) {
    const held = p.held?.type === 'vehicle' && p.held.id === charred.id;
    return held ? { text: 'Xe cháy rụi: thả vào khu sọc cho xe cẩu kéo đi', slot: st.slots.find(s => s.kind === 'return'), button: 'grab' }
      : { text: 'Xe cháy rụi rồi: bê ra xe cẩu', slot: slotOf(charred.id), button: 'grab' };
  }
  if (!o) return st.tutorial ? { text: 'Chờ chút, khách sắp đặt xe qua app…' } : null;
  const heldV = p.held?.type === 'vehicle' ? st.vehicles.get(p.held.id)! : null;
  // vehicles waiting in a bay or already handed to the tow truck aren't "in play"
  const isGarage = (id: number) => { const k = slotOf(id)?.kind; return k === 'garage' || k === 'return'; };
  let v: Vehicle | null = heldV && heldV.kind === o.vehicle ? heldV : null;
  if (!v) {
    const out = [...st.vehicles.values()].filter(x => x.kind === o.vehicle && !isGarage(x.id) && x !== heldV);
    v = out.sort((a, b) => missingItems(o, a).length - missingItems(o, b).length)[0] ?? null;
  }
  if (!v) {
    if (heldV) return { text: 'Đang bê nhầm xe: để vào Ô đỗ hoặc Trả xe', slot: st.slots.find(s => s.kind === 'park' && s.vehicle == null) ?? st.slots.find(s => s.kind === 'return'), button: 'grab' };
    if (p.held?.type === 'item' && !o.items.includes(p.held.kind)) return { text: 'Cất đồ về đúng thùng của nó', slot: st.slots.find(s => s.kind === 'crate' && s.item === (p.held as { kind: ItemKind }).kind), button: 'grab' };
    const g = st.slots.find(s => s.kind === 'garage' && s.spawns === o.vehicle)!;
    return { text: `Khách đặt ${VEHICLE_NAME[o.vehicle]}: lấy xe ở bãi phía dưới`, slot: g, button: 'grab' };
  }
  const held = heldV === v, at = held ? null : slotOf(v.id)!;
  const pr = problems(v);
  const goTo = (kind: SlotKind, text: string): Guide => {
    if (at?.kind === kind) return { text, slot: at };
    if (held) { const dst = st.slots.find(s => s.kind === kind && s.vehicle == null) ?? st.slots.find(s => s.kind === kind)!; return { text: `Đặt xe vào ${text.split(':')[0].toLowerCase()}`, slot: dst, button: 'grab' }; }
    return { text: `Bê ${VEHICLE_NAME[v!.kind]} đi xử lý`, slot: at ?? undefined, button: 'grab' };
  };
  if (pr.broken) {
    const g = goTo('repair', 'Cầu nâng: bấm nút SỬA liên tục để gõ lại chỗ móp');
    return at?.kind === 'repair' ? { ...g, button: 'use' } : g;
  }
  if (pr.dirty) {
    const g = goTo('wash', 'Bồn rửa: bấm nút CỌ liên tục cho sạch bùn');
    return at?.kind === 'wash' ? { ...g, button: 'use' } : g;
  }
  if (pr.lowBattery) {
    const g = goTo('charger', 'Trụ sạc: chờ đầy pin rồi nhấc xe ra');
    return at?.kind === 'charger' ? { text: 'Đang sạc… đầy pin thì nhấc ra ngay, để lâu sẽ bốc khói!', slot: at } : g;
  }
  if (at?.kind === 'charger') return { text: 'Đầy pin rồi! Nhấc xe ra kẻo quá sạc', slot: at, button: 'grab' };
  const needNow = missingItems(o, v)[0];
  if (needNow) {
    const name = ITEM_NAME[needNow];
    if (p.held?.type === 'item' && o.items.includes(p.held.kind) && !v.items.includes(p.held.kind)) return held ? { text: 'Đặt xe xuống trước đã' } : { text: `Gắn ${ITEM_NAME[p.held.kind]} lên xe (hoặc bấm NÉM từ xa)`, slot: at!, button: 'grab' };
    if (held) return { text: `Đặt xe xuống Ô đỗ rồi lấy ${name}`, slot: st.slots.find(s => s.kind === 'park' && s.vehicle == null), button: 'grab' };
    return { text: `Khách cần ${name}: lấy ở kệ giữa sân`, slot: st.slots.find(s => s.kind === 'crate' && s.item === needNow), button: 'grab' };
  }
  const gate = st.slots.find(s => s.kind === 'gate' && s.dest === o.dest)!;
  if (at?.kind === 'gate' && at.dest !== o.dest) return { text: `Nhầm cổng! Đưa sang cổng ${DEST_NAME[o.dest]}`, slot: at, button: 'grab' };
  if (held) return { text: `Đủ rồi! Bê ra cổng ${DEST_NAME[o.dest]}`, slot: gate, button: 'grab' };
  return { text: `Xe sẵn sàng: bê ra cổng ${DEST_NAME[o.dest]}`, slot: at ?? undefined, button: 'grab' };
}
