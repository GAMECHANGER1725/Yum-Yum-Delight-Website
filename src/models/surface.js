// Shared by the pastry models: noise, and surfaces built from a grid of points.
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

const perlin = new ImprovedNoise();
export const noise = (x, y, z) => perlin.noise(x + 31.7, y + 17.3, z + 5.1);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const TAU = Math.PI * 2;

/** A surface from a grid of points. Colours and roughness travel with the vertices. */
export function grid(cols, rows, point) {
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
export function joinSeam(g, cols, rows) {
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
export function roughByVertex(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough;\nvarying float vRough;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = rough;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vRough;');
  };
  return material;
}
