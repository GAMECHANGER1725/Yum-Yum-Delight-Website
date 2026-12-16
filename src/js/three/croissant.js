// The live croissant: its shape is worked out in the browser, and its crust comes from two maps baked by scripts/models.mjs.
import { BufferAttribute, TextureLoader } from 'three';
import { lightCroissant } from '../../models/croissant.js';
import { croissantCrust } from './materials.js';

/** 2,940 triangles, for small croissants and phones. `near` has 9,800, for one shown up to about 500 px wide. */
export async function loadCroissant(light, { near = false, pause } = {}) {
  const images = new TextureLoader();
  const [color, detail] = await Promise.all(['color', 'detail'].map((map) => images.loadAsync(`/models/croissant-${map}.avif`)));
  await pause(); // working out the shape takes a moment, so it waits for a break in the scrolling
  return { geometry: near ? lightCroissant(70, 10) : lightCroissant(42, 5), material: croissantCrust(color, detail, light) };
}

/** The same croissant curling the other way, so a group doesn't look copied. (Flipping it with a negative scale would turn it inside out.) */
export function mirrored(geometry) {
  const g = geometry.clone();
  for (const name of ['position', 'normal']) {
    const { array } = g.attributes[name];
    for (let i = 0; i < array.length; i += 3) array[i] *= -1;
  }
  g.setIndex(new BufferAttribute(g.index.array.slice().reverse(), 1));
  return g;
}
