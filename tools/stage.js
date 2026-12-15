// Dev only, never built. The shared 3D stage with one croissant that turns as the page scrolls, for the G2 gate.
import { stage } from '../src/js/stage.js';

const el = document.querySelector('[data-stage]');
stage(el, () => import('./stage-croissant.js'), {
  progress: () => {
    const r = el.getBoundingClientRect();
    return (innerHeight - r.top) / (innerHeight + r.height);
  },
});
window.__ready = true;
