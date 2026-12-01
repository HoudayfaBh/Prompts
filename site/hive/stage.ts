import { fs, vs } from './glsl';
import { scenes, type Rect } from './scenes';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}hive/`;
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);

/** Draws the pictures. Knows nothing about the page: main.ts sets the numbers below. */
export class Stage {
  /** the two sections on screen and the boundary between them, css px from the top */
  a = 0; b = 0; bound = 1e5;
  /** pinned progress, picture index and reveal for each section */
  prog = scenes.map(() => 0);
  shift = scenes.map(() => 0);
  pic = scenes.map(() => 0);
  reveal = scenes.map(() => 1);
  gap = 0;
  vel = 0; mouse = { x: -9999, y: 0, k: 0 };
  lean = { x: 0, y: 0 };
  u = 3; w = 1; h = 1; dpr = 1;
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly video: HTMLVideoElement;
  private gl: WebGL2RenderingContext;
  private prg: WebGLProgram;
  private loc = new Map<string, WebGLUniformLocation | null>();
  private tex = new Map<string, WebGLTexture>();
  private asked = new Map<string, Promise<void>>();
  private shownPic = scenes.map(() => ({ from: 0, to: 0, t: 1 }));
  private blank: WebGLTexture;
  private field: WebGLTexture;
  private frame = false;
  private last = 0; private time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    this.prg = gl.createProgram()!;
    gl.attachShader(this.prg, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(this.prg, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(this.prg, 0, 'p'); gl.linkProgram(this.prg);
    if (!gl.getProgramParameter(this.prg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.prg) ?? 'link');
    gl.useProgram(this.prg);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.blank = this.make(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.field = this.make();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
    ['tA', 'tA2', 'tB', 'tB2'].forEach((n, i) => gl.uniform1i(this.at(n), i));
    const v = this.video = document.createElement('video');
    v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    this.resize();
  }

  private at(n: string) { if (!this.loc.has(n)) this.loc.set(n, this.gl.getUniformLocation(this.prg, n)); return this.loc.get(n)!; }
  private make() {
    const { gl } = this, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  load(name: string): Promise<void> {
    let p = this.asked.get(name);
    if (!p) this.asked.set(name, p = (async () => {
      const img = new Image(); img.src = `${base}${name}.webp`; await img.decode();
      const { gl } = this, t = this.make();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      this.tex.set(name, t);
      if (name === 'hero' && !this.calm) this.film();
    })());
    return p;
  }

  private film() {
    const v = this.video, { gl } = this;
    v.src = `${base}hero.mp4`;
    const up = () => { this.frame = true; v.requestVideoFrameCallback?.(up); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(up); else v.ontimeupdate = () => { this.frame = true; };
    const film = this.make();
    this.upFilm = () => {
      gl.bindTexture(gl.TEXTURE_2D, film);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
      this.tex.set('hero', film);
    };
  }
  private upFilm: (() => void) | null = null;

  /** the trail map, one byte a cell */
  setField(w: number, h: number, data: Uint8Array) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.field);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
  }

  resize() {
    this.w = innerWidth; this.h = this.canvas.clientHeight || innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.u = Math.max(2, Math.min(5, Math.round(this.w / 480)));
    if (this.w < 820) this.u = 2;
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  rect(i: number): Rect {
    const s = scenes[i];
    const r = s.rect ? s.rect(this.w, this.h, this.prog[i]) : [0, 0, this.w, this.h] as Rect;
    const k = s.kind ? 0 : 1;
    return [r[0] + this.lean.x * 10 * k, r[1] + this.shift[i] + this.lean.y * 6 * k, r[2], r[3]];
  }
  /** a point of a section's picture in css px */
  place(i: number, u: number, v: number): [number, number] { const r = this.rect(i); return [r[0] + u * r[2], r[1] + v * r[3]]; }

  private slot(n: 'A' | 'B', i: number, unit: number) {
    const { gl } = this, s = scenes[i], at = (k: string) => this.at(`${n}.${k}`);
    const r = this.rect(i);
    gl.uniform4fv(at('rect'), r); gl.uniform4fv(at('rect2'), r);
    for (const k of ['paper', 'ink', 'hi', 'acc'] as const) gl.uniform3fv(at(k), hex(s[k]));
    gl.uniform3fv(at('lev'), s.lev ?? [0, 1, 1]);
    gl.uniform1f(at('neg'), s.neg ? 1 : 0); gl.uniform1f(at('dark2'), s.flat ? 1 : 0);
    gl.uniform1f(at('kind'), s.kind === 'field' ? 1 : s.kind === 'desk' ? 2 : 0);
    gl.uniform1f(at('cut'), s.cut ?? 0.13); gl.uniform1f(at('solid'), s.solid ?? 0.87);
    gl.uniform1f(at('edge'), s.edge ? 1 : 0); gl.uniform1f(at('tone'), s.tone ?? 0.3); gl.uniform1f(at('sat'), s.sat ? 1 : 0);
    gl.uniform1f(at('reveal'), this.reveal[i]); gl.uniform1f(at('gap'), s.id === 'bridge' ? this.gap : 0);
    const p = this.shownPic[i];
    gl.uniform1f(at('mixT'), p.from === p.to ? 0 : p.t);
    const sw = s.sway?.[p.from] ?? [];
    for (let k = 0; k < 4; k++) {
      const a = this.calm ? undefined : sw[k];
      gl.uniform4f(at(`wa[${k}]`), a?.at[0] ?? 0, a?.at[1] ?? 0, a?.r ?? 0, a?.ph ?? 0);
      gl.uniform4f(at(`wb[${k}]`), a?.by[0] ?? 0, a?.by[1] ?? 0, a?.speed ?? 0, 0);
    }
    const tex = (name?: string) => (s.kind === 'field' ? this.field : (name && this.tex.get(name)) || this.blank);
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex(s.img?.[p.from]));
    gl.activeTexture(gl.TEXTURE0 + unit + 1); gl.bindTexture(gl.TEXTURE_2D, tex(s.img?.[p.to]));
    gl.activeTexture(gl.TEXTURE0);
  }

  draw(now: number) {
    const { gl } = this;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.time += dt;
    for (const i of new Set([this.a, this.b])) {
      const p = this.shownPic[i], want = this.pic[i];
      if (p.from !== p.to) { p.t += dt / 0.75; if (p.t >= 1) { p.from = p.to; p.t = 1; } }
      if (p.from === p.to && want !== p.to) { p.to = want; p.t = 0; }
    }
    const near = [this.a, this.b].some((i) => scenes[i].sat);
    if (this.upFilm) {
      if (near && this.video.paused) void this.video.play().catch(() => {});
      if (!near && !this.video.paused) this.video.pause();
      if (this.frame && this.video.readyState >= 2) { this.upFilm(); this.frame = false; }
    }
    gl.uniform2f(this.at('uRes'), this.canvas.width, this.canvas.height);
    gl.uniform1f(this.at('uDpr'), this.dpr); gl.uniform1f(this.at('uU'), this.u);
    gl.uniform1f(this.at('uT'), this.calm ? 1 : this.time % 600); gl.uniform1f(this.at('uVel'), this.calm ? 0 : this.vel);
    gl.uniform1f(this.at('uBound'), this.bound); gl.uniform1f(this.at('uBand'), this.h * (0.04 + 0.46 * Math.min(1, Math.max(0, (this.h - this.bound) / (this.h * 0.4)))));
    gl.uniform3f(this.at('uMouse'), this.mouse.x, this.mouse.y, this.calm ? 0 : this.mouse.k);
    this.slot('A', this.a, 0); this.slot('B', this.b, 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
