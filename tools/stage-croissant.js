import { Mesh } from 'three';
import { contactShadow } from '../src/js/three/live.js';
import { loadCroissant, mirrored } from '../src/js/three/croissant.js';

// ?size=small shows the light version, ?six a group of them, ?turn the angle in degrees.
export default async function build({ scene, light, query }) {
  const six = query.has('six');
  const start = performance.now();
  const { geometry, material } = await loadCroissant(light, { near: !six && query.get('size') !== 'small' });
  window.__built = performance.now() - start;
  const other = mirrored(geometry);
  const all = Array.from({ length: six ? 6 : 1 }, (_, i) => {
    const pastry = new Mesh(i % 2 ? other : geometry, material);
    if (six) pastry.position.set((i % 2) * 2.3 - 1.15, 0, (i >> 1) * 1.25 - 1.25);
    pastry.castShadow = pastry.receiveShadow = true;
    scene.add(pastry);
    return pastry;
  });
  if (light) scene.add(contactShadow(1.2));
  return {
    fit: { width: six ? 5 : 2.3, height: six ? 4 : 2, target: [0, 0.3, 0], up: 42 },
    pose: (p) => all.forEach((pastry, i) => {
      pastry.rotation.y = ((Number(query.get('turn') ?? -30) * (i % 2 ? -0.7 : 1) + (six ? i * 4 : 0) + p * 180) * Math.PI) / 180;
    }),
  };
}
