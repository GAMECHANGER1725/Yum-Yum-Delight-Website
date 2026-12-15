import { readFileSync } from 'node:fs';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ESC[c]);

export const SITE = 'https://yumyumdelight.au';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const images = () => read('../../.cache/images.json');
const photoOf = read('../data/photos.json');

/** Responsive <picture> for a product's own photo, or '' if it has none. */
export function photo(product, { sizes, detail = '', eager = false }) {
  const file = photoOf[product];
  if (!file) return '';
  const { avif, webp } = images().photos[file];
  const set = (list) => list.map(([w, src]) => `${src} ${w}w`).join(', ');
  const load = eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
  return `<picture><source type="image/avif" srcset="${set(avif)}" sizes="${sizes}"><img src="${webp[2][1]}" srcset="${set(webp)}" sizes="${sizes}" width="1280" height="1280" alt="${esc(product + (detail && ` ${detail}`))}" ${load}></picture>`;
}

export function logo(name, alt) {
  const { width, height, srcs } = images().logos[name];
  return `<img src="${srcs[0]}" srcset="${srcs.map((s, i) => `${s} ${i + 1}x`).join(', ')}" width="${width}" height="${height}" alt="${esc(alt)}">`;
}
