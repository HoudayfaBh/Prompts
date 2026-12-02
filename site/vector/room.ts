import * as THREE from 'three';

/** A studio room in centimetres around the instrument, which sits on a tripod at the origin, 120 cm above the floor. */
const F = -120, C = 190, X0 = -254, X1 = 464, Z0 = -188, Z1 = 354, T = 20, STUB = -80;
type V = [number, number, number];
type Seg = [V, V];

const box = (a: V, b: V): Seg[] => {
  const [x0, y0, z0] = a, [x1, y1, z1] = b;
  const p = (x: number, y: number, z: number): V => [x, y, z];
  const c = [p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)];
  const e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  return e.map(([i, j]) => [c[i], c[j]]);
};
const rectX = (x: number, y0: number, y1: number, z0: number, z1: number): Seg[] => [[[x, y0, z0], [x, y0, z1]], [[x, y0, z1], [x, y1, z1]], [[x, y1, z1], [x, y1, z0]], [[x, y1, z0], [x, y0, z0]]];
const rectZ = (z: number, y0: number, y1: number, x0: number, x1: number): Seg[] => [[[x0, y0, z], [x1, y0, z]], [[x1, y0, z], [x1, y1, z]], [[x1, y1, z], [x0, y1, z]], [[x0, y1, z], [x0, y0, z]]];

function build() {
  const main: Seg[] = [], faint: Seg[] = [], mid: Seg[] = [];
  // back walls, full height, with thickness: +x wall and -z wall
  main.push(...box([X1, F, Z0 - T], [X1 + T, C, Z1 + T]));
  main.push(...box([X0 - T, F, Z0 - T], [X1, C, Z0]));
  // front walls cut low (section cut), with a door gap in the +z wall
  main.push(...box([X0 - T, F, Z0], [X0, STUB, Z1 + T]));
  main.push(...box([X0, F, Z1], [300, STUB, Z1 + T]));
  main.push(...box([390, F, Z1], [X1, STUB, Z1 + T]));
  // windows in the +x wall: inner face and reveal
  for (const [z0, z1] of [[-110, 30], [110, 250]] as [number, number][]) {
    main.push(...rectX(X1, -60, 150, z0, z1));
    mid.push(...rectX(X1 + T, -60, 150, z0, z1));
    for (const [y, z] of [[-60, z0], [-60, z1], [150, z0], [150, z1]] as [number, number][]) mid.push([[X1, y, z], [X1 + T, y, z]]);
    faint.push([[X1, 45, z0], [X1, 45, z1]], [[X1, -60, (z0 + z1) / 2], [X1, 150, (z0 + z1) / 2]]);
  }
  // a tall opening in the -z wall
  main.push(...rectZ(Z0, F, 120, -120, -10));
  // column
  main.push(...box([180, F, 140], [218, C, 178]));
  // floor joints every 60 cm
  for (let x = X0 + 60; x < X1; x += 60) faint.push([[x, F, Z0], [x, F, Z1]]);
  for (let z = Z0 + 60; z < Z1; z += 60) faint.push([[X0, F, z], [X1, F, z]]);
  // tripod
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    mid.push([[0, -9, 0], [Math.cos(a) * 46, F, Math.sin(a) * 46]]);
  }
  mid.push([[0, -9, 0], [0, -3, 0]]);
  return { main, faint, mid };
}

export const SHOTS: { to: V; label: string; dir: 'x' | 'y' | 'z' }[] = [
  { to: [X1, 0, 0], label: '', dir: 'x' },
  { to: [0, 0, Z0], label: '', dir: 'z' },
  { to: [X0, 0, 0], label: '', dir: 'x' },
  { to: [0, 0, Z1], label: '', dir: 'z' },
  { to: [0, F, 0], label: '', dir: 'y' },
  { to: [0, C, 0], label: '', dir: 'y' },
];
SHOTS.forEach((s) => { s.label = (Math.hypot(...s.to) * 10 + 66).toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); });

const FACES: { id: string; pts: V[]; label: string }[] = [
  { id: 'floor', pts: [[X0, F, Z0], [X1, F, Z0], [X1, F, Z1], [X0, F, Z1]], label: `Floor ${(((X1 - X0) * (Z1 - Z0)) / 1e4).toFixed(2)} m²` },
  { id: 'wallx', pts: [[X1, F, Z0], [X1, F, Z1], [X1, C, Z1], [X1, C, Z0]], label: `Wall 02 ${(((Z1 - Z0) * (C - F)) / 1e4 - 2 * 1.4 * 2.1).toFixed(2)} m²` },
  { id: 'wallz', pts: [[X0, F, Z0], [X1, F, Z0], [X1, C, Z0], [X0, C, Z0]], label: `Wall 01 ${(((X1 - X0) * (C - F)) / 1e4 - 1.1 * 2.4).toFixed(2)} m²` },
];
export const ROOM = { F, C, X0, X1, Z0, Z1 };

