// Runs one live scene: renderer, the site's light, framing, and drawing only when something has changed.
import {
  BackSide, BoxGeometry, BufferAttribute, CircleGeometry, Color, DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, WebGLRenderer,
} from 'three';

/** Brand rule: no pastry is ever drawn wider than about 500 px. Up close the illustrated crust stops looking like food. */
const MAX_PASTRY_PX = 480;
const PASTRY_WIDTH = 2.05;

/** The room the pastry reflects: a warm strip curving from behind the left shoulder to the front, and a gold rim behind right. */
function room() {
  const scene = new Scene();
  const panel = (color, strength, [x, y, z], [w, h]) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: 2 }));
    m.position.set(x, y, z);
    m.lookAt(0, 0.6, 0);
    scene.add(m);
  };
  scene.add(new Mesh(new BoxGeometry(20, 20, 20), new MeshBasicMaterial({ side: BackSide, color: new Color('#c4a68a').multiplyScalar(0.1) })));
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const a = ((200 - 125 * t) * Math.PI) / 180;
    panel('#ffe6c4', 7 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.7, [Math.cos(a) * 6.5, 5.6, Math.sin(a) * 6.5], [0.95, 1.7]);
  }
  panel('#e0a35a', 8, [6, 2.6, -6], [2.2, 5]);
  return scene;
}

function free(scene) {
  scene.traverse((o) => {
    o.geometry?.dispose();
    for (const material of [o.material ?? []].flat()) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
    o.dispose?.();
  });
}

