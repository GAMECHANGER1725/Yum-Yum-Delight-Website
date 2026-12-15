// The Melties cronut, built in code to match Yum_Yum_Products/Malteser_Cronut.png.
// Units: the dough has radius 1 and stands on y = 0. `detail` 1 is film quality; lower it for live scenes.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, IcosahedronGeometry } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { warmShadows } from '../js/three/materials.js';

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
  const open = smooth(-0.35, 0.5, around(a, i * 0.37, 2.6, 1, seed + 30)); // some edges have lifted, others are baked shut
  const puff = 1 - (1 - smooth(0, 0.42, t)) * (0.25 + 0.75 * open) - 0.45 * Math.pow(t, 2.4) * open;
  const size = 0.5 + 0.5 * noise(Math.cos(a) * 1.7 + i * 5.3, i * 9.1 + seed, Math.sin(a) * 1.7);
  return { out: puff * (0.55 + 0.45 * size), crease: open * (Math.pow(1 - clamp(t * 3.2), 2) + 0.5 * Math.pow(clamp((t - 0.8) / 0.2), 2)) };
}

const RAMP = [[0, '#421504'], [0.18, '#7b2e07'], [0.38, '#bb540d'], [0.56, '#e37d1d'], [0.74, '#f5a847'], [0.88, '#fac87c'], [1, '#fee6ba']].map(([at, hex]) => [at, new Color(hex)]);
const CREASE = new Color('#5c1a03'); // redder than the crust, not just darker
function crust(v, target) {
  const i = Math.max(1, RAMP.findIndex(([at]) => at >= v));
  const [a, from] = RAMP[i - 1];
  const [b, to] = RAMP[i];
  return target.copy(from).lerp(to, (v - a) / (b - a));
}

/** Thin flakes with crisp torn edges: noise cut into steps, like contour lines. 1 at a lifted edge, 0 just past it. */
function flakes(a, y, along, up, steps, seed) {
  const n = steps * around(a, y, along, up, seed) + 50;
  const t = n - Math.floor(n);
  return t < 0.72 ? smooth(0, 0.72, t) : 1 - smooth(0.72, 1, t);
}

/** Short broken tears: thin lines where the noise crosses zero, fading in and out along their length. */
function tears(a, y, along, up, width, seed) {
  const line = 1 - smooth(0, width, Math.abs(around(a, y, along, up, seed)));
  return line * smooth(-0.1, 0.35, around(a, y, along * 0.8, up * 0.4, seed + 1));
}

function side(a, y0) {
  const y = y0 + 0.035 * around(a, y0, 1.4, 2.2, 40) + 0.012 * around(a, y0, 5, 7, 41);
  const big = layers(a, y, BANDS, 0.05, 1);
  const deep = tears(a, y, 2.6, 15, 0.09, 50);
  // About half the surface is calm. Small tears come in clusters.
  const busy = smooth(0, 0.35, around(a, y, 1.6, 3.2, 70));
  const fine = busy * tears(a, y, 5, 26, 0.1, 53);
  // The upper lip of a tear lifts and catches the light.
  const lifted = clamp(tears(a, y - 0.012, 2.6, 15, 0.12, 50) - deep) + 0.6 * busy * clamp(tears(a, y - 0.007, 5, 26, 0.14, 53) - fine);
  const flake = flakes(a, y, 1.9, 9, 4, 80);
  const scale = flakes(a, y, 4.2, 25, 3, 82);
  const patch = 0.25 + 0.75 * smooth(-0.1, 0.35, around(a, y, 2.1, 4.5, 86)); // some areas are smooth, some ragged
  const grain = around(a, y, 22, 110, 84) + 0.6 * around(a, y, 60, 210, 85);
  // A few small flakes have lifted off. Their torn edges are pale and catch the light.
  const chipNoise = around(a, y, 13, 44, 90) + 0.45 * around(a, y, 36, 110, 91);
  const chip = smooth(0.26, 0.34, chipNoise);
  const chipEdge = chip * (1 - smooth(0.34, 0.46, chipNoise));
  // Tiny glossy spots, mostly just under the glaze. They change the shine, not the shape.
  const flecks = smooth(0.2, 0.4, around(a, y, 34, 90, 63)) * smooth(0.4, 0.8, y + 0.25 * around(a, y, 3, 6, 64));
  const plates = around(a, y, 4, 19, 6);
  const fibre = around(a, y, 6, 48, 2) + 0.5 * around(a, y, 15, 100, 3);
  const blister = smooth(0.2, 0.5, around(a, y, 7, 13, 60));
  const out = 0.24 * big.out + 0.3 * plates + 0.1 * fibre + 0.14 * blister - 0.36 * deep - 0.12 * fine + 0.12 * lifted + 0.065 * flake * patch + 0.03 * scale * patch + 0.06 * grain + 0.035 * chip + 0.4 * around(a, y, 1.5, 2.5, 7);
  // Pale round the middle where the dough rose, dark near the glaze and the tray.
  const pale = Math.exp(-Math.pow((y - 0.42 - 0.1 * around(a, 0, 1.2, 1, 8)) / 0.2, 2));
  const bake = 0.43 + 0.33 * pale - 0.27 * smooth(0.58, 0.88, y) - 0.26 * (1 - smooth(0.1, 0.42, y + 0.08 * around(a, 0, 2.4, 1, 71)));
  const shade = bake + 0.1 * (big.out - 0.6) + 0.2 * plates + 0.2 * around(a, y, 2.2, 7, 5) + 0.08 * fibre + 0.08 * blister + 0.16 * lifted + patch * (0.12 * (flake - 0.5) + 0.1 * (scale - 0.5)) + 0.09 * grain + 0.2 * chipEdge + 0.05 * flecks;
  const crease = clamp(0.28 * big.crease + 0.75 * deep + 0.4 * fine);
  const shine = smooth(-0.05, 0.4, around(a, y, 5, 14, 11) + 0.25 * smooth(0.6, 1, y));
  return { out, shade: clamp(shade, 0.04, 0.97), crease, shine: Math.max(shine, flecks, chipEdge) };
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
  joinSeam(g, cols, rows);
  return g;
}

