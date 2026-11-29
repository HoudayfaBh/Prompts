// The gallery is whatever is listed under "workspaces", in that order.
// Name, description and colour come from each project's own index.html.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const root = fileURLToPath(new URL('..', import.meta.url));
const slugs = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).workspaces;

export const projects = slugs.map((slug) => {
  const html = readFileSync(join(root, slug, 'index.html'), 'utf8');
  const meta = (name) => html.match(new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`))?.[1] ?? '';
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? slug;
  return { slug, name: title.split(' — ')[0], description: meta('description'), color: meta('theme-color') || '#222' };
});
