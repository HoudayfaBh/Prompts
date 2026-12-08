// The work stage in one full-screen pass: the dark ground, and the picture, which opens in
// rings from its centre when the section arrives and changes ring by ring between projects.

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform vec4 uRect;      // x, y, w, h in css px (y down)
uniform float uRad;      // corner radius
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uMix;      // A -> B
uniform float uReveal;   // the first picture opening
uniform vec2 uMouse;
uniform float uHov;
uniform float uT;
uniform vec3 uNight;
uniform vec3 uPaper;
uniform vec3 uLine;
out vec4 o;

// a ripple front: thin bands open from their own centre lines, a fringe of them at the edge
// of a growing disc, so the change arrives as a widening ring wave
float bands(float r, float p, float n, float bandPx, out float rim) {
  float w = 0.24;
  float F = p * (1.0 + w);
  float b = floor(r * n);
  float loc = fract(r * n);
  float rc = (b + 0.5) / n;
  float q = clamp((F - rc) / w, 0.0, 1.0);
  q = q * q * (3.0 - 2.0 * q);
  float half_ = abs(loc - 0.5) * 2.0;
  float edge = (q - half_) * bandPx * 0.5;
  float m = clamp(edge + 0.5 + step(0.999, q), 0.0, 1.0) * step(0.0001, q);
  rim = (q > 0.0 && q < 0.999) ? (1.0 - smoothstep(0.0, 1.4, abs(edge))) * (1.0 - q) : 0.0;
  if (p >= 1.0) { m = 1.0; rim = 0.0; }
  if (p <= 0.0) { m = 0.0; rim = 0.0; }
  return m;
}

float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 c = uRect.xy + uRect.zw * 0.5;
  float dC = distance(p, c);
  vec3 col = uNight;
  float sd = sdRound(p - c, uRect.zw * 0.5, uRad);
  float halfDiag = length(uRect.zw) * 0.5;
  // the first picture opens in rings when the section arrives
  float rimR;
  float shown = bands(dC / halfDiag, uReveal, 18.0, halfDiag / 18.0, rimR);
  float inside = clamp(0.5 - sd, 0.0, 1.0) * shown;
  float rimM;
  float mM = bands(dC / halfDiag, uMix, 18.0, halfDiag / 18.0, rimM);
  vec2 uv = (p - uRect.xy) / uRect.zw;
  vec2 dm = p - uMouse;
  float dd = length(dm);
  vec2 push = dd > 0.5 ? dm / dd : vec2(0.0);
  float rip = sin(dd * 0.075 - uT * 3.2) * exp(-dd / 170.0) * uHov;
  vec2 dir = (uv - 0.5);
  // a slow breath keeps the picture alive while it holds
  float breath = 1.0 + 0.012 * sin(uT * 0.5);
  vec2 off = push * rip * 0.0045 / uRect.zw * 220.0;
  vec2 uvA = 0.5 + dir / ((1.0 + 0.07 * uMix) * breath * (1.12 - 0.12 * uReveal)) + off;
  vec2 uvB = 0.5 + dir / ((1.09 - 0.09 * uMix) * breath) + off;
  uvA.y = 1.0 - uvA.y; uvB.y = 1.0 - uvB.y;
  vec3 a = texture(uA, uvA).rgb;
  vec3 b = texture(uB, uvB).rgb;
  vec3 pic = mix(a, b, mM);
  pic += uLine * rimM * 0.55;
  col = mix(col, pic, inside);
  col += uLine * rimR * 0.5 * clamp(0.5 - sd, 0.0, 1.0);
  // rings leave the picture while it changes
  float out_ = smoothstep(-1.0, 2.0, sd);
  float k = 0.042;
  float travel = uMix * halfDiag * 2.6;
  float ring = 1.0 - smoothstep(0.4, 1.4, abs(fract((dC - travel) * k + 0.5) - 0.5) / k);
  float wave = smoothstep(travel, travel - 260.0, dC) * smoothstep(0.0, 0.12, uMix) * smoothstep(1.0, 0.75, uMix);
  col += uLine * ring * wave * out_ * 0.16 * smoothstep(halfDiag * 0.5, halfDiag * 1.0, dC);
  o = vec4(col, 1.0);
}`;

export class WorkGL {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: (WebGLTexture | null)[] = [];
  private blank: WebGLTexture | null = null;
  private w = 0;
  private h = 0;
  private dpr = 1;
  constructor(canvas: HTMLCanvasElement, private maxDpr: number) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true });
    this.gl = gl;
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRes', 'uDpr', 'uRect', 'uRad', 'uA', 'uB', 'uMix', 'uReveal', 'uMouse', 'uHov', 'uT', 'uNight', 'uPaper', 'uLine']) this.u[n] = gl.getUniformLocation(pr, n);
    gl.uniform1i(this.u.uA, 0);
    gl.uniform1i(this.u.uB, 1);
    gl.uniform3f(this.u.uNight, 4 / 255, 21 / 255, 14 / 255);
    gl.uniform3f(this.u.uPaper, 238 / 255, 243 / 255, 236 / 255);
    gl.uniform3f(this.u.uLine, 196 / 255, 242 / 255, 211 / 255);
    this.blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([8, 56, 42, 255]));
  }
  get ok() { return !!this.gl; }
  upload(i: number, img: HTMLImageElement) {
    const gl = this.gl;
    if (!gl) return;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex[i] = t;
  }
  resize(w: number, h: number) {
    if (!this.gl) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(devicePixelRatio || 1, this.maxDpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }
  render(s: { rect: [number, number, number, number]; rad: number; a: number; b: number; mix: number; reveal: number; mouse: [number, number]; hov: number; t: number }) {
    const gl = this.gl;
    if (!gl) return;
    const u = this.u;
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform1f(u.uDpr, this.dpr);
    gl.uniform4f(u.uRect, s.rect[0], s.rect[1], s.rect[2], s.rect[3]);
    gl.uniform1f(u.uRad, s.rad);
    gl.uniform1f(u.uMix, s.mix);
    gl.uniform1f(u.uReveal, s.reveal);
    gl.uniform2f(u.uMouse, s.mouse[0], s.mouse[1]);
    gl.uniform1f(u.uHov, s.hov);
    gl.uniform1f(u.uT, s.t);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[s.a] ?? this.blank);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[s.b] ?? this.blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
