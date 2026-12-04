import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { platform } from './catalog/plugin.mjs';
import { slugs } from './heroes.mjs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));

/** /ronin -> /ronin/ so relative paths resolve. */
const slash = (req, res, next) => {
  const [path, query] = req.url.split('?');
  if (!slugs.includes(path.slice(1))) return next();
  res.writeHead(302, { location: `${path}/${query ? `?${query}` : ''}` }).end();
};
const trailingSlash = {
  name: 'trailing-slash',
  configureServer: (s) => { s.middlewares.use(slash); },
  configurePreviewServer: (s) => { s.middlewares.use(slash); },
};

export default defineConfig({
  root: at('site'),
  base: './',
  appType: 'mpa',
  // The Prompt Inspo platform (library, pricing, account...): see catalog/README.md.
  plugins: [platform(), trailingSlash],
  server: { port: 4100 },
  preview: { port: 4100 },
  build: {
    outDir: at('dist'),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: Object.fromEntries([['library', at('site/index.html')], ...slugs.map((s) => [s, at(`site/${s}/index.html`)])]),
    },
  },
});
