// Opens every built page in Chromium and WebKit at phone, tablet and desktop widths, and with motion, WebGL or JavaScript off.
// A 3D section is marked [data-stage]: it has a still image inside, and sets window.__app.renderer once its canvas is live.
import { chromium, webkit } from 'playwright';
import sharp from 'sharp';
import { ORIGIN, PAGES, serve } from './lib/preview.mjs';

const WIDTHS = [[390, 844], [768, 1024], [1440, 900]];
const MODES = { reduced: { reducedMotion: 'reduce' }, 'no-webgl': {}, 'no-js': { javaScriptEnabled: false } };
// Real GPU, as visitors have. The frame limit is lifted so frame time shows the work done, not the display's refresh rate.
const GPU = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const FRAME_LIMITS = [[1, 16.7], [4, 33]];

const failures = [];
let checks = 0;

async function open(browser, label, path, [width, height], options = {}) {
  const context = await browser.newContext({ viewport: { width, height }, ...options });
  const page = await context.newPage();
  const fail = (what) => failures.push(`${label} ${path} @${width}: ${what}`);
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && fail(`console: ${m.text()}`));
  page.on('requestfailed', (r) => fail(`failed request: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => r.status() >= 400 && fail(`HTTP ${r.status()}: ${r.url()}`));
  if (label.includes('no-webgl')) {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/.test(type) ? null : real.call(this, type, ...rest);
      };
    });
  }
  await page.goto(ORIGIN + path, { waitUntil: 'load' });
  if (options.javaScriptEnabled !== false) {
    await page.waitForFunction('window.__ready === true', null, { timeout: 20000 }).catch(() => fail('never ready'));
  }
  checks++;
  return { page, context, fail };
}

async function layout({ page, fail }) {
  const { overflow, h1, misplaced } = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    h1: document.querySelector('h1')?.getBoundingClientRect().height ?? 0,
    // A cell with display: none drops out of the row, so a screen reader reads later prices under the wrong size.
    misplaced: [...document.querySelectorAll('table.prices')].flatMap((table) => {
      const sizes = [...table.tHead.rows[0].cells].map((c) => c.textContent.trim());
      return [...table.tBodies[0].rows].flatMap((row) => [...row.cells].filter((c) => getComputedStyle(c).display !== 'none')
        .map((c, i) => [c.querySelector('[data-price]'), c.colSpan, sizes[i]])
        .filter(([price, span, size]) => price && span === 1 && sizes.includes(price.dataset.size) && size !== price.dataset.size)
        .map(([price, , size]) => `${row.dataset.product}, ${price.dataset.size} is under ${size}`));
    }),
  }));
  if (overflow > 0) fail(`overflows sideways by ${overflow}px`);
  if (!h1) fail('headline is not visible');
  if (misplaced.length) fail(`${misplaced.length} prices under the wrong size for screen readers, such as ${misplaced[0]}`);
}

async function stages({ page, fail }, live) {
  for (const stage of await page.locator('[data-stage]').all()) {
    const name = await stage.getAttribute('data-stage');
    await stage.scrollIntoViewIfNeeded();
    if (!live) {
      const still = await stage.locator('img').first().evaluate((i) => i.decode().then(() => i.checkVisibility({ opacityProperty: true }) && i.naturalWidth > 0)).catch(() => false);
      if (!still) fail(`${name}: no still image`);
      if (await page.evaluate(() => !!window.__app?.renderer)) fail(`${name}: 3D started when it should be off`);
      continue;
    }
    const started = await page.waitForFunction(() => window.__app?.renderer, null, { timeout: 15000 }).catch(() => null);
    if (!started) {
      fail(`${name}: 3D never started`);
      continue;
    }
    await page.waitForTimeout(500);
    const { channels } = await sharp(await stage.locator('canvas').screenshot()).stats();
    if (Math.max(...channels.slice(0, 3).map((c) => c.stdev)) < 1.5) fail(`${name}: canvas is blank`);
  }
}

async function frameTime({ page, context, fail }) {
  const cdp = await context.newCDPSession(page);
  for (const [rate, limit] of FRAME_LIMITS) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    for (const stage of await page.locator('[data-stage]').all()) {
      await stage.scrollIntoViewIfNeeded();
      const ms = await page.evaluate(() => new Promise((done) => {
        const from = scrollY;
        const times = [];
        let last;
        requestAnimationFrame(function tick(now) {
          if (last) times.push(now - last);
          last = now;
          scrollTo(0, from + Math.sin(times.length / 20) * innerHeight * 0.4);
          if (times.length < 180) requestAnimationFrame(tick);
          else done(times.reduce((a, b) => a + b) / times.length);
        });
      }));
      const name = await stage.getAttribute('data-stage');
      console.log(`  ${name}, CPU slowed ${rate}x: ${ms.toFixed(1)} ms a frame`);
      if (ms > limit) fail(`${name}: ${ms.toFixed(1)} ms a frame with CPU slowed ${rate}x, limit ${limit}`);
    }
  }
}

const server = await serve();
const browsers = {
  chromium: await chromium.launch({ channel: 'chromium', args: GPU }),
  webkit: await webkit.launch(),
};
try {
  for (const [name, browser] of Object.entries(browsers)) {
    for (const path of PAGES) {
      for (const size of WIDTHS) {
        const tab = await open(browser, name, path, size);
        await layout(tab);
        await stages(tab, true);
        await tab.context.close();
      }
      for (const [mode, options] of Object.entries(MODES)) {
        const tab = await open(browser, `${name} ${mode}`, path, WIDTHS[0], options);
        await layout(tab);
        await stages(tab, false);
        await tab.context.close();
      }
    }
  }
  const unlimited = await chromium.launch({ channel: 'chromium', args: [...GPU, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  browsers.unlimited = unlimited;
  for (const path of PAGES) {
    const tab = await open(unlimited, 'frame time', path, WIDTHS[2]);
    await stages(tab, true);
    await frameTime(tab);
    await tab.context.close();
  }
} finally {
  await Promise.all(Object.values(browsers).map((b) => b.close()));
  await server.close();
}
if (failures.length) {
  const lines = [...new Set(failures)];
  console.error(`browser-check: ${lines.length} problem(s)\n  ${lines.join('\n  ')}`);
  process.exit(1);
}
console.log(`browser-check: ${checks} page loads, no problems.`);
