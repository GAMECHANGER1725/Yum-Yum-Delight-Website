// Checks the built site in dist/ for wrong prices, banned claims, broken links and forms, and files that shouldn't ship.
// Prints every failure, then exits 1. Pass a folder to check a copy: node scripts/verify-content.mjs some/dist
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { parse } from 'node-html-parser';
import { allProducts, lowest, PRICE_LIST, priceDate, readPriceList } from './lib/price-list.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = resolve(process.argv[2] ?? join(ROOT, 'dist'));
const SITE = 'https://yumyumdelight.au';
const PAGES = { '/': 'index', '/range': 'range', '/wholesale': 'wholesale', '/about': 'about', '/contact': 'contact', '/404': '404' };

const failures = [];
const fail = (where, what) => failures.push(`${where}: ${what}`);
const squash = (s) => s.replace(/[\s ]+/g, ' ').trim();
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

// 1. The price list itself. The raw count doesn't use the parser, so a parser bug can't hide.
const categories = readPriceList();
const products = allProducts(categories);
const list = { categories, products };
const listed = products.flatMap((p) => p.prices.map((price) => `${p.name} | ${price.size} | ${price.amount}`));
const raw = readFileSync(PRICE_LIST, 'utf8').split('\n').filter((l) => /^\|.*\$\d/.test(l));
const rawPrices = raw.join('\n').match(/\$\d+\.\d{2}/g) ?? [];
if (products.length !== 112 || raw.length !== 112) fail('PRICE_LIST.md', `expected 112 products, parsed ${products.length}, counted ${raw.length}`);
if (listed.length !== 175 || rawPrices.length !== 175) fail('PRICE_LIST.md', `expected 175 prices, parsed ${listed.length}, counted ${rawPrices.length}`);
const amounts = new Set(rawPrices);

// The date on the price list moves with the prices. After a price change, update both lines here and the date in PRICE_LIST.md.
const PRICED = { date: '12 December 2026', sha: '9f2abdcd15880cd3' };
const pricesSha = createHash('sha256').update([...listed].sort().join('\n')).digest('hex').slice(0, 16);
if (pricesSha !== PRICED.sha && priceDate() === PRICED.date) fail('PRICE_LIST.md', `prices changed, but the date still says ${PRICED.date}`);
else if (pricesSha !== PRICED.sha || priceDate() !== PRICED.date) fail('verify-content.mjs', `new price date: set PRICED to { date: '${priceDate()}', sha: '${pricesSha}' }`);

// 2. Pages exist.
if (!existsSync(DIST)) {
  console.error(`No build at ${DIST}. Run npm run build first.`);
  process.exit(1);
}
const pages = [];
for (const [path, name] of Object.entries(PAGES)) {
  const file = join(DIST, `${name}.html`);
  if (existsSync(file)) pages.push({ path, name: `${name}.html`, root: parse(readFileSync(file, 'utf8'), { comment: false }) });
  else fail(`${name}.html`, 'missing from the build');
}
const files = walk(DIST);

