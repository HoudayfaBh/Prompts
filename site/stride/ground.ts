import * as THREE from 'three';
import { GROUND, QUAD, TERRAIN } from './glsl';

/** The map behind everything. Letters are pushed up out of it, strikes send rings through it. */
export class Ground {
  readonly u: Record<string, THREE.IUniform>;
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private hit = 0;
  constructor(private r: THREE.WebGLRenderer, shade: THREE.Texture) {
    const rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: TERRAIN, depthTest: false })); quad.frustumCulled = false;
    this.scene.add(quad); r.setRenderTarget(rt); r.render(this.scene, this.cam); r.setRenderTarget(null); (quad.material as THREE.Material).dispose();
    this.u = { uT: { value: rt.texture }, uWord: { value: null }, uShade: { value: shade }, uShadeK: { value: 0 }, uRes: { value: new THREE.Vector2() }, uLamp: { value: new THREE.Vector2() }, uTime: { value: 0 }, uPan: { value: 0 }, uLampOn: { value: 0 }, uDawn: { value: 0 }, uIn: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uTintK: { value: 0 },
      uBox: { value: [new THREE.Vector4(-9e4, 0, 1, 1), new THREE.Vector4(-9e4, 0, 1, 1)] }, uHit: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) } };
    quad.material = new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: GROUND, uniforms: this.u, depthTest: false, depthWrite: false });
  }
  /** x, y in screen heights from bottom centre. */
  strike(x: number, y: number, t: number, force: number) { (this.u.uHit.value as THREE.Vector4[])[this.hit++ % 4].set(x, y, t, force); }
  draw(target: THREE.WebGLRenderTarget) { this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  /** The wordmark as a distance field, set in the display face and leaned into the run. */
  word(text: string, family: string) {
    const W = 2048, H = 640, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true })!;
    x.font = `800 400px ${family}`; if ('fontStretch' in x) x.fontStretch = 'ultra-expanded';
    const m = x.measureText(text), w = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, h = m.actualBoundingBoxAscent;
    const lean = 0.16, tw = W - 220, th = H - 220; x.setTransform(1, 0, -lean, 1, 0, 0); const sx = (tw - lean * th) / w, sy = th / h;
    x.setTransform(sx, 0, -lean * sy, sy, 110 + lean * th + m.actualBoundingBoxLeft * sx, 110 + th); x.fillStyle = '#fff'; x.fillText(text, 0, 0);
    const a = x.getImageData(0, 0, W, H).data, on = new Uint8Array(W * H); for (let i = 0; i < on.length; i++) on[i] = a[i * 4 + 3] > 127 ? 1 : 0;
    const R = 92, din = edt(on, W, H, 0), dout = edt(on, W, H, 1), f = new Float32Array(W * H), g = new Float32Array(W * H), o = new Uint16Array(W * H);
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const k = y * W + i; f[(H - 1 - y) * W + i] = Math.min(1, Math.max(0, 0.5 + (Math.sqrt(din[k]) - Math.sqrt(dout[k])) / R * 0.5)); }
    // round off the steps left by the hard threshold
    const blur = (a: Float32Array, b: Float32Array, step: number) => { for (let i = 0; i < a.length; i++) { let v = 0; for (let k = -5; k <= 5; k++) v += a[Math.min(a.length - 1, Math.max(0, i + k * step))] * (6 - Math.abs(k)); b[i] = v / 36; } };
    for (let k = 0; k < 2; k++) { blur(f, g, 1); blur(g, f, W); }
    for (let i = 0; i < o.length; i++) o[i] = THREE.DataUtils.toHalfFloat(f[i]);
    const t = new THREE.DataTexture(o, W, H, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.u.uWord.value = t;
    return W / H;
  }
}

/** Squared distance to the nearest pixel equal to `to` (Felzenszwalb). */
function edt(on: Uint8Array, w: number, h: number, to: number) {
  const INF = 1e9, g = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < g.length; i++) g[i] = on[i] === to ? 0 : INF;
  const pass = (len: number) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let s: number; do { s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; pass(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; pass(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
  return g;
}
