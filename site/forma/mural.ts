import { asset, load, touch } from './util';

/** The whole screen as one wall of tiles, which turn over from one collection's world into the next. */
const vs = `#version 300 es
in vec2 p; out vec2 v; void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const fs = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uRes, uFrom, uPtr; uniform vec4 uPanel; uniform float uTile, uPx, uP, uTall, uReach;
uniform sampler2D uA, uB; uniform ivec2 uKind; uniform vec3 uColA, uColB;
float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec2 tri(vec2 p) { return abs(fract(p * .5) * 2. - 1.); }
vec4 world(sampler2D t, int kind, vec3 flat_, vec2 at, vec2 gx, vec2 gy) {
  if (kind == 0) return vec4(0);
  if (kind == 3) return vec4(flat_, 1.);
  vec2 q = (at - uPanel.xy) / uPanel.zw; bool inside = q.x >= 0. && q.x <= 1. && q.y >= 0. && q.y <= 1.;
  if (kind == 1) return vec4(inside ? textureGrad(t, q, gx / uPanel.zw, gy / uPanel.zw).rgb : flat_, 1.);
  float ar = (uPanel.z / uPanel.w) / .8;                          // the pictures are four by five
  vec2 s = ar > 1. ? vec2(1., 1. / ar) : vec2(ar, 1.);
  vec2 m = tri(at / (uRes.y * .46)); vec3 ground = mix(flat_, textureLod(t, vec2(.67, .81) + m * vec2(.23, .15), 0.).rgb, .62);   // the same streaky ground, carried on past the picture
  if (inside) { vec2 uv = vec2(uTall > .5 ? q.x : 1. - q.x, q.y); uv = ar > 1. ? vec2(uv.x, uv.y * s.y + (1. - s.y) * .42) : vec2((uv.x - .5) * s.x + .5, uv.y); vec3 c = textureGrad(t, uv, gx / uPanel.zw * s, gy / uPanel.zw * s).rgb; float join = uTall > .5 ? 1. - q.y : q.x; return vec4(mix(ground, c, smoothstep(.0, .13, join)), 1.); }
  return vec4(ground, 1.);
}
void main() {
  vec2 at = vec2(v.x, 1. - v.y) * uRes; vec2 g = at / uTile, cell = floor(g), q = fract(g) - .5;
  vec2 mid = (cell + .5) * uTile; float far = distance(mid, uFrom) / uReach;
  float d = clamp(far * .82 + h1(cell) * .18, 0., 1.), k = clamp((uP - d * .58) / .42, 0., 1.); k = k * k * (3. - 2. * k);
  float th = k * 3.14159265;
  vec2 pd = (mid - uPtr) / uTile; th += .42 * exp(-dot(pd, pd) / 2.6) * clamp(pd.x * 1.4, -1., 1.) * (1. - abs(k * 2. - 1.) > .02 ? 0. : 1.);
  const float D = 2.4; float c = cos(th), sn = sin(th), x = q.x * D / (c * D - q.x * sn), z = x * sn, y = q.y * (D + z) / D;
  float w = fwidth(g.y) * .75, lim = .5 - .35 / uTile, e = max(abs(x), abs(y)); bool back = c < 0.;
  vec2 l = vec2(back ? -x : x, y), on = (cell + .5 + l) * uTile; vec2 gx = vec2(1. / uPx / max(abs(c), .25), 0.), gy = vec2(0., 1. / uPx);
  vec4 f = back ? world(uB, uKind.y, uColB, on, gx, gy) : world(uA, uKind.x, uColA, on, gx, gy);
  float moving = step(.004, abs(sn));
  vec2 pq = (mid - uPanel.xy) / uPanel.zw; float loud = pq.x > 0. && pq.x < 1. && pq.y > 0. && pq.y < 1. ? 1. : .16;   // the joints go quiet where the words are
  vec3 col = f.rgb; float edge = max(abs(l.x), abs(l.y));
  if (f.a > 0. && (back ? uKind.y : uKind.x) != 3) {
    vec2 n = l * pow(edge * 2., 7.) * .5 * loud + (vec2(h1(cell + 1.), h1(cell + 2.)) - .5) * .07;
    vec3 N = normalize(vec3(n.x + sn * (back ? -1. : 1.), n.y, abs(c) + .001)), L = normalize(vec3((uPtr - at) / 700., .7));
    col += pow(max(dot(normalize(L + vec3(0, 0, 1)), N), 0.), 80.) * .10;
    col = mix(col, mix(col, vec3(1.), .30 * loud), smoothstep(.5 - 1.1 / uTile, .5 - .4 / uTile, edge));   // the joint
    col *= 1. - .07 * loud * smoothstep(.43, .5, edge);
  }
  col *= 1. - .34 * abs(sn) * moving; float a = f.a * mix(smoothstep(lim + w, lim - w, e), 1., (1. - moving) * step(loud, .5));
  if (c * D - q.x * sn < 0. && !back) a = 0.;
  // Behind a tile on its way over: the bed of the wall.
  float bedOn = moving * float(uKind.x != 0 && uKind.y != 0) * step(.02, k) * step(k, .98); vec3 bed = mix(uColA, uColB, k) * .42;
  if (moving > .5 && bedOn < .5 && uKind.x != 0 && k <= .02) { bed = uColA * .5; bedOn = 1.; } if (moving > .5 && uKind.y != 0 && k >= .98) { bed = uColB * .5; bedOn = 1.; }
  vec3 rgb = mix(bed, col, a); float al = max(a, bedOn);
  o = vec4(clamp(rgb, 0., 1.) * al, al);
}`;
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number];

