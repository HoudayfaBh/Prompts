// Paper ribbons printed with headlines, pouring out of the loudspeaker horns.
// Each ribbon is a strip built on the CPU every frame along a path whose heading
// curls (two sines + a flutter that grows toward the tail) and slowly falls.
// The strip twists: where cos(twist) < 0 the blank back of the paper shows.

const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));

export type Horn = { x: number; y: number; dx: number; dy: number };

const MESSAGES = [
  'BREAKING ■ 14 NEW MESSAGES ■ YOU WON’T BELIEVE WHAT HAPPENED NEXT ■ LIVE NOW ■ ',
  'LAST CHANCE ■ 73% OFF ENDS TONIGHT ■ DON’T MISS THIS ■ SOMEONE MENTIONED YOU ■ ',
  'TRENDING ■ AUTOPLAY IN 3 ■ RECOMMENDED FOR YOU ■ 241 UNREAD ■ JUST IN ■ ',
  'URGENT ■ UPDATE AVAILABLE ■ ONLY 2 LEFT ■ YOUR WEEK IN REVIEW ■ REPLY NOW ■ ',
  'EVERYONE IS TALKING ABOUT THIS ■ 9 PEOPLE VIEWED YOUR PROFILE ■ STREAK ENDS SOON ■ ',
  'NEW EPISODE ■ FLASH SALE ■ HAVE YOU SEEN THIS? ■ 38 NOTIFICATIONS ■ BREAKING ■ ',
  'TAP TO SEE MORE ■ YOU MISSED 12 CALLS ■ WAIT FOR IT ■ GOING VIRAL ■ ',
  'READ THIS BEFORE IT’S DELETED ■ LIVE ■ 1 NEW FOLLOWER ■ LIMITED TIME ■ ',
];
const ROW = 64;
const TEXW = 2048;

const VS = `#version 300 es
in vec2 aPos; in vec2 aUv; in float aFace;
uniform vec2 uRes;
out vec2 vUv; out float vFace;
void main() {
  vUv = aUv; vFace = aFace;
  vec2 p = aPos / uRes * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 vUv; in float vFace;
uniform sampler2D uTex; uniform vec3 uPaper; uniform float uRow; uniform float uRows;
out vec4 o;
void main() {
  float front = step(0.0, vFace);
  float lit = 0.72 + 0.28 * abs(vFace);
  vec3 paper = uPaper * mix(0.86, lit, front);
  float ink = front * texture(uTex, vec2(vUv.x, (uRow + clamp(vUv.y, 0.04, 0.96)) / uRows)).a;
  float edge = smoothstep(0.0, 0.07, vUv.y) * smoothstep(1.0, 0.93, vUv.y);
  vec3 c = mix(paper, vec3(0.06, 0.06, 0.07), ink);
  c *= mix(0.55, 1.0, edge);
  o = vec4(c, 1.0);
}`;

type Rib = {
  horn: Horn | null; // null = comes in from off-screen in the late surge
  ox: number; oy: number; phi0: number;
  seed: number; w: number; paper: [number, number, number]; row: number;
  len: number; delay: number; speed: number; twist: number;
  a1: number; f1: number; a2: number; f2: number; g: number;
};

const YEL: [number, number, number] = [0.89, 1.0, 0.12];
const PAP: [number, number, number] = [0.96, 0.95, 0.91];

export class Ribbons {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private buf: WebGLBuffer;
  private tex: WebGLTexture;
  private data = new Float32Array(1);
  private ribs: Rib[] = [];
  private u: Record<string, WebGLUniformLocation | null> = {};
  private w = 1;
  private h = 1;
  ready = false;

