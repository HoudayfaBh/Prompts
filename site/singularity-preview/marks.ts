import { GL, Prog, Tex } from './gl';

/** The moth: the attractor's line, two lives run along it, and the wings. All of it is folded about the same axis. */
const N = 15000, TAIL = 1700, DT = 0.007, S = 10, R = 28, B = 8 / 3;
export type P3 = [number, number, number];
export const step = (p: P3, dt = DT): P3 => {
  const f = (x: number, y: number, z: number): P3 => [S * (y - x), x * (R - z) - y, x * y - B * z], [x, y, z] = p;
  const a = f(x, y, z), b = f(x + a[0] * dt / 2, y + a[1] * dt / 2, z + a[2] * dt / 2), c = f(x + b[0] * dt / 2, y + b[1] * dt / 2, z + b[2] * dt / 2), d = f(x + c[0] * dt, y + c[1] * dt, z + c[2] * dt);
  return [x + dt / 6 * (a[0] + 2 * b[0] + 2 * c[0] + d[0]), y + dt / 6 * (a[1] + 2 * b[1] + 2 * c[1] + d[1]), z + dt / 6 * (a[2] + 2 * b[2] + 2 * c[2] + d[2])];
};
const PROJ = `uniform vec2 uRes,uC;uniform float uS,uRot,uFold;
vec2 proj(vec3 p){float c=cos(uRot),s=sin(uRot);float x=p.x*c-p.y*s,f=uFold,k=1./(1.-abs(x)*.03*sin(f)*.35);return vec2(x*cos(f),p.z-24.)*k*uS+uC;}
vec4 clip(vec2 p){return vec4(p/uRes*2.-1.,0.,1.);}
vec4 seg(vec2 a,vec2 b,float w,out float e){vec2 d=b-a;float l=length(d);d=l>1e-4?d/l:vec2(1.,0.);vec2 n=vec2(-d.y,d.x);float s=float(gl_VertexID&1)*2.-1.;float t=float(gl_VertexID>>1);e=s*(w+1.);return clip(mix(a-d*.3,b+d*.3,t)+n*s*(w+1.));}`;
const LINE_VS = `${PROJ}layout(location=0) in vec4 a0;layout(location=1) in vec4 a1;uniform float uW,uDraw;out float e,al;out float w;void main(){w=uW;gl_Position=seg(proj(a0.xyz),proj(a1.xyz),uW,e);al=.34*step(a0.w,uDraw);}`;
const TRAIL_VS = `${PROJ}layout(location=0) in vec3 a0;layout(location=1) in vec3 a1;uniform float uW,uN;out float e,al;out float w;void main(){float t=float(gl_InstanceID)/uN;w=uW*(.35+.65*t);gl_Position=seg(proj(a0),proj(a1),w,e);al=smoothstep(0.,.35,t);}`;
const LINE_FS = `in float e,al;in float w;out vec4 o;uniform vec3 uInk;uniform float uA;void main(){float a=al*uA*(1.-smoothstep(w-.5,w+.9,abs(e)));o=vec4(uInk*a,a);}`;
/* Half a moth, turned about the body. */
const WING_VS = `uniform vec2 uRes,uC,uSize;uniform float uSide,uFlap,uTilt;out vec2 q;void main(){vec2 t=vec2(gl_VertexID&1,gl_VertexID>>1);q=vec2(.5+uSide*t.x*.5,t.y);float x=t.x*uSize.x*.5,z=x*sin(uFlap)/uSize.x;vec2 p=vec2(uSide*x*cos(uFlap),(t.y-.5)*uSize.y);float k=1./(1.-z*1.1);float c=cos(uTilt),s=sin(uTilt);p=mat2(c,s,-s,c)*p;vec2 ndc=(uC+p*k)/uRes*2.-1.;gl_Position=vec4(ndc/k,0.,1./k);}`;
const WING_FS = `in vec2 q;out vec4 o;uniform sampler2D tMoth;uniform float uA,uShade;void main(){vec4 c=texture(tMoth,q);o=vec4(c.rgb*uShade,c.a)*uA;}`;