/** Smooths the seam where the grid meets itself. */
function joinSeam(g, cols, rows) {
  const normal = g.attributes.normal;
  for (let r = 0; r <= rows; r++) {
    const a = r * (cols + 1);
    const b = a + cols;
    const v = [0, 1, 2].map((j) => normal.array[a * 3 + j] + normal.array[b * 3 + j]);
    const l = Math.hypot(...v) || 1;
    for (const k of [a, b]) normal.setXYZ(k, v[0] / l, v[1] / l, v[2] / l);
  }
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

/** The pastry isn't a perfect circle. The glaze follows the same outline. */
const wobble = (a) => 0.022 * around(a, 0, 0.9, 1, 12);

/** The pastry's outline at height y (0 to 1), before any layers or flakes. */
function outline(a, y) {
  const round = 0.11 * Math.pow(1 - smooth(0, 0.16, y), 2) + 0.07 * Math.pow(smooth(0.86, 1, y), 2);
  const belly = 0.05 * Math.sin(Math.PI * Math.pow(y, 0.8));
  return 0.965 + belly + wobble(a) - round - 0.035 * smooth(0.8, 0.9, y); // tucked in where the glaze sits on it
}
/** How far the crust's detail stands out from that outline. */
const relief = (out, y) => 0.05 * out * (1 - 0.5 * smooth(0.8, 0.9, y));

export function dough(detail = 1, warmth = 1) {
  const g = grid(Math.round(2800 * detail), Math.round(900 * detail), (a, v, c) => {
    // v runs up the side, then in over the top, which the glaze hides.
    const y = clamp(v / 0.92);
    const inward = clamp((v - 0.92) / 0.08);
    const s = side(a, y);
    const r = (outline(a, y) + relief(s.out, y)) * (1 - inward);
    crust(s.shade, c).lerp(CREASE, 0.54 * s.crease);
    return { at: [Math.cos(a) * r, y * HEIGHT, Math.sin(a) * r], rough: 0.7 - 0.45 * s.shine };
  });
  return new Mesh(g, warmShadows(roughByVertex(new MeshStandardMaterial({ vertexColors: true })), warmth));
}

export const BALL_RADIUS = 0.218;
const SIT = 0.52; // how far a ball's centre is above the glaze, in ball radii
const CONTACT = BALL_RADIUS * Math.sqrt(1 - SIT * SIT);
/** Five balls in a ring, one at the front, as in the photo. */
export const BALLS = [0, 1, 2, 3, 4].map((i) => {
  const a = Math.PI / 2 + (i * TAU) / 5 + [0, 0.05, -0.04, 0.03, -0.05][i];
  const r = [0.44, 0.6, 0.62, 0.61, 0.58][i];
  return [Math.cos(a) * r, Math.sin(a) * r];
});

const THICK = 0.1;
function glazeSurface(cols, rows, balls, spread = (v) => v) {
  const g = grid(cols, rows, (a, t0, c) => {
    const v = spread(t0);
    const drop = 0.17 + 0.05 * around(a, 0, 1.6, 1, 21) + 0.06 * around(a, 0, 4.2, 1, 22) + 0.025 * around(a, 0, 10, 1, 23);
    const lip = 0.995 + wobble(a) + 0.008 * around(a, 0, 3, 1, 24);
    // Along the profile: flat top, one round shoulder that drapes down by `drop`, then a thick roll tucked back under.
    let r;
    let y;
    const bend = 0.2;
    if (v < 0.5) {
      r = (v / 0.5) * (lip - bend);
      y = 0;
    } else if (v < 0.8) {
      const t = ((v - 0.5) / 0.3) * (Math.PI / 2);
      r = lip - bend + Math.sin(t) * bend;
      y = -(1 - Math.cos(t)) * drop;
    } else {
      const t = ((v - 0.8) / 0.2) * Math.PI;
      r = lip - (1 - Math.cos(t)) * THICK * 0.5;
      y = -drop - Math.sin(t) * THICK * 0.5;
    }
    r += 0.024 * Math.exp(-Math.pow((v - 0.83) / 0.08, 2)); // the icing gathers into one thick, soft edge
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const top = 1 - smooth(0.6, 0.8, v);
    const rim = smooth(0.35, 0.62, v) * (1 - smooth(0.74, 0.97, v));
    // Slow swells from spreading, stronger near the edge where the icing has run and set.
    const swell = 0.016 * noise(x * 2.1, 3, z * 2.1) + rim * (0.011 * noise(x * 2.6, y * 2.6 + 8, z * 2.6) + 0.004 * noise(x * 6, y * 6 + 2, z * 6));
    let pool = 0;
    for (const [bx, bz] of balls) {
      const d = Math.hypot(x - bx, z - bz) - CONTACT;
      // A small dark moat at the ball, then a raised ring where the glaze was pushed aside.
      pool += top * (0.03 * Math.exp(-Math.pow((d - 0.052) / 0.02, 2)) + 0.008 * Math.exp(-Math.pow((d - 0.08) / 0.05, 2)) - 0.028 * Math.exp(-Math.pow(Math.max(d, 0) / 0.018, 2)));
    }
    const dimple = -0.03 * top * (1 - smooth(0, 0.6, r));
    c.set('#1f0a03').lerp(new Color('#3f1808'), clamp(0.45 + 0.9 * noise(x * 1.6, 1, z * 2.4)));
    const push = swell * 1.2;
    return { at: [x + Math.cos(a) * push * rim, HEIGHT + 0.05 + y + swell + pool + dimple, z + Math.sin(a) * push * rim], rough: clamp(0.17 + 0.1 * noise(x * 5, 4, z * 5), 0.08, 0.4) };
  });
  g.index.array.reverse();
  g.computeVertexNormals();
  joinSeam(g, cols, rows);
  return g;
}

export function glaze(detail = 1, balls = BALLS) {
  const g = glazeSurface(Math.round(1400 * detail), Math.round(600 * detail), balls);
  return new Mesh(g, roughByVertex(new MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.07, specularIntensity: 0.8 })));
}

