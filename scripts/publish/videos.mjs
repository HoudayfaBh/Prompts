// The small copies of a Preview video, made before it is sent: the whole video
// at its full size, and the whole of it again as loops for the library's cards,
// which play by themselves. Each is as light as it can be while nobody can tell
// it from the original: the lightest setting whose worst moments still pass is
// kept, and a copy that is not clearly smaller is not used. A loop is made for
// each speed a card may play at: as filmed, one and a half times and twice as
// fast. A loop holds the whole video unless that would weigh more than a card
// should bring in: then it holds as much of the video, from its start, as fits. Promptinspo's Admin picks one speed for every card, and a card brings in
// only that speed's file. Each loop is made a second time with fewer pixels, for
// the cards of ordinary screens, which show no more than it has. Where no loop
// for a speed looks the same and is clearly lighter than the video, none is
// sent, and the card plays the video itself that fast.
// What goes as it was filmed is sent with the note that lets a browser play it
// on after a wait (plays-on.mjs). Made once for each video, then kept in
// node_modules/.cache. The originals are never changed.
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
 * The speeds a card's loops are made for, 1 as the video was filmed. A faster loop holds more of the video in
 * the same seconds: at 1.5, two pictures of every three; at 2, every second one. It has as many pictures a
 * second as the video.
 */
const SPEEDS = [1, 1.5, 2];
/**
 * The card's loop, `width` wide. It is scored at `shownAt`, about as wide as a
 * card is on a sharp laptop.
 */
const CARD = { name: 'card', width: 960, shownAt: 704, settings: [21, 19, 17, 15, 13], passes: { mean: 95, worst: 90 }, atMost: 8_000_000 };
/**
 * The card's loop again for small cards: on an ordinary screen a card shows it
 * no wider than `width` of the screen's own pixels, and Promptinspo plays it
 * only there. It is scored at that size. Its settings go finer than the card's: a few busy videos look the same
 * only then, and without this loop an ordinary screen's card would bring in the whole video.
 */
const SMALL = { name: 'small', width: 480, shownAt: 480, settings: [21, 19, 17, 15, 13, 11], passes: { mean: 95, worst: 90 }, atMost: 4_000_000 };
/**
 * A loop weighs `atMost` bytes at the most: measured on the library's first screen (2026-12-23), whole loops of
 * its busiest videos made a 15 Mbps line take 24 seconds to set every card moving, where it took 8.5. A heavier
 * one is cut shorter from its end, to a little under what would fit, and never to less than this many seconds
 * of playing.
 */
const SHORTEST = 4;
const UNDER = 0.97;

/** Whether a copy with these scores looks the same as the original. */
const passes = (score, bar) => score.mean >= bar.mean && score.worst >= bar.worst;
/** Both sides even, as H.264 needs. */
const sized = ({ width, height }, w) => ({ width: w, height: w === width ? height : 2 * Math.round((height * w) / width / 2) });

/** How a video that goes as it was filmed is made to play on: changed when plays-on.mjs writes something else. */
const FILMED = { playsOn: 1 };

/**
 * { full, loops }. `full` is { path, width, height }, or null where the original serves better as it is.
 * `loops` has one { speed, card, small } for each speed, each of the two { path, width, height } or null:
 * `card` where the card plays the video itself that fast, `small` where the card plays what it would without it.
 * Throws if the video cannot be read or the tools are missing.
 */
export function smallCopies(path, { cacheDir = at('node_modules/.cache/promptinspo/videos'), tools = ffmpegTools(), say = () => {} } = {}) {
  const original = readFileSync(path);
  let video;
  const measured = () => (video ??= { ...tools.measure(path), bytes: original.length });
  let told = false;
  /** Said once, and only before work that takes minutes. */
  const tell = () => {
    if (!told) say('making the small copies of its video (several minutes, once for each video)');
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
  const sizeOf = ({ width, height }) => ({ width, height });
  const sent = full ?? filmed(original, () => sizeOf(measured()));
  const bytesOf = (copy) => statSync(copy.path).size;
  /** A copy, if it is clearly smaller than `otherwise`: what the card plays without it. */
  const worthIt = (copy, otherwise) => (copy && bytesOf(copy) <= otherwise * CLEARLY_SMALLER ? copy : null);
  const whole = sent ? bytesOf(sent) : original.length;
  const loops = SPEEDS.map((speed) => {
    const made = (size) => once({ ...size, loop: { speed, shortest: SHORTEST, under: UNDER } }, (dir, whole) => loop(path, whole, dir, tools, size, speed));
    const card = worthIt(made(CARD), whole);
    return { speed, card, small: worthIt(made(SMALL), card ? bytesOf(card) : whole) };
  });
  return { full: sent, loops };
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
 * The video as a loop of one `size` (CARD or SMALL) at `speed`: the lightest copy that looks the same as the
 * video played that fast, at the size a card shows it. It holds the whole video, or, where that would weigh more
 * than the size allows, its start: as many seconds as fit, fewer again at each heavier setting. Null where no
 * copy looks the same, where the video is no wider than the loop would be and plays as filmed, or where the
 * whole loop is no lighter than the video, since heavier settings only make it larger.
 */
function loop(path, { width, height, seconds, bytes }, dir, tools, size, speed) {
  if (width <= size.width && (speed === 1 || size === SMALL)) return null;
  const made = sized({ width, height }, Math.min(width, size.width));
  const shown = sized({ width, height }, Math.min(width, size.shownAt));
  /** How many seconds of the video the loop holds. */
  let held = seconds;
  for (const setting of size.settings) {
    const name = `${size.name}-${setting}.mp4`;
    const copy = join(dir, name);
    for (;;) {
      const part = held < seconds ? { start: 0, seconds: held } : undefined;
      tools.encode(path, copy, { ...made, setting, speed, part });
      const weighs = statSync(copy).size;
      if (weighs <= size.atMost) {
        const lighter = part || weighs <= bytes * CLEARLY_SMALLER;
        if (lighter && passes(tools.score(path, copy, { ...shown, speed, part }), size.passes)) return { name, ...made };
        // What was tried is not kept.
        rmSync(copy);
        if (!lighter) return null;
        break;
      }
      rmSync(copy);
      // To the half second, and at least half a second shorter.
      held = Math.min(held - 0.5, Math.floor(((held * size.atMost) / weighs) * UNDER * 2) / 2);
      if (held < SHORTEST * speed) return null;
    }
  }
  return null;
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
  /** A loop: `speed` times as fast, with as many pictures a second as it was filmed with: those between are left out. */
  const faster = (speed) => (speed === undefined ? '' : `setpts=PTS/${speed},fps=source_fps,`);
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
    encode(from, to, { width, height, setting, part, speed }) {
      must(['-v', 'error', '-y', ...reads(from, part), '-an', '-vf', `${faster(speed)}${scaled(width, height)}`, '-c:v', 'libx264', '-preset', 'slower', '-crf', String(setting),
        '-color_range', 'pc', '-movflags', '+faststart', to]);
    },
    /** Scored against what it was made from (or the part of it), played at the loop's `speed` if it is one, both shown at the size given. */
    score(original, copy, { width, height, part, speed }) {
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
