import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { smallCopies } from './videos.mjs';

/**
 * A 1000-byte video of 20 seconds, and tools that make copies of the sizes and
 * scores given by width and setting. `onParts` is the score on its short parts,
 * when it differs from the whole copy's.
 */
function given(t, copies, { seconds = 20 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'promptinspo-videos-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const video = join(dir, 'pigment.mp4');
  writeFileSync(video, Buffer.alloc(1000));
  const whole = [];
  const parts = [];
  const name = (path) => path.match(/(full|card)-\d+/)[0];
  const tools = {
    measure: () => ({ width: 1440, height: 900, seconds }),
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
  return { whole, parts, run: () => smallCopies(video, { cacheDir: join(dir, 'cache'), tools }) };
}
const good = 98;
const poor = 80;

test('each copy is the lightest one that looks the same, and only that one is made whole', (t) => {
  const { whole, run } = given(t, {
    'full-23': { bytes: 300, score: poor }, 'full-21': { bytes: 500, score: good },
    'card-23': { bytes: 100, score: good },
  });
  const { full, card } = run();
  assert.match(full.path, /full-21\.mp4$/);
  assert.deepEqual([full.width, full.height], [1440, 900]);
  assert.match(card.path, /card-23\.mp4$/);
  assert.deepEqual([card.width, card.height], [960, 600]);
  assert.deepEqual(whole, ['full-21 1440x900', 'card-23 960x600']);
});

test('a copy that passes on its parts but not from end to end gives way to a heavier one', (t) => {
  const { run } = given(t, {
    'full-23': { bytes: 300, score: poor, onParts: good }, 'full-21': { bytes: 500, score: good },
    'card-23': { bytes: 100, score: good },
  });
  assert.match(run().full.path, /full-21\.mp4$/);
});

test('the parts are inside the video, and a short video is tried whole', (t) => {
  const copies = { 'full-23': { bytes: 300, score: good }, 'card-23': { bytes: 100, score: good } };
  const long = given(t, copies);
  long.run();
  assert.deepEqual(long.parts.slice(0, 3), [{ start: 2, seconds: 2 }, { start: 9, seconds: 2 }, { start: 16, seconds: 2 }]);
  const short = given(t, copies, { seconds: 9 });
  short.run();
  assert.deepEqual(short.parts, []);
});

test('a copy that is not clearly smaller is not used', (t) => {
  const { run } = given(t, {
    'full-23': { bytes: 950, score: good },
    'card-23': { bytes: 600, score: poor }, 'card-21': { bytes: 1200, score: good },
  });
  assert.deepEqual(run(), { full: null, card: null });
});

test('when no setting looks the same, the original is kept', (t) => {
  const { run } = given(t, Object.fromEntries(['full', 'card'].flatMap((c) => [23, 21, 19, 17].map((s) => [`${c}-${s}`, { bytes: 100, score: poor }]))));
  assert.deepEqual(run(), { full: null, card: null });
});

test('a video’s copies are made once', (t) => {
  const { whole, run } = given(t, { 'full-23': { bytes: 300, score: good }, 'card-23': { bytes: 100, score: good } });
  const first = run();
  assert.deepEqual(run(), first);
  assert.equal(whole.length, 2);
});
