import * as THREE from 'three';
import { parts, type Layer, type Part } from './calibre';
import type { Clock } from './clock';
import type { Model } from './dial';
import { drawn, type Turn } from './train';
import { TAU, clamp, lerp } from './util';

/** The page is made of one set of parts, put down in different places. A pose says where each of them is. */
export type Place = { p: THREE.Vector3; q: THREE.Quaternion; s: number; v: boolean };
export const place = (): Place => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, v: true });
export type Pose = (part: Part, o: Place) => void;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), FLIP = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI);

export const LINE: Layer[] = ['crystal', 'bezel', 'hands', 'dial', 'motion', 'plate', 'train', 'bridges', 'balance', 'winding', 'case', 'back'];
const MID: Record<Layer, number> = { crystal: -5, bezel: -4, hands: -3.4, dial: -2.5, motion: -1.6, plate: -0.4, train: 1, bridges: 2.8, balance: 3.6, winding: 3.6, case: 0, back: 5.2, strap: 0 };
/** Where the middle of a layer really is, and how much it grows when it is pointed at. */
const HEART: Partial<Record<Layer, [number, number]>> = { balance: [8.6, 0.4], winding: [-3.6, 4.4], train: [0.6, 0.8], hands: [0, 1.2] };
const GROW: Partial<Record<Layer, number>> = { balance: 2.1, winding: 1.7, train: 1.42, hands: 1.35, bridges: 1.12, motion: 1.04, case: 0.95 };
/** How far each layer stands from the one before it. */
const GAP = [0, 0.3, 0.85, 0.8, 1.05, 0.8, 0.95, 1.0, 0.95, 0.85, 1.75, 0.8];
/** These show their finished side in the line, which is the other one. */
const TURNED = new Set<Layer>(['bridges', 'balance', 'winding']);
const INSIDE = new Set<Layer>(['motion', 'plate', 'train', 'bridges', 'balance', 'winding', 'back']);
const COLUMN = new Set(['barrel', 'lid', 'arbor', 'mainspring', 'centre', 'third', 'fourth', 'escape', 'lever', 'stone-in', 'stone-out', 'balance', 'staff', 'roller', 'impulse', 'hairspring', 'collet', 'stud']);
const ARBOR: Record<string, number> = { barrel: 0, centre: 1, third: 2, fourth: 3, escape: 4, lever: 5, balance: 6 };
export const arborOf = (p: Part) => (p.on ? ARBOR[p.on] : ['arbor', 'mainspring', 'lid'].includes(p.id) ? 0 : p.id === 'hairspring' || p.id === 'stud' ? 6 : -1);
export const inColumn = (p: Part) => COLUMN.has(p.id) || p.id.startsWith('weight-');

export class Poses {
  model: Model = 2; was: Model = 2; swap = 1; hands = { x: 0, y: 0 };
  line = { tall: false, out: 1, time: 0, sway: 0, h: LINE.map(() => 0), rest: [] as number[], x: [] as number[] }; tilt = { x: 0, y: 0 }; lidOff = 0; dy = -47; roll = 0; far = 1; clear = 0; upto = 9;
  readonly slots = new Map<string, [number, number]>(); knollSize = { w: 200, h: 120 };
  constructor(private clock: Clock) {}

  private spin(p: Part, t: Turn) {
    const h = this.clock.hands; switch (p.id) { case 'hand-h': return h.h; case 'hand-m': return h.m; case 'hand-s': return h.s; case 'hand-f': return h.f; }
    return p.on ? (p.flip ? -t[p.on] + p.spin : t[p.on] + p.spin) : p.spin;
  }
  private own(p: Part, t: Turn, o: THREE.Quaternion) { o.setFromAxisAngle(ZZ, this.spin(p, t)); if (p.flip) o.premultiply(FLIP); return o; }
  /** How much of this part belongs to the model on show: hands and marks come and go. */
  private shown(p: Part) {
    const has = (m: Model) => (p.id === 'hand-m' ? m > 0 : p.id === 'hand-s' ? m > 1 : p.id === 'hand-f' ? m > 2 : p.id === 'index-6' ? m < 2 : p.id === 'index-9' ? m < 3 : true);
    return lerp(has(this.was) ? 1 : 0, has(this.model) ? 1 : 0, this.swap);
  }
  /** Put together, at O, turned by Q. */
  put(p: Part, o: Place, O: THREE.Vector3, Q: THREE.Quaternion, t = this.clock.built) { this.own(p, t, q1); o.p.copy(p.at).applyQuaternion(Q).add(O); o.q.copy(Q).multiply(q1); o.s = 1; o.v = true; }

