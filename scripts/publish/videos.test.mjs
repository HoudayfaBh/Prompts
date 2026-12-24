import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { recording } from './plays-on.fixture.mjs';
import { playsOn } from './plays-on.mjs';
import { smallCopies } from './videos.mjs';

/**
 * A 1000-byte video, 1440 by 900, and tools that make copies of the sizes and scores given by name: `full-23`
 * is the whole video at setting 23, `card-21 at 2` the card's loop at setting 21 made twice as fast, `small-19 at
 * 1` the loop for small cards at the speed filmed, `phone-21 at 2` the loop for phones, `opened-23 at 2` the whole
 * video at its full size made twice as fast. `onParts` is the score on its short parts, when it differs
 * from the whole copy's; a loop of only the video's start weighs its share of the whole loop. `filmed` is what the video holds: nothing a player could read, unless given. No loop
 * looks the same unless given.
 */
function given(t, copies, { seconds = 20, width = 1440, filmed = Buffer.alloc(1000) } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'promptinspo-videos-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const video = join(dir, 'pigment.mp4');
  writeFileSync(video, filmed);
  const made = [];
  const scored = [];
  const parts = [];
  const openedParts = [];
  const ofPart = (path) => /-part\d/.test(path);
  const name = (path, speed) => {
    const setting = path.match(/(full|card|small|phone)-\d+/)[0];
    return speed === undefined ? setting : `${setting.replace('full', 'opened')} at ${speed}`;
  };
  const copyOf = (path, speed) => copies[name(path, speed)] ?? { bytes: 50, score: poor };
  const tools = {
    measure: () => ({ width, height: (width * 5) / 8, seconds }),
    encode(_, to, { width, height, part, speed }) {
      // A loop of the video's start weighs its share of the whole loop.
      const loopOf = speed !== undefined && part ? part.seconds / seconds : 1;
      if (ofPart(to)) (speed === undefined ? parts : openedParts).push(part);
      else made.push(`${name(to, speed)} ${width}x${height}${part ? ` first ${part.seconds}s` : ''}`);
      writeFileSync(to, Buffer.alloc(Math.round(copyOf(to, speed).bytes * loopOf)));
    },
    score(_, copy, { width, height, part, speed }) {
      const { score, onParts = score } = copyOf(copy, speed);
      if (!ofPart(copy)) scored.push(`${name(copy, speed)} ${width}x${height}${part ? ` first ${part.seconds}s` : ''}`);
      const value = ofPart(copy) ? onParts : score;
      return { mean: value, worst: value };
    },
  };
  const said = [];
  return { video, made, scored, parts, openedParts, said, run: () => smallCopies(video, { cacheDir: join(dir, 'cache'), tools, say: (m) => said.push(m) }) };
}
/** How many bytes each copy holds. */
const bytesOf = (...copies) => copies.map((copy) => copy && statSync(copy.path).size);
/** The loops' bytes, speed by speed: [card, small]. */
const loopBytes = ({ loops }) => Object.fromEntries(loops.map(({ speed, card, small }) => [speed, bytesOf(card, small)]));
/** The bytes of what an opened design plays at each faster speed. */
const openedBytes = ({ opened }) => Object.fromEntries(opened.map(({ speed, video }) => [speed, bytesOf(video)[0]]));
/** The bytes of the loops for phones, speed by speed. */
const phoneBytes = ({ loops }) => Object.fromEntries(loops.map(({ speed, phone }) => [speed, bytesOf(phone)[0]]));
const good = 98;
const poor = 80;
/** No setting for the whole video passes. */
const poorFull = Object.fromEntries([23, 21, 19, 17].map((s) => [`full-${s}`, { bytes: 100, score: poor }]));

test('each copy is the lightest one that looks the same, and only that one is made whole', (t) => {
  const { made, run } = given(t, {
    'full-23': { bytes: 300, score: poor }, 'full-21': { bytes: 500, score: good },
  });
  const { full } = run();
  assert.match(full.path, /full-21\.mp4$/);
  assert.deepEqual([full.width, full.height], [1440, 900]);
  assert.deepEqual(made.filter((copy) => copy.startsWith('full')), ['full-21 1440x900']);
});

