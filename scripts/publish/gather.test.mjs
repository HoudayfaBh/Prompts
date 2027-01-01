import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as cat from '../../catalog/designs.mjs';
import { check, gather, requestBody } from './gather.mjs';

const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const page = (slug) => readFileSync(at(`site/${slug}/index.html`), 'utf8');
const listedBackgrounds = (slug) => JSON.parse(readFileSync(at('catalog/backgrounds.json'), 'utf8')).filter((b) => b.design === slug);
const role = (design, r) => design.files.find((f) => f.role === r);

test('a design is gathered from its page, designs.mjs, colors.json and its Prompt', () => {
  const design = gather('pigment');
  assert.deepEqual(design.problems, []);
  const d = design.details;
  assert.equal(d.slug, 'pigment');
  assert.equal(d.name, page('pigment').match(/<title>([^<]*)</)[1].split(' — ')[0]);
  assert.equal(d.description, page('pigment').match(/name="description" content="([^"]*)"/)[1]);
  assert.match(d.themeColor, /^#[0-9a-f]{6}$/);
  assert.equal(d.type, cat.designs.pigment.type);
  assert.equal(d.industry, cat.designs.pigment.industry);
  assert.deepEqual(d.styles, cat.designs.pigment.styles);
  assert.equal(d.access, cat.designs.pigment.access === 'free' ? 'free' : 'premium');
  assert.deepEqual(d.colors, JSON.parse(readFileSync(at('catalog/colors.json'), 'utf8')).designs.pigment);
  assert.ok(d.builtWith.includes('TypeScript') && d.builtWith.includes('Vite'));
  assert.equal(d.prompt, readFileSync(at('catalog/prompts/pigment.md'), 'utf8').replace(/\r\n/g, '\n'));
});

test('a page’s escaped characters are sent as the characters they stand for', () => {
  const design = gather('mono');
  assert.ok(!design.details.name.includes('&amp;'));
  assert.ok(!design.details.description.includes('&amp;'));
});

test('the Cover goes at both widths, with the Source code zipped as the library zips it', () => {
  const design = gather('pigment');
  const cover = role(design, 'cover');
  assert.deepEqual([cover.width, cover.height, cover.contentType], [1600, 1000, 'image/webp']);
  assert.equal(cover.byteSize, statSync(at('site/public/covers/pigment.webp')).size);
  const small = role(design, 'cover-small');
  assert.deepEqual([small.width, small.height], [800, 500]);
  const zip = role(design, 'source-code');
  assert.equal(zip.contentType, 'application/zip');
  assert.equal(zip.byteSize, statSync(zip.path).size);
  assert.equal(readFileSync(zip.path).toString('latin1', 0, 2), 'PK');
});

test('the website-named Preview is gathered, or the Cover stands in when missing', () => {
  const design = gather('pigment');
  const filename = ['pigment.mp4', 'PIGMENT.mp4'].find((name) => existsSync(at('site/public/previews/' + name)));
  if (filename) {
    assert.equal(role(design, 'preview-mp4').byteSize, statSync(at('site/public/previews/' + filename)).size);
    return;
  }
  assert.ok(!design.files.some((f) => f.role.startsWith('preview-')));
  assert.ok(design.notes.some((n) => n.includes('Cover stands in')));
});

test('a Preview video is sent with the Cover as its picture when there is no poster', () => {
  const slug = 'cartographia';
  const folder = at('site/public/previews');
  const video = at(`site/public/previews/${slug}.mp4`);
  if (existsSync(video) || existsSync(at('site/public/previews/Cartographia.mp4')) || existsSync(at(`site/public/previews/${slug}.webp`))) return;
  const made = !existsSync(folder);
  mkdirSync(folder, { recursive: true });
  writeFileSync(video, Buffer.alloc(1234));
  try {
    const design = gather(slug);
    assert.equal(role(design, 'preview-mp4').byteSize, 1234);
    assert.equal(role(design, 'preview-picture').path, role(design, 'cover').path);
    assert.deepEqual([role(design, 'preview-picture').width, role(design, 'preview-picture').height], [1600, 1000]);
  } finally {
    rmSync(made ? folder : video, { recursive: true });
  }
});

test('a Preview video is sent as its small copies: the whole video, the faster ones for an opened design, and the cards’ loops for each speed with their sizes', (t) => {
  const filename = ['pigment.mp4', 'PIGMENT.mp4'].find((name) => existsSync(at('site/public/previews/' + name)));
  if (!filename) return t.skip('pigment has no video');
  // Any files of known sizes stand in for the copies.
  const [full, card, small] = [at('package.json'), at('README.md'), at('AGENTS.md')];
  const loop = { card: { path: card, width: 960, height: 600 }, small: { path: small, width: 480, height: 300 } };
  // As filmed no loop is worth sending; at one and a half times only the card's.
  // Twice as fast, the whole loop is too heavy for a phone, which has one of its own.
  // An opened design has a file twice as fast, and none worth sending at one and a half times.
  const opened = [{ speed: 1.5, video: null }, { speed: 2, video: { path: card, width: 1440, height: 900 } }];
  const copies = { full: { path: full, width: 1440, height: 900 }, opened, loops: [{ speed: 1, card: null, small: null, phone: null }, { speed: 1.5, ...loop, small: null, phone: null }, { speed: 2, ...loop, phone: { path: full, width: 960, height: 600 } }] };
  const design = gather('pigment', { videos: () => copies });
  assert.equal(role(design, 'preview-mp4').byteSize, statSync(full).size);
  assert.equal(role(design, 'preview-mp4-200').byteSize, statSync(card).size);
  assert.equal(role(design, 'preview-loop-200').byteSize, statSync(card).size);
  assert.deepEqual([role(design, 'preview-loop-200').width, role(design, 'preview-loop-200').height], [960, 600]);
  assert.equal(role(design, 'preview-loop-200-small').byteSize, statSync(small).size);
  assert.deepEqual([role(design, 'preview-loop-200-small').width, role(design, 'preview-loop-200-small').height], [480, 300]);
  assert.equal(role(design, 'preview-loop-150').byteSize, statSync(card).size);
  assert.equal(role(design, 'preview-loop-200-phone').byteSize, statSync(full).size);
  assert.deepEqual([role(design, 'preview-loop-200-phone').width, role(design, 'preview-loop-200-phone').height], [960, 600]);
  for (const none of ['preview-mp4-150', 'preview-loop-150-phone', 'preview-loop-100-phone', 'preview-loop-150-small', 'preview-loop-100', 'preview-loop-100-small', 'preview-card', 'preview-card-small']) assert.equal(role(design, none), undefined);
});

test('a design whose small copies cannot be made is not sent', (t) => {
  const { files, problems } = gather('pigment', { videos: () => { throw new Error('ffmpeg is missing: run npm install in this repository'); } });
  if (!files.some((f) => f.role === 'preview-mp4')) return t.skip('pigment has no video');
  assert.ok(problems.some((p) => p.includes('npm install')));
});

test('the Backgrounds from backgrounds.json go with it, in order', () => {
  const design = gather('pigment');
  const listed = listedBackgrounds('pigment');
  assert.deepEqual(design.backgrounds.map((b) => b.name), listed.map((b) => b.name));
  for (const [i, b] of design.backgrounds.entries()) {
    const preview = b.files.find((f) => f.role === 'background-preview');
    assert.equal(preview.path, at(`site/public/${listed[i].thumb}`));
    assert.ok(preview.width > 0 && preview.height > 0);
    const original = b.files.find((f) => f.role === (listed[i].kind === 'video' ? 'background-film' : 'background-picture'));
    assert.equal(original.path, at(`site/public/${listed[i].src}`));
    assert.deepEqual([original.width, original.height], [listed[i].w, listed[i].h]);
  }
});

test('a film Background goes as a film with its size in pixels', () => {
  const film = listedBackgrounds('solitude').find((b) => b.kind === 'video');
  if (!film) return;
  const design = gather('solitude');
  const sent = design.backgrounds.find((b) => b.name === film.name).files.find((f) => f.role === 'background-film');
  assert.equal(sent.contentType, 'video/mp4');
  assert.deepEqual([sent.width, sent.height], [film.w, film.h]);
});

test('a hidden design is skipped', () => {
  const design = gather(cat.hidden[0]);
  assert.match(design.skipped, /hidden in catalog\/designs\.mjs/);
});

test('an unknown design is named, with the nearest real one', () => {
  const design = gather('pigmnt');
  assert.match(design.problems[0], /no design called "pigmnt"/i);
  assert.match(design.problems[0], /pigment/);
});

test('the request carries what the reference asks for, and no local paths', () => {
  const body = requestBody(gather('pigment'));
  assert.deepEqual(Object.keys(body), ['for', 'details', 'files', 'backgrounds']);
  assert.equal(body.for, 'design');
  assert.ok(!JSON.stringify(body).includes(at('')));
  assert.ok(!JSON.stringify(body).includes(at('').replaceAll('\\', '\\\\')));
});

/** A design as gather makes it, all in order, to break one rule at a time. */
const fine = () => ({
  slug: 'demo',
  details: {
    slug: 'demo', name: 'DEMO', description: 'A demo.', themeColor: '#112233', type: 'landing', industry: 'culture',
    styles: [], colors: [], builtWith: ['TypeScript'], access: 'premium', prompt: 'x'.repeat(2000),
  },
  files: [
    { role: 'cover', contentType: 'image/webp', byteSize: 100, width: 1600, height: 1000, path: 'site/public/covers/demo.webp' },
    { role: 'cover-small', contentType: 'image/webp', byteSize: 50, width: 800, height: 500, path: 'site/public/covers/demo-800.webp' },
    { role: 'source-code', contentType: 'application/zip', byteSize: 1000, path: 'demo.zip' },
  ],
  backgrounds: [],
});

test('a design in order has no problems', () => {
  assert.deepEqual(check(fine()).problems, []);
});

test('a description of 700 characters is fine; over that, a problem that says where to shorten it', () => {
  const design = fine();
  design.details.description = 'x'.repeat(700);
  assert.deepEqual(check(design).problems, []);
  design.details.description = 'x'.repeat(701);
  const [problem] = check(design).problems;
  assert.match(problem, /701 characters/);
  assert.match(problem, /at most 700/);
  assert.match(problem, /site\/demo\/index\.html/);
});

test('a name too long, or empty, is a problem', () => {
  const design = fine();
  design.details.name = 'x'.repeat(81);
  assert.match(check(design).problems[0], /<title>/);
  design.details.name = '';
  assert.match(check(design).problems[0], /<title>/);
});

test('a Cover at the wrong size is a problem that says how to make it again', () => {
  const design = fine();
  design.files[0].width = 1440;
  const [problem] = check(design).problems;
  assert.match(problem, /1440×1000/);
  assert.match(problem, /npm run covers -- demo/);
});

test('a missing Cover is a problem', () => {
  const design = fine();
  design.files.splice(0, 1);
  assert.match(check(design).problems[0], /covers\/demo\.webp/);
});

test('a file over its limit is a problem', () => {
  const design = fine();
  design.files[2].byteSize = 301 * 1024 * 1024;
  assert.match(check(design).problems[0], /at most 300 MB/);
});

test('more than 20 Backgrounds, or a Background name too long, is a problem', () => {
  const design = fine();
  const background = (name) => ({ name, files: [
    { role: 'background-preview', contentType: 'image/webp', byteSize: 10, width: 900, height: 500, path: 'p.webp' },
    { role: 'background-picture', contentType: 'image/webp', byteSize: 10, width: 1800, height: 1000, path: 'q.webp' },
  ] });
  design.backgrounds = Array.from({ length: 21 }, (_, i) => background(`Plate ${i}`));
  assert.match(check(design).problems[0], /21 Backgrounds/);
  design.backgrounds = [background('x'.repeat(61))];
  assert.match(check(design).problems[0], /backgrounds\.json/);
});

test('a placeholder Prompt goes, with a note that it cannot be published yet', () => {
  const design = fine();
  design.details.prompt = 'Prompt coming soon. This is a placeholder.';
  const { problems, notes } = check(design);
  assert.deepEqual(problems, []);
  assert.ok(notes.some((n) => /placeholder/.test(n) && /cannot be published/.test(n)));
});

test('a short Prompt goes, with a note that it needs 1,280 characters to be published', () => {
  const design = fine();
  design.details.prompt = 'A short prompt.';
  assert.ok(check(design).notes.some((n) => /1,280/.test(n)));
});

test('a Preview picture whose size cannot be read is a problem', () => {
  const design = fine();
  design.files.push({ role: 'preview-mp4', contentType: 'video/mp4', byteSize: 100, path: 'site/public/previews/demo.mp4' });
  design.files.push({ role: 'preview-picture', contentType: 'image/webp', byteSize: 100, path: 'site/public/previews/demo.webp' });
  assert.match(check(design).problems[0], /previews\/demo\.webp/);
});
