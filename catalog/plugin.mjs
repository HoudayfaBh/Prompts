// The Promptinspo platform as a Vite plugin.
//
// - `virtual:catalog`: every design with its metadata, what files it has
//   (cover, preview video, prompt) and the stack detected from its code.
// - Shared header and footer partials for every platform page.
// - Stand-in API routes, served in dev and written into dist/ at build:
//     api/prompts/<slug>.txt   the prompt (catalog/prompts/<slug>.md)
//     api/source/<slug>.zip    the design as a standalone Vite project
//   In production these belong behind authentication; see catalog/README.md.
import { execFileSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heroes } from '../heroes.mjs';
import * as cat from './designs.mjs';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const ROOT = at('');
const pkg = JSON.parse(readFileSync(at('package.json'), 'utf8'));

/** Platform pages, each site/<page>/index.html. */
export const pages = ['pricing', 'backgrounds', 'mcp', 'signin', 'signup', 'checkout', 'account', 'contact', 'submit', 'banners'];

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]);

/** Packages a design imports, by name. */
function imports(slug) {
  const found = new Set();
  for (const f of files(at(`site/${slug}`))) {
    if (!/\.(ts|js|mjs|html|css)$/.test(f)) continue;
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"./][^'"]*)['"]/g)) {
      const spec = m[1];
      if (spec.startsWith('virtual:') || spec.startsWith('node:')) continue;
      const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      found.add(name);
    }
  }
  return [...found].sort();
}

