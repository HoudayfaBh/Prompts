// A small WebGL2 stage for a world made of flat sheets: every element is a parallelogram
// placed in metres (origin + two edges), drawn far to near with no depth buffer.

export type Tex = { t: WebGLTexture; w: number; h: number };
type Val = number | number[] | Float32Array | Tex;
export type Uniforms = Record<string, Val>;
export type V3 = [number, number, number];

const VS = `#version 300 es
in vec2 a;
uniform mat4 uVP;
uniform vec3 uO, uU, uV;
out vec2 vUv;
out vec3 vW;
void main() {
  vUv = a;
  vW = uO + a.x * uU + a.y * uV;
  gl_Position = uVP * vec4(vW, 1.);
}`;

export const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vW;
out vec4 o;
uniform vec3 uCam;
uniform vec3 uHaze;
uniform float uThick;      // how far the air lets you see, as 1 / distance
uniform float uTime;
uniform vec3 uTop;
uniform float uHorizon;    // where the far end of the floor sits on screen, 0 bottom .. 1 top
uniform float uViewH;
float haze(vec3 p) { float d = length(p - uCam) * uThick; return 1. - exp(-d * d); }
// the colour of the air behind this pixel: what anything far away fades into
vec3 air() { return mix(uHaze, uTop, pow(smoothstep(uHorizon - .02, 1.05, gl_FragCoord.y / uViewH), .85)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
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

/** The camera: where it stands, where it looks, and how to carry a point between the world and the screen. */
export class Camera {
  pos: V3 = [0, 1.6, 0];
  pitch = 0;
  fov = (32 * Math.PI) / 180;
  aspect = 1.6;
  vp = new Float32Array(16);
  private f: V3 = [0, 0, 1];
  private u: V3 = [0, 1, 0];
  private t = 1;

  update() {
    const sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
    const f: V3 = [0, sp, cp], r: V3 = [1, 0, 0], u: V3 = [0, cp, -sp];
    const t = Math.tan(this.fov / 2), a = this.aspect, C = this.pos;
    const near = 0.25, far = 400, A = (far + near) / (far - near), B = (-2 * far * near) / (far - near);
    const dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const m = this.vp;
    // column-major: clip = M * [P, 1]
    m[0] = r[0] / (t * a); m[4] = r[1] / (t * a); m[8] = r[2] / (t * a); m[12] = -dot(C, r) / (t * a);
    m[1] = u[0] / t; m[5] = u[1] / t; m[9] = u[2] / t; m[13] = -dot(C, u) / t;
    m[2] = A * f[0]; m[6] = A * f[1]; m[10] = A * f[2]; m[14] = -A * dot(C, f) + B;
    m[3] = f[0]; m[7] = f[1]; m[11] = f[2]; m[15] = -dot(C, f);
    this.f = f; this.u = u; this.t = t;
  }

  /** World point -> CSS pixels (and its depth along the view). */
  project(p: V3, W: number, H: number): [number, number, number] {
    const m = this.vp;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(x / w * 0.5 + 0.5) * W, (0.5 - y / w * 0.5) * H, w];
  }

  /** A sheet that exactly fills the view, D metres ahead: the backdrop. */
  backdrop(D: number): { O: V3; U: V3; V: V3 } {
    const hw = D * this.t * this.aspect, hh = D * this.t, f = this.f, u = this.u, C = this.pos;
    const mid: V3 = [C[0] + f[0] * D, C[1] + f[1] * D, C[2] + f[2] * D];
    return {
      O: [mid[0] - hw - u[0] * hh, mid[1] - u[1] * hh, mid[2] - u[2] * hh],
      U: [hw * 2, 0, 0],
      V: [u[0] * hh * 2, u[1] * hh * 2, u[2] * hh * 2],
    };
  }

  /** Half the height of the view, in metres, one metre ahead. */
  get half() { return Math.tan(this.fov / 2); }

  /** Where the ray through a screen point meets the upright plane z = Z. */
  onPlane(sx: number, sy: number, W: number, H: number, Z: number): [number, number] {
    const nx = (sx / W * 2 - 1) * this.t * this.aspect, ny = (1 - sy / H * 2) * this.t;
    const d: V3 = [nx + this.f[0] + ny * this.u[0], ny * this.u[1] + this.f[1], ny * this.u[2] + this.f[2]];
    const k = (Z - this.pos[2]) / d[2];
    return [this.pos[0] + d[0] * k, this.pos[1] + d[1] * k];
  }
}

export class Stage {
  gl: WebGL2RenderingContext;
  W = 1; H = 1; dpr = 1;
  private cur: Prog | null = null;
  private aniso: { ext: EXT_texture_filter_anisotropic; max: number } | null = null;
  shared: Uniforms = {};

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
    // sharp, but never more pixels than a laptop can fill sixty times a second
    this.dpr = Math.min(this.maxDpr, window.devicePixelRatio || 1, Math.max(1, Math.sqrt(5.2e6 / (w * h))));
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

  /** `mip`: trilinear with mipmaps; `wrap`: the picture repeats. */
  tex(src: TexImageSource, w: number, h: number, mip = true, wrap = false, aniso = 4): Tex {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const edge = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, this.aniso.max));
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return { t, w, h };
  }

  /** A 1x1 stand-in, so a draw never waits on a picture. */
  blank(r = 0, g = 0, b = 0, a = 0): Tex {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, a]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { t, w: 1, h: 1 };
  }

  begin(r: number, g: number, b: number) {
    const gl = this.gl;
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.cur = null;
  }

  /** One sheet: origin O and its two edges U, V in metres. */
  sheet(p: Prog, O: V3, U: V3, V: V3, u: Uniforms = {}) {
    const gl = this.gl;
    let unit = 0;
    const put = (set: Uniforms) => {
      for (const k in set) {
        const v = set[k], e = p.loc.get(k);
        if (!e) continue;
        if (typeof v === 'number') {
          if (e.type === gl.INT || e.type === gl.BOOL) gl.uniform1i(e.l, v); else gl.uniform1f(e.l, v);
        } else if (v instanceof Float32Array || Array.isArray(v)) {
          const n = v.length;
          if (e.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(e.l, false, v as Float32Array);
          else if (e.type === gl.FLOAT_VEC4) gl.uniform4fv(e.l, v);
          else if (e.type === gl.FLOAT_VEC3) gl.uniform3fv(e.l, v);
          else if (e.type === gl.FLOAT_VEC2) gl.uniform2fv(e.l, v);
          else if (n) gl.uniform1fv(e.l, v);
        } else {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, v.t);
          gl.uniform1i(e.l, unit++);
        }
      }
    };
    if (this.cur !== p) { gl.useProgram(p.p); this.cur = p; }
    put(this.shared);
    put({ uO: O, uU: U, uV: V });
    put(u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