const NS = 'http://www.w3.org/2000/svg';
const el = (tag: string, attrs: Record<string, string | number> = {}, parent?: Element) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  parent?.appendChild(e);
  return e;
};

export class Room {
  private lines = build();
  private paths: Record<'main' | 'faint' | 'mid', SVGPathElement>;
  private faces: { g: SVGGElement; poly: SVGPolygonElement; text: SVGTextElement; pts: V[] }[] = [];
  private beams: { line: SVGLineElement; hit: SVGCircleElement; tag: SVGGElement; text: SVGTextElement; bg: SVGRectElement }[] = [];
  private dims: SVGGElement;
  private station: SVGCircleElement;
  private stationT: SVGTextElement;
  private v = new THREE.Vector3();
  private w = 1; private h = 1;

  constructor(private svg: SVGSVGElement) {
    const faceG = el('g', {}, svg);
    for (const f of FACES) {
      const g = el('g', { class: 'face-g' }, faceG) as SVGGElement;
      const poly = el('polygon', { class: 'face' }, g) as SVGPolygonElement;
      const text = el('text', { class: 'flab', 'text-anchor': 'middle' }, g) as SVGTextElement;
      text.textContent = f.label;
      this.faces.push({ g, poly, text, pts: f.pts });
    }
    this.paths = {
      faint: el('path', { class: 'ln faint', pathLength: 1 }, svg) as SVGPathElement,
      mid: el('path', { class: 'ln mid', pathLength: 1 }, svg) as SVGPathElement,
      main: el('path', { class: 'ln', pathLength: 1 }, svg) as SVGPathElement,
    };
    this.station = el('circle', { class: 'station', r: 14 }, svg) as SVGCircleElement;
    this.stationT = el('text', {}, svg) as SVGTextElement;
    this.stationT.textContent = 'STATION A';
    this.dims = el('g', {}, svg) as SVGGElement;
    for (const s of SHOTS) {
      const line = el('line', { class: 'beam', pathLength: 1, 'stroke-dasharray': '1 1' }, svg) as SVGLineElement;
      const hit = el('circle', { class: 'hit', r: 3.5 }, svg) as SVGCircleElement;
      const tag = el('g', {}, svg) as SVGGElement;
      const bg = el('rect', { fill: 'rgba(12,13,14,.82)', stroke: 'rgba(57,255,125,.6)', 'stroke-width': 1, height: 20, rx: 1 }, tag) as SVGRectElement;
      const text = el('text', { y: 14, x: 8 }, tag) as SVGTextElement;
      text.textContent = `${s.label} mm`;
      this.beams.push({ line, hit, tag, text, bg });
    }
  }

