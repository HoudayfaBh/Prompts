// Draws the place: footage with relief, the letters, the rocks in front of them, dust in the light.
import { Reel } from './film';
import { dustFS, dustVS, letterFS, quadVS, rockFS, sceneFS, spriteVS } from './glsl';
import { glyphs, setWord } from './glyphs';

type U = Record<string, WebGLUniformLocation | null>;
interface Prog { p: WebGLProgram; u: U }

const CELL_W = 736, CELL_H = 528, UNIT = 4.8, PADX = 24, PADY = 24;
const order = Object.keys(glyphs);

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const inOut = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** The day, in screens of scroll. Everything keys off these. */
export const DAY = { a0: 0.12, a1: 2.45, b0: 3.35, c1: 8.1, d0: 9.15, d1: 11.5, end: 12.1 };
const B_SHARE = 0.585; // how much of the run through the building is spent in clip B

export class Stage {
  reel: Reel;
  dawn = 0;         // 0 before first light, 1 day
  rise = 0;         // foreground rocks arriving
  p = 0;            // smoothed scroll, in screens
  pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  private gl: WebGL2RenderingContext;
  private prog: Record<string, Prog> = {};
  private vao!: WebGLVertexArrayObject; private dustVao!: WebGLVertexArrayObject;
  private poster!: WebGLTexture; private rockL!: WebGLTexture; private rockR!: WebGLTexture; private sky!: WebGLTexture; private atlas!: WebGLTexture; private wall!: WebGLTexture;
  private stills: (WebGLTexture | undefined)[] = [];
  private W = 1; private H = 1; private dpr = 1; private time = 0;
  private count = 260;
  private dead = false;