const SPECK = new Color('#d9a583');
export function ball(detail = 1, seed = 0) {
  // An icosahedron has no poles, so nothing pinches. Its corners are joined so it shades smoothly.
  const base = new IcosahedronGeometry(BALL_RADIUS, Math.round(90 * detail));
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const g = mergeVertices(base);
  const p = g.attributes.position;
  const color = new Float32Array(p.count * 3);
  const rough = new Float32Array(p.count);
  const c = new Color();
  const light = new Color('#9d6146');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v / BALL_RADIUS);
    const s = seed * 7.7;
    const lump = 1 + 0.008 * noise(x * 1.8 + s, y * 1.8, z * 1.8) + 0.004 * noise(x * 7 + s, y * 7, z * 7) + 0.0009 * noise(x * 20, y * 20 + s, z * 20);
    p.setXYZ(i, p.getX(i) * lump, p.getY(i) * lump, p.getZ(i) * lump);
    c.set('#743d23').lerp(light, clamp(0.5 + 0.4 * noise(x * 2.2 + s, y * 2.2, z * 2.2) + 0.08 * noise(x * 9, y * 9 + s, z * 9)));
    const speck = smooth(0.46, 0.6, noise(x * 36, y * 36 + s, z * 36)) * smooth(0, 0.3, noise(x * 4 + s, y * 4, z * 4));
    c.lerp(SPECK, 0.28 * speck);
    color.set([c.r, c.g, c.b], i * 3);
    rough[i] = 0.37 + 0.1 * noise(x * 6, y * 6 + s, z * 6) - 0.15 * speck;
  }
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setAttribute('rough', new BufferAttribute(rough, 1));
  g.computeVertexNormals();
  return new Mesh(g, roughByVertex(new MeshPhysicalMaterial({ vertexColors: true, clearcoat: 0.35, clearcoatRoughness: 0.26 })));
}

