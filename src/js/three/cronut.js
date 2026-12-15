// The Melties cronut, built in code to match Yum_Yum_Products/Malteser_Cronut.png.
// Units: the dough has radius 1 and stands on y = 0. `detail` 1 is film quality; lower it for live scenes.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry } from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

const perlin = new ImprovedNoise();
const noise = (x, y, z) => perlin.noise(x + 31.7, y + 17.3, z + 5.1);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const TAU = Math.PI * 2;

export const HEIGHT = 0.98;
const BANDS = 10;

/** Noise around the side: `along` sets how stretched it is sideways, `up` how fine it is vertically. */
const around = (a, y, along, up, seed) => noise(Math.cos(a) * along + seed * 13.1, y * up + seed * 3.7, Math.sin(a) * along + seed * 7.9);

/** A stack of torn pastry edges. Returns how far the surface stands out (0 to 1) and how deep in a crease it is. */
function layers(a, y, count, wander, seed) {
  const drift = wander * (around(a, y * 0.6, 1.1, 1.1, seed) + 0.3 * around(a, y, 3, 2, seed + 1) + 0.08 * around(a, y, 11, 4, seed + 2));
  const f = y * count + drift * count;
  const i = Math.floor(f);
  const t = f - i;
  // Each layer has a crisp lower lip and tucks under the one above.
  const puff = Math.pow(clamp(t * 5), 0.6) * (1 - 0.55 * Math.pow(t, 2.2));
  const size = 0.5 + 0.5 * noise(Math.cos(a) * 1.7 + i * 5.3, i * 9.1 + seed, Math.sin(a) * 1.7);
  return { out: puff * (0.55 + 0.45 * size), crease: Math.pow(1 - clamp(t * 4.5), 2) + 0.6 * Math.pow(clamp((t - 0.86) / 0.14), 2) };
}

const RAMP = [[0, '#1f0a02'], [0.18, '#521d05'], [0.38, '#8f3f0a'], [0.56, '#bd6414'], [0.74, '#dd9338'], [0.88, '#ecb968'], [1, '#f6d9a4']].map(([at, hex]) => [at, new Color(hex)]);
function crust(v, target) {
  const i = Math.max(1, RAMP.findIndex(([at]) => at >= v));
  const [a, from] = RAMP[i - 1];
  const [b, to] = RAMP[i];
  return target.copy(from).lerp(to, (v - a) / (b - a));
}

function side(a, y) {
  const big = layers(a, y, BANDS, 0.055, 1);
  const fine = layers(a, y, 30, 0.04, 4);
  const torn = smooth(-0.15, 0.45, around(a, y, 2.4, 7, 9));
  const fibre = around(a, y, 6, 80, 2) + 0.5 * around(a, y, 16, 170, 3);
  const flake = around(a, y, 9, 22, 6);
  const out = 0.62 * big.out + (0.12 + 0.28 * torn) * fine.out + 0.09 * fibre + 0.1 * flake + 0.22 * around(a, y, 1.5, 2.5, 7);
  const pale = Math.exp(-Math.pow((y - 0.44 - 0.09 * around(a, 0, 1.2, 1, 8)) / 0.17, 2));
  const bake = 0.46 + 0.3 * pale - 0.24 * smooth(0.6, 0.92, y) - 0.1 * smooth(0.24, 0, y);
  const shade = bake + 0.2 * (big.out - 0.55) + 0.12 * (fine.out - 0.5) * (0.5 + torn) + 0.13 * fibre + 0.24 * around(a, y, 2.2, 8, 5) - 0.26 * big.crease - 0.12 * fine.crease;
  const shine = smooth(0.05, 0.5, around(a, y, 5, 14, 11) + 0.25 * smooth(0.6, 1, y));
  return { out, shade: clamp(shade, 0.02, 0.98), shine };
}

