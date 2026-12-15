import { contactShadow } from '../src/js/three/live.js';
import { cronut } from '../src/js/three/cronut.js';

export default async function build({ scene, light }) {
  const pastry = await cronut(light);
  scene.add(pastry);
  if (light) scene.add(contactShadow(1.2));
  return {
    fit: { width: 2.5, height: 2.5, target: [0, 0.5, 0] },
    pose: (p) => {
      pastry.rotation.y = p * Math.PI;
    },
  };
}
