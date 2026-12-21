// What lets a browser play a recording on after it has waited for more of the
// file. A screen recording does not say how many pictures a player must hold
// back before it shows one, so a player assumes the most the format allows;
// Chrome on Windows then stays frozen once it has run out of file, even with
// the whole file in. This writes what is true of such a recording into the
// video's header: none, its pictures are shown in the order they come. No
// picture is touched; the file grows by a few bytes.

/** Reads bits, the first of each byte first. `ue` and `se` are H.264's whole numbers of any length. */
function reader(bytes) {
  let at = 0;
  const bit = () => (bytes[at >> 3] >> (7 - (at++ & 7))) & 1;
  const u = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 2 + bit();
    return v;
  };
  const ue = () => {
    let zeros = 0;
    while (bit() === 0) {
      if (++zeros > 32) throw new Error('its header could not be read');
    }
    return 2 ** zeros - 1 + u(zeros);
  };
  const se = () => {
    const k = ue();
    return k % 2 ? (k + 1) / 2 : -k / 2;
  };
  return { u, ue, se, get at() { return at; } };
}

/** Writes bits the same way. */
function writer() {
  const bits = [];
  const u = (v, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push(Math.floor(v / 2 ** i) % 2);
  };
  const ue = (v) => {
    const n = Math.floor(Math.log2(v + 1));
    u(0, n);
    u(v + 1, n + 1);
  };
  const bytes = () => {
    const out = Buffer.alloc(Math.ceil(bits.length / 8));
    bits.forEach((b, i) => { out[i >> 3] |= b << (7 - (i & 7)); });
    return out;
  };
  return { u, ue, bits, bytes };
}

// Inside a header, 00 00 03 stands for 00 00: the 03 is taken out to read it, and put back after.
const plain = (b) => Buffer.from(b.filter((byte, i) => !(i >= 2 && byte === 3 && b[i - 1] === 0 && b[i - 2] === 0)));
const guarded = (b) => {
  const out = [];
  let zeros = 0;
  for (const byte of b) {
    if (zeros >= 2 && byte <= 3) {
      out.push(3);
      zeros = 0;
    }
    out.push(byte);
    zeros = byte === 0 ? zeros + 1 : 0;
  }
  return Buffer.from(out);
};

/** Profiles whose header says more about colour before going on. */
const HIGH = [100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135];

/**
 * The header (H.264's sequence parameter set) saying that pictures come in the
 * order they are shown, or null where it says how many are held back already.
 * Throws on a header of a kind the recordings do not have.
 */
function inOrder(sps) {
  const body = plain(sps.subarray(1));
  const r = reader(body);
  const profile = r.u(8);
  r.u(16);
  r.ue();
  if (HIGH.includes(profile)) {
    if (r.ue() === 3) r.u(1);
    r.ue();
    r.ue();
    r.u(1);
    if (r.u(1)) throw new Error('its header has scaling lists');
  }
  r.ue();
  const countsBy = r.ue();
  if (countsBy === 0) r.ue();
  else if (countsBy === 1) {
    r.u(1);
    r.se();
    r.se();
    for (let n = r.ue(); n > 0; n--) r.se();
  }
  const kept = r.ue(); // max_num_ref_frames: the pictures a new one is drawn from
  r.u(1);
  r.ue();
  r.ue();
  if (!r.u(1)) r.u(1);
  r.u(1);
  if (r.u(1)) for (let side = 0; side < 4; side++) r.ue();
  // The part about how the video is shown (VUI): the note goes at its end.
  if (!r.u(1)) throw new Error('its header says nothing about how it is shown');
  if (r.u(1) && r.u(8) === 255) r.u(32);
  if (r.u(1)) r.u(1);
  if (r.u(1)) {
    r.u(4);
    if (r.u(1)) r.u(24);
  }
  if (r.u(1)) {
    r.ue();
    r.ue();
  }
  if (r.u(1)) {
    r.u(32);
    r.u(32);
    r.u(1);
  }
  if (r.u(1) || r.u(1)) throw new Error('its header sets a rate of bytes');
  r.u(1);
  const noteAt = r.at;
  if (r.u(1)) return null;

  const w = writer();
  const copy = reader(body);
  for (let i = 0; i < noteAt; i++) w.u(copy.u(1), 1);
  w.u(1, 1); // bitstream_restriction_flag: the note follows
  w.u(1, 1); // motion may point outside the picture
  w.ue(0); // no limit on the bytes of a picture
  w.ue(0); // nor on the bits of a block
  w.ue(16); // the longest motion the format allows, across
  w.ue(16); // and down
  w.ue(0); // max_num_reorder_frames: none is held back to be shown later
  w.ue(Math.max(kept, 1)); // max_dec_frame_buffering
  w.u(1, 1); // the header ends
  while (w.bits.length % 8) w.u(0, 1);
  return Buffer.concat([sps.subarray(0, 1), guarded(w.bytes())]);
}

