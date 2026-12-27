// Decides whether and when a page's 3D starts. The still in the HTML shows until the first live frame is drawn,
// and stays if anything fails. three.js is only downloaded once a stage is close and can really run.
const query = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 47.99rem), (pointer: coarse)');

let scrolledAt = -Infinity;
addEventListener('scroll', () => { scrolledAt = performance.now(); }, { passive: true });

/** Gives each heavy step of starting up a frame of its own. Until the stage is on screen, it also waits for a break in the scrolling. */
const calm = (el) => new Promise((done) => {
  const check = () => requestAnimationFrame(() => setTimeout(() => {
    const { top, bottom } = el.getBoundingClientRect();
    if (performance.now() - scrolledAt > 120 || (top < innerHeight && bottom > 0)) done();
    else check();
  }));
  check();
});

/** A WebGL2 context on a real graphics chip, or null. Software drawing is too slow to be worth it. */
function context(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'default', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  return /swiftshader|llvmpipe|software/i.test(name) ? null : gl;
}

/**
 * @param {Element} el the [data-stage] element, holding a .stage-view with the still inside
 * @param {() => Promise<{ default: Function }>} scene imports the scene's module
 * @param {{ waitForTouch?: boolean, progress?: () => number }} options
 *   waitForTouch: on phones, hold off until the visitor first does something
 *   progress: for scroll scenes, how far through it the page is, from 0 to 1. Each still says which point it shows in data-at
 */
export function stage(el, scene, { waitForTouch = false, progress } = {}) {
  const view = el.querySelector('.stage-view');
  const forced = query.has('p') ? Math.min(1, Math.max(0, Number(query.get('p')) || 0)) : null;
  const at = () => forced ?? Math.min(1, Math.max(0, progress()));
  const stills = [...view.querySelectorAll('img[data-at]')];
  let show = () => {};
  if (progress && stills.length) {
    let queued = false;
    show = () => {
      queued = false;
      if (el.classList.contains('is-live')) return;
      const p = at();
      const next = stills.find((s) => s.dataset.at >= p) ?? stills.at(-1); // the picture the scene is on its way to
      stills.forEach((s) => s.classList.toggle('is-shown', s === next));
    };
    addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(show);
    }, { passive: true });
    show();
  }
  if (query.get('gl') === 'off' || navigator.connection?.saveData) return;
  let canvas;
  let live;
  let attempt = 0; // anything still loading when this changes is out of date
  let near;

  const stop = () => {
    attempt++;
    near?.disconnect();
    el.classList.remove('is-live');
    show();
    live?.dispose();
    canvas?.remove();
    live = canvas = undefined;
    delete window.__app;
  };

  const start = async () => {
    const mine = ++attempt;
    const pause = () => calm(el);
    await pause();
    if (mine !== attempt) return;
    const fail = (error) => {
      if (mine !== attempt) return;
      console.warn('3D is off, showing the still:', error?.message ?? error);
      stop();
    };
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('webglcontextlost', () => fail('the graphics context was lost'));
    const gl = context(canvas);
    if (!gl) return stop();
    view.append(canvas);
    try {
      const [{ mount }, { default: build }] = await Promise.all([import('./three/live.js'), scene()]);
      if (mine !== attempt) return;
      const started = await mount({ el, view, canvas, gl, build, pause, query, light: small.matches, fail, progress: progress && at, from: () => forced ?? Number(view.querySelector('img.is-shown')?.dataset.at ?? 0) });
      if (mine !== attempt) return started.dispose();
      live = started;
      el.classList.add('is-live');
      window.__app = { renderer: live.renderer, draw: live.draw };
    } catch (error) {
      fail(error);
    }
  };

  const arm = () => {
    if (reduced.matches || canvas) return;
    const mine = ++attempt;
    near?.disconnect();
    near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      const go = () => mine === attempt && start();
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1500 });
      else setTimeout(go, 200);
    }, { rootMargin: '100% 0px' });
    near.observe(el);
  };

  const begin = () => {
    if (!waitForTouch || !small.matches) return arm();
    const events = ['pointerdown', 'touchstart', 'scroll', 'keydown'];
    const first = () => {
      events.forEach((name) => removeEventListener(name, first));
      arm();
    };
    events.forEach((name) => addEventListener(name, first, { passive: true }));
  };

  if (document.readyState === 'complete') begin();
  else addEventListener('load', begin, { once: true });
  reduced.addEventListener('change', () => (reduced.matches ? stop() : arm()));
  // Leaving the page frees the graphics memory, even if the browser keeps the page for the back button.
  addEventListener('pagehide', stop);
  addEventListener('pageshow', (e) => e.persisted && arm());
}
