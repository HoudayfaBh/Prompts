import * as G from './glsl';

export type Tex = { t: WebGLTexture; w: number; h: number };
type U = number | number[] | Float32Array;
type Prog = { p: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> };

export type Sprite = {
  x: number; y: number; w: number; h: number;
  rot?: number; alpha?: number; tint?: number[]; add?: number[];
  uv?: number[]; water?: number[]; glint?: number; clip?: number[]; round?: number; blur?: number;
};

/** One canvas. Everything is drawn into a scene target in CSS pixels, then printed to the screen by the post pass. */
export class Stage {
  gl: WebGL2RenderingContext;
  W = 1; H = 1; dpr = 1;
  tex: Record<string, Tex> = {};
  private vao: WebGLVertexArrayObject;
  private progs: Record<string, Prog> = {};
  private rVao: WebGLVertexArrayObject;
  private rBuf: WebGLBuffer;
  private rProg: Prog;
  private fbo: WebGLFramebuffer;
  private target: WebGLTexture;
  private hfbo: WebGLFramebuffer;
  private half: WebGLTexture;
  private tw = 0; private th = 0;
  private aniso: number;
  private anisoExt: EXT_texture_filter_anisotropic | null;

  constructor(public canvas: HTMLCanvasElement, public maxDpr: number) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
    this.aniso = this.anisoExt ? Math.min(8, gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const mk = (vs: string, fs: string) => this.program(vs, fs);
    this.progs = {
      sprite: mk(G.quadVS, G.spriteFS), print: mk(G.quadVS, G.printFS), shafts: mk(G.fullVS, G.shaftsFS), steam: mk(G.fullVS, G.steamFS), rays: mk(G.fullVS, G.raysFS),
      snow: mk(G.fullVS, G.snowFS), poles: mk(G.fullVS, G.polesFS), mist: mk(G.fullVS, G.mistFS),
      tunnel: mk(G.fullVS, G.tunnelFS), veil: mk(G.fullVS, G.veilFS), copy: mk(G.fullVS, G.copyFS), blind: mk(G.fullVS, G.blindFS), post: mk(G.fullVS, G.postFS),
    };
    // ribbons: x, y, r, g, b, a per vertex
    this.rProg = this.program(G.ribbonVS, G.ribbonFS, true);
    this.rVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.rVao);
    this.rBuf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.rBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    gl.bindVertexArray(this.vao);
    this.fbo = gl.createFramebuffer()!;
    this.target = gl.createTexture()!;
    this.hfbo = gl.createFramebuffer()!;
    this.half = gl.createTexture()!;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.resize();
  }

  private program(vs: string, fs: string, colour = false): Prog {
    const { gl } = this;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 1} ${l}`).join('\n'));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aP'); if (colour) gl.bindAttribLocation(p, 1, 'aC'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    return { p, loc: new Map() };
  }

  resize() {
    const { gl } = this;
    this.dpr = Math.min(devicePixelRatio || 1, this.maxDpr);
    // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
    this.W = innerWidth; this.H = this.canvas.clientHeight;
    const w = Math.round(this.W * this.dpr), h = Math.round(this.H * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    if (w !== this.tw || h !== this.th) {
      this.tw = w; this.th = h;
      gl.bindTexture(gl.TEXTURE_2D, this.target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.target, 0);
      gl.bindTexture(gl.TEXTURE_2D, this.half);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, Math.ceil(w / 2), Math.ceil(h / 2), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.hfbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.half, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  async load(name: string, url: string, repeat = false) {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
    this.upload(name, bmp, repeat);
    bmp.close();
  }

  /** A canvas (or bitmap) as a texture. Canvases are premultiplied on the way in. */
  upload(name: string, src: ImageBitmap | HTMLCanvasElement, repeat = false) {
    const { gl } = this;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !(src instanceof ImageBitmap));
    const bmp = src;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.anisoExt) gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.aniso);
    this.tex[name] = { t, w: bmp.width, h: bmp.height };
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  private use(name: string, u: Record<string, U>) {
    const { gl } = this, pr = this.progs[name];
    gl.useProgram(pr.p);
    const all: Record<string, U> = { uRes: [this.W, this.H], ...u };
    for (const k in all) {
      let l = pr.loc.get(k);
      if (l === undefined) { l = gl.getUniformLocation(pr.p, k); pr.loc.set(k, l); }
      if (l === null) continue;
      const v = all[k];
      if (k === 'uTex') gl.uniform1i(l, v as number);
      else if (typeof v === 'number') gl.uniform1f(l, v);
      else if (v.length === 2) gl.uniform2fv(l, v);
      else if (v.length === 3) gl.uniform3fv(l, v);
      else gl.uniform4fv(l, v);
    }
  }

  begin() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.06, 0.07, 0.11, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  }

  sprite(name: string, s: Sprite, t = 0) {
    const tx = this.tex[name]; if (!tx || (s.alpha ?? 1) <= 0.001) return;
    const { gl } = this;
    this.use('sprite', {
      uRect: [s.x, s.y, s.w, s.h], uRot: s.rot ?? 0, uUV: s.uv ?? [0, 0, 1, 1], uAlpha: s.alpha ?? 1,
      uTint: s.tint ?? [1, 1, 1], uAdd: s.add ?? [0, 0, 0], uWater: s.water ?? [0, 0, 0, 0], uGlint: s.glint ?? 0,
      uClip: s.clip ?? [1, 0, 0, 0], uRound: s.round ?? 0, uBlur: s.blur ?? 0, uT: t, uTex: 0,
    });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** A picture printed in three inks, each plate with its own offset (see printFS). */
  print(name: string, s: Sprite & { o: number[]; o3: number[]; ink: number[]; paper: number[]; wipe?: number[]; bound?: boolean }) {
    const tx = this.tex[name]; if (!tx || (s.alpha ?? 1) <= 0.001) return;
    const { gl } = this;
    this.use('print', {
      uRect: [s.x, s.y, s.w, s.h], uRot: s.rot ?? 0, uUV: s.uv ?? [0, 0, 1, 1], uAlpha: s.alpha ?? 1, uO: s.o, uO3: s.o3, uInk: s.ink,
      uPaper: s.paper, uWipe: s.wipe ?? [0, 1, 0], uBound: s.bound ? 1 : 0, uClip: s.clip ?? [1, 0, 0, 0], uRound: s.round ?? 0, uBlur: s.blur ?? 0, uTex: 0,
    });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** A flat rectangle of colour (optionally clipped), from a one-pixel texture. */
  rect(x0: number, y0: number, x1: number, y1: number, col: number[], alpha = 1, clip?: number[], round = 0) {
    if (!this.tex.px) { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, 1, 1); this.upload('px', c); }
    this.sprite('px', { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, tint: col, alpha, clip, round });
  }

  pass(name: string, u: Record<string, U>) {
    this.use(name, u);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Triangles of paper: `v` holds x, y, r, g, b, a for each vertex. */
  ribbons(v: Float32Array, count: number) {
    if (!count) return;
    const { gl } = this;
    gl.useProgram(this.rProg.p);
    let l = this.rProg.loc.get('uRes'); if (l === undefined) { l = gl.getUniformLocation(this.rProg.p, 'uRes'); this.rProg.loc.set('uRes', l); }
    gl.uniform2f(l, this.W, this.H);
    gl.bindVertexArray(this.rVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rBuf);
    gl.bufferData(gl.ARRAY_BUFFER, v.subarray(0, count * 6), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.bindVertexArray(this.vao);
  }

  /** A soft pass (steam) drawn at half size, then laid over the scene. */
  soft(name: string, u: Record<string, U>) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hfbo);
    gl.viewport(0, 0, Math.ceil(this.canvas.width / 2), Math.ceil(this.canvas.height / 2));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.pass(name, u);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.use('copy', { uTex: 0 });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.half);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  end(u: Record<string, U>) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    this.use('post', { ...u, uTex: 0 });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.target);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
  }
}
