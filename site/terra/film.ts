// The footage. Four clips in a small container (art/terra/2_pack.py), decoded with WebCodecs straight into
// textures. Nothing plays: the page asks for a moment and the reel keeps the pictures around it ready.

interface Head { w: number; h: number; strip: number; n: number; gop: number; codec: string; time: number[]; sizes: number[] }
interface Clip extends Head { data: Uint8Array; at: number[]; base: number }

async function fetchBytes(url: string, onBytes: (n: number, total: number) => void) {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
  const total = +(r.headers.get('content-length') ?? 0), parts: Uint8Array[] = [];
  let n = 0;
  for (const rd = r.body.getReader(); ;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); n += value.length; onBytes(n, total);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const STEP = 10_000; // room per clip in the global picture index

export class Reel {
  clips: (Clip | undefined)[] = [];
  private pool: { tex: WebGLTexture; id: number }[] = [];
  private have = new Map<number, WebGLTexture>();
  private decoder?: VideoDecoder;
  private flying = new Map<number, number>(); // gop start -> pictures still expected
  private last = 0; private target = 0; private moved = 0; private primed = false;
  static ok = () => typeof VideoDecoder === 'function' && typeof EncodedVideoChunk === 'function';

  constructor(private gl: WebGL2RenderingContext, private size: number) {}

  async load(i: number, url: string, onBytes: (n: number, total: number) => void = () => {}) {
    const raw = await fetchBytes(url, onBytes);
    const len = new DataView(raw.buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len))) as Head;
    const at: number[] = [];
    let o = 4 + len;
    for (const s of head.sizes) { at.push(o); o += s; }
    if (!this.decoder) await this.open(head);
    this.clips[i] = { ...head, data: raw, at, base: i * STEP };
  }

  private async open(h: Head) {
    const config: VideoDecoderConfig = { codec: h.codec, codedWidth: h.w, codedHeight: h.h + h.strip, optimizeForLatency: true };
    const { supported } = await VideoDecoder.isConfigSupported(config);
    if (!supported) throw new Error('codec not supported');
    const { gl } = this;
    for (let k = 0; k < this.size; k++) {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
      this.pool.push({ tex, id: -1 });
    }
    const make = () => {
      this.flying.clear();
      this.decoder = new VideoDecoder({ output: (f) => this.take(f), error: (e) => { console.warn(e); make(); } });
      this.decoder.configure(config);
    };
    make();
  }

  private take(f: VideoFrame) {
    const id = f.timestamp, gop = this.gopOf(id), left = (this.flying.get(gop) ?? 1) - 1;
    if (left <= 0) this.flying.delete(gop); else this.flying.set(gop, left);
    this.last = performance.now();
    if (!this.have.has(id)) {
      // Replace whichever picture is furthest from where we are.
      let worst = this.pool[0], far = -1;
      for (const p of this.pool) { const d = p.id < 0 ? Infinity : Math.abs(p.id - this.target); if (d > far) { far = d; worst = p; } }
      if (Math.abs(id - this.target) <= far) {
        const { gl } = this;
        if (worst.id >= 0) this.have.delete(worst.id);
        worst.id = id; this.have.set(id, worst.tex);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, worst.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, f);
      }
    }
    f.close();
  }
  private gopOf(id: number) { const c = this.clips[Math.floor(id / STEP)]!, i = id % STEP; return c.base + i - (i % c.gop); }

  private feed(gop: number) {
    const c = this.clips[Math.floor(gop / STEP)]!, i0 = gop % STEP, i1 = Math.min(c.n, i0 + c.gop);
    this.flying.set(gop, i1 - i0);
    for (let i = i0; i < i1; i++) {
      this.decoder!.decode(new EncodedVideoChunk({ type: i === i0 ? 'key' : 'delta', timestamp: c.base + i, data: c.data.subarray(c.at[i], c.at[i] + c.sizes[i]) }));
    }
  }

  /** Clip i at u in 0..1 of its travel (not its time: the camera's pace is evened out). */
  moment(i: number, u: number): { id: number; mix: number } | null {
    const c = this.clips[i];
    if (!c) return null;
    const t = c.time;
    let lo = 0, hi = c.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= u) lo = m; else hi = m; }
    return { id: c.base + lo, mix: Math.min(1, Math.max(0, (u - t[lo]) / Math.max(1e-6, t[hi] - t[lo]))) };
  }

  /** Ask for a moment. Returns the two pictures either side of it, or the nearest ones in hand. */
  show(i: number, u: number): { a: WebGLTexture; b: WebGLTexture; mix: number; exact: boolean } | null {
    const m = this.moment(i, u);
    if (!m || !this.decoder) return null;
    const c = this.clips[i]!, now = performance.now();
    if (m.id !== this.target) { if (Math.abs(m.id - this.target) < STEP / 2) this.moved = Math.sign(m.id - this.target); this.target = m.id; }
    const i0 = m.id - c.base, last = c.n - 1, ahead = Math.max(4, Math.floor(this.size / 2) - 2);
    const want = [i0, Math.min(last, i0 + 1)];
    for (let k = 1; k <= ahead; k++) want.push(i0 + (this.moved < 0 ? -k : k + 1));
    for (let k = 1; k <= 4; k++) want.push(i0 + (this.moved < 0 ? k + 1 : -k));
    for (const w of want) {
      if (this.flying.size >= 3) break;
      const id = this.wrap(i, w);
      if (id === null || this.have.has(id)) continue;
      const g = this.gopOf(id);
      if (!this.flying.has(g)) this.feed(g);
    }
    // Some decoders sit on their last picture until pushed.
    if (this.flying.size && now - this.last > 90) { this.last = now; this.decoder.flush().then(() => this.flying.clear()).catch(() => {}); }

    const a = this.have.get(m.id), b = this.have.get(m.id + (i0 < last ? 1 : 0));
    if (a && b) { this.primed = true; return { a, b, mix: m.mix, exact: true }; }
    if (a) return { a, b: a, mix: 0, exact: true };
    let best: WebGLTexture | null = null, d = Infinity;
    for (const [id, tex] of this.have) { const e = Math.abs(id - m.id); if (e < d) { d = e; best = tex; } }
    return best && this.primed ? { a: best, b: best, mix: 0, exact: false } : null;
  }
  /** Prefetch runs over the cut into the next clip. */
  private wrap(i: number, k: number): number | null {
    const c = this.clips[i]!;
    if (k < 0) { const p = this.clips[i - 1]; return p ? p.base + Math.max(0, p.n + k) : null; }
    if (k >= c.n) { const n = this.clips[i + 1]; return n ? n.base + Math.min(n.n - 1, k - c.n) : null; }
    return c.base + k;
  }
}
