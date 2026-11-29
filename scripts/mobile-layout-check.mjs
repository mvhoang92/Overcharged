import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:5199').replace(/\/+$/, '');
const GAME_URL = process.env.GAME_URL || `${BASE_URL}/map1.html`;
const OUT_DIR = 'scripts/out';

const VIEWPORTS = [
  { name: 'landscape-740x360', width: 740, height: 360 },
  { name: 'landscape-800x360', width: 800, height: 360 },
  { name: 'landscape-667x375', width: 667, height: 375 },
  { name: 'landscape-844x390', width: 844, height: 390 },
  { name: 'portrait-360x740', width: 360, height: 740 },
  { name: 'portrait-375x667', width: 375, height: 667 },
];

const ELEMENT_SELECTORS = [
  { key: 'arena', selector: '#arena', isButton: false },
  { key: 'stick', selector: '#stick', isButton: false },
  { key: 'pick', selector: '#pick', isButton: true },
  { key: 'act', selector: '#act', isButton: true },
  { key: 'dash', selector: '#dash', isButton: true },
  { key: 'bike', selector: '[data-spawn="bike"]', isButton: true },
  { key: 'vf5', selector: '[data-spawn="vf5"]', isButton: true },
  { key: 'mute', selector: '#mute', isButton: true },
];

function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function roundRect(r) {
  return {
    left: Math.round(r.left * 10) / 10,
    top: Math.round(r.top * 10) / 10,
    right: Math.round(r.right * 10) / 10,
    bottom: Math.round(r.bottom * 10) / 10,
    width: Math.round(r.width * 10) / 10,
    height: Math.round(r.height * 10) / 10,
  };
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  let browser;
  const failures = [];

  try {
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true })
      .catch(() => chromium.launch({ headless: true }));

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(`CONSOLE: ${msg.text()}`);
    });
    page.on('pageerror', err => errors.push(`PAGEERROR: ${err.message}`));

    try {
      await page.goto(GAME_URL, { waitUntil: 'networkidle' });
      await page.locator('#start').waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('#start').click();
      await page.waitForTimeout(300);

      const data = await page.evaluate(selectors => {
        const doc = document.documentElement;
        const rects = {};
        for (const item of selectors) {
          const el = document.querySelector(item.selector);
          if (!el) {
            rects[item.key] = null;
          } else {
            const r = el.getBoundingClientRect();
            rects[item.key] = {
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            };
          }
        }
        return {
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          scrollWidth: doc.scrollWidth,
          scrollHeight: doc.scrollHeight,
          rects,
        };
      }, ELEMENT_SELECTORS);

      const summaryRects = Object.fromEntries(
        Object.entries(data.rects).map(([k, v]) => [k, v ? roundRect(v) : null])
      );
      console.log(`[${vp.name}] scroll=${data.scrollWidth}x${data.scrollHeight} inner=${data.innerWidth}x${data.innerHeight}`);
      console.log(`[${vp.name}] rects=${JSON.stringify(summaryRects)}`);

      if (data.scrollWidth > data.innerWidth) {
        failures.push(`${vp.name}: horizontal scroll (${data.scrollWidth} > ${data.innerWidth})`);
      }
      if (data.scrollHeight > data.innerHeight) {
        failures.push(`${vp.name}: vertical scroll (${data.scrollHeight} > ${data.innerHeight})`);
      }

      for (const item of ELEMENT_SELECTORS) {
        const r = data.rects[item.key];
        if (!r || r.width <= 0 || r.height <= 0) {
          failures.push(`${vp.name}: missing or zero-size ${item.key}`);
          continue;
        }
        if (r.left < -0.5 || r.top < -0.5 || r.right > data.innerWidth + 0.5 || r.bottom > data.innerHeight + 0.5) {
          failures.push(`${vp.name}: ${item.key} outside viewport (${JSON.stringify(roundRect(r))})`);
        }
        if (item.isButton && (r.width < 44 || r.height < 44)) {
          failures.push(`${vp.name}: button ${item.key} smaller than 44x44 (${r.width.toFixed(1)}x${r.height.toFixed(1)})`);
        }
      }

      for (let i = 0; i < ELEMENT_SELECTORS.length; i += 1) {
        for (let j = i + 1; j < ELEMENT_SELECTORS.length; j += 1) {
          const aKey = ELEMENT_SELECTORS[i].key;
          const bKey = ELEMENT_SELECTORS[j].key;
          const a = data.rects[aKey];
          const b = data.rects[bKey];
          if (a && b && rectsOverlap(a, b)) {
            failures.push(`${vp.name}: ${aKey} overlaps ${bKey}`);
          }
        }
      }

      if (errors.length > 0) {
        failures.push(`${vp.name}: ${errors.join('; ')}`);
      }

      await page.screenshot({ path: `${OUT_DIR}/${vp.name}.png`, fullPage: true });
    } finally {
      await context.close();
    }
  }
  } finally {
    if (browser) await browser.close();
  }

  if (failures.length > 0) {
    console.error('MOBILE_LAYOUT_FAILED:');
    for (const f of failures) console.error(` - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('MOBILE_LAYOUT_OK');
  }
}

main().catch(err => {
  console.error('MOBILE_LAYOUT_FAILED:', err);
  process.exitCode = 1;
});