/** A surface from a grid of points. Colours and roughness travel with the vertices. */
function grid(cols, rows, point) {
  const n = (cols + 1) * (rows + 1);
  const position = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const rough = new Float32Array(n);
  const index = new Uint32Array(cols * rows * 6);
  const c = new Color();
  for (let r = 0, k = 0; r <= rows; r++) {
    for (let i = 0; i <= cols; i++, k++) {
      const p = point((i % cols) / cols * TAU, r / rows, c);
      position.set(p.at, k * 3);
      color.set([c.r, c.g, c.b], k * 3);
      rough[k] = p.rough ?? 0;
    }
  }
  for (let r = 0, k = 0; r < rows; r++) {
    for (let i = 0; i < cols; i++) {
      const a = r * (cols + 1) + i;
      index.set([a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2], k);
      k += 6;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setAttribute('rough', new BufferAttribute(rough, 1));
  g.setIndex(new BufferAttribute(index, 1));
  g.computeVertexNormals();
  // Join the seam where the grid meets itself.
  const normal = g.attributes.normal;
  for (let r = 0; r <= rows; r++) {
    const a = r * (cols + 1);
    const b = a + cols;
    const v = [0, 1, 2].map((j) => normal.array[a * 3 + j] + normal.array[b * 3 + j]);
    const l = Math.hypot(...v) || 1;
    for (const k of [a, b]) normal.setXYZ(k, v[0] / l, v[1] / l, v[2] / l);
  }
  return g;
}

/** Roughness per vertex, so crust has shiny and matt patches without a texture. */
function roughByVertex(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough;\nvarying float vRough;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = rough;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vRough;');
  };
  return material;
}

export function dough(detail = 1) {
  const g = grid(Math.round(1800 * detail), Math.round(560 * detail), (a, v, c) => {
    // v runs up the side, then in over the top, which the glaze hides.
    const y = clamp(v / 0.92);
    const inward = clamp((v - 0.92) / 0.08);
    const s = side(a, y);
    const round = 0.11 * Math.pow(1 - smooth(0, 0.16, y), 2) + 0.07 * Math.pow(smooth(0.86, 1, y), 2);
    const belly = 0.035 * Math.sin(Math.PI * y);
    const wobble = 0.022 * around(a, 0, 0.9, 1, 12);
    const r = (0.96 + belly + wobble - round + 0.085 * s.out) * (1 - inward);
    crust(s.shade, c);
    return { at: [Math.cos(a) * r, y * HEIGHT, Math.sin(a) * r], rough: 0.74 - 0.44 * s.shine };
  });
  return new Mesh(g, roughByVertex(new MeshStandardMaterial({ vertexColors: true })));
}

export const BALL_RADIUS = 0.205;
/** Five balls in a ring, one at the front, as in the photo. */
export const BALLS = [0, 1, 2, 3, 4].map((i) => {
  const a = Math.PI / 2 + (i * TAU) / 5 + [0, 0.05, -0.04, 0.03, -0.05][i];
  const r = [0.5, 0.6, 0.62, 0.6, 0.59][i];
  return [Math.cos(a) * r, Math.sin(a) * r];
});

export function glaze(detail = 1, balls = BALLS) {
  const THICK = 0.075;
  const g = grid(Math.round(900 * detail), Math.round(420 * detail), (a, v, c) => {
    const drop = 0.15 + 0.05 * around(a, 0, 1.6, 1, 21) + 0.035 * around(a, 0, 4.2, 1, 22) + 0.012 * around(a, 0, 10, 1, 23);
    const lip = 1.0 + 0.02 * around(a, 0, 2.2, 1, 24);
    // Along the profile: flat top, round the shoulder, down the side, then a rolled lip tucked back under.
    let r;
    let y;
    const bend = 0.2;
    if (v < 0.5) {
      r = (v / 0.5) * (lip - bend);
      y = 0;
    } else if (v < 0.72) {
      const t = ((v - 0.5) / 0.22) * (Math.PI / 2);
      r = lip - bend + Math.sin(t) * bend;
      y = -(1 - Math.cos(t)) * bend * 0.62;
    } else if (v < 0.86) {
      const t = (v - 0.72) / 0.14;
      r = lip + 0.012 * Math.sin(t * Math.PI);
      y = -bend * 0.62 - t * Math.max(0.02, drop - 0.1);
    } else {
      const t = ((v - 0.86) / 0.14) * Math.PI;
      r = lip - (1 - Math.cos(t)) * THICK * 0.55;
      y = -bend * 0.62 - Math.max(0.02, drop - 0.1) - Math.sin(t) * THICK * 0.42;
    }
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const top = 1 - smooth(0.6, 0.8, v);
    const rim = smooth(0.35, 0.62, v) * (1 - smooth(0.84, 0.95, v));
    // Slow swells from spreading, stronger near the edge where the icing has run and set.
    const swell = 0.016 * noise(x * 2.1, 3, z * 2.1) + rim * (0.03 * noise(x * 4.2, y * 4 + 8, z * 4.2) + 0.012 * noise(x * 9, y * 9 + 2, z * 9));
    let pool = 0;
    for (const [bx, bz] of balls) {
      const d = Math.hypot(x - bx, z - bz) - BALL_RADIUS * 0.8;
      pool += top * (d > 0 ? 0.05 * Math.exp(-d / 0.028) - 0.016 * Math.exp(-Math.pow((d - 0.085) / 0.04, 2)) : 0.05);
    }
    const dimple = -0.03 * top * (1 - smooth(0, 0.6, r));
    c.set('#1f0a03').lerp(new Color('#3f1808'), clamp(0.45 + 0.9 * noise(x * 1.6, 1, z * 2.4)));
    const push = swell * 1.2;
    return { at: [x + Math.cos(a) * push * rim, HEIGHT + 0.05 + y + swell + pool + dimple, z + Math.sin(a) * push * rim], rough: clamp(0.17 + 0.1 * noise(x * 5, 4, z * 5), 0.08, 0.4) };
  });
  g.index.array.reverse();
  g.computeVertexNormals();
  return new Mesh(g, roughByVertex(new MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.07, specularIntensity: 0.8 })));
}

