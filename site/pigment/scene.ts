/** Everything drawn on the canvas, as a function of the scroll position S (in screens) and the hand.
 *  The story is a stack of plates. Each new plate is a sheet of paint swept up over the last one at
 *  exactly the speed of the scroll, while the old one drifts up more slowly and darkens beneath it. */
import { GL, Prog, Tex, VS_FULL, cover } from './gl';
import * as F from './glsl';
import { NOISE } from './glsl';

export interface State {
  S: number; t: number; W: number; H: number;
  px: number; py: number; has: boolean;       // the pointer, smoothed, and whether there is one
  sel: number; map: number; scan: number;     // the painting's pigment map
  grind: number;
}
/** Where each sheet starts to rise; it takes one screen of scroll to cover the one before. */
export const SHEETS = [-99, 3.0, 6.4, 9.6, 14.4, 19.4, 21.5];
export const END = 25.3;
/** The return: grains fly from the heaps back into the painting over this stretch. */
export const RETURN = { at: 22.55, len: 1.9 };
export const PARALLAX = 0.35;

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const ramp = (S: number, a: number, b: number) => ease((S - a) / (b - a));
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export const PIGS = ['#efe6d6', '#3550e0', '#e2452b', '#d8a040', '#3eaa90', '#8a8178'].map(hex);
const CRIMSON = hex('#8c0a22'), TYRIAN = hex('#3b0d33'), NIGHT = hex('#0d0a08');

/** The edge of the rising sheet, its top in px: it starts just below the screen and ends just above. */
export const sheetTop = (p: number, H: number) => mix(H * 1.1, -H * 0.06, p);

export function heroFrame(W: number, H: number) {
  const pa = 2480 / 3312, small = W < 760;
  const ph = small ? Math.min(H * 0.5, (W * 0.74) / pa) : H * 0.64;
  const bd = ph * 0.075, fw = ph * pa + 2 * bd, fh = ph + 2 * bd;
  return { cx: W / 2, cy: small ? H * 0.43 : H * 0.455, fw, fh, bd, pw: ph * pa, ph };
}
/** A placed object, for pinning notes to it. */
export interface Obj { x: number; y: number; w: number; h: number; rot: number[]; on: boolean }
/** The same lens as the sprite shader: a point of a sprite (u from the left, v from the top) on the screen. */
export function project(o: Obj, u: number, v: number, H: number) {
  let x = (u - 0.5) * o.w, y = (0.5 - v) * o.h, z = 0;
  const [rx, ry, rz] = o.rot;
  [x, y] = [Math.cos(rz) * x - Math.sin(rz) * y, Math.sin(rz) * x + Math.cos(rz) * y];
  [x, z] = [Math.cos(ry) * x - Math.sin(ry) * z, Math.sin(ry) * x + Math.cos(ry) * z];
  [y, z] = [Math.cos(rx) * y - Math.sin(rx) * z, Math.sin(rx) * y + Math.cos(rx) * z];
  const f = H * 1.7, s = f / Math.max(f - z, 1);
  return [o.x + x * s, o.y - y * s];
}
const SMEAR = [0.5, 0.52];   // the crushed insect on the cactus picture, from its top-left

/** The seven pigments the painting is sorted back into, with a typical colour of each in the picture. */
export const HEAPS = [
  { name: 'Lead white', from: 'Venice and Holland', rgb: [0.9, 0.86, 0.78] },
  { name: 'Ochre', from: 'Roussillon', rgb: [0.78, 0.55, 0.22] },
  { name: 'Vermilion', from: 'Mercury from Almadén', rgb: [0.68, 0.12, 0.08] },
  { name: 'Umber', from: 'Cyprus', rgb: [0.36, 0.24, 0.15] },
  { name: 'Verdigris', from: 'Montpellier', rgb: [0.3, 0.55, 0.45] },
  { name: 'Ultramarine', from: 'Badakhshan', rgb: [0.14, 0.2, 0.68] },
  { name: 'Bone black', from: 'Every workshop', rgb: [0.07, 0.06, 0.05] },
];
/** Heaps in a row, each as wide as its share of the picture asks: centre x, base y, width, height. */
export function heapLayout(W: number, H: number, counts: number[]) {
  const small = W < 760, span = W * (small ? 0.94 : 0.8), gap = W * (small ? 0.012 : 0.025);
  const r = counts.map((c) => Math.sqrt(Math.max(c, 1))), k = (span - gap * (r.length - 1)) / r.reduce((a, b) => a + b, 0);
  let x = (W - span) / 2;
  return r.map((v) => { const w = v * k, o = [x + w / 2, H * (small ? 0.74 : 0.8), w, w * 0.42]; x += w + gap; return o; });
}

