import { GL, Prog, Tex } from './gl';
import { BG, GARDEN, SECTION, WORK } from './glsl';
import { asset, lite, load, seeded } from './util';

export const PROJECTS = ['river', 'roof', 'quarry', 'winter'] as const;
export type Box = [number, number, number, number];
export interface Plate { photo: Box; sheet: Box; rot: number; a: number; sheetIn: number; i: number }
/** Everything the score decides for one frame. Boxes are x, y, w, h in CSS px. */
export interface Frame {
  paper: number; con: number; conP: number;
  garden: { on: boolean; r: Box; age: number; draw: number; ink: number; lens: [number, number, number, number]; rain: number; wet: number; shade: number; dim: number; quiet: Box; plants: number[]; alpha: number };
  section: { on: boolean; r: Box; water: number; tank: number; quiet: Box };
  work: { on: boolean; plates: Plate[] };
}
export const SEC_ASPECT = 2560 / 1194, CIST: Box = [0.664, 0.697, 0.273, 0.219];

/** One canvas behind the page: the ground, the garden, what is under it, and the finished work. */
export class Stage {
  c: GL; w = 0; h = 0; dpr = 1; time = 0; tex: Record<string, Tex> = {}; private p: Record<string, Prog>; private small = lite(); ready = false; full = false;
  constructor(canvas: HTMLCanvasElement) {
    this.c = new GL(canvas);
    this.p = { bg: this.c.program(BG), garden: this.c.program(GARDEN), section: this.c.program(SECTION), work: this.c.program(WORK) };
    this.tex.noise = this.noise(); this.resize();
  }
  /** First what the opening needs, then the rest while the first screen is read. */
  async load(progress: (k: number) => void) {
    const s = this.small ? '-s' : ''; let done = 0; const first = ['garden', 'sketch', 'planting', 'year6'];
    const tx = async (n: string, f: string, mono = false) => { this.tex[n] = this.c.texture(await load(asset(f)), { mono, repeat: false, flip: false }); progress(++done / first.length); };
    await Promise.all([...first.map((n) => tx(n, `${n}${s}.webp`)), (async () => { this.tex.age = this.c.texture(await load(asset('age.webp')), { repeat: false, flip: false }); })(), document.fonts.ready]);
    for (const k of ['bg', 'garden']) this.p[k].check(); this.ready = true;
    await Promise.all([tx('section', `section${s}.webp`), ...PROJECTS.flatMap((n) => [tx(n, `${n}${s}.webp`), tx(`${n}-d`, `${n}-d${s}.webp`, true)])]);
    for (const k in this.p) this.p[k].check(); this.full = true;
  }
  private noise() {
    const n = 256, d = new Uint8Array(n * n), r = seeded(7); const oct = [[8, .5], [16, .28], [32, .14], [64, .08]].map(([k, a]) => [k, a, Float32Array.from({ length: k * k }, r)] as const);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [k, a, g] of oct) { const fx = x / n * k, fy = y / n * k, ix = Math.floor(fx), iy = Math.floor(fy), s = (t: number) => t * t * (3 - 2 * t), tx = s(fx - ix), ty = s(fy - iy), at = (i: number, j: number) => g[(j % k) * k + (i % k)]; v += a * ((at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty); } d[y * n + x] = Math.max(0, Math.min(255, (v - .5) * 1.7 * 255 + 128)); }
    return this.c.bytes(n, n, d);
  }
  resize() {
    this.small = lite(); this.dpr = Math.min(devicePixelRatio || 1, this.small ? 1.5 : 2);
    const w = innerWidth, h = this.c.canvas.clientHeight || innerHeight; if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.c.canvas.width = Math.round(w * this.dpr); this.c.canvas.height = Math.round(h * this.dpr);
  }
  draw(f: Frame) {
    const g = this.c.gl, base = { uRes: [this.c.canvas.width, this.c.canvas.height], uDpr: this.dpr, uTime: this.time, uNoise: this.tex.noise };
    this.c.into(null); g.disable(g.BLEND);
    if (f.work.on && this.full) {
      const pl = f.work.plates, u: Record<string, any> = { ...base };
      for (let k = 0; k < 2; k++) {
        const P = pl[k], n = P ? PROJECTS[P.i] : PROJECTS[0];
        Object.assign(u, { [`uPR${k}`]: P?.photo ?? [0, 0, 1, 1], [`uSR${k}`]: P ? [P.sheet[0], P.sheet[1], P.sheet[2], P.sheet[3]] : [0, 0, 1, 1], [`uRot${k}`]: P?.rot ?? 0, [`uA${k}`]: P?.a ?? 0, [`uIn${k}`]: P?.sheetIn ?? 0, [`uP${k}`]: this.tex[n], [`uD${k}`]: this.tex[`${n}-d`] });
      }
      this.c.full(this.p.work, u);
    } else this.c.full(this.p.bg, { ...base, uPaper: f.paper, uCon: f.con, uConP: f.conP });
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    if (f.section.on && this.full) { const s = f.section; this.c.full(this.p.section, { ...base, uR: s.r, uSec: this.tex.section, uWater: s.water, uTank: s.tank, uAspect: SEC_ASPECT, uCist: CIST, uQuiet: s.quiet }); }
    if (f.garden.on && this.ready) {
      const q = f.garden, pl = new Array(56).fill(0); q.plants.forEach((v, i) => { if (i < 56) pl[i] = v; });
      this.c.full(this.p.garden, { ...base, uR: q.r, uA: this.tex.planting, uB: this.tex.year6, uC: this.tex.garden, uS: this.tex.sketch, uAge: this.tex.age, uAspect: 16 / 9, uAgeT: q.age, uDraw: q.draw, uInk: q.ink, uLens: q.lens, uRain: q.rain, uWet: q.wet, uShade: q.shade, uDim: q.dim, uQuiet: q.quiet, uPlants: new Float32Array(pl), uNP: q.plants.length / 4, uAlpha: q.alpha });
    }
  }
}
