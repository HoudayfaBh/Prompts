import { BufferAttribute, BufferGeometry } from 'three';

// The fish is drawn in the units of its source picture (1600 wide), facing left. One world unit is
// 500 of those, and the pivot is the middle of the body. `art/folio/cut.py` uses the same numbers.
export type P = [number, number];
const U = 500, CX = 640, CY = 480;
export const wx = (x: number) => (x - CX) / U;
export const wy = (y: number) => (CY - y) / U;
/** Nose to tail edge, in world units. */
export const LENGTH = (1505 - 92) / U;

export const KIND = { body: 0, caudal: 1, dorsal: 2, anal: 3, ventral: 4, pectoral: 5 } as const;

const TOP: P[] = [[92, 490], [96, 486], [104, 480], [112, 473], [122, 470], [150, 457], [180, 443], [220, 420], [260, 403], [300, 391], [340, 381], [380, 371], [420, 365], [460, 361], [500, 358], [560, 358], [620, 358], [680, 359], [720, 364], [760, 376], [800, 390], [840, 399], [880, 406], [920, 411], [950, 414], [975, 430], [1000, 466]];
const BOT: P[] = [[92, 490], [96, 500], [104, 514], [112, 526], [122, 536], [150, 556], [190, 575], [240, 593], [290, 597], [320, 602], [360, 604], [400, 602], [440, 600], [500, 596], [560, 596], [620, 597], [680, 595], [720, 588], [760, 580], [800, 573], [840, 567], [880, 559], [900, 553], [930, 551], [950, 548], [975, 530], [1000, 494]];
const WIDE: P[] = [[92, 4], [98, 15], [110, 24], [150, 36], [200, 46], [260, 54], [330, 59], [420, 61], [520, 59], [620, 54], [720, 44], [800, 33], [880, 22], [940, 13], [975, 7], [1000, 2]];

const at = (pts: P[], x: number) => {
  let i = 0; while (i < pts.length - 2 && pts[i + 1][0] < x) i++;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
  const h = p2[0] - p1[0], t = Math.min(1, Math.max(0, (x - p1[0]) / h));
  const m1 = i ? ((p2[1] - p0[1]) / (p2[0] - p0[0])) * h : p2[1] - p1[1];
  const m2 = i < pts.length - 2 ? ((p3[1] - p1[1]) / (p3[0] - p1[0])) * h : p2[1] - p1[1];
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2[1] + (t3 - t2) * m2;
};

/** A spline through any number of points, by equal steps of the parameter. */
const along = (pts: P[], t: number): P => {
  const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i;
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
  const k = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u);
  return [k(0), k(1)];
};

// Every fin is a list of rays from root to tip. The first and last run down the gaps between fins.
type Fin = { kind: number; box: [number, number, number, number]; cols: number; rows: number; rays: P[][]; tex?: string };
export const FINS: Record<string, Fin> = {
  anal: {
    kind: KIND.anal, box: [375, 540, 1020, 1035], cols: 72, rows: 30, rays: [
      [[392, 590], [386, 612], [394, 690], [402, 790], [425, 890]], [[430, 588], [440, 680], [452, 800], [478, 960]], [[520, 586], [535, 680], [570, 850], [615, 1030]],
      [[610, 586], [640, 720], [680, 890], [730, 1055]], [[700, 578], [735, 720], [780, 880], [830, 1050]], [[780, 566], [825, 700], [875, 860], [925, 1030]],
      [[840, 556], [885, 690], [940, 840], [1014, 1000]], [[880, 548], [925, 640], [975, 790], [1014, 972]], [[902, 546], [948, 625], [985, 740], [1006, 830], [1016, 950]]],
  },
  dorsal: {
    kind: KIND.dorsal, box: [450, 20, 1050, 420], cols: 68, rows: 26, rays: [
      [[464, 372], [462, 330], [470, 260], [478, 170]], [[495, 372], [505, 310], [525, 220], [545, 110]], [[550, 372], [585, 280], [630, 180], [680, 60]],
      [[610, 372], [670, 260], [750, 140], [825, 12]], [[670, 374], [745, 270], [840, 140], [925, 10]], [[720, 380], [810, 290], [920, 170], [1045, 50]],
      [[760, 390], [850, 320], [940, 230], [1046, 110]], [[795, 400], [870, 350], [940, 290], [1014, 225]], [[822, 408], [880, 378], [930, 345], [988, 300]], [[838, 410], [880, 396], [920, 390], [960, 384]]],
  },
  caudal: {
    kind: KIND.caudal, box: [930, 0, 1530, 1010], cols: 128, rows: 44, rays: [
      [[936, 424], [962, 396], [980, 345], [1003, 220], [1026, 110], [1040, 2]], [[944, 430], [985, 370], [1040, 240], [1100, 2]], [[952, 436], [1000, 370], [1090, 210], [1190, 4]],
      [[960, 444], [1020, 380], [1140, 230], [1290, 32]], [[966, 452], [1050, 390], [1200, 260], [1392, 104]], [[972, 462], [1070, 410], [1240, 320], [1476, 214]],
      [[976, 474], [1080, 440], [1270, 390], [1514, 345]], [[978, 484], [1090, 470], [1290, 474], [1524, 480]], [[976, 496], [1090, 505], [1280, 550], [1514, 625]],
      [[972, 506], [1070, 540], [1250, 620], [1476, 755]], [[966, 516], [1050, 560], [1210, 690], [1392, 880]], [[960, 524], [1020, 580], [1140, 740], [1290, 968]],
      [[952, 530], [1000, 590], [1090, 780], [1180, 1004]], [[944, 536], [985, 620], [1035, 800], [1090, 1008]], [[936, 544], [962, 590], [980, 690], [991, 820], [1006, 915], [1032, 1006]]],
  },
  ventralA: { kind: KIND.ventral, box: [255, 590, 340, 960], cols: 8, rows: 28, rays: [[[314, 596], [290, 665], [266, 780], [256, 880], [262, 958]], [[322, 596], [312, 680], [290, 780], [274, 880], [272, 958]], [[334, 596], [334, 690], [330, 750], [292, 860], [280, 958]]] },
  ventralB: { kind: KIND.ventral, box: [322, 590, 400, 985], cols: 8, rows: 28, rays: [[[328, 596], [326, 690], [332, 780], [340, 880], [352, 980]], [[348, 596], [358, 690], [355, 780], [355, 880], [362, 982]], [[372, 596], [396, 680], [392, 750], [376, 850], [374, 982]]] },
  // not in the picture: two small fans cut from the tail's own cloth
  pectoral: { kind: KIND.pectoral, tex: 'caudal', box: [930, 0, 1530, 1010], cols: 22, rows: 14, rays: [[[352, 538], [400, 508], [462, 490]], [[354, 541], [412, 528], [486, 516]], [[355, 544], [415, 550], [490, 560]], [[354, 547], [402, 570], [466, 596]]] },
};

