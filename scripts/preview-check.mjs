import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:5199').replace(/\/+$/, '');
const URL = process.env.PREVIEW_URL || `${BASE_URL}/docs/concepts/entity-preview.html`;
const OUT_DIR = 'scripts/out';

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  let browser;
  try {
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true })
      .catch(() => chromium.launch({ headless: true }));

    const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
const errors = [];
page.on('console', msg => {
  if (msg.type() === 'error') errors.push(`CONSOLE: ${msg.text()}`);
});
page.on('pageerror', err => errors.push(`PAGEERROR: ${err.message}`));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForFunction(() => Boolean(window.__preview), { timeout: 15000 });
await page.waitForTimeout(300);

const layout = await page.evaluate(() => {
  const viewerCanvas = document.querySelector('#viewer canvas');
  const arenaCanvas = document.querySelector('#arena canvas');
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    viewerRect: viewerCanvas?.getBoundingClientRect().toJSON() ?? null,
    arenaRect: arenaCanvas?.getBoundingClientRect().toJSON() ?? null,
  };
});
console.log('LAYOUT_360x740:', JSON.stringify(layout));
assert(layout.scrollWidth <= layout.innerWidth, `Horizontal overflow at 360px: ${layout.scrollWidth} > ${layout.innerWidth}`);
assert(layout.viewerRect?.width > 0 && layout.viewerRect?.height > 0, 'Viewer canvas has zero size');
assert(layout.arenaRect?.width > 0 && layout.arenaRect?.height > 0, 'Arena canvas has zero size');

const states = [
  { key: 'empty', file: '01-empty.png', expectMode: 'empty', hasLoad: false },
  { key: 'passenger', file: '02-passenger.png', expectMode: 'passenger', hasLoad: true },
  { key: 'vegetables', file: '03-vegetables.png', expectMode: 'cargo', hasLoad: true },
  { key: 'cow', file: '04-cow.png', expectMode: 'cargo', hasLoad: true },
];

for (const s of states) {
  await page.locator(`[data-carry-state="${s.key}"]`).click();
  await page.waitForTimeout(150);

  const info = await page.evaluate(() => ({
    state: window.__preview.getState(),
    measure: window.__preview.measure(),
    pressed: document.querySelector('[data-carry-state][aria-pressed="true"]')?.getAttribute('data-carry-state'),
  }));
  console.log(`STATE_${s.key}:`, JSON.stringify(info));

  assert(info.pressed === s.key, `Expected pressed button ${s.key}, got ${info.pressed}`);
  assert(info.state.carryMode === s.expectMode, `Expected mode ${s.expectMode}, got ${info.state.carryMode}`);

  for (const viewName of ['viewer', 'arena']) {
    const m = info.measure[viewName];
    assert(m, `Missing measure for ${viewName}`);
    for (const foot of m.feet) {
      assert(
        foot.minY <= 0.02 && foot.maxY >= 0 && Math.abs(foot.minY) <= 0.06,
        `${s.key} ${viewName} foot ${foot.side} not on floor: minY=${foot.minY}, maxY=${foot.maxY}`
      );
    }
    if (s.hasLoad) {
      assert(m.maxHandLoadGap !== null && m.maxHandLoadGap <= 0.05, `${s.key} ${viewName} hands not touching load: maxHandLoadGap=${m.maxHandLoadGap}`);
    }
    if (s.key === 'passenger') {
      assert(m.faceVisibility, `${s.key} ${viewName} missing faceVisibility`);
      assert(!m.faceVisibility.isBlocked, `${s.key} ${viewName} guest head blocks Ti face`);
    }
  }

  await page.screenshot({ path: `${OUT_DIR}/${s.file}`, fullPage: true });
}

// Test Run -> Stop legs verification (synchronized in both viewer & arena)
await page.locator('[data-carry-state="empty"]').click();
await page.locator('[data-motion="run"]').click();
await page.waitForTimeout(350);
const runSample1 = await page.evaluate(() => ({ state: window.__preview.getState(), measure: window.__preview.measure() }));
await page.screenshot({ path: `${OUT_DIR}/05-run.png`, fullPage: true });
await page.waitForTimeout(150);
const runSample2 = await page.evaluate(() => ({ state: window.__preview.getState(), measure: window.__preview.measure() }));

assert(runSample1.state.motionState.stride > 0.5, 'Expected stride > 0.5 while running');
const runDelta = Math.abs(runSample1.measure.viewer.feet[0].hipX - runSample2.measure.viewer.feet[0].hipX);
assert(runDelta > 0.01, `Expected legs to move while running, delta=${runDelta}`);
const arenaSyncDelta = Math.abs(runSample2.measure.viewer.feet[0].hipX - runSample2.measure.arena.feet[0].hipX);
assert(arenaSyncDelta < 1e-5, `Viewer and arena legs out of sync: ${arenaSyncDelta}`);

