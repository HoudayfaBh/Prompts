import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { recording } from './plays-on.fixture.mjs';
import { playsOn } from './plays-on.mjs';
import { smallCopies } from './videos.mjs';

/**
 * A 1000-byte video of 20 seconds, and tools that cut a 600-byte loop from it and make copies of the sizes and
 * scores given by width and setting. `onParts` is the score on its short parts,
 * when it differs from the whole copy's. `filmed` is what the video and its loop hold: nothing a player
 * could read, unless given.
 */
function given(t, copies, { seconds = 20, filmed = { video: Buffer.alloc(1000), loop: Buffer.alloc(600) } } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'promptinspo-videos-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const video = join(dir, 'pigment.mp4');
  writeFileSync(video, filmed.video);
  const whole = [];
  const parts = [];
  const cuts = [];
  const name = (path) => path.match(/(full|card)-\d+/)[0];
  const tools = {
    measure: () => ({ width: 1440, height: 900, seconds }),
    cut(_, to, part) {
      cuts.push(part);
      writeFileSync(to, filmed.loop);
    },
    encode(_, to, { width, height, part }) {
      if (part) parts.push(part);
      else whole.push(`${name(to)} ${width}x${height}`);
      writeFileSync(to, Buffer.alloc(copies[name(to)].bytes));
    },
    score(_, copy, { part }) {
      const { score, onParts = score } = copies[name(copy)];
      const value = part ? onParts : score;
      return { mean: value, worst: value };
    },
  };
  const said = [];
  return { video, whole, parts, cuts, said, run: () => smallCopies(video, { cacheDir: join(dir, 'cache'), tools, say: (m) => said.push(m) }) };
}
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

test('a card loops ten seconds of the video, once its first screen is in', (t) => {
  const { cuts, run } = given(t, { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good } });
  run();
  assert.deepEqual(cuts, [{ start: 2, seconds: 10 }]);
});

test('a video of fifteen seconds or less loops whole', (t) => {
  const copies = { 'full-23': { bytes: 950, score: good }, 'card-21': { bytes: 700, score: good } };
  const { cuts, run } = given(t, copies, { seconds: 15 });
  assert.match(run().card.path, /card-21\.mp4$/);
  assert.deepEqual(cuts, []);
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
  assert.deepEqual(given(t, copies, { seconds: 9 }).run(), { full: null, card: null });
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
  assert.deepEqual(run(), { full, card });
});

test('a video that cannot be made to play on goes as it was filmed, and the designer is told', (t) => {
  const { said, run } = given(t, { ...Object.fromEntries([23, 21, 19, 17].map((s) => [`full-${s}`, { bytes: 100, score: poor }])), ...poorCards });
  const { full, card } = run();
  assert.equal(full, null);
  assert.match(card.path, /loop\.mp4$/);
  assert.equal(said.filter((m) => /goes as it was filmed/.test(m)).length, 2);
});

test('a video’s copies are made once', (t) => {
  const { whole, run } = given(t, { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good } });
  const first = run();
  assert.deepEqual(run(), first);
  assert.equal(whole.length, 2);
});

test('the designer is told of the minutes of work once, and not when nothing is left to make', (t) => {
  const { said, run } = given(t, { 'full-23': { bytes: 300, score: good }, 'card-21': { bytes: 100, score: good } });
  run();
  run();
  assert.equal(said.filter((m) => /a few minutes/.test(m)).length, 1);
});