const rayAt = (rays: P[][], s: number, t: number) => along(rays.map((r) => along(r, t)), s);

function grid(cols: number, rows: number) {
  const tri: number[] = [], net: number[] = [], w = cols + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * w + i; tri.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const a = j * w + i; if (i < cols && j % 2 === 0) net.push(a, a + 1); if (j < rows && i % 2 === 0) net.push(a, a + w); }
  return { tri, net };
}

const pack = (a: Record<string, [number[], number]>, tri: number[], net: number[]) => {
  const make = (index: number[]) => { const g = new BufferGeometry(); for (const k in a) g.setAttribute(k, new BufferAttribute(new Float32Array(a[k][0]), a[k][1])); g.setIndex(index); return g; };
  return { solid: make(tri), net: make(net) };
};

export function finGeometry(name: string) {
  const { kind, box, cols, rows, rays } = FINS[name];
  const pos: number[] = [], st: number[] = [], base: number[] = [], ds: number[] = [], dt: number[] = [], uv: number[] = [], k: number[] = [];
  const e = 1 / 400;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const s = i / cols, t = j / rows, p = rayAt(rays, s, t), b = rayAt(rays, s, 0);
    const a = rayAt(rays, Math.max(0, s - e), t), c = rayAt(rays, Math.min(1, s + e), t), d = rayAt(rays, s, Math.max(0, t - e)), f = rayAt(rays, s, Math.min(1, t + e));
    pos.push(wx(p[0]), wy(p[1]), 0); st.push(s, t); base.push(wx(b[0]), wy(b[1])); k.push(kind);
    const n = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, m = Math.hypot(f[0] - d[0], f[1] - d[1]) || 1;
    ds.push((c[0] - a[0]) / n, -(c[1] - a[1]) / n); dt.push((f[0] - d[0]) / m, -(f[1] - d[1]) / m);
    const q: P = kind === KIND.pectoral ? [985 + 535 * t * Math.cos((s - 0.5) * 1.1) * 0.985, 480 - 500 * t * Math.sin((0.5 - s) * 1.1)] : p;
    uv.push((q[0] - box[0]) / (box[2] - box[0]), 1 - (q[1] - box[1]) / (box[3] - box[1]));
  }
  const { tri, net } = grid(cols, rows);
  return pack({ position: [pos, 3], aSt: [st, 2], aBase: [base, 2], aDs: [ds, 2], aDt: [dt, 2], uv: [uv, 2], aKind: [k, 1] }, tri, net);
}

export function bodyGeometry() {
  const cols = 128, rows = 48, pos: number[] = [], nor: number[] = [], uv: number[] = [], k: number[] = [];
  const X = (i: number) => { const f = i / cols; return 92 + 908 * (0.35 * f * f + 0.65 * f); };
  const point = (i: number, j: number) => {
    const x = X(Math.min(cols, Math.max(0, i))), a = (j / rows) * Math.PI * 2, t = at(TOP, x), b = at(BOT, x), w = at(WIDE, x);
    const s = Math.sin(a), c = Math.cos(a);
    let z = w * Math.sign(c) * Math.abs(c) ** 0.86; const y = (t + b) / 2 - ((b - t) / 2) * s;
    const eye = Math.hypot(x - 184, y - 488); z += Math.sign(c) * 8 * Math.exp(-((eye / 24) ** 4)); // the eyes stand out a little
    return [x, y, z];
  };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const p = point(i, j), a = point(i - 0.5, j), b = point(i + 0.5, j), c = point(i, j - 0.5), d = point(i, j + 0.5);
    const u = [b[0] - a[0], -(b[1] - a[1]), b[2] - a[2]], v = [d[0] - c[0], -(d[1] - c[1]), d[2] - c[2]];
    const n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]], l = Math.hypot(...n) || 1;
    const out = n[2] * p[2] + n[1] * (CY - p[1]) >= 0 ? 1 : -1;
    pos.push(wx(p[0]), wy(p[1]), p[2] / U); nor.push((out * n[0]) / l, (out * n[1]) / l, (out * n[2]) / l); k.push(0);
    uv.push((p[0] - 80) / 930, 1 - (p[1] - 340) / 280);
  }
  const { tri, net } = grid(cols, rows);
  return pack({ position: [pos, 3], normal: [nor, 3], uv: [uv, 2], aKind: [k, 1] }, tri, net);
}
