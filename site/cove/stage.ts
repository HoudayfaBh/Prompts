// The picture: one full-screen quad that shows a still, a film, or the hand-off between two of them.
// Everything that touches the image (crop, push-in blur, the patch of sun, grain) happens here,
// so stills and films share one look and never jump against each other.

const VERT = `#version 300 es
in vec2 p; out vec2 v;
void main(){ v = vec2(p.x, -p.y) * 0.5 + 0.5; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D A, B, M;
uniform float uMix;              // 0 = A, 1 = B
uniform vec4 uWinA, uWinB;       // centre.xy and size.xy of each picture's visible window, in image UV (y down)
uniform vec2 uFocA, uFocB;       // the point each picture rushes towards, in image UV
uniform float uBlur;             // strength of the rush: 0 = sharp, 0.4 = a strong push
uniform vec3 uHot;               // how much each part of the place (mask R, G, B) is picked out
uniform vec3 uLiftA, uLiftB;       // a film decodes a shade darker than the still it was made from; this gives it back
uniform float uTime, uGrain, uVeil, uFoot, uShade;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// the picture, smeared along the line to the point it is rushing towards
vec3 rush(sampler2D t, vec2 uv, vec2 foc, float j){
  vec3 s = vec3(0.);
  for (int i = 0; i < 14; i++) {
    float k = (float(i) + j) / 14.;
    s += texture(t, foc + (uv - foc) * (1. - uBlur * k)).rgb;
  }
  return s / 14.;
}

void main(){
  vec2 ua = uWinA.xy + (v - 0.5) * uWinA.zw;
  vec2 ub = uWinB.xy + (v - 0.5) * uWinB.zw;
  float j = hash(gl_FragCoord.xy + 7.);
  vec3 c;
  if (uBlur > 0.003) {
    c = uMix < 0.999 ? rush(A, ua, uFocA, j) + uLiftA : vec3(0.);
    if (uMix > 0.001) c = mix(c, rush(B, ub, uFocB, j) + uLiftB, uMix);
  } else {
    c = texture(A, ua).rgb + uLiftA;
    if (uMix > 0.001) c = mix(c, texture(B, ub).rgb + uLiftB, uMix);
  }

  float any = max(uHot.x, max(uHot.y, uHot.z));
  if (any > 0.001) {
    // one part of the place stays in the sun while a thin cloud crosses the rest
    float n = noise(ua * vec2(9., 5.) + uTime * 0.03) - 0.5;
    vec3 m = smoothstep(0.16, 0.78, textureLod(M, ua, 5.1).rgb + n * 0.2);
    float lit = clamp(dot(m, uHot), 0., 1.);
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 shade = mix(vec3(lum), c, 0.8) * vec3(0.68, 0.725, 0.79);
    vec3 sun = c * vec3(1.07, 1.045, 1.0);
    sun = mix(sun, sun * sun * (3. - 2. * sun), 0.16);
    c = mix(c, shade, max(0., any - lit) * uShade);
    c = mix(c, sun, lit);
  }

  c *= 1. - uVeil;
  // where words sit under the picture instead of on it, its foot runs out into their ground
  c = mix(c, vec3(0.059, 0.114, 0.125), uFoot * smoothstep(0.76, 1., v.y));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * uGrain;
  o = vec4(c, 1.);
}`;

export interface Plate { tex: WebGLTexture; w: number; h: number; lift?: [number, number, number] }

export interface Look {
  /** centre of the visible window in image UV */
  cx: number; cy: number;
  /** zoom: 1 = the picture exactly covers the screen */
  zoom: number;
}

export interface Win { cx: number; cy: number; w: number; h: number }

