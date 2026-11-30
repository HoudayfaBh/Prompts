import { fullVS, ripFS } from './glsl';
import type { GL, Program, Target } from './gl';
/** A shallow tray of water the size of the screen. The chart bends its engraved lines by it. */
export class Ripple {
  private a?: Target; private b?: Target; private p: Program; on: boolean; private drops: number[] = []; w = 256; h = 160; private blank: WebGLTexture;
  constructor(private gl: GL) { this.on = gl.floats; this.p = gl.program(fullVS, ripFS); this.blank = gl.image(new ImageData(1, 1)); }
  resize(asp: number) { if (!this.on) return; const h = Math.round(asp > 1 ? 256 / asp * 1.2 : 300), w = Math.round(h * asp); if (w === this.w && h === this.h && this.a) return; this.w = w; this.h = h; this.gl.drop(this.a); this.gl.drop(this.b); this.a = this.gl.target(w, h, true); this.b = this.gl.target(w, h, true); }
  get tex() { return this.a?.t ?? this.blank; }
  drop(x: number, y: number, r: number, s: number) { if (this.drops.length < 16) this.drops.push(x, 1 - y, r, s); }
  step(move: [number, number]) {
    if (!this.on || !this.a || !this.b) return; const g = this.gl.g; g.disable(g.BLEND); this.gl.use(this.p);
    for (let k = 0; k < 2; k++) { const t: Target = this.b!; this.gl.to(t); this.p.set('uS', this.a!.t); this.p.set('uRes', [this.w, this.h]); this.p.set('uTexel', [1 / this.w, 1 / this.h]); this.p.set('uAsp', this.w / this.h); this.p.set('uMove', k ? [0, 0] : move); const d = new Float32Array(16); if (!k) d.set(this.drops.slice(0, 16)); for (let i = 2; i < 16; i += 4) d[i] ||= 1; this.p.set('uDrop', d); this.gl.quad(); this.b = this.a; this.a = t; }
    this.drops = []; g.enable(g.BLEND);
  }
}