  /** Whole, face up. */
  front = (x: number, y: number, z = 14, strap = 0): Pose => (p, o) => {
    q2.setFromAxisAngle(Y, Math.PI + this.tilt.x).premultiply(v2q(X, this.tilt.y)); this.put(p, o, v1.set(x, y, z), q2); o.s = this.shown(p); o.v = !INSIDE.has(p.layer) && !p.id.startsWith('foot') && o.s > 0.01;
    if (p.layer === 'strap') { const s = p.id === 'strap-12' ? 1 : -1; o.v = strap > 0.001; o.p.y += s * (1 - strap) * 90; }
  };
  /** Whole, seen from behind. */
  back = (x: number, y: number, z = 8): Pose => (p, o) => {
    q2.setFromAxisAngle(Y, this.tilt.x).premultiply(v2q(X, this.tilt.y)); this.put(p, o, v1.set(x, y, z), q2);
    const off = p.layer === 'case' || p.layer === 'back' || p.layer === 'bezel' || p.layer === 'crystal' || p.layer === 'dial' || p.layer === 'hands' || p.id === 'holder' || p.id.includes('clamp'); o.v = !off && p.layer !== 'strap';
    if (off) { const s = this.slots.get(p.id) ?? [0, 0], k = p.layer === 'dial' || p.layer === 'hands' ? 0 : 1; o.p.set(s[0] + (s[0] < 0 ? -1 : 1) * 110 * k, s[1] - (k ? 20 : 120), 14); }
  };

  /** Taken apart along its own axis, right across the page. `h` is how far each layer has been opened; it stays where it is and the others make room. */
  lineUp() {
    const L = this.line, n = LINE.length, want = L.tall ? 118 : 119; let x = 0; const raw = LINE.map((_, i) => (x += i ? GAP[i] : 0)); L.rest = raw.map((v) => (v / raw[n - 1] - 0.5) * want * L.out);
    x = L.rest[0]; L.x = L.rest.map((v, i) => { if (i) x += v - L.rest[i - 1] + (L.tall ? 6.5 : 8.5) * (L.h[i - 1] + L.h[i]); return x; });
    let sum = 0, off = 0; for (let i = 0; i < n; i++) { sum += L.h[i]; off += L.h[i] * (L.rest[i] - L.x[i]); } if (sum > 1e-4) { off /= sum; for (let i = 0; i < n; i++) L.x[i] += off; }
  }
  laid: Pose = (p, o) => {
    const L = this.line, i = LINE.indexOf(p.layer); if (i < 0) { o.v = false; o.s = 1; o.p.set(0, 0, -50); return; }
    const h = L.h[i], wave = L.sway * Math.sin(L.time * 0.55 + i * 0.5), th = (L.tall ? 1.0 : 1.02) - h * 0.74 - (1 - L.out) * 0.42 + wave * 0.016 * (1 - h), turned = TURNED.has(p.layer);
    q2.setFromAxisAngle(L.tall ? X : Y, -th); if (!turned) q2.multiply(FLIP); this.own(p, this.clock.built, q1); const c = HEART[p.layer], z = 1 + h * ((GROW[p.layer] ?? 1.04) - 1); o.p.copy(p.at); o.p.z -= MID[p.layer]; if (c) { o.p.x -= c[0]; o.p.y -= c[1]; } o.p.multiplyScalar(z).applyQuaternion(q2); o.q.copy(q2).multiply(q1);
    const u = L.x[i] + wave * 0.16; if (L.tall) o.p.y -= u; else o.p.x += u; o.p.z += 34 - L.x[i] * 0.36 + h * 19 + wave * 0.25; o.s = this.shown(p); o.v = o.s > 0.01; o.s *= z;
  };

