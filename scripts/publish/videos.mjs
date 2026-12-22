// The small copies of a Preview video, made before it is sent: the whole video
// at its full size, and a short loop of it for the library's cards, which play
// it by themselves. Each is as light as it can be while nobody can tell it from
// the original: the lightest setting whose worst moments still pass is kept,
// and a copy that is not clearly smaller is not used. The loop runs faster than
// the video was filmed, so a card shows more of it in the same seconds, and it
// is made a second time with fewer pixels, for the cards of ordinary screens,
// which show no more than it has. A video whose loops cannot be made faster
// keeps them at the speed filmed; a card then gets the loop cut from the
// original as it is, where no copy of it is worth sending.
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
 * What a card loops: `seconds` of playing, at `speed` times the speed the video
 * was filmed at, so that it holds that many times as much of it: at 1.5, two
 * pictures of every three. It starts `from` seconds in, when the page has come
 * in and shows its first screen. A video no longer than `wholeUpTo` loops whole.
 */
const LOOPS = { from: 2, seconds: 10, speed: 1.5, wholeUpTo: 15 };
/** The speed a video was filmed at: what its loops keep where they cannot be made faster. */
const AS_FILMED = 1;
/**
 * The card's loop, `width` wide. It is scored at `shownAt`, about as wide as a
 * card is on a sharp laptop.
 */
const CARD = { width: 960, shownAt: 704, settings: [21, 19, 17], passes: { mean: 95, worst: 90 } };
/**
 * The card's loop again for small cards: on an ordinary screen a card shows it
 * no wider than `width` of the screen's own pixels, and Promptinspo plays it
 * only there. It is scored at that size.
 */
const SMALL = { width: 480, settings: [21, 19, 17, 15], passes: { mean: 95, worst: 90 } };

/** The piece of the original a loop holds, cut as it is. */
const CUT = 'loop.mp4';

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
  const cardAt = (speed, loop = { ...LOOPS, speed }) => once({ ...CARD, loop }, (dir, whole) => cardLoop(path, whole, dir, tools, loop));
  const smallAt = (speed, loop = { ...LOOPS, speed }) => once({ ...SMALL, loop }, (dir, whole) => smallLoop(path, whole, dir, tools, loop));
  // Both loops go at one speed, so that a card plays a video alike on every screen: faster where the card's loop
  // can be, unless a loop for small cards can be made only at the speed filmed.
  let card = cardAt(LOOPS.speed);
  let small = card && smallAt(LOOPS.speed);
  if (!card || (!small && smallAt(AS_FILMED))) [card, small] = [cardAt(AS_FILMED), smallAt(AS_FILMED)];
  const sizeOf = ({ width, height }) => ({ width, height });
  const sent = {
    full: full ?? filmed(original, () => sizeOf(measured())),
    card: card?.path.endsWith(CUT) ? (filmed(readFileSync(card.path), () => sizeOf(card)) ?? card) : card,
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

/**
 * The card's loop as `loop` says: the lightest copy that looks the same as the piece it holds, played at the
 * loop's speed, and is clearly smaller than it. Where there is none: at the speed filmed, the piece as it is
 * (null where that is the whole video); faster, null, since pictures have to be left out.
 */
function cardLoop(path, { width, height, seconds, bytes }, dir, tools, loop) {
  const isCut = seconds > loop.wholeUpTo;
  const piece = isCut ? join(dir, CUT) : path;
  if (isCut) tools.cut(path, piece, { start: loop.from, seconds: loop.seconds * loop.speed });
  const pieceBytes = isCut ? statSync(piece).size : bytes;
  const faster = loop.speed !== AS_FILMED;
  if (width > CARD.width || faster) {
    const size = sized({ width, height }, Math.min(width, CARD.width));
    for (const setting of CARD.settings) {
      const name = `card-${setting}.mp4`;
      const copy = join(dir, name);
      tools.encode(piece, copy, { ...size, setting, speed: loop.speed });
      const fits = statSync(copy).size <= pieceBytes * CLEARLY_SMALLER;
      if (fits && passes(tools.score(piece, copy, { ...sized({ width, height }, CARD.shownAt), speed: loop.speed }), CARD.passes)) {
        // Only the copy is sent: the piece it was made from is not kept a second time.
        if (isCut) rmSync(piece);
        return { name, ...size };
      }
      rmSync(copy);
      // Heavier settings only make it larger.
      if (!fits) break;
    }
  }
  if (!faster) return isCut ? { name: CUT, width, height } : null;
  if (isCut) rmSync(piece);
  return null;
}

/** The loop for small cards as `loop` says: the lightest copy that looks the same at its size, or null where none does. */
function smallLoop(path, { width, height, seconds }, dir, tools, loop) {
  if (width <= SMALL.width) return null;
  const isCut = seconds > loop.wholeUpTo;
  const piece = isCut ? join(dir, CUT) : path;
  if (isCut) tools.cut(path, piece, { start: loop.from, seconds: loop.seconds * loop.speed });
  const size = sized({ width, height }, SMALL.width);
  let made = null;
  for (const setting of SMALL.settings) {
    const name = `small-${setting}.mp4`;
    const copy = join(dir, name);
    tools.encode(piece, copy, { ...size, setting, speed: loop.speed });
    if (passes(tools.score(piece, copy, { ...size, speed: loop.speed }), SMALL.passes)) {
      made = { name, ...size };
      break;
    }
    rmSync(copy);
  }
  // Only the copy is sent: the piece it was made from is not kept a second time.
  if (isCut) rmSync(piece);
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
  /** `speed` times as fast, with as many pictures a second as it was filmed with: those between are left out. */
  const faster = (speed) => (speed === AS_FILMED ? '' : `setpts=PTS/${speed},fps=source_fps,`);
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
    encode(from, to, { width, height, setting, part, speed = AS_FILMED }) {
      must(['-v', 'error', '-y', ...reads(from, part), '-an', '-vf', `${faster(speed)}${scaled(width, height)}`, '-c:v', 'libx264', '-preset', 'slower', '-crf', String(setting),
        '-color_range', 'pc', '-movflags', '+faststart', to]);
    },
    /** A piece of the video, untouched. It starts at the last full picture up to `start`; the recordings have one every two seconds. */
    cut(from, to, part) {
      must(['-v', 'error', '-y', ...reads(from, part), '-an', '-c', 'copy', '-avoid_negative_ts', 'make_zero', '-movflags', '+faststart', to]);
    },
    /** Scored against what it was made from (or the part of it) played at the copy's `speed`, both shown at the size given. */
    score(original, copy, { width, height, part, speed = AS_FILMED }) {
      const dir = join(copy, '..');
      const log = `${copy.slice(dir.length + 1)}.json`;
      const same = `${scaled(width, height)},settb=AVTB,setpts=PTS-STARTPTS`;
      must(['-v', 'error', '-i', copy, ...reads(original, part), '-lavfi',
        `[0:v]${same}[a];[1:v]${faster(speed)}${same}[b];[a][b]libvmaf=n_threads=4:log_fmt=json:log_path=${log}`, '-f', 'null', '-'], dir);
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
