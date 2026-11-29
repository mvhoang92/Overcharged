import { CONFIG } from '../config';
import { ComboSystem } from '../core/ComboSystem';
import { ScoreSystem } from '../core/ScoreSystem';
import { VehicleStateMachine } from '../core/VehicleStateMachine';
import { nearestWithin, type Point } from '../core/interaction';
import type { EntityKind, EntityTier, VehicleType } from '../core/types';
import { VEHICLES } from '../data/vehicles';

export const MAP1 = {
  intake: { key: 'intake', position: { x: -2.15, z: 3.18 } },
  wash: { key: 'wash', position: { x: 2.08, z: -1.90 } },
  charger: { key: 'charger', position: { x: -2.12, z: -1.92 } },
  conveyor: { key: 'conveyor', position: { x: 1.62, z: 3.74 } },
  export: { key: 'export', position: { x: 0, z: -4.28 } },
} as const;

const STATIONS = [MAP1.wash, MAP1.charger, MAP1.export];
const DURATION = 120;
const RANGE = 1.18;
const MAX_VEHICLES = 5;

type OrderStyle = 'customer' | 'schoolgirl' | 'schoolboy' | 'streetKid' | 'marketGuest' | 'tourist'
  | 'parcel' | 'vegetables' | 'chicken' | 'cow';
type OrderTemplate = readonly [EntityKind, VehicleType, OrderStyle, number, EntityTier?];

const ARRIVALS: readonly OrderTemplate[] = [
  ['customer', 'bike', 'customer', 1],
  ['goods', 'vf5', 'vegetables', 1],
  ['goods', 'bike', 'parcel', 1],
  ['customer', 'vf5', 'schoolgirl', 1],
  ['customer', 'bike', 'schoolboy', 1],
  ['goods', 'vf5', 'cow', 2, 'vip'],
  ['goods', 'bike', 'chicken', 1],
  ['customer', 'vf5', 'marketGuest', 1],
  ['customer', 'bike', 'streetKid', 1, 'vip'],
  ['customer', 'vf5', 'tourist', 1],
];

export interface Map1Order {
  id: number;
  kind: EntityKind;
  vehicleType: VehicleType;
  style: OrderStyle;
  slots: number;
  tier: EntityTier;
  position: Point;
  deadline: number;
  patience: number;
}

export interface Map1Vehicle {
  id: number;
  type: VehicleType;
  position: Point;
  station: 'intake' | 'wash' | 'charger' | null;
  model: VehicleStateMachine;
  orders: Map1Order[];
}

interface Flight {
  order: Map1Order;
  direction: Point;
  distance: number;
}

interface Departure {
  vehicle: Map1Vehicle;
  startedAt: number;
}