  setSize(w: number, h: number) { this.w = w; this.h = h; this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`); }

  /** view-space clip to the near plane, then project to css px */
  private segs(list: Seg[], cam: THREE.PerspectiveCamera) {
    const view = cam.matrixWorldInverse, proj = cam.projectionMatrix;
    const near = -cam.near * 1.05;
    let d = '';
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    const P = (p: THREE.Vector3) => { p.applyMatrix4(proj); return `${((p.x * 0.5 + 0.5) * this.w).toFixed(1)} ${((-p.y * 0.5 + 0.5) * this.h).toFixed(1)}`; };
    for (const [p, q] of list) {
      a.set(...p).applyMatrix4(view); b.set(...q).applyMatrix4(view);
      if (a.z > near && b.z > near) continue;
      if (a.z > near) a.lerp(b, (a.z - near) / (a.z - b.z));
      else if (b.z > near) b.lerp(a, (b.z - near) / (b.z - a.z));
      d += `M${P(a)}L${P(b)}`;
    }
    return d;
  }
  project(p: V | THREE.Vector3, cam: THREE.PerspectiveCamera): [number, number, boolean] {
    if (Array.isArray(p)) this.v.set(...p); else this.v.copy(p);
    this.v.applyMatrix4(cam.matrixWorldInverse);
    const front = this.v.z < 0;
    this.v.applyMatrix4(cam.projectionMatrix);
    return [(this.v.x * 0.5 + 0.5) * this.w, (-this.v.y * 0.5 + 0.5) * this.h, front];
  }

  /**
   * draw: 0..1 lines drawing in; shots: 0..6 beams fired in turn; plan: 0..1 plan dimensions;
   * alpha: whole layer.
   */
  update(cam: THREE.PerspectiveCamera, draw: number, shots: number, plan: number, alpha: number, origin: THREE.Vector3) {
    this.svg.style.opacity = String(alpha);
    if (alpha <= 0.001) return;
    const k = (x: number) => Math.min(1, Math.max(0, x));
    const set = (p: SVGPathElement, list: Seg[], t: number) => {
      p.setAttribute('d', this.segs(list, cam));
      p.style.strokeDasharray = '1 1';
      p.style.strokeDashoffset = String(1 - t);
    };
    set(this.paths.faint, this.lines.faint, k(draw * 1.6 - 0.6));
    set(this.paths.mid, this.lines.mid, k(draw * 1.4 - 0.2));
    set(this.paths.main, this.lines.main, k(draw * 1.25));
    for (const f of this.faces) {
      const pts = f.pts.map((p) => this.project(p, cam));
      f.poly.setAttribute('points', pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      f.text.setAttribute('x', cx.toFixed(1)); f.text.setAttribute('y', cy.toFixed(1));
      f.g.style.pointerEvents = draw > 0.95 && alpha > 0.9 ? 'auto' : 'none';
      f.g.classList.toggle('hot', plan > 0.6 && f.pts[0][1] === F && f.pts[2][1] === F);
    }
    const [ox, oy] = this.project(origin, cam);
    this.station.setAttribute('cx', ox.toFixed(1)); this.station.setAttribute('cy', oy.toFixed(1));
    this.station.style.opacity = String(k(draw * 2 - 1) * (1 - plan));
    this.stationT.setAttribute('x', (ox + 20).toFixed(1)); this.stationT.setAttribute('y', (oy + 4).toFixed(1));
    this.stationT.style.opacity = this.station.style.opacity;
    this.beams.forEach((b, i) => {
      const t = k(shots - i), on = t > 0;
      const [x2, y2] = this.project(SHOTS[i].to, cam);
      b.line.setAttribute('x1', ox.toFixed(1)); b.line.setAttribute('y1', oy.toFixed(1));
      b.line.setAttribute('x2', x2.toFixed(1)); b.line.setAttribute('y2', y2.toFixed(1));
      const grow = k(t * 3);
      b.line.style.strokeDashoffset = String(1 - grow);
      const fade = 1 - plan;
      b.line.style.opacity = String(on ? fade * (0.35 + 0.65 * k(1.6 - t)) : 0);
      b.hit.setAttribute('cx', x2.toFixed(1)); b.hit.setAttribute('cy', y2.toFixed(1));
      b.hit.style.opacity = String(grow >= 1 ? fade : 0);
      const w = b.text.getComputedTextLength?.() || 80;
      b.bg.setAttribute('width', String(w + 16));
      b.tag.setAttribute('transform', `translate(${(x2 + 10).toFixed(1)} ${(y2 - 24).toFixed(1)})`);
      b.tag.style.opacity = String(grow >= 1 ? fade * k((t - 0.34) * 4) : 0);
    });
    this.drawDims(cam, plan);
  }

  private dimCache = '';
  private drawDims(cam: THREE.PerspectiveCamera, plan: number) {
    this.dims.style.opacity = String(plan);
    if (plan <= 0.001) { if (this.dimCache) { this.dims.innerHTML = ''; this.dimCache = ''; } return; }
    const off = 70;
    const dim = (a: V, b: V, o: V, text: string) => {
      const A: V = [a[0] + o[0], a[1] + o[1], a[2] + o[2]], B: V = [b[0] + o[0], b[1] + o[1], b[2] + o[2]];
      const [x1, y1] = this.project(A, cam), [x2, y2] = this.project(B, cam);
      const [ax, ay] = this.project(a, cam), [bx, by] = this.project(b, cam);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
      const rot = ang > 90 || ang < -90 ? ang + 180 : ang;
      return `<path class="dimln" d="M${ax},${ay}L${x1},${y1}M${bx},${by}L${x2},${y2}M${x1},${y1}L${x2},${y2}"/>` +
        `<path class="dimln" d="M${x1 - 4},${y1 + 4}L${x1 + 4},${y1 - 4}M${x2 - 4},${y2 + 4}L${x2 + 4},${y2 - 4}"/>` +
        `<text text-anchor="middle" transform="translate(${mx} ${my}) rotate(${rot}) translate(0 -8)">${text}</text>`;
    };
    const html = dim([X0 - T, F, Z1 + T], [X1 + T, F, Z1 + T], [0, 0, off], ((X1 - X0) * 10).toLocaleString('en').replace(',', ' ')) +
      dim([X1 + T, F, Z0 - T], [X1 + T, F, Z1 + T], [off, 0, 0], ((Z1 - Z0) * 10).toLocaleString('en').replace(',', ' ')) +
      dim([X0, F, Z0 - T], [-120, F, Z0 - T], [0, 0, -off], '1 340') + dim([-10, F, Z0 - T], [X1, F, Z0 - T], [0, 0, -off], '4 740');
    if (html !== this.dimCache) { this.dims.innerHTML = html; this.dimCache = html; }
  }
}
