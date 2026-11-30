// The goggle. Nothing is loaded: lens, frame, foam and strap are built here from two outlines and a strap path.
// Units are decimetres, +z is forward, the lens apex sits at the origin.
import * as THREE from 'three';
import { BODY_FRAG, BODY_FRAG_PARS, BODY_VERT, BODY_VERT_PARS, LENS_FRAG, LENS_VERT } from './glsl';
import type { Lens } from './data';

type P = [number, number];
/** Horizontal and vertical radius of the lens. Two different arcs make it toric. */
const RH = 1.06, RV = 2.9, N = 256, RINGS = 30;
/** Half outlines in arc length across the lens, top centre round to the nose. A is the lens, B is where the foam meets the face. */
const A: P[] = [[0, 0.455], [0.35, 0.47], [0.66, 0.425], [0.83, 0.265], [0.88, 0.02], [0.84, -0.23], [0.69, -0.44], [0.47, -0.525], [0.3, -0.475], [0.175, -0.32], [0.085, -0.14], [0, -0.065]];
const B: P[] = [[0, 0.44], [0.35, 0.455], [0.64, 0.41], [0.81, 0.26], [0.86, 0.02], [0.82, -0.23], [0.68, -0.43], [0.48, -0.5], [0.33, -0.43], [0.22, -0.24], [0.12, -0.04], [0, 0.05]];
/** The point on the lens every ring grows from. It has to see the whole outline, nose notch included. */
export const CORE: P = [0, 0.2];
export const LENS_UV = (s: number, t: number): P => [s / 1.84 + 0.5, t / 1.1 + 0.5];

function outline(half: P[]) {
  const all = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P)];
  const c = new THREE.CatmullRomCurve3(all.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal'), v = new THREE.Vector3(), o = new Float32Array(N * 2);
  for (let j = 0; j < N; j++) { c.getPoint(j / N, v); o[j * 2] = v.x; o[j * 2 + 1] = v.y; }
  return o;
}
const OA = outline(A), OB = outline(B);

/** The outline between lens (w 0) and face (w 1), moved inwards by `inset`. */
function shape(w: number, inset: number) {
  const o = new Float32Array(N * 2);
  for (let j = 0; j < N * 2; j++) o[j] = OA[j] + (OB[j] - OA[j]) * w;
  if (!inset) return o;
  const r = new Float32Array(N * 2);
  for (let j = 0; j < N; j++) {
    const a = ((j + N - 1) % N) * 2, b = ((j + 1) % N) * 2, tx = o[b] - o[a], ty = o[b + 1] - o[a + 1], l = Math.hypot(tx, ty) || 1;
    r[j * 2] = o[j * 2] + (ty / l) * inset; r[j * 2 + 1] = o[j * 2 + 1] - (tx / l) * inset;
  }
  return r;
}
/** Arc lengths to a point on the lens, pushed `nb` back along the normal and `back` straight towards the face. */
function place(s: number, t: number, nb: number, back: number, out: Float32Array, at: number) {
  const th = s / RH, ph = t / RV, r = RH - RV * (1 - Math.cos(ph)), k = Math.min(1, Math.abs(s) / 0.88);
  const nx = Math.cos(ph) * Math.sin(th), ny = Math.sin(ph), nz = Math.cos(ph) * Math.cos(th);
  out[at] = (r * Math.sin(th) - nx * nb) * (1 - 0.1 * back); out[at + 1] = RV * Math.sin(ph) - ny * nb; out[at + 2] = r * Math.cos(th) - RH - nz * nb - back * (1 - 0.34 * k * k);
}
interface Loop { p: Float32Array; st: Float32Array }
function loop(w: number, inset: number, nb: number, back: number, grow = 1): Loop {
  const o = shape(w, inset), p = new Float32Array(N * 3), st = new Float32Array(N * 2);
  for (let j = 0; j < N; j++) { const s = CORE[0] + (o[j * 2] - CORE[0]) * grow, t = CORE[1] + (o[j * 2 + 1] - CORE[1]) * grow; st[j * 2] = s; st[j * 2 + 1] = t; place(s, t, nb, back, p, j * 3); }
  return { p, st };
}

