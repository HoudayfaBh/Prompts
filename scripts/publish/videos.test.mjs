import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { recording } from './plays-on.fixture.mjs';
import { playsOn } from './plays-on.mjs';
import { smallCopies } from './videos.mjs';

/**
 * A 1000-byte video of 20 seconds, and tools that cut a 600-byte piece from it and make copies of the sizes and
 * scores given by width and setting; `faster card-21` is the copy made for a faster loop. `onParts` is the score
 * on its short parts, when it differs from the whole copy's. `filmed` is what the video and a piece of it hold:
 * nothing a player could read, unless given. No copy for small cards looks the same, and no faster copy does,
 * unless given.
 */
function given(t, copies, { seconds = 20, filmed = { video: Buffer.alloc(1000), loop: Buffer.alloc(600) } } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'promptinspo-videos-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const video = join(dir, 'pigment.mp4');
  writeFileSync(video, filmed.video);
  const unlike = [21, 19, 17, 15].flatMap((s) => [`small-${s}`, `faster small-${s}`, `faster card-${s}`]);
  copies = { ...Object.fromEntries(unlike.map((copy) => [copy, { bytes: 50, score: poor }])), ...copies };
  const whole = [];
  const smalls = [];
  const fasters = [];
  const parts = [];
  const cuts = [];
  const name = (path, speed = 1) => `${speed === 1 ? '' : 'faster '}${path.match(/(full|card|small)-\d+/)[0]}`;
  const tools = {
    measure: () => ({ width: 1440, height: 900, seconds }),
    cut(_, to, part) {
      cuts.push(part);
      writeFileSync(to, filmed.loop);
    },
    encode(_, to, { width, height, part, speed }) {
      const made = name(to, speed);
      if (part) parts.push(part);
      else if (made.startsWith('faster')) fasters.push(`${made} ${width}x${height} at ${speed}`);
      else (made.startsWith('small') ? smalls : whole).push(`${made} ${width}x${height}`);
      writeFileSync(to, Buffer.alloc(copies[made].bytes));
    },
    score(_, copy, { part, speed }) {
      const { score, onParts = score } = copies[name(copy, speed)];
      const value = part ? onParts : score;
      return { mean: value, worst: value };
    },
  };
  const said = [];
  return { video, whole, smalls, fasters, parts, cuts, said, run: () => smallCopies(video, { cacheDir: join(dir, 'cache'), tools, say: (m) => said.push(m) }) };
}
/** How many bytes each copy holds: what tells a faster loop from one at the speed filmed. */
const bytesOf = (...copies) => copies.map((copy) => copy && statSync(copy.path).size);
const good = 98;
const poor = 80;
/** No setting for cards passes. */
const poorCards = Object.fromEntries([21, 19, 17].map((s) => [`card-${s}`, { bytes: 100, score: poor }]));

test('each copy is the lightest one that looks the same, and only that one is made whole', (t) => {
  const { whole, run } = given(t, {
    'full-23': { bytes: 300, score: poor }, 'full-21': { bytes: 500, score: good },
    'card-21': { bytes: 100, score: good },
  });
  const { full, card } = run();
  assert.match(full.path, /full-21\.mp4$/);
  assert.deepEqual([full.width, full.height], [1440, 900]);
  assert.match(card.path, /card-21\.mp4$/);
  assert.deepEqual([card.width, card.height], [960, 600]);
  assert.deepEqual(whole, ['full-21 1440x900', 'card-21 960x600']);
});

test('a copy that passes on its parts but not from end to end gives way to a heavier one', (t) => {
  const { run } = given(t, {
    'full-23': { bytes: 300, score: poor, onParts: good }, 'full-21': { bytes: 500, score: good },
    'card-21': { bytes: 100, score: good },
  });
  assert.match(run().full.path, /full-21\.mp4$/);
});

