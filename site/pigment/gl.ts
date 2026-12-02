/** A small WebGL 2 layer: programs, textures, and sprites placed in CSS pixels with real perspective. */
export interface Tex { t: WebGLTexture; w: number; h: number }
type Val = number | number[] | Float32Array | Tex;

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';

/** A quad placed by its centre and size in CSS pixels, turned in 3D and seen through a lens. */
export const VS_SPRITE = `
layout(location=0) in vec2 aPos;
uniform vec4 uRect; uniform vec3 uRot; uniform float uZ; uniform vec2 uView;
out vec2 vUv; out vec2 vPx;
void main() {
  vUv = aPos;
  vec3 p = vec3((aPos - 0.5) * uRect.zw, 0.0);
  float cz = cos(uRot.z), sz = sin(uRot.z); p.xy = mat2(cz, sz, -sz, cz) * p.xy;
  float cy = cos(uRot.y), sy = sin(uRot.y); p.xz = mat2(cy, sy, -sy, cy) * p.xz;
  float cx = cos(uRot.x), sx = sin(uRot.x); p.yz = mat2(cx, sx, -sx, cx) * p.yz;
  p.z += uZ;
  float f = uView.y * 1.7, s = f / max(f - p.z, 1.0);
  vec2 px = uRect.xy + vec2(p.x, -p.y) * s;   // y of the picture points up, the page's down
  vPx = px;
  vec2 ndc = vec2(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0);
  gl_Position = vec4(ndc / s, 0.0, 1.0 / s);
}`;

export const VS_FULL = `
layout(location=0) in vec2 aPos;
uniform vec2 uView;
out vec2 vUv; out vec2 vPx;
void main() { vUv = aPos; vPx = vec2(aPos.x, 1.0 - aPos.y) * uView; gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0); }`;

export class Prog {
  private loc = new Map<string, WebGLUniformLocation | null>(); private units = new Map<string, number>();
  constructor(private g: WebGL2RenderingContext, public p: WebGLProgram) {}
  use() { this.g.useProgram(this.p); return this; }
  set(name: string, v: Val) {
    const g = this.g; let l = this.loc.get(name);
    if (l === undefined) { l = g.getUniformLocation(this.p, name); this.loc.set(name, l); }
    if (l === null) return this;
    if (typeof v === 'number') g.uniform1f(l, v);
    else if ('t' in v) {
      let u = this.units.get(name); if (u === undefined) { u = this.units.size; this.units.set(name, u); }
      g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, v.t); g.uniform1i(l, u);
    } else if (v.length === 2) g.uniform2fv(l, v); else if (v.length === 3) g.uniform3fv(l, v); else if (v.length % 4 === 0) g.uniform4fv(l, v); else g.uniform1fv(l, v);
    return this;
  }
  /** Uniforms that are numbers or vectors, all at once. */
  all(u: Record<string, Val>) { for (const k in u) this.set(k, u[k]); return this; }
}

export class GL {
  g: WebGL2RenderingContext; quad: WebGLVertexArrayObject; private aniso: EXT_texture_filter_anisotropic | null;
  view = [1, 1]; dpr = 1;
  constructor(public canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: false, stencil: true, premultipliedAlpha: true, powerPreference: 'high-performance' })!;
    const g = this.g; this.aniso = g.getExtension('EXT_texture_filter_anisotropic');
    this.quad = g.createVertexArray()!; g.bindVertexArray(this.quad);
    const b = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.bindVertexArray(null);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  program(fs: string, vs = VS_SPRITE) {
    const g = this.g, p = g.createProgram()!;
    for (const [type, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) {
      const s = g.createShader(type)!; g.shaderSource(s, HEAD + src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s), src);
      g.attachShader(p, s);
    }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) console.error(g.getProgramInfoLog(p));
    return new Prog(g, p);
  }
  /** Pictures go up premultiplied, so cut-outs blend without a fringe. */
  texture(src: TexImageSource & { width: number; height: number }, { mips = true, repeat = false, old = null as Tex | null } = {}): Tex {
    const g = this.g, t = old?.t ?? g.createTexture()!; g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src);
    const w = repeat ? g.REPEAT : g.CLAMP_TO_EDGE; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, w);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    if (mips) { g.generateMipmap(g.TEXTURE_2D); if (this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    return { t, w: src.width, h: src.height };
  }
  resize(w: number, h: number, dpr: number) {
    this.view = [w, h]; this.dpr = dpr; const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.g.viewport(0, 0, W, H);
  }
  /** One quad. Sprite programs take uRect (centre x, y, width, height in px), uRot and uZ. */
  draw(p: Prog, u: Record<string, Val> = {}) {
    const g = this.g; p.use().set('uView', this.view).set('uRot', [0, 0, 0]).set('uZ', 0).all(u);
    g.bindVertexArray(this.quad); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
}

/** Fit a w x h picture to cover a box; returns the drawn size. */
export const cover = (w: number, h: number, bw: number, bh: number) => { const s = Math.max(bw / w, bh / h); return [w * s, h * s]; };
export const contain = (w: number, h: number, bw: number, bh: number) => { const s = Math.min(bw / w, bh / h); return [w * s, h * s]; };