/** The three hands blown onto the cave wall as the scroll goes on: where (in the wall's uv), how, and when. */
const HANDS = [
  { u: 0.5, v: 0.36, r: -0.25, flip: false, size: 0.3, col: '#a8361c', at: 7.45 },
  { u: 0.64, v: 0.55, r: 0.3, flip: true, size: 0.26, col: '#c98a2c', at: 8.0 },
  { u: 0.38, v: 0.52, r: 0.12, flip: false, size: 0.2, col: '#9a2f1a', at: 8.55 },
];

export class Scene {
  p: Record<string, Prog> = {}; tx: Record<string, Tex> = {};
  words: Record<string, Tex> = {};
  objs: Record<string, Obj> = {};
  hand: HTMLImageElement | null = null;
  spray = document.createElement('canvas'); private sprayTex: Tex | null = null; private sprayDirty = true;
  private layers: { c: HTMLCanvasElement; dots: number[][]; n: number }[] = [];
  private dust!: { vao: WebGLVertexArrayObject; n: number };
  private shells!: { vao: WebGLVertexArrayObject; n: number };
  grains: { vao: WebGLVertexArrayObject; n: number; counts: number[]; cols: number } | null = null;
  constructor(public gl: GL, public lite: boolean) {
    const P = (fs: string, vs?: string) => gl.program(fs, vs);
    this.p = {
      paint: P(F.PAINT), img: P(F.IMG), stone: P(F.STONE), cave: P(F.CAVE), crucible: P(F.CRUCIBLE),
      word: P(WORD), bloom: P(F.BLOOM, VS_FULL), flat: P(F.FLAT, VS_FULL), grain: P(F.GRAIN, VS_FULL),
      edge: P(F.EDGE, VS_FULL), rim: P(F.RIM, VS_FULL),
      dust: P(F.DUST, F.DUST_VS), shell: P(F.SHELL, F.SHELL_VS), grains: P(F.GRAINS, F.GRAINS_VS),
    };
    this.buildDust(); this.buildShells();
  }

