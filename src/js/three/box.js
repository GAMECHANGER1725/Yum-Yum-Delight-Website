// Pack the box, on /wholesale: a flat sheet folds up into a box, six croissants land in it, it closes and tape runs across.
// Everything is a pure function of scroll progress, so scrolling back plays it backwards.
import { BoxGeometry, BufferAttribute, Color, DirectionalLight, Group, InstancedMesh, Matrix4, MathUtils, MeshStandardMaterial, Vector3 } from 'three';
import { loadCroissant, mirrored } from './croissant.js';
import { contactShadow } from './live.js';

// A croissant is 2 long. The whole box is then scaled down to suit the stage's lights.
const SCALE = 0.42;
const LENGTH = 4.3;
const DEPTH = 3.2;
const HEIGHT = 0.88;
const CARD = 0.042;
const DROP = 8.4; // high enough that each croissant starts above the canvas
const SHORT_FLAP = 1.3;
const TAPE = 0.43; // its width, and how far it runs down each end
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

// `open` is how each flap hangs while the box is open. The front one drops, so it doesn't hide the croissants: its edge rests on the table.
const SIDES = [
  { out: new Vector3(1, 0, 0), reach: LENGTH / 2, span: DEPTH, flap: SHORT_FLAP, open: 32, up: [0.02, 0.2], shut: [0.67, 0.78] },
  { out: new Vector3(-1, 0, 0), reach: LENGTH / 2, span: DEPTH, flap: SHORT_FLAP, open: 32, up: [0.05, 0.23], shut: [0.69, 0.8] },
  { out: new Vector3(0, 0, -1), reach: DEPTH / 2, span: LENGTH, flap: DEPTH / 2, open: 64, up: [0.08, 0.26], shut: [0.73, 0.86] },
  { out: new Vector3(0, 0, 1), reach: DEPTH / 2, span: LENGTH, flap: DEPTH / 2, open: -32, up: [0.1, 0.28], shut: [0.75, 0.86] },
];
// Side by side, lying across the view: two wide and three deep, filled from the back. Then each one's turn, and how dark it's baked.
const SPOTS = [[-1, -1, -9, 1], [1, -1, 6, 0.9], [-1, 0, -4, 0.94], [1, 0, 10, 1.02], [-1, 1, -11, 0.88], [1, 1, 5, 0.96]]
  .map(([x, z, turn, shade]) => ({ x: x * 1.04, z: z * 0.97 - 0.05, turn: degToRad(turn), shade }));

