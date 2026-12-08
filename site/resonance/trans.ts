// The one page transition: the next section's colour arrives as a ripple from the centre of
// the screen (a growing disc with a fringe of thin rings at its edge). When it has covered
// everything, the next section is shown underneath and its content makes its entrance.

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform float uP;
uniform vec3 uCol;
uniform vec3 uRim;
out vec4 o;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 c = uRes * 0.5;
  float R = length(uRes) * 0.5 + 2.0;
  float r = distance(p, c) / R;
  float n = 34.0;
  float bandPx = R / n;
  float w = 0.26;
  float F = uP * (1.0 + w);
  float b = floor(r * n);
  float loc = fract(r * n);
  float q = clamp((F - (b + 0.5) / n) / w, 0.0, 1.0);
  q = q * q * (3.0 - 2.0 * q);
  float half_ = abs(loc - 0.5) * 2.0;
  float edge = (q - half_) * bandPx * 0.5;
  float m = clamp(edge + 0.5 + step(0.999, q), 0.0, 1.0) * step(0.0001, q);
  float rim = (q > 0.0 && q < 0.999) ? (1.0 - smoothstep(0.0, 1.3, abs(edge))) * (1.0 - q) : 0.0;
  if (uP >= 1.0) { m = 1.0; rim = 0.0; }
  vec3 col = mix(uCol, uRim, rim * 0.8);
  float a = max(m, rim * 0.6);
  o = vec4(col * a, a);
}`;

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

export class Ripple {
  private gl: WebGL2RenderingContext | null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private w = 0;
  private h = 0;
  private dpr = 1;
  private shown = false;
  constructor(readonly canvas: HTMLCanvasElement, private maxDpr: number) {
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
    for (const n of ['uRes', 'uDpr', 'uP', 'uCol', 'uRim']) this.u[n] = gl.getUniformLocation(pr, n);
    canvas.style.visibility = 'hidden';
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
  /** p in 0..1; outside that range the layer is hidden. */
  render(p: number, col: string, rim: string) {
    const gl = this.gl;
    const on = p > 0 && p < 1;
    if (on !== this.shown) {
      this.shown = on;
      this.canvas.style.visibility = on ? '' : 'hidden';
    }
    if (!gl || !on) return;
    gl.uniform2f(this.u.uRes, this.w, this.h);
    gl.uniform1f(this.u.uDpr, this.dpr);
    gl.uniform1f(this.u.uP, p);
    gl.uniform3fv(this.u.uCol, hex(col));
    gl.uniform3fv(this.u.uRim, hex(rim));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
