// Photographs the scenes of list.mjs from the running heroes, 3840x2160, without their page.
// Needs `npm run dev` running. Then `python3 scripts/backgrounds.py` writes them for the site.
//
// node scripts/backgrounds/shoot.mjs                 every scene that has no picture yet
// node scripts/backgrounds/shoot.mjs stride-contours these ones, again
// --lanes 3   how many browsers at once             --size 1440x810@1   a quick look
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { list } from './list.mjs';

const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const args = process.argv.slice(2);
const option = (name, otherwise) => { const i = args.indexOf(`--${name}`); return i < 0 ? otherwise : args.splice(i, 2)[1]; };
const lanes = +option('lanes', 3), size = option('size', '1920x1080@2');
const site = process.env.SITE ?? 'http://localhost:4100';
export const shots = at('node_modules/.cache/promptinspo/backgrounds');
mkdirSync(shots, { recursive: true });

const unknown = args.filter((id) => !list.some((b) => b.id === id && !b.file));
if (unknown.length) { console.error(`Not a scene to photograph: ${unknown.join(', ')}`); process.exit(2); }
const queue = list.filter((b) => !b.file && (args.length ? args.includes(b.id) : !existsSync(join(shots, `${b.id}.png`))));

async function shoot(b) {
  const dir = mkdtempSync(join(tmpdir(), 'background-'));
  const put = (name, text) => { writeFileSync(join(dir, name), text); return join(dir, name); };
  try {
    const css = `(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(b.css ?? '')}; document.head.append(s); })()`;
    // Hidden from the start, so that a scene which makes room for its texts does it once; and again just before the picture.
    const before = put('before.js', `window.__keep = ${JSON.stringify(b.keep ?? '')};\n${readFileSync(at('scripts/backgrounds/clean.js'), 'utf8').trim()};\n${css}`);
    const inject = put('inject.js', `addEventListener('DOMContentLoaded', () => ${css});`);
    const acts = put('acts.json', JSON.stringify([{ scroll: b.scroll ?? 0, mouse: b.mouse ?? [], wait: b.wait ?? 1800 }]));
    const patch = put('patch.json', JSON.stringify((b.patch ?? []).map(([url, find, replace]) => ({ url, find, replace }))));
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [at('scripts/prompts/capture.mjs'), `${site}/${b.design}/${b.query ?? ''}`, dir,
      '--size', size, '--settle', String(b.settle ?? 9000), '--acts', acts, '--before', before, '--inject', inject, '--patch', patch], { cwd: at('.') });
    copyFileSync(join(dir, 'desktop-00.png'), join(shots, `${b.id}.png`));
    const faults = stdout.split('\n').slice(1).join('\n').trim() || stderr.trim();
    console.log(`${b.id}${faults ? `\n  ${faults}` : ''}`);
  } catch (err) {
    console.error(`${b.id}: ${err.message.split('\n').slice(0, 3).join(' ')}`);
    process.exitCode = 1;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
await Promise.all(Array.from({ length: lanes }, async () => { while (queue.length) await shoot(queue.shift()); }));
