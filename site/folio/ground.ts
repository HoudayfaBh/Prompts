import { GROUND_FS, GROUND_VS } from './glsl';
import { damp } from './util';

type RGB = [number, number, number];
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
/** dark core, glow, highlight, light, far corner */
export const HOUSE = ['#12040d', '#e8380f', '#ff8a4c', '#fff0e2', '#5a3cff'] as const;

/** The lit room behind the page: one small shader, seen through every window. */
export class Ground {
  private gl: WebGLRenderingContext | null; private u: Record<string, WebGLUniformLocation | null> = {};
  private c: RGB[] = HOUSE.map(rgb); private to: RGB[] = HOUSE.map(rgb); lift = 0; glow = 0; ring = { x: .5, y: .5, t: 9 }; frameSkip = false; private skip = false; private mode = 0; private toMode = 0; private key = '';
  private px = .5; private py = .5;
  constructor(private el: HTMLCanvasElement) {
    const gl = (this.gl = el.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' }));
    if (!gl) return;
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, GROUND_VS], [gl.FRAGMENT_SHADER, GROUND_FS]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRes', 'uPtr', 'uT', 'uMode', 'uLift', 'c0', 'c1', 'c2', 'c3', 'c4', 'uFish', 'uRing', 'uGlow']) this.u[n] = gl.getUniformLocation(p, n);
  }
  resize(w: number, h: number) { const k = Math.min(1, (this.frameSkip ? 360 : 1100) / w); this.el.width = Math.round(w * k); this.el.height = Math.round(h * k); this.gl?.viewport(0, 0, this.el.width, this.el.height); }
  /** `now` skips the cross-fade: the window that wants it is only just coming into view. */
  tint(t: readonly string[], mode: number, now = false) {
    const k = t.join() + mode; if (k === this.key) return; this.key = k;
    this.to = t.map(rgb); this.toMode = mode; if (now) { this.c = t.map(rgb); this.mode = mode; }
  }
  draw(dt: number, t: number, ptr: [number, number], fish: [number, number, number]) {
    const gl = this.gl; if (!gl) return; this.ring.t += dt;
    if (this.frameSkip) { this.skip = !this.skip; if (this.skip) return; dt *= 2; } // phones: every other frame is plenty for light this slow
    this.c.forEach((c, i) => c.forEach((_, j) => { c[j] = damp(c[j], this.to[i][j], 3.4, dt); })); this.mode = damp(this.mode, this.toMode, 3.4, dt);
    this.px = damp(this.px, ptr[0], 2, dt); this.py = damp(this.py, ptr[1], 2, dt);
    gl.uniform2f(this.u.uRes, this.el.width, this.el.height); gl.uniform2f(this.u.uPtr, this.px, this.py); gl.uniform1f(this.u.uT, t); gl.uniform1f(this.u.uMode, this.mode); gl.uniform1f(this.u.uLift, this.lift);
    this.c.forEach((c, i) => gl.uniform3f(this.u[`c${i}`], c[0], c[1], c[2])); gl.uniform3f(this.u.uFish, fish[0], fish[1], fish[2]);
    gl.uniform4f(this.u.uRing, this.ring.x, this.ring.y, this.ring.t, Math.max(0, 1 - this.ring.t / 1.35) ** 1.5); gl.uniform1f(this.u.uGlow, this.glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
