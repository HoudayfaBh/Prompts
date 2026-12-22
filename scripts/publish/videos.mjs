// The small copies of a Preview video, made before it is sent: the whole video
// at its full size, and a short loop of it for the library's cards, which play
// it by themselves. Each is as light as it can be while nobody can tell it from
// the original: the lightest setting whose worst moments still pass is kept,
// and a copy that is not clearly smaller is not used. A card then gets the loop
// cut from the original as it is. The loop is made a second time with fewer
// pixels, for the cards of ordinary screens, which show no more than it has.
// What goes as it was filmed, whole or cut, is sent with the note that lets a
// browser play it on after a wait (plays-on.mjs). Made once for each video,
// then kept in node_modules/.cache. The originals are never changed.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { at } from './paths.mjs';
import { playsOn } from './plays-on.mjs';

/** A copy is used only if it is at most this share of what it was made from. */
const CLEARLY_SMALLER = 0.9;
/**
 * The whole video. `settings` are x264's CRF, lightest first (lower is heavier
 * and closer); `passes` is VMAF, 0 to 100: the average frame, and the worst one
 * in a hundred. A setting is first tried on short `parts`: how long, and where.
 */
const FULL = { settings: [23, 21, 19, 17], passes: { mean: 95, worst: 93 }, parts: { seconds: 2, at: [0.15, 0.5, 0.85] } };
/**
 * The card's loop: `seconds` of the video from `from`, when the page has come in
 * and shows its first screen. A video no longer than `wholeUpTo` loops whole.
 * It is scored at `shownAt`, about as wide as a card is on a sharp laptop.
 */
const CARD = { from: 2, seconds: 10, wholeUpTo: 15, width: 960, shownAt: 704, settings: [21, 19, 17], passes: { mean: 95, worst: 90 } };
/**
 * The card's loop again for small cards: on an ordinary screen a card shows it
 * no wider than `width` of the screen's own pixels, and Promptinspo plays it
 * only there. It is scored at that size. `loop` is which part of the video
 * it holds: the card's.
 */
const SMALL = { width: 480, settings: [21, 19, 17, 15], passes: { mean: 95, worst: 90 }, loop: { from: CARD.from, seconds: CARD.seconds, wholeUpTo: CARD.wholeUpTo } };

/** The loop cut from the original as it is. */
const LOOP = 'loop.mp4';

/** Whether a copy with these scores looks the same as the original. */
const passes = (score, bar) => score.mean >= bar.mean && score.worst >= bar.worst;
/** Both sides even, as H.264 needs. */
const sized = ({ width, height }, w) => ({ width: w, height: w === width ? height : 2 * Math.round((height * w) / width / 2) });

/** How a video that goes as it was filmed is made to play on: changed when plays-on.mjs writes something else. */
const FILMED = { playsOn: 1 };

/**
 * { full, card, small }: each { path, width, height }, or null where the original
 * serves better as it is (for `small`: where the card plays what it would
 * without it). Throws if the video cannot be read or the tools are missing.
 */
export function smallCopies(path, { cacheDir = at('node_modules/.cache/promptinspo/videos'), tools = ffmpegTools(), say = () => {} } = {}) {
  const original = readFileSync(path);
  let video;
  const measured = () => (video ??= { ...tools.measure(path), bytes: original.length });
  let told = false;
  /** Said once, and only before work that takes minutes. */
  const tell = () => {
    if (!told) say('making the small copies of its video (a few minutes, once for each video)');
    told = true;
  };
  /** What `make` answers for these bytes, kept until they or the recipe change. */
  const kept = (bytes, recipe, make) => {
    const id = createHash('sha256').update(bytes).update(JSON.stringify([recipe, CLEARLY_SMALLER])).digest('hex').slice(0, 20);
    const dir = join(cacheDir, id);
    const listing = join(dir, 'copy.json');
    const named = (copy) => copy && { path: join(dir, copy.name), width: copy.width, height: copy.height };
    if (existsSync(listing)) {
      const kept = named(JSON.parse(readFileSync(listing, 'utf8')));
      if (!kept || existsSync(kept.path)) return kept;
    }
    mkdirSync(dir, { recursive: true });
    const copy = make(dir);
    // Written last and in one step: a run cut short starts over.
    writeFileSync(`${listing}.part`, JSON.stringify(copy));
    renameSync(`${listing}.part`, listing);
    return named(copy);
  };
  const once = (recipe, make) => kept(original, recipe, (dir) => (tell(), make(dir, measured())));
  /** The video in `bytes`, as filmed, playing on after a wait; null where it does already, or cannot be made to. */
  const filmed = (bytes, size) =>
    kept(bytes, FILMED, (dir) => {
      let noted;
      try {
        noted = playsOn(bytes);
      } catch (err) {
        say(`its video goes as it was filmed, and may freeze while it loads: ${err.message}`);
        return null;
      }
      if (noted === bytes) return null;
      writeFileSync(join(dir, 'filmed.mp4'), noted);
      return { name: 'filmed.mp4', ...size() };
    });
  const full = once(FULL, (dir, whole) => fullCopy(path, whole, dir, tools));
  const card = once(CARD, (dir, whole) => cardLoop(path, whole, dir, tools));
  const small = once(SMALL, (dir, whole) => smallLoop(path, whole, dir, tools));
  const sizeOf = ({ width, height }) => ({ width, height });
  const sent = {
    full: full ?? filmed(original, () => sizeOf(measured())),
    card: card?.path.endsWith(LOOP) ? (filmed(readFileSync(card.path), () => sizeOf(card)) ?? card) : card,
  };
  /** What a card plays without the small loop. */
  const otherwise = statSync((sent.card ?? sent.full)?.path ?? path).size;
  return { ...sent, small: small && statSync(small.path).size <= otherwise * CLEARLY_SMALLER ? small : null };
}

