// The small copies of a Preview video, made before it is sent: the whole video
// at its full size, and the whole of it again as loops for the library's cards,
// which play by themselves. Each is as light as it can be while nobody can tell
// it from the original: the lightest setting whose worst moments still pass is
// kept, and a copy that is not clearly smaller is not used. A loop is made for
// each speed a card may play at: as filmed, one and a half times and twice as
// fast. A loop holds the whole video. Promptinspo's Admin picks one speed for
// every card, and a card brings in only that speed's file. Each loop is made a
// second time with fewer pixels, for the cards of ordinary screens, which show
// no more than it has. Where no loop for a speed looks the same and is clearly
// lighter than the video, none is sent, and the card plays the video itself
// that fast. Where that would have a phone bring in more than a phone's line
// should carry, a third loop is made for phones: as much of the video, from its
// start, as fits. Promptinspo plays it on phones only.
// An opened design plays the whole video at its full size, at one of the same
// three speeds. As filmed that is the video sent; for each faster speed one more
// file is made at full size, so that a faster video asks no more of a line, nor
// of a computer, than it must. Where none is clearly lighter than the video, the
// opened design plays the video itself that fast.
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
 * What an opened design plays at a speed faster than filmed: the whole video at its full size and to the same
 * bar, judged against the video played that fast. With fewer pictures to hold it is far lighter than the video,
 * so its settings go finer: a busy video looks the same only then.
 */
const OPENED = { ...FULL, settings: [...FULL.settings, 15, 13] };
/**
 * The speeds the copies are made for, 1 as the video was filmed. A faster copy holds more of the video in
 * the same seconds: at 1.5, two pictures of every three; at 2, every second one. It has as many pictures a
 * second as the video.
 */
const SPEEDS = [1, 1.5, 2];
/**
 * The card's loop, `width` wide. It is scored at `shownAt`, about as wide as a
 * card is on a sharp laptop.
 */
const CARD = { name: 'card', width: 960, shownAt: 704, settings: [21, 19, 17, 15, 13], passes: { mean: 95, worst: 90 } };
/**
 * The card's loop again for small cards: on an ordinary screen a card shows it
 * no wider than `width` of the screen's own pixels, and Promptinspo plays it
 * only there. It is scored at that size. Its settings go finer than the card's: a few busy videos look the same
 * only then, and without this loop an ordinary screen's card would bring in the whole video.
 */
const SMALL = { name: 'small', width: 480, shownAt: 480, settings: [21, 19, 17, 15, 13, 11], passes: { mean: 95, worst: 90 } };
/**
 * The loop for phones, made only where a phone's card would otherwise bring in more than `atMost` bytes: the
 * card's whole loop, or the video itself where it has none. Promptinspo cannot tell what line a phone is on,
 * so every phone counts as on mobile data. It holds the start of the video: it is cut shorter from its end, to a
 * little under what fits, and never to less than SHORTEST seconds of playing. Its size and its bar are the
 * card's, since a phone's screen is sharp.
 */
const PHONE = { ...CARD, name: 'phone', atMost: 16_000_000 };
const SHORTEST = 4;
const UNDER = 0.97;

/** Whether a copy with these scores looks the same as the original. */
const passes = (score, bar) => score.mean >= bar.mean && score.worst >= bar.worst;
/** Both sides even, as H.264 needs. */
const sized = ({ width, height }, w) => ({ width: w, height: w === width ? height : 2 * Math.round((height * w) / width / 2) });

/** How a video that goes as it was filmed is made to play on: changed when plays-on.mjs writes something else. */
const FILMED = { playsOn: 1 };

