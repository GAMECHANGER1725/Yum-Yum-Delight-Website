// Opens every built page in Chromium and WebKit at phone, tablet and desktop sizes, resizes it through more, and opens it with motion, WebGL or JavaScript off.
// A 3D section is marked [data-stage]: it has a still image inside, and sets window.__app.renderer once its canvas is live.
import { chromium, webkit } from 'playwright';
import sharp from 'sharp';
import { ORIGIN, PAGES, serve } from './lib/preview.mjs';

const WIDTHS = [[390, 844], [768, 1024], [1440, 900]];
// Each page is also resized through these: small, sideways and split-screen windows, laptops with the browser's bars showing, and very wide ones.
const RESIZES = [[320, 568], [390, 664], [600, 600], [640, 800], [667, 375], [844, 390], [1024, 576], [1190, 596], [1280, 640], [1470, 740], [1920, 950], [3440, 1300]];
const MODES = { reduced: { reducedMotion: 'reduce' }, 'no-webgl': {}, 'no-js': { javaScriptEnabled: false } };
// Real GPU, as visitors have. The frame limit is lifted so frame time shows the work done, not the display's refresh rate.
const GPU = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
const FRAME_LIMITS = [[1, 16.7], [4, 33]];

// The 3D each page must have, with its limits: [draw calls, triangles] for desktop and phone, shadow included.
const STAGES = {
  '/wholesale': { box: { desktop: [12, 45000], phone: [6, 22000] } },
};

const failures = [];
let checks = 0;

