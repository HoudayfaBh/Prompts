// Gathers one design as Promptinspo takes it (its publishing reference,
// docs/publishing-api.md in the Promptinspo repository): the details from
// the design's page, designs.mjs and colors.json, the Prompt, the Cover at
// both widths, the Preview if there is one, the Source code zipped as the
// library zips it, and its Backgrounds from backgrounds.json.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { backgrounds, catalog, sourceZip } from '../../catalog/plugin.mjs';
import * as cat from '../../catalog/designs.mjs';
import { slugs } from '../../heroes.mjs';
import { MB, at, shown } from './paths.mjs';
import { pictureSize } from './pictures.mjs';

const limits = { picture: 10 * MB, video: 25 * MB, sourceCode: 300 * MB };
const kinds = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', zip: 'application/zip' };
const kindOf = (path) => kinds[path.split('.').pop().toLowerCase()];
const PLACEHOLDER = 'Prompt coming soon';
/** The Cover's two widths: role, file under site/public/covers/, size in pixels. */
const covers = (slug) => [['cover', `${slug}.webp`, 1600, 1000], ['cover-small', `${slug}-800.webp`, 800, 500]];

let listing;
/** The library's designs by slug, read once: catalog() reads every design's code. */
const listed = () => (listing ??= new Map(catalog().map((d) => [d.slug, d])));

/** Text a page writes with entities (&amp;), as the characters they stand for. */
const decodeEntities = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" })[e])
  .trim();

/** #abc or #AABBCC as #aabbcc. */
const sixDigits = (c) => {
  const hex = c.replace('#', '').toLowerCase();
  return `#${hex.length === 3 ? [...hex].map((x) => x + x).join('') : hex}`;
};

/** A file on disk as the request declares it, with where it is read from. */
function file(role, path, size) {
  const f = { role, contentType: kindOf(path), byteSize: statSync(path).size, path };
  if (size) Object.assign(f, size);
  return f;
}

const pictureFile = (role, path) => file(role, path, pictureSize(readFileSync(path)) ?? undefined);

/** The design nearest to a mistyped name, by edits. */
function nearest(name) {
  const edits = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  return slugs.map((s) => [s, edits(name, s)]).sort((a, b) => a[1] - b[1])[0]?.[0];
}

/**
 * One design, ready to send: { slug, details, files, backgrounds, problems, notes },
 * or { slug, skipped } for a hidden design. `problems` would be refused;
 * `notes` are worth knowing but do not stop it. `videos` makes the small copies
 * of its Preview video (smallCopies in videos.mjs); without it, the original goes alone.
 */
