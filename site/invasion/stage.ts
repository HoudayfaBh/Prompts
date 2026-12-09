// The WebGL stage behind (and, for the first front, above) the page.
// One full-screen shader: the rhizome front, the forest plate overrun by kudzu, the magenta flood,
// the map's globe and sea lines, and the iris that closes the map into one seed.
// One point cloud: the plate's ink lifts off as spores, settles into a stippled world,
// is pulled into the seed, and later leaves the loosestrife to become the last wordmark.

const VS = `#version 300 es
in vec2 p; out vec2 v;
void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D tA, tB, tC, tT, tF, tG;
uniform vec2 res;
uniform vec4 plate, map, frame;     // rects in css px, top-left origin: x, y, w, h
uniform float mode, frontP, grow, flood, lines, mapA, irisR;
uniform vec2 seed;
uniform vec3 cPaper, cInk, cMag;
in vec2 v; out vec4 o;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 cover(vec2 px, float aspect) {           // the 1600x1000 front map, cover-fitted
  float s = max(res.x / aspect, res.y);
  vec2 size = vec2(s * aspect, s);
  return (px - (res - size) * .5) / size;
}

void main() {
  vec2 px = vec2(v.x * res.x, (1. - v.y) * res.y);
  vec2 fu = cover(px, 1.6);
  if (mode < .5) {                             // rhizome front eating the hero from below
    float f = texture(tF, fu).r;
    float a = smoothstep(frontP + .004, frontP - .004, f);
    float rim = smoothstep(frontP + .022, frontP + .004, f) * (1. - a) * step(.001, frontP);
    float al = max(a, rim);
    o = vec4(mix(cMag, cInk, a) * al, al);
    return;
  }
  // forest plate: native -> smothered along the growth map
  vec2 pu = (px - plate.xy) / plate.zw;
  float ia = texture(tA, pu).r, ib = texture(tB, pu).r, tc = texture(tC, pu).r, tt = texture(tT, pu).r;
  float g = smoothstep(grow + .004, grow - .03, tt);
  float edge = smoothstep(.03, .0, abs(tt - grow + .012)) * step(.001, grow) * step(grow, .995);
  // the plate starts as a framed engraving; outside the frame only what the kudzu has taken shows
  vec2 fd = max(frame.xy - px, px - frame.xy - frame.zw);
  float outside = smoothstep(-.5, .5, max(fd.x, fd.y));
  float keep = 1. - outside * (1. - smoothstep(.0, .35, g * (ib + tc)));
  float border = (1. - smoothstep(.6, 1.6, abs(max(fd.x, fd.y) + 1.))) * (1. - g);
  float ink = mix(ia, ib, g) * keep;
  float tint = tc * g * keep;
  float n = hash(floor(px / 1.6));
  ink = max(ink, edge * step(.7, n) * .9 * keep);
  tint = max(tint, edge * .55 * keep);
  ink = max(ink, border * .9);
  // magenta flood from the top, with an ink rim
  float f = texture(tF, vec2(fu.x, 1. - fu.y)).r;
  float fl = smoothstep(flood + .004, flood - .004, f);
  float frim = smoothstep(flood + .02, flood + .004, f) * (1. - fl) * step(.001, flood) * step(flood, .99);
  tint = max(tint, fl);
  ink *= lines;
  ink = max(ink, frim * .95);
  // the map: globe outline and engraved sea lines
  vec2 mu = (px - map.xy) / map.zw;
  float gm = texture(tG, mu).r * step(0., mu.y) * step(mu.y, 1.) * step(0., mu.x) * step(mu.x, 1.);
  float w = fwidth(gm) * 1.4 + 1e-4;
  float outline = 1. - smoothstep(0., w, abs(gm - .5));
  float sea = 0.;
  ink = max(ink, mapA * max(outline * .85, sea));
  vec3 col = mix(mix(cPaper, cMag, tint), cInk, clamp(ink, 0., 1.));
  // the iris closes the world into the seed
  float d = length(px - seed);
  float inside = smoothstep(irisR + 1.2, irisR - 1.2, d);
  float ring = (1. - smoothstep(0., 2.2, abs(d - irisR - 4.))) * step(1., irisR) * step(irisR, length(res));
  col = mix(cInk, col, inside);
  col = mix(col, cMag, ring);
  o = vec4(col, 1.);
}`;

