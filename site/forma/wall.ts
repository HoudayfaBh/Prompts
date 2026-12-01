import { asset, clamp, load, still, touch } from './util';

/** A wall of glazed tiles. Each one is a real square that can turn over, worked out per pixel. */

const vs = `#version 300 es
in vec2 p; out vec2 v; void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const fs = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uRes, uArt, uPtr; uniform float uTile, uTop, uDark, uGap; uniform vec3 uNotch, uNotch2; uniform vec4 uQuiet; uniform float uFeather; uniform ivec2 uGrid;
uniform sampler2D uState, uPic, uMot; uniform float uMotOn, uPx;
float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 face(vec2 cell, vec2 q, vec2 at) {                       // the front: the painting runs across every tile
  vec2 a = vec2((at.x - (uRes.x - uArt.x) * .5) / uArt.x, (at.y - (uRes.y - uArt.y)) / uArt.y);
  vec3 c = vec3(.984, .988, .994);
  if (a.x > 0. && a.x < 1. && a.y > 0.) c = mix(c, texture(uPic, vec2(a.x, 1. - a.y)).rgb, (.22 + .78 * smoothstep(40., 130., at.y)) * .78);   // a little watered down, so that the stems stand in front
  float k = h1(cell);
  return mix(c * mix(vec3(.972, .976, .985), vec3(1.), k), vec3(.082, .125, .46) * (.86 + .28 * k), uDark);
}
vec3 motif(vec2 cell, vec2 q) {                               // the back: one small drawing each
  float n = floor(h1(cell + 3.7) * 24.);
  vec2 g = vec2(mod(n, 6.), floor(n / 6.));
  vec2 t = (g + clamp(q + .5, .012, .988)) / vec2(6., 4.);
  vec3 c = textureGrad(uMot, vec2(t.x, 1. - t.y), vec2(1. / (6. * uTile * uPx), 0.), vec2(0., 1. / (4. * uTile * uPx))).rgb;
  return mix(vec3(.90, .925, .97), c, uMotOn) * vec3(.985, .995, 1.02);
}
void main() {
  vec2 at = vec2(v.x, 1. - v.y) * uRes;                       // CSS pixels, y down
  float d = distance(at, uNotch.xy) - uNotch.z;
  float d2 = distance(at, uNotch2.xy) - uNotch2.z; d = min(d, d2);
  if (d < -.5 / uPx) { o = vec4(0); return; }
  vec2 g = vec2(at.x, at.y - uTop) / uTile; vec2 cell = floor(g); vec2 q = fract(g) - .5;
  if (cell.y < 0. || cell.y >= float(uGrid.y)) { o = vec4(0); return; }
  vec4 s = texelFetch(uState, ivec2(cell), 0);
  float th = s.r, axis = s.g, D = 2.2;
  vec2 p = axis > .5 ? q.yx : q;                              // turn about the local vertical
  float c = cos(th), sn = sin(th);
  float x = p.x * D / (c * D - p.x * sn), z = x * sn, y = p.y * (D + z) / D;
  float w = fwidth(g.x) * .75, lim = .5 - uGap;
  float e = max(abs(x), abs(y));
  float flatDeep = max(abs(q.x), abs(q.y));
  // The bed behind a turning tile, and the joint around a still one.
  float lift = smoothstep(.02, .5, abs(sn));
  vec3 bed = mix(vec3(.875, .895, .935), vec3(.03, .05, .2), uDark); bed *= 1. - .18 * lift;
  vec3 col = bed; float al = mix(.62, 1., max(lift, uDark));
  if (s.b > .001) {
    if (e < lim + w && c * D - p.x * sn > 0. || (c < 0. && e < lim + w)) {
      bool back = c < 0.;
      vec2 l = vec2(back ? -x : x, y); l = axis > .5 ? l.yx : l;
      if (back && axis > .5) l = vec2(l.x, l.y);
      vec2 ll = vec2(l.x, l.y);
      vec2 on = vec2((cell.x + .5 + ll.x) * uTile, (cell.y + .5 + ll.y) * uTile + uTop);
      vec3 t = back ? motif(cell, ll) : face(cell, ll, on);
      // Glaze: a pillow at the edges, and a light that comes from the hand.
      vec2 n = (vec2(h1(cell + 1.), h1(cell + 2.)) - .5) * .10 + ll * pow(max(abs(ll.x), abs(ll.y)) * 2., 6.) * .55;
      vec3 N = normalize(vec3(n.x + (axis > .5 ? 0. : sn * (back ? -1. : 1.)), n.y + (axis > .5 ? sn * (back ? -1. : 1.) : 0.), abs(c) + .001));
      vec3 L = normalize(vec3((uPtr - at) / 620., .62));
      float spec = pow(max(dot(normalize(L + vec3(0, 0, 1)), N), 0.), 90.);
      float turn = 1. - mix(.22, .36, uDark) * abs(sn);
      t *= turn; t += spec * mix(.10, .22, uDark) + pow(abs(sn), 3.) * .16 * smoothstep(.2, .9, N.x * -.5 + N.y * -.5 + .5);
      t *= 1. - .05 * smoothstep(.40, .5, max(abs(ll.x), abs(ll.y)));
      float m = smoothstep(lim + w, lim - w, e) * s.b;
      col = mix(col, t, m); al = mix(al, 1., m);
    }
  } else al = 0.;
  float cut = smoothstep(0., 1.6, d); col = mix(mix(vec3(.70, .74, .82), vec3(.05,.08,.3), uDark), col, cut);
  // Behind the headline the pigment thins out and the joints close, so that nothing crosses the letters.
  if (uQuiet.z > uQuiet.x && s.b > .001) {
    vec2 c0 = (uQuiet.xy + uQuiet.zw) * .5, hs = (uQuiet.zw - uQuiet.xy) * .5; vec2 k = abs(at - c0) - hs;
    float sd = length(max(k, 0.)) + min(max(k.x, k.y), 0.);
    float hush = (1. - smoothstep(0., uFeather, sd)) * cut;
    col = mix(col, vec3(.984, .988, .992), hush * .97); al = mix(al, 1., hush);
  }
  al *= smoothstep(-.5 / uPx, .5 / uPx, d);
  o = vec4(clamp(col, 0., 1.) * al, al);
}`;

