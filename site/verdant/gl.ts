/** The little WebGL 2 this site needs. */
export type U = number | number[] | Float32Array | Tex;
export interface Tex { t: WebGLTexture; w: number; h: number }
export interface Target extends Tex { f: WebGLFramebuffer }
export class GL {
  gl: WebGL2RenderingContext; private quad: WebGLVertexArrayObject; private aniso: EXT_texture_filter_anisotropic | null; half: boolean;
  constructor(public canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })!;
    this.half = !!this.gl.getExtension('EXT_color_buffer_float') || !!this.gl.getExtension('EXT_color_buffer_half_float');
    this.aniso = this.gl.getExtension('EXT_texture_filter_anisotropic'); this.quad = this.gl.createVertexArray()!;
  }
  program(fs: string, vs = VS) {
    const g = this.gl, p = g.createProgram()!;
    for (const [type, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) {
      const s = g.createShader(type)!; g.shaderSource(s, `#version 300 es\nprecision highp float;precision highp int;\n${src}`); g.compileShader(s); g.attachShader(p, s);
    }
    g.linkProgram(p); return new Prog(g, p);
  }
  /** One-channel pictures take a quarter of the memory. */
  texture(src: TexImageSource & { width: number; height: number }, { mono = true, repeat = true, mips = true, flip = true, old = null as Tex | null } = {}): Tex {
    const g = this.gl, t = old?.t ?? g.createTexture()!; g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, flip); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !mono);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.texImage2D(g.TEXTURE_2D, 0, mono ? g.R8 : g.RGBA8, mono ? g.RED : g.RGBA, g.UNSIGNED_BYTE, src); this.sampling(repeat, mips);
    return { t, w: src.width, h: src.height };
  }
  bytes(w: number, h: number, d: Uint8Array, { repeat = true, mips = true, rgba = false } = {}): Tex {
    const g = this.gl, t = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.texImage2D(g.TEXTURE_2D, 0, rgba ? g.RGBA8 : g.R8, w, h, 0, rgba ? g.RGBA : g.RED, g.UNSIGNED_BYTE, d); this.sampling(repeat, mips); return { t, w, h };
  }
  private sampling(repeat: boolean, mips: boolean) {
    const g = this.gl, w = repeat ? g.REPEAT : g.CLAMP_TO_EDGE; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, w);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    if (mips) { g.generateMipmap(g.TEXTURE_2D); if (this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  }
  target(w: number, h: number, hdr = true): Target {
    const g = this.gl, t = g.createTexture()!, f = g.createFramebuffer()!; w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    g.bindTexture(g.TEXTURE_2D, t); hdr && this.half ? g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null) : g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    this.sampling(false, false); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f, w, h };
  }
  free(t?: Target) { if (t) { this.gl.deleteTexture(t.t); this.gl.deleteFramebuffer(t.f); } }
  into(t: Target | null, w = this.canvas.width, h = this.canvas.height) { const g = this.gl; g.bindFramebuffer(g.FRAMEBUFFER, t?.f ?? null); g.viewport(0, 0, t ? w === this.canvas.width ? t.w : w : w, t ? h === this.canvas.height ? t.h : h : h); }
  full(p: Prog, u: Record<string, U>) { const g = this.gl; p.use(u); g.bindVertexArray(this.quad); g.drawArrays(g.TRIANGLES, 0, 3); }
}
const VS = 'out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}';
export class Prog {
  private loc = new Map<string, WebGLUniformLocation | null>(); private ok = false;
  constructor(private g: WebGL2RenderingContext, public p: WebGLProgram) {}
  check() { const g = this.g; if (!g.getProgramParameter(this.p, g.LINK_STATUS)) throw new Error([g.getProgramInfoLog(this.p), ...g.getAttachedShaders(this.p)!.map((s) => g.getShaderInfoLog(s))].join('\n')); this.ok = true; }
  use(u: Record<string, U>) {
    const g = this.g; if (!this.ok) this.check(); g.useProgram(this.p); let unit = 0;
    for (const k in u) {
      let l = this.loc.get(k); if (l === undefined) this.loc.set(k, l = g.getUniformLocation(this.p, k)); if (!l) continue; const v = u[k];
      if (typeof v === 'number') g.uniform1f(l, v); else if (v instanceof Float32Array) g.uniform4fv(l, v); else if (Array.isArray(v)) v.length === 2 ? g.uniform2fv(l, v) : v.length === 3 ? g.uniform3fv(l, v) : v.length === 4 ? g.uniform4fv(l, v) : g.uniform1fv(l, v);
      else { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, v.t); g.uniform1i(l, unit++); }
    }
  }
}
