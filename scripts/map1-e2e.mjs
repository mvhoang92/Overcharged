import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:5199').replace(/\/+$/, '');
const GAME_URL = process.env.GAME_URL || `${BASE_URL}/map1.html`;
const OUT_DIR = 'scripts/out';
const RANGE = 1.18;

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function fmt(ms) {
  return `${(ms / 1000).toFixed(2)}s (${Math.round(ms)}ms)`;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  let browser;
  const stepTimings = [];
  const consoleErrors = [];
  const pageErrors = [];
  let dashUsed = false;

  const t0 = performance.now();
  function recordStep(name, startMs, detail = '') {
    const durationMs = performance.now() - startMs;
    stepTimings.push({ name, durationMs, detail });
    console.log(`[STEP] ${name}: ${fmt(durationMs)}${detail ? ` — ${detail}` : ''}`);
  }

  try {
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true })
      .catch(() => chromium.launch({ headless: true }));
    const context = await browser.newContext({
      viewport: { width: 360, height: 740 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);

    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', err => {
      pageErrors.push(err.message);
    });

    async function getState() {
      return page.evaluate(() => window.__map1?.state ?? null);
    }

    async function getStickGeometry() {
      const box = await page.locator('#stick').boundingBox();
      if (!box) throw new Error('Joystick #stick not found or has no bounding box');
      return {
        cx: box.x + box.width / 2,
        cy: box.y + box.height / 2,
        radius: Math.max(24, box.width * 0.42),
      };
    }

    // Real touch/pointer drag on #stick: touchStart at center -> touchMove offset -> hold -> touchEnd.
    async function nudgeStick(ux, uz, holdMs) {
      const { cx, cy, radius } = await getStickGeometry();
      const throwPx = Math.min(radius + 4, cx - 2, 358 - cx, cy - 2, 738 - cy);
      const tx = cx + ux * throwPx;
      const ty = cy + uz * throwPx;

      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: cx, y: cy, id: 0 }],
      });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: tx, y: ty, id: 0 }],
      });
      await page.waitForTimeout(holdMs);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    }

    async function navigateTo(getTarget, { tolerance = 0.72, timeoutMs = 15000, useDash = false, label = 'target' } = {}) {
      const deadline = performance.now() + timeoutMs;
      let stuckCount = 0;
      let prevDist = Infinity;

      while (performance.now() < deadline) {
        const state = await getState();
        const target = getTarget(state);
        if (!target) throw new Error(`Navigation target disappeared (${label})`);

        const dx = target.x - state.player.x;
        const dz = target.z - state.player.z;
        const d = Math.hypot(dx, dz);
        if (d <= tolerance) return state;

        if (Math.abs(prevDist - d) < 0.015) stuckCount += 1;
        else stuckCount = 0;
        if (stuckCount >= 12) {
          throw new Error(
            `Stuck navigating to ${label}: player=(${state.player.x.toFixed(2)}, ${state.player.z.toFixed(2)}), `
            + `target=(${target.x.toFixed(2)}, ${target.z.toFixed(2)}), dist=${d.toFixed(2)}`
          );
        }
        prevDist = d;

        const ux = dx / d;
        const uz = dz / d;
        const speed = state.held ? 3.6 : 4.5;
        const holdMs = Math.max(45, Math.min(240, Math.round((d / speed) * 760)));

        await nudgeStick(ux, uz, holdMs);

        if (useDash && !dashUsed && d > 2.4 && state.dashReady) {
          const afterTurn = await getState();
          const remaining = dist(afterTurn.player, target);
          if (remaining > 2.0 && afterTurn.dashReady) {
            await page.locator('#dash').tap();
            dashUsed = true;
            await page.waitForTimeout(170);
          }
        }
      }

      const finalState = await getState();
      const target = getTarget(finalState);
      throw new Error(
        `Timed out navigating to ${label}: player=(${finalState.player.x.toFixed(2)}, ${finalState.player.z.toFixed(2)}), `
        + `target=${target ? `(${target.x.toFixed(2)}, ${target.z.toFixed(2)})` : 'null'}`
      );
    }

    // 1. Open page & press #start
    let stepStart = performance.now();
    await page.goto(GAME_URL, { waitUntil: 'networkidle' });
    await page.locator('#start').waitFor({ state: 'visible', timeout: 15000 });
    const hasHook = await page.evaluate(() => Boolean(window.__map1));
    if (!hasHook) {
      const urlWithE2E = new URL(GAME_URL);
      urlWithE2E.searchParams.set('e2e', '1');
      await page.goto(urlWithE2E.toString(), { waitUntil: 'networkidle' });
      await page.locator('#start').waitFor({ state: 'visible', timeout: 15000 });
    }
    await page.waitForFunction(() => Boolean(window.__map1), { timeout: 10000 });
    await page.screenshot({ path: `${OUT_DIR}/01-start-screen.png` });
    await page.locator('#start').tap();
    await page.waitForFunction(() => window.__map1?.state?.running === true, { timeout: 5000 });
    await page.screenshot({ path: `${OUT_DIR}/02-started.png` });
    recordStep('1. Start game', stepStart);

    // 2. Spawn bike
    stepStart = performance.now();
    await page.locator('[data-spawn="bike"]').tap();
    await page.waitForFunction(() => (window.__map1?.state?.vehicles?.length ?? 0) >= 1, { timeout: 5000 });
    let state = await getState();
    const bike = state.vehicles[0];
    const bikeId = bike.id;
    await page.screenshot({ path: `${OUT_DIR}/03-bike-spawned.png` });
    recordStep('2. Spawn bike', stepStart, `id=${bikeId}, dirt=${bike.dirt}%, battery=${bike.battery}%`);

    // 3. Pick up bike at intake
    stepStart = performance.now();
    state = await navigateTo(
      s => s.vehicles.find(v => v.id === bikeId)?.position,
      { tolerance: 0.92, label: 'intake bike' },
    );
    await page.locator('#pick').tap();
    await page.waitForFunction(
      id => window.__map1?.state?.held?.kind === 'vehicle' && window.__map1.state.held.vehicleId === id,
      bikeId,
      { timeout: 3000 },
    );
    await page.screenshot({ path: `${OUT_DIR}/04-picked-bike.png` });
    recordStep('3. Pick bike from intake', stepStart);

    // 4. Wash if dirty
    state = await getState();
    let currentBike = state.vehicles.find(v => v.id === bikeId);
    if (currentBike.dirt > 0) {
      stepStart = performance.now();
      await navigateTo(s => s.stations.wash, { tolerance: 0.75, useDash: true, label: 'wash station' });
      await page.locator('#pick').tap();
      await page.waitForFunction(
        id => {
          const s = window.__map1?.state;
          const v = s?.vehicles.find(item => item.id === id);
          return s?.held === null && v?.station === 'wash';
        },
        bikeId,
        { timeout: 3000 },
      );
      await page.screenshot({ path: `${OUT_DIR}/05-at-wash.png` });

      let taps = 0;
      while (taps < 20) {
        const s = await getState();
        const v = s.vehicles.find(item => item.id === bikeId);
        if (v.dirt === 0) break;
        await page.locator('#act').tap();
        taps += 1;
        await page.waitForTimeout(35);
      }
      state = await getState();
      currentBike = state.vehicles.find(v => v.id === bikeId);
      if (currentBike.dirt !== 0) {
        throw new Error(`Bike still dirty after ${taps} #act taps: dirt=${currentBike.dirt}, hint="${state.hint}"`);
      }
      await page.screenshot({ path: `${OUT_DIR}/06-washed.png` });

      await page.locator('#pick').tap();
      await page.waitForFunction(
        id => window.__map1?.state?.held?.kind === 'vehicle' && window.__map1.state.held.vehicleId === id,
        bikeId,
        { timeout: 3000 },
      );
      recordStep('4. Wash bike', stepStart, `${taps} taps`);
    } else {
      stepTimings.push({ name: '4. Wash bike', durationMs: 0, detail: 'skipped (already clean)' });
      console.log('[STEP] 4. Wash bike: skipped (already clean)');
    }

    // 5. Charge if battery < 100
    state = await getState();
    currentBike = state.vehicles.find(v => v.id === bikeId);
    if (currentBike.battery < 100) {
      stepStart = performance.now();
      await navigateTo(s => s.stations.charger, { tolerance: 0.75, label: 'charger station' });
      await page.locator('#pick').tap();
      await page.waitForFunction(
        id => {
          const s = window.__map1?.state;
          const v = s?.vehicles.find(item => item.id === id);
          return s?.held === null && v?.station === 'charger';
        },
        bikeId,
        { timeout: 3000 },
      );
      await page.screenshot({ path: `${OUT_DIR}/07-charging.png` });

      await page.waitForFunction(
        id => (window.__map1?.state?.vehicles.find(item => item.id === id)?.battery ?? 0) >= 100,
        bikeId,
        { timeout: 30000, polling: 100 },
      );
      await page.screenshot({ path: `${OUT_DIR}/08-charged.png` });

      await page.locator('#pick').tap();
      await page.waitForFunction(
        id => window.__map1?.state?.held?.kind === 'vehicle' && window.__map1.state.held.vehicleId === id,
        bikeId,
        { timeout: 3000 },
      );
      recordStep('5. Charge bike', stepStart);
    } else {
      stepTimings.push({ name: '5. Charge bike', durationMs: 0, detail: 'skipped (already 100%)' });
      console.log('[STEP] 5. Charge bike: skipped (already 100%)');
    }

    // 6. Place bike near conveyor (outside belt RANGE so picking order won't grab bike)
    stepStart = performance.now();
    const stagingSpot = { x: 0.6, z: 1.5 };
    await navigateTo(() => stagingSpot, { tolerance: 0.55, useDash: true, label: 'conveyor staging spot' });
    await page.locator('#pick').tap();
    await page.waitForFunction(() => window.__map1?.state?.held === null, { timeout: 3000 });
    await page.screenshot({ path: `${OUT_DIR}/09-bike-near-conveyor.png` });
    recordStep('6. Place bike near conveyor', stepStart);

    // 7. Pick matching bike order and load onto bike.
    // The conveyor holds CONFIG.conveyorSlots (4) orders and a new one arrives every 8s; when it is
    // full the OLDEST waiting order is pushed off. So never chase the oldest order: prefer orders
    // already on the floor (never pushed off), else the NEWEST bike order on the belt, and re-pick
    // if the target still vanishes mid-walk.
    stepStart = performance.now();
    const MIN_SLACK_SEC = 10;
    function chooseBikeOrder(s) {
      const ok = o => o.vehicleType === 'bike' && o.deadline - s.elapsed > MIN_SLACK_SEC;
      const floor = s.onFloor.filter(ok);
      if (floor.length) return floor[0].id;
      const belt = s.waiting.filter(ok);
      return belt.length ? belt[belt.length - 1].id : null;
    }
    let targetOrderId = null;
    let pickedOrderId = null;
    for (let attempt = 1; attempt <= 3 && pickedOrderId === null; attempt += 1) {
      targetOrderId = null;
      const orderDeadline = performance.now() + 15000;
      while (performance.now() < orderDeadline && targetOrderId === null) {
        state = await getState();
        targetOrderId = chooseBikeOrder(state);
        if (targetOrderId === null) await page.waitForTimeout(200);
      }
      if (targetOrderId === null) {
        throw new Error('No eligible bike order found on conveyor or floor');
      }
      try {
        await navigateTo(
          s => [...s.waiting, ...s.onFloor].find(o => o.id === targetOrderId)?.position,
          { tolerance: 0.30, label: `bike order #${targetOrderId}` },
        );
      } catch (err) {
        if (attempt < 3 && String(err?.message).includes('Navigation target disappeared')) {
          console.log(`[RETRY] bike order #${targetOrderId} left the belt before pickup (attempt ${attempt}); choosing another`);
          continue;
        }
        throw err;
      }
      // remember which orders are bike orders right before the tap: picking takes the nearest
      // order in range, which can be the neighbour on the belt — any bike order is fine to load
      const before = await getState();
      const bikeOrderIds = new Set([...before.waiting, ...before.onFloor].filter(o => o.vehicleType === 'bike').map(o => o.id));
      await page.locator('#pick').tap();
      await page.waitForFunction(() => window.__map1?.state?.held?.kind === 'order', { timeout: 3000 });
      state = await getState();
      if (!bikeOrderIds.has(state.held?.orderId)) {
        throw new Error(`Expected to pick a bike order (target #${targetOrderId}), got held=${JSON.stringify(state.held)}`);
      }
      pickedOrderId = state.held.orderId;
    }
    if (pickedOrderId === null) throw new Error(`Could not pick a bike order after 3 attempts (last target #${targetOrderId})`);
    await page.screenshot({ path: `${OUT_DIR}/10-picked-order.png` });

    await navigateTo(
      s => s.vehicles.find(v => v.id === bikeId)?.position,
      { tolerance: 0.72, label: 'staged bike for loading' },
    );
    await page.locator('#pick').tap();
    await page.waitForFunction(
      id => {
        const s = window.__map1?.state;
        const v = s?.vehicles.find(item => item.id === id);
        return s?.held === null && (v?.orders?.length ?? 0) >= 1 && v?.canExport === true;
      },
      bikeId,
      { timeout: 3000 },
    );
    await page.screenshot({ path: `${OUT_DIR}/11-order-loaded.png` });
    recordStep('7. Pick & load order onto bike', stepStart, `orderId=${pickedOrderId}`);

    // 8. Pick loaded bike, carry to export gate, and export
    stepStart = performance.now();
    state = await getState();
    currentBike = state.vehicles.find(v => v.id === bikeId);
    if (dist(state.player, currentBike.position) > RANGE - 0.1) {
      await navigateTo(
        s => s.vehicles.find(v => v.id === bikeId)?.position,
        { tolerance: 0.72, label: 'loaded bike' },
      );
    }
    await page.locator('#pick').tap();
    await page.waitForFunction(
      id => window.__map1?.state?.held?.kind === 'vehicle' && window.__map1.state.held.vehicleId === id,
      bikeId,
      { timeout: 3000 },
    );

    await navigateTo(s => s.stations.export, { tolerance: 0.72, useDash: true, label: 'export gate' });
    await page.screenshot({ path: `${OUT_DIR}/12-at-export.png` });
    await page.locator('#pick').tap();
    await page.waitForFunction(() => (window.__map1?.state?.delivered ?? 0) >= 1, { timeout: 3000 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT_DIR}/13-exported.png` });
    recordStep('8. Carry & export delivery', stepStart, `dashUsed=${dashUsed}`);

    // 9. Assertions
    state = await getState();
    const scoreText = await page.locator('#score').textContent();
    const parsedScore = Number.parseInt(String(scoreText ?? '').replace(/[^\d-]/g, ''), 10);

    if (!(state.delivered >= 1)) {
      throw new Error(`Expected delivered >= 1, got ${state.delivered}`);
    }
    if (!(state.score > 0)) {
      throw new Error(`Expected state.score > 0, got ${state.score}`);
    }
    if (!Number.isFinite(parsedScore) || parsedScore <= 0) {
      throw new Error(`Expected #score DOM > 0, got "${scoreText}"`);
    }
    if (consoleErrors.length) {
      throw new Error(`Console errors: ${consoleErrors.join(' | ')}`);
    }
    if (pageErrors.length) {
      throw new Error(`Page errors: ${pageErrors.join(' | ')}`);
    }

    const totalMs = performance.now() - t0;
    console.log(`[SUMMARY] delivered=${state.delivered}, score=${state.score} ("${scoreText}"), dashUsed=${dashUsed}, total=${fmt(totalMs)}`);
    console.log('MAP1_E2E_OK');
  } finally {
    if (browser) await browser.close();
  }
}

main().catch(err => {
  console.error('MAP1_E2E_FAILED:', err);
  process.exitCode = 1;
});
