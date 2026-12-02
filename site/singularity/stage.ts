import { GL, Prog, Target, Tex } from './gl';
import { DARK, DOWN, FALL, FIG, HOLE, PRINT, TRAILS, TUNNEL, UP } from './glsl';
import { Marks } from './marks';
import { asset, lite, load, seeded } from './util';

export interface HoleState { c: [number, number]; view: number; incl: number; roll: number; pull: number; title: number; gain: number; lens: number; star: number; fade: number }
export interface FigState { x: number; y: number; h: number; type: number; halo: number; all: number; alpha: number; bend: number; hx: number; hy: number }
type U = Record<string, number | number[] | Tex>;
const WORDS = ['before', 'after', 'here', 'not yet', 'once', 'near', 'far', 'still', 'why', 'how'];

/** One canvas behind the page. Every scene is drawn into a picture, given its glow, and printed. */
export class Stage {
  c: GL; w = 0; h = 0; dpr = 1; private scene!: Target; private page!: Target; private headT!: Target; private down: Target[] = []; private up: Target[] = []; private p: Record<string, Prog> = {}; tex: Record<string, Tex> = {}; marks: Marks; time = 0; q = 1; private lite = lite(); private cv = document.createElement('canvas'); private tcv = document.createElement('canvas'); private said = '';
  titleBox = { x: 0, y: 0, w: 0, h: 0, seat: 0 }; maskCv = Object.assign(document.createElement('canvas'), { width: 144, height: 192 }); private maskX = this.maskCv.getContext('2d', { willReadFrequently: true })!; private dirty = true;
  constructor(canvas: HTMLCanvasElement) {
    this.c = new GL(canvas); const d = (n: number) => `#define STEPS ${n}\n`;
    this.p = { hole: this.c.program(d(this.lite ? 72 : 118) + HOLE), tunnel: this.c.program(d(this.lite ? 40 : 64) + TUNNEL), dark: this.c.program(DARK), fig: this.c.program(FIG), fall: this.c.program(FALL), trails: this.c.program(TRAILS), down: this.c.program(DOWN), up: this.c.program(UP), print: this.c.program(PRINT) };
    this.marks = new Marks(this.c); this.tex.noise = this.noise(); this.maskX.fillRect(0, 0, 144, 192);
  }
  async load(onFirst: () => void) {
    const s = this.lite ? '-s' : ''; const tx = async (n: string, f: string, o = {}) => { this.tex[n] = this.c.texture(await load(asset(f)), o); }, col = { mono: false, repeat: false };
    await Promise.all([tx('script', `script${s}.webp`), document.fonts.load('800 80px "Noto Serif Display Variable"', 'SINGULARITY')]); this.p.hole.check(); this.p.print.check(); this.resize(); onFirst();
    await Promise.all([tx('man', 'observer.webp', col), tx('chair', 'chair.webp', col), tx('wall', `wall${s}.webp`), tx('obj', 'debris.webp', col), tx('fig', `other${s}.webp`, col), tx('cos', `within${s}.webp`, col), (async () => { this.marks.moth = this.c.texture(await load(asset(`moth${s}.webp`)), col); })()]);
    this.words(); this.say(''); this.tex.mask = this.c.texture(this.maskCv, { repeat: false, mips: false }); for (const k in this.p) this.p[k].check(); this.marks.check();
  }
  private noise() {
    const n = 256, d = new Uint8Array(n * n), r = seeded(9); const oct: [number, number, Float32Array][] = [[8, .5, 0], [16, .28, 0], [32, .16, 0], [64, .09, 0]].map(([k, a]) => [k, a, Float32Array.from({ length: k * k }, r)]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [k, a, g] of oct) { const fx = x / n * k, fy = y / n * k, ix = Math.floor(fx), iy = Math.floor(fy), s = (t: number) => t * t * (3 - 2 * t), tx = s(fx - ix), ty = s(fy - iy), at = (i: number, j: number) => g[(j % k) * k + (i % k)]; v += a * ((at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty); } d[y * n + x] = Math.max(0, Math.min(255, (v - 0.515) * 1.55 * 255 + 127)); }
    return this.c.bytes(n, n, d);
  }
  resize() {
    const w = innerWidth, h = this.c.canvas.clientHeight || innerHeight; this.lite = lite(); this.dpr = Math.min(devicePixelRatio || 1, this.lite ? 1.5 : 2); if (w === this.w && h === this.h && this.scene) return;
    this.w = w; this.h = h; this.c.canvas.width = Math.round(w * this.dpr); this.c.canvas.height = Math.round(h * this.dpr); this.targets(); this.title(); const t = this.said; this.said = '-'; this.say(t);
  }
  private targets() {
    const s = this.scale * this.q, cv = this.c.canvas; for (const t of [this.scene, this.page, this.headT, ...this.down, ...this.up]) this.c.free(t); this.scene = this.c.target(cv.width * s, cv.height * s); const ps = this.lite ? 1 : Math.max(s, 0.85); this.page = this.c.target(cv.width * ps, cv.height * ps, false); const hs = Math.min(900, cv.height * 0.62); this.headT = this.c.target(hs, hs); this.down = []; this.up = [];
    let w = this.scene.w, h = this.scene.h; for (let i = 0; i < 5; i++) { w /= 2; h /= 2; this.down.push(this.c.target(w, h)); if (i < 4) this.up.push(this.c.target(w, h)); }
  }
  private get scale() { return this.lite ? 0.62 : this.dpr > 1.5 ? 0.82 : 1; }
  coarser() { if (this.q > 0.6) { this.q *= 0.82; this.targets(); } }
  private font(x: CanvasRenderingContext2D, s: number) { x.font = `800 extra-condensed ${s}px "Noto Serif Display Variable"`; (x as any).letterSpacing = `${-s * .012}px`; }
  /** The first screen's title: a picture behind the hole, so that it bends with everything else. */
  title() {
    const k = this.dpr, w = this.w, h = this.h, cv = this.cv, x = cv.getContext('2d')!; cv.width = Math.round(w * k); cv.height = Math.round(h * k); x.scale(k, k);
    const m = Math.min(44, Math.max(20, w * .026)), tall = w < h, t = 'SINGULARITY'; x.textBaseline = 'alphabetic'; x.fillStyle = '#e9e4d7'; let s = 100; this.font(x, s); s = 100 * (w - m * 2) / x.measureText(t).width; this.font(x, s);
    const cap = s * .714, sy = tall ? 2.6 : Math.min(1.12, h * .34 / cap), base = h - (tall ? 120 : Math.max(30, h * .052)); x.save(); x.translate(m, base); x.scale(1, sy); x.fillText(t, -s * .012, 0); x.restore();
    const top = base - cap * sy; this.titleBox = { x: m, y: top, w: w - m * 2, h: cap * sy, seat: m + x.measureText('SINGULARI').width + x.measureText('T').width * .5 - s * .012 };
    this.tex.title = this.c.texture(cv, { mono: false, repeat: false, old: this.tex.title ?? null });
  }
  /** Words behind the figure. Lines are fitted to the width; a line is [text, baseline as a part of the height, part of the width]. */
  say(key: string, lines: [string, number, number][] = []) {
    if (key === this.said || !this.w) return; this.said = key; const k = Math.min(this.dpr, 1.5), w = this.w, h = this.h, cv = this.tcv, x = cv.getContext('2d')!; cv.width = Math.round(w * k); cv.height = Math.round(h * k); x.scale(k, k); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.textAlign = 'center';
    for (const [t, y, f] of lines) {
      /* Two words with room for the figure between them. */
      if (t.includes('|')) { const [l, r] = t.split('|'), room = w * f, gap = Math.max(w * .07, h * .12); let s = 100; this.font(x, s); s = Math.min(100 * room / Math.max(x.measureText(l).width, x.measureText(r).width), h * .46); this.font(x, s); x.textAlign = 'right'; x.fillText(l, w / 2 - gap, h * y); x.textAlign = 'left'; x.fillText(r, w / 2 + gap, h * y); x.textAlign = 'center'; continue; }
      let s = 100; this.font(x, s); s = 100 * w * f / x.measureText(t).width; s = Math.min(s, h * .5); this.font(x, s); x.fillText(t, w / 2, h * y); }
    this.tex.type = this.c.texture(cv, { repeat: false, old: this.tex.type ?? null });
  }
  private words() { const cv = Object.assign(document.createElement('canvas'), { width: 1024, height: 640 }), x = cv.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 640); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; WORDS.forEach((w, i) => { this.font(x, 104); x.fillText(w, (i % 2) * 512 + 256, 640 - Math.floor(i / 2) * 128 - 70); }); this.tex.word = this.c.texture(cv, { repeat: false }); }

  /* ---- the mask over the coat */
  brush(u: number, v: number, r: number, a: number) { const x = this.maskX, X = u * 144, Y = v * 192; const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); this.dirty = true; }
  private acc = 0; heal(dt: number) { this.acc += dt; if (this.acc < 0.06) return; this.maskX.fillStyle = `rgba(0,0,0,${Math.min(0.2, this.acc * 0.16 + 0.004)})`; this.acc = 0; this.maskX.fillRect(0, 0, 144, 192); this.dirty = true; }

  private run(name: string, u: U, to: Target = this.scene) { this.c.into(to); this.c.gl.viewport(0, 0, to.w, to.h); this.c.full(this.p[name], { uRes: [to.w, to.h], uTime: this.time, tNoise: this.tex.noise, tScript: this.tex.script, ...u }); }
  private glow(cut: number) {
    let src: Tex = this.scene; this.down.forEach((t, i) => { this.c.into(t); this.c.gl.viewport(0, 0, t.w, t.h); this.c.full(this.p.down, { uRes: [src.w, src.h], t: src, uCut: i ? 0 : cut }); src = t; });
    for (let i = this.up.length - 1; i >= 0; i--) { const t = this.up[i]; this.c.into(t); this.c.gl.viewport(0, 0, t.w, t.h); this.c.full(this.p.up, { uRes: [src.w, src.h], t: src, t2: this.down[i], uMix: .8 }); src = t; } return src;
  }
  private print(t: Tex, g: Tex | null, u: U) { const cv = this.c.canvas; this.c.gl.bindFramebuffer(this.c.gl.FRAMEBUFFER, null); this.c.gl.viewport(0, 0, cv.width, cv.height); this.c.full(this.p.print, { uRes: [cv.width, cv.height], uTime: this.time % 10, t, tG: g ?? t, tPage: this.page, uGlow: 0, uGrain: .085, uVig: 1.1, uTear: -1, uTearX: .5, uFlat: 0, ...u }); }
  private get k() { return this.scene.w / this.w; }
  private holeU(s: HoleState, k: number, h: number): U { return { uC: [s.c[0] * k, (h - s.c[1]) * k], uView: s.view, uIncl: s.incl, uRoll: s.roll, uPull: s.pull, uMono: 0, uGain: s.gain, uIn: 2.7, uOut: 15, uScriptK: 4, uTitleA: s.title, uStar: s.star, uLens: s.lens, uFade: s.fade, tTitle: this.tex.title }; }
  hole(s: HoleState) { this.run('hole', this.holeU(s, this.k, this.h)); this.print(this.scene, this.lite ? null : this.glow(2.35), { uGlow: this.lite ? 0 : .26, uVig: .7 }); }
  fall(u: { c: [number, number]; scale: number; red: number; night: number }) { const k = this.k; this.run('fall', { uC: [u.c[0] * k, (this.h - u.c[1]) * k], uScale: u.scale * k, uDrop: 0, uRed: u.red, uNight: u.night }); this.print(this.scene, this.lite ? null : this.glow(.5), { uGlow: this.lite ? 0 : .1 }); }
  dark(u: { hand: [number, number]; ember: [number, number]; emberA: number; lamp: number; hatch: number; fade: number }) { const k = this.k, p = ([x, y]: [number, number]) => [x * k, (this.h - y) * k]; this.run('dark', { uHand: p(u.hand), uEmber: p(u.ember), uEmberA: u.emberA, uLamp: u.lamp, uHatch: u.hatch, uFade: u.fade, uC: [this.scene.w / 2, this.scene.h * .5] }); this.print(this.scene, this.lite ? null : this.glow(.6), { uGlow: this.lite ? 0 : .09 * (1 - u.hatch), uFlat: u.hatch * u.hatch, uVig: 1.1 * (1 - u.hatch) }); }
  tunnel(u: { z: number; end: number; drift: number; open: number; vel: number; fov: number; roll: number; veil: number; steer: [number, number] }) { this.run('tunnel', { uZ: u.z, uEnd: u.end, uDrift: u.drift, uOpen: u.open, uVel: u.vel, uFov: u.fov, uRoll: u.roll, uVeil: u.veil, uSteer: u.steer, uFade: 1, tWall: this.tex.wall, tObj: this.tex.obj, tWord: this.tex.word, tB: this.page }); this.print(this.scene, this.lite ? null : this.glow(1.0), { uGlow: this.lite ? 0 : .05, uFlat: 1, uVig: 0, uGrain: .075 }); }
  /** The white page: figure, words, moth, line. Drawn into its own picture, because other scenes look through at it. */
  sheet(f: FigState, m: Parameters<Marks['draw']>[3] | null, incl: number, roll: number) {
    const k = this.page.w / this.w, a = 3 / 4, W = f.h * a;
    if (f.alpha > 0.003) { const H = this.headT; this.c.into(H); this.c.gl.viewport(0, 0, H.w, H.h); this.c.full(this.p.hole, { ...this.holeU({ c: [0, 0], view: 8.2, incl, roll, pull: 0, title: 0, gain: 2.1, lens: 0, star: 0, fade: 1 }, 1, 0), uC: [H.w / 2, H.h / 2], uOut: 8.6, uMono: 1, uScriptK: 3, uRes: [H.w, H.h], uTime: this.time, tNoise: this.tex.noise, tScript: this.tex.script }); }
    if (this.dirty && this.tex.mask) { this.dirty = false; this.c.texture(this.maskCv, { repeat: false, mips: false, old: this.tex.mask }); }
    this.run('fig', { uF: [f.x * k, (this.h - f.y) * k, W * k / 2, f.h * k / 2], uHead: [f.hx * k, (this.h - f.hy) * k], uHeadS: f.h * .335 * k, uShadow: 2.6 / 8.2, uAll: f.all, uTypeA: f.type, uHalo: f.halo, uFigA: f.alpha, uBend: f.bend, tFig: this.tex.fig, tCos: this.tex.cos, tMask: this.tex.mask, tHead: this.headT, tType: this.tex.type }, this.page);
    if (m) { const g = this.c.gl; g.bindFramebuffer(g.FRAMEBUFFER, this.page.f); g.viewport(0, 0, this.page.w, this.page.h); const s = (v: [number, number]): [number, number] => [v[0] * k, (this.h - v[1]) * k]; this.marks.draw(this.page.w, this.page.h, k, { ...m, c: s(m.c), mothC: s(m.mothC), scale: m.scale * k, mothW: m.mothW * k }); }
  }
  showSheet() { this.print(this.page, null, { uFlat: 1, uVig: 0, uGrain: .05 }); }
  trails(u: { pole: [number, number]; hor: number; open: number; chairH: number; chairY: number; gone: number; tear: number }) { this.run('trails', { uPole: u.pole, uHor: u.hor, uOpen: u.open, uChairH: u.chairH, uChair: [this.tex.man.w / this.tex.man.h, u.chairY], uGone: u.gone, tChair: this.tex.chair, tMan: this.tex.man }); this.print(this.scene, this.lite ? null : this.glow(.6), { uGlow: this.lite ? 0 : .12, uVig: .8, uTear: u.tear }); }
  black() { const g = this.c.gl; g.bindFramebuffer(g.FRAMEBUFFER, null); g.clearColor(.022, .022, .022, 1); g.clear(g.COLOR_BUFFER_BIT); }

  /* For pages built from this one (singularity-preview): one more scene, drawn and printed like the dark. */
  add(name: string, fs: string) { this.p[name] = this.c.program(fs); }
  /** A point in CSS pixels from the top left, in the scene's pixels from the bottom left. */
  at(x: number, y: number): [number, number] { return [x * this.k, (this.h - y) * this.k]; }
  get px() { return this.k; }
  draw(name: string, u: U, look: U = {}) { this.run(name, u); this.print(this.scene, this.lite ? null : this.glow(.6), { uGlow: this.lite ? 0 : .09, ...look }); }
}
