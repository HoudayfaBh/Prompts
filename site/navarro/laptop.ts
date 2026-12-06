// The laptop is a few flat pieces cut from one photograph (lid, deck, front and side of the base)
// plus a live page on its glass. Each piece is a rectangle in the laptop's own space; a small
// camera projects its corners and a plane-to-plane map lays the element on them.
//
//   screen = a + F * (R p).xy / (1 + k (R p).z)
//
// p in glass widths from the glass centre (x right, y down, z away from the viewer).

export type V3 = [number, number, number];
export type Pt = [number, number];
export type Quat = [number, number, number, number]; // x y z w

export interface Pose { q: Quat; a: Pt; F: number; k: number; angle: number }

export interface LaptopArt {
  quat: number[]; a: number[]; F: number; k: number; gh: number;
  angle: number; depth: number; chin: number; side: number; thick: number;
  parts: Record<string, { px: number[]; at: number[][] }>;
}

const rad = Math.PI / 180;

export function slerp(a: Quat, b: Quat, t: number): Quat {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1; d = Math.abs(d);
  if (d > 0.9995) return norm([a[0] + (s * b[0] - a[0]) * t, a[1] + (s * b[1] - a[1]) * t, a[2] + (s * b[2] - a[2]) * t, a[3] + (s * b[3] - a[3]) * t]);
  const th = Math.acos(d), sa = Math.sin((1 - t) * th) / Math.sin(th), sb = (s * Math.sin(t * th)) / Math.sin(th);
  return [a[0] * sa + b[0] * sb, a[1] * sa + b[1] * sb, a[2] * sa + b[2] * sb, a[3] * sa + b[3] * sb];
}
const norm = (q: Quat): Quat => { const l = Math.hypot(...q); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };

export function euler(yaw: number, pitch: number, roll = 0): Quat {
  // yaw about y, then pitch about x, then roll about z (degrees), composed as the fit's 'yxz'
  const h = (d: number) => [Math.sin((d * rad) / 2), Math.cos((d * rad) / 2)];
  const [sy, cy] = h(yaw), [sx, cx] = h(pitch), [sz, cz] = h(roll);
  const mul = (p: Quat, q: Quat): Quat => [
    p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1],
    p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0],
    p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3],
    p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2],
  ];
  return mul(mul([0, sy, 0, cy], [sx, 0, 0, cx]), [0, 0, sz, cz]);
}

function rot(q: Quat, v: V3): V3 {
  const [x, y, z, w] = q;
  const ux = y * v[2] - z * v[1], uy = z * v[0] - x * v[2], uz = x * v[1] - y * v[0];
  const vx = y * uz - z * uy, vy = z * ux - x * uz, vz = x * uy - y * ux;
  return [v[0] + 2 * (w * ux + vx), v[1] + 2 * (w * uy + vy), v[2] + 2 * (w * uz + vz)];
}

/** The 3x3 map that carries four points onto four others (row-major, h33 = 1). */
function homography(s: Pt[], d: Pt[]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = s[i], [u, v] = d[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const div = A[c][c] || 1e-12;
    for (let k = c; k < 9; k++) A[c][k] /= div;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c]; if (f) for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return [A[0][8], A[1][8], A[2][8], A[3][8], A[4][8], A[5][8], A[6][8], A[7][8], 1];
}

const css = (h: number[]) => `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,1)`;

export interface Piece { el: HTMLElement; w: number; h: number; at: (angle: number) => V3[]; twoSided?: boolean }

export class Laptop {
  readonly gh: number; readonly hingeY: number; readonly hw: number; readonly depth: number; readonly thick: number;
  readonly rest: { q: Quat; a: Pt; F: number; k: number; angle: number };
  pieces: Piece[] = [];
  /** screen corners of the glass after the last place(), TL TR BR BL */
  glass: Pt[] = [[0, 0], [0, 0], [0, 0], [0, 0]];

  constructor(readonly art: LaptopArt) {
    this.gh = art.gh; this.hingeY = art.gh / 2 + art.chin; this.hw = 0.5 + art.side; this.depth = art.depth; this.thick = art.thick;
    this.rest = { q: art.quat as Quat, a: [art.a[0], art.a[1]], F: art.F, k: art.k, angle: art.angle };
  }

  /** A point of the base: u across, v from the hinge towards the front, t down through its thickness. */
  deck(angle: number, u: number, v: number, t = 0): V3 {
    const c = Math.cos(angle * rad), s = Math.sin(angle * rad);
    return [u, this.hingeY - c * v + s * t, -s * v - c * t];
  }

  /** A piece cut from the photograph: its corners were fixed at the photograph's opening angle. */
  photo(el: HTMLElement, name: string, kind: 'lid' | 'base'): Piece {
    const p = this.art.parts[name];
    const a0 = this.art.angle;
    // express the stored corners in (u, v, t) so the base can follow the hinge when the angle changes
    const c = Math.cos(a0 * rad), s = Math.sin(a0 * rad);
    const uvt = p.at.map(([x, y, z]) => { const dy = y - this.hingeY; return [x, -c * dy - s * z, s * dy - c * z] as V3; });
    const at = kind === 'lid' ? () => p.at as V3[] : (angle: number) => uvt.map(([u, v, t]) => this.deck(angle, u, v, t));
    const piece: Piece = { el, w: el.offsetWidth || p.px[0], h: el.offsetHeight || p.px[1], at };
    this.pieces.push(piece);
    return piece;
  }

  /** The live glass: a w x h element covering the glass rectangle. */
  pane(el: HTMLElement, w: number, h: number): Piece {
    const g = this.gh / 2;
    const piece: Piece = { el, w, h, at: () => [[-0.5, -g, 0], [0.5, -g, 0], [0.5, g, 0], [-0.5, g, 0]], twoSided: true };
    this.pieces.push(piece);
    return piece;
  }

  project(pose: Pose, p: V3): Pt {
    const r = rot(pose.q, p), d = 1 + pose.k * r[2];
    return [pose.a[0] + (pose.F * r[0]) / d, pose.a[1] + (pose.F * r[1]) / d];
  }

  place(pose: Pose) {
    for (const piece of this.pieces) {
      const pts = piece.at(pose.angle).map((p) => this.project(pose, p));
      // a face turned away from the viewer is not drawn
      const area = (pts[1][0] - pts[0][0]) * (pts[3][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[3][0] - pts[0][0]);
      const el = piece.el;
      if (area <= 0.5) { if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'; continue; }
      if (el.style.visibility) el.style.visibility = '';
      el.style.transform = css(homography([[0, 0], [piece.w, 0], [piece.w, piece.h], [0, piece.h]], pts));
      if (piece.twoSided) this.glass = pts;
    }
  }
}
