// Films the scenes of list.mjs that have a `film`: loops without a seam, from the running heroes, without their page.
// The page's clock is moved by hand, one frame at a time (capture.mjs --loop), so no frame is ever dropped, however
// long it takes to draw. Needs `npm run dev` running. Then `python3 scripts/backgrounds.py` writes them for the site.
//
// node scripts/backgrounds/film.mjs                 every scene that has no film yet
// node scripts/backgrounds/film.mjs stride-contours these ones, again
// --lanes 3   how many browsers at once             --quick   half the width of a screen, in films/quick, to look at the motion
//
// In node_modules/.cache/promptinspo/backgrounds: films/<id>.mp4 (3840x2160), films/<id>-s.mp4 (960x540, for the wall)
// and <id>.png, the film's first frame, which is the scene's picture.
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import ffmpeg from 'ffmpeg-static';
import { list } from './list.mjs';

const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const args = process.argv.slice(2);
const option = (name, otherwise) => { const i = args.indexOf(`--${name}`); return i < 0 ? otherwise : args.splice(i, 2)[1]; };
const quick = args.includes('--quick') && !!args.splice(args.indexOf('--quick'), 1);
const lanes = +option('lanes', 3);
const site = process.env.SITE ?? 'http://localhost:4100';
const shots = at('node_modules/.cache/promptinspo/backgrounds'), films = join(shots, quick ? 'films/quick' : 'films');
mkdirSync(films, { recursive: true });
/** Promptinspo takes a film of at most 25 MB; a film behind a page should weigh well under that. */
const HEAVIEST = 14 * 1024 * 1024;

const unknown = args.filter((id) => !list.some((b) => b.id === id && b.film));
if (unknown.length) { console.error(`Not a scene to film: ${unknown.join(', ')}`); process.exit(2); }
const queue = list.filter((b) => b.film && (args.length ? args.includes(b.id) : !existsSync(join(films, `${b.id}.mp4`))));
const run = promisify(execFile);
const make = (...a) => run(ffmpeg, ['-v', 'error', '-y', ...a.flat().map(String)], { maxBuffer: 1e8 });
/** Encoding 4K takes 2 to 3 GB each time, so the lanes film side by side but encode one after the other. */
let turn = Promise.resolve();
const inTurn = (job) => { const mine = turn.then(job); turn = mine.catch(() => {}); return mine; };

/**
 * A clip that goes there and back, like a swell: it slows to a stop at the clip's first frame and at frame `last`, over
 * two seconds each, so its end is its start. The turns are drawn eight times finer. Gives the number of frames.
 */
async function thereAndBack(file, dir, fps, last) {
  const fine = 8, ease = fps * 2, slow = ease / 4, straight = last - slow * 2, n = (straight + ease) * 2;
  await make('-i', file, '-frames:v', last + 1, '-start_number', 0, join(dir, 's%05d.png'));
  for (const [name, from] of [['a', 0], ['z', last - slow - 2]]) await make('-i', file, '-vf',
    `trim=start_frame=${from}:end_frame=${from + slow + 8},setpts=PTS-STARTPTS,minterpolate=fps=${fps * fine}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none`, '-start_number', 0, join(dir, `${name}%05d.png`));
  const pick = (name, i) => join(dir, `${name}${String(i).padStart(5, '0')}.png`);
  for (let i = 0; i < n; i++) {
    const t = Math.min(i, n - i), half = ease / 2, left = n / 2 - t; // from the first frame, and to the last one
    const where = t < half ? t * t / (2 * half) : left < half ? last - left * left / (2 * half) : slow + t - half;
    copyFileSync(Number.isInteger(where) ? pick('s', where) : t < half ? pick('a', Math.round(where * fine)) : pick('z', Math.round((where - (last - slow - 2)) * fine)), pick('f', i));
  }
  return n;
}

