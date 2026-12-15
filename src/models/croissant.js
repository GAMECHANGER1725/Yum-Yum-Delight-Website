// The Plain Croissant, built in code. Its outline and seams were measured from Yum_Yum_Products/Plain Croissant.png,
// allowing for the camera: the photo looks down at about 50 degrees, along a croissant turned 46 degrees.
// Units: it's 2 long, about 1 wide, and lies on y = 0. x runs left tip to right tip, z towards the viewer.
// It's one closed skin: the grid's columns follow the seams, so ridges stay crisp with few triangles.
import { BufferAttribute, Color, Mesh, MeshPhysicalMaterial, Vector3 } from 'three';
import { goldShine, warmShadows } from '../js/three/materials.js';
import { clamp, grid, noise, roughByVertex, smooth, TAU } from './surface.js';

/** Noise on the skin: `fx` sets how fine it is along the length, `fa` round the body. */
const on = (x, a, fx, fa, seed) => noise(x * fx + seed * 7.3, Math.cos(a) * fa + seed * 3.1, Math.sin(a) * fa + seed * 11.7);
/** The same at several sizes, each twice as fine and half as strong as the last. */
function layers(x, a, fx, fa, seed, count) {
  let sum = 0;
  for (let i = 0, f = 1, g = 0.5; i < count; i++, f *= 2, g /= 2) sum += g * on(x, a, fx * f, fa * f, seed + i);
  return sum;
}

// Half its width along its length. The left tip is a narrow finger; the right one is fuller.
const WIDTH = [[-1, 0.09], [-0.93, 0.118], [-0.84, 0.15], [-0.7, 0.21], [-0.5, 0.305], [-0.28, 0.405], [-0.04, 0.475], [0.1, 0.48], [0.26, 0.45], [0.44, 0.385], [0.62, 0.3], [0.78, 0.215], [0.9, 0.135], [0.96, 0.105], [1, 0.085]];
function width(x) {
  const i = clamp(WIDTH.findIndex(([at]) => at >= x), 1, WIDTH.length - 1);
  const [a, from] = WIDTH[i - 1];
  const [b, to] = WIDTH[i];
  const t = clamp((x - a) / (b - a));
  const [before, after] = [WIDTH[Math.max(0, i - 2)], WIDTH[Math.min(WIDTH.length - 1, i + 1)]];
  const [m0, m1] = [((to - before[1]) / (b - before[0])) * (b - a), ((after[1] - from) / (after[0] - a)) * (b - a)];
  const curve = (2 * t ** 3 - 3 * t * t + 1) * from + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * to + (t ** 3 - t * t) * m1;
  return curve * Math.sqrt(1 - clamp((Math.abs(x) - 0.89) / 0.11) ** 2); // the tips close to a small, rounded point
}

// Where one turn of dough ends and the next shows: at the back, facing the camera, and at the front. Then its pale edge's width.
const SEAMS = [
  [-0.82, -0.76, -0.7, 0.025], [-0.56, -0.54, -0.47, 0.035], [-0.22, -0.22, -0.2, 0.05],
  [0.17, 0.11, -0.02, 0.05], [0.55, 0.43, 0.24, 0.05], [0.83, 0.73, 0.55, 0.04],
].map(([back, mid, front, pale]) => ({ mid, lean: (front - back) / 2, bow: (front + back) / 2 - mid, pale }));
const TURNS = SEAMS.length + 1;
const MIDDLE = 3; // the widest turn is the last one rolled, so it lies over its neighbours
const FACING = 0.7;
function seam(k, a) {
  if (k < 0) return -1;
  if (k >= SEAMS.length) return 1;
  const { mid, lean, bow } = SEAMS[k];
  return mid + lean * Math.sin(a - FACING) + bow * (1 - Math.cos(a - FACING)) + 0.016 * on(0, a, 1, 1.3, k + 2) + 0.006 * on(0, a, 1, 5, k + 12);
}
const TONE = [0.7, 0.35, 0.2, 1, 0.15, 0.45, 0.6]; // no two turns bake the same

