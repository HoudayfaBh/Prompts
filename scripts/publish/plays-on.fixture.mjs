// MP4s made by hand for the tests: as small as an MP4 can be and still say where its pictures are.
/** The header of a real screen recording, 1440 by 900 at 60 pictures a second, and the same with the note. */
export const FILMED = Buffer.from('2764002aac56805a073f9e6e021a0204', 'hex');
export const NOTED = Buffer.from('2764002aac56805a073f9e6e021a020f08846a', 'hex');
export const PICTURES = Buffer.from('the pictures, as filmed');

export const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
};
export const numbers = (...values) => {
  const out = Buffer.alloc(4 * values.length);
  values.forEach((v, i) => out.writeInt32BE(v, 4 * i));
  return out;
};
export const track = (sample, ...tables) => box('trak', box('tkhd', Buffer.alloc(84)), box('mdia', box('minf', box('stbl', box('stsd', numbers(0, 1), sample), ...tables))));
export const video = (sps, ...tables) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(sps.length);
  const avcC = box('avcC', Buffer.from([1, 0x64, 0, 0x2a, 0xff, 0xe1]), length, sps, Buffer.from([1, 0, 4, 0x28, 0xee, 0x3c, 0xb0]));
  return track(box('avc1', Buffer.alloc(78), avcC), ...tables);
};
/** Where each track's data starts, as its table says. */
export const places = (file, from = 0) => {
  const found = [];
  for (let at = file.indexOf('stco', from, 'latin1'); at !== -1; at = file.indexOf('stco', at + 4, 'latin1')) found.push(file.readUInt32BE(at + 12));
  return found;
};
/** An MP4 with its index first: the tracks point into the pictures after it. */
export const indexFirst = (tracks) => {
  const start = Buffer.concat([box('ftyp', Buffer.from('isom')), box('moov', ...tracks(0))]).length + 8;
  return Buffer.concat([box('ftyp', Buffer.from('isom')), box('moov', ...tracks(start)), box('mdat', PICTURES)]);
};

/** A recording as filmed: its index first, one video track. */
export const recording = () => indexFirst((start) => [video(FILMED, box('stco', numbers(0, 1, start)))]);
