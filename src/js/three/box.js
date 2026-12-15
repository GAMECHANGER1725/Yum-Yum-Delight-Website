// Pack the box, on /wholesale: a flat sheet folds up into a box, six cronuts land in it, it closes and tape runs across.
// Everything is a pure function of scroll progress, so scrolling back plays it backwards.
import { BoxGeometry, BufferAttribute, Color, DirectionalLight, Group, InstancedMesh, Matrix4, MathUtils, MeshStandardMaterial, Vector3 } from 'three';
import { loadCronut } from './cronut.js';
import { contactShadow } from './live.js';

// Sizes are in cronut radiuses. The whole box is then scaled down to suit the stage's lights.
const SCALE = 0.28;
const LENGTH = 6.7;
const DEPTH = 4.5;
const HEIGHT = 1.62;
const CARD = 0.06;
const DROP = 12; // high enough that each cronut starts above the canvas
const SHORT_FLAP = 1.7;
const PARCHMENT = new Color('#f5f0e8');
// Greyer than they look on screen: the warm light adds the rest. Brand wants the inside to show as about #D2AC80 and the tape as #B8823F.
const INSIDE = new Color('#b7ada0');
const GOLD = new Color('#9e8456');
const CREASE = new Color('#c9bda8');

const { clamp, degToRad, lerp, smoothstep } = MathUtils;
/** 0 to 1 as p goes from a to b, easing at both ends. */
const part = (p, a, b) => smoothstep(p, a, b);
/** A fall that ends in one small settle. */
const land = (t) => (t < 0.72 ? 1 - (t / 0.72) ** 2 : 0.035 * Math.sin(((t - 0.72) / 0.28) * Math.PI));

// `open` is how each flap hangs while the box is open. The front one drops, so it doesn't hide the cronuts.
const SIDES = [
  { out: new Vector3(1, 0, 0), reach: LENGTH / 2, span: DEPTH, flap: SHORT_FLAP, open: 32, up: [0.02, 0.2], shut: [0.67, 0.78] },
  { out: new Vector3(-1, 0, 0), reach: LENGTH / 2, span: DEPTH, flap: SHORT_FLAP, open: 32, up: [0.05, 0.23], shut: [0.69, 0.8] },
  { out: new Vector3(0, 0, -1), reach: DEPTH / 2, span: LENGTH, flap: DEPTH / 2, open: 58, up: [0.08, 0.26], shut: [0.73, 0.86] },
  { out: new Vector3(0, 0, 1), reach: DEPTH / 2, span: LENGTH, flap: DEPTH / 2, open: -38, up: [0.1, 0.28], shut: [0.75, 0.86] },
];
const SPOTS = [[-1, -1], [1, -1], [0, -1], [-1, 1], [0, 1], [1, 1]].map(([x, z]) => [x * 2.16, z * 1.08]);

