import * as THREE from 'three';
import * as F from './forge';
import { ARBOR_A as A, ARBOR_B as B, ARBOR_C as C, ARBOR_E as E, ARBOR_F as S, ARBOR_P as P, ARBOR_T as T, M, N, gap, type Turn } from './train';
import { FIN, metal, rubyMat, type Look } from './metal';
import { TAU } from './util';

/** A part: what it is, where it lives in the movement, and what it turns with. */
export type Part = {
  id: string; name: string; layer: Layer; group: THREE.Group; meshes: THREE.Mesh[];
  /** Its place. Bridge side up; `flip` turns it over to face the dial. */
  at: THREE.Vector3; flip: boolean; spin: number;
  /** The arbor it is planted on, and where on it. */
  on?: keyof Turn; off?: F.P; r: number; index: number;
  /** Its outline on the bench: middle, size, and how far it reaches below itself. */
  box: { x: number; y: number; w: number; h: number; z0: number; z1: number };
};
export type Layer = 'crystal' | 'bezel' | 'hands' | 'dial' | 'motion' | 'plate' | 'train' | 'bridges' | 'balance' | 'winding' | 'case' | 'back' | 'strap';
export const parts: Part[] = [];
export const byId = new Map<string, Part>();

/** The arms and screws of the balance, seen at several moments at once, because they are too fast to be seen at one. */
export const GHOSTS = 20, blur = {} as { arms: THREE.InstancedMesh; weights: THREE.InstancedMesh };
export const M3 = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; return x; };
export function add(id: string, name: string, layer: Layer, at: [number, number, number], meshes: THREE.Mesh[], o: Partial<Pick<Part, 'flip' | 'spin' | 'on' | 'off'>> = {}) {
  const group = new THREE.Group(); group.add(...meshes);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const m of meshes) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!; x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); y0 = Math.min(y0, b.min.y); y1 = Math.max(y1, b.max.y); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); }
  const p: Part = { id, name, layer, group, meshes, at: new THREE.Vector3(...at), flip: false, spin: 0, r: Math.hypot(x1 - x0, y1 - y0) / 2, index: parts.length, box: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, z0, z1 }, ...o };
  parts.push(p); byId.set(id, p); return p;
}

export const mat = {} as Record<string, THREE.ShaderMaterial>;
const look = (k: string, o: Look) => (mat[k] = metal(o));

/** What is cut into the plate. */
function engraving() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d')!, k = 2048 / 30; g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const arc = (t: string, r: number, deg: number, size: number, gapw: number, font: string) => { g.font = font.replace('$', String(size * k)); const w = [...t].map((ch) => g.measureText(ch).width + gapw * k); let a = (-deg * Math.PI) / 180 - w.reduce((x, y) => x + y, 0) / 2 / (r * k); [...t].forEach((ch, i) => { a += w[i] / 2 / (r * k); g.save(); g.translate(1024 + Math.cos(a) * r * k, 1024 + Math.sin(a) * r * k); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); a += w[i] / 2 / (r * k); }); };
  arc('CHRONOS', 12.6, 49, 1.5, 0.22, '300 $px "Imbue Variable", serif'); arc('CALIBRE S · N° 041', 11.6, 49, 0.56, 0.07, '500 $px "Host Grotesk Variable", sans-serif'); arc('SEVENTEEN RUBIES', 10.75, 49, 0.56, 0.07, '500 $px "Host Grotesk Variable", sans-serif');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

