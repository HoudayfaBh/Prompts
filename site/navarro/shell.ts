// The laptop as a drawing.
//
// At the desk the laptop is the photograph. Once it has turned to face you, a photographed base seen
// almost edge-on is a smear, so the same faces are drawn as clean vector shapes over it: the rim of
// the lid, the deck with its keys, the front lip. They are placed by the same camera as the photo
// pieces, so one sits exactly on the other and the swap is a change of finish, not of object.

import type { Laptop, Pose, Pt, V3 } from './laptop';

const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  return e;
};

/** A rectangle with rounded corners as a ring of points. r: top-left, top-right, bottom-right, bottom-left. */
function rrect(x0: number, y0: number, x1: number, y1: number, r: [number, number, number, number], n = 5): Pt[] {
  const out: Pt[] = [];
  const corner = (cx: number, cy: number, rad: number, a0: number) => {
    if (rad <= 0) { out.push([cx, cy]); return; }
    for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI * 0.5; out.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]); }
  };
  corner(x0 + r[0], y0 + r[0], r[0], Math.PI);          // top-left
  corner(x1 - r[1], y0 + r[1], r[1], Math.PI * 1.5);    // top-right
  corner(x1 - r[2], y1 - r[2], r[2], 0);                // bottom-right
  corner(x0 + r[3], y1 - r[3], r[3], Math.PI * 0.5);    // bottom-left
  return out;
}

interface Face { node: SVGElement; at: (angle: number) => V3[]; cull?: 1 | -1 }

export class Shell {
  private faces: Face[] = [];
  private keys: SVGPathElement;
  private keySegs: [number, number, number, number][] = [];   // u0 v0 u1 v1 on the deck
  private ground: SVGEllipseElement;
  private last = '';