export function ball(detail = 1, seed = 0) {
  const g = new SphereGeometry(BALL_RADIUS, Math.round(180 * detail), Math.round(120 * detail));
  const p = g.attributes.position;
  const color = new Float32Array(p.count * 3);
  const rough = new Float32Array(p.count);
  const c = new Color();
  const light = new Color('#7d4426');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v / BALL_RADIUS);
    const s = seed * 7.7;
    const lump = 1 + 0.012 * noise(x * 1.8 + s, y * 1.8, z * 1.8) + 0.004 * noise(x * 7 + s, y * 7, z * 7) + 0.0012 * noise(x * 24, y * 24 + s, z * 24);
    p.setXYZ(i, p.getX(i) * lump, p.getY(i) * lump, p.getZ(i) * lump);
    c.set('#5a2b14').lerp(light, clamp(0.5 + 0.55 * noise(x * 2.2 + s, y * 2.2, z * 2.2) + 0.25 * noise(x * 9, y * 9 + s, z * 9)));
    color.set([c.r, c.g, c.b], i * 3);
    rough[i] = 0.36 + 0.14 * noise(x * 6, y * 6 + s, z * 6);
  }
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setAttribute('rough', new BufferAttribute(rough, 1));
  g.computeVertexNormals();
  return new Mesh(g, roughByVertex(new MeshPhysicalMaterial({ vertexColors: true, clearcoat: 0.45, clearcoatRoughness: 0.22 })));
}

export function cronut(detail = 1) {
  const group = new Group();
  group.add(dough(detail), glaze(detail));
  BALLS.forEach(([x, z], i) => {
    const b = ball(detail, i);
    b.position.set(x, HEIGHT + 0.05 + BALL_RADIUS * 0.8, z);
    b.rotation.set(i, i * 2, 0);
    group.add(b);
  });
  group.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  return group;
}