test('the parts are inside the video, and a short video is tried whole', (t) => {
  const copies = { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good } };
  const long = given(t, copies);
  long.run();
  assert.deepEqual(long.parts.slice(0, 3), [{ start: 2, seconds: 2 }, { start: 9, seconds: 2 }, { start: 16, seconds: 2 }]);
  const short = given(t, copies, { seconds: 9 });
  short.run();
  assert.deepEqual(short.parts, []);
});

test('a card loops ten seconds one and a half times as fast as filmed: fifteen of the video, once its first screen is in, and a small card the same', (t) => {
  const { cuts, fasters, whole, smalls, run } = given(t, {
    'full-23': { bytes: 300, score: good },
    'faster card-21': { bytes: 120, score: poor }, 'faster card-19': { bytes: 130, score: good },
    'faster small-21': { bytes: 40, score: good },
  });
  const { card, small } = run();
  assert.deepEqual(bytesOf(card, small), [130, 40]);
  assert.deepEqual([card.width, card.height, small.width, small.height], [960, 600, 480, 300]);
  assert.deepEqual(cuts, [{ start: 2, seconds: 15 }, { start: 2, seconds: 15 }]);
  assert.deepEqual(fasters, ['faster card-21 960x600 at 1.5', 'faster card-19 960x600 at 1.5', 'faster small-21 480x300 at 1.5']);
  assert.deepEqual([whole, smalls], [['full-23 1440x900'], []], 'no loop is made at the speed filmed');
  assert.deepEqual(readdirSync(join(card.path, '..')).sort(), ['card-19.mp4', 'copy.json'], 'only the loop is kept');
});

test('where the faster loop does not look the same, or is not clearly smaller than the piece it holds, both loops keep the speed filmed: ten seconds of the video', (t) => {
  const asFilmed = { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good }, 'small-21': { bytes: 30, score: good } };
  const unlike = { 'faster small-21': { bytes: 40, score: good } };
  const heavy = { ...unlike, 'faster card-21': { bytes: 560, score: good } };
  for (const faster of [unlike, heavy]) {
    const { cuts, run } = given(t, { ...asFilmed, ...faster });
    const { card, small } = run();
    assert.deepEqual(bytesOf(card, small), [100, 30]);
    assert.deepEqual(cuts, [{ start: 2, seconds: 15 }, { start: 2, seconds: 10 }, { start: 2, seconds: 10 }]);
  }
});

test('a card plays a video at one speed on every screen: where only its loop for small cards cannot be faster, neither is', (t) => {
  const copies = { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good }, 'faster card-21': { bytes: 120, score: good } };
  assert.deepEqual(bytesOf(...Object.values(given(t, { ...copies, 'small-21': { bytes: 30, score: good } }).run())), [300, 100, 30]);
  assert.deepEqual(bytesOf(...Object.values(given(t, copies).run())), [300, 120, null], 'no loop for small cards looks the same at either speed');
});

test('a video of fifteen seconds or less loops whole, faster where it can', (t) => {
  const copies = { 'full-23': { bytes: 950, score: good }, 'card-21': { bytes: 700, score: good } };
  const { cuts, run } = given(t, copies, { seconds: 15 });
  assert.match(run().card.path, /card-21\.mp4$/);
  assert.deepEqual(cuts, []);
  const faster = given(t, { ...copies, 'faster card-21': { bytes: 600, score: good } }, { seconds: 15 });
  assert.deepEqual(bytesOf(faster.run().card), [600]);
  assert.deepEqual(faster.cuts, []);
});

test('a copy that is not clearly smaller is not used: the card gets the loop as it was filmed', (t) => {
  const { run } = given(t, {
    'full-23': { bytes: 950, score: good },
    'card-21': { bytes: 500, score: poor }, 'card-19': { bytes: 560, score: good },
  });
  const { full, card } = run();
  assert.equal(full, null);
  assert.match(card.path, /loop\.mp4$/);
  assert.deepEqual([card.width, card.height], [1440, 900]);
});