/**
 * { full, opened, loops }. `full` is { path, width, height }, or null where the original serves better as it is.
 * `opened` has one { speed, video } for each speed faster than filmed: `video` is what an opened design plays at
 * it, { path, width, height }, or null where it plays the video itself that fast.
 * `loops` has one { speed, card, small, phone } for each speed, each of the three { path, width, height } or
 * null: `card` where the card plays the video itself that fast, `small` and `phone` where the card plays what
 * it would without them.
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
  const full = once(FULL, (dir, whole) => fullCopy(path, whole, dir, tools, FULL));
  const sizeOf = ({ width, height }) => ({ width, height });
  const sent = full ?? filmed(original, () => sizeOf(measured()));
  const bytesOf = (copy) => statSync(copy.path).size;
  /** A copy, if it is clearly smaller than `otherwise`: what the card plays without it. */
  const worthIt = (copy, otherwise) => (copy && bytesOf(copy) <= otherwise * CLEARLY_SMALLER ? copy : null);
  const whole = sent ? bytesOf(sent) : original.length;
  const opened = SPEEDS.filter((speed) => speed > 1).map((speed) => ({
    speed,
    video: worthIt(once({ ...OPENED, opened: speed }, (dir, whole) => fullCopy(path, whole, dir, tools, OPENED, speed)), whole),
  }));
  const loops = SPEEDS.map((speed) => {
    const made = (size) => once({ ...size, loop: { speed, shortest: SHORTEST, under: UNDER } }, (dir, whole) => loop(path, whole, dir, tools, size, speed));
    const card = worthIt(made(CARD), whole);
    /** What a card brings in where it shows more pixels than the small loop has, as a phone's does. */
    const sharp = card ? bytesOf(card) : whole;
    return { speed, card, small: worthIt(made(SMALL), sharp), phone: sharp > PHONE.atMost ? worthIt(made(PHONE), sharp) : null };
  });
  return { full: sent, opened, loops };
}

/** The whole video at its own size, made to play at `speed` if one is given, or null where no copy is worth it. */
function fullCopy(path, { width, height, seconds, bytes }, dir, tools, { settings, passes: bar, parts: tried }, speed) {
  const size = { width, height, speed };
  // Each part plays as long at any speed.
  const lasts = tried.seconds * (speed ?? 1);
  const parts = seconds > 2 * lasts * tried.at.length
    ? tried.at.map((share) => ({ start: Math.round(seconds * share - lasts / 2), seconds: lasts }))
    : [];
  const passesOnPart = (setting) => (part, i) => {
    const copy = join(dir, `full-${setting}-part${i + 1}.mp4`);
    tools.encode(path, copy, { ...size, setting, part });
    const score = tools.score(path, copy, { ...size, part });
    rmSync(copy);
    return passes(score, bar);
  };
  for (const setting of settings) {
    if (!parts.every(passesOnPart(setting))) continue;
    const name = `full-${setting}.mp4`;
    const copy = join(dir, name);
    tools.encode(path, copy, { ...size, setting });
    // Heavier settings only make it larger: the original serves better.
    if (statSync(copy).size > bytes * CLEARLY_SMALLER) break;
    if (passes(tools.score(path, copy, size), bar)) return { name, width, height };
  }
  return null;
}

/**
 * The video as a loop of one `size` (CARD, SMALL or PHONE) at `speed`: the lightest copy that looks the same as
 * the video played that fast, at the size a card shows it. It holds the whole video, or, where the size has an
 * `atMost` and that would weigh more, its start: as many seconds as fit, fewer again at each heavier setting.
 * Null where no copy looks the same, where the video is no wider than the loop would be and plays as filmed, or
 * where the whole loop is no lighter than the video, since heavier settings only make it larger.
 */
function loop(path, { width, height, seconds, bytes }, dir, tools, size, speed) {
  const atMost = size.atMost ?? Infinity;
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
      if (weighs <= atMost) {
        const lighter = part || weighs <= bytes * CLEARLY_SMALLER;
        if (lighter && passes(tools.score(path, copy, { ...shown, speed, part }), size.passes)) return { name, ...made };
        // What was tried is not kept.
        rmSync(copy);
        if (!lighter) return null;
        break;
      }
      rmSync(copy);
      // To the half second, and at least half a second shorter.
      held = Math.min(held - 0.5, Math.floor(((held * atMost) / weighs) * UNDER * 2) / 2);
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
  /** A loop, or an opened design's faster video: `speed` times as fast, with as many pictures a second as it was filmed with: those between are left out. */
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
    /** Scored against what it was made from (or the part of it), played at the copy's `speed` if it has one, both shown at the size given. */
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