export default async function build({ scene, light, pause }) {
  const { geometry, material } = await loadCroissant(light, { pause });
  const root = new Group();
  root.scale.setScalar(SCALE);
  scene.add(root);

  // Base, four walls, four flaps, three strips of tape and eight creases: one cube, drawn 20 times. Its upper face is the inside of the card.
  const cube = new BoxGeometry(1, 1, 1);
  const face = new Float32Array(24 * 3);
  const white = new Color(1, 1, 1);
  const tint = new Color(INSIDE.r / PARCHMENT.r, INSIDE.g / PARCHMENT.g, INSIDE.b / PARCHMENT.b);
  const { normal } = cube.attributes;
  for (let i = 0; i < 24; i++) {
    (normal.getY(i) > 0.5 ? tint : white).toArray(face, i * 3);
    // A panel's end at its hinge is lit like its outside. Left dark, it shows as a dotted line along the lid's front edge as it closes.
    if (normal.getX(i) < -0.5) normal.setXYZ(i, 0, -1, 0);
  }
  cube.setAttribute('color', new BufferAttribute(face, 3));
  const card = new InstancedMesh(cube, new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 20);
  for (let i = 0; i < 20; i++) card.setColorAt(i, i < 9 ? PARCHMENT : i < 12 ? GOLD : CREASE);

  // The left column curls one way and the right one the other, and no two are baked quite the same.
  const pastries = [geometry, mirrored(geometry)].map((g) => new InstancedMesh(g, material, SPOTS.length / 2));
  const shade = new Color();
  SPOTS.forEach(({ shade: v }, i) => pastries[i % 2].setColorAt(i >> 1, shade.setRGB(v, v * (0.94 + 0.06 * v), v * (0.86 + 0.14 * v))));

  for (const mesh of [card, ...pastries]) {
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
  // Phones have no shadow map, so each croissant gets its own soft dark patch on the bottom of the box.
  const patch = light && contactShadow(1);
  const patches = patch && new InstancedMesh(patch.geometry, patch.material, SPOTS.length);
  if (patches) {
    patch.geometry.attributes.color.setW(0, 0.6); // softer in the middle than the box's own, which nobody sees
    patches.frustumCulled = false;
    root.add(patches);
  }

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
    m.makeBasis(along, inner, across).setPosition(hinge.x + (along.x * 0.58 + inner.x * 0.52) * CARD, hinge.y + (along.y * 0.58 + inner.y * 0.52) * CARD, hinge.z + (along.z * 0.58 + inner.z * 0.52) * CARD);
    card.setMatrixAt(11 + i, m.multiply(own.makeScale(CARD * 1.17, CARD * 0.07, side.span - inset)));
    hinge.addScaledVector(along, length);
  };
  const strip = (i, x, y, w, h) => card.setMatrixAt(i, m.makeScale(w || 1e-4, -(h || 1e-4), w && h ? -TAPE : 1e-4).setPosition(x, y, 0)); // turned over, so the plain side shows

  const pose = (p) => {
    card.setMatrixAt(0, m.makeScale(LENGTH, CARD, DEPTH).setPosition(0, CARD / 2, 0));
    SIDES.forEach((side, i) => {
      hinge.copy(side.out).multiplyScalar(side.reach).setY(CARD / 2);
      const folded = part(p, ...side.up);
      panel(1 + i, side, 90 * folded, HEIGHT);
      // The long pair of flaps closes over the short pair.
      hinge.y += i < 2 ? -CARD : 0;
      panel(5 + i, side, lerp(side.open * folded, 180, part(p, ...side.shut)), side.flap, CARD * 1.3);
    });

    SPOTS.forEach(({ x, z, turn }, i) => {
      const t = clamp((p - 0.3 - i * 0.036) / 0.14, 0, 1);
      const above = land(t) * DROP;
      pastries[i % 2].setMatrixAt(i >> 1, m.makeRotationY(turn).scale(across.setScalar(t > 0 ? 1 : 1e-4)).setPosition(x, CARD + above, z));
      if (!patches) return;
      const near = Math.max(1e-4, part(t, 0.715, 0.76) * (1 - above / 1.5)); // opens out as the croissant lands, which hides its dark middle
      patches.setMatrixAt(i, m.makeRotationY(turn).scale(across.set(1.08 * near, 1, 0.66 * near)).setPosition(x, CARD + 0.004, z));
    });

    // Tape: down one end, across the top, down the other end.
    const top = HEIGHT + CARD * 1.6;
    const run = part(p, 0.89, 0.98) * (LENGTH + TAPE * 2);
    const first = clamp(run, 0, TAPE);
    const middle = clamp(run - TAPE, 0, LENGTH);
    const final = clamp(run - TAPE - LENGTH, 0, TAPE);
    const end = LENGTH / 2 + CARD * 0.7;
    strip(9, -end, top - TAPE + first / 2, CARD / 3, first);
    strip(10, -LENGTH / 2 + middle / 2, top, middle, CARD / 3);
    strip(11, end, top - final / 2, CARD / 3, final);

    card.instanceMatrix.needsUpdate = true;
    for (const mesh of [...pastries, patches]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    root.rotation.y = degToRad(lerp(-29, -23, p));
    if (ground) ground.scale.set(LENGTH * 0.72, 1, DEPTH * 0.8);
  };

  return {
    pose,
    pastry: SCALE,
    // The flat sheet is much bigger than the box, so the camera moves in as it folds.
    fit: (_, p) => {
      const near = part(p, 0.08, 0.3);
      const shut = part(p, 0.82, 0.94); // not before the front flap is past upright, or its corner leaves the picture
      return {
        width: lerp(lerp(4.4, 3.4, near), 2.7, shut),
        height: lerp(lerp(3.34, 3.28, near), 2, shut),
        target: [0, lerp(lerp(0.15, 0.19, near), 0.18, shut), 0],
        up: lerp(lerp(42, 41, near), 36, shut),
      };
    },
  };
}
