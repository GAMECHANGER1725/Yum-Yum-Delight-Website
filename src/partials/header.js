import { logo } from './html.js';
import { CTA, CTA_HREF } from './cta.js';

const LINKS = [['/range', 'Range'], ['/wholesale', 'Wholesale'], ['/about', 'About'], ['/contact', 'Contact']];

/** Text drawn twice, brown and cream, so the bar can fade from one to the other. Screen readers get it once. */
const tone = (text, className = '') => `<span class="tone${className}" data-text="${text}">${text}</span>`;

export function header({ current = '' }) {
  const links = LINKS.map(([href, label]) =>
    `<li><a class="nav-link" href="${href}"${href === current ? ' aria-current="page"' : ''}>${tone(label)}</a></li>`).join('');
  const nav = `<ul>${links}</ul><a class="btn btn-outline nav-cta" href="${CTA_HREF}">${CTA}</a>`;
  return `<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap site-header-row">
    <a class="logo-link" href="/">${logo('side', 'Yum Yum Delight, home')}${logo('side-cream', '', ' class="logo-cream" fetchpriority="low"')}</a>
    <nav class="nav-wide" aria-label="Main">${nav}</nav>
    <details class="nav-phone">
      <summary>${tone('Menu', ' when-closed')}${tone('Close', ' when-open')}</summary>
      <nav aria-label="Main">${nav}</nav>
    </details>
  </div>
</header>`;
}
