import { blurFS, brightFS, finishFS, moteFS, moteVS, quadVS, sceneFS } from './glsl';
import { scenes } from './scenes';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}solitude/`;
const RATIO = 16 / 9;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

interface Picture { still: WebGLTexture; film: WebGLTexture; video?: HTMLVideoElement; seen: number; mix: number; ready: boolean; asked: boolean }

export class Stage {
  /** Story position: 2 is scene 2, 2.5 is half way to scene 3. */
  s = 0;
  /** 0 is darkness, 1 is the first picture fully lit. */
  intro = 0;
  /** Extra closeness while sitting, 0 to 1. */
  dim = 1;
  lean = { x: 0, y: 0 };
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private gl: WebGL2RenderingContext;
  private prog: Record<'scene' | 'mote' | 'bright' | 'blur' | 'finish', { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }>;
  private pics: Picture[];
  private quad: WebGLVertexArrayObject;
  private motes: WebGLVertexArrayObject;
  private full!: Target; private h1!: Target; private h2!: Target; private w1!: Target; private w2!: Target;
  private w = 0; private h = 0; private px = 1;
  private streak = -4;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.prog = {
      scene: this.program(quadVS, sceneFS), mote: this.program(moteVS, moteFS),
      bright: this.program(quadVS, brightFS), blur: this.program(quadVS, blurFS), finish: this.program(quadVS, finishFS),
    };
    this.quad = this.attribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2, this.prog.scene.p, 'p');
    this.motes = this.attribute(Float32Array.from({ length: 230 }, (_, i) => i), 1, this.prog.mote.p, 'i');
    this.pics = scenes.map(() => ({ still: this.texture(), film: this.texture(), seen: -1, mix: 0, ready: false, asked: false }));
    this.resize();
  }

  /** Loads a picture's still, then its film. Safe to call often. */
  async load(i: number): Promise<void> {
    const pic = this.pics[i];
    if (!pic || pic.asked || scenes[i].dark) return;
    pic.asked = true;
    const img = new Image();
    img.src = `${base}${scenes[i].id}.webp`;
    await img.decode();
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, pic.still);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    pic.ready = true;
    if (this.calm) return;
    const v = document.createElement('video');
    v.muted = v.loop = v.playsInline = true;
    v.preload = 'auto';
    v.src = `${base}${scenes[i].id}.mp4`;
    pic.video = v;
  }

  ready(i: number) { return scenes[i].dark || this.pics[i].ready; }

  /** A point of a picture, as a fraction of the frame. */
  private place(i: number, p: [number, number]): [number, number] {
    const [x, y, w, h] = this.map(i);
    return [(p[0] - x) / w, (p[1] - y) / h];
  }

  /** The part of the picture the frame shows: x, y, width, height. */
  private map(i: number): [number, number, number, number] {
    const a = this.w / this.h, sc = scenes[i];
    const w = Math.min(1, a / RATIO), h = Math.min(1, RATIO / a);
    const f = (a < 1 && sc.tall) || sc.focus;
    return [clamp(f[0] - w / 2, 0, 1 - w), clamp((1 - h) * f[1], 0, 1 - h) - (sc.drop ?? 0), w, h];
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    let dpr = Math.min(devicePixelRatio || 1, 2);
    const most = 2560 * 1600;
    if (r.width * r.height * dpr * dpr > most) dpr = Math.sqrt(most / (r.width * r.height));
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (w === this.w && h === this.h) return;
    this.w = this.canvas.width = w; this.h = this.canvas.height = h; this.px = dpr * clamp(r.height / 900, .7, 1.4);
    const { gl } = this;
    for (const t of [this.full, this.h1, this.h2, this.w1, this.w2]) if (t) { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); }
    const at = (k: number) => this.target(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)));
    this.full = at(1); this.h1 = at(4); this.h2 = at(4); this.w1 = at(16); this.w2 = at(16);
  }

  draw(time: number, dt: number) {
    const { gl } = this;
    let a = clamp(Math.floor(this.s), 0, scenes.length - 1), b = Math.min(a + 1, scenes.length - 1);
    let t = smooth(clamp(this.s - a));
    let fromDark = false;
    if (this.intro < 1) { b = Math.round(this.s); a = b; t = this.intro; fromDark = true; }
    if (!fromDark && t > 0 && !this.ready(b)) t = 0;

    for (let i = 0; i < this.pics.length; i++) {
      const pic = this.pics[i], on = (i === a && t < 1) || (i === b && t > 0), v = pic.video;
      if (!v) continue;
      const near = on || Math.abs(this.s - i) < .9;
      if (near && v.paused) v.play().catch(() => {});
      else if (!near && !v.paused) { v.pause(); }
      if (on && v.readyState >= 2 && v.currentTime !== pic.seen) {
        gl.bindTexture(gl.TEXTURE_2D, pic.film);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
        pic.seen = v.currentTime;
      }
      if (pic.seen >= 0) pic.mix = Math.min(1, pic.mix + dt * 1.2);
    }

    const aspect = this.w / this.h, { scene, mote, bright, blur, finish } = this.prog;
    gl.disable(gl.BLEND);

    // the pictures
    this.use(scene.p, this.full);
    this.pic(scene.u, 'A', a, 0, fromDark); this.pic(scene.u, 'B', b, 2, false);
    gl.uniform1f(scene.u('t'), t); gl.uniform1f(scene.u('time'), time); gl.uniform1f(scene.u('aspect'), aspect);
    gl.uniform1f(scene.u('calm'), this.calm ? 1 : 0); gl.uniform2f(scene.u('lean'), this.lean.x, this.lean.y);
    this.streak += dt / 1.5; if (this.streak > 14) this.streak = 0;
    gl.uniform1f(scene.u('streak'), this.calm ? 0 : this.streak);
    this.tri();

    // what floats in front of them
    if (!this.calm) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(mote.p);
      const sa = scenes[a], sb = scenes[b], k = fromDark ? 0 : 1;
      gl.uniform1f(mote.u('time'), time); gl.uniform1f(mote.u('aspect'), aspect); gl.uniform1f(mote.u('px'), this.px); gl.uniform1f(mote.u('t'), t);
      gl.uniform1f(mote.u('fliesA'), sa.flies * k); gl.uniform1f(mote.u('fliesB'), sb.flies);
      gl.uniform1f(mote.u('sparksA'), sa.sparks * k); gl.uniform1f(mote.u('sparksB'), sb.sparks);
      gl.uniform1f(mote.u('flow'), Math.sin(t * Math.PI) ** 2 * (fromDark ? .6 : 1));
      gl.uniform2f(mote.u('fromA'), ...this.place(a, sa.light)); gl.uniform2f(mote.u('fromB'), ...this.place(b, sb.light));
      gl.bindVertexArray(this.motes); gl.drawArrays(gl.POINTS, 0, 230);
      gl.disable(gl.BLEND);
    }

    // halation
    this.use(bright.p, this.h1); this.bind(0, this.full.tex); gl.uniform2f(bright.u('texel'), 1 / this.w, 1 / this.h); this.tri();
    const soften = (x: Target, y: Target, spread: number) => {
      this.use(blur.p, y); this.bind(0, x.tex); gl.uniform2f(blur.u('dir'), spread / x.w, 0); this.tri();
      this.use(blur.p, x); this.bind(0, y.tex); gl.uniform2f(blur.u('dir'), 0, spread / x.h); this.tri();
    };
    soften(this.h1, this.h2, 1); soften(this.h1, this.h2, 2);
    this.use(blur.p, this.w1); this.bind(0, this.h1.tex); gl.uniform2f(blur.u('dir'), 0, 0); this.tri();
    soften(this.w1, this.w2, 1); soften(this.w1, this.w2, 2);

    this.use(finish.p, null); this.bind(0, this.full.tex); this.bind(1, this.h1.tex); this.bind(2, this.w1.tex);
    gl.uniform1i(finish.u('src'), 0); gl.uniform1i(finish.u('halo'), 1); gl.uniform1i(finish.u('wide'), 2);
    gl.uniform1f(finish.u('time'), this.calm ? 0 : time); gl.uniform1f(finish.u('aspect'), aspect); gl.uniform2f(finish.u('res'), this.w, this.h);
    gl.uniform1f(finish.u('swell'), Math.sin(t * Math.PI) * (this.calm ? 0 : .7)); gl.uniform1f(finish.u('dim'), this.dim);
    gl.uniform1f(finish.u('glow'), scenes[a].glow * (1 - t) + scenes[b].glow * t);
    this.tri();
  }

  private pic(u: (n: string) => WebGLUniformLocation | null, k: 'A' | 'B', i: number, unit: number, dark: boolean) {
    const { gl } = this, sc = scenes[i], p = this.pics[i];
    this.bind(unit, p.still); this.bind(unit + 1, p.film);
    gl.uniform1i(u(`still${k}`), unit); gl.uniform1i(u(`film${k}`), unit + 1);
    gl.uniform4f(u(`${k}.map`), ...this.map(i)); gl.uniform2f(u(`${k}.light`), ...sc.light);
    gl.uniform1f(u(`${k}.horizon`), sc.horizon); gl.uniform1f(u(`${k}.stars`), sc.stars);
    gl.uniform1f(u(`${k}.dark`), dark || sc.dark || !p.ready ? 1 : 0); gl.uniform1f(u(`${k}.film`), p.mix); gl.uniform1f(u(`${k}.quiet`), sc.quiet ?? 0); gl.uniform1f(u(`${k}.wind`), sc.wind ?? 9); gl.uniform1f(u(`${k}.water`), sc.water ?? 9);
  }

  private use(p: WebGLProgram, t: Target | null) {
    const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.w, t ? t.h : this.h); gl.useProgram(p);
  }
  private tri() { this.gl.bindVertexArray(this.quad); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
  private bind(unit: number, tex: WebGLTexture) { this.gl.activeTexture(this.gl.TEXTURE0 + unit); this.gl.bindTexture(this.gl.TEXTURE_2D, tex); this.gl.activeTexture(this.gl.TEXTURE0); }

  private texture() {
    const { gl } = this, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  private target(w: number, h: number): Target {
    const { gl } = this, tex = this.texture(), fb = gl.createFramebuffer()!;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }
  private attribute(data: Float32Array, size: number, p: WebGLProgram, name: string) {
    const { gl } = this, vao = gl.createVertexArray()!, loc = gl.getAttribLocation(p, name);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data as BufferSource, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return vao;
  }
  private program(vs: string, fs: string) {
    const { gl } = this, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    const cache = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n: string) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)!; } };
  }
}

interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