test('a copy that passes on its parts but not from end to end gives way to a heavier one', (t) => {
  const { run } = given(t, {
    'full-23': { bytes: 300, score: poor, onParts: good }, 'full-21': { bytes: 500, score: good },
  });
  assert.match(run().full.path, /full-21\.mp4$/);
});

test('the parts are inside the video, and a short video is tried whole', (t) => {
  const copies = { 'full-23': { bytes: 300, score: good } };
  const long = given(t, copies);
  long.run();
  assert.deepEqual(long.parts.slice(0, 3), [{ start: 2, seconds: 2 }, { start: 9, seconds: 2 }, { start: 16, seconds: 2 }]);
  const short = given(t, copies, { seconds: 9 });
  short.run();
  assert.deepEqual(short.parts, []);
});

test('an opened design gets the whole video at its full size for each speed faster than filmed', (t) => {
  const { made, scored, run } = given(t, {
    'full-23': { bytes: 600, score: good },
    'opened-23 at 1.5': { bytes: 400, score: good },
    'opened-23 at 2': { bytes: 200, score: poor }, 'opened-21 at 2': { bytes: 300, score: good },
  }, { seconds: 40 });
  const copies = run();
  assert.deepEqual(openedBytes(copies), { 1.5: 400, 2: 300 });
  assert.deepEqual([copies.opened[1].video.width, copies.opened[1].video.height], [1440, 900]);
  assert.deepEqual(made.filter((copy) => copy.startsWith('opened')), ['opened-23 at 1.5 1440x900', 'opened-21 at 2 1440x900']);
  assert.deepEqual(scored.filter((copy) => copy.startsWith('opened')), made.filter((copy) => copy.startsWith('opened')), 'judged at its full size, against the video played that fast');
});

test('its settings go finer than those of the video as filmed', (t) => {
  assert.deepEqual(openedBytes(given(t, { ...poorFull, 'opened-13 at 2': { bytes: 700, score: good } }).run()), { 1.5: null, 2: 700 });
});

test('an opened design plays the video itself where no faster file looks the same, or is clearly lighter than it', (t) => {
  const { run } = given(t, {
    'full-23': { bytes: 300, score: good },
    // Lighter than the recording, and not than the copy of it that is sent.
    'opened-23 at 1.5': { bytes: 280, score: good },
  });
  assert.deepEqual(openedBytes(run()), { 1.5: null, 2: null });
});

test('a faster file is first tried on parts that play as long as those of the video as filmed', (t) => {
  const { openedParts, run } = given(t, { 'full-23': { bytes: 600, score: good }, 'opened-23 at 1.5': { bytes: 400, score: good }, 'opened-23 at 2': { bytes: 300, score: good } }, { seconds: 40 });
  run();
  assert.deepEqual(openedParts.map((part) => part.seconds), [3, 3, 3, 4, 4, 4]);
  assert.ok(openedParts.every((part) => part.start >= 0 && part.start + part.seconds <= 40));
});

test('a card gets the whole video as a loop for each speed, as filmed, one and a half times and twice as fast, and a small card the same', (t) => {
  const { made, run } = given(t, {
    'full-23': { bytes: 600, score: good },
    'card-21 at 1': { bytes: 300, score: good }, 'small-21 at 1': { bytes: 90, score: good },
    'card-21 at 1.5': { bytes: 250, score: good }, 'small-21 at 1.5': { bytes: 70, score: good },
    'card-21 at 2': { bytes: 180, score: poor }, 'card-19 at 2': { bytes: 200, score: good },
    'small-21 at 2': { bytes: 50, score: poor }, 'small-19 at 2': { bytes: 60, score: good },
  });
  const copies = run();
  assert.deepEqual(copies.loops.map((loop) => loop.speed), [1, 1.5, 2]);
  assert.deepEqual(loopBytes(copies), { 1: [300, 90], 1.5: [250, 70], 2: [200, 60] });
  const { card, small } = copies.loops[2];
  assert.deepEqual([card.width, card.height, small.width, small.height], [960, 600, 480, 300]);
  assert.deepEqual(made.filter((copy) => !/^(full|opened)/.test(copy)), [
    'card-21 at 1 960x600', 'small-21 at 1 480x300',
    'card-21 at 1.5 960x600', 'small-21 at 1.5 480x300',
    'card-21 at 2 960x600', 'card-19 at 2 960x600', 'small-21 at 2 480x300', 'small-19 at 2 480x300',
  ]);
  assert.deepEqual(readdirSync(join(card.path, '..')).sort(), ['card-19.mp4', 'copy.json'], 'what was tried is not kept');
});