export class Stage {
  readonly gl: WebGL2RenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private blank: WebGLTexture;
  a: Plate | null = null;
  b: Plate | null = null;
  mask: Plate | null = null;
  mix = 0;
  blur = 0;
  hot: [number, number, number] = [0, 0, 0];
  /** how far the rest of the picture falls into shade while a part is picked out: 1 on the headland, less on a doorway */
  shade = 1;
  veil = 0;
  grain = 0.02;
  winA: Win = { cx: 0.5, cy: 0.5, w: 1, h: 1 };
  winB: Win = { cx: 0.5, cy: 0.5, w: 1, h: 1 };
  focA: [number, number] = [0.5, 0.5];
  focB: [number, number] = [0.5, 0.5];
  /** aspect of the pictures (all plates share it) */
  aspect = 16 / 9;
  width = 1;
  /** height of the canvas, and how much of it (from the top) the picture takes; the rest is the ground the words stand on */
  full = 1; fill = 1;
  get height() { return Math.max(1, this.full * this.fill); }

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['A', 'B', 'M', 'uMix', 'uWinA', 'uWinB', 'uFocA', 'uFocB', 'uBlur', 'uHot', 'uLiftA', 'uLiftB', 'uTime', 'uGrain', 'uVeil', 'uFoot', 'uShade']) this.u[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(this.u.A, 0); gl.uniform1i(this.u.B, 1); gl.uniform1i(this.u.M, 2);
    this.blank = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  }

  /** A texture for a still (or a mask). Mipmapped, so a small screen does not shimmer. */
  still(src: TexImageSource, w: number, h: number): Plate {
    const gl = this.gl, tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex, w, h };
  }

  /** A texture that film frames are copied into. */
  film(): Plate {
    const gl = this.gl, tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // measured in Chrome against the stills: the decoded films sit this far under them (red, green, blue, of 255)
    return { tex, w: 1920, h: 1080, lift: [1.6 / 255, 0.4 / 255, 1.7 / 255] };
  }

  frame(p: Plate, video: HTMLVideoElement) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
  }

  resize(cssW: number, cssH: number, dpr: number) {
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.width = cssW; this.full = cssH;
  }

  /** How far the picture can be panned sideways at zoom 1 (0 when the screen is as wide as the picture). */
  get slack() { return Math.max(0, 1 - this.width / this.height / this.aspect); }

  /** The window that covers the screen with the picture, centred on the look, never showing past an edge. */
  window(look: Look): Win {
    const va = this.width / this.height;
    let w = 1, h = 1;
    if (va > this.aspect) h = this.aspect / va; else w = va / this.aspect;
    const z = Math.max(1, look.zoom);
    w /= z; h /= z;
    return { cx: Math.min(1 - w / 2, Math.max(w / 2, look.cx)), cy: Math.min(1 - h / 2, Math.max(h / 2, look.cy)), w, h };
  }

  /** Where a point of picture A is on screen, in CSS pixels. */
  toScreen(x: number, y: number): [number, number] {
    const { cx, cy, w, h } = this.winA;
    return [((x - cx) / w + 0.5) * this.width, ((y - cy) / h + 0.5) * this.height];
  }

  /** Which point of picture A is under a screen position. */
  toPicture(px: number, py: number): [number, number] {
    const { cx, cy, w, h } = this.winA;
    return [cx + (px / this.width - 0.5) * w, cy + (py / this.height - 0.5) * h];
  }

  draw(time: number) {
    const gl = this.gl, u = this.u;
    const W = this.canvas.width, H = this.canvas.height, vh = Math.max(1, Math.round(H * this.fill));
    gl.viewport(0, H - vh, W, vh);
    if (vh < H) { gl.clearColor(0.059, 0.114, 0.125, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.uniform1f(u.uFoot, Math.min(1, (1 - this.fill) * 4));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.a?.tex ?? this.blank);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.b?.tex ?? this.blank);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.mask?.tex ?? this.blank);
    gl.activeTexture(gl.TEXTURE0);
    const a = this.winA, b = this.winB, lit = this.mask ? 1 : 0;
    gl.uniform1f(u.uMix, this.b ? this.mix : 0);
    gl.uniform4f(u.uWinA, a.cx, a.cy, a.w, a.h);
    gl.uniform4f(u.uWinB, b.cx, b.cy, b.w, b.h);
    gl.uniform2f(u.uFocA, this.focA[0], this.focA[1]);
    gl.uniform2f(u.uFocB, this.focB[0], this.focB[1]);
    gl.uniform1f(u.uBlur, this.blur);
    gl.uniform3fv(u.uLiftA, this.a?.lift ?? [0, 0, 0]);
    gl.uniform3fv(u.uLiftB, this.b?.lift ?? [0, 0, 0]);
    gl.uniform3f(u.uHot, this.hot[0] * lit, this.hot[1] * lit, this.hot[2] * lit);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uGrain, this.grain);
    gl.uniform1f(u.uVeil, this.veil);
    gl.uniform1f(u.uShade, this.shade);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
