// Bakes the croissant's crust from src/models/croissant.js into public/models/, which is committed. Its shape is built in the browser.
// Run `npm run models` after changing the model. Needs no GPU.
import { mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { Color, SRGBColorSpace, Vector3 } from 'three';
import { texel } from '../src/models/croissant.js';

const OUT = new URL('../public/models/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const kb = (file) => `${(statSync(OUT + file).size / 1024).toFixed(1)} KB`;

/** Bakes the croissant's crust: one colour map, and one map holding how the surface tilts (red, green) and its roughness (blue). */
async function bakeCroissant(width, height) {
  const size = width * height;
  const [color, detail] = [Buffer.alloc(size * 3), Buffer.alloc(size * 3)];
  const [full, base] = [Array(size), Array(size)];
  const c = new Color();
  const rgb = {};
  for (let k = 0; k < size; k++) {
    const i = k % width;
    const j = (k - i) / width;
    const t = texel((i + 0.5) / width, 1 - (j + 0.5) / height, c); // the image's top row is v = 1
    [full[k], base[k]] = [new Vector3(...t.full), new Vector3(...t.base)];
    c.getRGB(rgb, SRGBColorSpace);
    color.set([rgb.r, rgb.g, rgb.b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)), k * 3);
    detail[k * 3 + 2] = Math.round(t.rough * 255);
  }
  // How far the surface moves per step of u and v.
  const slopes = (points, i, j) => {
    const p = (x, y) => points[((y + height) % height) * width + Math.min(width - 1, Math.max(0, x))];
    return [p(i + 1, j).clone().sub(p(i - 1, j)).multiplyScalar(width / 2), p(i, j - 1).clone().sub(p(i, j + 1)).multiplyScalar(height / 2)];
  };
  for (let k = 0; k < size; k++) {
    const i = k % width;
    const j = (k - i) / width;
    const [u, v] = slopes(base, i, j);
    const flat = u.clone().cross(v);
    const area = flat.length();
    if (area < 1e-6) { detail.set([128, 128], k * 3); continue; } // the very tips
    flat.divideScalar(area);
    const [fu, fv] = slopes(full, i, j);
    const normal = fu.cross(fv).normalize();
    // three.js scales both directions by the larger of the two texture gradients, so the same goes in here.
    const scale = Math.max(u.length(), v.length()) / area;
    const tilt = new Vector3(normal.dot(u) * scale, normal.dot(v) * scale, Math.max(0.2, normal.dot(flat))).normalize();
    detail[k * 3] = Math.round((tilt.x * 0.5 + 0.5) * 255);
    detail[k * 3 + 1] = Math.round((tilt.y * 0.5 + 0.5) * 255);
  }
  const raw = { raw: { width, height, channels: 3 } };
  await sharp(color, raw).avif({ quality: 55, effort: 6, chromaSubsampling: '4:4:4' }).toFile(`${OUT}croissant-color.avif`);
  await sharp(detail, raw).avif({ quality: 50, effort: 6, chromaSubsampling: '4:4:4' }).toFile(`${OUT}croissant-detail.avif`);
  console.log(`croissant-color.avif: ${kb('croissant-color.avif')}\ncroissant-detail.avif: ${kb('croissant-detail.avif')}`);
}

await bakeCroissant(1024, 512);
