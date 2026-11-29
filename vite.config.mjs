import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { heroes, slugs } from './heroes.mjs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));

function card({ slug, name, description, color }, i, all) {
  const wide = i === 0 && all.length % 2 === 1;
  const sizes = wide ? '(min-width: 1640px) 1560px, 95vw' : '(min-width: 1640px) 768px, (min-width: 720px) 47vw, 92vw';
  const img = existsSync(at(`site/public/covers/${slug}.webp`))
    ? `<img src="/covers/${slug}-800.webp" srcset="/covers/${slug}-800.webp 800w, /covers/${slug}.webp 1600w" sizes="${sizes}" width="1600" height="1000" alt="" decoding="async" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>`
    : '';
  return `    <li${wide ? ' class="wide"' : ''}><a href="./${slug}/">
      <div class="cover" style="background:${color}">${img}</div>
      <h2>${name}</h2>
      <p>${description}</p>
    </a></li>`;
}

/** Writes the cards and inlines the stylesheet on the front page. */
const portal = {
  name: 'portal',
  transformIndexHtml: {
    order: 'pre',
    handler(html, { path }) {
      if (path !== '/index.html') return html;
      const all = heroes();
      return html
        .replace('/*css*/', () => readFileSync(at('site/portal.css'), 'utf8'))
        .replace('<!--count-->', () => `${all.length} live`)
        .replace('<!--cards-->', () => all.map(card).join('\n'));
    },
  },
};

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
  plugins: [portal, trailingSlash],
  server: { port: 4100 },
  preview: { port: 4100 },
  build: {
    outDir: at('dist'),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: Object.fromEntries([['portal', at('site/index.html')], ...slugs.map((s) => [s, at(`site/${s}/index.html`)])]),
    },
  },
});
