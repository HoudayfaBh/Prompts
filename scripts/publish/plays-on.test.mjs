import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FILMED, NOTED, PICTURES, box, indexFirst, numbers, places, recording, track, video } from './plays-on.fixture.mjs';
import { playsOn } from './plays-on.mjs';

test('a recording gets the note, and nothing else in it changes', () => {
  const file = recording();
  const out = playsOn(file);
  assert.equal(out.length, file.length + 3);
  assert.ok(out.includes(NOTED));
  assert.ok(!file.includes(NOTED), 'the file given is left as it was');
  const [place] = places(out);
  assert.deepEqual(out.subarray(place, place + PICTURES.length), PICTURES);
  // Read box by box, it ends where the file ends.
  let at = 0;
  const top = [];
  while (at < out.length) {
    top.push(out.toString('latin1', at + 4, at + 8));
    at += out.readUInt32BE(at);
  }
  assert.deepEqual([top, at], [['ftyp', 'moov', 'mdat'], out.length]);
});

test('a video that has the note already comes back as it is', () => {
  const noted = playsOn(recording());
  assert.equal(playsOn(noted), noted);
});

test('a sound track before or after the video still points at its own data', () => {
  const sound = (start) => track(box('mp4a', Buffer.alloc(28)), box('stco', numbers(0, 1, start + 4)));
  for (const order of [(s) => [sound(s), video(FILMED, box('stco', numbers(0, 1, s)))], (s) => [video(FILMED, box('stco', numbers(0, 1, s))), sound(s)]]) {
    const out = playsOn(indexFirst(order));
    for (const place of places(out)) assert.ok(PICTURES.includes(out.subarray(place, place + 8)), 'each track points into the data');
    assert.equal(new Set(places(out)).size, 2);
  }
});

test('with the pictures ahead of the index, the places stay as they were', () => {
  const file = Buffer.concat([box('ftyp', Buffer.from('isom')), box('mdat', PICTURES), box('moov', video(FILMED, box('stco', numbers(0, 1, 20))))]);
  const out = playsOn(file);
  assert.ok(out.includes(NOTED));
  assert.deepEqual(places(out), [20]);
});

test('a video whose pictures are not in the order they are shown is refused', () => {
  const file = indexFirst((start) => [video(FILMED, box('ctts', numbers(0, 1, 1, 2)), box('stco', numbers(0, 1, start)))]);
  assert.throws(() => playsOn(file), /not in the order they are shown/);
});

test('what is not an MP4 with one H.264 video is refused', () => {
  assert.throws(() => playsOn(Buffer.alloc(1000)), /not an MP4/);
  assert.throws(() => playsOn(Buffer.from('not a video at all')), /not an MP4/);
  assert.throws(() => playsOn(indexFirst(() => [track(box('mp4a', Buffer.alloc(28)))])), /one H\.264 video/);
});
