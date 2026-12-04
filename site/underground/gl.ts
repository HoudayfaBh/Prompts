// A small immediate-mode WebGL2 stage: every picture on the page is a quad drawn in CSS pixels.

export type Tex = { t: WebGLTexture; w: number; h: number };
export type Rect = [number, number, number, number];
type Val = number | number[] | Tex;
export type Uniforms = Record<string, Val>;

const VS = `#version 300 es
in vec2 a;
uniform vec2 uView;
uniform vec4 uRect;
uniform float uRot;
uniform vec2 uSkew;
uniform vec3 uPiv;      // turn about this point (xy, on) instead of the rect's own centre
out vec2 vUv;
out vec2 vPx;
void main() {
  vec2 mid = uRect.xy + uRect.zw * .5;
  vec2 piv = mix(mid, uPiv.xy, uPiv.z);
  vec2 p = (a - .5) * uRect.zw;
  p += vec2(uSkew.x * p.y, uSkew.y * p.x) + mid - piv;
  float c = cos(uRot), s = sin(uRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + piv;
  vUv = a;
  vPx = p;
  gl_Position = vec4(p / uView * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

export const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vPx;
out vec4 o;
uniform vec2 uView;
uniform vec4 uRect;
uniform float uTime;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uYellow;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// The drawings are black ink, white paper and one flat yellow. Split a texel into those plates
// and print it again in the brand's own inks.
float yellowOf(vec3 c) { return clamp((min(c.r, c.g) - c.b) / max(max(c.r, c.g), 1e-3) * 1.8, 0., 1.); }
float inkOf(vec3 c) { return 1. - smoothstep(.07, .84, max(c.r, max(c.g, c.b))); }
vec3 reink(vec3 c, float yel) { return mix(mix(uPaper, uYellow, yellowOf(c) * yel), uInk, inkOf(c)); }
`;

export class Prog {
  loc = new Map<string, { l: WebGLUniformLocation; type: number }>();
  defaults: Uniforms = {};
  constructor(public p: WebGLProgram, gl: WebGL2RenderingContext) {
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i)!;
      const l = gl.getUniformLocation(p, info.name);
      if (l) this.loc.set(info.name.replace(/\[0\]$/, ''), { l, type: info.type });
    }
  }
}

export class Stage {
  gl: WebGL2RenderingContext;
  W = 1; H = 1; dpr = 1;
  globals: Uniforms = {};
  private flat: Prog;
  draws = 0;

  constructor(public canvas: HTMLCanvasElement, public maxDpr = 2) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, stencil: true, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.flat = this.prog(`uniform vec4 uColor; void main() { o = vec4(uColor.rgb * uColor.a, uColor.a); }`);
  }

  resize(W: number, H: number) {
    this.W = W; this.H = H;
    this.dpr = Math.min(devicePixelRatio || 1, this.maxDpr);
    const w = Math.round(W * this.dpr), h = Math.round(H * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
    this.globals.uView = [W, H];
  }

  prog(body: string, defaults: Uniforms = {}) {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${gl.getShaderInfoLog(s)}\n${src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n')}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEAD + body));
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link failed');
    const prog = new Prog(p, gl);
    prog.defaults = { uRot: 0, uSkew: [0, 0], uPiv: [0, 0, 0], ...defaults };
    return prog;
  }

  tex(src: TexImageSource, o: { repeat?: boolean; mip?: boolean } = {}): Tex {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const mip = o.mip !== false;
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    const ani = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    const s = src as { width: number; height: number };
    return { t, w: s.width, h: s.height };
  }

  /** Replace the pixels of a texture made from a canvas. */
  update(tex: Tex, src: TexImageSource) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  begin(r: number, g: number, b: number) {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST);
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.draws = 0;
  }

  draw(p: Prog, rect: Rect, u: Uniforms = {}) {
    const gl = this.gl;
    gl.useProgram(p.p);
    let unit = 0;
    const set = (name: string, v: Val) => {
      const e = p.loc.get(name);
      if (!e) return;
      if (typeof v === 'number') {
        if (e.type === gl.INT || e.type === gl.BOOL) gl.uniform1i(e.l, v); else gl.uniform1f(e.l, v);
      } else if (Array.isArray(v)) {
        if (v.length === 2) gl.uniform2fv(e.l, v);
        else if (v.length === 3) gl.uniform3fv(e.l, v);
        else gl.uniform4fv(e.l, v);
      } else {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v.t);
        gl.uniform1i(e.l, unit++);
      }
    };
    for (const k in this.globals) set(k, this.globals[k]);
    for (const k in p.defaults) if (!(k in u)) set(k, p.defaults[k]);
    for (const k in u) set(k, u[k]);
    set('uRect', rect);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.draws++;
  }

  fill(rect: Rect, color: number[], rot = 0, piv: number[] = [0, 0, 0]) { this.draw(this.flat, rect, { uColor: color, uRot: rot, uPiv: piv }); }

  /** Keep drawing inside an axis-aligned box (CSS px), or everywhere. */
  scissor(r: Rect | null) {
    const gl = this.gl;
    if (!r) { gl.disable(gl.SCISSOR_TEST); return; }
    const d = this.dpr;
    const y0 = Math.max(0, r[1]), y1 = Math.min(this.H, r[1] + r[3]);
    const x0 = Math.max(0, r[0]), x1 = Math.min(this.W, r[0] + r[2]);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.round(x0 * d), Math.round((this.H - y1) * d), Math.max(0, Math.round((x1 - x0) * d)), Math.max(0, Math.round((y1 - y0) * d)));
  }

  /** Keep drawing inside a turned or sheared panel. */
  clip(rect: Rect, rot = 0, skew: number[] = [0, 0], piv: number[] = [0, 0, 0]) {
    const gl = this.gl;
    gl.enable(gl.STENCIL_TEST);
    gl.stencilMask(0xff);
    gl.clearStencil(0);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.colorMask(false, false, false, false);
    gl.stencilFunc(gl.ALWAYS, 1, 0xff);
    gl.stencilOp(gl.REPLACE, gl.REPLACE, gl.REPLACE);
    this.draw(this.flat, rect, { uColor: [0, 0, 0, 1], uRot: rot, uSkew: skew, uPiv: piv });
    gl.colorMask(true, true, true, true);
    gl.stencilFunc(gl.EQUAL, 1, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  }

  unclip() { this.gl.disable(this.gl.STENCIL_TEST); }
}