  constructor(private canvas: HTMLCanvasElement, private lite: boolean) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true })!;
    this.gl = gl;
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aUv'); gl.bindAttribLocation(p, 2, 'aFace');
    gl.linkProgram(p);
    this.prog = p;
    for (const n of ['uRes', 'uTex', 'uPaper', 'uRow', 'uRows']) this.u[n] = gl.getUniformLocation(p, n);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16);
    this.tex = gl.createTexture()!;
  }

  /** Print the headline rows once the mono face has loaded. */
  atlas() {
    const c = document.createElement('canvas');
    c.width = TEXW; c.height = ROW * MESSAGES.length;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000';
    x.font = '600 30px "Geist Mono", monospace';
    x.textBaseline = 'middle';
    MESSAGES.forEach((m, i) => {
      let s = m;
      while (x.measureText(s + m).width < TEXW) s += m;
      // stretch the run so it tiles exactly across the texture width
      const tw = x.measureText(s).width;
      x.save(); x.translate(0, i * ROW + ROW / 2 + 1); x.scale(TEXW / tw, 1); x.fillText(s, 0, 0); x.restore();
    });
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    this.ready = true;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  /** Horns in CSS px of the canvas. Ribbons per horn + a late surge from the edges. */
  setHorns(horns: Horn[]) {
    const R = (a: number, b: number) => a + Math.random() * (b - a);
    const ribs: Rib[] = [];
    const scale = Math.min(1.25, Math.max(0.7, this.w / 1440));
    horns.forEach((hn, i) => {
      if (this.lite && i % 3 === 2) return;
      ribs.push({
        horn: hn, ox: hn.x, oy: hn.y, phi0: Math.atan2(hn.dy, hn.dx),
        seed: R(0, 100), w: R(28, 42) * scale, paper: i % 3 === 1 ? PAP : YEL, row: i % MESSAGES.length,
        len: R(1500, 2600) * scale, delay: 0.015 + (i % 6) * 0.03 + R(0, 0.02), speed: R(60, 110), twist: R(1 / 520, 1 / 300),
        a1: R(0.0045, 0.009) * (Math.random() < 0.5 ? -1 : 1), f1: R(1 / 220, 1 / 120), a2: R(0.002, 0.004), f2: R(1 / 70, 1 / 40), g: R(0.0005, 0.0011),
      });
    });
    // The surge: more tape blows in from the edges as the noise peaks.
    const edge = this.lite ? 3 : 7;
    for (let k = 0; k < edge; k++) {
      const side = k % 3; // 0 left, 1 top, 2 bottom-left
      const ox = side === 0 ? -60 : side === 1 ? R(0.05, 0.6) * this.w : R(-40, 0.3 * this.w);
      const oy = side === 0 ? R(0.1, 0.8) * this.h : side === 1 ? -60 : this.h + 60;
      const phi0 = side === 0 ? R(-0.4, 0.4) : side === 1 ? R(1.2, 1.9) : R(-1.4, -0.8);
      ribs.push({
        horn: null, ox, oy, phi0, seed: R(0, 100), w: R(34, 54) * scale, paper: k % 2 ? PAP : YEL, row: (k + 3) % MESSAGES.length,
        len: R(1800, 2800) * scale, delay: 0.48 + k * 0.035, speed: R(90, 150), twist: R(1 / 600, 1 / 340),
        a1: R(0.004, 0.008) * (Math.random() < 0.5 ? -1 : 1), f1: R(1 / 260, 1 / 140), a2: R(0.002, 0.0035), f2: R(1 / 70, 1 / 45), g: R(0.0002, 0.0006),
      });
    }
    this.ribs = ribs;
  }

  /** p: progress through the overload section, t: seconds. */
  draw(t: number, p: number) {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.ready) return;
    const DS = 7;
    const perRib = 460;
    const need = this.ribs.length * perRib * 2 * 5;
    if (this.data.length < need) this.data = new Float32Array(need);
    const d = this.data;
    const spans: [number, number, Rib][] = [];
    let o = 0;
    const surge = Math.max(0, Math.min(1, (p - 0.45) / 0.35));
    for (const r of this.ribs) {
      const k = Math.max(0, Math.min(1, (p - r.delay) / 0.42));
      const grow = 1 - Math.pow(1 - k, 2.2);
      const L = r.len * grow;
      if (L < 4) continue;
      const n = Math.min(perRib, Math.ceil(L / DS) + 1);
      const ds = L / (n - 1);
      let x = r.ox, y = r.oy, phi = r.phi0;
      const flow = t * r.speed * (1 + surge * 1.6);
      const texLen = TEXW * (r.w / ROW); // px of ribbon per texture repeat
      const start = o;
      for (let i = 0; i < n; i++) {
        const s = i * ds;
        const tail = Math.min(1, s / 500);
        const kappa = r.a1 * Math.sin(s * r.f1 + r.seed)
          + r.a2 * Math.sin(s * r.f2 + r.seed * 2.3 - t * 0.7)
          + 0.0032 * tail * Math.sin(s / 95 - t * 1.9 + r.seed);
        if (i > 0) {
          phi += kappa * ds;
          // gravity: turn slowly toward straight down
          phi += r.g * Math.sin(Math.PI / 2 - phi) * ds * tail;
          x += Math.cos(phi) * ds; y += Math.sin(phi) * ds;
        }
        const tw = clamp1(Math.cos(s * r.twist + r.seed + t * 0.55) * 0.85 + 0.3);
        const face = Math.abs(tw) < 0.06 ? (tw < 0 ? -0.06 : 0.06) : tw;
        const head = Math.min(1, 0.45 + s / 60);
        const hw = r.w * 0.5 * face * head;
        const nx = -Math.sin(phi), ny = Math.cos(phi);
        const u = (s - flow) / texLen;
        d[o++] = x + nx * hw; d[o++] = y + ny * hw; d[o++] = u; d[o++] = 1; d[o++] = face;
        d[o++] = x - nx * hw; d[o++] = y - ny * hw; d[o++] = u; d[o++] = 0; d[o++] = face;
      }
      spans.push([start / 5, (o - start) / 5, r]);
    }
    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, o), gl.STREAM_DRAW);
    gl.uniform2f(this.u.uRes, this.w, this.h);
    gl.uniform1f(this.u.uRows, MESSAGES.length);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(this.u.uTex, 0);
    for (const [first, count, r] of spans) {
      gl.uniform3fv(this.u.uPaper, r.paper);
      gl.uniform1f(this.u.uRow, r.row);
      gl.drawArrays(gl.TRIANGLE_STRIP, first, count);
    }
  }
}
