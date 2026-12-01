import * as THREE from 'three';
import * as F from './forge';
import { M3, add, mat, type Part } from './calibre';
import { Dial, DIAL, SUB } from './dial';
import { BODY, FIN, LIGHT, U, VERT, depthMat, metal, quality, tone } from './metal';
import { TAU } from './util';

/** Everything that goes round the movement. Drawn from the front: x right, y to twelve, z towards the wearer. */
const { cos, sin, PI, hypot } = Math;
const front = { flip: true } as const;
/** From front coordinates to the movement's, which is seen from behind. */
const at = (x: number, y: number, z: number): [number, number, number] => [-x, y, -z];
export let dial: Dial;
export const steelLook = { value: new THREE.Vector3(...tone.bright) }, handLook = { value: new THREE.Vector3(...tone.bright) }, caseLook = { top: { value: new THREE.Vector3(...tone.bright) } };

/** A hand: a faceted blade and the hub it turns on. */
const blade = (len: number, wide: number, at_: number, tail: number, hub: number, z: number, h: number) => F.weld(
  F.facet([[-tail, 0.02], [-tail * 0.86, wide * 0.36], [-hub * 0.4, wide * 0.16], [hub * 0.6, wide * 0.18], [at_, wide * 0.5], [len - 0.15, 0.035], [len, 0.012]], z, z + h * 0.25, z + h),
  F.turned([[0, z + h * 1.5], [hub * 0.5, z + h * 1.5], [hub * 0.86, z + h * 1.25], [hub, z + h * 0.9], [hub, z + 0.02], [0, z + 0.02]], 48, 30));

