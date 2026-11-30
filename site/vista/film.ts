// The flight. One clip in a small container (art/vista/1_pack.py), decoded with WebCodecs into a pool of textures.
// Nothing plays: the page asks for a moment and the reel keeps the pictures around it ready.
// The page rests on a still (`loadStill`) and only dissolves into the flight once it is moving.
import * as THREE from 'three';

interface Head { w: number; h: number; strip: number; n: number; gop: number; codec: string; time: number[]; sizes: number[]; /** Where the still sits inside the first picture: scale, x, y. */ fit?: [number, number, number] }
interface Clip extends Head { data: Uint8Array; at: number[] }
export interface Moment { a: THREE.Texture; b: THREE.Texture; mix: number }

export class Reel {
  clip?: Clip;
  private pool: { tex: THREE.Texture; id: number }[] = [];
  private have = new Map<number, THREE.Texture>();
  private decoder?: VideoDecoder;
  private flying = new Map<number, number>(); // gop start -> pictures still expected
  private last = 0; private target = 0; private moved = 1; private primed = false;
  static ok = () => typeof VideoDecoder === 'function' && typeof EncodedVideoChunk === 'function';

  constructor(private r: THREE.WebGLRenderer, private size: number) {}

  async load(url: string) {
    const res = await fetch(url); if (!res.ok) throw new Error(`${res.status} ${url}`);
    const raw = new Uint8Array(await res.arrayBuffer()), len = new DataView(raw.buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len))) as Head, at: number[] = [];
    let o = 4 + len; for (const s of head.sizes) { at.push(o); o += s; }
    const config: VideoDecoderConfig = { codec: head.codec, codedWidth: head.w, codedHeight: head.h + head.strip, optimizeForLatency: true };
    if (!(await VideoDecoder.isConfigSupported(config)).supported) throw new Error('codec not supported');
    for (let k = 0; k < this.size; k++) this.pool.push({ tex: still(null), id: -1 });
    const make = () => { this.flying.clear(); this.decoder = new VideoDecoder({ output: (f) => this.take(f), error: (e) => { console.warn(e); make(); } }); this.decoder.configure(config); };
    make(); this.clip = { ...head, data: raw, at };
  }

  private take(f: VideoFrame) {
    const id = f.timestamp, gop = id - (id % this.clip!.gop), left = (this.flying.get(gop) ?? 1) - 1;
    if (left <= 0) this.flying.delete(gop); else this.flying.set(gop, left);
    this.last = performance.now();
    if (!this.have.has(id)) {
      // replace whichever picture is furthest from where we are
      let worst = this.pool[0], far = -1;
      for (const p of this.pool) { const d = p.id < 0 ? Infinity : Math.abs(p.id - this.target); if (d > far) { far = d; worst = p; } }
      if (Math.abs(id - this.target) <= far) {
        if (worst.id >= 0) this.have.delete(worst.id);
        worst.id = id; this.have.set(id, worst.tex);
        worst.tex.image = f; worst.tex.needsUpdate = true; this.r.initTexture(worst.tex);
      }
    }
    f.close();
  }
  private feed(gop: number) {
    const c = this.clip!, i1 = Math.min(c.n, gop + c.gop); this.flying.set(gop, i1 - gop);
    for (let i = gop; i < i1; i++) this.decoder!.decode(new EncodedVideoChunk({ type: i === gop ? 'key' : 'delta', timestamp: i, data: c.data.subarray(c.at[i], c.at[i] + c.sizes[i]) }));
  }

  /** Ask for u in 0..1 of the distance flown. Returns the two pictures either side of it, or the nearest in hand. */
  show(u: number): Moment | null {
    const c = this.clip; if (!c || !this.decoder) return null;
    const t = c.time; let lo = 0, hi = c.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= u) lo = m; else hi = m; }
    const mix = Math.min(1, Math.max(0, (u - t[lo]) / Math.max(1e-6, t[hi] - t[lo]))), now = performance.now();
    if (lo !== this.target) { this.moved = Math.sign(lo - this.target); this.target = lo; }
    const ahead = Math.max(4, Math.floor(this.size / 2) - 2), want = [lo, Math.min(c.n - 1, lo + 1)];
    for (let k = 1; k <= ahead; k++) want.push(lo + (this.moved < 0 ? -k : k + 1));
    for (let k = 1; k <= 4; k++) want.push(lo + (this.moved < 0 ? k + 1 : -k));
    for (const w of want) {
      if (this.flying.size >= 3) break;
      if (w < 0 || w >= c.n || this.have.has(w)) continue;
      const g = w - (w % c.gop); if (!this.flying.has(g)) this.feed(g);
    }
    // some decoders sit on their last picture until pushed
    if (this.flying.size && now - this.last > 90) { this.last = now; this.decoder.flush().then(() => this.flying.clear()).catch(() => {}); }
    const a = this.have.get(lo), b = this.have.get(Math.min(c.n - 1, lo + 1));
    if (a && b) { this.primed = true; return { a, b, mix }; }
    if (a) return { a, b: a, mix: 0 };
    let best: THREE.Texture | null = null, d = Infinity;
    for (const [id, tex] of this.have) { const e = Math.abs(id - lo); if (e < d) { d = e; best = tex; } }
    return best && this.primed ? { a: best, b: best, mix: 0 } : null;
  }
}

/** A picture as the shaders expect it: top row first, colours untouched. */
export function still(image: TexImageSource | null) {
  const t = new THREE.Texture(image as unknown as HTMLImageElement); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; if (image) t.needsUpdate = true; return t;
}
export async function loadStill(url: string) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`);
  return still(await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
}