  constructor(private canvas: HTMLCanvasElement, private base: string, readonly tall: () => boolean) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; location.reload(); });
    const small = Math.min(innerWidth, innerHeight) < 600;
    this.reel = new Reel(gl, small ? 14 : 22);
    this.build();
    this.resize();
  }

  private compile(vs: string, fs: string): Prog {
    const { gl } = this, p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(t)!;
      gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 'd');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    const u: U = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }

  private build() {
    const { gl } = this;
    this.prog = { scene: this.compile(quadVS, sceneFS), rock: this.compile(spriteVS, rockFS), letter: this.compile(spriteVS, letterFS), dust: this.compile(dustVS, dustFS) };
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.dustVao = gl.createVertexArray()!; gl.bindVertexArray(this.dustVao);
    const d = new Float32Array(this.count * 4);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < d.length; i++) d[i] = rnd();
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
  }

  private texture(src: TexImageSource | null, mip = false, premul = false) {
    const { gl } = this, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 14, 11, 255]));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) gl.texParameteri(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    return t;
  }
  private async image(name: string) {
    const b = await (await fetch(this.base + name)).blob();
    return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  }

  async loadFirst() {
    const [poster, l, r] = await Promise.all(['poster.webp', 'rockL.webp', 'rockR.webp'].map((n) => this.image(n)));
    this.poster = this.texture(poster);
    this.rockL = this.texture(l, true); this.rockR = this.texture(r, true);
    this.sky = this.texture(null); this.wall = this.texture(null);
    this.cutLetters(); this.paintWall();
  }
  async loadRest() { this.sky = this.texture(await this.image('sky.webp')); }
  async loadStills() { for (let i = 1; i <= 4; i++) this.stills[i] = this.texture(await this.image(`k${i + 1}.webp`)); }

  private cutLetters() {
    const c = document.createElement('canvas');
    c.width = CELL_W * order.length; c.height = CELL_H;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff';
    order.forEach((k, i) => { x.setTransform(UNIT, 0, 0, UNIT, i * CELL_W + PADX, PADY); x.fill(new Path2D(glyphs[k].d)); });
    this.atlas = this.texture(c, true);
  }
  private paintWall() {
    const c = document.createElement('canvas');
    c.width = 4096; c.height = 1024;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
    ['Twelve metres of shade,', 'sixty steps of quiet.'].forEach((t, i) => {
      x.font = '400 430px "Ysabeau Variable"';
      const k = Math.min(1, 4040 / x.measureText(t).width);
      x.setTransform(k, 0, 0, 1, 28, i * 512 + 370); x.fillText(t, 0, 0);
    });
    x.setTransform(1, 0, 0, 1, 0, 0);
    this.wall = this.texture(c, true);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, w * h > 2.6e6 ? 1.25 : 2, 2560 / Math.max(w, 1));
    this.dpr = Math.max(1, this.dpr);
    this.canvas.width = this.W = Math.round(w * this.dpr);
    this.canvas.height = this.H = Math.round(h * this.dpr);
  }

  /** Which clip, and how far along it. */
  private where(): [number, number] {
    const { p } = this, D = DAY;
    if (p < D.b0) {
      const t = clamp((p - D.a0) / (D.a1 - D.a0));
      return [0, t * 0.35 + inOut(t) * 0.65];
    }
    if (p < D.c1) {
      const t = clamp((p - D.b0) / (D.c1 - D.b0)), e = t * 0.62 + inOut(t) * 0.38;
      return e < B_SHARE ? [1, e / B_SHARE] : [2, (e - B_SHARE) / (1 - B_SHARE)];
    }
    return p < D.d0 ? [2, 1] : [3, clamp((p - D.d0) / (D.d1 - D.d0))];
  }
  /** Where a narrow screen looks, per clip, as a fraction of picture width. */
  private focus(i: number, u: number): number {
    const k = [[0.5, 0.37], [0.37, 0.5], [0.5, 0.5], [0.5, 0.5]][i];
    return k[0] + (k[1] - k[0]) * smooth(0, 1, u);
  }

  frame(dt: number) {
    if (this.dead || !this.poster) return;
    const { gl, W, H, p } = this;
    this.time += dt;
    const P = this.pointer, f = 1 - Math.exp(-dt * 3.2);
    P.x += (P.tx - P.x) * f; P.y += (P.ty - P.y) * f;

    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    const [clip, u] = this.where();
    const pics = this.reel.show(clip, u);

    // Cover fit, with a little held back for the pointer to move through.
    const zoom = 0.955, sa = W / H, fa = 16 / 9;
    const cx = (sa > fa ? 1 : sa / fa) * zoom, cy = (sa > fa ? fa / sa : 1) * zoom;
    const fx = clamp(this.focus(clip, u), cx / 2 + 0.01, 1 - cx / 2 - 0.01);
    const cover: [number, number, number, number] = [cx, cy, fx, 0.5];

    const s = this.prog.scene; gl.useProgram(s.p); gl.bindVertexArray(this.vao);
    let a = this.poster, b = this.poster, mix = 0, strip = 1, deep = 0;
    if (pics) { a = pics.a; b = pics.b; mix = pics.mix; strip = 0.75; deep = 1; }
    else if (this.stills[1]) {
      const g = clip + u, i = Math.min(3, Math.floor(g)), t = this.stills;
      a = i ? t[i]! : this.poster; b = t[i + 1]!; mix = smooth(0.35, 0.65, g - i);
    }
    const bind = (n: number, tex: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, tex); };
    bind(0, a); bind(1, b); bind(2, this.sky); bind(3, this.wall);
    gl.uniform1i(s.u.A, 0); gl.uniform1i(s.u.B, 1); gl.uniform1i(s.u.sky, 2); gl.uniform1i(s.u.wall, 3);
    gl.uniform1f(s.u.mixAB, mix); gl.uniform1f(s.u.strip, strip); gl.uniform1f(s.u.hasDepth, deep); gl.uniform1f(s.u.moving, pics && a !== b && clip !== 3 ? 1 : 0);
    gl.uniform4f(s.u.cover, ...cover);
    gl.uniform2f(s.u.par, -P.x * 0.017, -P.y * 0.010);
    gl.uniform2f(s.u.res, W, H);
    gl.uniform1f(s.u.time, this.time % 600); gl.uniform1f(s.u.dawn, this.dawn);
    // A slow breath forward while the scroll rests between moves.
    const rest = smooth(DAY.a1 - 0.5, DAY.b0, p) * (1 - smooth(DAY.b0, DAY.b0 + 0.9, p)) + smooth(DAY.c1 - 0.3, DAY.d1, p);
    gl.uniform1f(s.u.push, rest);
    const inA = clip === 0;
    gl.uniform3f(s.u.water, inA ? 1 - smooth(0, 0.06, u) : 0, inA ? smooth(0.9, 1, u) : clip === 1 ? 1 - smooth(0, 0.16, u) : 0, 0);
    const night = clip === 3 ? smooth(0.48, 0.98, u) : 0;
    gl.uniform1f(s.u.night, night);
    gl.uniform1f(s.u.fire, clip === 3 ? 0.4 + 0.6 * smooth(0.2, 0.9, u) : clip === 2 ? smooth(0.97, 1, u) * 0.4 : 0);
    const run = p < DAY.b0 ? 0 : (p - DAY.b0) / (DAY.c1 - DAY.b0);
    const wallOn = clip === 1 ? smooth(0.80, 0.93, u) : clip === 2 ? 1 - smooth(0.28, 0.46, u) : 0;
    gl.uniform1f(s.u.wallOn, wallOn);
    gl.uniform1f(s.u.walk, (run - 0.50) * 15);
    gl.uniform1f(s.u.bright, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.words(cover, clip, u, night);
    this.rocks();
    this.dust(clip, u, night);
  }

  private sprite(pr: Prog, x: number, y: number, w: number, h: number, uv: [number, number, number, number]) {
    const { gl } = this;
    gl.uniform4f(pr.u.box, x, y, w, h); gl.uniform4f(pr.u.uvr, ...uv);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  private letter(pr: Prog, c: string, x: number, y: number, k: number) {
    const i = order.indexOf(c), n = order.length;
    this.sprite(pr, x - (PADX / UNIT) * k, y - (PADY / UNIT) * k, (CELL_W / UNIT) * k, (CELL_H / UNIT) * k, [i / n, 0, 1 / n, 1]);
  }
  private rows(word: string): string[] { return !this.tall() ? [word] : word === 'TERRA' ? ['TER', 'RA'] : ['AET', 'HER']; }

  private words(cover: [number, number, number, number], clip: number, u: number, night: number) {
    const { gl, W, H, p, pointer: P } = this, pr = this.prog.letter, tall = this.tall();
    gl.useProgram(pr.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sky);
    gl.uniform1i(pr.u.tex, 0); gl.uniform1i(pr.u.sky, 1);
    gl.uniform4f(pr.u.cover, ...cover); gl.uniform2f(pr.u.res, W, H);
    gl.uniform1f(pr.u.time, this.time % 600); gl.uniform1f(pr.u.dawn, this.dawn); gl.uniform1f(pr.u.night, night);

    if (p < 1.6) { // TERRA stands behind the rocks, then goes down behind them letter by letter
      gl.uniform1f(pr.u.useSky, 0); gl.uniform1f(pr.u.foot, 1);
      gl.uniform3f(pr.u.ink, 0.965, 0.922, 0.855); gl.uniform1f(pr.u.alpha, 1);
      const rows = this.rows('TERRA'), widest = Math.max(...rows.map((r) => setWord(r).width));
      const k = (W * (tall ? 0.955 : 0.985)) / widest, lead = k * 112;
      const bottom = H * (tall ? 0.80 : 0.885) - (1 - easeOut(this.rise)) * H * 0.03;
      rows.forEach((r, ri) => {
        let n = ri < rows.length - 1 ? 3 : 0; // in two rows the lower one has to leave first
        const word = setWord(r), x0 = tall ? W * 0.0225 : (W - word.width * k) / 2;
        const y0 = bottom - k * 100 - (rows.length - 1 - ri) * lead;
        for (const l of word.letters) {
          const t = clamp((p - 0.10 - n * (tall ? 0.12 : 0.095)) / 0.95), drop = t * t * (1.5 - 0.5 * t) * H * 1.02;
          const tuck = !tall ? (n === 4 ? -6 : 3) * k : 0; // its feet are in the rock, so the A can come closer
          this.letter(pr, l.c, x0 + l.x * k + tuck + P.x * -9 * this.dpr, y0 + drop + P.y * -5 * this.dpr, k);
          n++;
        }
      });
    }
    if (clip === 3 && u > 0.02) { // AETHER rises behind the ridge as the light goes
      gl.uniform1f(pr.u.useSky, 1); gl.uniform1f(pr.u.foot, 0);
      gl.uniform3f(pr.u.ink, 0.985, 0.90, 0.80); gl.uniform1f(pr.u.alpha, 0.94);
      const rows = this.rows('AETHER'), widest = Math.max(...rows.map((r) => setWord(r).width));
      const k = (W * (tall ? 0.93 : 0.862)) / widest, lead = k * 112, horizon = (0.57 - cover[3]) / cover[1] * H + H / 2;
      const top = H * (tall ? 0.15 : 0.15);
      let n = 0;
      rows.forEach((r, ri) => {
        const word = setWord(r), x0 = tall ? (W - word.width * k) / 2 : W * 0.043, y0 = top + ri * lead;
        for (const l of word.letters) {
          const t = easeOut(clamp((u - 0.04 - n * 0.055) / 0.62));
          this.letter(pr, l.c, x0 + l.x * k - P.x * 5 * this.dpr, y0 + (1 - t) * (horizon - y0 + H * 0.02) - P.y * 3 * this.dpr, k);
          n++;
        }
      });
    }
  }

  private rocks() {
    const { gl, W, H, p, pointer: P } = this, pr = this.prog.rock, tall = this.tall();
    const first = p < 1.9, second = p > 1.25 && p < 5.2;
    if (!first && !second) return;
    gl.useProgram(pr.p); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(pr.u.tex, 0);
    gl.uniform2f(pr.u.res, W, H); gl.uniform1f(pr.u.time, this.time % 600); gl.uniform1f(pr.u.dawn, this.dawn); gl.uniform1f(pr.u.alpha, 1);
    const mx = -P.x * 22 * this.dpr, my = -P.y * 12 * this.dpr;
    if (first) {
      const up = 1 - easeOut(this.rise), t = clamp(p / 1.75), go = t * t * (1.4 - 0.4 * t), grow = 1 + go * 0.85;
      // x, y, w, h of each rock at rest, in screens. Squashed a little so the two slopes cross low.
      const L = tall ? [-0.10, 0.615, 1.5, 0.50] : [-0.07, 0.455, 1.06, 0.66], R = tall ? [-0.45, 0.605, 1.5, 0.50] : [-0.06, 0.55, 1.08, 0.62];
      gl.uniform1f(pr.u.blur, go * 5); gl.uniform1f(pr.u.warm, 0.4);
      const place = (b: number[], tex: WebGLTexture, shade: number, side: number, near: number) => {
        const w = b[2] * W * grow, h = b[3] * H * grow;
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(pr.u.shade, shade);
        this.sprite(pr, b[0] * W - (w - b[2] * W) * 0.5 + side * go * W * 0.42 + mx * near, b[1] * H + up * H * 0.5 * near + my * near + go * H * 0.66 * near, w, h, [0, 0, 1, 1]);
      };
      place(R, this.rockR, 0.92, 1, 0.8); place(L, this.rockL, 1, -1, 1.2);
    }
    if (second) { // a near shoulder of rock slides in, out of focus, as the camera swings to the bank
      const i = easeOut(clamp((p - 1.25) / 1.5)), o = clamp((p - 3.3) / 1.6), oo = o * o;
      const w = Math.max(W * 0.74, H * 1.05) * (1 + oo * 0.7), h = w * 0.5625;
      gl.bindTexture(gl.TEXTURE_2D, this.rockL); gl.uniform1f(pr.u.blur, 1.7 + oo * 3); gl.uniform1f(pr.u.shade, 0.46); gl.uniform1f(pr.u.warm, 0);
      this.sprite(pr, -w * 0.12 - (1 - i) * W * 0.42 - oo * W * 0.75 + mx * 1.5, H - h * 0.80 + (1 - i) * H * 0.22 + oo * H * 0.35 + my * 1.4, w, h, [0, 0, 1, 1]);
    }
  }

  private dust(clip: number, u: number, night: number) {
    const { gl, pointer: P } = this, pr = this.prog.dust;
    gl.useProgram(pr.p); gl.bindVertexArray(this.dustVao); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1f(pr.u.time, this.time); gl.uniform1f(pr.u.run, this.p); gl.uniform2f(pr.u.par, -P.x * 0.02, -P.y * 0.012);
    gl.uniform2f(pr.u.res, this.W, this.H); gl.uniform1f(pr.u.dpr, this.dpr); gl.uniform1f(pr.u.dawn, this.dawn);
    const amt = clip === 2 ? 0.9 - 0.4 * u : clip === 3 ? 0.5 * (1 - night) : 0.75;
    gl.uniform1f(pr.u.amt, amt); gl.uniform3f(pr.u.tint, 1, 0.78, 0.55);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.bindVertexArray(null);
  }
}