export class Marks {
  private line: Prog; private trail: Prog; private wing: Prog; private vL: WebGLVertexArrayObject; private vT: [WebGLVertexArrayObject, WebGLBuffer][]; private empty: WebGLVertexArrayObject; private pts: Float32Array; private heads: P3[] = []; tails: P3[][] = [[], []]; rot = 0; now = 0; starts: [number, number] = [0, 0]; moth?: Tex; agree = 0;
  constructor(private c: GL) {
    const g = c.gl; this.line = c.program(LINE_FS, LINE_VS); this.trail = c.program(LINE_FS, TRAIL_VS); this.wing = c.program(WING_FS, WING_VS); this.empty = g.createVertexArray()!;
    const d = this.pts = new Float32Array(N * 4); let p: P3 = [0.5, 1, 22]; for (let i = 0; i < 1500; i++) p = step(p); for (let i = 0; i < N; i++) { d.set([...p, i / N], i * 4); p = step(p); }
    const b = g.createBuffer()!; this.vL = g.createVertexArray()!; g.bindVertexArray(this.vL); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW);
    for (const [l, o] of [[0, 0], [1, 16]]) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 4, g.FLOAT, false, 16, o); g.vertexAttribDivisor(l, 1); }
    this.vT = [0, 1].map(() => { const v = g.createVertexArray()!, b = g.createBuffer()!; g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, TAIL * 12, g.DYNAMIC_DRAW); for (const [l, o] of [[0, 0], [1, 12]]) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 3, g.FLOAT, false, 12, o); g.vertexAttribDivisor(l, 1); } return [v, b] as [WebGLVertexArrayObject, WebGLBuffer]; });
    this.begin();
  }
  check() { this.line.check(); this.trail.check(); this.wing.check(); }
  /** Two lives that differ in the fourth decimal place. */
  begin(at?: P3) {
    const a: P3 = at ? [...at] : [0.506127, 0.8, 22], b: P3 = [...a]; b[0] = Math.trunc(a[0] * 1000) / 1000; if (Math.abs(a[0] - b[0]) < 2e-5) b[0] += 2.7e-4; this.heads = [a, b]; this.tails = [[a], [b]]; this.starts = [a[0], b[0]];
  }
  /** The point of the line nearest to a place on the screen. */
  pick(x: number, y: number, c: [number, number], scale: number) {
    const co = Math.cos(this.rot), s = Math.sin(this.rot); let best = 1e18, at = 0; for (let i = 0; i < N; i += 3) { const k = i * 4, px = (this.pts[k] * co - this.pts[k + 1] * s) * scale + c[0], py = (this.pts[k + 2] - 24) * scale + c[1], d = (px - x) ** 2 + (py - y) ** 2; if (d < best) { best = d; at = k; } }
    return [this.pts[at], this.pts[at + 1], this.pts[at + 2]] as P3;
  }
  update(dt: number) { this.now += dt; this.rot = -0.32 + Math.sin(this.now * 0.13) * 0.16; const n = Math.min(5, Math.round(dt * 60 * 3)); for (let s = 0; s < n; s++) for (let k = 0; k < 2; k++) { this.heads[k] = step(this.heads[k]); this.tails[k].push(this.heads[k]); if (this.tails[k].length > TAIL) this.tails[k].shift(); } }
  draw(w: number, h: number, dpr: number, o: { c: [number, number]; scale: number; draw: number; line: number; trails: number; mothW: number; mothC: [number, number]; mothA: number; flap: number; tilt: number; fold: number }) {
    const g = this.c.gl; g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); const U = { uRes: [w, h], uC: o.c, uS: o.scale, uRot: this.rot, uFold: o.fold };
    if (this.moth && o.mothA > 0.003) { g.bindVertexArray(this.empty); for (const s of [-1, 1]) { this.wing.use({ uRes: [w, h], uC: o.mothC, uSize: [o.mothW, o.mothW * this.moth.h / this.moth.w], uSide: s, uFlap: o.flap, uTilt: o.tilt, uA: o.mothA, uShade: 1 - 0.35 * Math.abs(Math.sin(o.flap)) * (s > 0 ? 1 : 0.5), tMoth: this.moth }); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); } }
    if (o.line > 0.004) { this.line.use({ ...U, uInk: [0.043, 0.043, 0.043], uW: 0.42 * dpr, uDraw: o.draw, uA: o.line }); g.bindVertexArray(this.vL); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, N - 1); }
    if (o.trails > 0.01) for (const k of [1, 0]) { const t = this.tails[k], n = t.length; if (n < 3) continue; const f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set(t[i], i * 3); g.bindBuffer(g.ARRAY_BUFFER, this.vT[k][1]); g.bufferSubData(g.ARRAY_BUFFER, 0, f); this.trail.use({ ...U, uInk: k ? [0.93, 0.25, 0.1] : [0.02, 0.02, 0.02], uW: (k ? 1.9 : 1.5) * dpr, uN: n, uA: o.trails }); g.bindVertexArray(this.vT[k][0]); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n - 1); }
    g.disable(g.BLEND);
  }
}
