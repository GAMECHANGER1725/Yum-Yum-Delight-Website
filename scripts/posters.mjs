// Draws each 3D stage's still from the live scene itself, so the still and the first live frame match.
// Needs `npm run dev` running and a real graphics chip. The stills are committed.
import { statSync } from 'node:fs';
import { chromium } from 'playwright';
import sharp from 'sharp';

const ORIGIN = 'http://localhost:5173';
// width and height are the browser window's; `to` is the saved still's width.
const STILLS = [
  { page: '/tools/stage.html?p=0', window: [1440, 900], to: 700, file: 'tools/stage-croissant.webp', limit: 45 },
  ...[['open', 0.3], ['packed', 0.64], ['closed', 1]].flatMap(([name, p]) => [
    { page: `/wholesale?p=${p}`, window: [1440, 900], to: 1100, file: `public/posters/box-${name}.webp`, quality: 60, limit: 45 },
    { page: `/wholesale?p=${p}`, window: [390, 844], to: 780, file: `public/posters/box-${name}-phone.webp`, limit: 30 },
  ]),
];

const only = process.argv[2];
const browser = await chromium.launch({ channel: 'chromium', args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
for (const still of STILLS.filter((s) => !only || s.file.includes(only))) {
  const page = await browser.newPage({ viewport: { width: still.window[0], height: still.window[1] }, deviceScaleFactor: 2 });
  await page.goto(ORIGIN + still.page);
  await page.locator('[data-stage]').first().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => window.__app, null, { timeout: 20000 });
  const png = await page.evaluate(() => {
    const { draw, renderer: { domElement: canvas } } = window.__app;
    draw();
    // Only the stage box: a canvas can be taller, to let things enter from above.
    const box = document.createElement('canvas');
    const scale = canvas.width / canvas.clientWidth;
    box.width = canvas.width;
    box.height = Math.round(canvas.parentElement.clientHeight * scale);
    box.getContext('2d').drawImage(canvas, 0, Math.round(canvas.offsetTop * scale));
    return box.toDataURL('image/png').split(',')[1];
  });
  await sharp(Buffer.from(png, 'base64')).resize({ width: still.to }).webp({ quality: still.quality ?? 80, alphaQuality: 80, effort: 6 }).toFile(still.file);
  const kb = statSync(still.file).size / 1024;
  console.log(`${still.file}: ${kb.toFixed(1)} KB`);
  if (kb > still.limit) {
    console.error(`  over its limit of ${still.limit} KB`);
    process.exitCode = 1;
  }
  await page.close();
}
await browser.close();
