// A very small WebGL2 compositor: every man, shadow and piece of clothing is one quad set in CSS
// pixels over a transparent canvas, so the page's own colours and type show behind them.

export type Tex = { tex: WebGLTexture; w: number; h: number };

const VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
uniform vec4 uRect;      // x, y, w, h in CSS pixels, y down
uniform vec2 uRes;
uniform float uRot;      // radians, about the centre of the rect
uniform vec4 uUv;        // u0, v0, u1, v1
out vec2 vUv;
void main() {
  vUv = mix(uUv.xy, uUv.zw, aPos);
  vec2 c = uRect.xy + uRect.zw * 0.5;
  vec2 p = (aPos - 0.5) * uRect.zw;
  float s = sin(uRot), k = cos(uRot);
  p = vec2(p.x * k - p.y * s, p.x * s + p.y * k) + c;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform int uMode;        // 0 man, 1 soft floor shadow, 2 piece, 3 the shadow a piece casts, 4 backdrop paper, 5 a stretch of thread
uniform float uAlpha;
uniform float uBlur;      // in mip levels
uniform float uDim;       // towards uPaper
uniform float uGhost;     // how far everything but the chosen piece dissolves into the backdrop
uniform vec4 uHot;        // which of the four pieces stays
uniform vec3 uPaper;
uniform vec3 uGhostTo;
uniform vec3 uTint;
uniform vec2 uTexel;
out vec4 o;

// A ring of taps at a coarser mip: a soft, even blur for the price of a few reads.
vec4 soft(vec2 uv) {
  if (uBlur < 0.02) return texture(uTex, uv, -0.35);
  float lod = max(uBlur - 0.7, 0.0);
  vec2 d = uTexel * (exp2(uBlur) - 1.0);
  vec4 c = texture(uTex, uv, lod) * 0.16;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982 + 0.3;
    float r = (i % 2 == 0) ? 1.0 : 0.55;
    c += texture(uTex, uv + d * r * vec2(cos(a), sin(a)), lod) * 0.105;
  }
  return c;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  if (uMode == 4) {
    // A roll of seamless paper: lit from the upper left, curving forward onto the floor, still coming down.
    vec2 p = vUv;
    vec2 px = p / uTexel;                       // position on the sheet in CSS pixels
    float wide = 1.0 / uTexel.x, tall = 1.0 / uTexel.y;
    float spot = 1.0 - length((p - vec2(0.42, 0.36)) * vec2(1.0, tall / wide * 0.62));
    vec3 col = uTint * (0.9 + 0.2 * smoothstep(-0.2, 1.0, spot));
    float sweep = smoothstep(0.80, 0.9, p.y);    // where the wall becomes the floor
    col *= 1.0 - 0.07 * sweep * (1.0 - sweep) * 4.0;
    col *= 1.0 + 0.05 * smoothstep(0.86, 1.0, p.y);
    float edge = min(px.x, wide - px.x);
    col *= 1.0 - 0.1 * uGhost * smoothstep(5.0, 0.0, edge);
    float lip = (uDim - p.y) * tall;             // distance to the edge still unrolling
    col *= 1.0 - 0.3 * smoothstep(26.0, 0.0, lip) * step(uDim, 0.999);
    col += (hash(floor(gl_FragCoord.xy)) - 0.5) * 0.022;
    o = vec4(col, 1.0) * uAlpha;
    return;
  }
  if (uMode == 5) {
    // a hair-thin line down the middle of a quad three pixels deep
    float a = clamp(1.05 - abs(vUv.y - 0.5) * 3.0, 0.0, 1.0) * uAlpha;
    o = vec4(uTint * a, a);
    return;
  }
  if (uMode == 1) {
    float d = length((vUv - 0.5) * 2.0);
    float a = smoothstep(1.0, 0.0, d);
    a = a * a * (3.0 - 2.0 * a) * a * uAlpha;
    o = vec4(uTint * a, a);
    return;
  }
  vec2 inside = step(vec2(0.0), vUv) * step(vUv, vec2(1.0));
  vec4 c = soft(clamp(vUv, 0.0, 1.0)) * inside.x * inside.y;
  if (uMode == 3) {
    float a = c.a * uAlpha;
    o = vec4(uTint * a, a);
    return;
  }
  vec3 rgb = c.rgb / max(c.a, 1e-4);
  if (uMode == 0) {
    vec3 m = texture(uMask, vUv).rgb;
    float w = min(m.r, min(m.g, m.b));
    // the mask is drawn softer than the cloth's edge: take its upper half, or a rim of what is behind the piece stays lit
    float keep = smoothstep(0.42, 0.82, dot(vec4(m.r - w, m.g - w, m.b - w, w), uHot));
    float fade = uGhost * (1.0 - keep);
    float l = dot(rgb, vec3(0.299, 0.587, 0.114));
    vec3 ghost = uGhostTo + (l - 0.42) * 0.2;
    rgb = mix(rgb, ghost, fade);
  }
  rgb = mix(rgb, uPaper, uDim);
  o = vec4(rgb * c.a, c.a) * uAlpha;
}`;

export type Quad = {
  x: number; y: number; w: number; h: number;
  tex?: Tex; mask?: Tex;
  mode?: 0 | 1 | 2 | 3 | 4 | 5;
  alpha?: number; blur?: number; dim?: number; ghost?: number;
  hot?: [number, number, number, number];
  rot?: number;
  tint?: [number, number, number];
  ghostTo?: [number, number, number];
  uv?: [number, number, number, number];
  texel?: [number, number];
};

export class Stage {
  readonly gl: WebGL2RenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private white: Tex;
  private last: WebGLTexture | null = null;
  private lastMask: WebGLTexture | null = null;
  w = 1; h = 1; dpr = 1;
  paper: [number, number, number] = [0.93, 0.91, 0.86];

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    gl.useProgram(p);
    for (const n of ['uRect', 'uRes', 'uRot', 'uUv', 'uTex', 'uMask', 'uMode', 'uAlpha', 'uBlur', 'uDim', 'uGhost', 'uHot', 'uPaper', 'uGhostTo', 'uTint', 'uTexel']) this.u[n] = gl.getUniformLocation(p, n);
    gl.uniform1i(this.u.uTex, 0);
    gl.uniform1i(this.u.uMask, 1);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.white = { tex: t, w: 1, h: 1 };
  }

  /** Size the drawing buffer; returns true when it changed. */
  resize(w: number, h: number, dpr: number) {
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    this.w = w; this.h = h; this.dpr = dpr;
    if (this.canvas.width === bw && this.canvas.height === bh) return false;
    this.canvas.width = bw;
    this.canvas.height = bh;
    return true;
  }

  /** A picture as a texture. Colour is stored multiplied by its alpha, so soft edges never fringe. */
  texture(img: TexImageSource & { width: number; height: number }, mips: boolean | 'later' = true, premultiply = true): Tex {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.last = null;
    const t = { tex, w: img.width, h: img.height };
    if (mips === true) this.mips(t);
    return t;
  }

  /** Build the smaller copies of a texture (a big picture does this a frame after its upload). */
  mips(t: Tex) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    this.last = null;
  }

  free(t: Tex) { this.gl.deleteTexture(t.tex); this.last = this.lastMask = null; }

  begin() {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.u.uRes, this.w, this.h);
    gl.uniform3fv(this.u.uPaper, this.paper);
  }

  /** Limit drawing to a rectangle given in CSS pixels (null: the whole canvas). */
  clip(r: { x: number; y: number; w: number; h: number } | null) {
    const gl = this.gl;
    if (!r) { gl.disable(gl.SCISSOR_TEST); return; }
    gl.enable(gl.SCISSOR_TEST);
    const d = this.dpr;
    gl.scissor(Math.round(r.x * d), Math.round((this.h - r.y - r.h) * d), Math.max(0, Math.round(r.w * d)), Math.max(0, Math.round(r.h * d)));
  }

  draw(q: Quad) {
    const alpha = q.alpha ?? 1;
    if (alpha <= 0.002) return;
    const gl = this.gl, u = this.u;
    const tex = q.tex ?? this.white;
    if (this.last !== tex.tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex.tex);
      this.last = tex.tex;
    }
    const mask = (q.mask ?? this.white).tex;
    if (this.lastMask !== mask) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mask);
      this.lastMask = mask;
    }
    gl.uniform4f(u.uRect, q.x, q.y, q.w, q.h);
    gl.uniform1f(u.uRot, q.rot ?? 0);
    gl.uniform4fv(u.uUv, q.uv ?? [0, 0, 1, 1]);
    gl.uniform1i(u.uMode, q.mode ?? 2);
    gl.uniform1f(u.uAlpha, alpha);
    gl.uniform1f(u.uBlur, q.blur ?? 0);
    gl.uniform1f(u.uDim, q.dim ?? 0);
    gl.uniform1f(u.uGhost, q.ghost ?? 0);
    gl.uniform4fv(u.uHot, q.hot ?? [0, 0, 0, 0]);
    gl.uniform3fv(u.uGhostTo, q.ghostTo ?? this.paper);
    gl.uniform3fv(u.uTint, q.tint ?? [0, 0, 0]);
    if (q.texel) gl.uniform2f(u.uTexel, q.texel[0], q.texel[1]); else gl.uniform2f(u.uTexel, 1 / tex.w, 1 / tex.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Force the GPU to finish, for timing a frame. */
  sync() {
    const px = new Uint8Array(4);
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, px);
    return px;
  }
}