export class Mural {
  panel = { x: 0, y: 0, w: 1, h: 1 }; tile = 100; man = { x: 0, y: 0, w: 1, h: 1 };
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}; private tex: WebGLTexture[] = []; private w = 1; private h = 1; private px = 1; private tall = false; private imgs: (HTMLImageElement | null)[] = [null, null]; private shown = false; private last = '';
  constructor(readonly el: HTMLCanvasElement, private cols: string[]) {
    const gl = el.getContext('webgl2', { alpha: true, antialias: false })!; this.gl = gl;
    const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); gl.useProgram(p);
    for (const n of ['uRes', 'uFrom', 'uPtr', 'uPanel', 'uTile', 'uPx', 'uP', 'uTall', 'uReach', 'uA', 'uB', 'uKind', 'uColA', 'uColB']) this.u[n] = gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const at = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(this.u.uA, 0); gl.uniform1i(this.u.uB, 1);
    cols.forEach((c) => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); const [r, g, b] = hex(c).map((v) => v * 255); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, 255])); this.tex.push(t); });
  }
  private put(i: number, src: TexImageSource) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); this.last = ''; }
  async load() {
    const [a, b] = await Promise.all([load(asset('wall-s.webp')), load(asset('acrobat.webp'))]); this.imgs = [a, b]; this.compose();
    for (const [i, n] of ['limonaia', 'aragosta', 'lepre', 'falena'].entries()) this.put(i + 1, await load(asset(`card-${n}.webp`)));
  }
  /** The first world is put together here: the acrobat on his cushion, in the garden. */
  private compose() {
    const [wall, man] = this.imgs; if (!wall || !man) return; const { w, h } = this.panel, k = touch ? 1.5 : Math.min(1.6, 1500 / h), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d')!; g.scale(k, k);
    g.fillStyle = '#f5f8fd'; g.fillRect(0, 0, w, h); const bw = Math.max(h * 1.32, w * 1.2), bh = (bw * 9) / 16; g.globalAlpha = 0.9; g.drawImage(wall, w - bw, h - bh * 0.94, bw, bh); g.globalAlpha = 1;
    // The garden steps back behind him.
    const m = this.man, f = g.createRadialGradient(m.x + m.w * 0.55, m.y + m.h * 0.6, m.w * 0.2, m.x + m.w * 0.55, m.y + m.h * 0.6, m.w * 0.95); f.addColorStop(0, 'rgba(245,248,253,.86)'); f.addColorStop(1, 'rgba(245,248,253,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h); g.drawImage(man, m.x, m.y, m.w, m.h); this.put(0, c);
  }
  resize(w: number, h: number, tall: boolean) {
    this.w = w; this.h = h; this.tall = tall; this.px = Math.min(devicePixelRatio, touch ? 1.25 : 2); this.el.width = Math.round(w * this.px); this.el.height = Math.round(h * this.px);
    this.tile = tall ? w / 5 : w / 14; this.panel = tall ? { x: 0, y: 0, w, h: Math.round((h * 0.56) / this.tile) * this.tile } : { x: w / 2, y: 0, w: w / 2, h };
    const p = this.panel, mh = Math.min(p.h * (tall ? 0.48 : 0.56), p.w * 0.92), mw = mh / 1.268; this.man = { x: (p.w - mw) * (tall ? 0.40 : 0.42), y: p.h - mh - p.h * (tall ? 0.05 : 0.045), w: mw, h: mh };
    this.compose(); this.last = '';
  }
  /** The acrobat's soles, on the screen. */
  get soles() { return { x: this.panel.x + this.man.x + this.man.w * 0.676, y: this.panel.y + this.man.y + 2 }; }
  /** p: 0 nothing yet, 1 to 5 the collections, 6 the plain ground that follows. */
  draw(p: number, last: string, from: { x: number; y: number }, mx: number, my: number) {
    const on = p > 0.001 && p < 5.999; if (on !== this.shown) { this.shown = on; this.el.style.visibility = on ? 'visible' : 'hidden'; } if (!on) return;
    const i = Math.min(5, Math.floor(p)), f = p - i, key = [p.toFixed(4), Math.round(mx), Math.round(my), last].join(); if (key === this.last) return; this.last = key;
    const gl = this.gl, u = this.u, kind = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n === 6 ? 3 : 2), col = (n: number) => hex(n === 0 ? '#f8f9f8' : n === 1 ? '#e4eaf6' : n === 6 ? last : this.cols[n - 1]);
    gl.viewport(0, 0, this.el.width, this.el.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[Math.max(0, Math.min(4, i - 1))]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex[Math.min(4, i)]); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.uRes, this.w, this.h); gl.uniform2f(u.uFrom, from.x, from.y); gl.uniform2f(u.uPtr, mx, my); gl.uniform4f(u.uPanel, this.panel.x, this.panel.y, this.panel.w, this.panel.h); gl.uniform1f(u.uTile, this.tile); gl.uniform1f(u.uPx, this.px); gl.uniform1f(u.uP, f); gl.uniform1f(u.uTall, this.tall ? 1 : 0); gl.uniform1f(u.uReach, Math.hypot(Math.max(from.x, this.w - from.x), Math.max(from.y, this.h - from.y)));
    gl.uniform2i(u.uKind, kind(i), kind(i + 1)); gl.uniform3f(u.uColA, ...col(i)); gl.uniform3f(u.uColB, ...col(i + 1)); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