  /** The painting as grains: each knows its place in the picture, its heap, and where in the heap it lies. */
  buildGrains(img: HTMLImageElement) {
    const cols = this.lite ? 110 : 200, rows = Math.round(cols * img.height / img.width);
    const c = document.createElement('canvas'); c.width = cols; c.height = rows; const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, cols, rows); const d = x.getImageData(0, 0, cols, rows).data;
    const uv: number[] = [], hp: number[] = [], counts = HEAPS.map(() => 0);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = (j * cols + i) * 4, r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255;
      // sorted the way a conservator would: by hue and strength first, lightness after
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn, sat = mx ? dd / mx : 0;
      let hue = 0; if (dd) hue = (mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4) / 6;
      const best = mx < 0.15 ? 6
        : sat > 0.3 && (hue < 0.045 || hue > 0.93) ? 2
        : sat > 0.25 && hue > 0.55 && hue < 0.75 ? 5
        : sat > 0.15 && hue > 0.25 && hue < 0.55 ? 4
        : sat < 0.18 ? (mx > 0.6 ? 0 : mx < 0.35 ? 6 : 3)
        : hue >= 0.06 && hue < 0.17 && sat > 0.45 && mx > 0.45 ? 1 : 3;
      counts[best]++;
      let hx = 0, hy = 2; while (hy > 1 - Math.abs(hx) ** 1.6) { hx = Math.random() * 2 - 1; hy = Math.random(); }
      uv.push((i + 0.5) / cols, (j + 0.5) / rows); hp.push(best, hx, hy, Math.random());
    }
    const g = this.gl.g, vao = g.createVertexArray()!; g.bindVertexArray(vao);
    const buf = (dd: number[], loc: number, size: number) => { const bb = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, bb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(dd), g.STATIC_DRAW); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, size, g.FLOAT, false, 0, 0); };
    buf(uv, 0, 2); buf(hp, 1, 4); g.bindVertexArray(null);
    this.grains = { vao, n: cols * rows, counts, cols };
  }

  // ---- geometry that never changes
  private buildDust() {
    const g = this.gl.g, n = this.lite ? 70 : 150, uv: number[] = [], rnd: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { uv.push((i + Math.random()) / n, (j + Math.random()) / n); rnd.push(Math.random(), Math.sqrt(Math.random()), Math.random()); }
    const vao = g.createVertexArray()!; g.bindVertexArray(vao);
    const buf = (d: number[], loc: number, size: number) => { const b = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(d), g.STATIC_DRAW); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, size, g.FLOAT, false, 0, 0); };
    buf(uv, 1, 2); buf(rnd, 2, 3); g.bindVertexArray(null); this.dust = { vao, n: n * n };
  }
  private buildShells() {
    const g = this.gl.g, N = this.lite ? 2600 : 12000, T: number[][] = [];
    while (T.length < N) {
      const x = Math.random() * 2 - 1, top = (1 - Math.abs(x) ** 1.6) * (0.92 + 0.08 * Math.cos(x * 9)), y = Math.random();
      if (y > top) continue; T.push([x * 0.5, y]);
    }
    T.sort((a, b) => a[1] - b[1] + (Math.random() - 0.5) * 0.08);
    const at: number[] = [], ar: number[] = [];
    T.forEach(([x, y], i) => { at.push(x, y, (i / N) * 0.94, 0.75 + Math.random() * 0.5); ar.push(Math.random() * 6.283, Math.random()); });
    const vao = g.createVertexArray()!; g.bindVertexArray(vao);
    const q = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, q); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    const inst = (d: number[], loc: number, size: number) => { const b = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(d), g.STATIC_DRAW); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, size, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(loc, 1); };
    inst(at, 1, 4); inst(ar, 2, 2); g.bindVertexArray(null); this.shells = { vao, n: N };
  }

  /** A huge word: fill in red, outline in green, so the shader can fill it like a jar. */
  makeWord(key: string, text: string) {
    const c = document.createElement('canvas'), x = c.getContext('2d')!, W = this.lite ? 1400 : 2600;
    const font = (s: number) => `500 ${s}px "Libre Caslon Condensed Variable", serif`;
    x.font = font(100); const size = Math.floor(100 * (W * 0.98) / x.measureText(text).width);
    c.width = W; c.height = Math.ceil(size * 1.02);
    x.font = font(size); x.textAlign = 'center'; x.globalCompositeOperation = 'lighter';
    x.fillStyle = '#ff0000'; x.fillText(text, W / 2, size * 0.8);
    x.strokeStyle = '#00ff00'; x.lineWidth = Math.max(1.5, size * 0.006); x.strokeText(text, W / 2, size * 0.8);
    this.words[key] = this.gl.texture(c);
  }

  /** The hands on the cave wall, blown dot by dot as the scroll goes on (and taken back when it goes back). */
  private hands(S: number) {
    const sp = this.spray, k = this.lite ? 0.35 : 0.5, w = Math.round(this.gl.view[0] * k), h = Math.round(this.gl.view[1] * 1.2 * k);
    if (!this.hand) return;
    if (sp.width !== w || sp.height !== h) { sp.width = w; sp.height = h; this.layers = []; this.sprayDirty = true; }
    if (!this.layers.length) for (const hd of HANDS) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const size = h * hd.size, dots: number[][] = [];
      let seed = Math.round(hd.at * 1000); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const N = this.lite ? 5000 : 11000;
      for (let i = 0; i < N; i++) { let g = 0; for (let j = 0; j < 4; j++) g += rnd(); g = Math.abs((g - 2) / 1.15); const a = rnd() * 6.283, r = size * (0.16 + g * 0.4); dots.push([hd.u * w + Math.cos(a) * r, hd.v * h + Math.sin(a) * r * 1.05, rnd() * 2.6 * k * 2 + 0.6, 0.06 + rnd() * 0.16]); }
      this.layers.push({ c, dots, n: 0 });
    }
    HANDS.forEach((hd, i) => {
      const L = this.layers[i], want = Math.round(clamp((S - hd.at) / 0.6) * L.dots.length);
      if (want === L.n) return;
      const x = L.c.getContext('2d')!;
      if (want < L.n) { x.clearRect(0, 0, w, h); L.n = 0; }
      x.fillStyle = hd.col;
      for (let j = L.n; j < want; j++) { const d = L.dots[j]; x.globalAlpha = d[3]; x.beginPath(); x.arc(d[0], d[1], d[2], 0, 6.283); x.fill(); }
      x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out';
      x.save(); x.translate(hd.u * w, hd.v * h); x.rotate(hd.r); if (hd.flip) x.scale(-1, 1);
      const hw = h * hd.size * 0.7, hh = hw * this.hand!.height / this.hand!.width; x.drawImage(this.hand!, -hw / 2, -hh * 0.55, hw, hh); x.restore();
      x.globalCompositeOperation = 'source-over'; L.n = want; this.sprayDirty = true;
    });
    if (this.sprayDirty || !this.sprayTex) {
      const o = sp.getContext('2d')!; o.clearRect(0, 0, w, h); for (const L of this.layers) o.drawImage(L.c, 0, 0);
      this.sprayTex = this.gl.texture(sp, { mips: false, old: this.sprayTex }); this.sprayDirty = false;
    }
  }

  draw(s: State) {
    const { gl } = this, g = gl.g, { S, t, W, H } = s, P = this.p, T = this.tx, small = W < 760;
    g.clearColor(NIGHT[0], NIGHT[1], NIGHT[2], 1); g.clearStencil(0); g.clear(g.COLOR_BUFFER_BIT | g.STENCIL_BUFFER_BIT);
    for (const k in this.objs) this.objs[k].on = false;
    const nx = s.has ? s.px / W - 0.5 : 0, ny = s.has ? s.py / H - 0.5 : 0;
    const sprite = (p: Prog, x: number, y: number, w: number, h: number, u: Record<string, any> = {}) => gl.draw(p, { uRect: [x, y, w, h], ...u });
    const img = (tex: Tex, x: number, y: number, w: number, h: number, u: Record<string, any> = {}) =>
      sprite(P.img, x, y, w, h, { uTex: tex, uCrop: [0, 0, 1, 1], uAlpha: 1, uBias: 0, uVig: 0, uFeather: 0, uTime: t, uGlow: 0, uTint: [1, 1, 1, 0], uGlowAt: [0, 0, 1], ...u });
    const full = (tex: Tex, u: Record<string, any> = {}, zoom = 1, ox = 0, oy = 0) => { const [w, h] = cover(tex.w, tex.h, W, H); img(tex, W / 2 + ox, H / 2 + oy, w * zoom, h * zoom, u); };
    const flat = (c: number[], a: number, mottle = 0.1, pool = [0, 0, 1, 0]) => gl.draw(P.flat, { uC: c, uAlpha: a, uMottle: mottle, uPool: pool });
    const obj = (k: string, x: number, y: number, w: number, h: number, rot = [0, 0, 0]) => { this.objs[k] = { x, y, w, h, rot, on: true }; };

    // ---------------- 0. The table, and the fall into the blue
    const hero = (dy: number) => {
      const f = heroFrame(W, H);
      const Z = 0.5 - 0.5 * Math.cos(Math.PI * clamp((S - 0.45) / 2.2));
      const k = Math.pow(30, Z);
      const off = [f.bd + 0.27 * f.pw - f.fw / 2, f.bd + 0.39 * f.ph - f.fh / 2];
      const w = ease(Z / 0.3);
      const cx = mix(f.cx + nx * -10, W / 2 - off[0] * k, w), cy = mix(f.cy + ny * -6, H / 2 - off[1] * k, w) + dy;
      const tilt = Math.sin(Math.PI * clamp(Z / 0.42));
      flat(hex('#17110d'), 1, 0.18);
      const pa = 1 - ramp(Z, 0.6, 0.74), rot = [0.05 * tilt + ny * 0.04 * (1 - w), -0.3 * tilt + nx * 0.07 * (1 - w), 0];
      if (pa > 0) {
        sprite(P.paint, cx, cy, f.fw * k, f.fh * k, {
          uRot: rot, uTex: T.hero, uBorder: [f.bd / f.fw, f.bd / f.fh], uSize: [f.fw, f.fh],
          uSel: s.sel, uMap: s.map * (1 - w), uScan: s.scan, uTime: t, uAlpha: pa, uInner: 1, uBias: 0, uPig: PIGS[Math.max(0, s.sel)] ?? PIGS[0], uLight: [0.25 + nx * 0.3, 0.7 - ny * 0.3],
        });
        obj('paint', cx, cy, f.fw * k, f.fh * k, rot);
      }
      const m = ramp(Z, 0.4, 0.62) * (1 - ramp(Z, 0.84, 0.97));
      if (m > 0) { const M = Math.max(W, H) * Math.pow(30, Z - 0.62); img(T.macro, W / 2, H / 2 + dy, M, M, { uAlpha: m, uFeather: 0.75 * (1 - ramp(Z, 0.55, 0.72)) }); }
      const gA = ramp(Z, 0.78, 0.95);
      if (gA > 0) { const G = Math.max(W, H) * 1.05 * Math.pow(30, (Z - 0.92) * 0.6) * (1 + 0.05 * Math.max(0, S - 2.65)); img(T.grains, W / 2, H / 2 + dy, G, G, { uAlpha: gA, uFeather: 0.65 * (1 - ramp(Z, 0.88, 1)), uRot: [0, 0, (S - 2.6) * 0.06] }); }
      const ja = 1 - ramp(S, 0.4, 1.3);
      if (ja > 0) {
        const jw = small ? W * 1.7 : W * 1.12, jh = jw * (1629 / 3835);
        img(T.jars, W / 2 + nx * -46, H + jh * (small ? 0.3 : 0.31) + S * H * 0.8 + ny * -10, jw, jh, { uBias: small ? 2.8 : 3.9, uTint: [0.36, 0.31, 0.28, 0.1], uAlpha: ja });
      }
    };

    // ---------------- I. Ground: the valley, the stone, the dust
    const ground = (dy: number) => {
      full(T.valley, { uTint: [0.52, 0.5, 0.55, 0.1], uVig: 0.55 }, 1.18 - 0.08 * clamp((S - 3.0) / 3.4), nx * -18, ny * -10 + dy * 0.72);
      const grind = s.grind, L = small ? W * 0.72 : Math.min(H * 0.56, W * 0.42), sx = W / 2 + nx * 14, sy = H * (small ? 0.44 : 0.47) + dy * 1.18;
      const wt = this.words.ultra, ww = W * 0.96, wh = ww * wt.h / wt.w;
      sprite(P.word, W / 2 + nx * -8, H * (small ? 0.3 : 0.42) + dy * 1.04, ww, wh, { uTex: wt, uFill: grind, uLine: [0.93, 0.89, 0.82], uFillC: [0.2, 0.3, 0.92], uLineA: 0.55, uAlpha: 1, uTime: t });
      const heap = [sx, H * (small ? 0.76 : 0.88) + dy * 1.18, L * 0.95, L * 0.34];
      const ha = ramp(grind, 0.25, 0.9);
      if (ha > 0) { const hw = heap[2], hh = hw * 1480 / 2252 * mix(0.25, 1, ramp(grind, 0.2, 1)); img(T.powder, sx, heap[1] - hh / 2 + hw * 0.02, hw, hh, { uAlpha: ha }); }
      const rot = [ny * 0.12, nx * 0.16, 0.05 * Math.sin(t * 0.35)];
      if (grind < 0.999) { sprite(P.stone, sx, sy + Math.sin(t * 0.7) * 4, L, L, { uRot: rot, uTex: T.lapis, uGrind: grind, uAlpha: 1, uLight: [0.5 + nx, 0.5 - ny] }); obj('stone', sx, sy, L, L, rot); }
      if (grind > 0) {
        P.dust.use().all({ uTex: T.lapis, uRect: [sx, sy, L, L], uHeap: heap, uView: gl.view, uGrind: grind, uDpr: gl.dpr, uAlpha: 1 - ramp(grind, 0.97, 1) });
        g.bindVertexArray(this.dust.vao); g.drawArrays(g.POINTS, 0, this.dust.n);
      }
    };

    // ---------------- II. Dug: the cave by torchlight, hands blown on as you go
    const cave = (dy: number) => {
      this.hands(S);
      const bh = H * 1.2, [cw, ch] = cover(T.cave.w, T.cave.h, W, bh), cr = [(1 - W / cw) / 2, (1 - bh / ch) / 2, W / cw, bh / ch];
      const cy = H / 2 + dy * 0.85;
      const tx = s.has ? s.px : W * (0.56 + 0.1 * Math.sin(t * 0.3)), ty = s.has ? s.py : H * (0.5 + 0.06 * Math.sin(t * 0.5));
      if (this.sprayTex) sprite(P.cave, W / 2, cy, W, bh, { uTex: T.cave, uSpray: this.sprayTex, uTorch: [tx, ty], uTime: t, uAlpha: 1, uLit: 1, uCrop: cr });
      obj('cave', W / 2, cy, W, bh);
    };

    // ---------------- III. Harvested: cochineal, the crimson, the heap of murex
    const harvest = (dy: number) => {
      full(T.paper, { uTint: [0.97, 0.93, 0.86, 0] }, 1.12, 0, dy * 0.8);
      // the crimson spreads by area at an even pace: the radius grows like the square root of the scroll
      const crush = Math.pow(clamp((S - 10.9) / 1.5), 0.8);
      const wt = this.words.carmine, ww = W * 0.96, wh = ww * wt.h / wt.w;
      sprite(P.word, W / 2, H * (small ? 0.3 : 0.44) + dy * 1.04, ww, wh, { uTex: wt, uFill: clamp(crush * 1.8), uLine: [0.18, 0.12, 0.1], uFillC: [0.62, 0.04, 0.14], uLineA: 0.45, uAlpha: 1, uTime: t });
      const C = small ? W * 0.9 : Math.min(H * 0.8, W * 0.52), cx = (small ? W * 0.5 : W * 0.64) + nx * 10, cy = (small ? H * 0.6 : H * 0.52) + dy * 1.15 + ny * 8, rz = Math.sin(t * 0.5) * 0.015;
      if (crush < 1) { sprite(P.img, cx, cy, C * 2816 / 2880, C, { uRot: [0, 0, rz], uTex: T.cactus, uCrop: [0, 0, 1, 1], uAlpha: 1, uBias: 0, uVig: 0, uFeather: 0, uTint: [1, 1, 1, 0], uGlow: 0 }); obj('cactus', cx, cy, C * 2816 / 2880, C, [0, 0, rz]); }
      if (crush > 0) gl.draw(P.bloom, { uO: [cx + (SMEAR[0] - 0.5) * C, cy + (SMEAR[1] - 0.5) * C], uP: crush, uC: CRIMSON, uSeed: 11.3 });
      const hp = clamp((S - 12.35) / 1.65), ga = ramp(crush, 0.85, 1);
      if (ga > 0) {
        flat(CRIMSON.map((v, i) => mix(v, TYRIAN[i], ramp(hp, 0.1, 0.9))), ga, 0.22);
        const hx = small ? W * 0.5 : W * 0.63, hb = H + dy, hw = small ? W * 1.1 : W * 0.66, hh = small ? H * 0.3 : H * 0.44;
        if (hp > 0) {
          P.shell.use().all({ uTex: T.murex, uHeap: [hx, hb, hw, hh], uView: gl.view, uP: hp, uSize: small ? 36 : 34, uAlpha: 1, uTint: [1.18, 0.98, 0.86] });
          g.bindVertexArray(this.shells.vao); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.shells.n);
        }
        const va = ramp(S, 13.5, 14.1);
        if (va > 0) { const vh = H * (small ? 0.2 : 0.26), vy = hb - hh - vh * 0.55 - (1 - va) * H * 0.55; img(T.vial, hx, vy, vh * 1014 / 2018, vh, { uAlpha: ramp(S, 13.5, 13.7) }); obj('vial', hx, vy, vh * 1014 / 2018, vh); }
      }
    };

    // ---------------- IV. Fired: the furnace and the crucible
    const fire = (dy: number) => {
      const heat = ramp(S, 15.3, 16.6), cool = ramp(S, 16.7, 17.2), dim = ramp(S, 18.0, 18.35);
      full(T.furnace, { uTint: [mix(0.7, 0.35, dim), mix(0.66, 0.33, dim), mix(0.62, 0.32, dim), 0], uVig: 0.5, uGlow: 0.25 + heat * (1 - cool * 0.6) * 0.9, uGlowAt: [0.883, 0.452, 0.14] }, 1.1 - 0.05 * clamp((S - 14.4) / 4), nx * -16, ny * -8 + dy * 0.78);
      const C = small ? W * 0.62 : H * 0.5, cx = (small ? W * 0.5 : W * 0.6) + nx * 10, cy = (small ? H * 0.6 : H * 0.56) + ny * 6 + dy * 1.15;
      sprite(P.crucible, cx, cy, C * 1954 / 2046, C, { uRaw: T['crucible-raw'], uBlue: T['crucible-blue'], uHeat: heat * (1 - cool), uCool: cool, uTime: t, uAlpha: mix(1, 0.35, dim) });
      obj('crucible', cx, cy, C * 1954 / 2046, C);
    };

    // ---------------- V: paper for the wheel
    const paper = (dy: number) => full(T.paper, { uTint: [0.99, 0.96, 0.9, 0] }, 1.1, 0, dy * 0.85);

    // ---------------- VI: back to the table. The painting, sorted into heaps of powder, flies back together.
    const back = (dy: number) => {
      const f = heroFrame(W, H), P2 = clamp((S - RETURN.at) / RETURN.len), done = ramp(S, RETURN.at + RETURN.len - 0.25, RETURN.at + RETURN.len + 0.15);
      flat(hex('#15100c'), 1, 0.16, [W / 2, f.cy + dy, Math.max(W, H) * 0.55, 0.16 + 0.3 * done]);
      // the frame closes round the picture as the last grains land
      if (done > 0) sprite(P.paint, f.cx, f.cy + dy + (1 - done) * 14, f.fw * mix(1.04, 1, done), f.fh * mix(1.04, 1, done), {
        uTex: T.hero, uBorder: [f.bd / f.fw, f.bd / f.fh], uSize: [f.fw, f.fh], uSel: 0, uMap: 0, uScan: 1, uTime: t, uAlpha: done, uInner: 0, uBias: 0, uPig: PIGS[0], uLight: [0.25 + nx * 0.3, 0.7 - ny * 0.3],
      });
      // the chalk ground of the oak panel, which shows where the hand parts the grains
      if (done > 0) img(T.paper, f.cx, f.cy + dy, f.pw, f.ph, { uTint: [0.86, 0.78, 0.64, 0.1], uAlpha: done });
      const G = this.grains;
      if (G) {
        const hl = heapLayout(W, H, G.counts).map((h) => [h[0], h[1] + dy * 1.12, h[2], h[3]]).flat();
        P.grains.use().all({
          uTex: T.hero, uHeaps: hl, uPic: [f.cx, f.cy + dy, f.pw, f.ph], uP: P2, uView: gl.view, uDpr: gl.dpr, uSize: Math.max(2, (f.pw / G.cols) * 1.45), uAlpha: 1,
          uMouse: [s.px, s.py], uMouseOn: s.has ? 1 : 0, uTime: t,
        });
        g.bindVertexArray(G.vao); g.drawArrays(g.POINTS, 0, G.n);
      }
      obj('back', f.cx, f.cy + dy, f.pw, f.ph);
      const ja = ramp(S, RETURN.at + RETURN.len - 0.1, RETURN.at + RETURN.len + 0.5);
      if (ja > 0) {
        const jw = small ? W * 1.7 : W * 1.12, jh = jw * (1629 / 3835);
        img(T.jars, W / 2 + nx * -46, H + jh * (small ? 0.3 : 0.31) + (1 - ja) * H * 0.25 + ny * -10, jw, jh, { uBias: small ? 2.8 : 3.9, uTint: [0.36, 0.31, 0.28, 0.1], uAlpha: ja });
      }
    };

    const plates = [hero, ground, cave, harvest, fire, paper, back];
    let i = 0; for (let k = 0; k < SHEETS.length; k++) if (S >= SHEETS[k]) i = k;
    const p = S - SHEETS[i];
    if (i > 0 && p < 1) {
      // the old plate drifts up and darkens; the new sheet is swept up over it
      plates[i - 1](-p * H * PARALLAX);
      flat([0, 0, 0], p * 0.55, 0);
      const top = sheetTop(p, H), seed = i * 3.7;
      g.enable(g.STENCIL_TEST); g.stencilFunc(g.ALWAYS, 1, 0xff); g.stencilOp(g.KEEP, g.KEEP, g.REPLACE); g.colorMask(false, false, false, false);
      gl.draw(P.edge, { uTop: top, uSeed: seed });
      g.colorMask(true, true, true, true); g.stencilFunc(g.EQUAL, 1, 0xff); g.stencilOp(g.KEEP, g.KEEP, g.KEEP);
      plates[i]((1 - p) * H);
      g.disable(g.STENCIL_TEST);
      gl.draw(P.rim, { uTop: top, uSeed: seed, uAlpha: 1 - ramp(p, 0.9, 1) });
    } else plates[i](0);

    gl.draw(P.grain, { uTime: t, uAmt: S > 19.9 && S < 21.5 ? 0.025 : 0.04 });
  }
}

/** The big word: an outline that fills from the bottom, like pigment rising in a jar. */
const WORD = NOISE + `
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uFill, uAlpha, uLineA, uTime; uniform vec3 uLine, uFillC;
void main() {
  vec4 t = texture(uTex, vUv);
  float edge = uFill * 1.12 - 0.06 - vUv.y - (fbm(vec2(vUv.x * 14.0, uTime * 0.4)) - 0.5) * 0.1;
  float f = smoothstep(0.0, 0.02, edge);
  float a = mix(t.g * uLineA, t.r, f);
  vec3 c = mix(uLine * t.g * uLineA, uFillC * t.r * (0.9 + 0.2 * fbm(vUv * vec2(60.0, 12.0))), f);
  o = vec4(c, a) * uAlpha;
}`;
