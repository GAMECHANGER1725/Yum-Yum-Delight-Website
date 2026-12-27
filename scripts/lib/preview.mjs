import { preview } from 'vite';

export const PAGES = ['/', '/range', '/wholesale', '/about', '/contact', '/404'];
export const PORT = 4173;
export const ORIGIN = `http://localhost:${PORT}`;

/** Serves dist/ as `npm run preview` does. Fails if the port is taken, so a stale server is never tested by mistake. */
export const serve = () => preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