  /** Knolled: every part flat on the bench, in rows. */
  knoll: Pose = (p, o) => {
    const s = this.slots.get(p.id); o.s = 1; if (!s) { o.v = false; o.p.set(0, -300, 0); o.q.identity(); return; }
    o.v = true; const a = LIES[p.id] ?? (p.on || /^(index|weight|hand)/.test(p.id) ? 0 : p.spin % TAU); q1.setFromAxisAngle(ZZ, a); v1.set(p.box.x, p.box.y, 0).applyQuaternion(q1);
    o.p.set(s[0] - v1.x, s[1] - v1.y, 0.06 - p.box.z0); o.q.copy(q1);
  };
  arrange(aspect: number) {
    const tall = aspect < 0.85, rows = tall ? TALL : ROWS; let W = tall ? 104 : 216; this.slots.clear();
    const list = new Map(parts.map((p) => [p.id, p])), seen = new Set<string>(), pick = (pat: string) => parts.filter((p) => !seen.has(p.id) && p.layer !== 'strap' && (pat.endsWith('*') ? p.id.startsWith(pat.slice(0, -1)) : p.id === pat)).map((p) => (seen.add(p.id), p.id));
    const size = (id: string) => { const p = list.get(id)!, lies = Math.abs(Math.sin(LIES[id] ?? 0)) > 0.7; return lies ? [p.box.h, p.box.w] : [p.box.w, p.box.h]; };
    const built = rows.map((r) => r.flatMap((e) => { const [head, ...inside] = e.split('>'); const ids = pick(head); for (const n of inside) pick(n); return ids.map((id) => ({ id, inside })); })).filter((r) => r.length);
    const high = built.map((r) => Math.max(...r.map((c) => size(c.id)[1]))), total = high.reduce((a, b) => a + b, 0), top = tall ? 0.27 : 0.265; W = Math.max(W, ((total + (tall ? 2.6 : 2.4) * (rows.length - 1)) / (tall ? 0.70 : 0.695)) * aspect); const H = W / aspect, wide = W * 0.93; this.knollSize = { w: W, h: H }; const air = Math.min(9, (H * (tall ? 0.70 : 0.695) - total) / (rows.length - 1)); let y = H * (0.5 - top);
    built.forEach((r, k) => { const w = r.map((c) => size(c.id)[0]), sum = w.reduce((a, b) => a + b, 0), g = Math.min(tall ? 5 : 8, (wide - sum) / Math.max(1, r.length - 1)); let x = -wide / 2; const sp = sum + g * (r.length - 1) < wide * 0.75 ? g : (wide - sum) / Math.max(1, r.length - 1); if (tall) x = -(sum + sp * (r.length - 1)) / 2; y -= high[k] / 2; r.forEach((c, i) => { this.slots.set(c.id, [x + w[i] / 2, y]); for (const n of c.inside) this.slots.set(n, [x + w[i] / 2, y]); x += w[i] + sp; }); y -= high[k] / 2 + air; });
  }

  /** The train drawn out, barrel at the top, balance at the bottom. Everything else is pushed off the bench. */
  column: Pose = (p, o) => {
    if (p.id === 'dial') return this.disc(0)(p, o);
    const k = arborOf(p); if (k < 0 || !inColumn(p)) { this.knoll(p, o); const s = this.slots.get(p.id) ?? [0, 0], side = s[0] >= 0 ? 1 : -1; o.p.x += side * 95 + s[0] * 0.5; o.v = Math.abs(s[0]) > 0; if (p.layer === 'strap') o.v = false; return; }
    const at = drawn.at[k]; this.own(p, this.clock.drawn, q1); if (p.id === 'stud') q1.setFromAxisAngle(ZZ, 0.6); o.q.copy(q1); o.p.set(at[0], at[1], 2.7); o.s = 1; o.v = true;
    if (k > this.upto) { const e = clamp(k - this.upto); o.s = 1 - e; o.v = e < 0.99; o.p.y -= e * 3; }
    if (p.id === 'lid') { o.p.x += this.lidOff * 30; o.p.y += this.lidOff * 12; o.p.z += Math.sin(this.lidOff * Math.PI) * 5 + this.lidOff * 3; o.q.premultiply(v2q(ZZ, -this.lidOff * 2.4)); o.v = this.lidOff < 0.995; }
    if (this.clear > 0 && (k === 6 && !['roller', 'impulse', 'staff'].includes(p.id) || k === 3)) { const e = this.clear; if (k === 3) { o.p.y += e * 9; o.p.z += e * 6; } else { o.p.y -= e * 13; o.p.z += e * 8; } o.v = e < 0.995; }
  };
  /** The dial alone, on the bench below the train. */
  disc = (x: number): Pose => (p, o) => { if (p.id !== 'dial') { this.knoll(p, o); o.v = false; return; } o.v = true; o.s = 1; o.p.set(x, this.dy, 0.5); o.q.setFromAxisAngle(X, this.tilt.y).multiply(v2q(Y, this.tilt.x)).multiply(v2q(ZZ, this.roll)); };
  /** Where the rest of the watch comes from when it closes round the dial. */
  wings: Pose = (p, o) => {
    const x = 0, y = this.dy; if (p.id === 'dial') return this.disc(x)(p, o); this.front(x, y, 14, 1)(p, o); o.v = !INSIDE.has(p.layer) && p.layer !== 'strap' && !p.id.startsWith('foot') && this.shown(p) > 0.01;
    const k = this.far; if (p.id.startsWith('index')) { const a = Math.atan2(p.at.y, -p.at.x); o.p.x += Math.cos(a) * 46 * k; o.p.y += Math.sin(a) * 46 * k; } else if (p.id.startsWith('hand')) { o.p.y += 60 * k; o.p.z += 24; } else if (p.layer === 'case') { o.p.y -= 78 * k; o.p.z -= 11; } else if (p.layer === 'bezel') { o.p.x += 92; o.p.z += 16; } else { o.p.x -= 92; o.p.z += 26; }
    if (p.layer === 'strap') o.v = false;
  };
}
const qq = new THREE.Quaternion(); const v2q = (a: THREE.Vector3, r: number) => qq.setFromAxisAngle(a, r);

