import type { V4 } from './util';

type Val = number | readonly number[] | Float32Array | WebGLTexture;
export interface Program { p: WebGLProgram; set(k: string, v: Val): void }
export interface Target { f: WebGLFramebuffer; t: WebGLTexture; w: number; h: number }

export class GL {
  g: WebGL2RenderingContext; private prog?: WebGLProgram; private vao: WebGLVertexArrayObject; readonly floats: boolean;
  private lineVao: WebGLVertexArrayObject; private lineBuf: WebGLBuffer;
  constructor(public canvas: HTMLCanvasElement) {
    const g = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!g) throw new Error('WebGL 2 is not available');
    this.g = g; this.floats = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'));
    g.getExtension('OES_texture_float_linear');
    this.vao = g.createVertexArray()!; g.bindVertexArray(this.vao);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.lineVao = g.createVertexArray()!; g.bindVertexArray(this.lineVao); this.lineBuf = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, this.lineBuf); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);
    g.bindVertexArray(this.vao); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  }
  program(vs: string, fs: string, attr = 'aP'): Program {
    const g = this.g, p = g.createProgram()!;
    for (const [type, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) {
      const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 1} ${l}`).join('\n'));
      g.attachShader(p, s);
    }
    g.bindAttribLocation(p, 0, attr); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? 'link');
    const us = new Map<string, { l: WebGLUniformLocation; t: number; unit: number }>(); let unit = 0;
    for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const a = g.getActiveUniform(p, i)!; us.set(a.name.replace('[0]', ''), { l: g.getUniformLocation(p, a.name)!, t: a.type, unit: a.type === g.SAMPLER_2D ? unit++ : 0 }); }
    return { p, set: (k, v) => {
      const u = us.get(k); if (!u) return;
      if (u.t === g.FLOAT) g.uniform1f(u.l, v as number); else if (u.t === g.FLOAT_VEC2) g.uniform2fv(u.l, v as number[]); else if (u.t === g.FLOAT_VEC3) g.uniform3fv(u.l, v as number[]); else if (u.t === g.FLOAT_VEC4) g.uniform4fv(u.l, v as number[]);
      else if (u.t === g.SAMPLER_2D) { g.activeTexture(g.TEXTURE0 + u.unit); g.bindTexture(g.TEXTURE_2D, v as WebGLTexture); g.uniform1i(u.l, u.unit); }
    } };
  }
  use(p: Program) { if (this.prog !== p.p) { this.g.useProgram(p.p); this.prog = p.p; } }
  quad() { this.g.bindVertexArray(this.vao); this.g.drawArrays(this.g.TRIANGLE_STRIP, 0, 4); }
  strip(data: Float32Array, n: number) { const g = this.g; g.bindVertexArray(this.lineVao); g.bindBuffer(g.ARRAY_BUFFER, this.lineBuf); g.bufferData(g.ARRAY_BUFFER, data.subarray(0, n * 4), g.DYNAMIC_DRAW); g.drawArrays(g.TRIANGLE_STRIP, 0, n); }
  private params(mip: boolean, wrap = false) { const g = this.g; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); const w = wrap ? g.REPEAT : g.CLAMP_TO_EDGE; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); }
  private fresh() { const t = this.g.createTexture()!; this.g.activeTexture(this.g.TEXTURE15); this.g.bindTexture(this.g.TEXTURE_2D, t); return t; }
  /** Ink and its time: two bytes a pixel. */
  image(src: TexImageSource, two = false, wrap = false) { const g = this.g, t = this.fresh(), f = two ? g.LUMINANCE_ALPHA : g.RGBA; g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, f, f, g.UNSIGNED_BYTE, src); g.generateMipmap(g.TEXTURE_2D); this.params(true, wrap); return t; }
  bytes(d: Uint8Array, w: number, h: number, t = this.fresh()) { const g = this.g; g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.LUMINANCE_ALPHA, w, h, 0, g.LUMINANCE_ALPHA, g.UNSIGNED_BYTE, d); g.generateMipmap(g.TEXTURE_2D); this.params(true); return t; }
  field(d: Float32Array, w: number, h: number, t = this.fresh()) { const g = this.g; g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.FLOAT, d); this.params(false); return t; }
  target(w: number, h: number, half = false): Target {
    const g = this.g, t = this.fresh(); g.texImage2D(g.TEXTURE_2D, 0, half ? g.RGBA16F : g.RGBA8, w, h, 0, g.RGBA, half ? g.HALF_FLOAT : g.UNSIGNED_BYTE, null); this.params(false);
    const f = g.createFramebuffer()!; g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); return { f, t, w, h };
  }
  drop(t?: Target) { if (t) { this.g.deleteFramebuffer(t.f); this.g.deleteTexture(t.t); } }
  to(t: Target | null) { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, t ? t.f : null); g.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height); }
}

/** Four corners in clip space from a rectangle in px: centre, size, turn. */
export function corners(W: number, H: number, x: number, y: number, w: number, h: number, rot = 0, pad = 0): Float32Array {
  const q = new Float32Array(16), c = Math.cos(rot), s = Math.sin(rot), k = 1 + 2 * pad;
  ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).forEach(([i, j], n) => { const a = (i * w * k) / 2, b = (j * h * k) / 2; q.set([((x + a * c - b * s) / W) * 2 - 1, 1 - ((y + a * s + b * c) / H) * 2, 0, 1], n * 4); });
  return q;
}
export const OFF: V4 = [0, 0, 0, 0];
