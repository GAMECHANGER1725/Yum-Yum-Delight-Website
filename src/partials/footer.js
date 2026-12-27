import { esc, logo } from './html.js';
import { CTA, CTA_HREF } from './cta.js';

export const footer = (_, { categories }) => `<footer class="site-footer dark">
  <div class="wrap footer-grid">
    <div class="logo-panel">${logo('stacked', 'Yum Yum Delight')}</div>
    <div>
      <h2>Order and enquire</h2>
      <ul>
        <li><a href="mailto:info.yumyumdelight@gmail.com">info.yumyumdelight@gmail.com</a></li>
        <li><a href="tel:+61425697725">+61 425 697 725</a></li>
        <li><a href="${CTA_HREF}">${CTA}</a></li>
      </ul>
      <p>Order by email, Sunday to Friday. Closed Saturday.</p>
      <p>Baked in Mulgrave, delivered Sydney-wide.</p>
    </div>
    <nav aria-label="Range">
      <h2>Range</h2>
      <ul>${categories.map((c) => `<li><a href="/range#${c.id}">${esc(c.name)}</a></li>`).join('')}</ul>
    </nav>
    <nav aria-label="Company">
      <h2>Company</h2>
      <ul><li><a href="/wholesale">Wholesale</a></li><li><a href="/about">About</a></li><li><a href="/contact">Contact</a></li></ul>
    </nav>
  </div>
  <p class="wrap legal">YUM YUM DELIGHT PTY LTD, <span class="whitespace-nowrap">ABN 44 651 091 744</span>. Wholesale only.</p>
</footer>`;