type Opt = { dark?: boolean; cell: number; hover?: boolean };

export class Wall {
  cols = 1; rows = 1; tile = 90; top = 0;
  notch = [0, 0, 0]; notch2 = [0, 0, 0];
  /** Where the words are: x0, y0, x1, y1. Tiles there keep still and the painting fades. */
  quiet = [0, 0, 0, 0]; feather = 80;
  /** Tiles above this line keep still too: the menu is there. */
  calm = 0;
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {};
  private th!: Float32Array; private vel!: Float32Array; private goal!: Float32Array; private hold!: Float32Array; private axis!: Float32Array; private data!: Float32Array; private born!: Float32Array;
  private state: WebGLTexture; private w = 0; private h = 0; private px = 1; private sees = true; private artReady = false; private motReady = 0;
  private ptr = { x: -9999, y: -9999, lx: 0, ly: 0, on: false }; private idle = 0; private t0 = -1; private awake = 2;
  constructor(readonly el: HTMLCanvasElement, private opt: Opt) {
    const gl = el.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true })!; this.gl = gl;
    const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); gl.useProgram(p);
    for (const n of ['uRes', 'uArt', 'uPtr', 'uTile', 'uTop', 'uDark', 'uGap', 'uNotch', 'uNotch2', 'uGrid', 'uState', 'uPic', 'uMot', 'uMotOn', 'uPx', 'uQuiet', 'uFeather']) this.u[n] = gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(gl.getAttribLocation(p, 'p'));
    this.state = gl.createTexture()!;
    for (const i of [1, 2]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); }
    gl.uniform1i(this.u.uState, 0); gl.uniform1i(this.u.uPic, 1); gl.uniform1i(this.u.uMot, 2);
    if (!opt.dark) void load(asset(touch ? 'wall-s.webp' : 'wall.webp')).then((i) => { this.put(1, i); this.artReady = true; }); else this.artReady = true;
    void load(asset('motifs.webp')).then((i) => { this.put(2, i); this.motReady = 1; });
    new IntersectionObserver(([e]) => { this.sees = e.isIntersecting; this.awake = 2; }).observe(el);
    if (!touch && !still) addEventListener('pointermove', (e) => this.move(e.clientX, e.clientY), { passive: true });
    this.resize();
  }
  private put(unit: number, i: HTMLImageElement) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, i); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); this.awake = 2; }
  get ready() { return this.artReady; }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.px = Math.min(devicePixelRatio, touch ? 1.25 : 1.6);
    const cols = Math.max(4, Math.round(w / this.opt.cell)), tile = w / cols, rows = Math.ceil(h / tile); const same = cols === this.cols && rows === this.rows && this.th;
    this.w = w; this.h = h; this.tile = tile; this.top = h - rows * tile; this.el.width = Math.round(w * this.px); this.el.height = Math.round(h * this.px); this.awake = 2;
    if (same) return;
    this.cols = cols; this.rows = rows; const n = cols * rows, set = this.t0 >= 0 && performance.now() / 1000 - this.t0 > 3;
    this.th = new Float32Array(n); this.vel = new Float32Array(n); this.goal = new Float32Array(n); this.hold = new Float32Array(n); this.axis = new Float32Array(n); this.data = new Float32Array(n * 4); this.born = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i % cols, y = Math.floor(i / cols); this.born[i] = set ? -1 : (Math.abs(x - cols / 2) / cols) * 1.1 + ((rows - y) / rows) * 0.7 + Math.random() * 0.22; }
  }
  /** Sets the tiles into the wall, outwards from the middle. */
  lay() { this.t0 = performance.now() / 1000; this.awake = 2; }
  private turn(x: number, y: number, ax: number, dir: number) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    if (this.top + y * this.tile < this.calm) return;
    const [qa, qb, qc, qd] = this.quiet; if (qc > qa && (x + 1) * this.tile > qa && x * this.tile < qc && this.top + (y + 1) * this.tile > qb && this.top + y * this.tile < qd) return;
    const i = y * this.cols + x; if (Math.abs(this.th[i]) < 0.3) { this.axis[i] = ax; this.goal[i] = Math.PI * dir; } this.hold[i] = 1.5;
  }
  private move(cx: number, cy: number) {
    if (!this.sees || this.opt.hover === false) return;
    const b = this.el.getBoundingClientRect(), x = cx - b.left, y = cy - b.top, p = this.ptr; p.on = y > 0 && y < this.h; this.idle = 0; this.awake = 2;
    if (p.on && p.x > -999) {
      const dx = x - p.x, dy = y - p.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (this.tile * 0.4)));
      const ax = Math.abs(dy) > Math.abs(dx) ? 1 : 0, dir = (ax ? dy : dx) >= 0 ? 1 : -1;
      for (let k = 1; k <= n; k++) { const px = p.x + (dx * k) / n, py = p.y + (dy * k) / n; if (Math.hypot(px - this.notch[0], py - this.notch[1]) < this.notch[2]) continue; this.turn(Math.floor(px / this.tile), Math.floor((py - this.top) / this.tile), ax, dir); }
    }
    p.x = p.on ? x : -9999; p.y = y;
  }
  /** Turns one tile from outside, for the keyboard or an idle moment. */
  tap(x: number, y: number) { this.turn(Math.floor(x / this.tile), Math.floor((y - this.top) / this.tile), Math.random() < 0.5 ? 0 : 1, 1); this.awake = 2; }
  update(dt: number) {
    if (!this.sees || this.t0 < 0 || !this.th) return;
    const gl = this.gl, now = performance.now() / 1000 - this.t0, n = this.cols * this.rows; let busy = now < 3.4;
    this.idle += dt;
    // A tile or two turns by itself when nobody is touching the wall.
    if (this.idle > 1.6 && !still && now > 3 && Math.random() < dt * (touch ? 0.6 : 1.3)) { this.tap(Math.random() * this.w, Math.random() * this.h); }
    for (let i = 0; i < n; i++) {
      if (this.hold[i] > 0) { this.hold[i] -= dt; if (this.hold[i] <= 0) this.goal[i] = 0; }
      const f = (this.goal[i] - this.th[i]) * 46 - this.vel[i] * 8.6; this.vel[i] += f * dt; this.th[i] += this.vel[i] * dt;
      if (Math.abs(this.vel[i]) > 0.002 || this.hold[i] > 0) busy = true; else if (Math.abs(this.goal[i] - this.th[i]) < 0.002) this.th[i] = this.goal[i];
      const k = this.born[i] < 0 || still ? 1 : clamp((now - this.born[i]) / 0.85), e = 1 - Math.pow(1 - k, 3);
      this.data[i * 4] = this.th[i] + (1 - e) * -1.5; this.data[i * 4 + 1] = this.axis[i]; this.data[i * 4 + 2] = clamp(k * 5);
    }
    if (busy) this.awake = 2; if (this.awake-- <= 0) return;
    gl.viewport(0, 0, this.el.width, this.el.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.state);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.cols, this.rows, 0, gl.RGBA, gl.FLOAT, this.data); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    const u = this.u, wide = this.w > this.h * 0.9, aw = wide ? this.w : this.w * 1.5;
    gl.uniform2f(u.uRes, this.w, this.h); gl.uniform2f(u.uArt, aw, (aw * 9) / 16); gl.uniform2f(u.uPtr, this.ptr.x > -999 ? this.ptr.x : this.w * 0.3, this.ptr.x > -999 ? this.ptr.y : this.h * 0.2);
    gl.uniform1f(u.uTile, this.tile); gl.uniform1f(u.uTop, this.top); gl.uniform1f(u.uDark, this.opt.dark ? 1 : 0); gl.uniform1f(u.uGap, 0.55 / this.tile); gl.uniform3f(u.uNotch, this.notch[0], this.notch[1], this.notch[2]); gl.uniform3f(u.uNotch2, this.notch2[0], this.notch2[1], this.notch2[2]);
    gl.uniform4f(u.uQuiet, this.quiet[0], this.quiet[1], this.quiet[2], this.quiet[3]); gl.uniform1f(u.uFeather, this.feather);
    gl.uniform2i(u.uGrid, this.cols, this.rows); gl.uniform1f(u.uMotOn, this.motReady); gl.uniform1f(u.uPx, this.px);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  wake() { this.awake = 2; }
}
