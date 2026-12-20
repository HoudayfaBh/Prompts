// The small copies of a Preview video, made before it is sent: one at its full
// size, and one for the library's cards, which play it by themselves. Each is
// as light as it can be while nobody can tell it from the original: the
// lightest setting whose worst moments still pass is kept, and a copy that is
// not clearly smaller is not used. The setting is found on short parts of the
// video, then the whole copy is made and scored from end to end. Made once for
// each video, then kept in node_modules/.cache. The originals are never changed.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { at } from './paths.mjs';

/** The card's copy is this wide: more than a card shows, except on most phones. */
export const CARD_WIDTH = 960;
/** Settings tried, lightest first (x264's CRF: lower is heavier and closer). */
const SETTINGS = [23, 21, 19, 17];
/** VMAF, 0 to 100: the average frame, and the worst one in a hundred. */
const PASSES = { mean: 95, worst: 93 };
/** A copy is used only if it is at most this share of the original. */
const CLEARLY_SMALLER = 0.9;
/** The parts a setting is first tried on: how long, and where in the video. */
const PARTS = { seconds: 2, at: [0.15, 0.5, 0.85] };
/** Changes whenever the above does, so old copies are made again. */
const RECIPE = JSON.stringify({ CARD_WIDTH, SETTINGS, PASSES, CLEARLY_SMALLER, PARTS, v: 2 });

/** Whether a copy with these scores looks the same as the original. */
export const passes = (score) => score.mean >= PASSES.mean && score.worst >= PASSES.worst;

/**
 * { full, card }: each { path, width, height }, or null where the original
 * serves better. Throws if the video cannot be read or the tools are missing.
 */
export function smallCopies(path, { cacheDir = at('node_modules/.cache/promptinspo/videos'), tools = ffmpegTools(), say = () => {} } = {}) {
  const original = readFileSync(path);
  const id = createHash('sha256').update(original).update(RECIPE).digest('hex').slice(0, 20);
  const dir = join(cacheDir, id);
  const listing = join(dir, 'copies.json');
  const named = (copy) => copy && { ...copy, path: join(dir, copy.name) };
  if (existsSync(listing)) {
    const kept = JSON.parse(readFileSync(listing, 'utf8'));
    const copies = { full: named(kept.full), card: named(kept.card) };
    if ([copies.full, copies.card].every((c) => !c || existsSync(c.path))) return copies;
  }

  mkdirSync(dir, { recursive: true });
  const { width, height, seconds } = tools.measure(path);
  const parts = seconds > 2 * PARTS.seconds * PARTS.at.length
    ? PARTS.at.map((share) => ({ start: Math.round(seconds * share - PARTS.seconds / 2), seconds: PARTS.seconds }))
    : [];
  const make = (name, w) => {
    // Both sides even, as H.264 needs.
    const size = { width: w, height: w === width ? height : 2 * Math.round((height * w) / width / 2) };
    const passesOnPart = (setting) => (part, i) => {
      const copy = join(dir, `${name}-${setting}-part${i + 1}.mp4`);
      tools.encode(path, copy, { ...size, setting, part });
      const score = tools.score(path, copy, { ...size, part });
      rmSync(copy);
      return passes(score);
    };
    for (const setting of SETTINGS) {
      if (!parts.every(passesOnPart(setting))) continue;
      const copy = join(dir, `${name}-${setting}.mp4`);
      tools.encode(path, copy, { ...size, setting });
      // Heavier settings only make it larger: the original serves better.
      if (statSync(copy).size > original.length * CLEARLY_SMALLER) break;
      if (passes(tools.score(path, copy, size))) return { name: `${name}-${setting}.mp4`, ...size };
    }
    return null;
  };
  say('making the small copies of its video (a few minutes, once for each video)');
  const full = make('full', width);
  const card = width > CARD_WIDTH ? make('card', CARD_WIDTH) : null;
  // Written last and in one step: a run cut short starts over.
  writeFileSync(`${listing}.part`, JSON.stringify({ full, card }));
  renameSync(`${listing}.part`, listing);
  return { full: named(full), card: named(card) };
}

/** The same work done by ffmpeg, which npm install brings (ffmpeg-static). */
function ffmpegTools() {
  let bin;
  const ffmpeg = (args, cwd) => {
    bin ??= ffmpegPath();
    const ran = spawnSync(bin, ['-hide_banner', '-nostdin', ...args], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (ran.error) throw ran.error;
    return ran;
  };
  const must = (args, cwd) => {
    const ran = ffmpeg(args, cwd);
    if (ran.status !== 0) throw new Error(`ffmpeg failed: ${ran.stderr.trim().split('\n').pop()}`);
  };
  // The recordings use the full range of brightness; it is kept as it is.
  const scaled = (w, h) => `scale=${w}:${h}:flags=lanczos:out_range=pc,format=yuv420p`;
  /** Reads the whole video, or only a part of it. */
  const reads = (path, part) => [...(part ? ['-ss', String(part.start), '-t', String(part.seconds)] : []), '-i', path];
  return {
    measure(path) {
      // With no output named, ffmpeg describes the file and exits with an error.
      const about = ffmpeg(['-i', path]).stderr;
      const size = about.match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
      const length = about.match(/Duration: (\d+):(\d+):([\d.]+)/);
      if (!size || !length) throw new Error('the video could not be read');
      return { width: Number(size[1]), height: Number(size[2]), seconds: length[1] * 3600 + length[2] * 60 + Number(length[3]) };
    },
    encode(from, to, { width, height, setting, part }) {
      must(['-v', 'error', '-y', ...reads(from, part), '-an', '-vf', scaled(width, height), '-c:v', 'libx264', '-preset', 'slower', '-crf', String(setting),
        '-color_range', 'pc', '-movflags', '+faststart', to]);
    },
    /** Scored against the original (or the part it was made from) at the copy's own size. */
    score(original, copy, { width, height, part }) {
      const dir = join(copy, '..');
      const log = `${copy.slice(dir.length + 1)}.json`;
      const same = `${scaled(width, height)},settb=AVTB,setpts=PTS-STARTPTS`;
      must(['-v', 'error', '-i', copy, ...reads(original, part), '-lavfi',
        `[0:v]${same}[a];[1:v]${same}[b];[a][b]libvmaf=n_threads=4:log_fmt=json:log_path=${log}`, '-f', 'null', '-'], dir);
      const frames = JSON.parse(readFileSync(join(dir, log), 'utf8')).frames.map((f) => f.metrics.vmaf).sort((a, b) => a - b);
      return { mean: frames.reduce((sum, v) => sum + v, 0) / frames.length, worst: frames[Math.floor(frames.length / 100)] };
    },
  };
}

function ffmpegPath() {
  let path;
  try {
    path = process.env.FFMPEG_BIN || process.getBuiltinModule('node:module').createRequire(import.meta.url)('ffmpeg-static');
  } catch { /* Not installed: said below. */ }
  if (!path || !existsSync(path)) throw new Error('ffmpeg is missing: run npm install in this repository');
  return path;
}