  constructor(readonly svg: SVGSVGElement, readonly lap: Laptop) {
    const g = lap.gh / 2, hy = lap.hingeY, D = lap.depth, T = lap.thick;
    const HW = 0.512, RIM = 0.0065;
    const lid = (p: Pt[]) => () => p.map(([x, y]) => [x, y, 0] as V3);
    const deck = (p: Pt[]) => (angle: number) => p.map(([u, v]) => lap.deck(angle, u, v, 0));
    const lip = (p: Pt[]) => (angle: number) => p.map(([u, t]) => lap.deck(angle, u, D, t));

    const defs = el('defs');
    const grad = (id: string, stops: [number, string][], radial = false) => {
      const gr = radial ? el('radialGradient', { id }) : el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 });
      for (const [o, c] of stops) { const s = el('stop', { offset: o }); s.setAttribute('stop-color', c); gr.append(s); }
      defs.append(gr);
    };
    grad('nv-rim', [[0, '#eceef2'], [0.5, '#cfd2d9'], [1, '#aeb1bb']]);
    grad('nv-deck', [[0, '#9ea1ac'], [0.35, '#c3c6ce'], [1, '#e2e4e9']]);
    grad('nv-lip', [[0, '#f6f7f9'], [0.1, '#dcdee3'], [0.5, '#b9bcc5'], [0.86, '#8f929c'], [1, '#63666f']]);
    grad('nv-notch', [[0, '#7b7e88'], [1, '#a4a7b0']]);
    grad('nv-side', [[0, '#c9ccd3'], [1, '#868993']]);
    grad('nv-ground', [[0, 'rgba(8,8,14,.42)'], [0.55, 'rgba(8,8,14,.16)'], [1, 'rgba(8,8,14,0)']], true);
    svg.append(defs);

    this.ground = el('ellipse', { fill: 'url(#nv-ground)' });
    svg.append(this.ground);

    const face = (fill: string, at: Face['at'], extra: Record<string, string | number> = {}, cull?: 1 | -1) => {
      const node = el('polygon', { fill, ...extra });
      svg.append(node); this.faces.push({ node, at, cull });
      return node;
    };
    // the two sides of the base: only the one turned towards you is drawn
    const sideAt = (u: number) => (angle: number) => [lap.deck(angle, u, 0, 0), lap.deck(angle, u, D, 0), lap.deck(angle, u, D, T), lap.deck(angle, u, 0, T)];
    face('url(#nv-side)', sideAt(-HW), {}, 1);
    face('url(#nv-side)', sideAt(HW), {}, -1);
    // lid: the metal rim round the glass, and the dark strip under it down to the hinge
    face('url(#nv-rim)', lid(rrect(-0.5 - RIM, -g - RIM, 0.5 + RIM, hy - 0.003, [0.026, 0.026, 0.008, 0.008])));
    face('#08080a', lid(rrect(-0.5, g - 0.02, 0.5, hy - 0.006, [0, 0, 0.006, 0.006], 3)));
    // deck
    face('url(#nv-deck)', deck(rrect(-HW, 0, HW, D, [0.004, 0.004, 0.01, 0.01], 3)));
    face('#1d1e23', deck(rrect(-0.41, -0.002, 0.41, 0.02, [0, 0, 0.006, 0.006], 2)));                 // hinge
    const K0 = 0.072, K1 = 0.338, KU = 0.446;
    face('#121316', deck(rrect(-KU, K0, KU, K1, [0.012, 0.012, 0.012, 0.012], 3)));                    // key well
    face('rgba(255,255,255,.13)', deck(rrect(-0.152, 0.378, 0.152, 0.598, [0.01, 0.01, 0.01, 0.01], 3)), { stroke: 'rgba(40,44,60,.22)', 'stroke-width': 0.8 });   // trackpad
    // keys: the gaps between them
    const ROWS = 6, rowH = (K1 - K0) / ROWS, counts = [14, 14, 14, 13, 12, 11];
    for (let r = 1; r < ROWS; r++) this.keySegs.push([-KU, K0 + r * rowH, KU, K0 + r * rowH]);
    for (let r = 0; r < ROWS; r++) for (let c = 1; c < counts[r]; c++) {
      if (r === ROWS - 1 && c > 3 && c < 8) continue;                                                // the space bar
      const u = -KU + ((c + (r % 2) * 0.42 - (r === 3 ? 0.2 : 0)) / counts[r]) * KU * 2;
      this.keySegs.push([u, K0 + r * rowH, u, K0 + (r + 1) * rowH]);
    }
    this.keys = el('path', { fill: 'none', stroke: 'rgba(255,255,255,.14)', 'stroke-width': 0.7 });
    svg.append(this.keys);
    // the front lip and the notch you open it by
    face('url(#nv-lip)', lip(rrect(-HW, 0, HW, T, [0, 0, 0.013, 0.013], 4)));
    face('url(#nv-notch)', lip(rrect(-0.072, 0, 0.072, T * 0.3, [0, 0, 0.009, 0.009], 4)));
  }

  /** Lay every face out for this pose. `ground` (0..1) is how much of the soft shadow under the base shows. */
  draw(pose: Pose, ground: number) {
    const sig = `${pose.a[0].toFixed(2)},${pose.a[1].toFixed(2)},${pose.F.toFixed(2)},${pose.k.toFixed(4)},${pose.angle.toFixed(2)},${pose.q.map((v) => v.toFixed(4)).join(',')},${ground.toFixed(2)}`;
    if (sig === this.last) return;
    this.last = sig;
    const lap = this.lap, P = (p: V3) => lap.project(pose, p);
    for (const f of this.faces) {
      const pts = f.at(pose.angle).map(P);
      if (f.cull) {
        const area = (pts[1][0] - pts[0][0]) * (pts[3][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[3][0] - pts[0][0]);
        const show = area * f.cull > 0.5;
        f.node.style.display = show ? '' : 'none';
        if (!show) continue;
      }
      f.node.setAttribute('points', pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' '));
    }
    let d = '';
    for (const [u0, v0, u1, v1] of this.keySegs) {
      const a = P(lap.deck(pose.angle, u0, v0, 0)), b = P(lap.deck(pose.angle, u1, v1, 0));
      d += `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
    }
    this.keys.setAttribute('d', d);
    // the shadow it throws on whatever is under it
    const l = P(lap.deck(pose.angle, -0.512, lap.depth, lap.thick)), r = P(lap.deck(pose.angle, 0.512, lap.depth, lap.thick));
    const w = r[0] - l[0];
    this.ground.setAttribute('cx', ((l[0] + r[0]) / 2).toFixed(1)); this.ground.setAttribute('cy', ((l[1] + r[1]) / 2 + w * 0.006).toFixed(1));
    this.ground.setAttribute('rx', (w * 0.56).toFixed(1)); this.ground.setAttribute('ry', (w * 0.034).toFixed(1));
    this.ground.style.opacity = ground.toFixed(2);
  }
}
