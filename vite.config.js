import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { expand } from './src/partials/index.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const PRICE_LIST = `${root}brand_assets/PRICE_LIST.md`;

// Expands <!--@partial {...}--> and {{price:...}} in the page HTML, so everything ships as static HTML.
const partials = {
  name: 'yyd-partials',
  transformIndexHtml: { order: 'pre', handler: (html) => expand(html) },
  configureServer(server) {
    server.watcher.add(PRICE_LIST);
    server.watcher.on('change', (file) => {
      if (file === PRICE_LIST) server.ws.send({ type: 'full-reload' });
    });
  },
};

export default defineConfig({
  appType: 'mpa',
  plugins: [partials, tailwindcss()],
  build: {
    target: ['chrome111', 'safari16.4', 'firefox128'],
    rolldownOptions: {
      input: ['index', 'range', 'wholesale', 'about', 'contact', '404'].map((p) => `${root}${p}.html`),
    },
  },
});
