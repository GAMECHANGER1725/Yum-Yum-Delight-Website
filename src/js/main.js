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

// Set on every page and in every mode, for site-check and browser-check.
document.fonts.ready.then(() => {
  window.__ready = true;
});
