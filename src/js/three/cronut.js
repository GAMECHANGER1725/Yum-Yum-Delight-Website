// Loads the light cronut built by scripts/models.mjs and gives it its materials.
import { Group, InstancedMesh, Mesh, TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { crust, glaze, milkChocolate } from './materials.js';

/** Returns the parts by name: dough, glaze, and the ball and ring with every place they go. */
export async function loadCronut(light, file = 'cronut') {
  const images = new TextureLoader();
  const [gltf, color, detail] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/models/${file}.glb`),
    images.loadAsync('/models/crust-color.avif'),
    images.loadAsync('/models/crust-detail.avif'),
  ]);
  gltf.scene.updateMatrixWorld(true);
  const parts = {};
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.name.replace(/_\d+$/, '');
    (parts[name] ??= { geometry: o.geometry, at: [] }).at.push(o.matrixWorld.clone());
  });
  const coat = glaze(light);
  const materials = { dough: crust(color, detail), glaze: coat, ring: coat, ball: milkChocolate(light) };
  for (const [name, part] of Object.entries(parts)) part.material = materials[name];
  return parts;
}

/** One mesh for a part, however many times it appears. */
export function partMesh({ geometry, material, at }) {
  const mesh = at.length > 1 ? new InstancedMesh(geometry, material, at.length) : new Mesh(geometry, material);
  if (at.length > 1) at.forEach((m, i) => mesh.setMatrixAt(i, m));
  else mesh.applyMatrix4(at[0]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export async function cronut(light) {
  const parts = await loadCronut(light);
  return new Group().add(...Object.values(parts).map(partMesh));
}