export default async function build({ scene, light }) {
  const parts = await loadCronut(light, 'cronut-small');
  const root = new Group();
  root.scale.setScalar(SCALE);
  scene.add(root);

  // Base, four walls, four flaps, three strips of tape and eight creases: one cube, drawn 20 times. Its upper face is the inside of the card.
  const cube = new BoxGeometry(1, 1, 1);
  const face = new Float32Array(24 * 3);
  const white = new Color(1, 1, 1);
  const tint = new Color(INSIDE.r / PARCHMENT.r, INSIDE.g / PARCHMENT.g, INSIDE.b / PARCHMENT.b);
  for (let i = 0; i < 24; i++) (cube.attributes.normal.getY(i) > 0.5 ? tint : white).toArray(face, i * 3);
  cube.setAttribute('color', new BufferAttribute(face, 3));
  const card = new InstancedMesh(cube, new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 20);
  for (let i = 0; i < 20; i++) card.setColorAt(i, i < 9 ? PARCHMENT : i < 12 ? GOLD : CREASE);

  const many = (part_) => new InstancedMesh(part_.geometry, part_.material, SPOTS.length * part_.at.length);
  const pastries = Object.values(parts).map((p) => ({ mesh: many(p), at: p.at }));
  // No two are baked quite the same.
  const shade = new Color();
  const baked = pastries.find(({ mesh }) => mesh.geometry === parts.dough.geometry).mesh;
  [1, 0.9, 0.96, 0.86, 1.02, 0.93].forEach((v, i) => baked.setColorAt(i, shade.setRGB(v, v * (0.94 + 0.06 * v), v * (0.86 + 0.14 * v))));

  for (const mesh of [card, ...pastries.map((p) => p.mesh)]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false; // its parts move, so a saved outline would be wrong
    root.add(mesh);
  }
  // The key light comes from behind, so the card's front needs a little help to be the bright thing on the page.
  const fill = new DirectionalLight('#fff0dc', 1.1);
  fill.position.set(1.5, 1.6, 5);
  scene.add(fill);
  const ground = light && contactShadow(1);
  if (ground) root.add(ground);

  const m = new Matrix4();
  const own = new Matrix4();
  const along = new Vector3();
  const inner = new Vector3();
  const across = new Vector3();
  const hinge = new Vector3();
  const up = new Vector3(0, 1, 0);
  /** Puts a flat panel of the given length on the hinge, at an angle: 0 lies flat pointing out, 90 stands up, 180 points back in. */
  const panel = (i, side, degrees, length, inset = 0) => {
    const a = degToRad(degrees);
    along.copy(side.out).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
    inner.copy(side.out).multiplyScalar(-Math.sin(a)).addScaledVector(up, Math.cos(a));
    across.crossVectors(along, inner);
    m.makeBasis(along, inner, across).setPosition(hinge.x + (along.x * length) / 2, hinge.y + (along.y * length) / 2, hinge.z + (along.z * length) / 2);
    card.setMatrixAt(i, m.multiply(own.makeScale(length, CARD, side.span - inset)));
    // The crease along its hinge, just proud of the inside face.
    m.makeBasis(along, inner, across).setPosition(hinge.x + along.x * 0.035 + inner.x * CARD * 0.52, hinge.y + along.y * 0.035 + inner.y * CARD * 0.52, hinge.z + along.z * 0.035 + inner.z * CARD * 0.52);
    card.setMatrixAt(11 + i, m.multiply(own.makeScale(0.07, 0.004, side.span - inset)));
    hinge.addScaledVector(along, length);
  };
  const strip = (i, x, y, w, h) => card.setMatrixAt(i, m.makeScale(w || 1e-4, -(h || 1e-4), w && h ? -0.62 : 1e-4).setPosition(x, y, 0)); // turned over, so the plain side shows

  const pose = (p) => {
    card.setMatrixAt(0, m.makeScale(LENGTH, CARD, DEPTH).setPosition(0, CARD / 2, 0));
    SIDES.forEach((side, i) => {
      hinge.copy(side.out).multiplyScalar(side.reach).setY(CARD / 2);
      const folded = part(p, ...side.up);
      panel(1 + i, side, 90 * folded, HEIGHT);
      // The long pair of flaps closes over the short pair.
      hinge.y += i < 2 ? -CARD : 0;
      panel(5 + i, side, lerp(side.open * folded, 180, part(p, ...side.shut)), side.flap, 0.08);
    });

    SPOTS.forEach(([x, z], i) => {
      const t = clamp((p - 0.3 - i * 0.036) / 0.14, 0, 1);
      own.makeRotationY(i * 2.4 + 0.4).scale(across.setScalar(t > 0 ? 1 : 1e-4)).setPosition(x, CARD + land(t) * DROP, z);
      for (const { mesh, at } of pastries) at.forEach((spot, k) => mesh.setMatrixAt(i * at.length + k, m.multiplyMatrices(own, spot)));
    });

    // Tape: down one end, across the top, down the other end.
    const top = HEIGHT + CARD * 1.6;
    const drop = 0.62;
    const run = part(p, 0.89, 0.98) * (LENGTH + drop * 2);
    const first = clamp(run, 0, drop);
    const middle = clamp(run - drop, 0, LENGTH);
    const final = clamp(run - drop - LENGTH, 0, drop);
    const end = LENGTH / 2 + CARD * 0.7;
    strip(9, -end, top - drop + first / 2, 0.02, first);
    strip(10, -LENGTH / 2 + middle / 2, top, middle, 0.02);
    strip(11, end, top - final / 2, 0.02, final);

    card.instanceMatrix.needsUpdate = true;
    for (const { mesh } of pastries) mesh.instanceMatrix.needsUpdate = true;
    root.rotation.y = degToRad(lerp(-36, -27, p));
    if (ground) ground.scale.set(LENGTH * 0.72, 1, DEPTH * 0.8);
  };

  return {
    pose,
    cronut: SCALE,
    // The flat sheet is much bigger than the box, so the camera moves in as it folds.
    fit: (_, p) => {
      const near = part(p, 0.08, 0.3);
      const shut = part(p, 0.82, 0.94); // not before the front flap is past upright, or its corner leaves the picture
      return {
        width: lerp(lerp(4.4, 3.35, near), 2.7, shut),
        height: lerp(lerp(2.7, 2.45, near), 1.9, shut),
        target: [0, lerp(lerp(0, 0.4, near), 0.24, shut), 0],
        up: lerp(40, 33, near),
      };
    },
  };
}
