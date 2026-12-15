// Dev only, never built. The shared 3D stage with one cronut that turns as the page scrolls, for the G2 gate.
import { stage } from '../src/js/stage.js';

stage(document.querySelector('[data-stage]'), () => import('./stage-cronut.js'));
window.__ready = true;