/** The skin on one turn: `s` runs left to right across it, `a` round the body (0 is the top, positive is the front). */
function skin(turn, s, a, detail) {
  const [x0, x1] = [seam(turn - 1, a), seam(turn, a)];
  const x = x0 + (x1 - x0) * s;
  const left = turn < MIDDLE;
  const under = turn !== MIDDLE;
  const last = turn === 0 || turn === TURNS - 1;
  const fromLip = under ? (left ? x1 - x : x - x0) : 1;
  const toEdge = last ? 1 : under ? (left ? x - x0 : x1 - x) : Math.min(x - x0, x1 - x);
  const size = width(x);
  const small = smooth(0, 0.2, size);

  // The pale cut edge of the turn above: wide in some places, almost gone in others.
  const strip = under ? SEAMS[left ? turn : turn - 1].pale * (1 + 0.3 * Math.cos(a + 0.6)) * (1 + 1.5 * on(0, a, 1, 1.1, turn + 22)) : 0.01;
  const ragged = fromLip + 0.018 * on(x, a, 9, 3.5, 30) + 0.008 * on(x, a, 30, 12, 31);
  const pale = under ? (1 - smooth(strip * 0.6, strip * 1.35 + 0.01, ragged)) * smooth(-0.3, 0.1, on(0, a, 1, 1.6, turn + 40) + 0.12) : 0;

  // From the side: a turn rises out of its neighbour's shadow, swells, and ends in a rounded lip.
  const rise = under ? 0.35 * smooth(0, 0.03, fromLip) + 0.65 * smooth(strip * 0.5, strip + 0.1, fromLip) : 1;
  const lip = Math.sqrt(1 - (1 - clamp(toEdge / 0.045)) ** 2);
  const swell = (0.03 + 0.075 * size) * 0.85 * (rise * lip - 0.45) * small + 0.14 * size * layers(x, a, 1.7, 0.8, 50, 2);
  if (!detail) return { x, size, out: swell };

  // The baked skin: a smooth, glazed surface with low blisters, and fine wrinkles that run round the body the way the dough was stretched.
  const girth = clamp(size / 0.3, 0.08, 1); // the pattern stays the same size where the body gets thin, instead of fanning out
  const wrinkle = layers(x, a, 11, 2.2 * girth, turn + 60, 4);
  const blister = layers(x, a, 9, 4.5 * girth, turn + 70, 3);
  const bubbles = smooth(0.05, 0.4, blister) * smooth(-0.15, 0.2, on(x, a, 3.5, 1.8 * girth, 72));
  const pimples = layers(x, a, 24, 11 * girth, 80, 2) * smooth(-0.2, 0.25, on(x, a, 4, 2 * girth, 81));
  const fibre = on(x, a, 60, 4 * girth, 84);
  const speck = layers(x, a, 40, 18 * girth, 118, 3);
  const calm = 0.35 + 0.65 * small; // the tips are too small for the larger patches
  // The layers, end on: thin lines in short, broken pieces.
  const along = fromLip * 120 + 0.9 * on(x, a, 3, 1.4 * girth, turn + 90);
  const sheets = clamp(1.3 * noise(along, a * 5, turn + 91) + 1.1 * noise(along * 1.7, a * 11, turn + 92), -1, 1);
  const flake = smooth(0.34, 0.42, on(x, a, 15, 8 * girth, 95) + 0.6 * on(x, a, 44, 22 * girth, 97)) * smooth(0.02, 0.3, on(x, a, 3, 1.5 * girth, 96)) * (1 - smooth(0.03, 0.2, Math.min(fromLip, toEdge)));
  const crown = 1 - pale;
  const relief = crown * (0.009 * wrinkle + 0.011 * bubbles + 0.015 * pimples + 0.004 * speck) + pale * 0.0016 * sheets + 0.003 * flake;

  // Darkest on the crowns, where it bakes hardest, and golden near the seams and low on the front.
  const high = smooth(-0.55, 0.6, Math.cos(a - 0.15));
  const mottle = layers(x, a, 3.2, 1.5 * girth, turn + 100, 3);
  const streak = layers(x, a, 22, 2.2 * girth, turn + 105, 3);
  const inner = smooth(0.0, 0.11, Math.min(under ? fromLip - strip : 1, toEdge + 0.06));
  const shade = 0.82 - 0.46 * inner * (0.35 + 0.65 * high) - 0.22 * TONE[turn] - calm * (0.6 * mottle + 0.22 * streak) - 0.14 * speck + 0.2 * (wrinkle - bubbles * 0.4) - 0.3 * pimples + 0.05 * fibre;
  return {
    x,
    size,
    out: swell + relief * calm,
    shade: clamp(shade),
    pale: pale * (0.84 + 0.16 * sheets),
    cream: pale * smooth(-0.15, 0.3, on(x, a, 6, 2.2 * girth, 110)) * (0.7 + 0.3 * sheets),
    flake,
    valley: under ? 1 - smooth(0.002, 0.02, fromLip + 0.004 * on(x, a, 12, 6 * girth, 112)) : 0,
    below: smooth(-0.2, -0.8, Math.cos(a)),
    tip: smooth(0.8, 1, Math.abs(x)),
    rough: clamp(0.36 - 0.1 * crown * bubbles + 0.12 * smooth(-0.1, 0.4, on(x, a, 10, 5 * girth, 115)) + 0.2 * pale, 0.28, 0.75),
  };
}

