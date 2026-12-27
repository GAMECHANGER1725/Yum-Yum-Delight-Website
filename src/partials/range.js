import { esc, hasPhoto, photo } from './html.js';

const SIZE_ORDER = ['Large', 'Medium', 'Small', 'Mini'];

const price = ({ size, amount }) => `<span class="price" data-price="${amount}" data-size="${esc(size)}">$${amount}</span>`;
const row = (p, cells) => `<tr id="${p.id}" data-product="${esc(p.name)}"><th scope="row">${esc(p.name)}${p.gstFree ? ' <span class="tag">GST-free</span>' : ''}</th>${cells}</tr>`;

/** On phones a box table drops to one price column with each size beside its price. Roles keep it a table for screen readers. */
function table(caption, products, boxes = false) {
  const used = new Set(products.flatMap((p) => p.prices.map((x) => x.size)));
  const columns = used.has('') ? [] : SIZE_ORDER.filter((s) => used.has(s));
  const rows = products.map((p) => {
    if (columns.length < 2) {
      const [only] = p.prices;
      const label = only.size && !p.name.includes(only.size) ? `<span class="tag">${only.size}</span> ` : '';
      return row(p, `<td>${label}${price(only)}</td>`);
    }
    if (!columns.includes(p.prices[0].size)) return row(p, `<td colspan="${columns.length}"><span class="tag">${p.prices[0].size}</span> ${price(p.prices[0])}</td>`);
    return row(p, columns.map((size) => {
      const found = p.prices.find((x) => x.size === size);
      return `<td${found ? '' : ' class="none"'}>${found ? `${boxes ? `<span class="tag size" aria-hidden="true">${size}</span> ` : ''}${price(found)}` : '<span aria-hidden="true">—</span><span class="sr-only">not available</span>'}</td>`;
    }).join(''));
  });
  const heads = columns.length < 2 ? ['Price'] : columns;
  const html = `<table class="prices${boxes && columns.length > 1 ? ' prices-boxes' : ''}"><caption class="sr-only">${esc(caption)}</caption>
<thead><tr><th scope="col">Product</th>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
<tbody>
${rows.join('\n')}
</tbody></table>`;
  if (!boxes) return html;
  return html.replace('<table', '<table role="table"').replace(/<(thead|tbody)>/g, '<$1 role="rowgroup">').replace(/<tr/g, '<tr role="row"')
    .replace(/<th scope="col"/g, '<th scope="col" role="columnheader"').replace(/<th scope="row"/g, '<th scope="row" role="rowheader"').replace(/<td/g, '<td role="cell"');
}

function shelf(products, first) {
  const shown = products.filter((p) => hasPhoto(p.name));
  if (!shown.length) return '';
  const tiles = shown.map((p, i) => `<li><a class="tile" href="#${p.id}"><span class="photo">${photo(p.name, { sizes: '(width >= 64rem) 24vw, (width >= 40rem) 30vw, 42vw', eager: first && i < 2 })}</span><span class="tile-name" aria-hidden="true">${esc(p.name)}</span></a></li>`);
  return `<ul class="shelf shelf-${shown.length}">${tiles.join('')}</ul>`;
}

export const tabs = (_, { categories }) => `<nav class="tabs" aria-label="Product categories">
  <ul>${categories.map((c) => `<li><a href="#${c.id}">${esc(c.name)}</a></li>`).join('')}</ul>
  <span class="tab-marker" aria-hidden="true"></span>
</nav>`;

export const catalogue = (_, { categories }) => categories.map((c, i) => `<section class="category" id="${c.id}" aria-labelledby="${c.id}-title">
  <header><h2 id="${c.id}-title">${esc(c.name)}</h2><p>from {{from:${c.id}}}</p></header>
  ${shelf(c.products, i === 0)}
  <div class="price-tables">
  ${table(`${c.name} prices`, c.products)}
  ${c.boxes.length ? `<h3>${esc(c.boxesName)}</h3>\n${table(`${c.name} box prices`, c.boxes, true)}` : ''}
  </div>
</section>`).join('\n');
