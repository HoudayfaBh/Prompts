// Every hero, in the order it appears on the front page.
// Name, description and colour come from site/<hero>/index.html.
import { readFileSync } from 'node:fs';

export const slugs = ['ronin', 'abyss', 'clause', 'obsidian', 'marionette', 'surface', 'terra', 'stride', 'vista', 'architect', 'unwritten', 'cartographia', 'solitude', 'hive', 'folio', 'forma', 'chronos', 'singularity', 'passage', 'linea', 'pigment', 'unknown', 'vector', 'below', 'musashi', 'singularity-preview', 'prism', 'aer', 'aurel', 'sumi', 'tideline', 'other', 'calea', 'offseason'];

export const heroes = () => slugs.map((slug) => {
  const html = readFileSync(new URL(`site/${slug}/index.html`, import.meta.url), 'utf8');
  const meta = (name) => html.match(new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`))?.[1] ?? '';
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? slug;
  return { slug, name: title.split(' — ')[0], description: meta('description'), color: meta('theme-color') || '#222' };
});
