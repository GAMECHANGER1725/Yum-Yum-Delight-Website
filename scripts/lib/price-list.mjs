// The only reader of brand_assets/PRICE_LIST.md. Pages and checks both use it.
import { readFileSync } from 'node:fs';

export const PRICE_LIST = new URL('../../brand_assets/PRICE_LIST.md', import.meta.url);

export const slug = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const PRICE = /\$(\d+\.\d{2})(?:\s*\(([^)]+)\))?/g;
const sentence = (s) => s[0].toUpperCase() + s.slice(1);

/** Returns [{ id, name, sizes, products, boxes, from }], each product { name, id, gstFree, prices: [{ size, amount }] }. */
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
  for (const c of categories) {
    c.from = [...c.products, ...c.boxes].flatMap((p) => p.prices).map((p) => p.amount).sort((a, b) => a - b)[0];
  }
  return categories;
}

export const allProducts = (categories) => categories.flatMap((c) => [...c.products, ...c.boxes]);