const PVS = `#version 300 es
in vec2 aP, aM, aF, aW; in vec4 aR;
uniform vec2 res; uniform vec4 plate, map, flower; uniform vec2 seed;
uniform float phase, time, dpr, size;
uniform vec3 cPaper, cInk, cMag;
out float vA; out vec3 vC;
vec2 ndc(vec2 p) { return vec2(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2.); }
float e3(float k) { return k < .5 ? 4. * k * k * k : 1. - pow(-2. * k + 2., 3.) / 2.; }
void main() {
  vec2 P0 = plate.xy + aP * plate.zw, P1 = map.xy + aM * map.zw, P3 = flower.xy + aF * flower.zw;
  vec2 pos; float a = 1., sz = size; vec3 c = cInk;
  if (phase < 1.) {
    float k = clamp((phase - aR.x * .42) / .58, 0., 1.), e = e3(k), s = sin(k * 3.14159);
    vec2 drift = vec2(sin(aR.y * 40. + time * .7 + k * 6.), cos(aR.z * 40. + time * .6 + k * 5.)) * 70. * s;
    drift.y -= 160. * s * (.3 + aR.w);
    pos = mix(P0, P1, e) + drift;
    a = smoothstep(0., .04, phase);
    sz *= 1. + .5 * s;
  } else if (phase < 2.) {
    float k = clamp((phase - 1. - aR.x * .38) / .62, 0., 1.), e = k * k * k;
    vec2 d = P1 - seed; float ang = e * (2.2 + aR.y * 2.5);
    pos = seed + mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * d * (1. - e);
    a = 1. - smoothstep(.82, 1., k);
    pos += vec2(sin(time * 1.3 + aR.z * 50.), cos(time * 1.1 + aR.w * 50.)) * .8 * (1. - k);
  } else if (phase < 3.) {
    pos = seed; a = 0.;
  } else {
    float d = (1. - aW.x / res.x) * .64 + aR.x * .12;
    float k = clamp((phase - 3. - d) / .24, 0., 1.), e = e3(k), s = sin(k * 3.14159);
    vec2 mid = mix(P3, aW, .5) + vec2((aR.y - .5) * res.x * .05, -res.y * (.13 + .1 * aR.z));
    pos = mix(mix(P3, mid, e), mix(mid, aW, e), e)
        + vec2(sin(time * 1.1 + aR.w * 40. + k * 9.), cos(time * .9 + aR.y * 40. + k * 7.)) * 9. * s;
    a = smoothstep(0., .08, k);
    c = mix(cMag, cPaper, smoothstep(.55, .98, k));
    sz *= 1. + .7 * s;
  }
  gl_Position = vec4(ndc(pos), 0., 1.);
  gl_PointSize = sz * dpr;
  vA = a; vC = c;
}`;

const PFS = `#version 300 es
precision mediump float;
in float vA; in vec3 vC; out vec4 o;
void main() {
  float d = length(gl_PointCoord - .5);
  float m = smoothstep(.5, .28, d) * vA;
  if (m < .01) discard;
  o = vec4(vC * m, m);
}`;

