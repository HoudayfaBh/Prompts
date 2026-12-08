// A field of thin rings from one or two sources. With one source the lines are plain
// concentric circles; when the second source (the cursor) joins, the zero set of the summed
// waves becomes the two-source interference figure: ellipses around both points crossed by
// hyperbolas. Lines are always ~1 px, drawn from the derivative of the field.

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;      // css px
uniform float uDpr;
uniform vec2 uS1;       // source 1, css px, y down
uniform vec2 uS2;       // source 2
uniform float uW2;      // weight of source 2 (0..1)
uniform float uT;       // phase
uniform float uK;       // ring spacing, css px
uniform float uReach;   // radius (css px) the rings have spread to
uniform float uFar;     // fall-off radius
uniform float uAlpha;
uniform float uLocal;  // how far the cursor's waves carry
uniform vec3 uCol;
out vec4 o;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  float d1 = distance(p, uS1);
  float d2 = distance(p, uS2);
  float k = 6.2831853 / uK;
  float g2 = uW2 * exp(-d2 / uLocal);
  float f = sin(k * d1 - uT) + g2 * 1.15 * sin(k * d2 - uT * 1.3);
  float w = fwidth(f);
  float line = 1.0 - smoothstep(0.35 * w, 1.35 * w, abs(f));
  // every fourth ring a little stronger
  float major = 0.55 + 0.45 * smoothstep(0.6, 1.0, cos((k * d1 - uT) * 0.25));
  float e1 = smoothstep(uReach, uReach - uK * 3.0, d1) * exp(-d1 / uFar);
  float e2 = g2 * 1.2;
  float env = clamp(max(e1, e2) * 1.25, 0.0, 1.0);
  // keep the very centre of a source clean
  env *= smoothstep(uK * 0.6, uK * 2.2, d1) * mix(1.0, smoothstep(uK * 0.3, uK * 1.4, d2), g2);
  float a = line * env * uAlpha * mix(major, 1.0, g2) * (1.0 + g2 * 0.6);
  o = vec4(uCol * a, a);
}`;

export type RingParams = {
  s1: [number, number];
  s2: [number, number];
  w2: number;
  t: number;
  reach: number;
};

export class Rings {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private w = 0;
  private h = 0;
  private dpr = 1;
  constructor(canvas: HTMLCanvasElement, private opts: { col: [number, number, number]; alpha: number; spacing: number; far: number; maxDpr: number; local: number }) {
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
    for (const n of ['uRes', 'uDpr', 'uS1', 'uS2', 'uW2', 'uT', 'uK', 'uReach', 'uFar', 'uAlpha', 'uCol', 'uLocal']) this.u[n] = gl.getUniformLocation(pr, n);
    gl.uniform3fv(this.u.uCol, opts.col);
  }
  resize(w: number, h: number) {
    if (!this.gl) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(devicePixelRatio || 1, this.opts.maxDpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }
  render(p: RingParams) {
    const gl = this.gl;
    if (!gl) return;
    const u = this.u;
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform1f(u.uDpr, this.dpr);
    gl.uniform2f(u.uS1, p.s1[0], p.s1[1]);
    gl.uniform2f(u.uS2, p.s2[0], p.s2[1]);
    gl.uniform1f(u.uW2, p.w2);
    gl.uniform1f(u.uT, p.t);
    gl.uniform1f(u.uK, this.opts.spacing);
    gl.uniform1f(u.uReach, p.reach);
    gl.uniform1f(u.uFar, this.opts.far);
    gl.uniform1f(u.uAlpha, this.opts.alpha);
    gl.uniform1f(u.uLocal, this.opts.local);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