test('a loop is judged against the video played that fast, at the size a card shows it', (t) => {
  const { scored, run } = given(t, { 'full-23': { bytes: 600, score: good }, 'card-21 at 2': { bytes: 200, score: good }, 'small-21 at 2': { bytes: 60, score: good } });
  run();
  assert.ok(scored.includes('card-21 at 2 704x440'));
  assert.ok(scored.includes('small-21 at 2 480x300'));
});

test('where no loop for a speed looks the same, or is not clearly lighter than the video, none is sent for it: the card plays the video itself that fast', (t) => {
  const { made, run } = given(t, {
    'full-23': { bytes: 300, score: good },
    // As filmed: no setting looks the same. One and a half times as fast: not clearly lighter than the video sent.
    'card-21 at 1.5': { bytes: 280, score: good },
    'card-21 at 2': { bytes: 270, score: good },
  });
  assert.deepEqual(loopBytes(run()), { 1: [null, null], 1.5: [null, null], 2: [270, null] });
  assert.deepEqual(made.filter((copy) => copy.startsWith('card') && copy.includes('at 1 ')).length, 5, 'every setting was tried');
});

test('once a loop is no lighter than the video, heavier settings are not tried', (t) => {
  const { made, run } = given(t, { ...poorFull, 'card-21 at 2': { bytes: 800, score: poor }, 'card-19 at 2': { bytes: 950, score: good }, 'card-17 at 2': { bytes: 990, score: good } });
  assert.deepEqual(loopBytes(run())[2], [null, null]);
  assert.deepEqual(made.filter((copy) => copy.startsWith('card') && copy.includes('at 2')), ['card-21 at 2 960x600', 'card-19 at 2 960x600']);
});

test('a loop holds the whole video however heavy; where that is too heavy for a phone, a loop for phones holds its start: as much as fits', (t) => {
  const heavy = { bytes: 24_000_000, score: good };
  const { made, scored, run } = given(t, { ...poorFull, 'card-21 at 2': heavy, 'phone-21 at 2': heavy, 'small-21 at 2': { bytes: 3_000_000, score: good } }, { seconds: 40, filmed: Buffer.alloc(30_000_000) });
  const copies = run();
  assert.deepEqual(loopBytes(copies)[2], [24_000_000, 3_000_000], 'both of the card\'s loops are whole');
  assert.equal(phoneBytes(copies)[2], 15_300_000, 'the first 25.5 of its 40 seconds: a little under 16 MB');
  assert.deepEqual(made.filter((copy) => copy.startsWith('phone') && copy.includes('at 2')), ['phone-21 at 2 960x600', 'phone-21 at 2 960x600 first 25.5s']);
  assert.ok(scored.includes('phone-21 at 2 704x440 first 25.5s'), 'it is judged against the same seconds of the video');
});

test('no loop for phones is made where a phone\'s card brings in little enough without it', (t) => {
  const light = given(t, { ...poorFull, 'card-21 at 2': { bytes: 15_000_000, score: good } }, { seconds: 40, filmed: Buffer.alloc(30_000_000) });
  assert.equal(phoneBytes(light.run())[2], null, 'the whole loop is under 16 MB');
  const short = given(t, { 'full-23': { bytes: 300, score: good } });
  assert.deepEqual(phoneBytes(short.run()), { 1: null, 1.5: null, 2: null }, 'with no loop, the video itself is');
  assert.deepEqual([...light.made.filter((copy) => copy.includes('at 2')), ...short.made].filter((copy) => copy.startsWith('phone')), []);
});

test('a video too heavy for a phone, with no loop for its cards, still has one for phones', (t) => {
  const { run } = given(t, { ...poorFull, 'phone-21 at 2': { bytes: 20_000_000, score: good } }, { seconds: 40, filmed: Buffer.alloc(30_000_000) });
  const copies = run();
  assert.equal(loopBytes(copies)[2][0], null);
  assert.equal(phoneBytes(copies)[2], 15_500_000, 'the first 31 of its 40 seconds');
});

