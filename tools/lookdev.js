// Dev only, never built. /tools/lookdev.html?view=photo or ?view=site renders a model at full detail. ?model=cronut or croissant.
import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, Color, DirectionalLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, WebGLRenderer,
} from 'three';
import { croissant } from '../src/models/croissant.js';
import { cronut } from '../src/models/cronut.js';

const q = new URLSearchParams(location.search);
const site = q.get('view') === 'site';
const SIZE = 1200;
const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE);
renderer.toneMapping = q.get('tone') === 'aces' ? ACESFilmicToneMapping : NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
document.body.append(renderer.domElement);
document.body.style.background = site ? '#1a1208' : '#fff';

function panel(scene, color, strength, [x, y, z], [w, h]) {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: 2 }));
  m.position.set(x, y, z);
  m.lookAt(0, 0.6, 0);
  scene.add(m);
}
const env = new Scene();
const room = new Mesh(new BoxGeometry(20, 20, 20), new MeshBasicMaterial({ side: BackSide, color: site ? new Color('#c4a68a').multiplyScalar(Number(q.get('fill') ?? 0.1)) : new Color('#fff').multiplyScalar(0.16) }));
env.add(room);
const scene = new Scene();
const sun = new DirectionalLight(site ? '#ffe3bd' : '#fff6ea', site ? 3 : 1.5);
if (site) {
  // One soft strip that curves from behind the left shoulder round to the front, so the glaze carries a single long highlight.
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const a = ((200 - 125 * t) * Math.PI) / 180;
    const fade = Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.7;
    panel(env, '#ffe6c4', 7 * fade, [Math.cos(a) * 6.5, 5.6, Math.sin(a) * 6.5], [0.95, 1.7]);
  }
  panel(env, '#e0a35a', 8, [6, 2.6, -6], [2.2, 5]); // rim, behind right
  sun.position.set(-4, 4.2, -1.1);
} else {
  panel(env, '#ffffff', 1.1, [0, 9, -1], [8, 8]);
  panel(env, '#ffffff', 0.35, [0, -3, 0], [16, 16]); // the white table
  panel(env, '#ffffff', 7, [3, 7, 3.5], [3, 1.5]);
  panel(env, '#ffffff', 4, [-5, 4.5, 5], [1.6, 1]);
  sun.position.set(1.4, 5, 1.6);
}
const pmrem = new PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(env, 0.03).texture;
scene.environmentIntensity = Number(q.get('env') ?? 1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 2;
sun.shadow.normalBias = 0.012;
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 });
scene.add(sun);
const floor = new Mesh(new PlaneGeometry(12, 12), new ShadowMaterial({ opacity: site ? 0.5 : 0.28, color: site ? '#0b0602' : '#3a2a20' }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
const roll = q.get('model') === 'croissant';
const model = (roll ? croissant : cronut)(Number(q.get('detail') ?? 1), Number(q.get('warmth') ?? (site || roll ? 0.3 : 1)));
model.rotation.y = (Number(q.get('turn') ?? 0) * Math.PI) / 180;
if (roll && !site) sun.position.set(2.2, 5, -1.6); // the croissant's photo is lit from behind its right shoulder
scene.add(floor, model);

const camera = new PerspectiveCamera(Number(q.get('fov') ?? 21), 1, 0.1, 50);
const up = (Number(q.get('up') ?? 34) * Math.PI) / 180;
const far = Number(q.get('far') ?? 6.2);
const middle = roll ? 0.3 : 0.55;
camera.position.set(0, middle + Math.sin(up) * far, Math.cos(up) * far);
camera.lookAt(0, middle, 0);

// Soft light: many renders, each with the key moved a little and a sky light from a new direction, averaged.
const sky = new DirectionalLight(site ? '#c4a68a' : '#ffffff', site ? Number(q.get('sky') ?? 1.25) : 2.1);
sky.castShadow = true;
sky.shadow.mapSize.set(1024, 1024);
sky.shadow.normalBias = 0.012;
Object.assign(sky.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 });
scene.add(sky);
const samples = Number(q.get('samples') ?? 64);
const gl = renderer.getContext();
const sum = new Float32Array(SIZE * SIZE * 4);
const shot = new Uint8Array(SIZE * SIZE * 4);
const key = sun.position.clone();
const halton = (n, base) => {
  let f = 1;
  let r = 0;
  for (; n; n = Math.floor(n / base)) r += (f /= base) * (n % base);
  return r;
};
for (let i = 1; i <= samples; i++) {
  const [u, v] = [halton(i, 2), halton(i, 3)];
  sun.position.copy(key);
  const spread = site ? 0.5 : 1.6;
  sun.position.x += (halton(i, 5) - 0.5) * spread;
  sun.position.z += (halton(i, 7) - 0.5) * spread;
  const h = Math.sqrt(1 - u * 0.96);
  sky.position.set(Math.cos(v * Math.PI * 2) * Math.sqrt(1 - h * h) * 6, h * 6, Math.sin(v * Math.PI * 2) * Math.sqrt(1 - h * h) * 6);
  camera.setViewOffset(SIZE, SIZE, u - 0.5, v - 0.5, SIZE, SIZE);
  renderer.render(scene, camera);
  gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, shot);
  for (let k = 0; k < sum.length; k++) sum[k] += shot[k];
}
const out = document.createElement('canvas');
out.width = out.height = SIZE;
const image = new ImageData(SIZE, SIZE);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const from = ((SIZE - 1 - y) * SIZE + x) * 4;
    const to = (y * SIZE + x) * 4;
    const alpha = sum[from + 3] / samples;
    for (let c = 0; c < 3; c++) image.data[to + c] = alpha ? (sum[from + c] / samples / alpha) * 255 : 0;
    image.data[to + 3] = alpha;
  }
}
out.getContext('2d').putImageData(image, 0, 0);
renderer.domElement.replaceWith(out);
window.__app = { renderer };
window.__ready = true;
