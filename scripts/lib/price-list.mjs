// The only reader of brand_assets/PRICE_LIST.md. Pages and checks both use it.
import { readFileSync } from 'node:fs';

export const PRICE_LIST = new URL('../../brand_assets/PRICE_LIST.md', import.meta.url);

export const slug = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const PRICE = /\$(\d+\.\d{2})(?:\s*\(([^)]+)\))?/g;
const sentence = (s) => s[0].toUpperCase() + s.slice(1);

/** The day the current prices started, such as "12 December 2026". */
export const priceDate = (markdown = readFileSync(PRICE_LIST, 'utf8')) => markdown.match(/Prices as of (\d{1,2} [A-Z][a-z]+ \d{4})/)[1];

/** Returns [{ id, name, sizes, products, boxes, boxesName }] with products { name, id, gstFree, prices: [{ size, amount }] }. */
export function readPriceList(markdown = readFileSync(PRICE_LIST, 'utf8')) {
  const categories = [];
  let category, group, head;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) {
      const name = line.slice(3).trim();
      category = { id: slug(name), name, sizes: [], products: [], boxes: [] };
      categories.push(category);
      group = category.products;
      head = null;
    } else if (line.startsWith('### ')) {
      group = category.boxes;
      category.boxesName = line.slice(4).trim().replace(/Boxes$/, 'boxes');
      head = null;
    } else if (line.startsWith('|')) {
      const cells = line.split('|').slice(1, -1).map((c) => c.trim());
      if (/^-+$/.test(cells[0])) continue;
      if (!head) {
        head = cells;
        if (group === category.products) category.sizes = cells.slice(1).filter((h) => !['Price', 'GST'].includes(h));
        continue;
      }
      const prices = [];
      cells.slice(1).forEach((cell, i) => {
        const column = head[i + 1];
        for (const [, amount, note] of cell.matchAll(PRICE)) {
          prices.push({ size: note ? sentence(note) : column === 'Price' ? '' : column, amount });
        }
      });
      group.push({ name: cells[0], id: slug(cells[0]), gstFree: /GST-free/.test(line), prices });
    }
  }
  return categories;
}

export const allProducts = (categories) => categories.flatMap((c) => [...c.products, ...c.boxes]);

/** Lowest price of a category (by id) or a product (by exact name); undefined if neither exists. */
export function lowest({ categories, products }, key) {
  const category = categories.find((c) => c.id === key);
  const pool = category ? [...category.products, ...category.boxes] : products.filter((p) => p.name === key);
  return pool.flatMap((p) => p.prices).map((p) => p.amount).sort((a, b) => a - b)[0];
}