async function film(b) {
  const { seconds, fps = 30, blend = 0, warm = 6, file, from = 0, back, opens = 0 } = b.film;
  const n = back ? (back + fps) * 2 : Math.round(seconds * fps), blended = Math.round(blend * fps);
  const dir = mkdtempSync(join(tmpdir(), 'background-'));
  const put = (name, text) => { writeFileSync(join(dir, name), text); return join(dir, name); };
  try {
    let said = '';
    if (back) await thereAndBack(at(file), dir, fps, back);
    else if (file) await make('-ss', from, '-i', at(file), '-frames:v', n + blended, '-start_number', 0, join(dir, 'f%05d.png'));
    else {
      const css = `(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(`${b.css ?? ''} ${b.film.css ?? ''}`)}; document.head.append(s); })()`;
      const before = put('before.js', `window.__keep = ${JSON.stringify(b.keep ?? '')};\n${readFileSync(at('scripts/backgrounds/clean.js'), 'utf8').trim()};\n${css}`);
      // The same dice every time, so that a scene filmed again is the same scene. And no line to the dev server, which
      // would load the page again in the middle of the film when a file is saved.
      const inject = put('inject.js', `window.WebSocket = class extends EventTarget { send() {} close() {} };
(() => { let s = 7; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
addEventListener('DOMContentLoaded', () => ${css});`);
      const patch = put('patch.json', JSON.stringify([...(b.patch ?? []), ...(b.film.patch ?? [])].map(([url, find, replace]) => ({ url, find, replace }))));
      const loop = put('loop.json', JSON.stringify({ frames: n + blended, fps, warm, pointer: b.film.pointer, scroll: b.scroll }));
      const { stdout, stderr } = await run(process.execPath, [at('scripts/prompts/capture.mjs'), `${site}/${b.design}/${b.query ?? ''}`, dir,
        '--size', quick ? '1920x1080@0.5' : '1920x1080@2', '--settle', String(b.settle ?? 9000), '--loop', loop, '--before', before, '--inject', inject, '--patch', patch], { cwd: at('.'), maxBuffer: 1e8 });
      said = (stdout.trim() || stderr.trim()).replace('desktop: ', '');
    }
    // A blended film opens on what follows its last frame, and gives way to its own start.
    const frames = (from) => ['-framerate', fps, '-start_number', from, '-i', join(dir, 'f%05d.png')];
    const fade = `[0:v]settb=1/${fps * 512},format=gbrp[a];[1:v]settb=1/${fps * 512},format=gbrp[b];[a][b]xfade=transition=fade:duration=${blended / fps}:offset=0`;
    let over = blended;
    if (opens) { // the same loop, from another of its frames
      if (over) await make(frames(n), frames(0), '-filter_complex', fade, '-frames:v', n, '-start_number', 0, join(dir, 'j%05d.png'));
      const named = (name, i) => join(dir, `${name}${String(i).padStart(5, '0')}.png`), loop = over ? 'j' : 'f';
      for (let i = 0; i < n; i++) renameSync(named(loop, (i + opens) % n), named('o', i));
      for (let i = 0; i < n; i++) renameSync(named('o', i), named('f', i));
      over = 0;
    }
    const input = over ? [frames(n), frames(0)] : [frames(0)];
    const joined = over ? `${fade}[j];[j]` : '[0:v]';
    const encode = (out, size, quality, preset) => inTurn(() => make(input.flat(), '-filter_complex', `${joined}${size ? `scale=${size}:flags=lanczos,` : ''}scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]`, '-map', '[v]', '-frames:v', n,
      '-c:v', 'libx264', '-preset', preset, quality, '-aq-mode', 3, '-profile:v', 'high', '-g', fps * 10, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', out));
    const big = join(films, `${b.id}.mp4`), small = join(films, `${b.id}-s.mp4`);
    let how = 'crf 16';
    await encode(big, '', ['-crf', 16], quick ? 'veryfast' : 'slow');
    if (!quick && statSync(big).size > HEAVIEST) { // too heavy: as good as fits in that weight, shared out over the film in two passes
      const kbit = Math.floor(HEAVIEST * 0.97 * 8 / 1000 / (n / fps)), log = join(dir, 'pass');
      how = `${kbit} kbit/s, from ${(statSync(big).size / 1048576).toFixed(0)} MB`;
      for (const pass of [1, 2]) await encode(big, '', ['-b:v', `${kbit}k`, '-pass', pass, '-passlogfile', log], 'slow');
    }
    if (!quick) { await encode(small, '960:540', ['-crf', 23], 'slow'); copyFileSync(join(dir, `f${String(over ? n : 0).padStart(5, '0')}.png`), join(shots, `${b.id}.png`)); }
    const mb = (f) => (statSync(f).size / 1048576).toFixed(1);
    console.log(`${b.id}: ${n} frames, ${mb(big)} MB at ${how}${quick ? '' : `, wall ${mb(small)} MB`}${said ? ` (${said})` : ''}`);
  } catch (err) {
    console.error(`${b.id}: ${err.message.split('\n').slice(0, 6).join(' ')}`);
    process.exitCode = 1;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
await Promise.all(Array.from({ length: lanes }, async () => { while (queue.length) await film(queue.shift()); }));