/** Skin over a stack of loops. `extra` gives two more numbers per loop for the shader. */
function loft(loops: Loop[], uv: (k: number, j: number, l: Loop) => P, extra?: (k: number, j: number, l: Loop) => P) {
  const K = loops.length, C = N + 1, pos = new Float32Array(K * C * 3), uvs = new Float32Array(K * C * 2), ex = extra ? new Float32Array(K * C * 2) : null, idx: number[] = [];
  for (let k = 0; k < K; k++) for (let j = 0; j <= N; j++) {
    const i = k * C + j, m = j % N; pos.set(loops[k].p.subarray(m * 3, m * 3 + 3), i * 3);
    const q = uv(k, j, loops[k]); uvs[i * 2] = q[0]; uvs[i * 2 + 1] = q[1];
    if (ex) { const e = extra!(k, j, loops[k]); ex[i * 2] = e[0]; ex[i * 2 + 1] = e[1]; }
  }
  for (let k = 0; k < K - 1; k++) for (let j = 0; j < N; j++) { const a = k * C + j, b = a + 1, c = a + C, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); if (ex) g.setAttribute('extra', new THREE.BufferAttribute(ex, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // the seam column is the first column again
  const n = g.getAttribute('normal') as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let k = 0; k < K; k++) { const a = k * C, b = a + N; v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
function merge(parts: THREE.BufferGeometry[]) {
  const names = Object.keys(parts[0].attributes), g = new THREE.BufferGeometry(); let count = 0; const idx: number[] = [];
  for (const p of parts) { const i = p.getIndex()!; for (let k = 0; k < i.count; k++) idx.push(i.getX(k) + count); count += p.getAttribute('position').count; }
  for (const n of names) { const size = parts[0].getAttribute(n).itemSize, a = new Float32Array(count * size); let o = 0; for (const p of parts) { a.set(p.getAttribute(n).array as Float32Array, o); o += p.getAttribute(n).count * size; } g.setAttribute(n, new THREE.BufferAttribute(a, size)); }
  g.setIndex(idx); return g;
}

const THICK = 0.03;
function lensGeometry() {
  // extra.x: 0 front, 1 edge, 2 back. extra.y: distance to the rim, in decimetres.
  const rimDist = (_l: Loop, j: number, f: number) => (1 - f) * Math.hypot(OA[(j % N) * 2] - CORE[0], OA[(j % N) * 2 + 1] - CORE[1]);
  const uv = (_k: number, j: number, l: Loop) => LENS_UV(l.st[(j % N) * 2], l.st[(j % N) * 2 + 1]);
  const fs = Array.from({ length: RINGS + 1 }, (_, k) => 1 - (1 - k / RINGS) ** 1.25);
  const front = fs.map((f) => loop(0, 0.01, 0, 0, f)); front.push(loop(0, 0, 0.012, 0));
  const edge = [loop(0, 0, 0.012, 0), loop(0, 0, THICK, 0)];
  const back = [loop(0, 0, THICK, 0), ...fs.slice().reverse().map((f) => loop(0, 0.006, THICK, 0, f))];
  return merge([
    loft(front, uv, (k, j, l) => [0, k > RINGS ? 0 : rimDist(l, j, fs[k])]),
    loft(edge, uv, () => [1, 0]),
    loft(back, uv, (k, j, l) => [2, k === 0 ? 0 : rimDist(l, j, fs[RINGS - (k - 1)])]),
  ]);
}

/** Section through frame and foam, front to back on the outside, then forward again on the inside: [face, inset, normal, back]. */
const SEAT = 0.034;
const FRAME_OUT: number[][] = [[0, 0.05, SEAT, 0], [0, 0.016, SEAT, 0], [0, 0.004, SEAT + 0.006, 0.012], [0, -0.004, SEAT, 0.05], [0.2, -0.008, SEAT, 0.15], [0.5, -0.002, SEAT, 0.235], [0.55, 0.012, SEAT, 0.25]];
const FOAM: number[][] = [[0.55, 0.012, SEAT, 0.242], [0.6, 0.004, SEAT, 0.262], [0.72, 0.004, SEAT, 0.3], [0.78, 0.018, SEAT, 0.312], [0.8, 0.014, SEAT, 0.324], [0.92, 0.018, SEAT, 0.352], [1, 0.04, SEAT, 0.378], [1, 0.08, SEAT, 0.39], [1, 0.12, SEAT, 0.378], [0.9, 0.142, SEAT, 0.34], [0.7, 0.146, SEAT, 0.27], [0.55, 0.14, SEAT, 0.236]];
const FRAME_IN: number[][] = [[0.55, 0.142, SEAT, 0.25], [0.5, 0.128, SEAT, 0.235], [0.25, 0.1, SEAT, 0.13], [0.05, 0.072, SEAT, 0.04], [0, 0.05, SEAT, 0]];
const ring = (r: number[]) => loop(r[0], r[1], r[2], r[3]);

function frameGeometry() {
  // u runs once round the outline, v from the lens seat (0) to the back edge (1)
  const out = FRAME_OUT.map(ring), inn = FRAME_IN.map(ring);
  return merge([loft(out, (k, j) => [j / N, k / (out.length - 1)]), loft(inn, (_k, j) => [j / N, 1])]);
}
const foamGeometry = () => { const l = FOAM.map(ring); return loft(l, (k, j) => [j / N * 24, k / (l.length - 1)]); };

/** Where the strap runs, seen from above. It leaves the frame at both temples. */
const STRAP_Y = 0.02, STRAP_H = 0.205;
const strapPath = (() => {
  const h: P[] = [[0.705, -0.36], [0.765, -0.56], [0.805, -0.9], [0.795, -1.34], [0.705, -1.77], [0.5, -2.09], [0.22, -2.27], [0, -2.32]];
  const all = [...h, ...h.slice(0, -1).reverse().map(([x, z]) => [-x, z] as P)];
  return new THREE.CatmullRomCurve3(all.map(([x, z]) => new THREE.Vector3(x, STRAP_Y, z)), false, 'centripetal');
})();

/** A flat band with round edges, carried along the strap path between two arc fractions. */
function band(u0: number, u1: number, segs: number, size: (k: number) => P, uvOf: (len: number, across: number, inner: boolean) => P, caps = false) {
  const R = 5, prof: { a: number; b: number; v: number; inner: boolean }[] = [];
  // unit section: outer face top to bottom, round the bottom, inner face up, round the top
  prof.push({ a: 1, b: 1, v: 0, inner: false }, { a: -1, b: 1, v: 1, inner: false });
  for (let i = 1; i < R; i++) { const t = (i / R) * Math.PI; prof.push({ a: -1 - Math.sin(t), b: Math.cos(t), v: 1, inner: i > R / 2 }); }
  prof.push({ a: -1, b: -1, v: 1, inner: true }, { a: 1, b: -1, v: 0, inner: true });
  for (let i = 1; i < R; i++) { const t = (i / R) * Math.PI; prof.push({ a: 1 + Math.sin(t), b: -Math.cos(t), v: 0, inner: i < R / 2 }); }
  prof.push(prof[0]);
  const M = prof.length, total = strapPath.getLength(), pos: number[] = [], uv: number[] = [], idx: number[] = [], p = new THREE.Vector3(), t = new THREE.Vector3(), o = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k <= segs; k++) {
    const f = k / segs, u = u0 + (u1 - u0) * f, [h, th] = size(f); strapPath.getPointAt(u, p); strapPath.getTangentAt(u, t); o.crossVectors(t, up).normalize();
    for (const q of prof) { const y = q.a > 1 ? h + (q.a - 1) * th : q.a < -1 ? -h + (q.a + 1) * th : q.a * h; pos.push(p.x + o.x * q.b * th, p.y + y, p.z + o.z * q.b * th); uv.push(...uvOf(u * total, q.v, q.inner)); }
  }
  for (let k = 0; k < segs; k++) for (let j = 0; j < M - 1; j++) { const a = k * M + j, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); }
  if (caps) for (const k of [0, segs]) { const c = pos.length / 3, base = k * M; let x = 0, y = 0, z = 0; for (let j = 0; j < M - 1; j++) { x += pos[(base + j) * 3]; y += pos[(base + j) * 3 + 1]; z += pos[(base + j) * 3 + 2]; } pos.push(x / (M - 1), y / (M - 1), z / (M - 1)); uv.push(0, 0); for (let j = 0; j < M - 1; j++) idx.push(...(k ? [c, base + j, base + j + 1] : [c, base + j + 1, base + j])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** One repeat of the strap pattern is four strap heights long. */
const REPEAT = STRAP_H * 2 * 4;
const strapGeometry = () => band(0.006, 0.994, 240, () => [STRAP_H, 0.011], (len, v, inner) => [len / REPEAT, inner ? 0.5 - 0.5 * v : 1 - 0.5 * v]);
/** The outriggers that take the strap into the frame, and the two sliders at the back. */
function hardwareGeometry() {
  const flat = (): P => [0.5, 0.5], ease = (x: number) => x * x * (3 - 2 * x);
  const sleeve = (a: number, b: number) => band(a, b, 26, (f) => { const k = ease(a < 0.5 ? f : 1 - f); return [0.262 - 0.045 * k, 0.05 - 0.03 * k]; }, flat, true);
  const slider = (a: number) => band(a - 0.008, a + 0.008, 4, () => [STRAP_H + 0.026, 0.026], flat, true);
  return { sleeves: merge([sleeve(0, 0.072), sleeve(0.928, 1)]), sliders: merge([slider(0.3), slider(0.7)]) };
}
/** Eight magnets in the seat, only seen once the lens is off. */
function magnetGeometry() {
  const parts: THREE.BufferGeometry[] = [], seat = loop(0, 0.033, SEAT - 0.002, 0), nrm = loop(0, 0.033, SEAT + 0.1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const j of [14, 38, 62, 100, 156, 194, 218, 242]) {
    a.fromArray(seat.p, j * 3); b.fromArray(nrm.p, j * 3).sub(a).negate().normalize(); q.setFromUnitVectors(up, b);
    const c = new THREE.CylinderGeometry(0.019, 0.019, 0.008, 20); c.applyQuaternion(q); c.translate(a.x, a.y, a.z); c.deleteAttribute('uv'); parts.push(c);
  }
  return merge(parts);
}

// ───────── surfaces drawn on canvas
const FONT = '"Mona Sans Variable", "Helvetica Neue", Arial, sans-serif';
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true, repeat = false) {
  const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = THREE.RepeatWrapping; return t;
}
/** VISTΛ: the last letter is the first one upside down. */
function wordmark(c: CanvasRenderingContext2D, x: number, y: number, size: number, track = 0.2) {
  c.save(); c.font = `600 ${size}px ${FONT}`; c.textBaseline = 'alphabetic'; (c as unknown as { fontStretch: string }).fontStretch = '125%';
  let at = x; for (const ch of 'VIST') { c.fillText(ch, at, y); at += c.measureText(ch).width + size * track; }
  const m = c.measureText('V'), top = m.actualBoundingBoxAscent; c.translate(at + m.width / 2, y - top / 2); c.rotate(Math.PI); c.fillText('V', -m.width / 2, top / 2); c.restore();
  return at + m.width - x;
}
const VENTS = 15;
function ventTexture(bump: boolean) {
  return canvas(4096, 256, (c) => {
    c.fillStyle = bump ? '#808080' : '#fff'; c.fillRect(0, 0, 4096, 256);
    // vents along the brow: the top of the outline is the first and last 8% of u
    for (const side of [0, 1]) for (let i = 0; i < VENTS; i++) {
      const u = 0.006 + (i / VENTS) * 0.079, x = (side ? 1 - u : u) * 4096, y = 256 * 0.52, w = 11, h = 46;
      c.save(); c.translate(x, y); c.transform(1, 0, side ? 0.5 : -0.5, 1, 0, 0); c.fillStyle = bump ? '#000' : '#1b1d21'; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, w / 2); c.fill(); c.restore();
    }
    if (bump) return;
    // parting line and a size mark on the temple
    c.fillStyle = 'rgb(0 0 0 / .1)'; c.fillRect(0, 256 * 0.93, 4096, 2);
    c.fillStyle = 'rgb(20 22 26 / .5)'; c.font = `500 15px "Geist Mono", ui-monospace, monospace`; c.textAlign = 'center';
    c.save(); c.translate(4096 * 0.186, 256 * 0.62); c.rotate(-Math.PI / 2); c.fillText('V—01  TORIC', 0, 0); c.restore();
  }, !bump, true);
}
function strapTexture(bump: boolean, mark: string) {
  return canvas(2048, 1024, (c) => {
    const half = 512;
    c.fillStyle = bump ? '#7a7a7a' : '#fff'; c.fillRect(0, 0, 2048, half); c.fillStyle = bump ? '#707070' : '#e9e9e9'; c.fillRect(0, half, 2048, half);
    // ribbed elastic: fine cords along the length, a faint weave across
    for (let y = 0; y < 1024; y += 6) { c.fillStyle = bump ? 'rgb(0 0 0 / .5)' : 'rgb(0 0 0 / .075)'; c.fillRect(0, y, 2048, 2); c.fillStyle = bump ? 'rgb(255 255 255 / .35)' : 'rgb(255 255 255 / .05)'; c.fillRect(0, y + 3, 2048, 1.5); }
    for (let x = 0; x < 2048; x += 4) { c.fillStyle = bump ? 'rgb(0 0 0 / .16)' : 'rgb(0 0 0 / .03)'; c.fillRect(x, 0, 1.5, 1024); }
    // woven mark, once a repeat, and a selvedge line
    c.fillStyle = bump ? 'rgb(255 255 255 / .55)' : mark; const w = wordmark(c, 0, -999, 190); wordmark(c, (2048 - w) / 2, half * 0.5 + 68, 190);
    c.fillStyle = bump ? 'rgb(255 255 255 / .3)' : mark; c.fillRect(0, half - 54, 2048, 7);
    // inside: three beads of silicone
    for (let i = 0; i < 3; i++) { c.strokeStyle = bump ? 'rgb(255 255 255 / .9)' : 'rgb(255 255 255 / .55)'; c.lineWidth = 16; c.beginPath(); for (let x = -8; x <= 2056; x += 8) { const y = half + 128 + i * 128 + Math.sin((x / 2048) * Math.PI * 12 + i) * 16; if (x < 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
  }, !bump, true);
}
/** Etched in the lower corner of the lens. */
function etchTexture() {
  return canvas(1024, 512, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 512); c.fillStyle = '#fff'; const [u, v] = LENS_UV(-0.74, -0.2); wordmark(c, u * 1024, (1 - v) * 512, 17, 0.32); }, false);
}

let shared: { lens: THREE.BufferGeometry; frame: THREE.BufferGeometry; foam: THREE.BufferGeometry; strap: THREE.BufferGeometry; sleeves: THREE.BufferGeometry; sliders: THREE.BufferGeometry; magnets: THREE.BufferGeometry; vent: THREE.Texture; ventBump: THREE.Texture; etch: THREE.Texture; strapBump: THREE.Texture; straps: Map<string, THREE.Texture>; none: THREE.Texture } | null = null;

export type LensUniforms = Record<string, THREE.IUniform>;
export class Goggle {
  readonly group = new THREE.Group();
  /** Everything but the lens. */
  readonly body = new THREE.Group();
  readonly lens: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly u: LensUniforms;
  /** What a hand can land on. */
  readonly solid: THREE.Object3D[];
  private frame: THREE.MeshPhysicalMaterial; private strap: THREE.MeshPhysicalMaterial; private foam: THREE.MeshPhysicalMaterial;

  /** `glass`: the lens is a window onto the mountain. Otherwise it is a mirror, and it can frost. */
  constructor(world: Record<string, THREE.IUniform>, glass: boolean) {
    shared ??= { lens: lensGeometry(), frame: frameGeometry(), foam: foamGeometry(), strap: strapGeometry(), ...hardwareGeometry(), magnets: magnetGeometry(), vent: ventTexture(false), ventBump: ventTexture(true), etch: etchTexture(), strapBump: strapTexture(true, ''), straps: new Map(),
      none: new THREE.DataTexture(new Uint8Array(4), 1, 1) };
    const g = shared; g.none.needsUpdate = true;
    this.frame = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: g.vent, bumpMap: g.ventBump, bumpScale: 2.2, roughness: 0.52, clearcoat: 0.35, clearcoatRoughness: 0.45 });
    this.foam = new THREE.MeshPhysicalMaterial({ color: 0x2b2d31, roughness: 1, sheen: 1, sheenRoughness: 0.7, sheenColor: new THREE.Color(0x6e7178) });
    this.strap = new THREE.MeshPhysicalMaterial({ color: 0xffffff, bumpMap: g.strapBump, bumpScale: 1.4, roughness: 0.92, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff) });
    const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 1, roughness: 0.28 });
    this.u = { ...world, uTrail: { value: g.none }, uFrostK: { value: glass ? 0 : 1 }, uEtch: { value: g.etch }, uWindow: { value: glass ? 1 : 0 }, uOpen: { value: 0 }, uWhite: { value: 0 }, uHover: { value: 0 }, uCursor: { value: new THREE.Vector2(0.5, 0.5) }, uGlass: { value: 0 },
      uCoatA: { value: new THREE.Color() }, uCoatB: { value: new THREE.Color() }, uCoatC: { value: new THREE.Color() }, uTint: { value: new THREE.Color() }, uSee: { value: new THREE.Vector4() } };
    this.lens = new THREE.Mesh(g.lens, new THREE.ShaderMaterial({ vertexShader: LENS_VERT, fragmentShader: LENS_FRAG, uniforms: this.u, side: THREE.DoubleSide }));
    // frost reaches the frame and the strap through the same map as the lens
    for (const m of [this.frame, this.foam, this.strap]) {
      m.onBeforeCompile = (s) => {
        s.uniforms.uTrail = this.u.uTrail; s.uniforms.uFrostK = this.u.uFrostK;
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BODY_VERT_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BODY_VERT}`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${BODY_FRAG_PARS}`).replace('#include <opaque_fragment>', `${BODY_FRAG}\n#include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'vista-frost';
    }
    const add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(geo, m); this.body.add(x); return x; };
    const frame = add(g.frame, this.frame); add(g.foam, this.foam); add(g.strap, this.strap); const sleeves = add(g.sleeves, this.frame); add(g.sliders, steel); add(g.magnets, steel);
    this.solid = [this.lens, frame, sleeves];
    this.group.add(this.body, this.lens); this.group.traverse((o) => { o.frustumCulled = false; });
  }
  /** Lens coating and the colours of the frame it ships with. */
  dress(l: Lens) {
    const u = this.u; u.uCoatA.value.set(l.coat[0]); u.uCoatB.value.set(l.coat[1]); u.uCoatC.value.set(l.coat[2]); u.uTint.value.set(l.tint); u.uSee.value.set(...l.see);
    this.frame.color.set(l.frame); this.strap.color.set(l.strap); this.foam.color.set(l.foam);
    let m = shared!.straps.get(l.mark); if (!m) { m = strapTexture(false, l.mark); shared!.straps.set(l.mark, m); }
    if (this.strap.map !== m) { const first = !this.strap.map; this.strap.map = m; if (first) this.strap.needsUpdate = true; }
  }
  /** Lifts the lens off its magnets. */
  lift(k: number) { this.lens.position.set(-0.06 * k, 0.02 * k, 0.86 * k); this.lens.rotation.set(-0.06 * k, 0.16 * k, 0); }
  /** Where a point on the frame falls on the map the lens shares with it. */
  static mapAt(p: THREE.Vector3, out: THREE.Vector2) { return out.set((Math.asin(Math.min(1, Math.max(-1, p.x / RH))) * RH) / 1.84 + 0.5, p.y / 1.1 + 0.5); }
}