export function gather(slug, { zipDir = at('node_modules/.cache/promptinspo/publish'), videos = () => ({}) } = {}) {
  if (cat.hidden.includes(slug)) return { slug, skipped: 'it is hidden in catalog/designs.mjs' };
  const d = listed().get(slug);
  if (!d) {
    const guess = nearest(slug);
    return { slug, problems: [`There is no design called "${slug}" in heroes.mjs.${guess ? ` Did you mean ${guess}?` : ''}`], notes: [] };
  }

  const promptFile = at(`catalog/prompts/${slug}.md`);
  const details = {
    slug,
    name: decodeEntities(d.name),
    description: decodeEntities(d.description),
    themeColor: sixDigits(d.color),
    type: d.type,
    industry: d.industry,
    styles: d.styles,
    colors: d.colors,
    builtWith: d.stack,
    access: d.access === 'free' ? 'free' : 'premium',
    prompt: existsSync(promptFile) ? readFileSync(promptFile, 'utf8').replace(/\r\n/g, '\n') : '',
  };

  const problems = [];
  const files = [];
  for (const [role, name] of covers(slug)) {
    const path = at(`site/public/covers/${name}`);
    if (existsSync(path)) files.push(pictureFile(role, path));
  }
  const preview = (ext) => join(at('site/public/previews'), ext === 'mp4' && d.mp4 ? d.mp4 : `${slug}.${ext}`);
  if (existsSync(preview('mp4'))) {
    let copies = {};
    try {
      copies = videos(preview('mp4'));
    } catch (err) {
      problems.push(`The small copies of ${shown(preview('mp4'))} could not be made: ${err.message.split('\n')[0]}.`);
    }
    files.push(file('preview-mp4', copies.full?.path ?? preview('mp4')));
    // What an opened design plays where the admin picks a faster speed (200 is twice as fast as filmed).
    for (const { speed, video } of copies.opened ?? []) {
      if (video) files.push(file(`preview-mp4-${Math.round(speed * 100)}`, video.path));
    }
    // A card's loops: one for each speed it may play at (100 as filmed), each again for small cards, and for
    // phones where the whole loop is too heavy for them.
    for (const { speed, card, small, phone } of copies.loops ?? []) {
      const role = `preview-loop-${Math.round(speed * 100)}`;
      if (card) files.push(file(role, card.path, { width: card.width, height: card.height }));
      if (small) files.push(file(`${role}-small`, small.path, { width: small.width, height: small.height }));
      if (phone) files.push(file(`${role}-phone`, phone.path, { width: phone.width, height: phone.height }));
    }
    if (existsSync(preview('webm'))) files.push(file('preview-webm', preview('webm')));
    const poster = existsSync(preview('webp')) ? preview('webp') : at(`site/public/covers/${slug}.webp`);
    if (existsSync(poster)) files.push(pictureFile('preview-picture', poster));
  } else if (existsSync(preview('webm'))) {
    problems.push(`${shown(preview('webm'))} needs ${shown(preview('mp4'))} beside it: Promptinspo takes a WebM only with the MP4.`);
  }
  const notes = [];
  if (!existsSync(preview('mp4')) && existsSync(preview('webp'))) {
    notes.push(`${shown(preview('webp'))} goes only with ${shown(preview('mp4'))}, which is missing: the Cover stands in for the Preview.`);
  }
  try {
    files.push(file('source-code', sourceZip(slug, zipDir)));
  } catch (err) {
    const spawned = /spawn/.test(err.syscall ?? '');
    const refused = ['EPERM', 'EACCES', 'EROFS'].includes(err.code);
    problems.push(spawned && err.code === 'ENOENT'
      ? 'The Source code could not be zipped: the zip command was not found. It comes with macOS; elsewhere, install zip.'
      : spawned && refused
        ? `The Source code could not be zipped: running the zip command was refused (${err.code}). In a sandbox (such as Codex's), allow this command to run zip, write in this repository and use the network.`
        : refused
          ? `The Source code could not be zipped: writing in node_modules/.cache was refused (${err.code}). In a sandbox (such as Codex's), allow this command to write in this repository and use the network.`
          : `The Source code could not be zipped: ${err.message.split('\n')[0]}`);
  }

  const plates = backgrounds().filter((b) => b.design === slug).map((b) => {
    const original = at(`site/public/${b.src}`);
    const thumb = at(`site/public/${b.thumb}`);
    const missing = [original, thumb].filter((p) => !existsSync(p));
    if (missing.length) {
      problems.push(`Background "${b.name}": ${missing.map(shown).join(' and ')} ${missing.length > 1 ? 'are' : 'is'} missing. Fix catalog/backgrounds.json with python3 scripts/backgrounds.py.`);
      return null;
    }
    const role = b.kind === 'video' ? 'background-film' : 'background-picture';
    const size = (role === 'background-picture' && pictureSize(readFileSync(original))) || { width: b.w, height: b.h };
    return { name: b.name, files: [pictureFile('background-preview', thumb), file(role, original, size)] };
  }).filter(Boolean);

  const design = { slug, details, files, backgrounds: plates, problems, notes };
  const checked = check(design);
  design.problems = [...problems, ...checked.problems];
  design.notes = [...checked.notes, ...notes];
  if (!cat.designs[slug]) {
    design.notes.push(`catalog/designs.mjs has no entry for ${slug}: it goes as the library shows it, a ${details.access === 'free' ? 'Free' : 'Premium'} ${details.type} page about ${details.industry}.`);
  }
  return design;
}