/**
 * The MP4 in `file` (a Buffer), playing on after a wait: a new Buffer, or
 * `file` itself where it does already. Throws, saying why, on a video whose
 * pictures are not in the order they are shown or that it cannot read.
 */
export function playsOn(file) {
  const boxes = (from, to) => {
    const out = [];
    for (let at = from; at + 8 <= to; ) {
      let size = file.readUInt32BE(at);
      let head = 8;
      if (size === 1 && at + 16 <= to) {
        size = Number(file.readBigUInt64BE(at + 8));
        head = 16;
      }
      if (size === 0) size = to - at;
      if (size < head || at + size > to) throw new Error('it is not an MP4 this can read');
      out.push({ type: file.toString('latin1', at + 4, at + 8), at, size, head });
      at += size;
    }
    return out;
  };
  /** The boxes of one type inside another, after `skip` bytes of its own fields. */
  const inside = (parent, type, skip = 0) => boxes(parent.at + parent.head + skip, parent.at + parent.size).filter((b) => b.type === type);

  const moov = boxes(0, file.length).find((b) => b.type === 'moov');
  if (!moov) throw new Error('it is not an MP4 this can read');
  const tracks = inside(moov, 'trak').map((trak) => {
    const path = [trak];
    for (const type of ['mdia', 'minf', 'stbl']) path.push(path.at(-1) && inside(path.at(-1), type)[0]);
    return path;
  }).filter((path) => path.at(-1));
  const videos = tracks
    .map(([trak, mdia, minf, stbl]) => {
      const stsd = inside(stbl, 'stsd')[0];
      const avc1 = stsd && inside(stsd, 'avc1', 8)[0];
      const avcC = avc1 && inside(avc1, 'avcC', 78)[0];
      return avcC && { stbl, around: [moov, trak, mdia, minf, stbl, stsd, avc1, avcC], avcC };
    })
    .filter(Boolean);
  if (videos.length !== 1) throw new Error('it does not hold one H.264 video');
  const { stbl, around, avcC } = videos[0];

  // Shown in the order they come: no picture has a later place than its turn.
  for (const ctts of inside(stbl, 'ctts')) {
    const entries = file.readUInt32BE(ctts.at + 12);
    for (let i = 0; i < entries; i++) {
      if (file.readInt32BE(ctts.at + 20 + 8 * i) !== 0) throw new Error('its pictures are not in the order they are shown');
    }
  }

  const fields = avcC.at + avcC.head;
  if ((file[fields + 5] & 31) !== 1) throw new Error('it does not have one header');
  const length = file.readUInt16BE(fields + 6);
  const from = fields + 8;
  const noted = inOrder(file.subarray(from, from + length));
  if (!noted) return file;

  const grown = noted.length - length;
  const lengthNow = Buffer.alloc(2);
  lengthNow.writeUInt16BE(noted.length);
  const out = Buffer.concat([file.subarray(0, fields + 6), lengthNow, noted, file.subarray(from + length)]);
  for (const box of around) {
    if (box.head !== 8) throw new Error('it is not an MP4 this can read');
    out.writeUInt32BE(box.size + grown, box.at);
  }
  // Every byte after the header has moved; so has each place the tracks point
  // to, where the pictures come after the index.
  const now = (where) => (where >= from + length ? where + grown : where);
  for (const [, , , table] of tracks) {
    for (const stco of inside(table, 'stco')) {
      const entries = file.readUInt32BE(stco.at + 12);
      for (let i = 0; i < entries; i++) {
        const where = stco.at + 16 + 4 * i;
        out.writeUInt32BE(now(file.readUInt32BE(where)), now(where));
      }
    }
    for (const co64 of inside(table, 'co64')) {
      const entries = file.readUInt32BE(co64.at + 12);
      for (let i = 0; i < entries; i++) {
        const where = co64.at + 16 + 8 * i;
        out.writeBigUInt64BE(BigInt(now(Number(file.readBigUInt64BE(where)))), now(where));
      }
    }
  }
  return out;
}