export function materials() {
  look('plateFloor', { fin: FIN.pearls, top: 'pale', size: 1.05, freq: 0.9, amp: 0.10 });
  look('plateTop', { fin: FIN.frost, top: 'pale', bevel: 'gold', flank: 'pale', text: engraving(), box: [-15, -15, 30, 30], ink: 'black' });
  look('bridge', { fin: FIN.stripes, top: 'german', bevel: 'bright', flank: 'german', size: 1.5, angle: 0.62, spread: 0.27 });
  look('bridgeUnder', { fin: FIN.frost, top: 'german' });
  look('wheel', { fin: FIN.circular, top: 'gold', bevel: 'gold', flank: 'brass', spread: 0.22 });
  look('steel', { fin: FIN.circular, top: 'steel', spread: 0.2 }); look('mirror', { top: 'steel', bevel: 'bright', freq: 0.2 }); look('blackpol', { top: 'steel', bevel: 'bright', freq: 0.05 });
  look('snail', { fin: FIN.snail, top: 'steel', bevel: 'bright', flank: 'steel', angle: 0.62 });
  look('blue', { top: 'blue', bevel: 'blue', flank: 'blue', freq: 0.5 }); look('gold', { top: 'gold', bevel: 'gold', freq: 0.5 }); look('goldsatin', { fin: FIN.circular, top: 'gold', spread: 0.2 });
  look('barrel', { fin: FIN.circular, top: 'pale', bevel: 'gold', flank: 'pale', spread: 0.24 }); look('lid', { fin: FIN.snail, top: 'pale', bevel: 'gold', angle: 0.5 });
  look('balance', { fin: FIN.circular, top: 'copper', bevel: 'gold', flank: 'copper', spread: 0.2 });
  look('main', { wound: true, top: 'steel', flank: 'steel', freq: 1.5 }); look('hair', { wound: true, top: 'blue', flank: 'blue', freq: 1 });
  look('satin', { fin: FIN.plain, top: 'steel', bevel: 'bright', freq: 2.6 }); look('brassplain', { fin: FIN.plain, top: 'brass', freq: 2.2 });
  mat.ruby = rubyMat();
}

const { hypot, cos, sin, PI } = Math;
const pol = (r: number, d: number): F.P => [r * cos((d * PI) / 180), r * sin((d * PI) / 180)];
export const Z = { bridge: 2.45, bridgeT: 3.25, cock: 4.0, cockT: 4.75 };
const RIM = 14.35;

/* ---------- Bridges: each a smooth union of a root on the rim and the fingers that reach the pivots. ---------- */
const K: F.P = [A[0] - Math.sqrt(8.2 ** 2 - A[1] ** 2), 0];
const disc = F.disc, rim = disc(0, 0, RIM);
const clearBalance = disc(B[0], B[1], 5.46);
export const shapes = {
  barrel: F.both(rim, F.less(F.blend(2.2, F.finger(A, K, 3.4, 2.75), F.band(10.8, 14.8, 93, 189), F.finger(pol(12.4, 118), A, 3.6, 3.2), F.finger(pol(12.6, 180), K, 2.1, 2.2)), disc(C[0], C[1], 3.0), 0.8)),
  train: F.both(rim, F.less(F.less(F.blend(1.4, F.bent([-14.4, -7.6], [-2.6, -5.4], C, 3.5, 0.9), disc(C[0], C[1], 1.7), disc(T[0], T[1], 1.48)), clearBalance, 0.3), F.finger(A, K, 4.1, 3.3), 0.6)),
  fourth: F.both(rim, F.blend(0.9, F.finger(pol(15.2, 258), S, 4.4, 0.8), disc(S[0], S[1], 1.42))),
  escape: F.both(rim, F.blend(0.9, F.finger(pol(15.2, 301), E, 4.0, 0.75), disc(E[0], E[1], 1.3))),
  pallet: F.blend(0.8, F.finger([8.9, -6.1], P, 1.25, 0.62), disc(P[0], P[1], 0.95)),
  cock: F.both(rim, F.blend(1.0, F.bent([15.6, 4.6], [12.6, -0.9], B, 4.3, 0.55), disc(B[0], B[1], 1.5))),
};
const screws: [string, F.P, number, number][] = [ // which bridge, where, seat, radius
  ['barrel', pol(12.75, 101), Z.bridgeT, 0.92], ['barrel', pol(12.75, 146), Z.bridgeT, 0.92], ['barrel', pol(12.75, 184), Z.bridgeT, 0.92],
  ['train', pol(12.75, 211), Z.bridgeT, 0.92], ['fourth', pol(12.55, 258), Z.bridgeT, 0.86], ['escape', pol(12.55, 301), 2.85, 0.82], ['cock', pol(12.5, 9), Z.cockT, 0.95], ['pallet', [8.75, -6.0], 2.2, 0.55],
];