// Stop running via Đứng nghỉ
await page.locator('[data-motion="idle"]').click();
await page.waitForTimeout(80);
const stopSample1 = await page.evaluate(() => ({ state: window.__preview.getState(), measure: window.__preview.measure() }));
await page.waitForTimeout(200);
const stopSample2 = await page.evaluate(() => ({ state: window.__preview.getState(), measure: window.__preview.measure() }));
console.log('STOP_CHECK:', JSON.stringify({ stopSample1, stopSample2 }));

assert(stopSample1.state.motionState.stride === 0 && stopSample2.state.motionState.stride === 0, 'Stride did not reset to 0 on stop');
for (const viewName of ['viewer', 'arena']) {
  for (let i = 0; i < 2; i += 1) {
    const dHip = Math.abs(stopSample1.measure[viewName].feet[i].hipX - stopSample2.measure[viewName].feet[i].hipX);
    const dKnee = Math.abs(stopSample1.measure[viewName].feet[i].kneeX - stopSample2.measure[viewName].feet[i].kneeX);
    assert(dHip === 0 && dKnee === 0, `${viewName} leg ${i} kept moving after stop: dHip=${dHip}, dKnee=${dKnee}`);
    assert(Math.abs(stopSample2.measure[viewName].feet[i].hipX) === 0, `${viewName} leg ${i} hip not at rest`);
  }
}

// Test Dash while carrying vegetables (hands still hold load)
await page.locator('[data-carry-state="vegetables"]').click();
await page.locator('[data-motion="dash"]').click();
await page.waitForTimeout(320);
const dashSample = await page.evaluate(() => ({ state: window.__preview.getState(), measure: window.__preview.measure() }));
console.log('DASH_CHECK:', JSON.stringify(dashSample));
for (const view of ['viewer', 'arena']) {
  const lowest = Math.min(...dashSample.measure[view].feet.map(foot => foot.minY));
  assert(lowest >= -0.005, `dashSample ${view} foot sinks below floor (${lowest.toFixed(3)})`);
}
assert(dashSample.state.motionState.dash > 0.3, 'Expected active dash');
assert(dashSample.measure.viewer.maxHandLoadGap <= 0.05, 'Hands lost load during dash');
await page.screenshot({ path: `${OUT_DIR}/06-dash.png`, fullPage: true });
await page.waitForTimeout(750);

// Test Pickup/Putdown while carrying passenger
await page.locator('[data-carry-state="passenger"]').click();
await page.locator('[data-motion="pickup"]').click();
await page.waitForTimeout(600);
const pickupSample = await page.evaluate(() => ({ state: window.__preview.getState(), measure: window.__preview.measure() }));
console.log('PICKUP_CHECK:', JSON.stringify(pickupSample));
for (const view of ['viewer', 'arena']) {
  const lowest = Math.min(...pickupSample.measure[view].feet.map(foot => foot.minY));
  assert(lowest >= -0.005, `pickupSample ${view} foot sinks below floor (${lowest.toFixed(3)})`);
}
assert(pickupSample.state.motionState.crouch > 0.5, 'Expected active crouch during pickup');
await page.screenshot({ path: `${OUT_DIR}/07-pickup.png`, fullPage: true });
await page.waitForTimeout(1300);

// Test Scrub
await page.locator('[data-carry-state="empty"]').click();
await page.locator('[data-motion="idle"]').click();
await page.waitForTimeout(100);
const idleArm = await page.evaluate(() => window.__preview.armAngles());
await page.locator('[data-motion="scrub"]').click();
await page.waitForTimeout(300);
const scrubSample = await page.evaluate(() => ({ state: window.__preview.getState(), measure: window.__preview.measure() }));
console.log('SCRUB_CHECK:', JSON.stringify(scrubSample));
assert(scrubSample.state.motionState.scrub > 0, 'Expected active scrub');
const scrubArm = await page.evaluate(() => window.__preview.armAngles());
assert(Math.abs(scrubArm.shoulder - idleArm.shoulder) > 0.5, 'Scrub must actually raise the washing arm');
await page.screenshot({ path: `${OUT_DIR}/08-scrub.png`, fullPage: true });
await page.waitForTimeout(1300);

// Landscape viewport check (740x360)
await page.setViewportSize({ width: 740, height: 360 });
await page.waitForTimeout(200);
const landscape = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  innerWidth: window.innerWidth,
}));
console.log('LAYOUT_740x360:', JSON.stringify(landscape));
assert(landscape.scrollWidth <= landscape.innerWidth, `Horizontal overflow at 740x360: ${landscape.scrollWidth} > ${landscape.innerWidth}`);
await page.screenshot({ path: `${OUT_DIR}/09-landscape.png`, fullPage: false });

    assert(errors.length === 0, `Console/page errors detected:\n${errors.join('\n')}`);
    console.log('ALL_CHECKS_PASSED');
  } finally {
    if (browser) await browser.close();
  }
}

main().catch(err => {
  console.error('PREVIEW_CHECK_FAILED:', err);
  process.exitCode = 1;
});