export function watch() {
  dial = new Dial(); const m = mat;
  m.case = metal({ fin: FIN.polish, top: 'bright', freq: 0.25 }); m.case.uniforms.uTop = m.case.uniforms.uBevel = m.case.uniforms.uFlank = caseLook.top;
  m.caseBrush = metal({ fin: FIN.circular, top: 'bright', spread: 0.2 }); m.caseBrush.uniforms.uTop = m.caseBrush.uniforms.uBevel = m.caseBrush.uniforms.uFlank = caseLook.top;
  m.hand = metal({ fin: FIN.polish, freq: 0.6 }); m.hand.uniforms.uTop = m.hand.uniforms.uBevel = m.hand.uniforms.uFlank = handLook;
  m.index = metal({ fin: FIN.polish, freq: 0.6 }); m.index.uniforms.uTop = m.index.uniforms.uBevel = m.index.uniforms.uFlank = handLook;
  m.sapphire = glass(); m.leather = leather(); m.gasket = metal({ fin: FIN.plain, top: 'black', bevel: 'black', flank: 'black', freq: 4 });

  /* Under the dial. */
  const mw: F.P = [2.72 * cos(0.35) + 0, 2.88 * sin(0.35)], len = 2.88, mp: F.P = [len * cos(0.35), len * sin(0.35)]; void mw;
  add('cannon', 'Cannon pinion', 'motion', at(0, 0, 0), [M3(F.weld(F.plate(F.teeth(12, 0.12, { head: 0.92, foot: 1.5, thick: 0.4 }), [F.ring(0.3, 24)], 1.2, 1.75, { top: 0.03, bottom: 0.02 }), F.drum(0.42, 1.7, 4.2, 0.03, 0.28, 40)), m.mirror)], { ...front, on: 'centre' });
  add('minutewheel', 'Minute wheel', 'motion', at(mp[0], mp[1], 0), [M3(F.plate(F.teeth(36, 0.12), F.windows(4, 0.6, 1.6, 0.36, 0.3, 0.08), 1.3, 1.5, { top: 0.03, bottom: 0.02 }), m.wheel), M3(F.weld(F.plate(F.teeth(10, 0.1152, { head: 0.92, foot: 1.5, thick: 0.4 }), [], 1.48, 2.0, { top: 0.03, bottom: 0.02 }), F.drum(0.16, 1.0, 2.15, 0.04, 0, 24)), m.mirror)], front);
  add('hourwheel', 'Hour wheel', 'motion', at(0, 0, 0), [M3(F.weld(F.plate(F.teeth(40, 0.1152), [F.ring(0.5, 32)], 1.78, 1.95, { top: 0.03, bottom: 0.02 }), F.drum(0.62, 1.9, 3.3, 0.03, 0.46, 44)), m.wheel)], front);
  const set = (id: string, name: string, x: number, y: number, n: number) => add(id, name, 'motion', at(x, y, 0), [M3(F.plate(F.teeth(n, 0.16), [F.ring(0.34, 24)], 1.25, 1.5, { top: 0.04, bottom: 0.02 }), m.steel), M3(F.drum(0.5, 1.2, 1.62, 0.05, 0, 32), m.mirror)], front);
  set('setting-1', 'Setting wheel', mp[0] + 3.2, mp[1] + 0.6, 20); set('setting-2', 'Intermediate wheel', mp[0] + 5.6, mp[1] - 1.1, 14);
  const rod = (pts: F.P[], s = 40) => { const g = F.turned(pts, s); g.rotateY(PI / 2); return g; };
  add('stem', 'Winding stem', 'motion', at(9.2, 0, 0.75), [M3(rod([[0, 11.2], [0.3, 11.2], [0.36, 11.1], [0.36, 6.0], [0.52, 5.9], [0.52, 4.9], [0.36, 4.8], [0.36, 3.6], [0.48, 3.5], [0.48, 1.4], [0.3, 1.3], [0.3, -0.6], [0.22, -0.8], [0, -0.85]]), m.mirror)], front);
  const cont = (n: number, r: number, l: number) => { const g = F.plate(F.teeth(n, (r * 2) / n, { head: 0.7, foot: 1.0, thick: 0.46 }), [F.ring(0.38, 24)], 0, l, { top: 0.1, bottom: 0.1 }); g.rotateY(PI / 2); return g; };
  add('windingpinion', 'Winding pinion', 'motion', at(12.3, 0, 0.75), [M3(cont(16, 1.0, 1.1), m.mirror)], front); add('clutch', 'Sliding pinion', 'motion', at(10.2, 0, 0.75), [M3(cont(14, 0.92, 1.7), m.mirror)], front);
  const lever = (id: string, name: string, f: F.Field, box: number, z0 = 1.12, z1 = 1.42) => add(id, name, 'motion', at(0, 0, 0), [M3(F.cutFrom(f, z0, z1, { top: 0.07, bottom: 0.02, crease: 45 }, box, 0.09), m.blackpol)], front);
  lever('yoke', 'Yoke', F.blend(0.6, F.bent([9.4, 5.6], [11.6, 2.6], [10.9, -0.9], 0.6, 0.34), F.disc(9.4, 5.6, 0.95)), 13); lever('settinglever', 'Setting lever', F.blend(0.6, F.bent([13.0, 3.2], [12.0, 1.4], [13.3, 0.2], 0.55, 0.4), F.finger([13.0, 3.2], [11.2, 4.4], 0.6, 0.3), F.disc(13, 3.2, 0.8)), 15.2, 1.46, 1.74);
  lever('yokespring', 'Yoke spring', F.blend(0.4, F.bent([6.2, 8.2], [4.4, 3.2], [9.9, 1.2], 0.3, 0.13), F.disc(6.2, 8.2, 0.8)), 13); lever('detent', 'Setting-lever spring', F.blend(0.6, F.bent([10.6, 7.6], [7.4, 4.2], [12.2, 2.2], 0.34, 0.16), F.disc(10.6, 7.6, 0.95), F.finger([10.6, 7.6], [8.9, 8.6], 0.8, 0.6)), 14, 1.76, 2.0);
  const sc = (id: string, name: string, x: number, y: number, z: number, r: number) => add(id, name, 'motion', at(x, y, z), [M3(F.screw(r, 0.3, 1.1, r * 0.45), m.blue)], { ...front, spin: x });
  sc('sc-yoke', 'Yoke screw', 9.4, 5.6, 1.42, 0.5); sc('sc-set', 'Setting-lever screw', 13, 3.2, 1.74, 0.42); sc('sc-ys', 'Yoke-spring screw', 6.2, 8.2, 1.42, 0.46); sc('sc-det', 'Spring screw', 10.6, 7.6, 2.0, 0.52); sc('sc-det2', 'Spring screw', 8.9, 8.6, 2.0, 0.4); sc('sc-mw', 'Minute-wheel screw', mp[0], mp[1], 2.02, 0.36);
  add('holder', 'Movement ring', 'motion', at(0, 0, 0), [M3(F.turned([[15.08, 1.0], [15.2, 1.12], [16.9, 1.12], [17.0, 1.0], [17.0, -0.6], [15.08, -0.6], [15.08, 1.0]], 160), m.goldsatin)], front);

  /* The dial, and what stands on it. */
  const bore = [F.ring(0.72, 40)];
  add('dial', 'Dial', 'dial', at(0, 0, 0), [M3(F.plate(F.ring(DIAL, 240), bore, 2.25, 2.62, { top: 0.05, bottom: 0.05 }), dial.mat)], front);
  for (const [i, a] of [[0, 2.2], [1, -0.9]] as F.P[]) add(`foot-${i}`, 'Dial foot', 'dial', at(14.2 * cos(a), 14.2 * sin(a), 0), [M3(F.drum(0.3, 1.2, 2.26, 0.04, 0, 24), m.brassplain)], front);
  const baton = (w: number, l: number, h: number) => F.plate(F.soften([[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]], 0.04, 3), [], 2.6, 2.6 + h, { top: Math.min(w, l) * 0.42, bottom: 0.02 });
  const g0 = baton(0.5, 2.5, 0.36);
  for (let i = 1; i <= 12; i++) { const a = PI / 2 - (i / 12) * TAU, r = 12.55; if (i === 12) { const g = F.weld(F.moved(baton(0.44, 2.5, 0.36), -0.42, 0), F.moved(baton(0.44, 2.5, 0.36), 0.42, 0)); add('index-12', 'Hour mark', 'dial', at(r * cos(a), r * sin(a), 0), [M3(g, m.index)], { ...front, spin: a - PI / 2 }); } else add(`index-${i}`, 'Hour mark', 'dial', at(r * cos(a), r * sin(a), 0), [M3(g0, m.index)], { ...front, spin: a - PI / 2 }); }

  /* Hands. */
  add('hand-h', 'Hour hand', 'hands', at(0, 0, 0), [M3(blade(9.5, 1.3, 3.1, 2.4, 0.92, 3.02, 0.34), m.hand)], front);
  add('hand-m', 'Minute hand', 'hands', at(0, 0, 0), [M3(F.weld(blade(14.4, 1.06, 4.4, 3.0, 0.78, 3.56, 0.32), F.turned([[0, 4.2], [0.2, 4.18], [0.32, 4.08], [0.32, 3.6], [0, 3.6]], 32)), m.hand)], front);
  add('hand-s', 'Seconds hand', 'hands', at(SUB[2][0][0], SUB[2][0][1], 0), [M3(F.weld(blade(3.75, 0.24, 0.8, 1.3, 0.36, 2.9, 0.14), F.drum(0.12, 2.6, 3.06, 0.03, 0, 20)), m.hand)], front);
  add('hand-f', 'Flying seconds hand', 'hands', at(SUB[3][1][0], SUB[3][1][1], 0), [M3(F.weld(blade(2.95, 0.22, 0.6, 1.0, 0.32, 2.9, 0.14), F.drum(0.12, 2.6, 3.06, 0.03, 0, 20)), m.hand)], front);

  /* The case. */
  const mid = F.turned([[17.3, 3.4], [18.75, 3.4], [19.05, 3.2], [19.35, 2.6], [19.45, 0.4], [19.45, -2.4], [19.3, -3.4], [18.9, -3.9], [17.3, -3.9], [17.3, 3.4]], 220, 24);
  const curve = (a: F.P, b: F.P, c: F.P, d: F.P, n = 18): F.Loop => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = 1 - t; return [0, 1].map((k) => w * w * w * a[k] + 3 * w * w * t * b[k] + 3 * w * t * t * c[k] + t * t * t * d[k]) as F.P; });
  const lugSide: F.Loop = [...curve([15.2, 3.1], [19.4, 3.3], [22.0, 0.4], [22.75, -3.1]), ...curve([22.8, -3.5], [22.8, -4.3], [22.0, -4.6], [21.4, -4.1], 8), ...curve([21.0, -3.75], [19.8, -2.9], [18, -2.9], [15.2, -2.9], 8)];
  const lugs: THREE.BufferGeometry[] = []; for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const g = F.plate(lugSide, [], 0, 2.9, { top: 0.34, bottom: 0.2, crease: 40 }); // profile (y, z) extruded along x
    const pa = g.getAttribute('position') as THREE.BufferAttribute, na = g.getAttribute('normal') as THREE.BufferAttribute; for (let i = 0; i < pa.count; i++) { const [u, v, w] = [pa.getX(i), pa.getY(i), pa.getZ(i)], [nu, nv, nw] = [na.getX(i), na.getY(i), na.getZ(i)]; const t = (u - 15.2) / 8, x = 9.95 + w * (1 - 0.26 * t * t) + 0.15 * t; pa.setXYZ(i, sx * x, sy * u, v); na.setXYZ(i, sx * nw, sy * nu, nv); }
    if (sx * sy > 0) { const ix = g.index!.array as Uint16Array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } } lugs.push(g); }
  add('case', 'Case', 'case', at(0, 0, 0), [M3(mid, m.caseBrush), M3(F.weld(...lugs), m.case)], front);
  add('bezel', 'Bezel', 'bezel', at(0, 0, 0), [M3(F.turned([[16.35, 4.55], [16.6, 4.86], [17.0, 4.9], [17.5, 4.78], [18.3, 4.3], [18.75, 3.75], [18.75, 3.42], [16.35, 3.42], [16.35, 4.55]], 220, 22), m.case)], front);
  add('rehaut', 'Flange', 'bezel', at(0, 0, 0), [M3(F.turned([[16.3, 3.7], [16.35, 3.42], [16.6, 2.64], [16.05, 2.64], [16.2, 3.2], [16.3, 3.7]], 180, 20), m.caseBrush)], front);
  add('gasket', 'Crystal gasket', 'bezel', at(0, 0, 0), [M3(F.turned([[16.2, 4.5], [16.36, 4.5], [16.36, 3.7], [16.2, 3.7], [16.2, 4.5]], 140), m.gasket)], front);
  add('crystal', 'Sapphire crystal', 'crystal', at(0, 0, 0), [M3(F.turned([[0, 5.75], [4, 5.7], [8, 5.54], [11, 5.32], [13.5, 5.06], [15.2, 4.82], [15.9, 4.68], [16.2, 4.5], [16.2, 3.8], [15.6, 3.8], [12, 4.2], [8, 4.5], [4, 4.66], [0, 4.7]], 160, 30), m.sapphire)], front);
  add('back', 'Case back', 'back', at(0, 0, 0), [M3(F.turned([[15.1, -5.7], [15.4, -6.05], [18.0, -6.0], [18.7, -5.4], [18.9, -3.92], [15.1, -3.92], [15.1, -5.7]].reverse() as F.P[], 200, 26), m.caseBrush)], front);
  add('backcrystal', 'Back crystal', 'back', at(0, 0, 0), [M3(F.turned([[0, -5.1], [14.9, -5.1], [15.1, -5.2], [15.1, -5.75], [14.7, -5.95], [0, -6.05]], 140, 30), m.sapphire)], front);
  add('backgasket', 'Back gasket', 'back', at(0, 0, 0), [M3(F.turned([[17.0, -3.7], [17.3, -3.7], [17.3, -3.9], [17.0, -3.9], [17.0, -3.7]], 120), m.gasket)], front);
  const crown: F.Loop = []; const CN = 34; for (let i = 0; i < CN; i++) { const a = (i / CN) * TAU; for (const [u, r] of [[0, 2.95], [0.18, 3.05], [0.42, 3.05], [0.6, 2.95], [0.8, 2.82]]) crown.push([r * cos(a + (u * TAU) / CN), r * sin(a + (u * TAU) / CN)]); }
  const cg = F.weld(F.plate(crown, [], 0, 2.7, { top: 0.34, bottom: 0.2, crease: 50 }), F.turned([[0, 2.95], [1.6, 2.92], [2.3, 2.78], [2.4, 2.68], [0, 2.68]], 60), F.drum(1.6, -0.8, 0.05, 0.05, 0, 48)); cg.rotateY(PI / 2);
  add('crown', 'Crown', 'case', at(19.9, 0, 0.1), [M3(cg, m.case)], front);
  for (const s of [-1, 1]) { const bar = F.weld(F.drum(0.75, -9.6, 9.6, 0.1, 0, 32), F.drum(0.4, -10.4, 10.4, 0.08, 0, 24)); bar.rotateY(PI / 2); add(`bar-${s}`, 'Spring bar', 'case', at(0, 20.9 * s, -2.5), [M3(bar, m.satin)], front); }
  /* Clamps that hold the movement in. */
  for (const [i, a] of [[0, 0.9], [1, -2.2]] as F.P[]) { add(`clamp-${i}`, 'Case clamp', 'winding', [15.4 * cos(a), 15.4 * sin(a), 0.6], [M3(F.cutFrom(F.blend(0.3, F.disc(0, 0, 0.7), F.finger([0, 0], [-1.3, 0], 0.5, 0.5)), 0, 0.22, { top: 0.05, bottom: 0.02, crease: 45 }, 2.4, 0.06), m.blackpol)], { spin: a }); add(`sc-clamp-${i}`, 'Clamp screw', 'winding', [15.4 * cos(a), 15.4 * sin(a), 0.82], [M3(F.screw(0.48, 0.28, 0.8, 0.2), m.blue)], { spin: a * 2 }); }

  /* The strap. */
  for (const s of [1, -1]) add(s > 0 ? 'strap-12' : 'strap-6', s > 0 ? 'Strap, buckle side' : 'Strap, long side', 'strap', at(0, 0, 0), [M3(band(s), m.leather)], front);
}

