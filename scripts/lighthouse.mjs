// Lighthouse, mobile, three runs a page, judged on the median. Needs a build. Run it with nothing else busy on the machine.
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright';
import { ORIGIN, PAGES, serve } from './lib/preview.mjs';

const RUNS = 3;
const MIN = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 95 };
const MAX = { 'largest-contentful-paint': 2500, 'cumulative-layout-shift': 0.05 };
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

const server = await serve();
const failures = [];
try {
  for (const path of PAGES) {
    const reports = [];
    for (let i = 0; i < RUNS; i++) {
      const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new'], logLevel: 'error' });
      try {
        const { lhr } = await lighthouse(ORIGIN + path, { port: chrome.port, logLevel: 'error' });
        if (new URL(lhr.finalDisplayedUrl).pathname !== path) failures.push(`${path}: measured ${lhr.finalDisplayedUrl}`);
        reports.push(lhr);
      } finally {
        chrome.kill();
      }
    }
    const row = [];
    for (const [id, min] of Object.entries(MIN)) {
      const score = median(reports.map((r) => Math.round(r.categories[id].score * 100)));
      row.push(`${id} ${score}`);
      const audits = reports.flatMap((r) => r.categories[id].auditRefs.map((a) => r.audits[a.id])).filter((a) => a.score !== null && a.score < 0.9);
      // The 404 is noindex on purpose. That one audit is excused there, nothing else.
      const excused = path === '/404' && id === 'seo' && audits.every((a) => a.id === 'is-crawlable');
      if (score < min && !excused) {
        failures.push(`${path}: ${id} ${score}, needs ${min} (${[...new Set(audits.map((a) => a.id))].join(', ')})`);
      }
    }
    for (const [id, max] of Object.entries(MAX)) {
      const value = median(reports.map((r) => r.audits[id].numericValue));
      row.push(`${id} ${id.startsWith('largest') ? `${Math.round(value)}ms` : value.toFixed(3)}`);
      if (value > max) failures.push(`${path}: ${id} ${value}, limit ${max}`);
    }
    const three = reports[0].audits['network-requests']?.details.items.some((r) => /three/.test(r.url));
    console.log(`${path.padEnd(11)} ${row.join('  ')}  three.js ${three ? 'loaded' : 'not loaded'}`);
  }
} finally {
  await server.close();
}
if (failures.length) {
  console.error(`lighthouse: ${failures.length} problem(s)\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log('lighthouse: all pages pass.');
