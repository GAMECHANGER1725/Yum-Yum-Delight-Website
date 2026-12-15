import { readPriceList, allProducts } from '../../scripts/lib/price-list.mjs';
import { head } from './head.js';
import { header } from './header.js';
import { footer } from './footer.js';
import { cta } from './cta.js';

const partials = { head, header, footer, cta };

export function expand(html) {
  const categories = readPriceList();
  const ctx = { categories, products: allProducts(categories) };
  const missing = (what) => {
    throw new Error(`${what} is not in PRICE_LIST.md`);
  };
  return html
    .replace(/<!--@(\w+)\s*(\{[\s\S]*?\})?\s*-->/g, (_, name, args) => {
      if (!partials[name]) throw new Error(`Unknown partial: ${name}`);
      return partials[name](args ? JSON.parse(args) : {}, ctx);
    })
    // {{price:Product name|Size}} and {{from:category-id}}
    .replace(/\{\{price:([^|}]+)\|?([^}]*)\}\}/g, (_, name, size) => {
      const price = ctx.products.find((p) => p.name === name)?.prices.find((p) => p.size === size);
      return `$${(price ?? missing(`${name} ${size}`)).amount}`;
    })
    .replace(/\{\{from:([\w-]+)\}\}/g, (_, id) => `$${(categories.find((c) => c.id === id) ?? missing(id)).from}`);
}