/** Half a strap: it leaves the lugs and falls away round the wrist. */
function band(s: number) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], zone: number[] = [], L = 70, W = 24, len = s > 0 ? 64 : 84;
  const path: [number, number, number][] = []; let y = 19.75, z = -2.3, a = 0.16; const ds = len / L; for (let i = 0; i <= L; i++) { path.push([y, z, a]); const u = i / L; a += (u < 0.12 ? 0.010 : 0.021) * (70 / L) * 0.62; y += cos(a) * ds; z -= sin(a) * ds; }
  const half = (u: number) => 9.55 - 1.9 * Math.min(1, u * 1.6) ** 1.2, sec = (j: number, w: number, th: number): [number, number, number, number, number] => { const t = j / W; if (t <= 0.5) { const x = (t * 4 - 1), e = Math.abs(x), b = e > 0.86 ? (e - 0.86) / 0.14 : 0; return [x * w, th * (0.5 + 0.28 * (1 - x * x) - 0.45 * b * b), x * 0.18 + Math.sign(x) * b * 0.9, 1, 0]; } const x = 1 - (t - 0.5) * 4; return [x * w, -th * 0.5, 0, -1, 3]; };
  for (let i = 0; i <= L; i++) { const [py, pz, pa] = path[i], u = i / L, w = half(u) * (s < 0 && u > 0.94 ? Math.sqrt(Math.max(0.02, 1 - ((u - 0.94) / 0.06) ** 2)) : 1), th = 2.5 * (1 - 0.35 * Math.min(1, u * 2.2)); for (let j = 0; j <= W; j++) { const [x, h, nx, nz, zo] = sec(j, w, th); const ny = sin(pa), nn = cos(pa); pos.push(x, s * (py + ny * h), pz + nn * h); const l = hypot(nx, nz); nor.push(nx / l, (s * ny * nz) / l, (nn * nz) / l); uv.push(x, u * len); zone.push(zo); } }
  for (let i = 0; i < L; i++) for (let j = 0; j < W; j++) { const a0 = i * (W + 1) + j, b = a0 + W + 1; if (s > 0) idx.push(a0, a0 + 1, b + 1, a0, b + 1, b); else idx.push(a0, b + 1, a0 + 1, a0, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('zone', new THREE.Float32BufferAttribute(zone, 1)); g.setIndex(idx); return g;
}
export const strapLook = { uHide: { value: new THREE.Color(0.05, 0.022, 0.012) }, uThread: { value: new THREE.Color(0.35, 0.27, 0.18) }, uHideTex: { value: null as THREE.Texture | null }, uScale: { value: 0 } };
function leather() {
  const uniforms = { ...U, ...strapLook };
  const x = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: VERT.replace('void main() {', 'varying vec2 vQ; void main() { vQ = uv;'), uniforms, defines: { TAPS: quality.taps }, fragmentShader: BODY + /* glsl */`
    uniform vec3 uHide, uThread; varying vec2 vQ;
    vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
    float pebble(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), d = g + h2(i + g) - f; float k = dot(d, d); if (k < a) { b = a; a = k; } else if (k < b) b = k; } return smoothstep(.0, .22, sqrt(b) - sqrt(a)); }
    float skin(vec2 q) { float f = smoothstep(.6, .15, fwidth(q.x * 3.2)); return (pebble(q * 3.2 + pebble(q * .7) * .3) * .7 + pebble(q * 7.4) * .3) * f + .6 * (1. - f); }
    void main() {
      vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), V = normalize(cameraPosition - vW); vec2 q = vQ; float e = .06, h = skin(q), hx = skin(q + vec2(e, 0)), hy = skin(q + vec2(0, e));
      N = normalize(N - (vX * (hx - h) + vY * (hy - h)) * .55); vec3 c = uHide * (.72 + .4 * h);
      float edge = 9.55 - 1.9 * min(1., pow(clamp(q.y / 64. * 1.6, 0., 1.), 1.2)) - 1.25, dx = abs(abs(q.x) - edge), st = fract(q.y / 2.35), on = smoothstep(.17, .10, dx) * smoothstep(.02, .07, st) * smoothstep(.72, .67, st);
      float pit = smoothstep(.34, .12, dx) ; c *= 1. - .35 * pit; c = mix(c, uThread * (.6 + .5 * sin((st * 5. + dx) * 9.)), on); N = normalize(N + vX * sign(q.x) * (abs(q.x) - edge) * on * 3.);
      vec3 d = light(N, 5.6) * .9 + vec3(.03); float nv = clamp(dot(N, V), 0., 1.), k = keylight(vW, normalize(vN));
      vec3 col = c * d * mix(.42, 1., k) + light(reflect(-V, N), 4.2) * (.035 + .22 * pow(1. - nv, 4.)) * mix(.4, 1., k) * mix(1., .4, on);
      gl_FragColor = vec4(col, 1.);
    }` });
  x.userData.depth = depthMat({}, uniforms); return x;
}
/** Sapphire: almost nothing but what it reflects. */
export const glassU = { uGlass: { value: 1 } };
function glass() {
  return new THREE.ShaderMaterial({ vertexShader: VERT, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, ...glassU }, defines: { TAPS: quality.taps }, fragmentShader: BODY + /* glsl */`
    uniform float uGlass;
    void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (!gl_FrontFacing) N = -N; float nv = clamp(dot(N, V), 0., 1.), f = .035 + .9 * pow(1. - nv, 4.); float side = step(1.5, vZ) * step(vZ, 2.5);
      vec3 c = light(reflect(-V, N), .6) * f * vec3(.92, .97, 1.) * .8; float a = clamp(pow(1. - nv, 3.) * .5 + side * .12, 0., .6); gl_FragColor = vec4(c + vec3(.10, .13, .12) * a, a * .5) * uGlass; }` });
}
export { LIGHT };
export type { Part };
