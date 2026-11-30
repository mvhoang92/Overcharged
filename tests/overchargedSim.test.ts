import { describe, it, expect } from 'vitest';
import { createState, grab, useTap, useHold, tick, requiredItems, attach, LEVELS, gateNeeds, guide, makeOrder, stars, spawnVehicle, problems, isReady, resolve, CFG, TUTORIAL_ORDERS, type State, type Slot } from '../src/overcharged/sim';

const still = { mx: 0, mz: 0, dash: false };
/** Stand on the open-floor side of a station, facing it. */
function standAt(st: State, slot: Slot) {
  const p = st.player;
  if (Math.abs(slot.x) > 2.5) { const side = -Math.sign(slot.x); p.x = slot.x + side * (slot.w / 2 + .3); p.z = slot.z; p.face = Math.atan2(-side, 0); }
  else if (slot.z > 2.5) { p.x = slot.x; p.z = slot.z - slot.d / 2 - .3; p.face = 0; }
  else { p.x = slot.x; p.z = slot.z + slot.d / 2 + .3; p.face = Math.PI; }
}
const find = (st: State, kind: string, extra: (s: Slot) => boolean = () => true) => st.slots.find(s => s.kind === kind && extra(s))!;

describe('overcharged sim', () => {
  it('maps cargo to required items', () => {
    expect(requiredItems('passenger', 'bike')).toEqual(['helmet']);
    expect(requiredItems('passenger', 'vf9')).toEqual([]);
    expect(requiredItems('dog', 'vf5')).toEqual(['petCarrier']);
    expect(requiredItems('goods', 'bike')).toEqual(['box']);
    expect(requiredItems('fresh', 'vf5')).toEqual(['coldBox']);
    expect(requiredItems('family', 'vf9')).toEqual(['childSeat']);
    expect(requiredItems('passenger', 'bike', true)).toEqual(['helmet', 'raincoat']);
    expect(requiredItems('peach', 'bike')).toEqual(['peachBranch']);
  });

  it('first order is a bike to the old town with a passenger', () => {
    const st = createState(1);
    tick(st, 1, still);
    expect(st.orders[0]).toMatchObject({ vehicle: 'bike', dest: 'oldtown', items: ['helmet'] });
  });

  it('full loop: garage → wash → gate with helmet serves the order', () => {
    const st = createState(1);
    tick(st, 1, still);
    const garage = find(st, 'garage', s => s.spawns === 'bike');
    standAt(st, garage);
    grab(st);
    expect(st.player.held?.type).toBe('vehicle');
    const v = st.vehicles.get((st.player.held as { id: number }).id)!;
    expect(v.dirt).toBe(1); // first vehicle is only dirty
    const wash = find(st, 'wash'); standAt(st, wash); grab(st);
    expect(wash.vehicle).toBe(v.id);
    for (let i = 0; i < 8; i++) useTap(st);
    expect(v.dirt).toBe(0);
    grab(st); // pick back up
    const gate = find(st, 'gate', s => s.dest === 'oldtown'); standAt(st, gate); grab(st);
    expect(gateNeeds(st, v, 'oldtown')).toEqual(['item:helmet']);
    const crate = find(st, 'crate', s => s.item === 'helmet'); standAt(st, crate); grab(st);
    expect(st.player.held).toEqual({ type: 'item', kind: 'helmet' });
    standAt(st, gate); grab(st);
    expect(st.served).toBe(1);
    expect(st.score).toBeGreaterThan(0);
    expect(st.orders.length).toBe(0);
  });

  it('overcharge sets the vehicle on fire; extinguish → charred → tow truck', () => {
    const st = createState(2);
    const ch = find(st, 'charger');
    st.vehicles.set(99, { id: 99, kind: 'vf5', dirt: 0, battery: .5, broken: false, repair: 0, items: [], overcharge: 0 });
    ch.vehicle = 99;
    for (let i = 0; i < 40; i++) tick(st, .1, still);
    expect(st.vehicles.get(99)!.battery).toBe(1);
    const before = st.score;
    for (let i = 0; i < (CFG.overchargeBurn + 1) * 10; i++) tick(st, .1, still);
    const v = st.vehicles.get(99)!;
    expect(st.score).toBeLessThan(before);
    expect(problems(v).burning).toBe(true);
    // can't pick up a burning car
    standAt(st, ch); grab(st);
    expect(st.player.held).toBeNull();
    // grab the extinguisher and spray
    standAt(st, find(st, 'extinguisher')); grab(st);
    expect(st.player.held).toEqual({ type: 'tool' });
    standAt(st, ch);
    for (let i = 0; i < 20; i++) useHold(st, .1);
    expect(problems(v)).toMatchObject({ burning: false, charred: true });
    expect(isReady(v)).toBe(false);
    // put the extinguisher back, carry the wreck to the tow pad
    standAt(st, find(st, 'extinguisher')); grab(st);
    expect(st.player.held).toBeNull();
    standAt(st, ch); grab(st);
    expect(st.player.held).toEqual({ type: 'vehicle', id: 99 });
    standAt(st, find(st, 'return')); grab(st);
    expect(find(st, 'return').vehicle).toBe(99);
  });

  it('repair is tap-tap-tap (about 8 taps)', () => {
    const st = createState(3);
    const rp = find(st, 'repair');
    st.vehicles.set(7, { id: 7, kind: 'bike', dirt: 0, battery: 1, broken: true, repair: 0, items: [], overcharge: 0 });
    rp.vehicle = 7; standAt(st, rp);
    for (let i = 0; i < 7; i++) useTap(st);
    expect(st.vehicles.get(7)!.broken).toBe(true);
    useTap(st);
    expect(st.vehicles.get(7)!.broken).toBe(false);
    // holding does nothing for repairs any more
    st.vehicles.get(7)!.broken = true; for (let i = 0; i < 30; i++) useHold(st, .1);
    expect(st.vehicles.get(7)!.broken).toBe(true);
  });

  it('garages show the waiting vehicle and refill after it is taken', () => {
    const st = createState(6);
    const garage = find(st, 'garage', s => s.spawns === 'vf9');
    const waiting = garage.vehicle!;
    expect(st.vehicles.get(waiting)!.kind).toBe('vf9');
    standAt(st, garage);
    grab(st);
    expect(st.player.held).toEqual({ type: 'vehicle', id: waiting });
    expect(garage.vehicle).toBeNull();
    for (let i = 0; i < 15; i++) tick(st, .1, still);
    expect(garage.vehicle).not.toBeNull();
    expect(garage.vehicle).not.toBe(waiting);
  });

  it('return bay removes the vehicle with a fee', () => {
    const st = createState(4);
    st.vehicles.set(50, { id: 50, kind: 'vf9', dirt: 1, battery: 1, broken: false, repair: 0, items: [], overcharge: 0 });
    st.player.held = { type: 'vehicle', id: 50 };
    const rb = find(st, 'return'); standAt(st, rb); grab(st);
    expect(st.score).toBe(-CFG.returnFee);
    expect(rb.vehicle).toBe(50); // waits on the pad for the tow truck
    grab(st); expect(st.player.held).toBeNull(); // can't take it back
    for (let i = 0; i < CFG.towSeconds * 10 + 2; i++) tick(st, .1, still);
    expect(st.vehicles.has(50)).toBe(false);
    expect(rb.vehicle).toBeNull();
  });

  it('expired orders reset combo', () => {
    const st = createState(5);
    st.tutorial = false; st.served = TUTORIAL_ORDERS;
    tick(st, 1, still); st.combo = 3;
    for (let i = 0; i < 110; i++) tick(st, 1, still);
    expect(st.missed).toBeGreaterThan(0);
    expect(st.combo).toBe(0);
  });

  it('level 1 vehicles have exactly one problem', () => {
    const st = createState(8);
    for (let i = 0; i < 40; i++) {
      const pr = problems(spawnVehicle(st, 'vf5'));
      expect([pr.dirty, pr.lowBattery, pr.broken].filter(Boolean).length).toBe(1);
    }
  });

  it('tutorial garages each teach one fix', () => {
    const st = createState(9);
    const g = (k: string) => st.vehicles.get(find(st, 'garage', s => s.spawns === k).vehicle!)!;
    expect(problems(g('bike'))).toMatchObject({ dirty: true, lowBattery: false, broken: false });
    expect(problems(g('vf5'))).toMatchObject({ dirty: false, lowBattery: true, broken: false });
    expect(problems(g('vf9'))).toMatchObject({ dirty: false, lowBattery: false, broken: true });
  });

  it('tutorial freezes the clock and order timers, one order at a time', () => {
    const st = createState(10);
    for (let i = 0; i < 100; i++) tick(st, 1, still);
    expect(st.time).toBe(0);
    expect(st.orders.length).toBe(1);
    expect(st.orders[0].timeLeft).toBe(st.orders[0].total);
    st.served = TUTORIAL_ORDERS; st.orders = [];
    tick(st, .1, still); tick(st, .1, still);
    expect(st.tutorial).toBe(false);
    expect(st.time).toBeGreaterThan(0);
  });

  it('guide walks the first order: garage → wash → scrub → helmet → gate', () => {
    const st = createState(11);
    tick(st, 1, still);
    const bike = find(st, 'garage', s => s.spawns === 'bike');
    expect(guide(st)).toMatchObject({ slot: bike, button: 'grab' });
    standAt(st, bike); grab(st);
    const wash = find(st, 'wash');
    expect(guide(st)).toMatchObject({ slot: wash, button: 'grab' });
    standAt(st, wash); grab(st);
    expect(guide(st)).toMatchObject({ slot: wash, button: 'use' });
    for (let i = 0; i < 8; i++) useTap(st);
    expect(guide(st)?.slot).toBe(find(st, 'crate', s => s.item === 'helmet'));
    const crate = find(st, 'crate', s => s.item === 'helmet'); standAt(st, crate); grab(st);
    expect(guide(st)).toMatchObject({ slot: wash, button: 'grab' });
    standAt(st, wash); grab(st); grab(st);
    expect(guide(st)).toMatchObject({ slot: find(st, 'gate', s => s.dest === 'oldtown'), button: 'grab' });
  });

  it('a car passenger needs no attachment', () => {
    const st = createState(12);
    st.orders.push({ id: 900, vehicle: 'vf9', dest: 'airport', cargo: 'passenger', items: [], timeLeft: 60, total: 60 });
    st.vehicles.set(901, { id: 901, kind: 'vf9', dirt: 0, battery: 1, broken: false, repair: 0, items: [], overcharge: 0 });
    st.player.held = { type: 'vehicle', id: 901 };
    standAt(st, find(st, 'gate', s => s.dest === 'airport')); grab(st);
    expect(st.served).toBe(1);
  });

  it('collision slides the player along a station instead of sticking', () => {
    const st = createState(13);
    const wash = find(st, 'wash');
    // pushing diagonally into the wash's inner edge keeps the z motion
    const [x, z] = resolve(st, wash.x + wash.w / 2 + .1, wash.z);
    expect(x).toBeGreaterThanOrEqual(wash.x + wash.w / 2 + CFG.radius - 1e-6);
    expect(z).toBeCloseTo(wash.z);
  });

  it.each(LEVELS.map((L, i) => [L.name, i] as const))('every station is reachable on %s', (_name, levelIndex) => {
    const st = createState(14, levelIndex);
    // flood-fill walkable grid cells from the player start
    const step = .25, b = CFG.bounds, key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const free = (x: number, z: number) => { const [rx, rz] = resolve(st, x, z); return Math.hypot(rx - x, rz - z) < 1e-6; };
    const seen = new Set<string>(), queue: [number, number][] = [[st.player.x, st.player.z]];
    seen.add(key(st.player.x, st.player.z));
    while (queue.length) {
      const [x, z] = queue.pop()!;
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < b.minX || nx > b.maxX || nz < b.minZ || nz > b.maxZ || seen.has(key(nx, nz)) || !free(nx, nz)) continue;
        seen.add(key(nx, nz)); queue.push([nx, nz]);
      }
    }
    const cells = [...seen].map(k => k.split(',').map(n => +n * step));
    for (const s of st.slots) {
      const near = cells.some(([x, z]) => Math.hypot(Math.max(Math.abs(x - s.x) - s.w / 2, 0), Math.max(Math.abs(z - s.z) - s.d / 2, 0)) <= CFG.reach - .05);
      expect(near, `${s.kind} ${s.dest ?? s.spawns ?? s.item ?? ''}`).toBe(true);
    }
  });

  it('guide ignores a vehicle handed to the tow truck', () => {
    const st = createState(15);
    tick(st, 1, still);
    const bike = find(st, 'garage', s => s.spawns === 'bike'); standAt(st, bike); grab(st);
    const rb = find(st, 'return'); standAt(st, rb); grab(st);
    expect(guide(st)?.slot?.kind).toBe('garage');
  });

  it('vehicles hold several items; a full vehicle bounces the last one', () => {
    const v = { id: 1, kind: 'bike' as const, dirt: 0, battery: 1, broken: false, repair: 0, items: [] as never[], overcharge: 0 };
    expect(attach(v, 'helmet').ok).toBe(true);
    expect(attach(v, 'helmet').ok).toBe(false); // no duplicates
    expect(attach(v, 'raincoat').ok).toBe(true);
    expect(attach(v, 'box')).toEqual({ ok: true, bounced: 'raincoat' });
    expect(v.items).toEqual(['helmet', 'box']);
  });

  it('each level builds its gates and crates from its config', () => {
    LEVELS.forEach((L, i) => {
      const st = createState(20 + i, i);
      expect(st.slots.filter(s => s.kind === 'gate').map(s => s.dest).sort()).toEqual([...L.dests].sort());
      expect(st.slots.filter(s => s.kind === 'crate').map(s => s.item).sort()).toEqual([...L.items].sort());
      expect(st.tutorial).toBe(L.tutorial);
    });
  });

  it('later-level orders only use that level\'s destinations and items', () => {
    LEVELS.forEach((L, i) => {
      const st = createState(40 + i, i); st.tutorial = false;
      for (let k = 0; k < 60; k++) {
        const o = makeOrder(st);
        expect(L.dests).toContain(o.dest);
        for (const it of o.items) expect(L.items).toContain(it);
        if (o.cargo === 'family') expect(o.vehicle).toBe('vf9');
        if (o.dest === 'airport') expect(o.vehicle).not.toBe('bike');
        if (o.cargo === 'peach' || o.cargo === 'kumquat') expect(o.vehicle).toBe('bike');
        if (L.rain && o.vehicle === 'bike') expect(o.items).toContain('raincoat');
      }
    });
  });

  it('rainy bike order needs both helmet and raincoat at the gate', () => {
    const st = createState(60, 3); st.tutorial = false;
    st.orders.push({ id: 900, vehicle: 'bike', dest: 'oldtown', cargo: 'passenger', items: ['helmet', 'raincoat'], timeLeft: 60, total: 60 });
    const v = { id: 901, kind: 'bike' as const, dirt: 0, battery: 1, broken: false, repair: 0, items: ['helmet'] as ('helmet' | 'raincoat')[], overcharge: 0 };
    st.vehicles.set(901, v);
    st.player.held = { type: 'vehicle', id: 901 };
    const gate = find(st, 'gate', s => s.dest === 'oldtown'); standAt(st, gate); grab(st);
    expect(st.served).toBe(0);
    expect(gateNeeds(st, v, 'oldtown')).toEqual(['item:raincoat']);
    st.player.held = { type: 'item', kind: 'raincoat' }; grab(st);
    expect(st.served).toBe(1);
  });

  it('levels 2+ open with an intro order that uses the new item', () => {
    LEVELS.slice(1).forEach((L, k) => {
      const st = createState(70 + k, k + 1);
      tick(st, 1, still);
      const o = st.orders[0];
      expect(o.id).toBe(st.introOrderId);
      expect(o.items).toContain(L.newItems[0]);
      expect(o.total).toBeGreaterThanOrEqual(100);
      expect(L.dests).toContain(o.dest);
    });
  });

  it('bikes never need more items than they can carry', () => {
    LEVELS.forEach((L, i) => {
      const st = createState(90 + i, i); st.tutorial = false; st.ordersMade = 5; void L;
      for (let k = 0; k < 200; k++) { const o = makeOrder(st); expect(o.items.length).toBeLessThanOrEqual({ bike: 2, vf5: 2, vf9: 3 }[o.vehicle]); }
    });
  });

  it('scores map to 0–5 stars per level', () => {
    for (const L of LEVELS) {
      expect(L.stars).toHaveLength(5);
      expect([...L.stars].sort((a, b) => a - b)).toEqual(L.stars);
      expect(stars(L.stars[0] - 1, L)).toBe(0);
      expect(stars(L.stars[0], L)).toBe(1);
      expect(stars(L.stars[2], L)).toBe(3);
      expect(stars(L.stars[4] + 500, L)).toBe(5);
    }
  });
  it('throwing never silently loses an item: duplicate/full vehicles refuse, towed/charred are skipped', () => {
    const st = createState(3);
    const ws = find(st, 'wash');
    st.vehicles.set(50, { id: 50, kind: 'bike', dirt: 0, battery: 1, broken: false, repair: 0, items: ['helmet'], overcharge: 0 });
    ws.vehicle = 50; standAt(st, ws);
    st.player.held = { type: 'item', kind: 'helmet' };
    useTap(st); // already has a helmet → refused, stays in hand
    expect(st.player.held).toEqual({ type: 'item', kind: 'helmet' });
    st.vehicles.get(50)!.items = ['box', 'raincoat']; // full bike
    useTap(st);
    expect(st.player.held).toEqual({ type: 'item', kind: 'helmet' });
    expect(st.vehicles.get(50)!.items).toEqual(['box', 'raincoat']);
    // charred vehicle in the line of fire is skipped (item flies past, not attached)
    st.vehicles.get(50)!.items = []; st.vehicles.get(50)!.charred = true;
    useTap(st);
    expect(st.player.held).toBeNull();
    expect(st.vehicles.get(50)!.items).toEqual([]);
    // tow pad vehicle is skipped too
    const rb = find(st, 'return');
    st.vehicles.set(51, { id: 51, kind: 'vf5', dirt: 0, battery: 1, broken: false, repair: 0, items: [], overcharge: 0 });
    rb.vehicle = 51; rb.towT = 2; standAt(st, rb);
    st.player.held = { type: 'item', kind: 'box' };
    useTap(st);
    expect(st.vehicles.get(51)!.items).toEqual([]);
  });

  it('cannot attach an item to a vehicle waiting for the tow truck', () => {
    const st = createState(3);
    const rb = find(st, 'return');
    st.vehicles.set(52, { id: 52, kind: 'vf5', dirt: 0, battery: 1, broken: false, repair: 0, items: [], overcharge: 0 });
    rb.vehicle = 52; rb.towT = 2; standAt(st, rb);
    st.player.held = { type: 'item', kind: 'box' };
    grab(st);
    expect(st.player.held).toEqual({ type: 'item', kind: 'box' });
    expect(st.vehicles.get(52)!.items).toEqual([]);
  });
});