/** Phones get a soft dark patch under the object instead of a shadow map. Keep it inside the picture, or its edge shows as a line. */
export function contactShadow(radius) {
  const g = new CircleGeometry(radius, 40);
  const color = new Float32Array(g.attributes.position.count * 4);
  for (let i = 0; i < color.length; i += 4) color.set([0.002, 0.001, 0.0003, i === 0 ? 0.85 : 0], i);
  g.setAttribute('color', new BufferAttribute(color, 4));
  const m = new Mesh(g.rotateX(-Math.PI / 2), new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  m.position.y = 0.002;
  return m;
}

/**
 * A scene's module exports a function that gets { scene, light, request, pause } and returns the following.
 * (Await pause() before any heavy step: see calm() in stage.js.)
 *   fit      { width, height, target: [x, y, z], up: degrees, fov }: what must stay in the picture. Can be a function of
 *            the canvas's width / height and the scroll progress
 *   pastry   the scale of its largest pastry, for the size limit (1 if left out, 0 if it has none)
 *   pose(p)  for scroll scenes, a pure function of progress from 0 to 1
 *   update(seconds)  for everything else. Return true while something is still moving
 */
export async function mount({ el, view, canvas, gl, build, pause, query, light, fail, progress, from }) {
  await pause();
  const renderer = new WebGLRenderer({ canvas, context: gl });
  renderer.debug.onShaderError = () => fail('a shader did not compile');
  renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1.5 : 2));
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  await pause();
  const pmrem = new PMREMGenerator(renderer);
  const reflected = room();
  const environment = pmrem.fromScene(reflected, 0.03);
  scene.environment = environment.texture;
  pmrem.dispose();
  free(reflected);
  await pause();

  const sun = new DirectionalLight('#ffe3bd', 3);
  sun.position.set(-4, 4.2, -1.1);
  scene.add(sun, new HemisphereLight('#c4a68a', '#4a2c14', 1.1));
  if (!light) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    sun.castShadow = true;
    sun.shadow.mapSize.set(768, 768); // 1024 takes the stage over its 16 MB of texture memory
    sun.shadow.radius = 2.2;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 12 });
    const shade = new ShadowMaterial({ opacity: 0.5, color: '#0b0602' });
    // Fades out with distance, so a long shadow never ends in a straight line at the edge of the canvas.
    shade.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vFloor;\nvoid main() {\nvFloor = position.xz;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec2 vFloor;\nvoid main() {')
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= 1.0 - smoothstep(0.85, 1.3, length(vFloor));\n#include <tonemapping_fragment>');
    };
    const floor = new Mesh(new PlaneGeometry(12, 12).rotateX(-Math.PI / 2), shade);
    floor.receiveShadow = true;
    scene.add(floor);
  }

  let frame = 0;
  let last = 0;
  let visible = false;
  let disposed = false;
  let set; // what the scene's module returned
  let shown = 0;
  let wanted = 0;

  const draw = () => renderer.render(scene, camera);
  const tick = (now) => {
    frame = 0;
    const seconds = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    let moving = set.update?.(seconds) ?? false;
    if (shown !== wanted) {
      shown = MathUtils.damp(shown, wanted, 9, seconds);
      if (Math.abs(shown - wanted) < 0.0005) shown = wanted;
      else moving = true;
      pose(shown);
    }
    draw();
    last = moving ? now : 0;
    if (moving) request();
  };
  const request = () => {
    if (!frame && visible && !disposed && !document.hidden) frame = requestAnimationFrame(tick);
  };

  const scrolled = () => {
    if (!progress) return;
    wanted = progress();
    if (wanted !== shown) request();
  };

  const aim = () => {
    const width = view.clientWidth;
    const height = view.clientHeight;
    const fit = typeof set.fit === 'function' ? set.fit(width / height, shown) : set.fit;
    camera.fov = fit.fov ?? 21;
    camera.aspect = width / height;
    const slope = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(fit.height / slope, fit.width / (slope * camera.aspect), ((set.pastry ?? 1) * PASTRY_WIDTH * height) / (slope * MAX_PASTRY_PX));
    const up = MathUtils.degToRad(fit.up ?? 34);
    camera.position.set(fit.target[0], fit.target[1] + Math.sin(up) * distance, fit.target[2] + Math.cos(up) * distance);
    camera.near = distance / 10;
    camera.far = distance * 4;
    camera.lookAt(...fit.target);
    // A canvas may be taller than its stage box, so things can enter from above. What's inside the box stays put.
    camera.setViewOffset(width, height, canvas.offsetLeft, canvas.offsetTop, canvas.clientWidth, canvas.clientHeight); // also updates the projection
  };
  const size = () => {
    if (!view.clientWidth || !view.clientHeight) return;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    aim();
  };
  const pose = (p) => {
    set.pose(p);
    if (typeof set.fit === 'function') aim();
  };

  const listeners = new AbortController();
  let first = true;
  const resized = new ResizeObserver(() => {
    if (first) return void (first = false); // it always reports once at the start, when the canvas already fits
    size();
    draw(); // at once: resizing clears the canvas
  });
  const seen = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (!visible) return;
    scrolled();
    request(); // finishes anything that was still moving when the stage left the screen
  });

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    listeners.abort();
    resized.disconnect();
    seen.disconnect();
    set?.dispose?.();
    free(scene);
    environment.dispose();
    renderer.dispose();
    if (!gl.isContextLost()) renderer.forceContextLoss();
  };

  try {
    set = await build({ el, scene, light, request, pause, query, signal: listeners.signal });
    await pause();
    await renderer.compileAsync(scene, camera);
    const textures = new Set();
    scene.traverse((o) => {
      for (const value of Object.values(o.material ?? {})) if (value?.isTexture) textures.add(value);
    });
    for (const texture of textures) { // otherwise the first draw does them all at once
      await pause();
      renderer.initTexture(texture);
    }
    await pause();
    // Starts in the still's state, then eases to where the page is scrolled to.
    if (progress) set.pose((shown = wanted = from()));
    size();
    draw();
  } catch (error) {
    dispose();
    throw error;
  }
  resized.observe(view);
  // Holds its pose while it fades in over the still (300 ms, in main.css), or both would show at once, in different states.
  setTimeout(() => {
    if (disposed) return;
    seen.observe(el);
    addEventListener('scroll', scrolled, { passive: true, signal: listeners.signal });
  }, 300);
  document.addEventListener('visibilitychange', request, { signal: listeners.signal });
  return { renderer, draw, dispose };
}