export function cronut(detail = 1, warmth = 1) {
  const group = new Group();
  group.add(dough(detail, warmth), glaze(detail));
  BALLS.forEach(([x, z], i) => {
    const b = ball(detail, i);
    b.position.set(x, HEIGHT + 0.05 + BALL_RADIUS * SIT, z);
    b.rotation.set(i, i * 2, 0);
    group.add(b);
  });
  group.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  return group;
}

// ---- Light version for live scenes: smooth shapes, with the crust's detail baked into two maps ----

/** Crust detail over half a turn. The map is used twice round the pastry, since both halves are never seen at once. */
export function crustTexel(u, y, c) {
  const a = u * Math.PI;
  // The last part fades into the half-turn before it, so the ends meet.
  const w = smooth(0.82, 1, u);
  const s = side(a, y);
  if (w > 0) {
    const t = side(a - Math.PI, y);
    for (const k in s) s[k] += (t[k] - s[k]) * w;
  }
  // Slightly deeper at the top and base than the film model, to match the photo at small sizes.
  const shade = s.shade - 0.07 * smooth(0.6, 0.78, y) - 0.06 * (1 - smooth(0.08, 0.3, y));
  crust(clamp(shade, 0.02, 0.97), c).lerp(CREASE, 0.54 * s.crease);
  return { height: relief(s.out, y), rough: 0.7 - 0.45 * s.shine };
}

/** Geometries only, named for the .glb. `at` lists where a repeated shape goes.
 *  dough and glaze are grid sizes, ball is the sphere's detail, rings adds the raised glaze round each ball. Their materials are in src/js/three/materials.js. */
export function lightCronut({ dough: DOUGH, glaze: GLAZE, ball: BALL, rings }) {
  const side = grid(...DOUGH, (a, v, c) => {
    const y = v * 0.94;
    // Broad bumps are in the shape, so the outline isn't a clean curve. The flakes are in the maps.
    const r = outline(a, y) + 0.012 + 0.03 * around(a, y, 5, 9, 6) + 0.02 * around(a, y, 14, 12, 7);
    // Soft shade where the glaze overhangs and where the base meets the table.
    c.setScalar(1 - 0.5 * smooth(0.76, 0.9, y) - 0.3 * (1 - smooth(0, 0.07, y)));
    return { at: [Math.cos(a) * r, y * HEIGHT, Math.sin(a) * r] };
  });
  const uv = new Float32Array((DOUGH[0] + 1) * (DOUGH[1] + 1) * 2);
  for (let r = 0, k = 0; r <= DOUGH[1]; r++) for (let i = 0; i <= DOUGH[0]; i++) uv.set([i / DOUGH[0], (r / DOUGH[1]) * 0.94], 2 * k++);
  side.setAttribute('uv', new BufferAttribute(uv, 2));

  // Few rows over the flat middle, most of them on the shoulder and the rolled edge.
  const top = glazeSurface(...GLAZE, [], (v) => (v < 0.27 ? (v / 0.27) * 0.5 : 0.5 + ((v - 0.27) / 0.73) * 0.5));

  const sphere = new IcosahedronGeometry(BALL_RADIUS, BALL);
  sphere.deleteAttribute('uv');
  const ball = mergeVertices(sphere);

  // The raised ring of glaze round a ball: a short profile, from the ball outwards.
  const profile = [[-0.012, -0.03], [0.008, 0.006], [0.016, 0.024], [0.028, 0.031], [0.042, 0.024], [0.056, 0.011], [0.07, 0.003], [0.085, -0.004]];
  const ring = grid(32, profile.length - 1, (a, v) => {
    const [d, h] = profile[Math.round(v * (profile.length - 1))];
    return { at: [Math.cos(a) * (CONTACT + d), h, Math.sin(a) * (CONTACT + d)] };
  });
  ring.index.array.reverse();
  ring.computeVertexNormals();
  joinSeam(ring, 32, profile.length - 1);

  for (const g of [side, top, ring]) g.deleteAttribute('rough');
  for (const g of [top, ring]) g.deleteAttribute('color');
  const spots = BALLS.map(([x, z]) => [x, HEIGHT + 0.05 + 0.016 * noise(x * 2.1, 3, z * 2.1) - 0.03 * (1 - smooth(0, 0.6, Math.hypot(x, z))), z]);
  const parts = {
    dough: { geometry: side },
    glaze: { geometry: top },
    ball: { geometry: ball, at: spots.map(([x, y, z]) => [x, y + BALL_RADIUS * SIT, z]) },
  };
  if (rings) parts.ring = { geometry: ring, at: spots };
  return parts;
}
