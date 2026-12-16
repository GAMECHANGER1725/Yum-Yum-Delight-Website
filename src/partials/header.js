import { logo } from './html.js';
import { CTA, CTA_HREF } from './cta.js';

const LINKS = [['/range', 'Range'], ['/wholesale', 'Wholesale'], ['/about', 'About'], ['/contact', 'Contact']];

export function header({ current = '' }) {
  const links = LINKS.map(([href, label]) =>
    `<li><a class="nav-link" href="${href}"${href === current ? ' aria-current="page"' : ''}>${label}</a></li>`).join('');
  const nav = `<ul>${links}</ul><a class="btn btn-outline nav-cta" href="${CTA_HREF}">${CTA}</a>`;
  return `<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap site-header-row">
    <a class="logo-link" href="/">${logo('side', 'Yum Yum Delight, home')}</a>
    <nav class="nav-wide" aria-label="Main">${nav}</nav>
    <details class="nav-phone">
      <summary><span class="when-closed">Menu</span><span class="when-open">Close</span></summary>
      <nav aria-label="Main">${nav}</nav>
    </details>
  </div>
</header>`;
}
