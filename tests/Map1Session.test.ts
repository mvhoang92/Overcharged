import { describe, expect, it } from 'vitest';
import { Map1Session, MAP1 } from '../src/map1/Map1Session';
import type { VehicleType } from '../src/core/types';

function prepareVehicle(game: Map1Session, type: VehicleType) {
  game.spawnVehicle(type);
  Object.assign(game.player, MAP1.intake.position);
  game.pickPlace();
  Object.assign(game.player, MAP1.wash.position);
  game.pickPlace();
  for (let tap = 0; tap < 10; tap += 1) game.act();
  game.pickPlace();
  Object.assign(game.player, MAP1.charger.position);
  game.pickPlace();
  game.update(8, { x: 0, z: 0 });
  return game.vehicles[0];
}

describe('Trạm Quận 1', () => {
  it.each(['bike', 'vf5'] as const)('can send %s to wash only, charge only, or both', type => {
    for (const [roll, dirty, low] of [[.1, true, false], [.51, false, true], [.96, true, true]] as const) {
      const game = new Map1Session(() => roll);
      game.spawnVehicle(type);
      const { model } = game.vehicles[0];
      expect(model.dirt > 0).toBe(dirty);
      expect(model.battery < 100).toBe(low);
      Object.assign(game.player, MAP1.intake.position);
      game.pickPlace();
      if (dirty) {
        Object.assign(game.player, MAP1.wash.position);
        game.pickPlace();
        const taps = Math.ceil(model.dirt / 10);
        for (let tap = 0; tap < taps; tap++) game.act();
        game.pickPlace();
      }
      if (low) {
        Object.assign(game.player, MAP1.charger.position);
        game.pickPlace();
        game.update(8, { x: 0, z: 0 });
      }
      expect(model.dirt).toBe(0);
      expect(model.battery).toBe(100);
    }
  });
  it('prepares a bike, takes a waiting passenger and exports the trip', () => {
    const game = new Map1Session(() => .99);
    const bike = prepareVehicle(game, 'bike');
    const passenger = game.waiting.find(order => order.kind === 'customer')!;
    Object.assign(game.player, passenger.position);
    game.pickPlace();
    Object.assign(game.player, bike.position);
    game.pickPlace();
    expect(bike.orders.map(order => order.id)).toEqual([passenger.id]);
    game.pickPlace();
    Object.assign(game.player, MAP1.export.position);
    game.pickPlace();
    expect(game.delivered).toBe(1);
    expect(game.score.score).toBeGreaterThan(0);
    expect(game.vehicles).toHaveLength(0);
  });

  it('drops an expired order on a loaded vehicle exactly once and leaves the vehicle usable', () => {
    const game = new Map1Session(() => .99);
    const bike = prepareVehicle(game, 'bike');
    const passenger = game.waiting.find(order => order.kind === 'customer')!;
    Object.assign(game.player, passenger.position);
    game.pickPlace();
    Object.assign(game.player, bike.position);
    game.pickPlace();
    game.update(passenger.deadline - game.elapsed, { x: 0, z: 0 });
    expect(bike.orders).toHaveLength(0);
    expect(bike.model.dirt).toBe(0);
    expect(bike.model.battery).toBe(100);
    const missed = game.missed;
    expect(missed).toBeGreaterThan(0);
    game.update(.01, { x: 0, z: 0 });
    expect(game.missed).toBe(missed);
  });

  it('rejects another bike passenger when its single seat is already filled', () => {
    const game = new Map1Session(() => .99);
    const bike = prepareVehicle(game, 'bike');
    const first = game.waiting.find(order => order.kind === 'customer')!;
    Object.assign(game.player, first.position);
    game.pickPlace();
    Object.assign(game.player, bike.position);
    game.pickPlace();
    game.update(24, { x: 0, z: 0 });
    const second = game.waiting.find(order => order.kind === 'customer' && order.vehicleType === 'bike')!;
    expect(second.id).not.toBe(first.id);
    Object.assign(game.player, second.position);
    game.pickPlace();
    Object.assign(game.player, bike.position);
    game.pickPlace();
    expect(bike.orders.map(order => order.id)).toEqual([first.id]);
    expect(game.held?.kind).toBe('order');
  });

  it('exports mixed-size freight as separate deliveries but increases combo once', () => {
    const game = new Map1Session(() => .99);
    const taxi = prepareVehicle(game, 'vf5');
    const vegetables = game.waiting.find(order => order.style === 'vegetables')!;
    Object.assign(game.player, vegetables.position);
    game.pickPlace();
    Object.assign(game.player, taxi.position);
    game.pickPlace();
    game.update(24, { x: 0, z: 0 });
    const cow = game.waiting.find(order => order.style === 'cow')!;
    Object.assign(game.player, cow.position);
    game.pickPlace();
    Object.assign(game.player, taxi.position);
    game.pickPlace();
    expect(taxi.orders.map(order => order.slots)).toEqual([1, 2]);
    game.pickPlace();
    Object.assign(game.player, MAP1.export.position);
    game.pickPlace();
    expect(game.delivered).toBe(2);
    expect(game.score.score).toBe(600);
    expect(game.combo.streak).toBe(1);
  });
});
