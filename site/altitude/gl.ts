// A small WebGL2 stage: every element of the picture is a quad placed in CSS pixels.

export type Tex = { t: WebGLTexture; w: number; h: number };
type Val = number | number[] | Tex;
export type Uniforms = Record<string, Val>;

const VS = `#version 300 es
in vec2 a;
uniform vec2 uView;
uniform vec4 uRect;
uniform float uRot;
out vec2 vUv;
out vec2 vPx;
void main() {
  vec2 mid = uRect.xy + uRect.zw * .5;
  vec2 p = (a - .5) * uRect.zw;
  float c = cos(uRot), s = sin(uRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + mid;
  vUv = a;
  vPx = uRect.xy + a * uRect.zw;
  gl_Position = vec4(p / uView * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

export const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vPx;
out vec4 o;
uniform vec2 uView;
uniform vec4 uRect;
uniform float uDpr;
`;

export class Prog {
  loc = new Map<string, { l: WebGLUniformLocation; type: number }>();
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
  draws = 0;
  private cur: Prog | null = null;
  private aniso: { ext: EXT_texture_filter_anisotropic; max: number } | null = null;

  constructor(public canvas: HTMLCanvasElement, public maxDpr = 2) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);      // premultiplied everywhere
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) this.aniso = { ext, max: gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number };
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(this.maxDpr, window.devicePixelRatio || 1);
    this.W = w; this.H = h;
    const cw = Math.round(w * this.dpr), ch = Math.round(h * this.dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    this.gl.viewport(0, 0, cw, ch);
  }

  program(fs: string): Prog {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n'));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEAD + fs));
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link failed');
    return new Prog(p, gl);
  }

  /** `mip`: trilinear with mipmaps (pictures); otherwise plain linear (data). */
  tex(src: TexImageSource, w: number, h: number, mip = true): Tex {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, this.aniso.max));
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return { t, w, h };
  }

  begin(r: number, g: number, b: number) {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.draws = 0; this.cur = null;
  }

  /** Clip what follows to a rect in CSS pixels; pass nothing to stop clipping. */
  clip(x?: number, y?: number, w?: number, h?: number) {
    const gl = this.gl;
    if (x === undefined || y === undefined || w === undefined || h === undefined) { gl.disable(gl.SCISSOR_TEST); return; }
    const d = this.dpr;
    const x0 = Math.max(0, Math.round(x * d)), y0 = Math.max(0, Math.round((this.H - y - h) * d));
    const x1 = Math.min(this.canvas.width, Math.round((x + w) * d)), y1 = Math.min(this.canvas.height, Math.round((this.H - y) * d));
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
  }

  quad(p: Prog, x: number, y: number, w: number, h: number, u: Uniforms = {}, rot = 0) {
    const gl = this.gl;
    if (this.cur !== p) { gl.useProgram(p.p); this.cur = p; this.set(p, 'uView', [this.W, this.H]); this.set(p, 'uDpr', this.dpr); }
    this.set(p, 'uRect', [x, y, w, h]);
    this.set(p, 'uRot', rot);
    let unit = 0;
    for (const k in u) {
      const v = u[k];
      if (typeof v === 'object' && !Array.isArray(v)) {
        const e = p.loc.get(k);
        if (!e) continue;
        gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(e.l, unit++);
      } else this.set(p, k, v);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.draws++;
  }

  private set(p: Prog, k: string, v: number | number[]) {
    const e = p.loc.get(k);
    if (!e) return;
    const gl = this.gl;
    if (typeof v === 'number') gl.uniform1f(e.l, v);
    else if (v.length === 2) gl.uniform2fv(e.l, v);
    else if (v.length === 3) gl.uniform3fv(e.l, v);
    else gl.uniform4fv(e.l, v);
  }
}
