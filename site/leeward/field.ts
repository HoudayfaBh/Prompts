// One fixed WebGL2 canvas behind the page. Every contour surface on the page
// (hero low, the evening front, place strips, the wordmark) is a "view": an
// element whose rectangle is read each frame and painted from here.

export type Mode = 'field' | 'front' | 'card';

export interface View {
  el: HTMLElement;
  mode: Mode;
  lo: number;          // ramp range, 0..1
  hi: number;
  bands: number;
  seed: number;
  alpha: number;       // 0..1, eased by the caller
  energy: number;      // 0..1, eased by the caller
  intro: number;       // 0..1 growth
  storm: [number, number]; // storm cell, view-normalised
  ptr: [number, number];   // pointer in view css px (damped by the caller)
  ptrOn: number;       // 0..1
  speed: number;
  gap: number;         // 1 = wide dark gaps, 0 = hairlines
  clip?: HTMLElement;  // painted only inside this element's box (GL ignores CSS overflow)
}

const RAMP = ['#25246e', '#3140c4', '#3a7fe0', '#4fbfd6', '#a9e0cf', '#f0d69e', '#f39a5b', '#e5553f', '#c93b70'];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const MODES: Record<Mode, number> = { field: 0, front: 1, card: 2 };

const VERT = `#version 300 es
in vec2 aPos;
uniform vec4 uRect;   // css px: x, y, w, h
uniform vec2 uView;   // css px viewport
out vec2 vLocal;
void main() {
  vLocal = aPos * uRect.zw;
  vec2 p = uRect.xy + vLocal;
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vLocal;
out vec4 o;
uniform vec4 uRect;
uniform vec3 uRamp[9];
uniform float uGap, uMode, uLo, uHi, uBands, uSeed, uAlpha, uEnergy, uIntro, uTime, uPtrOn, uSpeed, uDpr;
uniform vec2 uStorm, uPtr;
const vec3 GROUND = vec3(0.051, 0.063, 0.078);

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return 0.62 * vnoise(p) + 0.27 * vnoise(p * 2.03 + 7.1) + 0.11 * vnoise(p * 4.1 - 3.7); }
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0) * 8.0;
  float i = floor(t);
  vec3 a = uRamp[int(i)], b = uRamp[int(min(i + 1.0, 8.0))];
  return mix(a, b, t - i);
}
vec2 swirl(vec2 p, vec2 c, float k, float r) {
  vec2 d = p - c; float a = k * exp(-dot(d, d) / (r * r));
  float s = sin(a), co = cos(a);
  return c + mat2(co, -s, s, co) * d;
}
// paints a banded value: returns premultiplied colour
vec4 bands(float f, float fw, bool openTop) {
  float n = uBands;
  float v = f * n;
  float w = max(fw * n, 1e-4);
  float edge = abs(fract(v + 0.5) - 0.5) / w;          // distance to nearest band edge, in px-ish
  float line = 1.0 - smoothstep(0.35 + 0.75 * uGap, 1.1 + uGap, edge); // a dark gap between bands
  float idx = floor(v);
  float a = 1.0;
  if (openTop) a = clamp(v / w + 0.5, 0.0, 1.0);       // soft 1px cut where the value crosses zero
  float t = mix(uLo, uHi, clamp(idx / max(n - 1.0, 1.0), 0.0, 1.0));
  vec3 c = ramp(t);
  float s = fract(v);
  c *= 0.84 + 0.24 * s;                                 // each band lightens toward its upper edge
  float g = h21(floor(gl_FragCoord.xy) + uSeed * 17.0) - 0.5;
  c += g * 0.11;
  c = mix(c, GROUND, line * mix(0.45, 0.92, uGap));
  return vec4(c * a, a);
}

void main() {
  vec2 L = vLocal;                         // css px in the view
  float W = uRect.z, H = uRect.w;
  vec2 p = L / H;                          // height-normalised
  float t = uTime * uSpeed;
  vec4 col = vec4(0.0);
  int mode = int(uMode + 0.5);

  if (mode == 0) {                         // hero: a weather chart. Hairline isobars around a calm eye (the question)
    float A = W / H;
    vec2 c = vec2(A * 0.5, 0.5);
    vec2 q = swirl(p, c, 0.35 + 1.2 * uEnergy, 0.75);
    float k = smoothstep(0.6, 1.2, A);
    float e = length((p - c) / vec2(A * mix(0.46, 0.34, k), mix(0.42, 0.35, k)));
    float n = fbm(q * 1.7 + vec2(t * 0.03, -t * 0.018) + uSeed);
    float n2 = fbm(q * 4.2 - vec2(t * 0.02, 0.0) + uSeed * 2.0);
    float f = (e - 1.0) * 0.95 + (n - 0.5) * (0.2 + 0.45 * smoothstep(0.9, 1.7, e)) + (n2 - 0.5) * 0.05;
    f -= (1.0 - uIntro) * 1.4;                          // isobars arrive from the corners inward
    float v = f * uBands;
    float w = max(fwidth(v), 1e-4);
    float d = abs(fract(v + 0.5) - 0.5) / w;
    float idx = floor(v + 0.5);
    float major = 1.0 - step(0.5, abs(mod(idx, 3.0)));  // every third isobar is a little stronger
    float line = (1.0 - smoothstep(0.35, 1.25, d)) * mix(0.13, 0.3, major) * smoothstep(-0.01, 0.06, f);
    vec3 lc = vec3(0.9, 0.93, 0.92);
    col = vec4(lc * line, line);
  } else if (mode == 1) {                  // evening: one rain band sweeps a calm map (uStorm.x = time, .y = pin x)
    float A = W / H;
    vec2 pp = uPtr / H;
    vec2 q = swirl(p, pp, -0.8 * uPtrOn, 0.14);
    float n = fbm(q * 1.6 + vec2(t * 0.02, t * 0.025) + uSeed);
    float n2 = fbm(q * 3.4 + vec2(-t * 0.03, 0.0) + uSeed * 1.7);
    float fx = mix(-0.45, A * uStorm.y, uStorm.x);     // the core reaches the pin (uStorm.y) at the last moment
    float x = q.x - fx + (q.y - 0.56) * 0.42 + (n - 0.5) * 0.34;
    float core = exp(-x * x / (0.16 * 0.16)) * (0.85 + 0.3 * (n2 - 0.5));
    float trail = exp(-max(-x, 0.0) * 2.2) * smoothstep(0.12, -0.2, x) * 0.25; // a little left behind it (continuous: a step here draws a dotted seam)
    float nb = fbm(q * 2.6 + vec2(t * 0.015, -t * 0.02) + uSeed * 0.3);   // the calm map's own islands
    float f = 0.03 + nb * 0.4 + (n2 - 0.5) * 0.06 + core * 0.52 + trail;
    float dp = length((p - pp) * H);
    f -= uPtrOn * 0.12 * exp(-dp * dp / (110.0 * 110.0));
    f = f > 0.8 ? 0.8 + 0.19 * tanh((f - 0.8) / 0.19) : max(f, 0.004 + 0.02 * nb);
    col = bands(f, fwidth(f), false);
    col.rgb *= 0.9;
  } else {                                 // card / wordmark: a whole pressure map in a few tones
    vec2 c0 = vec2(W / H * 0.72, 0.78);
    vec2 q = swirl(p, c0, 0.9 + 1.4 * uEnergy, 0.45);
    vec2 pp = uPtr / H;
    float n = fbm(q * 1.25 + vec2(t * 0.03, t * 0.017) + uSeed);
    float f = 0.12 + p.y * 0.42 + (n - 0.5) * 0.8 - length(p - c0) * 0.25;
    float dp = length((p - pp) * H);
    f -= uPtrOn * 0.22 * exp(-dp * dp / (120.0 * 120.0));
    f = 0.5 + 0.49 * tanh((f - 0.5) * 1.7);            // soft limits: never flat, so no false gap
    col = bands(f, fwidth(f), false);
    col.rgb *= 0.88;
  }
  o = col * uAlpha;
}`;

