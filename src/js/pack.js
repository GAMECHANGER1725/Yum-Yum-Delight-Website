// The ordering steps on /wholesale, with the box that packs itself beside them.
import { stage } from './stage.js';

const section = document.querySelector('.pack');
if (section) {
  const el = section.querySelector('[data-stage]');
  const steps = [...section.querySelectorAll('.steps li')];
  const stills = [...el.querySelectorAll('img[data-at]')].map((i) => Number(i.dataset.at));
  const wide = matchMedia('(min-width: 64rem)');

  /** Beside the steps, each action starts as its step becomes the current one, halfway from the step before, then holds until the next. */
  const beside = () => {
    const line = innerHeight * 0.52;
    const middles = steps.map((s) => {
      const r = s.getBoundingClientRect();
      return r.top + r.height / 2;
    });
    const [a, b, c] = middles;
    const points = [a - (b - a) * 0.75, a, (a + b) / 2, b + (c - b) * 0.2, (b + c) / 2, c];
    const values = [0, stills[0], stills[0], stills[1], stills[1], stills[2]];
    const i = points.findIndex((y) => y > line);
    if (i === 0) return 0;
    if (i < 0) return 1;
    return values[i - 1] + ((values[i] - values[i - 1]) * (line - points[i - 1])) / (points[i] - points[i - 1]);
  };
  /** Above the steps, on phones, it plays as it crosses the screen and is finished well before it leaves. */
  const crossing = () => {
    const r = el.getBoundingClientRect();
    return (innerHeight * 0.92 - (r.top + r.height / 2)) / (innerHeight * 0.56);
  };
  // Turns the number of the step being read gold.
  let queued = false;
  const mark = () => {
    queued = false;
    const line = innerHeight * 0.52;
    const gap = (s) => {
      const r = s.getBoundingClientRect();
      return Math.abs(r.top + r.height / 2 - line);
    };
    const current = steps.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    steps.forEach((s) => s.classList.toggle('is-current', s === current));
  };
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(mark);
  }, { passive: true });
  mark();

  const progress = () => (wide.matches ? beside() : crossing());

  stage(el, () => import('./three/box.js'), { progress });
}