// 3 to 5. Banned text, in raw files and in the text people and search engines read.
const BANNED = ['yennora', '$50 minimum', 'minimum order of', 'delivery is charged', 'passionate about', 'unconfirmed', 'placehold.co'];
const PREMIUM_NAMES = products.map((p) => p.name).filter((n) => /premium/i.test(n)).sort((a, b) => b.length - a.length);
// A number from 1900 to 2099 is read as a year, so "since November 2021 we drive" is fine.
const STREET = /\b(?!(?:19|20)\d\d\s)\d+[a-z]?\s+(?:[a-z][\w'’-]+\s+){1,3}(?:road|rd|street|st|avenue|ave|drive|dr)\b/i;
const banned = (where, text) => {
  const lower = text.toLowerCase();
  for (const phrase of BANNED) if (lower.includes(phrase)) fail(where, `contains "${phrase}"`);
};
for (const file of files.filter((f) => /\.(html|js|css|json|xml|txt|svg|webmanifest)$|_redirects$|_headers$/.test(f))) {
  banned(relative(DIST, file), readFileSync(file, 'utf8'));
}
for (const { name, root } of pages) {
  const blocks = root.querySelectorAll('p, li, h1, h2, h3, h4, td, th, dt, dd, a, button, label, legend, option, figcaption, caption, summary, pre, title')
    .map((el) => squash(el.text));
  const attributes = root.querySelectorAll('*').flatMap((el) =>
    ['alt', 'aria-label', 'placeholder', 'title', 'content'].map((a) => el.getAttribute(a)).filter(Boolean).map(squash));
  const jsonLd = root.querySelectorAll('script[type="application/ld+json"]').map((s) => s.rawText);
  const body = root.querySelector('body').clone();
  body.querySelectorAll('script, style').forEach((el) => el.remove());
  const visible = squash(body.structuredText);
  const all = [visible, squash(body.text), ...blocks, ...attributes, ...jsonLd];
  for (const text of new Set(all)) {
    let rest = text;
    for (const n of PREMIUM_NAMES) rest = rest.replaceAll(n, '');
    if (/premium/i.test(rest)) fail(name, `"premium" outside a product name: "${rest.match(/.{0,30}premium.{0,30}/i)[0]}"`);
    if (STREET.test(text)) fail(name, 'looks like a street address');
    if (/"(streetAddress|postalCode)"/.test(text)) fail(name, 'structured data has a street address or postcode');
  }
  banned(name, all.join('\n'));
  for (const text of [...blocks, ...attributes]) {
    for (const s of text.split(/(?<=[.!?])\s+/)) if (/mulgrave/i.test(s) && !/NSW|Sydney/.test(s)) fail(name, `Mulgrave without NSW or Sydney: "${s}"`);
  }

  // 8. Any dollar amount, anywhere a reader sees it, must be a list price.
  for (const text of [visible, ...attributes]) {
    for (const [amount] of text.matchAll(/\$\s*\d[\d,]*(?:\.\d+)?/g)) if (!amounts.has(amount)) fail(name, `${amount} is not in the price list`);
  }
  for (const el of root.querySelectorAll('[data-from]')) {
    const key = el.getAttribute('data-from');
    if (squash(el.text) !== `$${lowest(list, key)}`) fail(name, `"from" price for ${key} is ${squash(el.text)}, should be $${lowest(list, key)}`);
  }

  const unmarked = root.querySelector('body').clone();
  unmarked.querySelectorAll('script, style').forEach((el) => el.remove());
  unmarked.querySelectorAll('[data-from]').forEach((el) => el.set_content('(checked)'));
  for (const text of [squash(unmarked.structuredText), squash(unmarked.text), ...attributes]) {
    const found = text.match(/\bfrom\s*\$[\d.]+/i);
    if (found) fail(name, `"${found[0]}" has no data-from, so it can't be checked`);
  }

  // 10. One primary CTA.
  const ctas = root.querySelectorAll('[data-primary-cta]');
  if (ctas.length !== 1) fail(name, `${ctas.length} primary CTAs, expected 1`);
  for (const el of ctas) if (!['Request a Wholesale Account', 'Get Pricing'].includes(squash(el.text))) fail(name, `primary CTA reads "${squash(el.text)}"`);

  // 15. Payment terms stay marked as an example.
  const noTerms = root.querySelector('body').clone();
  noTerms.querySelectorAll('script, style, [data-placeholder="payment-terms"]').forEach((el) => el.remove());
  if ([squash(noTerms.structuredText), squash(noTerms.text), ...attributes].some((text) => /14[-\s]day/i.test(text))) fail(name, '14-day terms without the payment-terms placeholder');
}

// 6, 7 and 9. The range page against the list, both ways.
const range = pages.find((p) => p.path === '/range')?.root;
if (range) {
  const shown = range.querySelectorAll('[data-product]').flatMap((el) =>
    el.querySelectorAll('[data-price]').map((p) => {
      const amount = p.getAttribute('data-price');
      if (squash(p.text) !== `$${amount}`) fail('range.html', `${el.getAttribute('data-product')} shows ${squash(p.text)} but data-price is ${amount}`);
      return `${el.getAttribute('data-product')} | ${p.getAttribute('data-size') ?? '(no data-size)'} | ${amount}`;
    }));
  if (!squash(range.text).includes(`Prices effective ${priceDate()}`)) fail('range.html', 'does not show the price date');
  const names = range.querySelectorAll('[data-product]').map((el) => el.getAttribute('data-product'));
  for (const p of products) if (!names.includes(p.name)) fail('range.html', `missing product: ${p.name}`);
  for (const row of listed) if (!shown.includes(row)) fail('range.html', `missing or wrong price: ${row}`);
  for (const row of shown) if (!listed.includes(row)) fail('range.html', `price not in the list: ${row}`);
  for (const row of new Set(shown.filter((r, i) => shown.indexOf(r) !== i))) fail('range.html', `duplicated price: ${row}`);
  for (const p of products.filter((p) => p.gstFree)) {
    const row = range.querySelectorAll('[data-product]').find((el) => el.getAttribute('data-product') === p.name);
    if (row && !row.text.includes('GST-free')) fail('range.html', `${p.name} isn't marked GST-free`);
  }
}

// 11. Forms, as Netlify will read them.
const FORMS = {
  wholesale: {
    page: '/wholesale',
    required: ['business_name', 'contact_name', 'email', 'suburb', 'business_type'],
    optional: ['phone', 'weekly_volume', 'message', ...categories.map((c) => `interest_${c.id.replaceAll('-', '_')}`)],
  },
  contact: { page: '/contact', required: ['name', 'business', 'email', 'message'], optional: ['phone', 'subject'] },
};
for (const [formName, spec] of Object.entries(FORMS)) {
  const page = pages.find((p) => p.path === spec.page);
  if (!page) continue;
  const form = page.root.querySelector(`form[name="${formName}"]`);
  const bad = (what) => fail(page.name, `${formName} form: ${what}`);
  if (!form) {
    bad('missing');
    continue;
  }
  if (form.getAttribute('data-netlify') !== 'true') bad('no data-netlify="true"');
  if (form.getAttribute('method')?.toUpperCase() !== 'POST') bad('method is not POST');
  if (/mailto:/.test(form.getAttribute('action') ?? '')) bad('uses mailto');
  const trap = form.getAttribute('netlify-honeypot');
  if (!trap || !form.querySelector(`[name="${trap}"]`)) bad('no honeypot');
  if (form.querySelector('input[name="form-name"]')?.getAttribute('value') !== formName) bad('form-name does not match');
  for (const field of [...spec.required, ...spec.optional]) {
    const inputs = form.querySelectorAll(`[name="${field}"]`);
    if (!inputs.length) bad(`no field "${field}"`);
    for (const input of inputs) {
      if (!form.querySelector(`label[for="${input.id}"]`)) bad(`"${field}" has no label`);
      if (spec.required.includes(field) !== input.hasAttribute('required')) bad(`"${field}" should ${spec.required.includes(field) ? '' : 'not '}be required`);
    }
  }
}

// 12 and 13. Head, structured data, sitemap.
const unique = (what, read) => {
  const seen = new Map();
  for (const { name, root } of pages) {
    const value = read(root);
    if (!value) fail(name, `no ${what}`);
    else if (seen.has(value)) fail(name, `same ${what} as ${seen.get(value)}`);
    seen.set(value, name);
  }
};
unique('title', (r) => r.querySelector('title')?.text);
unique('meta description', (r) => r.querySelector('meta[name="description"]')?.getAttribute('content'));
for (const { path, name, root } of pages) {
  if (root.querySelector('html').getAttribute('lang') !== 'en-AU') fail(name, 'lang is not en-AU');
  if (root.querySelectorAll('h1').length !== 1) fail(name, `${root.querySelectorAll('h1').length} h1 elements`);
  const og = root.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? '';
  if (!og.startsWith(`${SITE}/`) || !existsSync(join(DIST, og.slice(SITE.length)))) fail(name, `og:image is missing: ${og}`);
  const canonical = root.querySelector('link[rel="canonical"]')?.getAttribute('href');
  if (path === '/404') {
    if (!root.querySelector('meta[name="robots"]')?.getAttribute('content').includes('noindex')) fail(name, 'not noindex');
  } else if (canonical !== SITE + path) fail(name, `canonical is ${canonical}`);
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      JSON.parse(s.rawText);
    } catch {
      fail(name, 'JSON-LD does not parse');
    }
  }
}
const text = (name) => (existsSync(join(DIST, name)) ? readFileSync(join(DIST, name), 'utf8') : '');
const locs = [...text('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort().join();
if (locs !== Object.keys(PAGES).filter((p) => p !== '/404').map((p) => SITE + p).sort().join()) fail('sitemap.xml', 'does not list exactly the 5 pages');
if (!text('robots.txt').includes(`Sitemap: ${SITE}/sitemap.xml`)) fail('robots.txt', 'does not point to the sitemap');

// 14. Links, anchors and redirect targets resolve.
const resolves = (where, url) => {
  const [path, hash] = url.split('#');
  const page = pages.find((p) => p.path === (path || where));
  if (!page && !existsSync(join(DIST, path))) return false;
  return !hash || !!page?.root.querySelector(`[id="${hash}"]`);
};
for (const { path, name, root } of pages) {
  const urls = root.querySelectorAll('[href], [src]').map((el) => el.getAttribute('href') ?? el.getAttribute('src'));
  const sets = root.querySelectorAll('[srcset]').flatMap((el) => el.getAttribute('srcset').split(',').map((s) => s.trim().split(' ')[0]));
  for (const url of new Set([...urls, ...sets])) if (/^[/#]/.test(url) && !resolves(path, url)) fail(name, `broken link: ${url}`);
}
for (const line of text('_redirects').split('\n').filter((l) => l.startsWith('/'))) {
  const target = line.trim().split(/\s+/)[1];
  if (!resolves('', target)) fail('_redirects', `target does not exist: ${target}`);
}

// 16. Only processed files ship. The sources name a person in their metadata.
const ALLOWED = new Set(['.html', '.css', '.js', '.json', '.xml', '.txt', '.webmanifest', '.svg', '.png', '.webp', '.avif', '.jpg', '.ico', '.woff2', '.glb']);
const originals = new Set(['brand_assets', 'Yum_Yum_Products'].flatMap((d) => walk(join(ROOT, d))).map(sha));
for (const file of files) {
  const name = relative(DIST, file);
  if (!ALLOWED.has(extname(file)) && !['_redirects', '_headers'].includes(name)) fail(name, 'file type should not ship');
  if (/brand_assets|Yum_Yum_Products|inspiration|invoicing/.test(name)) fail(name, 'source folder should not ship');
  if (statSync(file).size && originals.has(sha(file))) fail(name, 'is an unprocessed original');
  if (/\.(png|webp|avif|jpg|svg|ico)$/.test(file)) {
    const bytes = readFileSync(file, 'latin1');
    if (bytes.includes('<?xpacket') || bytes.includes('ns.adobe.com/xap')) fail(name, 'carries XMP metadata');
  }
}

// 17. A product photo only ever appears as its own product.
const photoOf = JSON.parse(readFileSync(join(ROOT, 'src/data/photos.json'), 'utf8'));
for (const [product, file] of Object.entries(photoOf)) {
  if (!products.some((p) => p.name === product)) fail('photos.json', `${product} is not in the price list`);
  if (Object.values(photoOf).filter((f) => f === file).length > 1) fail('photos.json', `${file} is used for two products`);
}
const { photos } = JSON.parse(readFileSync(join(ROOT, '.cache/images.json'), 'utf8'));
const productOf = new Map(Object.entries(photoOf).flatMap(([product, file]) =>
  [...photos[file].avif, ...photos[file].webp].map(([, src]) => [basename(src), product])));
for (const { name, root } of pages) {
  for (const img of root.querySelectorAll('img[src^="/img/"]')) {
    const product = productOf.get(basename(img.getAttribute('src')));
    // The longest product name the alt text starts with, so a Custard Tart photo can't pass as Custard Tart Deep.
    const alt = img.getAttribute('alt') ?? '';
    const named = products.map((p) => p.name).filter((n) => alt.startsWith(n)).sort((a, b) => b.length - a.length)[0];
    if (product && named !== product) fail(name, `photo of ${product} is labelled "${alt}"`);
  }
}

if (failures.length) {
  const lines = [...new Set(failures)];
  console.error(`verify-content: ${lines.length} problem(s)\n  ${lines.join('\n  ')}`);
  process.exit(1);
}
console.log(`verify-content: ${pages.length} pages, ${products.length} products, ${listed.length} prices, ${files.length} files. All good.`);