const CRUST = [[0, '#6b1f02'], [0.22, '#8f3502'], [0.45, '#b35103'], [0.68, '#cd6c05'], [0.86, '#df860b'], [1, '#ec9f24']].map(([at, hex]) => [at, new Color(hex)]);
const [PALE, CREAM, DEEP, BELOW, FLAKE] = ['#e89c30', '#fad08c', '#642003', '#7a3a10', '#e39a38'].map((hex) => new Color(hex));
function tint(s, target) {
  const i = Math.max(1, CRUST.findIndex(([at]) => at >= s.shade));
  const [a, from] = CRUST[i - 1];
  const [b, to] = CRUST[i];
  return target.copy(from).lerp(to, (s.shade - a) / (b - a)).lerp(DEEP, 0.55 * s.tip).lerp(PALE, 0.85 * s.pale).lerp(CREAM, 0.75 * s.cream)
    .lerp(FLAKE, 0.4 * s.flake).lerp(DEEP, 0.75 * s.valley).lerp(BELOW, 0.7 * s.below);
}

const TALL = 0.82; // a little flatter than it is wide
/** Places a point of the skin in space, with its underside flattened by the tray. */
function place(a, { x, size, out }) {
  const r = Math.max(0, size + out);
  const bend = 0.15 * x * x + (x < 0 ? 0.1 * x ** 6 : 0.04 * x ** 8); // a crescent, with the left tip curling in more
  const y = size * TALL * 0.78 + r * TALL * Math.cos(a) + 0.03 * x ** 6;
  const floor = 0.03;
  return [x, y > floor ? y : floor * Math.exp((y - floor) / 0.25), bend + r * Math.sin(a) - 0.06];
}

/** Evenly spread angles, packed closer on the top than underneath. `t` runs 0 to 1. */
const angle = (t) => Math.PI * (0.7 * (t * 2 - 1) + 0.3 * (t * 2 - 1) ** 3);

/** The columns from tip to tip: each is a turn and a place across it. Every turn has the same ones, closer together at its edges. */
function columns(perTurn) {
  const list = [[0, 0]];
  for (let turn = 0; turn < TURNS; turn++) {
    for (let i = 1; i <= perTurn; i++) {
      const t = i / perTurn;
      // The outermost turns put more of theirs near the tip, so it comes out round.
      list.push([turn, turn === 0 ? 1 - (1 - t * t) ** 0.8 : turn === TURNS - 1 ? (1 - (1 - t) ** 2) ** 0.8 : 0.65 * t + 0.35 * smooth(0, 1, t)]);
    }
  }
  return list;
}

/** Full detail, for look-dev and for baking the maps. */
export function croissant(detail = 1, warmth = 0.3) {
  const across = columns(Math.round(170 * detail));
  const g = grid(Math.round(760 * detail), across.length - 1, (turn, v, c) => {
    const [k, s] = across[Math.round(v * (across.length - 1))];
    const a = -angle(turn / TAU); // this way round, the skin faces out
    const point = skin(k, s, a, true);
    tint(point, c);
    return { at: place(a, point), rough: point.rough };
  });
  const mesh = new Mesh(g, goldShine(warmShadows(roughByVertex(new MeshPhysicalMaterial({ vertexColors: true, clearcoat: 0.1, clearcoatRoughness: 0.3 })), warmth)));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A point of the skin from the maps' own coordinates: `u` from tip to tip, `t` round the body. */
function at(u, t, detail) {
  const turn = Math.min(TURNS - 1, Math.floor(u * TURNS));
  const a = -angle(t);
  const point = skin(turn, u * TURNS - turn, a, detail);
  return { place: place(a, point), point };
}

/** The shape alone, for live scenes. Its crust comes from the baked maps. */
export function lightCroissant(around, perTurn) {
  const uv = columns(perTurn).map(([turn, s]) => (turn + s) / TURNS);
  const g = grid(around, uv.length - 1, (turn, v) => ({ at: at(uv[Math.round(v * (uv.length - 1))], turn / TAU).place }));
  g.deleteAttribute('color');
  g.deleteAttribute('rough');
  const maps = new Float32Array(g.attributes.position.count * 2);
  // Normals come from the exact surface, not from the few triangles that stand for it.
  const [here, along, round, normal] = Array.from({ length: 4 }, () => new Vector3());
  for (let r = 0, k = 0; r < uv.length; r++) {
    for (let i = 0; i <= around; i++, k++) {
      maps.set([uv[r], i / around], k * 2);
      const u = clamp(uv[r], 0.002, 0.996);
      const t = (i % around) / around;
      here.fromArray(at(u, t).place);
      along.fromArray(at(u + 0.002, t).place).sub(here);
      round.fromArray(at(u, (t + 0.004) % 1).place).sub(here);
      normal.crossVectors(along, round).normalize();
      g.attributes.normal.setXYZ(k, normal.x, normal.y, normal.z);
    }
  }
  g.setAttribute('uv', new BufferAttribute(maps, 2));
  return g;
}

/** One pixel of the maps: where the detailed skin is, where the plain shape is, and the crust's colour and roughness. */
export function texel(u, t, color) {
  const { place: full, point } = at(u, t, true);
  tint(point, color);
  return { full, base: at(u, t).place, rough: point.rough };
}
