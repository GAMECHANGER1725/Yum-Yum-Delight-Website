import { cutout, esc, photo } from './html.js';

// The home shelves: three large photos, four medium, then four small category tiles with the photo that stands for each.
const LARGE = ['Plain Croissant', 'Almond Croissant', 'Chocolate Croissant'];
const MEDIUM = ['Raspberry Danish', 'Apricot Danish Round', 'Lemon Tart', 'Fresh Fruit Tart'];
const SMALL = {
  cronuts: 'Salted Caramel Cronut',
  'gourmet-cronuts': 'Melties Chocolate Cronut',
  'tella-balls': 'Custard Tella Ball',
  muffins: 'Orange Muffin',
};
const idOf = (products, name) => products.find((p) => p.name === name).id;

const tile = ({ href, product, name, price, sizes }) => `<li><a class="tile" href="${href}"><span class="photo">${photo(product, { sizes })}</span><span class="tile-name">${esc(name)}</span><span class="tile-price">${price}</span></a></li>`;

export const heroCutout = () => cutout('Plain Croissant');

export const heroPrices = (_, { products }) => `<ul class="hero-prices">${['Plain Croissant', 'Raspberry Danish', 'Lemon Tart'].map((name) => {
  const p = products.find((x) => x.name === name);
  return `<li><a href="/range#${p.id}"><span>${esc(name)}</span> <span>${p.prices.length > 1 ? 'from ' : ''}{{from:${name}}}</span></a></li>`;
}).join('')}</ul>`;

export const homeShelves = (_, { categories, products }) => {
  const shelf = (names, sizes) => names.map((name) => tile({
    href: `/range#${idOf(products, name)}`, product: name, name, price: `${products.find((p) => p.name === name).prices.length > 1 ? 'from ' : ''}{{from:${name}}}`, sizes,
  })).join('');
  const all = (id, name) => `<a class="link" href="/range#${id}">All ${name}</a>`;
  return `<ul class="shelf-large">${shelf(LARGE, '(width >= 48rem) 28vw, 72vw')}</ul>
      <p class="shelf-links">${all('croissants', 'croissants')}</p>
      <ul class="shelf-medium">${shelf(MEDIUM, '(width >= 48rem) 21vw, 50vw')}</ul>
      <p class="shelf-links">${all('danish', 'danish')} ${all('tarts', 'tarts')}</p>
      <div class="shelf-rest">
        <ul>${Object.entries(SMALL).map(([id, product]) => tile({
    href: `/range#${id}`, product, name: categories.find((c) => c.id === id).name, price: `from {{from:${id}}}`, sizes: '(width >= 48rem) 14vw, 50vw',
  })).join('')}</ul>
        <div><p>Not pictured: <a class="link" href="/range#bread-savoury">Bread &amp; savoury</a>, from {{from:bread-savoury}}.</p><p><a class="link" href="/range">See all prices</a></p></div>
      </div>`;
};

export const steps = () => `<ol class="steps">
  <li><b>Request an account.</b> Tell us about your business and what you’d like to stock.</li>
  <li><b>Email us your order.</b> List the products, sizes and quantities.</li>
  <li><b>We deliver, anywhere in Sydney.</b> There’s no minimum order and no delivery fee.</li>
</ol>`;

export const aboutPhoto = () => photo('Chocolate Croissant', { sizes: '(width >= 64rem) 36rem, 92vw', eager: true });

// Three stills, one per ordering step. The live box takes over from whichever is showing.
const BOX = [['open', 0.3], ['packed', 0.64], ['closed', 1]];
export const packStage = () => `<figure class="stage" data-stage="box">
  <div class="stage-view">${BOX.map(([name, at], i) => `<picture><source media="(width < 48rem)" srcset="/posters/box-${name}-phone.webp"><img${name === 'packed' ? ' class="is-shown"' : ''} src="/posters/box-${name}.webp" data-at="${at}" width="1100" height="880" loading="lazy" decoding="async" alt="${i ? '' : '3D illustration of a plain delivery box being packed with six cronuts, then closed and taped'}"></picture>`).join('')}</div>
  <figcaption>3D illustration</figcaption>
</figure>`;
