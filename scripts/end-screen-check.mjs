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

function computeStarRating(score, thresholds) {
  const safe = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  if (safe >= thresholds[2]) return 3;
  if (safe >= thresholds[1]) return 2;
  if (safe >= thresholds[0]) return 1;
  return 0;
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

function rectInside(inner, outer, tolerance = 0.5) {
  return (
    inner.left >= outer.left - tolerance
    && inner.top >= outer.top - tolerance
    && inner.right <= outer.right + tolerance
    && inner.bottom <= outer.bottom + tolerance
  );
}

async function advanceToShiftEnd(page) {
  // Playtest loop caps dt at 75ms per rAF; fastForward(75) steps one max-dt frame at a time.
  const maxSteps = 2200;
  for (let step = 0; step < maxSteps; step += 1) {
    const state = await page.evaluate(() => window.__map1?.state ?? null);
    if (!state) throw new Error('window.__map1.state unavailable');
    if (!state.running && state.timeLeft <= 0) {
      return state;
    }
    await page.clock.fastForward(75);
  }
  const finalState = await page.evaluate(() => window.__map1?.state ?? null);
  throw new Error(`Shift did not finish within ${maxSteps} clock steps: ${JSON.stringify(finalState)}`);
}

async function inspectViewport(page, vp) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const screen = document.querySelector('#screen');
    const arena = document.querySelector('#arena');
    const card = document.querySelector('#screen > div');
    const title = document.querySelector('#screen-title');
    const starsWrap = document.querySelector('#end-stars');
    const starEls = [...document.querySelectorAll('#end-stars .end-star')];
    const filledStars = document.querySelectorAll('#end-stars .end-star.filled').length;
    const copy = document.querySelector('#screen-copy');
    const best = document.querySelector('#end-best');
    const nextStar = document.querySelector('#end-next-star');
    const startBtn = document.querySelector('#start');

    const toRect = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    };

    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scroll: { width: doc.scrollWidth, height: doc.scrollHeight },
      screenHidden: screen ? screen.hidden : true,
      titleText: title?.textContent?.trim() ?? '',
      copyText: copy?.textContent?.trim() ?? '',
      bestText: best?.textContent?.trim() ?? '',
      bestHidden: best ? best.hidden : true,
      nextStarText: nextStar?.textContent?.trim() ?? '',
      nextStarHidden: nextStar ? nextStar.hidden : true,
      totalStars: starEls.length,
      filledStars,
      starsHidden: starsWrap ? starsWrap.hidden : true,
      cardOverflow: card
        ? {
            scrollWidth: card.scrollWidth,
            clientWidth: card.clientWidth,
            scrollHeight: card.scrollHeight,
            clientHeight: card.clientHeight,
          }
        : null,
      rects: {
        arena: toRect(arena),
        screen: toRect(screen),
        card: toRect(card),
        title: toRect(title),
        stars: toRect(starsWrap),
        copy: toRect(copy),
        best: toRect(best),
        nextStar: nextStar && !nextStar.hidden ? toRect(nextStar) : null,
        startBtn: toRect(startBtn),
      },
      storedBest: (() => {
        try {
          return localStorage.getItem('overcharged:map1:bestScore');
        } catch {
          return null;
        }
      })(),
    };
  });
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  let browser;
  const failures = [];

  try {
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true })
      .catch(() => chromium.launch({ headless: true }));

    const context = await browser.newContext({
      viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height },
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
      await page.clock.install();
      const targetUrl = new URL(GAME_URL);
      targetUrl.searchParams.set('e2e', '1');
      await page.goto(targetUrl.toString(), { waitUntil: 'networkidle' });
      await page.locator('#start').waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForFunction(() => Boolean(window.__map1), { timeout: 10000 });
      await page.locator('#start').click();
      await page.waitForFunction(() => window.__map1?.state?.running === true, { timeout: 5000 });

      const finalState = await advanceToShiftEnd(page);
      // Let end-screen CSS animations finish on the browser compositor.
      // Skip infinite animations (e.g. overcharge pulse) and cap the wait with a real Node timer,
      // since page timers are faked by page.clock.
      await Promise.race([
        page.evaluate(() => Promise.all(
          document.getAnimations()
            .filter(anim => anim.effect?.getComputedTiming().iterations !== Infinity)
            .map(anim => anim.finished.catch(() => {})),
        )),
        new Promise(resolve => setTimeout(resolve, 3000)),
      ]);

      const expectedStars = computeStarRating(finalState.score, finalState.starThresholds);
      console.log(
        `[SHIFT_END] score=${finalState.score}, delivered=${finalState.delivered}, missed=${finalState.missed}, `
        + `expectedStars=${expectedStars}, thresholds=${JSON.stringify(finalState.starThresholds)}`
      );

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.clock.fastForward(50);

        const info = await inspectViewport(page, vp);
        console.log(
          `[${vp.name}] scroll=${info.scroll.width}x${info.scroll.height} `
          + `viewport=${info.viewport.width}x${info.viewport.height} `
          + `stars=${info.filledStars}/${info.totalStars} `
          + `card=${info.rects.card ? JSON.stringify(roundRect(info.rects.card)) : 'null'} `
          + `arena=${info.rects.arena ? JSON.stringify(roundRect(info.rects.arena)) : 'null'}`
        );

        if (info.screenHidden) {
          failures.push(`${vp.name}: #screen is hidden at shift end`);
        }
        if (info.titleText !== 'Hết ca!') {
          failures.push(`${vp.name}: unexpected #screen-title "${info.titleText}"`);
        }
        if (info.starsHidden || info.totalStars !== 3) {
          failures.push(`${vp.name}: expected 3 visible stars, hidden=${info.starsHidden}, count=${info.totalStars}`);
        }
        if (info.filledStars !== expectedStars) {
          failures.push(`${vp.name}: expected ${expectedStars} filled stars for score ${finalState.score}, got ${info.filledStars}`);
        }
        if (info.bestHidden || !info.bestText.includes('Kỷ lục')) {
          failures.push(`${vp.name}: missing Kỷ lục text (hidden=${info.bestHidden}, text="${info.bestText}")`);
        }
        if (expectedStars < 3 && (info.nextStarHidden || !info.nextStarText.includes('Cần thêm'))) {
          failures.push(`${vp.name}: missing next-star hint (hidden=${info.nextStarHidden}, text="${info.nextStarText}")`);
        }
        if (info.scroll.width > info.viewport.width) {
          failures.push(`${vp.name}: horizontal scroll (${info.scroll.width} > ${info.viewport.width})`);
        }
        if (info.scroll.height > info.viewport.height) {
          failures.push(`${vp.name}: vertical scroll (${info.scroll.height} > ${info.viewport.height})`);
        }
        if (info.cardOverflow && (
          info.cardOverflow.scrollWidth > info.cardOverflow.clientWidth + 1
          || info.cardOverflow.scrollHeight > info.cardOverflow.clientHeight + 1
        )) {
          failures.push(`${vp.name}: end-screen card overflows (${JSON.stringify(info.cardOverflow)})`);
        }

        const arenaRect = info.rects.arena;
        const cardRect = info.rects.card;
        if (!arenaRect || !cardRect) {
          failures.push(`${vp.name}: missing #arena or #screen > div rect`);
        } else {
          if (!rectInside(cardRect, arenaRect)) {
            failures.push(`${vp.name}: #screen > div (${JSON.stringify(roundRect(cardRect))}) clipped outside #arena (${JSON.stringify(roundRect(arenaRect))})`);
          }
          if (!rectInside(cardRect, { left: 0, top: 0, right: info.viewport.width, bottom: info.viewport.height })) {
            failures.push(`${vp.name}: #screen > div outside viewport`);
          }
          for (const key of ['title', 'stars', 'copy', 'best', 'nextStar', 'startBtn']) {
            const rect = info.rects[key];
            if (!rect) continue;
            if (rect.width <= 0 || rect.height <= 0) {
              failures.push(`${vp.name}: ${key} has zero size`);
            } else if (!rectInside(rect, arenaRect)) {
              failures.push(`${vp.name}: ${key} (${JSON.stringify(roundRect(rect))}) outside #arena (${JSON.stringify(roundRect(arenaRect))})`);
            }
          }
        }

        if (info.rects.startBtn && (info.rects.startBtn.width < 44 || info.rects.startBtn.height < 44)) {
          failures.push(`${vp.name}: #start button smaller than 44x44`);
        }

        await page.screenshot({ path: `${OUT_DIR}/end-screen-${vp.name}.png`, fullPage: true });
      }

      if (errors.length > 0) {
        failures.push(`Console/page errors: ${errors.join(' | ')}`);
      }
    } finally {
      await context.close();
    }
  } finally {
    if (browser) await browser.close();
  }

  if (failures.length > 0) {
    console.error('END_SCREEN_FAILED:');
    for (const f of failures) console.error(` - ${f}`);
    process.exitCode = 1;
  } else {
    console.log('END_SCREEN_OK');
  }
}

main().catch(err => {
  console.error('END_SCREEN_FAILED:', err);
  process.exitCode = 1;
});
