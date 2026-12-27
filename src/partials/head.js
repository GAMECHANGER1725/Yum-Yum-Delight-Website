import { esc, SITE } from './html.js';

const BUSINESS = {
  '@context': 'https://schema.org',
  '@type': 'Bakery',
  '@id': `${SITE}/#business`,
  name: 'Yum Yum Delight',
  legalName: 'YUM YUM DELIGHT PTY LTD',
  slogan: 'Baked for your business.',
  url: `${SITE}/`,
  logo: `${SITE}/brand/icon-512.png`,
  image: `${SITE}/brand/og.jpg`,
  email: 'info.yumyumdelight@gmail.com',
  telephone: '+61425697725',
  foundingDate: '2021-11',
  areaServed: { '@type': 'City', name: 'Sydney' },
  address: { '@type': 'PostalAddress', addressLocality: 'Mulgrave', addressRegion: 'NSW', addressCountry: 'AU' },
};

const WEBSITE = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE}/#website`,
  name: 'Yum Yum Delight',
  url: `${SITE}/`,
  publisher: { '@id': `${SITE}/#business` },
};

/** path is the canonical path. The 404 has none, so it stays out of search. */
export function head({ title, description, path }) {
  const index = path
    ? `<link rel="canonical" href="${SITE}${path}">
  <meta property="og:url" content="${SITE}${path}">
  <script type="application/ld+json">${JSON.stringify(BUSINESS)}</script>${path === '/' ? `
  <script type="application/ld+json">${JSON.stringify(WEBSITE)}</script>` : ''}`
    : '<meta name="robots" content="noindex">';
  return `<meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  ${index}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Yum Yum Delight">
  <meta property="og:locale" content="en_AU">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${SITE}/brand/og.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Yum Yum Delight logo beside a Plain Croissant">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#F5F0E8">
  <link rel="icon" type="image/png" sizes="32x32" href="/brand/icon-32.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/brand/icon-192.png">
  <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">
  <link rel="preload" as="font" type="font/woff2" crossorigin href="/node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2">
  <link rel="stylesheet" href="/src/styles/main.css">
  <script type="module" src="/src/js/main.js"></script>`;
}