/** Laid on their side, so that the rows stay straight. */
const LIES: Record<string, number> = { 'hand-h': -Math.PI / 2, 'hand-m': -Math.PI / 2, 'hand-s': -Math.PI / 2, 'hand-f': -Math.PI / 2 };
const ROWS: string[][] = [
  ['barrel', 'lid', 'mainspring', 'arbor', 'ratchet', 'crownwheel', 'crowncore', 'centre', 'third', 'fourth', 'escape', 'lever', 'stone-in', 'stone-out', 'balance', 'hairspring', 'collet', 'staff', 'roller', 'impulse'],
  ['case', 'dial', 'holder>plate', 'bezel>crystal', 'back>backcrystal'],
  ['bridge-barrel', 'bridge-train', 'bridge-cock', 'bridge-fourth', 'bridge-escape', 'bridge-pallet', 'hourwheel', 'minutewheel', 'cannon', 'setting-1', 'setting-2', 'windingpinion', 'clutch', 'yoke', 'yokespring', 'detent', 'settinglever', 'click', 'click-spring', 'arm', 'stud'],
  ['hand-h', 'hand-m', 'hand-s', 'hand-f', 'index-*', 'stem', 'crown', 'bar--1', 'bar-1', 'foot-*'],
  ['screw-*', 'ratchet-screw', 'core-screw-*', 'click-screw', 'sc-*', 'clamp-*', 'lyre', 'shock', 'endstone', 'chaton-*', 'jewel-*', 'weight-*'],
];
const TALL: string[][] = [
  ['case', 'dial'], ['holder>plate', 'bezel>crystal', 'ratchet'], ['barrel', 'lid', 'mainspring', 'arbor', 'centre', 'third', 'fourth'], ['bridge-barrel', 'bridge-train', 'bridge-cock', 'bridge-fourth', 'bridge-escape', 'bridge-pallet', 'crownwheel'], ['escape', 'lever', 'stone-in', 'stone-out', 'balance', 'hairspring', 'collet', 'staff', 'roller', 'impulse', 'hourwheel', 'minutewheel', 'cannon', 'setting-1', 'setting-2'],
  ['windingpinion', 'clutch', 'yoke', 'yokespring', 'detent', 'settinglever', 'click', 'click-spring', 'arm', 'stud', 'stem', 'crown', 'crowncore'], ['hand-h', 'hand-m', 'hand-s', 'hand-f', 'index-*'], ['screw-*', 'ratchet-screw', 'core-screw-*', 'click-screw', 'sc-*', 'clamp-*'], ['lyre', 'shock', 'endstone', 'chaton-*', 'jewel-*', 'weight-*'], ['bar--1', 'bar-1', 'foot-*'],
];

/** From one pose to another. Each part sets off in its own time and lifts on the way. */
export function between(p: Part, a: Pose, b: Pose, u: number, delay: number, spread: number, lift: number, A: Place, B: Place, o: Place) {
  const t = clamp((u * (1 + spread) - delay * spread)); const e = t * t * t * (t * (t * 6 - 15) + 10);
  if (e <= 0) { a(p, o); return; } if (e >= 1) { b(p, o); return; }
  a(p, A); b(p, B); o.p.lerpVectors(A.p, B.p, e); o.p.z += Math.sin(e * Math.PI) * lift; o.q.slerpQuaternions(A.q, B.q, e); o.s = lerp(A.s, B.s, e); o.v = A.v || B.v;
}
