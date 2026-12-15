import { cutout, esc, photo } from './html.js';

const GOURMET = ['Melties Chocolate Cronut', 'Snickers Cronut', 'Kit Kat Cronut', 'M&M Cronut', 'Ferrero Cronut'];
const LEADS = {
  cronuts: 'Salted Caramel Cronut',
  croissants: 'Plain Croissant',
  danish: 'Raspberry Danish',
  tarts: 'Lemon Tart',
  'tella-balls': 'Custard Tella Ball',
  muffins: 'Orange Muffin',
};
const idOf = (products, name) => products.find((p) => p.name === name).id;

const tile = ({ href, product, name, price, sizes }) => `<li><a class="tile" href="${href}"><span class="photo">${photo(product, { sizes })}</span><span class="tile-name">${esc(name)}</span><span class="tile-price">${price}</span></a></li>`;

export const heroCutout = () => cutout('Melties Chocolate Cronut');

export const heroPrices = (_, { products }) => `<ul class="hero-prices">${['Plain Croissant', 'Lemon Tart', 'Melties Chocolate Cronut'].map((name) => {
  const p = products.find((x) => x.name === name);
  return `<li><a href="/range#${p.id}"><span>${esc(name)}</span> <span>${p.prices.length > 1 ? 'from ' : ''}{{from:${name}}}</span></a></li>`;
}).join('')}</ul>`;

export const gourmetShelf = (_, { products }) => `<ul class="shelf-long">${GOURMET.map((name) => tile({
  href: `/range#${idOf(products, name)}`, product: name, name, price: `{{from:${name}}}`, sizes: '(width >= 64rem) 20vw, 62vw',
})).join('')}</ul>`;

export const categoryShelf = (_, { categories }) => `<ul class="shelf-small">${Object.entries(LEADS).map(([id, product]) => tile({
  href: `/range#${id}`, product, name: categories.find((c) => c.id === id).name, price: `from {{from:${id}}}`, sizes: '(width >= 64rem) 16vw, (width >= 40rem) 33vw, 50vw',
})).join('')}</ul>`;

export const steps = () => `<ol class="steps">
  <li><b>Request an account.</b> Tell us about your business and what you’d like to stock.</li>
  <li><b>Email us your order.</b> List the products, sizes and quantities.</li>
  <li><b>We deliver, anywhere in Sydney.</b> There’s no minimum order and no delivery fee.</li>
</ol>`;

export const aboutPhoto = () => photo('Plain Croissant', { sizes: '(width >= 64rem) 50vw, 100vw', eager: true });

// Three stills, one per ordering step. The live box takes over from whichever is showing.
const BOX = [['open', 0.3], ['packed', 0.64], ['closed', 1]];
export const packStage = () => `<figure class="stage" data-stage="box">
  <div class="stage-view">${BOX.map(([name, at], i) => `<picture><source media="(width < 48rem)" srcset="/posters/box-${name}-phone.webp"><img${name === 'packed' ? ' class="is-shown"' : ''} src="/posters/box-${name}.webp" data-at="${at}" width="1100" height="880" loading="lazy" decoding="async" alt="${i ? '' : '3D illustration of a plain delivery box being packed with six cronuts, then closed and taped'}"></picture>`).join('')}</div>
  <figcaption>3D illustration</figcaption>
</figure>`;