/** A short, honest list of what a design is built with. */
function stack(slug) {
  const pk = imports(slug);
  const src = files(at(`site/${slug}`)).filter((f) => /\.(ts|js)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
  const out = ['TypeScript'];
  if (pk.includes('three')) out.push('Three.js');
  else if (/getContext\(\s*['"]webgl2?['"]/.test(src)) out.push('WebGL');
  if (/gl_FragColor|out vec4|#version 300 es|precision (high|medium)p float/.test(src)) out.push('GLSL');
  if (pk.includes('gsap')) out.push('GSAP');
  if (pk.includes('lenis')) out.push('Lenis');
  if (/VideoDecoder/.test(src)) out.push('WebCodecs');
  if (/AudioContext/.test(src)) out.push('Web Audio');
  out.push('Vite');
  return out;
}

const wordCount = (s) => (s.match(/\S+/g) ?? []).length;

/** Each design's colours and the palette they come from (scripts/colors.py). */
const colorData = () => {
  const f = at('catalog/colors.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { palette: [], designs: {} };
};

/** The designs the library lists. */
const listed = () => heroes().filter((h) => !cat.hidden.includes(h.slug));

/** Everything the platform pages need to know about the library. */
export function catalog() {
  const today = new Date().toISOString().slice(0, 10);
  const colors = colorData().designs;
  // Match exact spelling even on case-insensitive Macs. Keep slug-based drops
  // working alongside the collection named after the websites.
  const dir = at('site/public/previews');
  const videos = new Set(existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mp4')) : []);
  return listed().map((h, i) => {
    const m = cat.designs[h.slug] ?? { type: 'landing', industry: 'culture', styles: [], access: 'pro', rank: 100 + i, added: today };
    const title = h.slug === 'lull' ? 'Lull' : h.name.replaceAll('&amp;', '&');
    const mp4 = [h.slug, title].map((s) => s + '.mp4').find((f) => videos.has(f)) ?? null;
    const preview = mp4 ? ['mp4'] : [];
    if (existsSync(at(`site/public/previews/${h.slug}.webm`))) preview.push('webm');
    const promptFile = at(`catalog/prompts/${h.slug}.md`);
    const prompt = existsSync(promptFile) ? readFileSync(promptFile, 'utf8') : '';
    return {
      ...h,
      ...m,
      name: h.name.replaceAll('&amp;', '&'), // plain text: the pages escape it
      cover: existsSync(at(`site/public/covers/${h.slug}.webp`)),
      poster: existsSync(at(`site/public/previews/${h.slug}.webp`)) ? `previews/${h.slug}.webp` : null,
      preview,
      mp4,
      prompt: prompt ? { words: wordCount(prompt), lead: prompt.split('\n').slice(0, 10).join('\n').slice(0, 640) } : null,
      stack: stack(h.slug),
      colors: colors[h.slug] ?? [],
    };
  });
}

/** The picture and film plates of listed designs (scripts/backgrounds.py). */
export function backgrounds() {
  const f = at('catalog/backgrounds.json');
  if (!existsSync(f)) return [];
  const ok = new Set(listed().map((h) => h.slug));
  return JSON.parse(readFileSync(f, 'utf8')).filter((b) => ok.has(b.design));
}

/** A design as a standalone Vite project, zipped. Returns the zip's path. */
export function sourceZip(slug, outDir) {
  const work = at(`node_modules/.cache/promptinspo/source/${slug}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  cpSync(at(`site/${slug}`), work, { recursive: true });
  if (existsSync(at(`site/public/${slug}`))) cpSync(at(`site/public/${slug}`), join(work, `public/${slug}`), { recursive: true });

  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  const deps = Object.fromEntries(imports(slug).filter((n) => all[n]).map((n) => [n, all[n]]));
  const dev = { typescript: all.typescript, vite: all.vite };
  if (deps.three && all['@types/three']) dev['@types/three'] = all['@types/three'];
  const h = heroes().find((x) => x.slug === slug);
  writeFileSync(join(work, 'package.json'), `${JSON.stringify({
    name: slug, private: true, type: 'module',
    scripts: { dev: 'vite', build: 'tsc --noEmit && vite build', preview: 'vite preview' },
    dependencies: deps, devDependencies: dev,
  }, null, 2)}\n`);
  writeFileSync(join(work, 'vite.config.mjs'), `import { defineConfig } from 'vite';\n\nexport default defineConfig({\n  base: './',\n  build: { target: 'es2022', chunkSizeWarningLimit: 900 },\n});\n`);
  const ts = JSON.parse(readFileSync(at('tsconfig.json'), 'utf8'));
  ts.include = ['.'];
  writeFileSync(join(work, 'tsconfig.json'), `${JSON.stringify(ts, null, 2)}\n`);
  writeFileSync(join(work, '.gitignore'), 'node_modules\ndist\n');
  const readme = existsSync(join(work, 'README.md')) ? readFileSync(join(work, 'README.md'), 'utf8') : `# ${h?.name ?? slug}\n`;
  writeFileSync(join(work, 'README.md'), `${readme.trimEnd()}\n\n---\n\nFrom the Promptinspo library.\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n`);

  mkdirSync(outDir, { recursive: true });
  const zip = join(outDir, `${slug}.zip`);
  rmSync(zip, { force: true });
  execFileSync('zip', ['-qr', '-X', zip, '.'], { cwd: work });
  rmSync(work, { recursive: true, force: true });
  return zip;
}

const partial = (name) => readFileSync(at(`site/platform/partials/${name}.html`), 'utf8');

export function platform() {
  const VIRTUAL = 'virtual:catalog';
  const RESOLVED = `\0${VIRTUAL}`;
  let outDir = at('dist');
  let building = false;
  const slash = new Set(pages);

  const api = (req, res, next) => {
    const [path, query] = req.url.split('?');
    if (slash.has(path.slice(1))) {
      res.writeHead(302, { location: `${path}/${query ? `?${query}` : ''}` }).end();
      return;
    }
    let m = path.match(/^\/api\/prompts\/([a-z0-9-]+)\.txt$/);
    if (m) {
      const f = at(`catalog/prompts/${m[1]}.md`);
      if (!existsSync(f)) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(readFileSync(f));
      return;
    }
    m = path.match(/^\/api\/source\/([a-z0-9-]+)\.zip$/);
    if (m && existsSync(at(`site/${m[1]}/index.html`))) {
      try {
        const zip = sourceZip(m[1], at('node_modules/.cache/promptinspo/zips'));
        res.setHeader('content-type', 'application/zip');
        res.setHeader('content-length', statSync(zip).size);
        res.setHeader('content-disposition', `attachment; filename="${m[1]}.zip"`);
        createReadStream(zip).pipe(res);
      } catch (err) { next(err); }
      return;
    }
    next();
  };

  return {
    name: 'promptinspo-platform',
    config: () => ({
      build: {
        rolldownOptions: {
          input: Object.fromEntries(pages.map((p) => [`page-${p}`, at(`site/${p}/index.html`)])),
        },
      },
    }),
    configResolved(c) { outDir = c.build.outDir; building = c.command === 'build'; },
    resolveId: (id) => (id === VIRTUAL ? RESOLVED : null),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify({
      designs: catalog(),
      types: cat.types, typeLabels: cat.typeLabels, industries: cat.industries, styles: cat.styles, spotlight: cat.spotlight, todo: cat.todo ?? [],
      backgrounds: backgrounds(),
      colors: colorData().palette,
    })};` : null),
    configureServer(server) {
      server.middlewares.use(api);
      // A new preview video or prompt shows up on the next page load.
      const watched = [at('site/public/previews'), at('catalog')];
      server.watcher.add(watched);
      const refresh = (f) => {
        if (!watched.some((w) => f.startsWith(w))) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
      };
      server.watcher.on('add', refresh);
      server.watcher.on('unlink', refresh);
      server.watcher.on('change', refresh);
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const [path, query] = req.url.split('?');
        if (slash.has(path.slice(1))) { res.writeHead(302, { location: `${path}/${query ? `?${query}` : ''}` }).end(); return; }
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path }) {
        const page = path === '/index.html' ? '' : path.match(/^\/([a-z]+)\/index\.html$/)?.[1];
        if (page === undefined || (page && !slash.has(page))) return html;
        const root = page ? '../' : './';
        return html
          .replace(/<body([^>]*)>/, (m) => `${m}\n${partial('sprite')}`)
          .replace('<!--header-->', () => partial('header'))
          .replace('<!--footer-->', () => partial('footer'))
          .replace('<!--band-->', () => partial('band'))
          .replaceAll('%root%', root)
          .replaceAll('%page%', page || 'library');
      },
    },
    closeBundle() {
      // Vite also calls this when a dev server closes; only a build writes files.
      if (!building) return;
      // Stand-in API files. Set SOURCES=0 to skip the zips for a faster build.
      const prompts = join(outDir, 'api/prompts');
      mkdirSync(prompts, { recursive: true });
      for (const f of readdirSync(at('catalog/prompts')).filter((n) => n.endsWith('.md') && !cat.hidden.includes(n.slice(0, -3)))) {
        writeFileSync(join(prompts, f.replace(/\.md$/, '.txt')), readFileSync(at(`catalog/prompts/${f}`)));
      }
      if (process.env.SOURCES === '0') return;
      for (const { slug } of listed()) sourceZip(slug, join(outDir, 'api/source'));
      console.log(`platform: prompts and ${listed().length} source zips in ${relative(ROOT, outDir)}/api`);
    },
  };
}
