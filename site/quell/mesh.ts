// One fixed WebGL2 canvas paints every gradient panel on the page from its element's rect:
// a slow, grainy mesh of four colours over a base, with a faint dot grid; or, for the
// "talk" panels, soft vertical folds of one hue.

export type Palette = [string, string, string, string, string];
export const PALETTES: Record<string, Palette> = {
  //           base       blob 1     blob 2     blob 3     blob 4
  hero:  ['#4b56c4', '#ef9a6b', '#78bfc4', '#3540ad', '#e7c98f'],
  tide:  ['#4552c8', '#79c4cf', '#9a8fe2', '#2d3aa6', '#eea877'],
  ember: ['#df8a62', '#f1bd88', '#5b67cf', '#c46e5c', '#86bcc2'],
  sea:   ['#5f9fa6', '#a9d2cf', '#4c5cc4', '#7fb6b8', '#e7b48a'],
  dusk:  ['#5d5bc2', '#ec9470', '#3a45ac', '#8fc6c6', '#d7c49a'],
  lilac: ['#7f78d8', '#c9a7e4', '#4a4fbf', '#f0b48f', '#93c3d2'],
  apricot: ['#e3843f', '#f4b169', '#cf6d2e', '#f7c98e', '#d77a3a'],
  cobalt:  ['#2f45d6', '#6c84f2', '#2236b8', '#9db0ff', '#3550e6'],
};

export type View = {
  el: HTMLElement;
  pal: Palette;
  seed: number;
  radius: number;   // css px
  alpha: number;
  mode: number;     // 0 mesh, 1 folds
  glow: [number, number, number]; // x, y in view uv (y up, x in height units), strength
  energy: number;   // folds: how lively (speaking)
  cols?: Float32Array; // overrides pal, for blending between palettes
};

const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);

const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec4 uRect;
uniform float uRadius, uAlpha, uTime, uSeed, uDpr, uMode, uEnergy;
uniform vec3 uC[5];
uniform vec3 uGlow;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return v; }

