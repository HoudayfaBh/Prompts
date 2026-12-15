import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { pictureSize } from './pictures.mjs';

const at = (p) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)));

test('a cover is read at its width and height', () => {
  assert.deepEqual(pictureSize(at('site/public/covers/pigment.webp')), { width: 1600, height: 1000 });
  assert.deepEqual(pictureSize(at('site/public/covers/pigment-800.webp')), { width: 800, height: 500 });
});

test('jpeg and png pictures are read too', () => {
  const jpeg = pictureSize(at('site/public/musashi/near.jpg'));
  assert.deepEqual(jpeg, { width: 3840, height: 2009 });
  const png = pictureSize(at('site/public/brand/logo-glass.png'));
  assert.ok(png.width > 0 && png.height > 0);
});

test('every kind of webp is read', () => {
  // Lossy (VP8), lossless (VP8L) and extended (VP8X) headers, made by hand.
  const riff = (chunk, body) => Buffer.concat([
    Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from(chunk), Buffer.alloc(4), body,
  ]);
  const vp8 = Buffer.alloc(10);
  vp8.set([0x9d, 0x01, 0x2a], 3);
  vp8.writeUInt16LE(900, 6);
  vp8.writeUInt16LE(506, 8);
  assert.deepEqual(pictureSize(riff('VP8 ', vp8)), { width: 900, height: 506 });

  const vp8l = Buffer.alloc(5);
  vp8l[0] = 0x2f;
  vp8l.writeUInt32LE((900 - 1) | ((506 - 1) << 14), 1);
  assert.deepEqual(pictureSize(riff('VP8L', vp8l)), { width: 900, height: 506 });

  const vp8x = Buffer.alloc(10);
  vp8x.writeUIntLE(900 - 1, 4, 3);
  vp8x.writeUIntLE(506 - 1, 7, 3);
  assert.deepEqual(pictureSize(riff('VP8X', vp8x)), { width: 900, height: 506 });
});

test('anything else has no size', () => {
  assert.equal(pictureSize(Buffer.from('not a picture at all')), null);
  assert.equal(pictureSize(Buffer.alloc(0)), null);
});
