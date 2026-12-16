import './forms.js';
import './pack.js';

// Phone menu: <details> works without this. Escape and clicks outside close it too.
const menu = document.querySelector('.nav-phone');
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menu.open) return;
  menu.open = false;
  menu.querySelector('summary').focus();
});
addEventListener('click', (e) => {
  if (menu.open && (!menu.contains(e.target) || e.target.closest('a'))) menu.open = false;
});

// The menu bar is cream at the top of the page and dark glass once it has scrolled. The gap between the two points stops it flickering.
const header = document.querySelector('.site-header');
const theme = document.querySelector('meta[name="theme-color"]');
const bar = () => {
  const dark = header.classList.contains('is-scrolled');
  const reading = menu.open && menu.offsetHeight; // an open menu keeps its colours until it closes, or a wider window hides it
  if (reading || dark === (dark ? scrollY >= 8 : scrollY > 40)) return;
  header.classList.toggle('is-scrolled', !dark);
  theme.content = dark ? '#F5F0E8' : '#2E1B0A';
};
bar();
addEventListener('scroll', bar, { passive: true });
addEventListener('resize', bar); // turning a tablet can hide an open menu
menu.addEventListener('toggle', bar);
// It fades only once the page has loaded, so a page opened part-way down starts dark.
const fades = () => requestAnimationFrame(() => requestAnimationFrame(() => header.classList.add('fades')));
if (document.readyState === 'complete') fades();
else addEventListener('load', fades);

// While the bar is cream, one gold button in view at a time: the header's turns gold once the page's own, or the form it leads to, has scrolled away.
const goldInView = new Set();
const goldObserver = new IntersectionObserver((entries) => {
  for (const e of entries) goldInView[e.isIntersecting ? 'add' : 'delete'](e.target);
  header.classList.toggle('is-gold', !goldInView.size);
}, { rootMargin: '-80px 0px 0px' });
const enquiry = document.querySelector('#enquiry');
(enquiry ? [enquiry] : document.querySelectorAll('main .btn-gold')).forEach((b) => goldObserver.observe(b));

// Price list tabs: mark the category being read and slide the underline to it.
const tabs = document.querySelector('.tabs');
if (tabs) {
  const marker = tabs.querySelector('.tab-marker');
  const list = tabs.querySelector('ul');
  const links = [...tabs.querySelectorAll('a')];
  let current;
  /** It slides only from one category to the next. On load and when the layout changes it goes straight there. */
  const place = (slide) => {
    marker.style.transition = slide ? '' : 'none';
    marker.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop + current.offsetHeight - 6}px) scaleX(${current.offsetWidth / 100})`;
  };
  const select = (link) => {
    if (!link || link === current) return;
    const slide = !!current;
    current?.removeAttribute('aria-current');
    current = link;
    current.setAttribute('aria-current', 'true');
    place(slide);
    if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: link.offsetLeft - 20 });
  };
  const sections = links.map((a) => document.querySelector(a.hash));
  const read = () => {
    const line = innerHeight * 0.4;
    select(links[Math.max(0, sections.findLastIndex((s) => s.getBoundingClientRect().top < line))]);
  };
  let queued = false;
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      read();
    });
  }, { passive: true });
  read();
  addEventListener('resize', () => {
    read();
    place(false);
  });
  document.fonts.ready.then(() => place(false));
}

// Pointing at a price row lifts that product's photo.
document.querySelectorAll('.category').forEach((section) => {
  let tile;
  const point = (row) => {
    tile?.classList.remove('is-pointed');
    tile = row && section.querySelector(`.tile[href="#${row.id}"]`);
    tile?.classList.add('is-pointed');
  };
  section.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && point(e.target.closest('tr[id]')));
  section.addEventListener('pointerleave', () => point(null));
});

// Set on every page and in every mode, for site-check and browser-check.
document.fonts.ready.then(() => {
  window.__ready = true;
});
