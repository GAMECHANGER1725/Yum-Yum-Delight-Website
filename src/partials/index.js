import { readPriceList, allProducts, lowest, priceDate } from '../../scripts/lib/price-list.mjs';
import { esc } from './html.js';
import { head } from './head.js';
import { header } from './header.js';
import { footer } from './footer.js';
import { cta } from './cta.js';
import * as range from './range.js';
import * as home from './home.js';
import * as forms from './forms.js';

const partials = { head, header, footer, cta, ...range, ...home, ...forms };
const ORDER = ['croissants', 'danish', 'tarts', 'cronuts', 'gourmet-cronuts', 'tella-balls', 'muffins', 'bread-savoury'];

export function expand(html) {
  const categories = readPriceList().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const ctx = { categories, products: allProducts(categories) };
  const missing = (what) => {
    throw new Error(`${what} is not in PRICE_LIST.md`);
  };
  return html
    .replace(/<!--@(\w+)\s*(\{[\s\S]*?\})?\s*-->/g, (_, name, args) => {
      if (!partials[name]) throw new Error(`Unknown partial: ${name}`);
      return partials[name](args ? JSON.parse(args) : {}, ctx);
    })
    // {{price:Product name|Size}} gives plain text. {{from:category-id or Product name}} gives a marked-up lowest price.
    .replace(/\{\{price:([^|}]+)\|?([^}]*)\}\}/g, (_, name, size) => {
      const price = ctx.products.find((p) => p.name === name)?.prices.find((p) => p.size === size);
      return `$${(price ?? missing(`${name} ${size}`)).amount}`;
    })
    .replaceAll('{{price-date}}', priceDate())
    .replace(/\{\{from:([^}]+)\}\}/g, (_, key) => {
      const amount = lowest(ctx, key) ?? missing(key);
      return `<span class="price" data-from="${esc(key)}">$${amount}</span>`;
    });
}