export function capacity(type: VehicleType, kind: EntityKind): number {
  if (type === 'bike') return kind === 'customer' ? 1 : 2;
  return kind === 'customer' ? 3 : 6;
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

export class Map1Session {
  readonly player: Point = { x: -1.25, z: 3.2 };
  readonly facing: Point = { x: -1, z: 0 };
  readonly vehicles: Map1Vehicle[] = [];
  readonly waiting: Map1Order[] = [];
  readonly onFloor: Map1Order[] = [];
  readonly flying: Flight[] = [];
  readonly departures: Departure[] = [];
  readonly score = new ScoreSystem();
  readonly combo = new ComboSystem();
  held: { kind: 'vehicle'; vehicle: Map1Vehicle } | { kind: 'order'; order: Map1Order } | null = null;
  elapsed = 0;
  delivered = 0;
  missed = 0;
  hint = 'Gọi xe máy rồi bấm CẦM/ĐẶT gần cổng nhập.';
  private nextId = 1;
  private nextOrder = 0;
  private nextArrival = CONFIG.conveyorShiftSec;
  private dashUntil = 0;
  private dashReadyAt = 0;

  constructor(private readonly random = Math.random) {
    this.addOrder();
    this.addOrder();
  }

  get timeLeft(): number {
    return Math.max(0, DURATION - this.elapsed);
  }

  get dashReady(): boolean {
    return this.elapsed >= this.dashReadyAt;
  }

  spawnVehicle(type: VehicleType): void {
    if (!this.timeLeft) return;
    if (this.vehicles.some(vehicle => vehicle.station === 'intake')) {
      this.hint = 'Cổng nhập đang có xe.';
      return;
    }
    if (this.vehicles.length >= MAX_VEHICLES) {
      this.hint = 'Sân đã đủ xe. Xuất một chuyến trước nhé.';
      return;
    }
    const model = new VehicleStateMachine(type);
    const condition = this.random();
    // 40% wash, 40% charge, 20% both. Only roll on successful intake.
    model.dirt = condition < .4 || condition >= .8 ? 60 + 10 * Math.floor(this.random() * 5) : 0;
    model.battery = condition < .4 ? 100 : 5 * Math.floor(this.random() * 5);
    this.vehicles.push({
      id: this.nextId++, type, position: { ...MAP1.intake.position },
      station: 'intake', model, orders: [],
    });
    this.hint = !model.dirt ? 'Xe sạch nhưng pin yếu. Mang thẳng tới trụ sạc.'
      : model.battery === 100 ? 'Xe dính bùn, pin đã đầy. Chỉ cần rửa xe.'
        : 'Xe vừa bẩn vừa yếu pin. Rửa trước rồi mang đi sạc.';
  }

  pickPlace(): void {
    if (!this.timeLeft) return;
    if (this.held?.kind === 'vehicle') {
      this.placeVehicle(this.held.vehicle);
      return;
    }
    if (this.held?.kind === 'order') {
      const { order } = this.held;
      const target = nearestWithin(this.player, this.vehicles, RANGE);
      if (target) this.load(target, order);
      else {
        order.position = this.dropPoint();
        this.onFloor.push(order);
        this.held = null;
        this.hint = 'Đã đặt đơn xuống. Đồng hồ đơn vẫn chạy.';
      }
      return;
    }
    const vehicle = nearestWithin(this.player, this.vehicles, RANGE);
    const order = nearestWithin(this.player, [...this.waiting, ...this.onFloor], RANGE);
    if (order && (!vehicle || this.distance(order.position) < this.distance(vehicle.position))) {
      this.removeOrder(order);
      this.held = { kind: 'order', order };
      this.hint = 'CẦM/ĐẶT để lên xe gần bạn · THAO TÁC để ném thẳng tới xe.';
    } else if (vehicle) {
      vehicle.station = null;
      vehicle.model.removeFromCharger();
      vehicle.model.location = 'carried';
      this.held = { kind: 'vehicle', vehicle };
      this.hint = vehicle.model.dirt ? 'Đặt xe vào bồn rửa.'
        : vehicle.model.battery < 100 ? 'Đặt xe vào trụ sạc.'
          : vehicle.orders.length ? 'Đưa xe tới cổng xuất bến hoặc đặt xuống để ghép thêm đơn.'
            : 'Đặt xe xuống gần băng chuyền để đón khách hoặc nhận hàng.';
    } else {
      this.hint = 'Đứng cạnh xe, khách hoặc kiện hàng để nhấc.';
    }
  }

  act(): void {
    if (!this.timeLeft) return;
    if (this.held?.kind === 'order') {
      const { order } = this.held;
      order.position = this.dropPoint();
      this.flying.push({ order, direction: { ...this.facing }, distance: 0 });
      this.held = null;
      return;
    }
    const washVehicle = this.vehicles.find(vehicle => vehicle.station === 'wash');
    if (this.held || !washVehicle || this.distance(MAP1.wash.position) > RANGE) {
      this.hint = 'Đứng tay không cạnh xe ở bồn rửa rồi bấm CỌ nhiều lần.';
      return;
    }
    washVehicle.model.scrubTap();
    this.hint = washVehicle.model.dirt
      ? `Rửa xe: còn ${washVehicle.model.dirt}% bùn.`
      : washVehicle.model.battery < 100 ? 'Xe sạch rồi! Nhấc xe lên và mang tới trụ sạc.'
        : 'Xe sạch và đầy pin! Đón khách hoặc nhận hàng ngay.';
  }

  dash(): void {
    if (!this.timeLeft || !this.dashReady) return;
    this.dashUntil = this.elapsed + CONFIG.dashDurationMs / 1000;
    this.dashReadyAt = this.elapsed + CONFIG.dashCooldownMs / 1000;
  }

  update(dt: number, move: Point): void {
    const target = this.elapsed + Math.min(dt, this.timeLeft);
    while (this.elapsed + 1e-8 < target) {
      const step = Math.min(.05, target - this.elapsed);
      this.movePlayer(step, move);
      this.elapsed += step;
      if (target - this.elapsed < 1e-8) this.elapsed = target;
      this.expireOrders();
      this.chargeVehicles(step);
      this.updateFlights(step);
      if (this.timeLeft && this.elapsed + 1e-8 >= this.nextArrival) {
        this.nextArrival += CONFIG.conveyorShiftSec;
        this.addOrder();
      }
      while (this.departures.length && this.elapsed - this.departures[0].startedAt >= 1.5) {
        this.departures.shift();
      }
    }
  }

  private movePlayer(dt: number, move: Point): void {
    const length = Math.hypot(move.x, move.z);
    const dashing = this.elapsed < this.dashUntil;
    if (length && !dashing) {
      this.facing.x = move.x / length;
      this.facing.z = move.z / length;
    }
    const speed = dashing ? 8.5 : (this.held ? 3.6 : 4.5) * Math.min(length, 1);
    this.player.x = clamp(this.player.x + this.facing.x * speed * dt, 3.58);
    this.player.z = clamp(this.player.z + this.facing.z * speed * dt, 5.12);
  }

  private distance(point: Point): number {
    return Math.hypot(this.player.x - point.x, this.player.z - point.z);
  }

  private dropPoint(): Point {
    return {
      x: clamp(this.player.x + this.facing.x * .6, 3.58),
      z: clamp(this.player.z + this.facing.z * .6, 5.12),
    };
  }

  private placeVehicle(vehicle: Map1Vehicle): void {
    const station = nearestWithin(this.player, STATIONS, RANGE);
    if (station?.key === 'export') {
      if (!vehicle.model.canExport) {
        this.hint = 'Xe cần sạch, đầy pin và có ít nhất một đơn còn hạn.';
        return;
      }
      const points = vehicle.orders.reduce((sum, order) => sum
        + VEHICLES[vehicle.type].basePoints * (order.tier === 'vip' ? CONFIG.vipMultiplier : 1), 0);
      this.score.addDelivery(points * this.combo.multiplier);
      this.combo.onDelivery();
      this.delivered += vehicle.orders.length;
      this.hint = `Đã xuất chuyến · giao ${vehicle.orders.length} đơn!`;
      vehicle.model.exported = true;
      vehicle.position = { ...MAP1.export.position };
      this.departures.push({ vehicle, startedAt: this.elapsed });
      this.vehicles.splice(this.vehicles.indexOf(vehicle), 1);
    } else if (station) {
      if (this.vehicles.some(entry => entry.station === station.key)) {
        this.hint = 'Trạm đang có xe.';
        return;
      }
      if (station.key === 'charger' && vehicle.model.dirt) {
        this.hint = 'Rửa sạch xe trước khi sạc.';
        return;
      }
      vehicle.station = station.key;
      vehicle.position = { ...station.position };
      if (station.key === 'charger') {
        vehicle.model.placeOnCharger();
        this.hint = 'Đang sạc. Pin đầy thì nhấc xe ra để tránh trừ điểm.';
      } else {
        vehicle.model.location = 'wash';
        this.hint = vehicle.model.dirt ? `Bấm CỌ ${Math.ceil(vehicle.model.dirt / CONFIG.scrubPerTap)} lần để rửa sạch xe.` : 'Xe đã sạch.';
      }
    } else {
      vehicle.position = this.dropPoint();
      vehicle.model.location = 'floor';
      this.hint = 'Đã đặt xe xuống. Có thể đưa khách hoặc hàng tới xe.';
    }
    this.held = null;
  }

  private load(vehicle: Map1Vehicle, order: Map1Order): void {
    const problem = this.loadProblem(vehicle, order);
    if (problem) {
      this.hint = problem;
      return;
    }
    this.attach(vehicle, order);
    this.held = null;
  }

  private attach(vehicle: Map1Vehicle, order: Map1Order): void {
    vehicle.orders.push(order);
    this.syncLoad(vehicle);
    const total = vehicle.orders.reduce((sum, item) => sum + item.slots, 0);
    this.hint = `Đã nhận đơn (${total}/${capacity(vehicle.type, order.kind)}). Có thể xuất ngay hoặc ghép thêm.`;
  }

  private syncLoad(vehicle: Map1Vehicle): void {
    const first = vehicle.orders[0];
    vehicle.model.loadedWith = first ? { vehicleReq: VEHICLES[vehicle.type].req, tier: first.tier } : null;
  }

  private loadProblem(vehicle: Map1Vehicle, order: Map1Order): string {
    if (vehicle.model.dirt || vehicle.model.battery < 100) return 'Xe phải sạch và đầy pin.';
    if (vehicle.type !== order.vehicleType) return 'Sai loại xe. Xem biểu tượng trên bong bóng đơn.';
    if (vehicle.orders.length && vehicle.orders[0].kind !== order.kind) return 'Chuyến này đã chọn chở khách hoặc chở hàng.';
    const used = vehicle.orders.reduce((sum, entry) => sum + entry.slots, 0);
    return used + order.slots > capacity(vehicle.type, order.kind) ? 'Xe không còn đủ chỗ.' : '';
  }

  private chargeVehicles(dt: number): void {
    for (const vehicle of this.vehicles) {
      if (vehicle.station !== 'charger') continue;
      const { model } = vehicle;
      const excess = model.battery >= 100 ? Math.max(0, dt - model.overchargeTimer) : 0;
      const previous = model.battery;
      model.update(dt);
      if (previous < 100 && model.battery === 100) this.hint = 'Pin 100%! Nhấc xe khỏi trụ sạc.';
      if (excess) this.score.addPenalty(CONFIG.overchargePenaltyPerSec, excess);
    }
  }

  private updateFlights(dt: number): void {
    for (let i = this.flying.length - 1; i >= 0; i -= 1) {
      const flight = this.flying[i];
      const { order, direction } = flight;
      const travel = Math.min(CONFIG.throwRange - flight.distance, CONFIG.throwSpeed * dt);
      flight.distance += travel;
      order.position.x = clamp(order.position.x + direction.x * travel, 3.58);
      order.position.z = clamp(order.position.z + direction.z * travel, 5.12);
      const eligible = this.vehicles.filter(vehicle => !this.loadProblem(vehicle, order)
        && (vehicle.position.x - order.position.x) * direction.x + (vehicle.position.z - order.position.z) * direction.z >= -.2);
      const target = nearestWithin(order.position, eligible, .77);
      if (!target && flight.distance < CONFIG.throwRange - 1e-8) continue;
      this.flying.splice(i, 1);
      if (target) this.attach(target, order);
      else this.onFloor.push(order);
    }
  }

  private addOrder(): void {
    if (this.waiting.length >= CONFIG.conveyorSlots) {
      this.waiting.shift();
      this.miss();
    }
    const [kind, vehicleType, style, slots, tier = 'normal'] = ARRIVALS[this.nextOrder % ARRIVALS.length];
    const patience = tier === 'vip' ? 44 : 56;
    this.nextOrder += 1;
    this.waiting.push({
      id: this.nextId++, kind, vehicleType, style, slots, tier, patience,
      deadline: this.elapsed + patience, position: { x: 0, z: MAP1.conveyor.position.z },
    });
    this.layoutWaiting();
  }

  private layoutWaiting(): void {
    this.waiting.forEach((order, index) => { order.position.x = .59 + index * .69; });
  }

  private removeOrder(order: Map1Order): void {
    const index = this.waiting.indexOf(order);
    if (index >= 0) {
      this.waiting.splice(index, 1);
      this.layoutWaiting();
    } else {
      this.onFloor.splice(this.onFloor.indexOf(order), 1);
    }
  }

  private expireOrders(): void {
    const expired = (order: Map1Order) => order.deadline <= this.elapsed + 1e-8;
    for (const list of [this.waiting, this.onFloor, ...this.vehicles.map(vehicle => vehicle.orders)]) {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        if (!expired(list[i])) continue;
        list.splice(i, 1);
        this.miss();
      }
    }
    for (const vehicle of this.vehicles) this.syncLoad(vehicle);
    for (let i = this.flying.length - 1; i >= 0; i -= 1) {
      if (!expired(this.flying[i].order)) continue;
      this.flying.splice(i, 1);
      this.miss();
    }
    if (this.held?.kind === 'order' && expired(this.held.order)) {
      this.held = null;
      this.miss();
    }
    this.layoutWaiting();
  }

  private miss(): void {
    this.missed += 1;
    this.score.addPenalty(CONFIG.missPenalty, 1);
    this.combo.onMiss();
    this.hint = 'Mất một đơn · trừ 50 điểm và mất combo.';
  }
}
