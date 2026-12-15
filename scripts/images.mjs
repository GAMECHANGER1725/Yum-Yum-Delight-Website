// Product photos, logos, icons and the social image -> public/img (hashed) and public/brand (fixed names).
// sharp drops all metadata by default, which matters: the sources name a person.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { slug } from './lib/price-list.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const PHOTOS = join(ROOT, 'Yum_Yum_Products');
const LOGOS = join(ROOT, 'brand_assets/logos');
const IMG = join(ROOT, 'public/img');
const BRAND = join(ROOT, 'public/brand');
const PARCHMENT = '#F5F0E8';
const SUNK = '#EEE4D6';

const WIDTHS = [320, 480, 640, 960, 1280];
const FORMATS = { avif: { quality: 52, effort: 3 }, webp: { quality: 78 } };

// Background grey of the five photos not shot on white (brand-system.md section 5).
const WHITE_POINT = {
  'Rhubarb and Pistachio Croissant.png': 217,
  'Glazed Cronut.png': 228,
  'Cherry Ripe Croissant.png': 229,
  'Red Velvet Conut.png': 231,
  'Cookie Croissant.png': 233,
};
const gain = (file) => (WHITE_POINT[file] ? Math.min(1.15, 250 / WHITE_POINT[file]) : 1);

// The muffins are shot smaller than everything else, so these four are cropped in: [left, top, size] in the 2380px originals.
const CROP = {
  'Blueberry Muffin.png': [102, 71, 2094],
  'Chocolate Muffin.png': [126, 119, 2094],
  'Orange Muffin.png': [74, 60, 2166],
  'Raspberry Muffin.png': [100, 48, 2094],
};

// Ink area of each logo. Untrimmed, a 40px-high image gives a 19.5px wordmark.
const LOGO = {
  side: { file: 'side_logo_transparent.png', box: { left: 95, top: 199, width: 1768, height: 368 }, height: 40 },
  stacked: { file: 'reg_logo_transparent.png', box: { left: 219, top: 362, width: 1902, height: 1475 }, height: 112 },
  icon: { file: 'only_logo_transparent.png', box: { left: 360, top: 473, width: 1659, height: 1382 }, height: 24 },
};

mkdirSync(IMG, { recursive: true });
mkdirSync(BRAND, { recursive: true });
mkdirSync(join(ROOT, '.cache'), { recursive: true });

const manifest = { photos: {}, logos: {}, cutouts: {} };
const keep = new Set();
const hash = (...parts) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex').slice(0, 8);

async function emit(name, make) {
  keep.add(name);
  const path = join(IMG, name);
  if (!existsSync(path)) writeFileSync(path, await make());
  return `/img/${name}`;
}

const trimmed = ({ file, box }) => sharp(join(LOGOS, file)).extract(box);

let made = 0;
const files = JSON.parse(readFileSync(join(ROOT, 'src/data/photos.json'), 'utf8'));
for (const file of new Set(Object.values(files))) {
  const source = readFileSync(join(PHOTOS, file));
  const crop = CROP[file];
  const settings = JSON.stringify([gain(file), FORMATS, crop]);
  const id = `${slug(basename(file, '.png'))}-${hash(source, settings)}`;
  const photo = (manifest.photos[file] = { avif: [], webp: [] });
  for (const [format, options] of Object.entries(FORMATS)) {
    for (const width of WIDTHS) {
      const src = await emit(`${id}-${width}.${format}`, () => {
        made++;
        const image = sharp(source).toColourspace('srgb').removeAlpha().linear(gain(file), 0);
        if (crop) image.extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[2] });
        return image.resize(width)[format](options).toBuffer();
      });
      photo[format].push([width, src]);
    }
  }
}