void main(){
  vec2 lp = gl_FragCoord.xy - uRect.xy;
  vec2 uv = lp / uRect.zw;
  float A = uRect.z / uRect.w;
  vec2 p = vec2(uv.x * A, uv.y);
  float t = uTime;

  vec2 hs = uRect.zw * 0.5;
  vec2 q = abs(lp - hs) - hs + uRadius * uDpr;
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius * uDpr;
  float mask = clamp(0.5 - sd, 0.0, 1.0);
  if (mask <= 0.0) discard;

  vec3 col;
  if (uMode < 0.5) {
    // the mesh: a slow domain warp, then four soft blobs drifting over the base
    vec2 w = p + 0.3 * (vec2(fbm(p * 0.9 + vec2(t * 0.02, uSeed)), fbm(p * 0.9 + vec2(uSeed * 1.7, -t * 0.017) + 5.2)) - 0.5);
    col = uC[0];
    for (int i = 1; i < 5; i++) {
      float fi = float(i);
      float s = uSeed * 2.39 + fi * 1.93;
      vec2 c = vec2(A * (0.5 + 0.48 * sin(t * (0.04 + 0.011 * fi) + s)),
                    0.5 + 0.48 * cos(t * (0.034 + 0.009 * fi) + s * 1.31));
      float r = 0.36 + 0.14 * sin(s * 3.1) + 0.06 * A;
      vec2 d = (w - c) * vec2(0.7, 1.0);
      float k = exp(-dot(d, d) / (r * r));
      col = mix(col, uC[i], k * 0.9);
    }
    // the pointer warms the mesh where it rests
    vec2 gd = (p - uGlow.xy);
    col = mix(col, uC[1] * 1.04 + 0.03, exp(-dot(gd, gd) / 0.09) * uGlow.z * 0.45);
  } else {
    // folds: soft vertical bands of one hue, like light on a curtain
    float x = p.x * 3.2 + uSeed;
    float f = sin(x * 2.1 + t * (0.25 + 0.9 * uEnergy) + sin(x * 0.7 - t * 0.3) * 1.4);
    f += 0.5 * sin(x * 5.3 - t * (0.4 + 1.2 * uEnergy));
    f = f * 0.33 + 0.5;
    col = mix(uC[2], uC[0], smoothstep(0.0, 0.55, f));
    col = mix(col, uC[3], smoothstep(0.7, 1.05, f) * (0.55 + 0.35 * uEnergy));
    col = mix(col, uC[1], 0.18 * fbm(p * 2.0 + t * 0.05));
  }

  // grain, light specks, and a faint dot grid like printed stock
  float gr = hash(gl_FragCoord.xy * 0.731 + fract(t * 5.0) * vec2(41.0, 89.0)) - 0.5;
  col += gr * 0.07;
  float sp = hash(floor(lp / (1.0 * uDpr)) + uSeed * 3.0);
  col += step(0.985, sp) * 0.06;
  vec2 cell = mod(lp / uDpr, 7.0) - 3.5;
  col += smoothstep(0.95, 0.35, length(cell)) * 0.028;

  // a quiet inner edge
  float edge = smoothstep(14.0 * uDpr, 0.0, -sd);
  col *= 1.0 - 0.06 * edge;

  float a = mask * uAlpha;
  o = vec4(clamp(col, 0.0, 1.0) * a, a);
}`;

export class Mesh {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  u: Record<string, WebGLUniformLocation | null> = {};
  views: View[] = [];
  dpr = 1;
  ok = true;
  private cache = new Map<Palette, Float32Array>();

  constructor(canvas: HTMLCanvasElement, maxDpr: number) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) { this.ok = false; this.gl = null as unknown as WebGL2RenderingContext; return; }
    this.gl = gl;
    this.dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRect', 'uRadius', 'uAlpha', 'uTime', 'uSeed', 'uDpr', 'uMode', 'uEnergy', 'uC', 'uGlow']) this.u[n] = gl.getUniformLocation(p, n);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.resize();
  }

  resize() {
    if (!this.ok) return;
    const w = Math.round(innerWidth * this.dpr), h = Math.round(this.canvas.clientHeight * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  add(v: Partial<View> & { el: HTMLElement }) {
    const view: View = { pal: PALETTES.hero, seed: Math.random() * 10, radius: 20, alpha: 1, mode: 0, glow: [0.5, 0.5, 0], energy: 0, ...v };
    this.views.push(view);
    return view;
  }

  cols(p: Palette) {
    let f = this.cache.get(p);
    if (!f) { f = new Float32Array(p.map(hex).flat()); this.cache.set(p, f); }
    return f;
  }

  render(time: number) {
    if (!this.ok) return;
    const gl = this.gl, d = this.dpr;
    const W = this.canvas.width, H = this.canvas.height;
    const tall = this.canvas.clientHeight; // not innerHeight: on a phone the canvas is taller than the window while the address bar shows
    gl.viewport(0, 0, W, H);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.uniform1f(this.u.uTime, time);
    gl.uniform1f(this.u.uDpr, d);
    for (const v of this.views) {
      if (v.alpha <= 0.002) continue;
      const r = v.el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > tall || r.width < 2 || r.height < 2) continue;
      const x = r.left * d, y = (tall - r.bottom) * d, w = r.width * d, h = r.height * d;
      const sx = Math.max(0, Math.floor(x)), sy = Math.max(0, Math.floor(y));
      const ex = Math.min(W, Math.ceil(x + w)), ey = Math.min(H, Math.ceil(y + h));
      if (ex <= sx || ey <= sy) continue;
      gl.scissor(sx, sy, ex - sx, ey - sy);
      gl.uniform3fv(this.u.uC, v.cols ?? this.cols(v.pal));
      gl.uniform4f(this.u.uRect, x, y, w, h);
      gl.uniform1f(this.u.uRadius, Math.min(v.radius, r.width / 2, r.height / 2));
      gl.uniform1f(this.u.uAlpha, v.alpha);
      gl.uniform1f(this.u.uSeed, v.seed);
      gl.uniform1f(this.u.uMode, v.mode);
      gl.uniform1f(this.u.uEnergy, v.energy);
      gl.uniform3f(this.u.uGlow, v.glow[0], v.glow[1], v.glow[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
}