/** The whole video at its own size, or null where no copy is worth it. */
function fullCopy(path, { width, height, seconds, bytes }, dir, tools) {
  const { settings, parts: tried } = FULL;
  const size = { width, height };
  const parts = seconds > 2 * tried.seconds * tried.at.length
    ? tried.at.map((share) => ({ start: Math.round(seconds * share - tried.seconds / 2), seconds: tried.seconds }))
    : [];
  const passesOnPart = (setting) => (part, i) => {
    const copy = join(dir, `full-${setting}-part${i + 1}.mp4`);
    tools.encode(path, copy, { ...size, setting, part });
    const score = tools.score(path, copy, { ...size, part });
    rmSync(copy);
    return passes(score, FULL.passes);
  };
  for (const setting of settings) {
    if (!parts.every(passesOnPart(setting))) continue;
    const name = `full-${setting}.mp4`;
    const copy = join(dir, name);
    tools.encode(path, copy, { ...size, setting });
    // Heavier settings only make it larger: the original serves better.
    if (statSync(copy).size > bytes * CLEARLY_SMALLER) break;
    if (passes(tools.score(path, copy, size), FULL.passes)) return { name, ...size };
  }
  return null;
}

/** The card's loop, or null where the whole video is short and no copy is worth it. */
function cardLoop(path, { width, height, seconds, bytes }, dir, tools) {
  const isCut = seconds > CARD.wholeUpTo;
  const loop = isCut ? join(dir, LOOP) : path;
  if (isCut) tools.cut(path, loop, { start: CARD.from, seconds: CARD.seconds });
  const loopBytes = isCut ? statSync(loop).size : bytes;
  if (width > CARD.width) {
    const size = sized({ width, height }, CARD.width);
    for (const setting of CARD.settings) {
      const name = `card-${setting}.mp4`;
      const copy = join(dir, name);
      tools.encode(loop, copy, { ...size, setting });
      if (statSync(copy).size > loopBytes * CLEARLY_SMALLER) break;
      if (passes(tools.score(loop, copy, sized({ width, height }, CARD.shownAt)), CARD.passes)) return { name, ...size };
    }
  }
  return isCut ? { name: LOOP, width, height } : null;
}

/** The loop for small cards: the lightest copy that looks the same at its size, or null where none does. */
function smallLoop(path, { width, height, seconds }, dir, tools) {
  if (width <= SMALL.width) return null;
  const isCut = seconds > SMALL.loop.wholeUpTo;
  const loop = isCut ? join(dir, LOOP) : path;
  if (isCut) tools.cut(path, loop, { start: SMALL.loop.from, seconds: SMALL.loop.seconds });
  const size = sized({ width, height }, SMALL.width);
  let made = null;
  for (const setting of SMALL.settings) {
    const name = `small-${setting}.mp4`;
    const copy = join(dir, name);
    tools.encode(loop, copy, { ...size, setting });
    if (passes(tools.score(loop, copy, size), SMALL.passes)) {
      made = { name, ...size };
      break;
    }
    rmSync(copy);
  }
  // Only the copy is sent: the cut it was made from is not kept a second time.
  if (isCut) rmSync(loop);
  return made;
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
    /** A piece of the video, untouched. It starts at the last full picture up to `start`; the recordings have one every two seconds. */
    cut(from, to, part) {
      must(['-v', 'error', '-y', ...reads(from, part), '-an', '-c', 'copy', '-avoid_negative_ts', 'make_zero', '-movflags', '+faststart', to]);
    },
    /** Scored against what it was made from (or the part of it), both shown at the size given. */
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