async function open(browser, label, path, [width, height], options = {}) {
  const context = await browser.newContext({ viewport: { width, height }, ...options });
  const page = await context.newPage();
  const fail = (what) => failures.push(`${label} ${path} @${Object.values(page.viewportSize()).join('x')}: ${what}`);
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

/** The home page's croissant is whole and clear of everything around it, and the first screen holds what it must. */
async function hero({ page, fail }) {
  const found = await page.evaluate(async () => {
    const img = document.querySelector('.hero-product img');
    if (!img) return null;
    await img.decode();
    const pastry = img.parentElement.parentElement.getBoundingClientRect();
    const box = img.getBoundingClientRect();
    // The picture holds a soft shadow too, which may run behind the text. Only the pastry itself is solid.
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [Math.round(box.width), Math.round(box.height)];
    const ink = canvas.getContext('2d');
    ink.drawImage(img, 0, 0, canvas.width, canvas.height);
    const solid = (left, top, right, bottom) => {
      const [x0, y0] = [Math.max(0, Math.floor(left - box.left)), Math.max(0, Math.floor(top - box.top))];
      const [x1, y1] = [Math.min(canvas.width, Math.ceil(right - box.left)), Math.min(canvas.height, Math.ceil(bottom - box.top))];
      return x1 > x0 && y1 > y0 && ink.getImageData(x0, y0, x1 - x0, y1 - y0).data.some((v, i) => i % 4 === 3 && v > 245);
    };
    const range = document.createRange();
    const rects = (el) => {
      range.selectNodeContents(el);
      return [...range.getClientRects()];
    };
    const text = [...document.querySelectorAll('.hero h1, .hero p, .hero .actions > *, .hero-prices a')].flatMap(rects);
    const bottom = (selector) => document.querySelector(selector).getBoundingClientRect().bottom;
    const upright = innerWidth < 640 && innerHeight > innerWidth;
    const { left, top, right, width, height } = pastry;
    return {
      stretched: Math.abs(box.width / box.height / (img.naturalWidth / img.naturalHeight) - 1) > 0.01,
      // Solid right up to each side of its box, and nowhere past it.
      fills: [[left, top, left + 4, top + height], [left, top, right, top + 4], [right - 4, top, right, top + height], [left, pastry.bottom - 4, right, pastry.bottom]].every((r) => solid(...r))
        && ![[box.left, box.top, left - 3, box.bottom], [box.left, box.top, box.right, top - 3], [right + 3, box.top, box.right, box.bottom], [box.left, pastry.bottom + 3, box.right, box.bottom]].some((r) => solid(...r)),
      width,
      lines: new Set(rects(document.querySelector('.hero h1')).map((r) => Math.round(r.top))).size,
      clear: {
        'the left edge of the screen': left,
        'the right edge of the screen': innerWidth - right,
        'the header': top - bottom('.site-header'),
        'the end of the dark section': bottom('.hero') - pastry.bottom,
        'the text': text.some((t) => solid(t.left - 12, t.top - 12, t.right + 12, t.bottom + 12)) ? 0 : 12,
      },
      below: {
        'the croissant': pastry.bottom - innerHeight,
        ...(innerHeight >= (upright ? 640 : 560) && { 'the button': bottom('.hero .btn') - innerHeight }),
        ...(innerWidth >= 1190 && innerHeight >= 596 && { 'the prices': bottom('.hero-prices') - innerHeight }),
      },
    };
  });
  if (!found) return fail('hero: the croissant picture is missing');
  if (found.stretched) fail('hero: the croissant is stretched');
  if (!found.fills) fail('hero: the croissant doesn\'t match its box in main.css, so the other hero checks are off');
  if (found.width > 690) fail(`hero: the croissant is ${Math.round(found.width)}px wide, more than was agreed (690)`);
  if (found.lines !== 3) fail(`hero: the headline has ${found.lines} lines, not 3`);
  for (const [what, gap] of Object.entries(found.clear)) if (gap < 12) fail(`hero: the croissant is less than 12px from ${what}`);
  for (const [what, over] of Object.entries(found.below)) if (over > 0) fail(`hero: ${what}: ${Math.round(over)}px below the first screen`);
}

/** Nothing that stays put while the page scrolls is taller than its room, and a 3D scene fits under the header with its caption. */
async function fits({ page, fail }) {
  const tall = await page.evaluate(() => {
    const header = document.querySelector('.site-header').offsetHeight;
    return [...document.querySelectorAll('main, main *')].flatMap((el) => {
      const { position, top } = getComputedStyle(el);
      const stuck = position === 'sticky' && top !== 'auto';
      if ((!stuck && !el.matches('[data-stage]')) || !el.checkVisibility()) return [];
      const over = (stuck ? parseFloat(top) : header) + el.offsetHeight - innerHeight;
      return over > 0 ? [`.${el.classList[0]} is ${Math.round(over)}px taller than the window has room for`] : [];
    });
  });
  tall.forEach(fail);
}

/** The menu bar is cream at the top of the page, dark glass once scrolled and cream again at the top, always the same height. */
async function bar({ page, fail }) {
  const at = (top) => page.evaluate(async (to) => {
    scrollTo({ top: to, behavior: 'instant' });
    await new Promise((done) => setTimeout(done, 400));
    const header = document.querySelector('.site-header');
    const cream = Number(getComputedStyle(header, '::after').opacity);
    const glass = getComputedStyle(header, '::before').visibility === 'visible';
    return { y: scrollY, height: header.offsetHeight, look: cream === 1 && !glass ? 'cream' : cream === 0 && glass ? 'dark' : 'half-way' };
  }, top);
  const looks = [await at(0), await at(300), await at(0)];
  for (const { y, height, look } of looks) {
    const want = y > 40 ? 'dark' : 'cream';
    if (look !== want) fail(`the menu bar is ${look} at ${y}px, not ${want}`);
    if (height !== looks[0].height) fail(`the menu bar is ${height}px high at ${y}px, and ${looks[0].height}px at the top`);
  }
}

async function stages({ page, fail }, path, live) {
  const expected = STAGES[path] ?? {};
  const found = await page.locator('[data-stage]').evaluateAll((all) => all.map((s) => s.dataset.stage));
  for (const name of Object.keys(expected)) if (!found.includes(name)) fail(`${name}: the 3D stage is missing from the page`);
  for (const name of found) if (!expected[name]) fail(`${name}: not in this script's list of stages`);
  for (const name of found) {
    const stage = page.locator(`[data-stage="${name}"]`);
    await stage.scrollIntoViewIfNeeded();
    const caption = await stage.locator('figcaption').innerText().catch(() => '');
    if (!/3D illustration/.test(caption)) fail(`${name}: no "3D illustration" caption`);
    if (!live) {
      const still = await showsStill(stage);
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
    const size = page.viewportSize().width < 768 ? 'phone' : 'desktop';
    const { calls, triangles } = await page.evaluate(() => {
      window.__app.draw();
      return window.__app.renderer.info.render;
    });
    const [maxCalls, maxTriangles] = expected[name]?.[size] ?? [0, 0];
    if (calls > maxCalls) fail(`${name}: ${calls} draw calls, limit ${maxCalls}`);
    if (triangles > maxTriangles) fail(`${name}: ${triangles} triangles, limit ${maxTriangles}`);
  }
}

/** A still has loaded and can be seen. */
const showsStill = (stage) => stage.evaluate(async (el) => {
  for (const img of el.querySelectorAll('img')) {
    if (!img.checkVisibility({ opacityProperty: true })) continue;
    await img.decode().catch(() => {});
    if (img.naturalWidth) return true;
  }
  return false;
});

/** The still and the live scene show the same picture, so nothing jumps when one replaces the other. */
async function sameAsStill(browser, label, path, size) {
  for (const name of Object.keys(STAGES[path] ?? {})) {
    const probe = await open(browser, label, path, size);
    const points = await probe.page.locator(`[data-stage="${name}"] img[data-at]`).evaluateAll((all) => all.map((i) => i.dataset.at));
    await probe.context.close();
    for (const at of points) {
      const shots = [];
      for (const gl of ['', '&gl=off']) {
        const { page, context } = await open(browser, label, `${path}?p=${at}${gl}`, size);
        const view = page.locator(`[data-stage="${name}"] .stage-view`);
        await view.scrollIntoViewIfNeeded();
        if (!gl) await page.waitForFunction(() => window.__app, null, { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(900);
        shots.push(await view.screenshot());
        await context.close();
      }
      const { width, height } = await sharp(shots[0]).metadata();
      const still = await sharp(shots[1]).resize(width, height, { fit: 'fill' }).toBuffer();
      const difference = await sharp(shots[0]).removeAlpha().composite([{ input: still, blend: 'difference' }]).png().toBuffer();
      const { channels } = await sharp(difference).stats();
      const mean = Math.max(...channels.slice(0, 3).map((c) => c.mean));
      checks++;
      if (mean > 4) failures.push(`${label} ${path} @${size.join('x')}: ${name}: the still at ${at} doesn't match the live scene (${mean.toFixed(1)} of 255 apart)`);
    }
  }
}

/** At rest nothing is drawn, a lost graphics context brings the still back, and the 3D returns after the back button. */
async function recovery({ page, fail }, path) {
  const live = () => page.waitForFunction(() => window.__app?.renderer, null, { timeout: 15000 }).then(() => true, () => false);
  for (const name of Object.keys(STAGES[path] ?? {})) {
    const stage = page.locator(`[data-stage="${name}"]`);
    if (!await page.evaluate(() => !!window.__app)) continue; // already reported by stages()
    const drawn = () => page.evaluate(() => window.__app.renderer.info.render.frame);
    await page.waitForTimeout(2000);
    const before = await drawn();
    await page.waitForTimeout(1000);
    if (await drawn() !== before) fail(`${name}: still drawing with nothing moving`);

    await page.evaluate((to) => dispatchEvent(new PageTransitionEvent(to, { persisted: true })), 'pagehide');
    if (await stage.locator('canvas').count()) fail(`${name}: graphics memory is kept after leaving the page`);
    await page.evaluate((to) => dispatchEvent(new PageTransitionEvent(to, { persisted: true })), 'pageshow');
    if (!await live()) {
      fail(`${name}: 3D doesn't come back with the back button`);
      continue;
    }
    await page.evaluate(() => window.__app.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
    await page.waitForTimeout(500);
    if (await page.evaluate(() => !!window.__app) || !await showsStill(stage)) fail(`${name}: no still after losing the graphics context`);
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
        await fits(tab);
        if (path === '/') await hero(tab);
        await stages(tab, path, true);
        if (size === WIDTHS[2]) await recovery(tab, path);
        await bar(tab);
        await tab.context.close();
      }
      const resized = await open(browser, name, path, RESIZES[0]);
      for (const [width, height] of RESIZES) {
        await resized.page.setViewportSize({ width, height });
        await resized.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        await layout(resized);
        await fits(resized);
        if (path === '/') await hero(resized);
        checks++;
      }
      await resized.context.close();
      if (name === 'chromium') for (const size of WIDTHS) await sameAsStill(browser, name, path, size);
      for (const [mode, options] of Object.entries(MODES)) {
        const tab = await open(browser, `${name} ${mode}`, path, WIDTHS[0], options);
        await layout(tab);
        await stages(tab, path, false);
        await tab.context.close();
      }
    }
  }
  const unlimited = await chromium.launch({ channel: 'chromium', args: [...GPU, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  browsers.unlimited = unlimited;
  for (const path of PAGES) {
    const tab = await open(unlimited, 'frame time', path, WIDTHS[2]);
    await stages(tab, path, true);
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
console.log(`browser-check: ${checks} checks of a page, no problems.`);