/** A bridge: its finished face, the foot under it, and the holes that take jewels and screws. */
function bridge(id: string, name: string, layer: Layer, f: F.Field, z0: number, z1: number, jewels: [F.P, number][], foot: F.Field | null, o: { bevel?: number; box?: number; step?: number; m?: string } = {}) {
  const holes: F.Loop[] = [], floors: THREE.BufferGeometry[] = [];
  for (const [p, r] of jewels) holes.push(F.ring(r + 0.02, r > 1.1 ? 160 : 64, p[0], p[1]));
  for (const [b, p, , r] of screws) if (b === id) { holes.push(F.ring(r + 0.16, 56, p[0], p[1])); floors.push(F.moved(F.drum(r + 0.2, z0 + 0.02, z1 - 0.44, 0.01, 0, 40), p[0], p[1])); }
  const bevel = o.bevel ?? 0.2, top = F.cutFrom(f, z0, z1, { top: bevel, bottom: 0.04, crease: 40 }, o.box ?? 15.2, o.step ?? 0.13, holes), m = mat[o.m ?? 'bridge'];
  const meshes = [M3(top, m)];
  if (floors.length) meshes.push(M3(F.weld(...floors), mat.satin));
  if (foot) meshes.push(M3(F.cutFrom(foot, 0.56, z0, { top: 0.02, bottom: 0.04 }, o.box ?? 15.2, 0.2), mat.bridgeUnder));
  return add(`bridge-${id}`, name, layer, [0, 0, 0], meshes);
}
const jewel = (id: string, name: string, p: F.P, z: number, r: number, hole: number, layer: Layer = 'bridges', flip = false, set = true) => {
  const n = id === 'centre' ? 200 : 72;
  if (set) add(`chaton-${id}`, `Gold setting, ${name}`, layer, [p[0], p[1], flip ? z + 0.36 : z - 0.36], [M3(F.chaton(r * 1.5, r * 0.98, 0.37, n), mat.gold)], { flip });
  add(`jewel-${id}`, `Ruby, ${name}`, layer, [p[0], p[1], flip ? z + 0.33 : z - 0.33], [M3(F.ruby(r, hole, 0.3, n), mat.ruby)], { flip });
};

/** A wheel and the pinion it is riveted to. */
function wheel(id: keyof Turn, name: string, at: F.P, n: number, m: number, z: [number, number], win: [number, number, number, number, number], pin: [number, number, number, number] | null, arbor: [number, number], hub: number, o: { rim?: F.Loop; mat?: string; bevel?: number } = {}) {
  const [arms, r0, r1, w0, w1] = win, meshes: THREE.Mesh[] = [];
  const body = F.plate(o.rim ?? F.teeth(n, m), F.windows(arms, r0, r1, w0, w1, 0.10), z[0], z[1], { top: o.bevel ?? 0.034, bottom: 0.02, crease: o.rim ? 36 : 58 });
  meshes.push(M3(body, mat[o.mat ?? 'wheel']));
  const steel = [F.turned([[0, arbor[1]], [0.03, arbor[1] - 0.003], [0.055, arbor[1] - 0.012], [0.074, arbor[1] - 0.03], [0.085, arbor[1] - 0.06], [0.09, arbor[1] - 0.3], [0.2, arbor[1] - 0.42], [0.22, z[1] + 0.16], [hub, z[1] + 0.13], [hub + 0.03, z[1] + 0.1], [hub + 0.03, z[0] - 0.12], [0.22, z[0] - 0.14], [0.2, arbor[0] + 0.42], [0.09, arbor[0] + 0.3], [0.085, arbor[0] + 0.02], [0, arbor[0]]], id === 'centre' ? 120 : 40, 40)];
  if (pin) steel.push(F.plate(F.teeth(pin[0], pin[1], { head: 0.92, foot: 1.55, thick: 0.38, k: 6 }), [], pin[2], pin[3], { top: 0.025, bottom: 0.025, crease: 36 }));
  meshes.push(M3(F.weld(...steel), mat.mirror));
  return add(id, name, 'train', [at[0], at[1], 0], meshes, { on: id, off: [0, 0] });
}