export type Rect = [number, number, number, number];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export class Stage {
  gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private pprog: WebGLProgram;
  private quad: WebGLVertexArrayObject;
  private pvao: WebGLVertexArrayObject | null = null;
  private wbuf: WebGLBuffer | null = null;
  private tex: Record<string, WebGLTexture> = {};
  private U: Record<string, WebGLUniformLocation | null> = {};
  private PU: Record<string, WebGLUniformLocation | null> = {};
  count = 0;
  w = 1; h = 1; dpr = 1;
  ready = false;

  // state, set by the page each frame
  mode = 1; frontP = 0; grow = 0; flood = 0; lines = 1; mapA = 0; irisR = 1e5; phase = 0; time = 0;
  plate: Rect = [0, 0, 1, 1]; frame: Rect = [-9, -9, 1e5, 1e5]; map: Rect = [0, 0, 1, 1]; flower: Rect = [0, 0, 1, 1]; seed: [number, number] = [0, 0];
  pointSize = 2;

  constructor(public el: HTMLCanvasElement, private maxDpr: number) {
    const gl = el.getContext('webgl2', { antialias: false, premultipliedAlpha: true, alpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.prog = this.program(VS, FS);
    this.pprog = this.program(PVS, PFS);
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    for (const n of ['res', 'plate', 'map', 'frame', 'mode', 'frontP', 'grow', 'flood', 'lines', 'mapA', 'irisR', 'seed', 'cPaper', 'cInk', 'cMag', 'tA', 'tB', 'tC', 'tT', 'tF', 'tG']) this.U[n] = gl.getUniformLocation(this.prog, n);
    for (const n of ['res', 'plate', 'map', 'flower', 'seed', 'phase', 'time', 'dpr', 'size', 'cPaper', 'cInk', 'cMag']) this.PU[n] = gl.getUniformLocation(this.pprog, n);
    gl.useProgram(this.prog);
    ['tA', 'tB', 'tC', 'tT', 'tF', 'tG'].forEach((n, i) => gl.uniform1i(this.U[n], i));
  }

  private program(vs: string, fs: string) {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    return p;
  }

  texture(name: string, img: TexImageSource, mip: boolean) {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    this.tex[name] = t;
  }

  /** Particles: plate uv, map uv, flower uv (all 0..1) and a word target in px (updated on resize). */
  particles(P: Float32Array, M: Float32Array, F: Float32Array, R: Float32Array) {
    const gl = this.gl, n = P.length / 2;
    this.count = n;
    this.pvao = gl.createVertexArray()!;
    gl.bindVertexArray(this.pvao);
    const attr = (name: string, data: Float32Array, size: number) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(this.pprog, name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return b;
    };
    attr('aP', P, 2); attr('aM', M, 2); attr('aF', F, 2); attr('aR', R, 4);
    this.wbuf = attr('aW', new Float32Array(n * 2), 2);
    gl.bindVertexArray(null);
  }

  word(W: Float32Array) {
    if (!this.wbuf) return;
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.wbuf); gl.bufferData(gl.ARRAY_BUFFER, W, gl.DYNAMIC_DRAW);
  }

  fit() {
    const r = this.el.getBoundingClientRect();
    this.dpr = Math.min(this.maxDpr, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.el.width = Math.round(this.w * this.dpr); this.el.height = Math.round(this.h * this.dpr);
  }

  clear() { const gl = this.gl; gl.viewport(0, 0, this.el.width, this.el.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

  draw(palette: { paper: string; ink: string; mag: string }) {
    const gl = this.gl, U = this.U;
    gl.viewport(0, 0, this.el.width, this.el.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog);
    ['tA', 'tB', 'tC', 'tT', 'tF', 'tG'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[n] ?? null); });
    gl.uniform2f(U.res, this.w, this.h);
    gl.uniform4f(U.plate, ...this.plate); gl.uniform4f(U.map, ...this.map); gl.uniform4f(U.frame, ...this.frame);
    gl.uniform1f(U.mode, this.mode); gl.uniform1f(U.frontP, this.frontP); gl.uniform1f(U.grow, this.grow);
    gl.uniform1f(U.flood, this.flood); gl.uniform1f(U.lines, this.lines); gl.uniform1f(U.mapA, this.mapA); gl.uniform1f(U.irisR, this.irisR);
    gl.uniform2f(U.seed, this.seed[0], this.seed[1]);
    const [p, i, m] = [hex(palette.paper), hex(palette.ink), hex(palette.mag)];
    gl.uniform3f(U.cPaper, p[0], p[1], p[2]); gl.uniform3f(U.cInk, i[0], i[1], i[2]); gl.uniform3f(U.cMag, m[0], m[1], m[2]);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // spores
    const show = this.mode > 0.5 && this.pvao && this.count && ((this.phase > 0.001 && this.phase < 2.0) || this.phase > 3.0);
    if (show) {
      const P = this.PU;
      gl.useProgram(this.pprog);
      gl.uniform2f(P.res, this.w, this.h);
      gl.uniform4f(P.plate, ...this.plate); gl.uniform4f(P.map, ...this.map); gl.uniform4f(P.flower, ...this.flower);
      gl.uniform2f(P.seed, this.seed[0], this.seed[1]);
      gl.uniform1f(P.phase, this.phase); gl.uniform1f(P.time, this.time); gl.uniform1f(P.dpr, this.dpr); gl.uniform1f(P.size, this.pointSize);
      gl.uniform3f(P.cPaper, p[0], p[1], p[2]); gl.uniform3f(P.cInk, i[0], i[1], i[2]); gl.uniform3f(P.cMag, m[0], m[1], m[2]);
      gl.bindVertexArray(this.pvao);
      gl.drawArrays(gl.POINTS, 0, this.count);
    }
    gl.bindVertexArray(null);
  }
}