// The hero product, cut out of its background: grey pixels joined to the photo's edge, shadow included, become transparent.
// This suits a golden pastry. A dark glaze has grey sheen of its own and would lose it.
const CUTOUTS = ['Plain Croissant.png'];
const CUT_SIZE = 1200;
const CUT_TURN = -14; // degrees. The photo's straight right edge stops showing, and the pastry lies flatter, which suits short windows
async function cutOut(source) {
  const { data } = await sharp(source).removeAlpha().resize(CUT_SIZE).raw().toBuffer({ resolveWithObject: true });
  const n = CUT_SIZE;
  const pale = (i) => {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    return Math.min(r, g, b) > 40 && Math.max(r, g, b) - Math.min(r, g, b) < 60;
  };
  const mask = Buffer.alloc(n * n, 255);
  const queue = [];
  const visit = (i) => {
    if (mask[i] && pale(i)) {
      mask[i] = 0;
      queue.push(i);
    }
  };
  for (let i = 0; i < n; i++) [i, (n - 1) * n + i, i * n, i * n + n - 1].forEach(visit);
  while (queue.length) {
    const i = queue.pop();
    const x = i % n;
    if (x > 0) visit(i - 1);
    if (x < n - 1) visit(i + 1);
    if (i >= n) visit(i - n);
    if (i < n * (n - 1)) visit(i + n);
  }
  // Pull the edge in so no white fringe shows on dark. The multiplier must still reach 255 inside, or the whole pastry goes see-through.
  const alpha = await sharp(mask, { raw: { width: n, height: n, channels: 1 } }).blur(5).linear(5, -1010).toColourspace('b-w').raw().toBuffer();
  const cut = await sharp(data, { raw: { width: n, height: n, channels: 3 } }).joinChannel(alpha, { raw: { width: n, height: n, channels: 1 } }).png().toBuffer();
  const turned = await sharp(cut).rotate(CUT_TURN, { background: '#0000' }).png().toBuffer();
  return sharp(turned).trim({ threshold: 1 }).png().toBuffer(); // the picture ends where the pastry does
}
for (const file of CUTOUTS) {
  const source = readFileSync(join(PHOTOS, file));
  const id = `${slug(basename(file, '.png'))}-cut-${hash(source, cutOut.toString(), String(CUT_TURN))}`;
  const photo = (manifest.cutouts[file] = { avif: [], webp: [] });
  let cut;
  for (const [format, options] of Object.entries(FORMATS)) {
    for (const width of [480, 800, 1200]) {
      const src = await emit(`${id}-${width}.${format}`, async () => {
        made++;
        cut ??= await cutOut(source);
        return sharp(cut).resize(width)[format](options).toBuffer();
      });
      photo[format].push([width, src]);
    }
  }
  const { width, height } = await sharp(join(IMG, basename(photo.webp.at(-1)[1]))).metadata();
  Object.assign(photo, { width, height });
}

for (const [name, logo] of Object.entries(LOGO)) {
  const id = hash(readFileSync(join(LOGOS, logo.file)), JSON.stringify(logo));
  const width = Math.round((logo.box.width / logo.box.height) * logo.height);
  const srcs = [];
  for (const scale of [1, 2, 3]) {
    srcs.push(
      await emit(`logo-${name}-${id}-${scale}x.webp`, () =>
        trimmed(logo).resize({ height: logo.height * scale }).webp({ lossless: true }).toBuffer()),
    );
  }
  manifest.logos[name] = { width, height: logo.height, srcs };
}

// Icons: the hat on a Parchment square, filling 72% of the width.
for (const [name, size] of [['icon-32', 32], ['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const hat = await trimmed(LOGO.icon).resize({ width: Math.round(size * 0.72) }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: PARCHMENT } })
    .composite([{ input: hat }]).png().toFile(join(BRAND, `${name}.png`));
}

// Social image: logo on Parchment beside a real photo, never on top of it.
// Cropped in by 30px, because the croissant's right tip stops flat there in the original.
const og = await sharp(join(PHOTOS, 'Plain Croissant.png')).removeAlpha().extract({ left: 0, top: 30, width: 2350, height: 2350 }).resize(630, 630).toBuffer();
const tile = await sharp({ create: { width: 630, height: 630, channels: 3, background: SUNK } })
  .composite([{ input: og, blend: 'multiply' }]).png().toBuffer();
const ogLogo = await trimmed(LOGO.side).resize({ width: 420 }).toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 3, background: PARCHMENT } })
  .composite([{ input: tile, left: 570, top: 0 }, { input: ogLogo, left: 75, top: 271 }])
  .jpeg({ quality: 86 }).toFile(join(BRAND, 'og.jpg'));

for (const f of readdirSync(IMG)) if (!keep.has(f)) rmSync(join(IMG, f));
writeFileSync(join(ROOT, '.cache/images.json'), JSON.stringify(manifest));
console.log(`images: ${Object.keys(manifest.photos).length} photos, ${made} files encoded, ${keep.size - made} reused`);