test('when no setting looks the same, the original is kept, and the card gets its loop', (t) => {
  const copies = { ...Object.fromEntries([23, 21, 19, 17].map((s) => [`full-${s}`, { bytes: 100, score: poor }])), ...poorCards };
  const long = given(t, copies).run();
  assert.equal(long.full, null);
  assert.match(long.card.path, /loop\.mp4$/);
  assert.deepEqual(given(t, copies, { seconds: 9 }).run(), { full: null, card: null, small: null });
});

test('a small card gets the loop 480 wide: the lightest copy that looks the same at that size', (t) => {
  const { smalls, run } = given(t, {
    'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good },
    'small-21': { bytes: 30, score: poor }, 'small-19': { bytes: 40, score: good },
  });
  const { card, small } = run();
  assert.match(card.path, /card-21\.mp4$/);
  assert.match(small.path, /small-19\.mp4$/);
  assert.deepEqual([small.width, small.height], [480, 300]);
  assert.deepEqual(smalls, ['small-21 480x300', 'small-19 480x300']);
  assert.deepEqual(readdirSync(join(small.path, '..')).sort(), ['copy.json', 'small-19.mp4'], 'what was tried is not kept');
});

test('no loop for small cards is sent when none looks the same, or when it is not clearly smaller than what the card plays', (t) => {
  const copies = { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good } };
  assert.equal(given(t, copies).run().small, null);
  assert.equal(given(t, { ...copies, 'small-21': { bytes: 95, score: good } }).run().small, null);
  assert.match(given(t, { ...copies, 'small-21': { bytes: 90, score: good } }).run().small.path, /small-21\.mp4$/);
});

test('a short video whose card plays it as it was filmed can still bring a loop for small cards', (t) => {
  const copies = { ...Object.fromEntries([23, 21, 19, 17].map((s) => [`full-${s}`, { bytes: 100, score: poor }])), ...poorCards, 'small-21': { bytes: 200, score: good } };
  const { cuts, run } = given(t, copies, { seconds: 9 });
  const { full, card, small } = run();
  assert.deepEqual([full, card], [null, null]);
  assert.match(small.path, /small-21\.mp4$/);
  assert.deepEqual(cuts, []);
});

test('a video and a loop that go as they were filmed are sent playing on after a wait', (t) => {
  const copies = { ...Object.fromEntries([23, 21, 19, 17].map((s) => [`full-${s}`, { bytes: 100, score: poor }])), ...poorCards };
  // Two recordings of different lengths, so that each is told from the other.
  const filmed = { video: Buffer.concat([recording(), Buffer.alloc(400)]), loop: recording() };
  const { video, run } = given(t, copies, { filmed });
  const { full, card } = run();
  assert.deepEqual(readFileSync(full.path), playsOn(filmed.video));
  assert.deepEqual(readFileSync(card.path), playsOn(filmed.loop));
  assert.deepEqual([full.width, full.height, card.width, card.height], [1440, 900, 1440, 900]);
  assert.deepEqual(readFileSync(video), filmed.video, 'the original is not changed');
  assert.deepEqual(run(), { full, card, small: null });
});

test('a video that cannot be made to play on goes as it was filmed, and the designer is told', (t) => {
  const { said, run } = given(t, { ...Object.fromEntries([23, 21, 19, 17].map((s) => [`full-${s}`, { bytes: 100, score: poor }])), ...poorCards });
  const { full, card } = run();
  assert.equal(full, null);
  assert.match(card.path, /loop\.mp4$/);
  assert.equal(said.filter((m) => /goes as it was filmed/.test(m)).length, 2);
});

test('a video’s copies are made once', (t) => {
  const { whole, smalls, run } = given(t, { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good }, 'small-21': { bytes: 30, score: good } });
  const first = run();
  assert.deepEqual(run(), first);
  assert.deepEqual([whole.length, smalls.length], [2, 1]);
});

test('the designer is told of the minutes of work once, and not when nothing is left to make', (t) => {
  const { said, run } = given(t, { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good } });
  run();
  run();
  assert.equal(said.filter((m) => /a few minutes/.test(m)).length, 1);
});