export function calibre() {
  materials();
  /* The plate. */
  const pockets = F.blend(0.6, disc(A[0], A[1], 6.95), disc(C[0], C[1], 4.5), disc(T[0], T[1], 3.85), disc(S[0], S[1], 3.25), disc(E[0], E[1], 2.7), F.finger(E, B, 1.5, 1.4), disc(B[0], B[1], 5.75));
  const pivots: [string, F.P, number, number][] = [['barrel arbor', A, 0.8, 0.5], ['centre wheel', C, 0.72, 0.2], ['third wheel', T, 0.62, 0.1], ['fourth wheel', S, 0.6, 0.1], ['escape wheel', E, 0.56, 0.09], ['lever', P, 0.46, 0.08], ['balance', B, 0.62, 0.08]];
  const floor = F.plate(F.ring(15, 220), pivots.slice(1).map(([, p, r]) => F.ring(r + 0.02, 44, p[0], p[1])), -1.1, 0, { top: 0.03, bottom: 0.12 });
  const wall = F.cutFrom(F.less(disc(0, 0, 14.72), pockets, 0.2), 0, 0.55, { top: 0.09, bottom: 0, crease: 40 }, 15.2, 0.14, screws.filter(([b]) => b !== 'pallet' && b !== 'cock').map(([, p, , r]) => F.ring(r * 0.55, 24, p[0], p[1])));
  add('plate', 'Main plate', 'plate', [0, 0, 0], [M3(floor, mat.plateFloor), M3(wall, mat.plateTop)]);
  pivots.slice(1).forEach(([n, p, r, h], i) => jewel(`l${i}`, `${n}, dial side`, p, -0.02, r, h, 'plate', false, false));

  /* The barrel. */
  const d = F.weld(F.plate(F.teeth(N.barrel, M.barrel), [F.ring(5.72, 160)], 0.12, 0.62, { top: 0.05, bottom: 0.04, crease: 58 }), F.turned([[5.78, 1.24], [5.95, 1.24], [6.02, 1.17], [6.02, 0.5], [5.72, 0.5], [5.72, 1.17], [5.78, 1.24]], 120), F.drum(5.75, 0.12, 0.24, 0.02, 0.5, 100));
  add('barrel', 'Barrel', 'train', [A[0], A[1], 0], [M3(d, mat.barrel)], { on: 'barrel', off: [0, 0] });
  add('lid', 'Barrel cover', 'train', [A[0], A[1], 0], [M3(F.turned([[0.82, 1.4], [1.5, 1.4], [1.56, 1.34], [1.64, 1.34], [5.56, 1.34], [5.64, 1.27], [5.64, 1.2], [0.82, 1.2], [0.82, 1.4]], 120), mat.lid)], { on: 'barrel', off: [0, 0] });
  add('arbor', 'Barrel arbor', 'train', [A[0], A[1], 0], [M3(F.weld(F.turned([[0, 3.95], [0.42, 3.95], [0.5, 3.88], [0.5, 1.45], [0.8, 1.45], [0.8, 1.2], [1.45, 1.18], [1.5, 1.12], [1.5, 0.34], [1.45, 0.28], [0.5, 0.28], [0.5, -0.9], [0, -0.92]], 56), F.moved(F.plate(F.soften([[-0.1, -0.2], [0.16, -0.1], [0.16, 0.1], [-0.1, 0.2]], 0.04), [], 0.4, 1.05, { top: 0.02, bottom: 0.02 }), 1.56, 0)), mat.mirror)]);
  const spring = M3(F.ribbon(900, 0.3, 1.14, 0.085), mat.main); (spring.material as THREE.ShaderMaterial).uniforms.uCoil.value.set(1.56, 5.66, 11, 0);
  add('mainspring', 'Mainspring', 'train', [A[0], A[1], 0], [spring]); Object.assign(byId.get('mainspring')!, { r: 5.7, box: { x: 0, y: 0, w: 11.4, h: 11.4, z0: 0.3, z1: 1.14 } });

  /* The train. */
  wheel('centre', 'Centre wheel', C, N.centre, M.centre, [1.56, 1.76], [5, 1.15, 3.6, 0.5, 0.4], [N.centreP, M.barrel, 0.1, 0.8], [-2.3, 3.3], 0.62);
  wheel('third', 'Third wheel', T, N.third, M.third, [0.78, 0.96], [5, 0.95, 3.02, 0.42, 0.34], [N.thirdP, M.centre, 1.32, 2.02], [-0.9, 3.3], 0.5);
  wheel('fourth', 'Fourth wheel', S, N.fourth, M.fourth, [1.96, 2.12], [5, 0.8, 2.5, 0.36, 0.3], [N.fourthP, M.third, 0.55, 1.2], [-2.6, 3.3], 0.42);
  wheel('escape', 'Escape wheel', E, N.escape, 0, [1.06, 1.22], [5, 0.6, 1.43, 0.25, 0.2], [N.escapeP, M.fourth, 1.78, 2.35], [-0.9, 2.95], 0.34, { rim: F.clubs(N.escape, 2.4).map(([x, y]) => [x, -y]), mat: 'steel', bevel: 0.022 });

  /* The lever. x runs from its pivot to the balance; everything is mirrored, because the escape wheel turns clockwise. */
  const R = 2.4, ex = -gap.escape, rd = (a: number, r: number): F.P => [ex + r * cos((a * PI) / 180), -r * sin((a * PI) / 180)];
  const stone = (lead: number, trail: number): F.Loop => { const a = rd(lead, R + 0.061), b = rd(trail, R - 0.085), g = ((lead + 5) * PI) / 180, ux = cos(g) * 0.92, uy = -sin(g) * 0.92; return [a, b, [b[0] + ux, b[1] + uy], [a[0] + ux, a[1] + uy]]; };
  const s1 = stone(-30, -24.4), s2 = stone(30, 35.6), mid = (l: F.Loop, t: number): F.P => [(l[0][0] + l[1][0]) / 2 * (1 - t) + (l[2][0] + l[3][0]) / 2 * t, (l[0][1] + l[1][1]) / 2 * (1 - t) + (l[2][1] + l[3][1]) / 2 * t];
  const slab = (l: F.Loop): F.Field => F.finger(mid(l, 0.46), mid(l, 1.02), 0.27, 0.27);
  const forkBody = F.less(F.less(F.blend(0.35, disc(0, 0, 0.52), F.finger([0, 0], [2.6, 0], 0.30, 0.15), F.bent([0, 0], [-0.1, 0.8], mid(s1, 0.72), 0.3, 0.2), F.bent([0, 0], [-0.1, -0.8], mid(s2, 0.72), 0.3, 0.2), slab(s1), slab(s2), F.finger([2.62, -0.2], [2.95, -0.36], 0.17, 0.10), F.finger([2.62, 0.2], [2.95, 0.36], 0.17, 0.10)), (x, y) => Math.max(Math.abs(y) - 0.135, 2.64 - x)), disc(gap.lever, 0, 0.62));
  add('lever', 'Lever', 'train', [P[0], P[1], 0], [M3(F.cutFrom(forkBody, 0.98, 1.2, { top: 0.045, bottom: 0.02, crease: 45 }, 3.4, 0.045), mat.blackpol), M3(F.turned([[0, 2.2], [0.08, 2.19], [0.09, 1.9], [0.2, 1.75], [0.24, 1.3], [0.24, 0.9], [0.2, 0.5], [0.09, 0.3], [0.08, -0.6], [0, -0.62]], 36), mat.mirror)], { on: 'lever', off: [0, 0] });
  add('stone-in', 'Entry pallet, ruby', 'train', [P[0], P[1], 0], [M3(F.plate(s1, [], 0.96, 1.26, { top: 0.02, bottom: 0.02, crease: 20 }), mat.ruby)], { on: 'lever', off: [0, 0] });
  add('stone-out', 'Exit pallet, ruby', 'train', [P[0], P[1], 0], [M3(F.plate(s2, [], 0.96, 1.26, { top: 0.02, bottom: 0.02, crease: 20 }), mat.ruby)], { on: 'lever', off: [0, 0] });

  /* The balance. */
  const bz = 3.02, bt = 3.5;
  const armsG = F.cutFrom(F.both(disc(0, 0, 4.36), F.blend(0.5, disc(0, 0, 1.0), ...[0, 1, 2].map((k) => F.finger([0, 0], [4.6 * cos((k / 3) * TAU), 4.6 * sin((k / 3) * TAU)], 0.46, 0.30)))), bz + 0.08, bt - 0.1, { top: 0.045, bottom: 0.04, crease: 40 }, 5, 0.07);
  add('balance', 'Balance wheel', 'balance', [B[0], B[1], 0], [M3(F.plate(F.ring(4.82, 220), [F.ring(4.3, 180)], bz, bt, { top: 0.06, bottom: 0.06 }), mat.balance), M3(armsG, mat.balance)], { on: 'balance', off: [0, 0] });
  add('staff', 'Balance staff', 'balance', [B[0], B[1], 0], [M3(F.turned([[0, 4.62], [0.05, 4.6], [0.055, 4.4], [0.11, 4.25], [0.2, 4.1], [0.3, 4.0], [0.3, 3.62], [0.62, 3.6], [0.64, 3.56], [0.64, 2.95], [0.3, 2.9], [0.3, 1.4], [0.2, 0.6], [0.11, 0.3], [0.055, 0.1], [0.05, -0.55], [0, -0.57]], 48), mat.mirror)], { on: 'balance', off: [0, 0] });
  const roll: F.Loop = F.ring(0.82, 60);
  add('roller', 'Roller', 'balance', [B[0], B[1], 0], [M3(F.weld(F.plate(roll, [], 1.5, 1.68, { top: 0.03, bottom: 0.02 }), F.plate(F.outline(F.less(disc(0, 0, 0.46), disc(0.62, 0, 0.24)), -1, -1, 1, 1, 0.03)[0], [], 1.12, 1.5, { top: 0, bottom: 0.01, crease: 45 })), mat.blackpol)], { on: 'balance', off: [0, 0] });
  add('impulse', 'Impulse jewel, ruby', 'balance', [B[0], B[1], 0], [M3(F.moved(F.drum(0.125, 0.92, 1.56, 0.015, 0, 24), 0.6, 0), mat.ruby)], { on: 'balance', off: [0, 0] });
  const ws = F.weld(F.turned([[0, 0.5], [0.2, 0.5], [0.25, 0.45], [0.25, 0.1], [0.2, 0.06], [0.12, 0.06], [0.12, -0.1], [0, -0.1]], 30)); ws.rotateY(PI / 2);
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * TAU; const g = ws.clone(); g.translate(4.8, 0, (bz + bt) / 2); all.push(F.turned([[0, 0.5], [0.2, 0.5], [0.25, 0.45], [0.25, 0.06], [0.12, 0.06], [0.12, -0.1]], 12).rotateY(PI / 2).translate(4.8, 0, (bz + bt) / 2).rotateZ(a) as THREE.BufferGeometry); add(`weight-${i}`, 'Balance screw, gold', 'balance', [B[0], B[1], 0], [M3(g, mat.gold)], { on: 'balance', off: [0, 0], spin: a }); }
  blur.arms = new THREE.InstancedMesh(armsG, metal({ fin: FIN.circular, top: 'copper', bevel: 'gold', flank: 'copper', spread: 0.2, ghost: true }), GHOSTS); blur.weights = new THREE.InstancedMesh(F.weld(...all), metal({ top: 'gold', freq: 0.5, ghost: true }), GHOSTS); for (const m of [blur.arms, blur.weights]) { m.frustumCulled = false; m.renderOrder = 4; (m.material as THREE.ShaderMaterial).uniforms.uFade.value = 0.28; }
  const hair = M3(F.ribbon(1600, 3.64, 3.8, 0.034), mat.hair); (hair.material as THREE.ShaderMaterial).uniforms.uCoil.value.set(0.62, 3.1, 12.5, 0);
  add('hairspring', 'Hairspring', 'balance', [B[0], B[1], 0], [hair]); Object.assign(byId.get('hairspring')!, { r: 3.1, box: { x: 0, y: 0, w: 6.2, h: 6.2, z0: 3.64, z1: 3.8 } });
  add('collet', 'Collet', 'balance', [B[0], B[1], 0], [M3(F.plate(F.ring(0.6, 48), [F.ring(0.31, 32)], 3.58, 3.86, { top: 0.03, bottom: 0.03 }), mat.gold)], { on: 'balance', off: [0, 0] });

  /* The bridges. */
  const footOf = (f: F.Field, r = 11.9) => F.grow(F.both(f, (x, y) => r - hypot(x, y)), -0.03);
  bridge('barrel', 'Barrel bridge', 'bridges', shapes.barrel, Z.bridge, Z.bridgeT, [], footOf(shapes.barrel, 12.6), { bevel: 0.24 });
  bridge('train', 'Train bridge', 'bridges', shapes.train, Z.bridge, Z.bridgeT, [[C, 1.12], [T, 0.96]], footOf(shapes.train));
  bridge('fourth', 'Fourth-wheel bridge', 'bridges', shapes.fourth, Z.bridge, Z.bridgeT, [[S, 0.93]], footOf(shapes.fourth));
  bridge('escape', 'Escape-wheel bridge', 'bridges', shapes.escape, 2.38, 2.88, [[E, 0.84]], footOf(shapes.escape), { bevel: 0.15 });
  bridge('pallet', 'Lever bridge', 'bridges', shapes.pallet, 1.72, 2.22, [[P, 0.66]], F.grow(F.both(shapes.pallet, (x, y) => 2.4 - hypot(x - P[0], y - P[1])), 0.02), { bevel: 0.12, step: 0.08 });
  bridge('cock', 'Balance cock', 'balance', shapes.cock, Z.cock, Z.cockT, [[B, 1.0]], footOf(shapes.cock), { bevel: 0.2 });
  jewel('centre', 'centre wheel', C, Z.bridgeT, 0.74, 0.2); jewel('third', 'third wheel', T, Z.bridgeT, 0.63, 0.1); jewel('fourth', 'fourth wheel', S, Z.bridgeT, 0.61, 0.1); jewel('escape', 'escape wheel', E, 2.88, 0.55, 0.095); jewel('lever', 'lever', P, 2.22, 0.43, 0.085);
  /* The shock setting on the cock: ruby, and the lyre that holds it. */
  add('shock', 'Shock setting', 'balance', [B[0], B[1], Z.cockT - 0.36], [M3(F.turned([[0.6, 0.2], [0.66, 0.36], [0.74, 0.4], [0.94, 0.4], [0.99, 0.35], [0.99, 0], [0.6, 0], [0.6, 0.2]], 72), mat.gold)]);
  add('endstone', 'Cap jewel, ruby', 'balance', [B[0], B[1], Z.cockT - 0.36], [M3(F.turned([[0, 0.34], [0.2, 0.33], [0.4, 0.29], [0.52, 0.22], [0.58, 0.12], [0.58, 0], [0, 0]], 56, 40), mat.ruby)]);
  const lyre = F.blend(0.05, F.bent([-0.2, -0.62], [-0.72, 0.1], [-0.13, 0.52], 0.05, 0.05), F.bent([0.2, -0.62], [0.72, 0.1], [0.13, 0.52], 0.05, 0.05), F.bent([-0.13, 0.52], [0, 0.66], [0.13, 0.52], 0.05, 0.05), F.finger([-0.3, -0.02], [0.3, -0.02], 0.04, 0.04));
  add('lyre', 'Shock spring', 'balance', [B[0], B[1], Z.cockT - 0.02], [M3(F.cutFrom(lyre, 0, 0.07, { top: 0.018, bottom: 0.01, crease: 45 }, 1, 0.025), mat.gold)], { spin: -0.5 });
  add('stud', 'Hairspring stud', 'balance', [B[0], B[1], 0], [M3(F.moved(F.weld(F.drum(0.17, 3.5, 4.06, 0.04, 0, 24), F.drum(0.1, 4.0, 4.5, 0.03, 0, 20)), 3.1, 0), mat.mirror)], { spin: 0.28 });
  add('arm', 'Stud holder', 'balance', [B[0], B[1], 0], [M3(F.cutFrom(F.less(F.blend(0.5, F.less(disc(0, 0, 1.36), disc(0, 0, 1.04)), F.finger([1.2, 0], [3.1, 0], 0.26, 0.2)), disc(0, 0, 1.04)), 4.0 - 0.02, 4.0 + 0.0, { top: 0.005, bottom: 0.005, crease: 45 }, 3.6, 0.06), mat.mirror)], { spin: 0.28 });

  /* Winding. */
  const sq: F.Loop = F.soften([[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]], 0.06);
  add('ratchet', 'Ratchet wheel', 'winding', [A[0], A[1], 0], [M3(F.plate(F.teeth(50, 0.2, { head: 0.9, foot: 1.15, thick: 0.47, k: 8 }), [sq], Z.bridgeT + 0.12, Z.bridgeT + 0.52, { top: 0.085, bottom: 0.04, crease: 60 }), mat.snail)]);
  add('ratchet-screw', 'Ratchet screw', 'winding', [A[0], A[1], Z.bridgeT + 0.52], [M3(F.screw(1.15, 0.36, 1.6, 0.4), mat.blue)], { spin: 0.5 });
  add('crownwheel', 'Crown wheel', 'winding', [K[0], K[1], 0], [M3(F.plate(F.teeth(32, 0.2, { head: 0.95, foot: 1.2, k: 8 }), [F.ring(1.3, 90)], Z.bridgeT + 0.12, Z.bridgeT + 0.52, { top: 0.085, bottom: 0.04, crease: 60 }), mat.snail)], { spin: 0.04 });
  add('crowncore', 'Crown-wheel core', 'winding', [K[0], K[1], 0], [M3(F.turned([[0, Z.bridgeT + 0.46], [1.14, Z.bridgeT + 0.46], [1.24, Z.bridgeT + 0.38], [1.24, Z.bridgeT], [0, Z.bridgeT]], 72), mat.blackpol)]);
  for (const s of [-1, 1]) add(`core-screw-${s}`, 'Crown-wheel screw', 'winding', [K[0] + 0.62 * cos(0.9) * s, K[1] + 0.62 * sin(0.9) * s, Z.bridgeT + 0.4], [M3(F.screw(0.36, 0.2, 0.7, 0.18), mat.blue)], { spin: s });
  const ck: F.P = [A[0] + 5.65 * cos(2.75), A[1] + 5.65 * sin(2.75)];
  add('click', 'Click', 'winding', [ck[0], ck[1], Z.bridgeT + 0.1], [M3(F.cutFrom(F.blend(0.5, disc(0, 0, 0.74), F.bent([0, 0], [0.9, 0.5], [1.15, 1.35], 0.5, 0.12), F.finger([0, 0], [-0.9, 0.9], 0.36, 0.2)), 0, 0.4, { top: 0.09, bottom: 0.03, crease: 45 }, 2.4, 0.06), mat.blackpol)], { spin: -0.25 });
  add('click-screw', 'Click screw', 'winding', [ck[0], ck[1], Z.bridgeT + 0.42], [M3(F.screw(0.52, 0.26, 0.9, 0.2), mat.blue)], { spin: 2 });
  add('click-spring', 'Click spring', 'winding', [0, 0, Z.bridgeT + 0.1], [M3(F.cutFrom(F.blend(0.2, F.bent([ck[0] - 0.85, ck[1] + 0.95], [ck[0] - 1.3, ck[1] - 1.2], [ck[0] - 0.9, ck[1] - 2.6], 0.12, 0.15), disc(ck[0] - 0.9, ck[1] - 2.6, 0.5)), 0, 0.24, { top: 0.05, bottom: 0.02, crease: 45 }, 15, 0.09), mat.blackpol)]);

  /* Screws. */
  screws.forEach(([b, p, z, r], i) => { const l: Layer = b === 'cock' ? 'balance' : 'bridges'; add(`screw-${b}-${i}`, `Screw, ${b === 'cock' ? 'balance cock' : `${b === 'pallet' ? 'lever' : b} bridge`}`, l, [p[0], p[1], z - 0.43], [M3(F.screw(r, 0.45, b === 'pallet' ? 1.0 : 2.2, r * 0.45), mat.blue)], { spin: (i * 2.4) % PI }); });
  return parts;
}
