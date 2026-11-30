import * as THREE from 'three';
import { GREEN, IVORY, OCHRE, RED, ROSE, THOUGHTS, ASPECT, tex, type Name, type Sheet } from './cast';
import * as paper from './paper';
import { glyph, page, TITLE } from './type';
import { clamp, damp, ease, lerp, rng, ss } from './util';
import type { Book } from './book';
import { BH, BW, DEEP } from './book';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Pose = { p: THREE.Vector3; q: THREE.Quaternion; s: number };
const pose = (x: number, y: number, z: number, r = 0, s = 1, rx = 0, ry = 0): Pose => ({ p: V(x, y, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, r)), s });
const copy = (a: Pose, b: Pose) => { a.p.copy(b.p); a.q.copy(b.q); a.s = b.s; };
/** A keyframe is a pose and when you have to be there by. Between the last two a thing leaves the poster and belongs to the book. */
export class Item {
  g = new THREE.Group(); mesh!: THREE.Mesh; shade: THREE.Mesh | null = null; home = pose(0, 0, 0); mid: Pose | null = null; goal = pose(0, 0, 0); frame: THREE.Object3D; a: [number, number] = [0, 0]; b: [number, number] = [0, 1]; arc = V(); spin = V(); float = 0; par = 0; phase = 0; lift = 0.05; k = 0.34; gone = false; was = 0; kind = ''; name: Name | null = null; t = 0; off = V();
  constructor(frame: THREE.Object3D) { this.frame = frame; }
}
export class Piece extends Item { med = 0; base = 0; next = -1; flip = 1; wait = 0; axis = V(1, 0, 0); cool = 0; away = 0; crown = false; u = 0; v = 0; mat!: THREE.ShaderMaterial; }