/** What Promptinspo would refuse (problems) and what is worth knowing (notes). */
export function check(design) {
  const { slug, details: d, files, backgrounds: plates } = design;
  const page = `site/${slug}/index.html`;
  const problems = [];
  const notes = [];

  if (d.name.length < 1 || d.name.length > 80) {
    problems.push(`The name "${d.name}" is ${d.name.length} characters; Promptinspo takes 1 to 80. It is the <title> of ${page}, up to " — ".`);
  }
  if (d.description.length > 700) {
    problems.push(`The description is ${d.description.length} characters; Promptinspo takes at most 700. Shorten <meta name="description"> in ${page}.`);
  }
  if (!/^#[0-9a-f]{6}$/.test(d.themeColor)) {
    problems.push(`The theme colour "${d.themeColor}" is not a colour like #1d2c7a. Fix <meta name="theme-color"> in ${page}.`);
  }
  if (d.prompt.length > 100_000) {
    problems.push(`The Prompt is ${d.prompt.length.toLocaleString('en')} characters; Promptinspo takes at most 100,000. Shorten catalog/prompts/${slug}.md.`);
  } else if (!d.prompt.trim()) {
    notes.push(`There is no Prompt yet in catalog/prompts/${slug}.md: it arrives as a Draft that cannot be published until a Prompt is written and the design is sent again.`);
  } else if (d.prompt.includes(PLACEHOLDER)) {
    notes.push(`The Prompt is still the placeholder in catalog/prompts/${slug}.md: it arrives as a Draft that cannot be published until the real Prompt is written and the design is sent again.`);
  } else if (d.prompt.length < 1280) {
    notes.push(`The Prompt is ${d.prompt.length} characters: it arrives, but a Design needs 1,280 or more to be published. Lengthen catalog/prompts/${slug}.md and send it again.`);
  }

  const fileFor = (role) => files.find((f) => f.role === role);
  for (const [role, name, width, height] of covers(slug)) {
    const f = fileFor(role);
    if (!f) problems.push(`There is no Cover at site/public/covers/${name}. Make the Covers with npm run covers -- ${slug} (with npm run dev running).`);
    else if (f.width !== width || f.height !== height) {
      problems.push(`site/public/covers/${name} is ${f.width ?? '?'}×${f.height ?? '?'}; it must be ${width}×${height}. Make the Covers again with npm run covers -- ${slug}.`);
    }
  }
  const poster = fileFor('preview-picture');
  if (poster && (!poster.width || !poster.height)) {
    problems.push(`The size in pixels of ${shown(poster.path)} could not be read: give the Preview a WebP, PNG or JPEG picture.`);
  }
  if (!fileFor('preview-mp4')) notes.push(`No Preview video (site/public/previews/${slug}.mp4): the Cover stands in for it.`);

  const tooLarge = (f, where = '') => {
    const limit = f.role === 'source-code' ? limits.sourceCode : f.contentType?.startsWith('video/') ? limits.video : limits.picture;
    if (f.byteSize > limit) problems.push(`${where}${shown(f.path)} is ${(f.byteSize / MB).toFixed(1)} MB; Promptinspo takes at most ${limit / MB} MB for it.`);
  };
  for (const f of files) tooLarge(f);

  if (plates.length > 20) {
    problems.push(`${plates.length} Backgrounds are listed for ${slug}; Promptinspo takes at most 20. Remove some from scripts/backgrounds.py and run it again.`);
  }
  for (const b of plates) {
    const where = `Background "${b.name.slice(0, 60)}": `;
    if (b.name.length < 1 || b.name.length > 60) {
      problems.push(`${where}its name is ${b.name.length} characters; Promptinspo takes 1 to 60. Fix it in scripts/backgrounds.py, which writes catalog/backgrounds.json.`);
    }
    for (const f of b.files) {
      if (!f.contentType || (f.role === 'background-preview' && f.contentType !== 'image/webp')) {
        problems.push(`${where}${shown(f.path)} is not a kind Promptinspo takes for it.`);
      } else if (!f.width || !f.height) {
        problems.push(`${where}the size in pixels of ${shown(f.path)} is not known. Run python3 scripts/backgrounds.py again.`);
      }
      tooLarge(f, where);
    }
  }
  return { problems, notes };
}

/** The JSON Promptinspo is sent, at the start and again on confirm. */
export function requestBody(design) {
  const declared = ({ path: _, ...f }) => f;
  return {
    for: 'design',
    details: design.details,
    files: design.files.map(declared),
    backgrounds: design.backgrounds.map((b) => ({ name: b.name, files: b.files.map(declared) })),
  };
}