export class Field {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext | null;
  views: View[] = [];
  private u: Record<string, WebGLUniformLocation | null> = {};
  private dpr = 1;
  private w = 0;
  private h = 0;

  constructor(canvas: HTMLCanvasElement, private scale: number) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!this.gl) return;
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRect', 'uView', 'uGap', 'uMode', 'uLo', 'uHi', 'uBands', 'uSeed', 'uAlpha', 'uEnergy', 'uIntro', 'uTime', 'uPtrOn', 'uSpeed', 'uDpr', 'uStorm', 'uPtr']) this.u[n] = gl.getUniformLocation(p, n);
    gl.uniform3fv(gl.getUniformLocation(p, 'uRamp'), new Float32Array(RAMP.flatMap(hex)));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.resize();
  }

  add(el: HTMLElement, mode: Mode, o: Partial<View> = {}): View {
    const v: View = { el, mode, lo: 0, hi: 1, bands: 9, seed: Math.random() * 10, alpha: 1, energy: 0, intro: 1, storm: [-1, 0.5], ptr: [-999, -999], ptrOn: 0, speed: 1, gap: 1, ...o };
    this.views.push(v);
    return v;
  }

  resize() {
    if (!this.gl) return;
    this.dpr = Math.min(devicePixelRatio || 1, 2) * this.scale;
    this.w = innerWidth; this.h = innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  render(time: number) {
    const gl = this.gl;
    if (!gl) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.u.uView, this.w, this.h);
    gl.uniform1f(this.u.uTime, time);
    gl.uniform1f(this.u.uDpr, this.dpr);
    for (const v of this.views) {
      if (v.alpha < 0.002) continue;
      const r = v.el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > this.h || r.width < 1 || r.height < 1) continue;
      if (v.clip) {
        const c = v.clip.getBoundingClientRect();
        const x0 = Math.max(r.left, c.left), x1 = Math.min(r.right, c.right);
        const y0 = Math.max(r.top, c.top), y1 = Math.min(r.bottom, c.bottom);
        if (x1 - x0 < 1 || y1 - y0 < 1) continue;
        gl.enable(gl.SCISSOR_TEST);
        const d = this.dpr;
        gl.scissor(Math.floor(x0 * d), Math.floor((this.h - y1) * d), Math.ceil((x1 - x0) * d), Math.ceil((y1 - y0) * d));
      } else gl.disable(gl.SCISSOR_TEST);
      gl.uniform4f(this.u.uRect, r.left, r.top, r.width, r.height);
      gl.uniform1f(this.u.uMode, MODES[v.mode]);
      gl.uniform1f(this.u.uGap, v.gap);
      gl.uniform1f(this.u.uLo, v.lo);
      gl.uniform1f(this.u.uHi, v.hi);
      gl.uniform1f(this.u.uBands, v.bands);
      gl.uniform1f(this.u.uSeed, v.seed);
      gl.uniform1f(this.u.uAlpha, v.alpha);
      gl.uniform1f(this.u.uEnergy, v.energy);
      gl.uniform1f(this.u.uIntro, v.intro);
      gl.uniform1f(this.u.uPtrOn, v.ptrOn);
      gl.uniform1f(this.u.uSpeed, v.speed);
      gl.uniform2f(this.u.uStorm, v.storm[0], v.storm[1]);
      gl.uniform2f(this.u.uPtr, v.ptr[0], v.ptr[1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
}
