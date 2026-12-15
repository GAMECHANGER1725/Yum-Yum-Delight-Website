// Builds the live 3D models from src/models/ and saves them to public/models/, which is committed.
// Run `npm run models` after changing a model. Needs no GPU.
import { mkdirSync, statSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { Color, SRGBColorSpace, Vector3 } from 'three';
import { texel } from '../src/models/croissant.js';
import { crustTexel, HEIGHT, lightCronut } from '../src/models/cronut.js';

const OUT = new URL('../public/models/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const kb = (file) => `${(statSync(OUT + file).size / 1024).toFixed(1)} KB`;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const TYPES = { position: ['POSITION', 'VEC3'], normal: ['NORMAL', 'VEC3'], uv: ['TEXCOORD_0', 'VEC2'], color: ['COLOR_0', 'VEC3'] };
async function save(file, shapes) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  for (const [name, { geometry: g, at = [[0, 0, 0]] }] of Object.entries(shapes)) {
    const primitive = doc.createPrimitive().setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint16Array.from(g.index.array)).setBuffer(buffer));
    if (g.attributes.position.count > 65535) throw new Error(`${name} has too many points for a 16-bit index`);
    for (const [key, [semantic, type]] of Object.entries(TYPES)) {
      if (g.attributes[key]) primitive.setAttribute(semantic, doc.createAccessor().setType(type).setArray(g.attributes[key].array).setBuffer(buffer));
    }
    const mesh = doc.createMesh(name).addPrimitive(primitive);
    for (const spot of at) scene.addChild(doc.createNode(name).setMesh(mesh).setTranslation(spot));
    console.log(`  ${name}: ${at.length} x ${g.index.count / 3} triangles`);
  }
  await doc.transform(dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(OUT + file, doc);
  console.log(`${file}: ${kb(file)}`);
}

/** Bakes the crust: one colour map, and one map holding the surface slope (red, green) and roughness (blue). */
async function bakeCrust(width, height) {
  const heights = new Float32Array(width * height);
  const color = Buffer.alloc(width * height * 3);
  const detail = Buffer.alloc(width * height * 3);
  const c = new Color();
  const rgb = {};
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const k = j * width + i;
      const t = crustTexel(i / width, 1 - (j + 0.5) / height, c); // the image's top row is the top of the pastry
      heights[k] = t.height;
      c.getRGB(rgb, SRGBColorSpace);
      color.set([rgb.r, rgb.g, rgb.b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)), k * 3);
      detail[k * 3 + 2] = Math.round(t.rough * 255);
    }
  }
  const stepU = Math.PI / width;
  const stepV = HEIGHT / height;
  const DEPTH = 0.5; // full depth looks like wood grain at this size
  // three.js scales both slopes by the larger texture gradient, so the sideways one is raised to match.
  const aspect = Math.PI / HEIGHT;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const at = (x, y) => heights[Math.min(height - 1, Math.max(0, y)) * width + ((x + width) % width)];
      const du = -((at(i + 1, j) - at(i - 1, j)) / (2 * stepU)) * aspect * DEPTH;
      const dv = ((at(i, j + 1) - at(i, j - 1)) / (2 * stepV)) * DEPTH;
      const l = Math.hypot(du, dv, 1);
      const k = (j * width + i) * 3;
      detail[k] = Math.round((du / l * 0.5 + 0.5) * 255);
      detail[k + 1] = Math.round((dv / l * 0.5 + 0.5) * 255);
    }
  }
  const raw = { raw: { width, height, channels: 3 } };
  // Full colour resolution: the slopes are separate numbers, so halving colour detail would smear them together.
  await sharp(color, raw).avif({ quality: 52, effort: 6, chromaSubsampling: '4:4:4' }).toFile(`${OUT}crust-color.avif`);
  await sharp(detail, raw).avif({ quality: 44, effort: 6, chromaSubsampling: '4:4:4' }).toFile(`${OUT}crust-detail.avif`);
  console.log(`crust-color.avif: ${kb('crust-color.avif')}\ncrust-detail.avif: ${kb('crust-detail.avif')}`);
}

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
await save('cronut.glb', lightCronut({ dough: [120, 18], glaze: [88, 25], ball: 7, rings: true }));
await save('cronut-small.glb', lightCronut({ dough: [48, 8], glaze: [44, 13], ball: 2, rings: false })); // six of these go in the box
await bakeCrust(1024, 512);
