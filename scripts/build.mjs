// Builds every project into dist/<slug>/ and the portal into dist/.
// --portal rebuilds only the front page.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { projects, root } from './projects.mjs';

const dist = join(root, 'dist');

const build = ({ slug }) => new Promise((ok, fail) => {
  const args = ['run', 'build', '--', '--base', './', '--outDir', join(dist, slug), '--emptyOutDir'];
  const p = spawn('npm', args, { cwd: join(root, slug) });
  let log = '';
  p.stdout.on('data', (d) => (log += d));
  p.stderr.on('data', (d) => (log += d));
  p.on('error', fail);
  p.on('close', (code) => {
    if (code) return fail(new Error(`${slug} failed to build\n${log}`));
    console.log(`built ${slug}`);
    ok();
  });
});

function card({ slug, name, description, color }, i) {
  const cover = existsSync(join(root, 'portal/covers', `${slug}.webp`));
  const wide = i === 0 && projects.length % 2 === 1;
  const sizes = wide ? '(min-width: 1640px) 1560px, 95vw' : '(min-width: 1640px) 768px, (min-width: 720px) 47vw, 92vw';
  const img = cover
    ? `<img src="covers/${slug}-800.webp" srcset="covers/${slug}-800.webp 800w, covers/${slug}.webp 1600w" sizes="${sizes}" width="1600" height="1000" alt="" decoding="async" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>`
    : '';
  return `    <li${wide ? ' class="wide"' : ''}><a href="${slug}/">
      <div class="cover" style="background:${color}">${img}</div>
      <h2>${name}</h2>
      <p>${description}</p>
    </a></li>`;
}

async function portal() {
  mkdirSync(dist, { recursive: true });
  const css = readFileSync(join(root, 'portal/style.css'), 'utf8');
  const html = readFileSync(join(root, 'portal/index.html'), 'utf8')
    .replace('/*css*/', () => css)
    .replace('<!--count-->', () => `${projects.length} live`)
    .replace('<!--cards-->', () => projects.map(card).join('\n'));
  writeFileSync(join(dist, 'index.html'), html);
  for (const dir of ['covers', 'fonts']) if (existsSync(join(root, 'portal', dir))) cpSync(join(root, 'portal', dir), join(dist, dir), { recursive: true });
  cpSync(join(root, 'portal/favicon.svg'), join(dist, 'favicon.svg'));
  console.log('built portal');
}

try {
  if (!process.argv.includes('--portal')) {
    rmSync(dist, { recursive: true, force: true });
    await Promise.all(projects.map(build));
  }
  await portal();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