test('where only a heavier setting looks the same, the loop for phones holds fewer seconds, and never fewer than four of playing', (t) => {
  const whole = { 'card-21 at 2': { bytes: 24_000_000, score: good } };
  const heavy = { ...poorFull, ...whole, 'phone-21 at 2': { bytes: 24_000_000, score: poor }, 'phone-19 at 2': { bytes: 30_000_000, score: good } };
  const { made, run } = given(t, heavy, { seconds: 40, filmed: Buffer.alloc(30_000_000) });
  assert.equal(phoneBytes(run())[2], 15_375_000);
  assert.deepEqual(made.filter((copy) => copy.startsWith('phone') && copy.includes('at 2')).slice(1), ['phone-21 at 2 960x600 first 25.5s', 'phone-19 at 2 960x600 first 25.5s', 'phone-19 at 2 960x600 first 20.5s']);
  const tooHeavy = given(t, { ...poorFull, ...whole, 'phone-21 at 2': { bytes: 160_000_000, score: good } }, { seconds: 20, filmed: Buffer.alloc(30_000_000) });
  assert.equal(phoneBytes(tooHeavy.run())[2], null, 'under 16 MB it would hold 1.5 seconds: a phone plays what any card does');
});

test('no loop for small cards is sent when none looks the same, or when it is not clearly smaller than what the card plays at that speed', (t) => {
  const copies = { 'full-23': { bytes: 300, score: good }, 'card-21 at 2': { bytes: 100, score: good } };
  assert.deepEqual(loopBytes(given(t, copies).run())[2], [100, null]);
  assert.deepEqual(loopBytes(given(t, { ...copies, 'small-21 at 2': { bytes: 95, score: good } }).run())[2], [100, null]);
  assert.deepEqual(loopBytes(given(t, { ...copies, 'small-21 at 2': { bytes: 90, score: good } }).run())[2], [100, 90]);
});

test('a video whose card plays it as it was filmed can still bring a loop for small cards', (t) => {
  const copies = given(t, { ...poorFull, 'small-21 at 2': { bytes: 200, score: good } }).run();
  assert.deepEqual(loopBytes(copies)[2], [null, 200]);
});

test('a video no wider than a loop gets none as filmed, and none for small cards if it is no wider than theirs', (t) => {
  const copies = { ...poorFull, 'card-21 at 1': { bytes: 300, score: good }, 'card-21 at 2': { bytes: 200, score: good }, 'small-21 at 2': { bytes: 60, score: good } };
  const narrow = given(t, copies, { width: 960 });
  assert.deepEqual(loopBytes(narrow.run()), { 1: [null, null], 1.5: [null, null], 2: [200, 60] });
  assert.ok(narrow.made.includes('card-21 at 2 960x600'));
  assert.ok(!narrow.made.some((copy) => copy.startsWith('card-21 at 1 ')));
  const tiny = given(t, copies, { width: 480 });
  assert.deepEqual(loopBytes(tiny.run())[2], [200, null]);
  assert.ok(tiny.made.includes('card-21 at 2 480x300'));
});

test('a video that goes as it was filmed is sent playing on after a wait', (t) => {
  const filmed = Buffer.concat([recording(), Buffer.alloc(400)]);
  const { video, run } = given(t, poorFull, { filmed });
  const first = run();
  assert.deepEqual(readFileSync(first.full.path), playsOn(filmed));
  assert.deepEqual([first.full.width, first.full.height], [1440, 900]);
  assert.deepEqual(readFileSync(video), filmed, 'the original is not changed');
  assert.deepEqual(run(), first);
});

test('a video that cannot be made to play on goes as it was filmed, and the designer is told', (t) => {
  const { said, run } = given(t, poorFull);
  assert.equal(run().full, null);
  assert.equal(said.filter((m) => /goes as it was filmed/.test(m)).length, 1);
});

test('a video’s copies are made once', (t) => {
  const { made, run } = given(t, { 'full-23': { bytes: 300, score: good }, 'card-21 at 2': { bytes: 100, score: good }, 'small-21 at 2': { bytes: 30, score: good } });
  const first = run();
  const count = made.length;
  assert.deepEqual(run(), first);
  assert.equal(made.length, count);
});

test('the designer is told of the minutes of work once, and not when nothing is left to make', (t) => {
  const { said, run } = given(t, { 'full-23': { bytes: 300, score: good } });
  run();
  run();
  assert.equal(said.filter((m) => /several minutes/.test(m)).length, 1);
});