// ---- the portrait, cut up
export const HW = 6.0, HH = 8.0, CROWN = 0.882, OX = 0.428, ORX = 0.205;
type P2 = [number, number];
const cutBy = (poly: P2[], n: P2, d: number): P2[] => { const out: P2[] = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = a[0] * n[0] + a[1] * n[1] - d, db = b[0] * n[0] + b[1] * n[1] - d; if (da <= 0) out.push(a); if (da < 0 !== db < 0 && Math.abs(da - db) > 1e-9) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
const area = (p: P2[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const mid = (p: P2[]): P2 => [p.reduce((s, a) => s + a[0], 0) / p.length, p.reduce((s, a) => s + a[1], 0) / p.length];
function scissors(poly: P2[], r: () => number, want: (c: P2) => number, out: P2[][]) {
  const c = mid(poly), xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys); if (area(poly) < want(c) * (0.6 + r() * 0.9)) { out.push(poly); return; }
  const a = (w > h * (0.8 + r() * 0.4) ? 0 : Math.PI / 2) + (r() - 0.5) * 0.42, n: P2 = [Math.cos(a), Math.sin(a)], o: P2 = [c[0] + (r() - 0.5) * w * 0.26, c[1] + (r() - 0.5) * h * 0.26], d = n[0] * o[0] + n[1] * o[1];
  scissors(cutBy(poly, n, d), r, want, out); scissors(cutBy(poly, [-n[0], -n[1]], -d), r, want, out);
}

/** where a thought stands: x and y from the mouth of the head, height, depth, turn, and the moment it goes back in */
const POPS: [Name, number, number, number, number, number, number][] = [
  ['pop-mountain', 0.05, -0.02, 2.05, 0.10, 0.02, 0.36], ['pop-tower', 0.62, 0.02, 3.15, 0.16, -0.06, 0.30], ['pop-stair', -0.62, 0.0, 2.75, 0.22, 0.05, 0.26], ['pop-tree', 0.12, 1.55, 1.75, 0.13, -0.03, 0.22], ['pop-door', 0.12, -0.10, 1.62, 0.40, -0.015, 0.40], ['pop-ladder', -1.35, 0.05, 3.2, 0.30, 0.30, 0.20],
  ['pop-clock', 1.12, -0.06, 1.75, 0.34, -0.16, 0.33], ['pop-moon', -2.35, 0.9, 2.15, 0.20, 0.34, 0.12], ['pop-window', 1.75, 1.2, 1.35, 0.42, -0.20, 0.16], ['pop-bird', 2.55, 2.25, 1.45, 0.5, 0.14, 0.06], ['pop-boat', -1.15, 2.35, 1.25, 0.44, 0.22, 0.09], ['pop-chair', 2.2, -0.02, 0.95, 0.55, -0.45, 0.14],
];

export class Hero {
  root = new THREE.Group(); items: Item[] = []; pieces: Piece[] = []; pops: Item[] = []; private open!: THREE.Mesh; head = V(); solo: number | null = null; private idle = 0; private r = rng(11); seats = 0; S = 1; private time = 0; thoughtOf: Item | null = null; rope!: THREE.Mesh; private basket!: Item; intro = 0;
  onSeat: (kind: string, k: number, x: number) => void = () => {}; onFlip: (x: number) => void = () => {};
  constructor(private book: Book, private faces: paper.Faces) { this.build(); }
  private add<T extends Item>(it: T, geo: THREE.BufferGeometry, m: THREE.ShaderMaterial) { it.mesh = new THREE.Mesh(geo, m); it.mesh.frustumCulled = false; it.g.add(it.mesh); this.root.add(it.g); this.items.push(it); it.phase = this.r() * 6.28; return it; }
  private quad(w: number, h: number, ax = 0, ay = 0) { const g = new THREE.PlaneGeometry(w, h); g.translate(ax, ay, 0); return g; }
  private build() {
    const { book, r } = this, cov = book.coverFace;
    // boards and the papers behind the portrait
    const sheetItem = (w: number, h: number, colour: string, map: Sheet | null, frame: THREE.Object3D) => { const it = this.add(new Item(frame), this.quad(w, h), paper.sheet(colour, map)); it.kind = 'leaf'; const pad = 0.5; const g = this.quad(w + pad * 2, h + pad * 2); it.shade = new THREE.Mesh(g, paper.scrapShadow([[1, 0, w / 2], [-1, 0, w / 2], [0, 1, h / 2], [0, -1, h / 2]].map(([x, y, d]) => V(x, y, -d)), this.faces.tO, new THREE.Vector4())); this.root.add(it.shade); return it; };
    const N = 26; for (let i = 0; i < N; i++) { const f = i / (N - 1), card = Math.min(3, Math.floor((1 - f) * 4)), colour = [IVORY, IVORY, OCHRE, IVORY, ROSE, IVORY, GREEN, IVORY][i % 8], printed = colour === IVORY || colour === OCHRE; const it = sheetItem(BW * 0.965, BH * 0.965, colour, printed ? page(i, colour) : null, book.cardFace[card]); it.goal = pose(0, 0, -DEEP * (1 - ((1 - f) * 4) % 1) - 0.001); const t = 0.34 + f * 0.36; it.b = [t - 0.16, t + 0.08]; it.spin.set((r() - 0.5) * 0.4, (r() - 0.5) * 0.4, 0); it.kind = 'leaf'; it.name = null; it.phase = i; it.spin.set(0, 0, 0); }
    const cover = this.add(new Item(cov), this.quad(BW, BH), paper.sheet(GREEN)); cover.kind = 'cover'; cover.goal = pose(0, 0, 0.004); cover.b = [0.52, 0.78]; cover.arc.set(0, 0.6, 0.12); cover.spin.set(0, 0, -0.10); this.cover = cover; { const pad = 0.5; cover.shade = new THREE.Mesh(this.quad(BW + pad * 2, BH + pad * 2), paper.scrapShadow([[1, 0, BW / 2], [-1, 0, BW / 2], [0, 1, BH / 2], [0, -1, BH / 2]].map(([x, y, d]) => V(x, y, -d)), this.faces.tO, new THREE.Vector4())); this.root.add(cover.shade); }
    const disc = this.add(new Item(cov), this.quad(1, 1), paper.sheet(RED, null, { round: true })); disc.kind = 'disc'; disc.goal = pose(-0.35, 0.55, 0.012, 0, 4.0); disc.b = [0.60, 0.84]; this.disc = disc;
    // the portrait
    const want = (c: P2) => { const d = Math.hypot((c[0] - 0.64) * 1.2, c[1] - 0.755); return d < 0.12 ? 0.020 : lerp(0.0075, 0.0185, ss(0.12, 0.6, d)); }; const top: P2[][] = [], rest: P2[][] = [], cut = rng(29);
    scissors([[0, CROWN], [1, CROWN], [1, 1], [0, 1]], cut, () => 0.0075, top); scissors([[0, 0], [1, 0], [1, CROWN], [0, CROWN]], cut, want, rest);
    const alpha = this.sample(this.faces.tE); const blanks: P2[] = [[0.335, 0.60], [0.52, 0.28], [0.80, 0.50], [0.17, 0.17]];
    for (const poly of [...top, ...rest]) {
      const c = mid(poly), crown = poly.every((p) => p[1] >= CROWN - 1e-6); const inside = [...poly, c].filter((p) => alpha(lerp(p[0], c[0], 0.2), lerp(p[1], c[1], 0.2)) > 0.5).length; if (!inside) continue; const edge = inside < poly.length + 1;
      let med: number; const z = r(), [u, v] = c; if (Math.hypot((u - 0.64) * 1.1, v - 0.765) < 0.12) med = u > 0.6 || v > 0.75 ? 0 : 1; else if (v > 0.78 && u < 0.62) med = z < 0.38 ? 1 : z < 0.72 ? 3 : z < 0.9 ? 0 : 2; else if (v < 0.36) med = z < 0.34 ? 0 : z < 0.62 ? 1 : z < 0.82 ? 2 : 3; else if (u > 0.45 && v < 0.68) med = z < 0.46 ? 1 : z < 0.72 ? 0 : z < 0.92 ? 2 : 3; else med = z < 0.32 ? 1 : z < 0.58 ? 3 : z < 0.82 ? 0 : 2;
      if (!crown && blanks.some((b) => inPoly(poly, b))) med = 4;
      const it = new Piece(cov); it.kind = 'scrap'; it.med = it.base = med; it.u = u; it.v = v; const paperP = edge && r() < 0.34 ? 1 : 0, dot = [IVORY, OCHRE, ROSE, IVORY, RED][Math.floor(r() * 5)];
      const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2((p[0] - u) * HW, (p[1] - v) * HH))), geo = new THREE.ShapeGeometry(shape); const pos = geo.attributes.position, uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / HW + u, pos.getY(i) / HH + v);
      this.add(it, geo, paper.scrap(this.faces, med, paperP, dot)); it.mat = it.mesh.material as THREE.ShaderMaterial; this.pieces.push(it);
      const ccw = signed(poly) > 0 ? 1 : -1, edges = poly.map((a, i) => { const b = poly[(i + 1) % poly.length], ax = (a[0] - u) * HW, ay = (a[1] - v) * HH, bx = (b[0] - u) * HW, by = (b[1] - v) * HH, l = Math.hypot(bx - ax, by - ay) || 1, nx = ((by - ay) / l) * ccw, ny = (-(bx - ax) / l) * ccw; return V(nx, ny, -(nx * ax + ny * ay)); }).filter((e) => isFinite(e.z)); const R = Math.max(...poly.map((p) => Math.hypot((p[0] - u) * HW, (p[1] - v) * HH))) + 0.45;
      it.shade = new THREE.Mesh(this.quad(R * 2, R * 2), paper.scrapShadow(edges, this.faces.tO, new THREE.Vector4(u, v, 1 / HW, 1 / HH))); (it.shade.material as THREE.ShaderMaterial).uniforms.uPaper.value = paperP || med === 4 ? 1 : 0; this.root.add(it.shade);
      it.name = null; it.crown = crown; (it as any).out = [r(), r(), r(), r()];
    }
    // what is in it
    this.open = new THREE.Mesh(this.quad(ORX * HW * 2, 0.62), paper.night()); this.root.add(this.open);
    for (const [name, x, y, h, z, rot, t] of POPS) { const w = h * ASPECT[name], it = this.add(new Item(cov), this.quad(w, h, 0, h / 2), paper.cutout(tex(name))); it.kind = 'pop'; it.name = name; (it as any).at = [x, y, z, rot]; it.a = [t, t + 0.22]; it.par = 0.3 + z; it.float = 0.03 + (y > 0.5 ? 0.06 : 0); it.shade = this.drop(tex(name), w, h); this.pops.push(it); it.lift = 0.10 + z * 0.2; }
    { const h = 2.7, w = h * ASPECT.basket, it = this.add(new Item(cov), this.quad(w, h, 0, -h / 2), paper.cutout(tex('basket'))); it.kind = 'pop'; it.name = 'basket'; it.a = [0.04, 0.34]; it.float = 0.05; it.shade = this.drop(tex('basket'), w, h, -h / 2); this.pops.push(it); this.basket = it; it.lift = 0.2; this.rope = new THREE.Mesh(this.quad(0.035, 1, 0, 0.5), paper.sheet('#8a6a35')); this.root.add(this.rope); }
    // the title
    for (const [row, ch, hand, colour, block, cap] of TITLE) { const gl = glyph(ch, hand, colour, { block, cap }), it = this.add(new Item(cov), this.quad(gl.w, gl.h, 0, gl.h / 2 - gl.base), paper.cutout(gl.map)); it.kind = 'letter'; (it as any).gl = gl; (it as any).row = row; it.lift = block ? 0.12 : 0.015; it.k = block ? 0.34 : 0.0; it.shade = this.drop(gl.map, gl.w, gl.h, gl.h / 2 - gl.base); it.float = block ? 0.025 : 0.012; it.par = 0.15; }
    { const gl = glyph('The', 'script', RED, { res: 300 }), it = this.add(new Item(cov), this.quad(gl.w, gl.h, 0, gl.h / 2 - gl.base), paper.cutout(gl.map)); it.kind = 'the'; (it as any).gl = gl; it.k = 0; it.float = 0.01; }
  }
  cover!: Item; disc!: Item;
  private drop(map: THREE.Texture, w: number, h: number, ay = h / 2) { const pad = 0.6, g = this.quad(w + pad, h + pad, 0, ay), m = paper.dropped(map); m.uniforms.uPad.value.set((w + pad) / w, (h + pad) / h); m.uniforms.uAsp.value.set(1, w / h); const q = new THREE.Mesh(g, m); this.root.add(q); return q; }
  private sample(t: THREE.Texture) { const c = document.createElement('canvas'); c.width = 168; c.height = 224; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(t.image as CanvasImageSource, 0, 0, 168, 224); const d = g.getImageData(0, 0, 168, 224).data; return (u: number, v: number) => d[(Math.min(223, Math.floor((1 - clamp(v)) * 224)) * 168 + Math.min(167, Math.floor(clamp(u) * 168))) * 4 + 3] / 255; }

  /** Everything is laid out again for the shape of the window. */
  layout(aspect: number) {
    const tall = aspect < 0.95, wide = 10 * aspect, rr = rng(77); const S = (this.S = tall ? Math.min(1, wide / 7.0) * 0.96 : clamp(aspect / 1.6, 0.74, 1)); const hx = (this.head.x = tall ? -0.35 * S : -wide * 0.5 + wide * 0.298 + (S - 1) * 0.6), hy = (this.head.y = -5 - 0.95 * S + (HH / 2) * S); this.head.z = 0;
    const at = (u: number, v: number, z: number) => V(hx + (u - 0.5) * HW * S, hy + (v - 0.5) * HH * S, z);
    for (const it of this.pieces) {
      const [a, b, c, d] = (it as any).out as number[], crown = it.crown, p = at(it.u, it.v, 0); it.mid = pose(p.x, p.y, 0.05 + a * 0.004, 0, S);
      // the face holds together; the further from it, the less anyone agrees
      const f = Math.hypot((it.u - 0.66) * 1.1, it.v - 0.72), far = ss(0.10, 0.75, f), back = ss(0.45, 0.0, it.u); let ox = (a - 0.5) * 0.02 + (it.u - 0.6) * (0.05 + far * 0.42) - back * far * 0.3 * c, oy = (b - 0.5) * 0.02 + (it.v - 0.68) * (0.05 + far * 0.30), z = 0.06 + c * 0.05 + far * d * 0.28, rot = (a - 0.5) * 0.02 + (b - 0.5) * far * 0.24;
      const stray = !crown && c > 0.80 && far > 0.34 && it.u < 0.6; if (stray) { ox += (it.u - 0.5) * (1.2 + d * 1.6); oy += 0.25 + d * 1.1; rot += (a - 0.5) * 1.0; z += 0.25; }
      if (crown) { const k = (it.u - OX) / 0.22; ox = k * 2.2 + (a - 0.5) * 1.2; oy = 1.7 + (1 - k * k) * 0.8 + (b - 0.5) * 1.6; z = 0.05 + c * 0.6; rot = -k * 0.5 + (d - 0.5) * 1.5; }
      it.home = pose(p.x + ox * S, p.y + oy * S, z, rot, S); it.float = 0.008 + far * 0.03; it.par = z; it.off.set(0, 0, 0);
      it.a = crown ? [0.30 + a * 0.06, 0.47 + b * 0.05] : [0.04 + a * 0.2, 0.34 + b * 0.16]; const ord = 1 - it.v * 0.6 - (1 - it.u) * 0.25; it.b = [0.56 + ord * 0.16 + c * 0.03, 0.76 + ord * 0.16 + c * 0.03];
      const k = 4.72 / HW; it.goal = pose(-BW / 2 + 0.17 + it.u * HW * k, -BH / 2 + it.v * HH * k, 0.022 + a * 0.006, 0, k); it.arc.set((it.u - 0.5) * 2.2, (it.v - 0.4) * 1.5, 1.2 + d * 2.6); it.spin.set((a - 0.5) * 2.0, (b - 0.5) * 2.2, (c - 0.5) * 1.0); it.lift = 0.05;
    }
    const mouth = at(OX, CROWN, 0); this.open.position.set(mouth.x, mouth.y, 0.14); this.open.scale.setScalar(S);
    for (const it of this.pops) { if (it === this.basket) continue; const [x, y, z, rot] = (it as any).at as number[]; let px = x, py = y; if (tall) { px *= 0.86; py *= 0.9; if (it.name === 'pop-bird') { px = 2.2; py = 1.9; } if (it.name === 'pop-boat') { px = -1.2; py = 2.1; } } it.home = pose(mouth.x + px * S, mouth.y + py * S, 0.18 + z, rot, S * (tall ? 0.82 : 1)); it.mid = pose(mouth.x + px * 0.12 * S, mouth.y - 0.12 * S, 0.17, 0, 0.02); it.goal = pose(0, 0, 0, 0, 0.02); it.b = [0.6, 0.62]; it.arc.set((rr() - 0.5) * 0.8, 0.5, 0.5); }
    { const bx = tall ? wide * 0.5 - 0.62 : wide * 0.5 - 2.75 * S, by = tall ? 3.95 : 4.15; this.basket.home = pose(bx, by, 0.6, 0, tall ? 0.36 : S * 0.80); this.basket.mid = pose(bx, 8, 0.6, 0, S); this.basket.goal = pose(0, 0, 0, 0, 0.02); this.basket.b = [0.6, 0.62]; }
    // the title hangs in three rows
    const more = Math.max(0, wide - 16), tx = tall ? -wide / 2 + 0.22 : hx + 3.05 * S + more * 0.20, capBase = tall ? Math.min(0.96, wide * 0.205) : 1.80 * S * (1 + Math.min(0.1, more * 0.02)); const ty = tall ? [3.15, 2.02, 0.86] : [2.20, 0.22, -1.78].map((y) => y * S + (1 - S) * 2.4); const cursor = tall ? [0.5, 0.0, 0.34] : [0.9 * S, 0.25 * S, 0.9 * S];
    const letters = this.items.filter((i) => i.kind === 'letter'); let j = 0; for (const it of letters) { const gl = (it as any).gl, row = (it as any).row as number, cap = capBase * (tall ? 1 : [1.06, 1.0, 1.0][row]); const x = tx + cursor[row] + (gl.adv * cap) / 2; cursor[row] += gl.adv * cap + 0.10 * cap; it.home = pose(x, ty[row], 0.30 + j * 0.012 + (gl.map.c && it.k ? 0.22 : 0), (rr() - 0.5) * 0.05 * (it.k ? 2 : 0.6), cap); if (row === 1 && j === 2) it.home.p.z = 0.42; j++; }
    const total = letters.reduce((s, i) => s + (i as any).gl.adv + 0.16, 0), cap = Math.min(0.98, (BW - 0.5) / total); let cx = -(total * cap) / 2; j = 0; for (const it of letters) { const gl = (it as any).gl; it.goal = pose(cx + (gl.adv * cap) / 2, BH / 2 - 1.38, 0.07 + j * 0.001, 0, cap); cx += (gl.adv + 0.16) * cap; const t = 0.66 + j * 0.022; it.b = [t, t + 0.16]; it.arc.set((rr() - 0.5) * 2, 0.6, 2.4); it.spin.set((rr() - 0.5) * 3, (rr() - 0.5) * 6, 0); j++; }
    const the = this.items.find((i) => i.kind === 'the')!; the.home = pose(tx + (tall ? 0.55 : 0.4 * S), tall ? 4.18 : 4.02 * S + (1 - S) * 2.4, 0.36, 0.06, tall ? 0.34 : 0.46 * S); the.goal = pose(-BW / 2 + 0.95, BH / 2 - 0.56, 0.05, 0.05, 0.36); the.b = [0.64, 0.82]; the.arc.set(0, 0.5, 2);
    const disc = this.disc; disc.home = pose(hx + 0.25 * S, hy + 1.25 * S, 0.012, 0, 6.0 * S); disc.goal = pose(0.05, 0.55, 0.010, 0, 4.7); disc.arc.set(0, 0.8, 0.15);
    const cover = this.cover; cover.home = tall ? pose(1.5, -3.6, 0.003, 0.06, 0.8) : pose(hx - 3.0 * S, -0.9 * S, 0.003, 0.075, S * 0.98);
    let i = 0; for (const it of this.items) if (it.kind === 'leaf') { const vis: [number, number, number, number, number][] = tall ? [[-2.0, -1.2, 0.006, 0.14, 0.6], [1.5, 1.6, 0.004, -0.12, 0.5]] : [[-7.4, 2.6, 0.006, -0.12, 0.62], [4.9, 4.1, 0.004, -0.09, 0.56], [-0.9, 3.0, 0.005, 0.11, 0.42], [-7.6, -3.6, 0.007, 0.16, 0.5]]; if (i % 6 === 1 && vis[(i - 1) / 6]) { const [x, y, z, rt, s] = vis[(i - 1) / 6]; it.home = pose(tall ? x : x * (wide / 16), y, z, rt, s * S); } else { const a = i * 2.39996, R = Math.max(wide, 10) * 0.75 + 3.5; it.home = pose(Math.cos(a) * R, Math.sin(a) * R, -1.2 + i * 0.02, a, 0.8); } it.arc.set(Math.cos(i * 1.7) * 0.8, Math.sin(i * 1.7) * 0.8, 0.0); i++; }
    for (const it of this.items) it.off.set(0, 0, 0);
  }

  /** one witness gives you a whole man; it is only together that they cannot agree */
  private tight = 0;
  hand(m: number | null) { if (m === this.solo) return; this.solo = m; for (const p of this.pieces) this.turn(p, m ?? p.base, (p.u * 0.55 + (1 - p.v) * 0.45) * 0.8 + this.r() * 0.08, V(0.35, 1, 0)); }
  private turn(p: Piece, med: number, wait = 0, axis?: THREE.Vector3) { if (p.next < 0 && p.med === med) return; p.next = med; p.wait = wait; p.flip = 0; p.axis.copy(axis ?? V(this.r() - 0.5, this.r() - 0.5, 0)).normalize(); }
  /** near the hand, a scrap turns over and somebody else is talking */
  brush(x: number, y: number, vx: number, vy: number) { if (Math.hypot(vx, vy) < 0.6 || this.solo !== null) return; for (const p of this.pieces) { if (p.cool > 0 || p.next >= 0) continue; const d = Math.hypot(p.g.position.x - x, p.g.position.y - y); if (d < 0.62 * this.S) { p.cool = 1.1; p.away = 4 + this.r() * 2; this.turn(p, p.med === 4 ? 0 : (p.med + 1) % 4, d * 0.12, V(-vy, vx, 0)); this.onFlip(p.g.position.x / 8); } } }
  redraw() { for (const p of this.pieces) if (p.base !== 4 && this.r() < 0.12) p.base = 4; if (this.solo === null) for (const p of this.pieces) this.turn(p, p.base, this.r() * 1.5); }

  private qa = new THREE.Quaternion(); private va = V(); private cur = pose(0, 0, 0); private to = pose(0, 0, 0); private fp = V(); private fq = new THREE.Quaternion(); private fs = V();
  update(p: number, dt: number, ptr: THREE.Vector2, on: boolean) {
    this.time += dt; this.tight = damp(this.tight, this.solo === null ? 0 : 0.94, 3.2, dt); const T = this.time, { cur, to } = this; let frame: THREE.Object3D | null = null; const inn = this.intro;
    this.idle -= dt; if (this.idle < 0 && on && this.solo === null && p < 0.5) { this.idle = 0.16; const q = this.pieces[Math.floor(this.r() * this.pieces.length)]; if (q.cool <= 0 && q.next < 0 && q.med === q.base && Math.hypot(q.u - 0.64, q.v - 0.75) > 0.16) { q.cool = 1.5; q.away = 1.8 + this.r() * 1.6; this.turn(q, q.med === 4 ? 0 : Math.floor(this.r() * 4)); } }
    const shut = ss(0.40, 0.50, p), om = this.open.material as THREE.ShaderMaterial; om.uniforms.uT.value = T; om.uniforms.uOpen.value = (1 - shut) * ss(0.35, 0.8, inn); this.open.visible = shut < 0.999 && inn > 0.3; this.open.scale.set(this.S, this.S * (1 - shut), 1);
    this.seats = 0; let k = 0;
    for (const it of this.items) {
      const ta = it.mid ? ease((p - it.a[0]) / (it.a[1] - it.a[0])) : 0, tb = ease((p - it.b[0]) / (it.b[1] - it.b[0])); it.t = tb; k++;
      copy(cur, it.home);
      if (it.mid) { cur.p.lerp(it.mid.p, ta); cur.q.slerp(it.mid.q, ta); cur.s = lerp(cur.s, it.mid.s, ta); if (it.kind === 'pop' && ta > 0 && ta < 1) cur.p.addScaledVector(it.arc, Math.sin(ta * Math.PI)); }
      if (it instanceof Piece && !it.crown && this.tight > 0.001) { cur.p.lerp(it.mid!.p, this.tight * (1 - ta)); cur.q.slerp(it.mid!.q, this.tight * (1 - ta)); }
      const free = 1 - Math.max(it.mid ? ta : 0, tb), intro = inn < 1 ? introOf(it, inn) : 1;
      if (free > 0) { const fl = it.float * free; cur.p.x += (Math.sin(T * 0.5 + it.phase) * fl + ptr.x * it.par * 0.28 * free); cur.p.y += (Math.sin(T * 0.63 + it.phase * 1.7) * fl + ptr.y * it.par * 0.18 * free); this.qa.setFromAxisAngle(this.va.set(0, 0, 1), Math.sin(T * 0.41 + it.phase * 2.3) * fl * 0.5); cur.q.multiply(this.qa); }
      if (it === this.basket && free > 0.001) { const sw = Math.sin(T * 0.8) * 0.06 * free; this.qa.setFromAxisAngle(this.va.set(0, 0, 1), sw); cur.q.multiply(this.qa); }
      if (intro < 1) { cur.s *= lerp(0.001, 1, Math.min(1, intro * 1.4)); if (it.kind === 'scrap') { cur.p.x += (1 - intro) * ((it as Piece).u - 0.5) * 5; cur.p.y += (1 - intro) * (2 + (it as Piece).v * 2); } else if (it === this.basket) { cur.s = it.home.s; cur.p.y += (1 - intro) * 7; } else if (it.kind === 'pop') cur.p.lerp(this.va.set(this.open.position.x, this.open.position.y, 0.2), 1 - intro); else if (it.kind === 'leaf' || it.kind === 'cover') { cur.s = it.home.s; cur.p.y -= (1 - intro) * 11; } }
      if (tb > 0) { if (it.frame !== frame) { frame = it.frame; frame.matrixWorld.decompose(this.fp, this.fq, this.fs); } to.p.copy(it.goal.p).multiplyScalar(this.fs.x).applyQuaternion(this.fq).add(this.fp); to.q.copy(this.fq).multiply(it.goal.q); to.s = it.goal.s * this.fs.x; cur.p.lerp(to.p, tb); cur.q.slerp(to.q, tb); cur.s = lerp(cur.s, to.s, tb);
        if (tb < 1) { const b = Math.sin(tb * Math.PI); cur.p.addScaledVector(it.arc, b); const e = it.spin; if (e.x || e.y || e.z) { const w = Math.sin(tb * Math.PI) ; this.qa.setFromEuler(new THREE.Euler(e.x * w, e.y * w, e.z * w)); cur.q.multiply(this.qa); } } }
      it.g.position.copy(cur.p); it.g.quaternion.copy(cur.q); it.g.scale.setScalar(Math.max(1e-4, cur.s));
      if (it instanceof Piece) { it.cool -= dt; if (this.solo === null && it.med !== it.base && it.next < 0) { it.away -= dt; if (it.away < 0) this.turn(it, it.base); } if (it.next >= 0) { if (it.wait > 0) it.wait -= dt; else { const was = it.flip; it.flip = Math.min(1, it.flip + dt / 0.62); if (was < 0.5 && it.flip >= 0.5) { it.med = it.next; it.mat.uniforms.uMed.value = it.med; } if (it.flip >= 1) it.next = -1; const e = ease(it.flip), a = e < 0.5 ? e * Math.PI : (e - 1) * Math.PI; it.mesh.quaternion.setFromAxisAngle(it.axis, a); it.mesh.position.z = Math.sin(e * Math.PI) * 0.35; } } }
      if ((it.kind === 'letter' && it.k === 0) || it.kind === 'the') { const u = (it.mesh.material as THREE.ShaderMaterial).uniforms; u.uTint.value.set(0.945, 0.898, 0.80); u.uPrint.value = ss(0.4, 0.9, tb); }
      const hidden = (it.kind === 'leaf' && tb > 0.985) || (it.kind === 'pop' && (cur.s < 0.03 || tb > 0)) || cur.s < 0.004; it.g.visible = !hidden;
      if (it.shade) { const up = it.k === 0 ? 0 : clamp(Math.max(it.lift * free, cur.p.z - it.home.p.z * free) * 1.0, 0.0, 3) , h = it.kind === 'letter' || it.kind === 'pop' ? it.lift * free + (tb > 0 && tb < 1 ? up * 0.3 : 0) : Math.max(0.02 * (1 - tb), cur.p.z * 0.9) * (tb > 0.999 ? 0 : 1); const u = (it.shade.material as THREE.ShaderMaterial).uniforms; const op = it.k * clamp(h * 14) * (tb > 0.9 ? (1 - tb) * 10 : 1) * (1 - 0.45 * clamp(h / 2)); it.shade.visible = !hidden && op > 0.01 && intro > 0.2; if (it.shade.visible) { u.uK.value = op; u.uBlur.value = it.kind === 'pop' || it.kind === 'letter' ? clamp(0.012 + h * 0.10, 0.01, 0.10) : clamp(0.02 + h * 0.10, 0.02, 0.42); this.qa.copy(cur.q).invert(); this.va.set(h * 0.30 + 0.01, -h * 0.40 - 0.015, 0).applyQuaternion(this.qa); this.va.z = -0.006; this.va.applyQuaternion(cur.q); it.shade.position.copy(cur.p).add(this.va); it.shade.quaternion.copy(cur.q); it.shade.scale.setScalar(Math.max(1e-4, cur.s)); } }
      const seat = tb > 0.97 ? 1 : 0; if (seat !== it.was) { if (seat && this.onSeat) this.onSeat(it.kind, k / this.items.length, cur.p.x / 8); it.was = seat; } this.seats += seat;
    }
    { const b = this.basket.g; this.rope.position.set(b.position.x, b.position.y - 0.06, b.position.z - 0.01); this.rope.scale.set(1, 12, 1); this.rope.visible = this.basket.g.visible && inn > 0.6; this.rope.quaternion.copy(b.quaternion); }
  }
  thought(x: number, y: number): Item | null { let best: Item | null = null, bz = -9; for (const it of this.pops) { if (!it.g.visible || it.g.scale.x < 0.3 || !THOUGHTS[it.name!]) continue; const b = (it.mesh.geometry.boundingBox ?? (it.mesh.geometry.computeBoundingBox(), it.mesh.geometry.boundingBox))!, s = it.g.scale.x, lx = (x - it.g.position.x) / s, ly = (y - it.g.position.y) / s; if (lx > b.min.x * 0.8 && lx < b.max.x * 0.8 && ly > b.min.y * 0.9 && ly < b.max.y * 0.9 + 0.1 && it.g.position.z > bz) { best = it; bz = it.g.position.z; } } return best; }
  get whole() { return this.seats >= this.items.length; }
  /** where the call-outs point: one scrap in each hand */
  witness(m: number): Piece | null { let best: Piece | null = null, bd = 9; const at = [[0.64, 0.78], [0.30, 0.70], [0.60, 0.40], [0.40, 0.84], [0.70, 0.645]][m] ?? [0.5, 0.5]; for (const p of this.pieces) if (p.base === m) { const d = Math.hypot(p.u - at[0], p.v - at[1]); if (d < bd) { bd = d; best = p; } } return best; }
}
const signed = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
const inPoly = (p: P2[], [x, y]: P2) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
/** the poster being pasted up, when you arrive */
const introOf = (it: Item, t: number) => { const s = it.kind === 'leaf' || it.kind === 'cover' ? 0.0 + (it.phase % 5) * 0.015 : it.kind === 'disc' ? 0.1 : it.kind === 'scrap' ? 0.16 + (1 - (it as Piece).v) * 0.22 + (it as Piece).u * 0.06 : it.kind === 'pop' ? 0.52 + (it.a[0]) * 0.5 : 0.36 + (it.home.p.x * 0.012) + 0.1; return ease((t - s) / 0.26); };
