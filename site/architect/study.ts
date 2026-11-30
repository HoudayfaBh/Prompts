import * as THREE from 'three';
import type { Drawing } from './drawing';
import { AXIS, CHROME, MARBLE, R, type Sculpture } from './sculpture';
import { Spring, clamp, damp, lerp, ss, sss } from './util';

/** how long the exposure takes, in seconds */
const END = 4.3;
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), ID = new THREE.Quaternion();
/** where the middle of a part's skin is turned when it is taken out: right, a little up, a little away */
const FACE = new THREE.Vector3(0.66, -0.30, -0.12).normalize();
const v = new THREE.Vector3(), w = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
export type Mode = 'off' | 'opening' | 'on' | 'closing';

/** The second room: the same sphere on paper. It owns no pictures, only where everything is and what the visitor is doing to it. */
export class Study {
  mode: Mode = 'off'; T = 0; front = 0; burn = 1; flat = 0; grow = 0; draw = 0; bend = 1; apart = 0; fade = 1;
  /** 0 whole, 1 apart, 2 unrolled */
  at = 0; private s = new Spring(0, 15, 7.7); get s01() { return this.s.x; }
  readonly origin = new THREE.Vector2(); readonly lens = new THREE.Vector3(); readonly mid = new THREE.Vector2(); size = R; spin = 0;
  hover = -1; cut = -1; focus = -1; focusK = 0; cutK = 0; private shownCut = -1; private shownFocus = -1; get focused() { return this.shownFocus; } get cutShown() { return this.shownCut; }
  private drag = new THREE.Quaternion(); private dragV = new THREE.Vector2(); dragging = false; private dragAt = new THREE.Vector2(); private moved = 0; private pend: number | null = null;
  private ptr = new THREE.Vector2(); private over = false; onUI = false; touch = false; private wheelT = 0; private wheelS = 0; private idle = 0; private aspect = 1.6; private w = 1; private h = 1;
  private qA = new THREE.Quaternion(); private qU = new THREE.Quaternion(); private ray = new THREE.Raycaster(); private reach: number[]; private calm: boolean;
  on: { mode(m: Mode): void; state(i: number): void; hover(i: number): void; focus(i: number): void; cut(i: number): void } = { mode() {}, state() {}, hover() {}, focus() {}, cut() {} };

  constructor(readonly work: Sculpture, readonly drawing: Drawing, reduced: boolean) {
    this.calm = reduced;
    const up = new THREE.Quaternion().setFromUnitVectors(AXIS, Y);
    this.qA.setFromAxisAngle(X, 0.36).multiply(up); this.qU.setFromAxisAngle(X, Math.PI / 2).multiply(up);
    this.reach = work.pieces.map((p) => { const a = p.mesh.geometry.getAttribute('position'); let m = 0; for (let i = 0; i < a.count; i += 3) m = Math.max(m, v.fromBufferAttribute(a, i).distanceTo(p.c)); return m; });
  }
  get active() { return this.mode !== 'off'; }
  /** how much of the screen is paper */
  get done() { return this.T >= END; }
  resize(W: number, H: number) { this.w = W; this.h = H; this.aspect = W / H; }

  open(x: number, y: number) { if (this.mode !== 'off') return; this.origin.set(x, y); this.T = 0; this.at = 0; this.s.x = this.s.v = 0; this.spin = 0; this.drag.identity(); this.dragV.set(0, 0); this.set('opening'); this.on.state(0); }
  close() { if (this.mode !== 'on' && this.mode !== 'opening') return; this.unfocus(); this.cut = -1; this.setHover(-1); this.origin.copy(this.mid); this.go(0, true); this.set('closing'); }
  private set(m: Mode) { this.mode = m; this.on.mode(m); }
  go(i: number, quiet = false) { i = clamp(Math.round(i), 0, 2); this.unfocus(); if (i !== this.at) { this.at = i; if (!quiet) this.on.state(i); } }
  unfocus() { if (this.focus >= 0) { this.focus = -1; this.on.focus(-1); } }
  pick(i: number) { if (this.mode !== 'on' || i === this.focus) return; if (this.at === 2) { this.at = 1; this.on.state(1); } this.focus = i; this.focusT = 0; this.on.focus(i); }
  setCut(i: number) { if (this.mode !== 'on') i = -1; if (i === this.cut) return; this.cut = i; if (i >= 0) this.shownCut = i; this.on.cut(i); }
  private setHover(i: number) { if (i !== this.hover) { this.hover = i; this.on.hover(i); } }

  move(px: number, py: number, touch: boolean) {
    this.ptr.set((px / this.w * 2 - 1) * this.aspect, 1 - (py / this.h) * 2); this.over = true; this.touch = touch; this.idle = 0;
    if (!this.dragging) return; const dx = this.ptr.x - this.dragAt.x, dy = this.ptr.y - this.dragAt.y; this.dragAt.copy(this.ptr); this.moved += Math.hypot(dx, dy);
    if (this.moved < 0.012) return; const k = 1 / Math.max(this.size, 0.2); this.turn(dx * k, dy * k); this.dragV.set(dx * k, dy * k);
  }
  private turn(ax: number, ay: number) { this.drag.premultiply(q1.setFromAxisAngle(Y, ax)).premultiply(q1.setFromAxisAngle(X, -ay)).normalize(); }
  /** returns true if the press was kept */
  press(px: number, py: number, touch: boolean) { this.move(px, py, touch); if (this.mode !== 'on') return; this.dragging = true; this.moved = 0; this.dragAt.copy(this.ptr); this.dragV.set(0, 0); }
  release() {
    if (!this.dragging) return; this.dragging = false;
    if (this.moved < 0.02) { this.dragV.set(0, 0); this.look(); if (this.hover >= 0 && this.hover !== this.focus) this.pick(this.hover); else if (this.hover < 0) this.unfocus(); }
    if (this.touch) { this.over = false; this.setHover(-1); }
  }
  leave() { this.over = false; this.dragging = false; this.setHover(-1); }
  wheel(dy: number) {
    if (this.mode !== 'on') return; this.unfocus(); if (this.wheelT <= 0) this.wheelS = this.at; this.wheelT = 0.20; this.idle = 0;
    this.wheelS = clamp(this.wheelS + clamp(dy, -160, 160) * 0.0021, -0.62, 2);
    if (this.wheelS <= -0.6) { this.wheelT = 0; this.wheelS = 0; this.pend = null; this.close(); return; }
    this.pend = this.wheelS; const n = clamp(Math.round(this.wheelS), 0, 2); if (n !== this.at) { this.at = n; this.on.state(n); }
  }

  /** which part is under the pointer */
  private look(cam?: THREE.Camera) {
    if (cam) this.lastCam = cam; const c = this.lastCam; if (!c || !this.over || this.onUI || this.mode !== 'on') { if (!this.dragging) this.setHover(-1); return; }
    const P = this.work.pieces, hub = this.work.shared.uHub.value as THREE.Vector3; this.ray.setFromCamera(new THREE.Vector2(this.ptr.x / this.aspect, this.ptr.y), c as THREE.PerspectiveCamera); const { origin: o, direction: d } = this.ray.ray;
    let best = -1;
    if (this.bend < 0.4) {
      const t = (hub.z - o.z) / d.z; v.copy(o).addScaledVector(d, t).sub(hub); const rho = Math.hypot(v.x, v.y), th = 2 * Math.atan(rho / (2 * this.size)), e = rho > 1e-6 ? Math.sin(th) / rho : 0;
      w.set(v.x * e, v.y * e, Math.cos(th)).applyQuaternion(q1.copy(this.work.rot).invert()).multiplyScalar(R * 0.9999);
      best = P.findIndex((p) => p.planes.every((k) => k.n.dot(w) <= k.d + 1e-7));
    } else if (this.bend > 0.9) {
      v.copy(o).applyMatrix4(this.work.inv); w.copy(d).transformDirection(this.work.inv); let near = 1e9;
      P.forEach((p, i) => {
        if (this.drawing.vis[i] < 0.5) return; const ox = v.x - p.pos.x, oy = v.y - p.pos.y, oz = v.z - p.pos.z, b = ox * w.x + oy * w.y + oz * w.z, disc = b * b - (ox * ox + oy * oy + oz * oz - R * R); if (disc <= 0) return;
        let lo = -b - Math.sqrt(disc), hi = -b + Math.sqrt(disc);
        for (const k of p.planes) { const den = k.n.dot(w), num = k.d - (k.n.x * ox + k.n.y * oy + k.n.z * oz); if (Math.abs(den) < 1e-9) { if (num < 0) { hi = lo - 1; break; } } else if (den > 0) hi = Math.min(hi, num / den); else lo = Math.max(lo, num / den); }
        if (hi > lo && lo < near) { near = lo; best = i; }
      });
    }
    this.setHover(best);
  }
  private lastCam: THREE.Camera | null = null; private focusT = 0;

  step(dt: number, cam: THREE.PerspectiveCamera, gs: number) {
    if (!this.active) return;
    const W = this.work, a = this.aspect, port = a < 0.8;
    // ---- the exposure
    if (this.mode === 'opening') { this.T = Math.min(END, this.T + dt * (this.calm ? 3 : 1)); if (this.T >= END) this.set('on'); }
    else if (this.mode === 'closing' && Math.abs(this.s.x) < 0.04 && this.focusK < 0.05) { this.T = Math.max(0, this.T - dt * (this.calm ? 3 : 1.12)); }
    const T = this.T;
    this.front = 4.6 * Math.pow(clamp((T - 0.10) / 3.4), 2.15); this.burn = ss(0, 0.2, T) * (1 - ss(2.9, 3.5, T));
    this.flat = sss(0.7, 3.6, T); this.grow = sss(1.75, 4.0, T); this.draw = ss(0.35, 4.1, T);
    // ---- whole, apart, unrolled
    if (this.wheelT > 0) { this.wheelT -= dt; if (this.wheelT <= 0) this.pend = null; }
    const s = this.s.to(this.pend !== null ? clamp(this.pend, -0.12, 2) : this.at, dt);
    this.apart = sss(0.04, 0.96, s) * (1 - sss(1.04, 1.44, s)); const x = sss(1.42, 2.0, s); this.bend = Math.max(0.0016, Math.pow(Math.max(0, 1 - x), 1.55)); if (x <= 0) this.bend = 1;
    this.fade = 1 - ss(0.06, 0.5, Math.abs(s));
    this.focusK = damp(this.focusK, this.focus >= 0 ? 1 : 0, this.focus >= 0 ? 4.2 : 5, dt); if (this.focus >= 0) this.shownFocus = this.focus;
    this.cutK = damp(this.cutK, this.cut >= 0 ? 1 : 0, 9, dt);
    const fk = ss(0, 1, this.focusK), F = this.shownFocus >= 0 ? W.pieces[this.shownFocus] : null;
    // ---- how it lies
    this.idle += dt; if (!this.dragging) { this.turn(this.dragV.x, this.dragV.y); this.dragV.multiplyScalar(Math.exp(-3.6 * dt)); if (Math.abs(s - this.at) > 0.05 || (F && this.focusK < 0.8)) this.drag.slerp(ID, 1 - Math.exp(-3 * dt)); } else this.dragV.multiplyScalar(Math.exp(-9 * dt));
    if (!this.calm) this.spin += dt * (this.dragging || this.hover >= 0 ? 0.012 : 0.055) * (this.mode === 'on' ? 1 : 0) * (1 - this.cutK) * lerp(0.6, 1, ss(0, 1, s));
    if (this.mode === 'closing') { const turn = Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2; this.spin = damp(this.spin, turn, 3, dt); this.drag.slerp(ID, 1 - Math.exp(-3 * dt)); }
    const q = W.study.q.copy(ID).slerp(this.qA, sss(0, 1, s)); if (s > 1) q.slerp(this.qU, sss(1.0, 1.62, s));
    q.multiply(q2.setFromAxisAngle(AXIS, this.spin));
    // a part that has been taken out turns its cut faces to the light
    if (F) { this.focusT += dt * (this.calm ? 0 : 0.10) * (this.dragging ? 0 : 1); q.slerp(q2.setFromUnitVectors(w.copy(F.c).normalize(), FACE).premultiply(q1.setFromAxisAngle(Y, Math.sin(this.focusT) * 0.5)), fk); }
    q.premultiply(this.drag);
    const fit = Math.min(1, a / 0.66), Sw = 0.44 * fit, Sa = (port ? 0.275 : 0.315) * fit, Su = (port ? 0.24 : 0.315) * fit;
    let S = lerp(lerp(Sw, Sa, sss(0, 1, s)), Su, sss(1, 1.6, s)); if (F) S = lerp(S, Math.min(1.8, (0.60 * fit * R) / this.reach[this.shownFocus]), fk);
    W.study.k = this.grow; W.study.scale = S / R; const y = port ? 0.10 : 0.0; W.study.shift.set(0, lerp(y, y - 0.005, ss(0, 1, s)) - 0.02 - (port ? 0.24 * fk : 0), 0);
    this.size = lerp(R * gs, S, this.grow); W.shared.uBend.value = this.bend;
    // ---- where each part goes
    W.pieces.forEach((p, i) => {
      const bed = p.key ? 1.30 : p.kind === CHROME ? 0.50 : p.kind === MARBLE ? -0.56 : 0.0, out = p.key ? 0 : p.kind === MARBLE ? 0.95 : 0.92;
      v.copy(p.c).addScaledVector(AXIS, -p.c.dot(AXIS) * (p.kind === MARBLE ? 0.15 : 1)).multiplyScalar(out).addScaledVector(AXIS, bed * R).multiplyScalar(this.apart);
      if (this.shownCut >= 0 && this.cutK > 0.001) { const l = p.lineage.find((l) => l.id === this.shownCut); if (l) v.addScaledVector(W.cuts[this.shownCut].n, l.side * R * 0.15 * ss(0, 1, this.cutK) * (this.bend > 0.99 ? 1 : 0)); }
      if (i === this.hover && this.focus < 0 && this.bend > 0.99) v.addScaledVector(p.u, R * 0.07);
      if (F) { if (p === F) v.lerp(w.copy(p.c).multiplyScalar(-1), fk); else v.addScaledVector(w.copy(p.c).sub(F.c).normalize(), R * 0.5 * fk); }
      const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let k = 0; k < n; k++) { p.offV.addScaledVector(w.copy(v).sub(p.off), 130 * h).multiplyScalar(Math.exp(-21 * h)); p.off.addScaledVector(p.offV, h); }
      this.drawing.vis[i] = F && p !== F ? lerp(1, 0.13, fk) : 1; p.vis = this.drawing.vis[i];
      const side = this.shownCut >= 0 ? p.lineage.find((l) => l.id === this.shownCut) : null;
      this.drawing.hot[i] = damp(this.drawing.hot[i], this.mode !== 'on' ? 0 : i === this.hover && this.focus < 0 ? 1 : side && side.side > 0 && this.cut >= 0 ? 0.45 : 0, 12, dt);
    });
    const L = this.drawing.L; L.uDraw.value = this.draw; L.uApart.value = this.apart; L.uFocus.value = fk; L.uCut.value = this.cutK > 0.02 ? this.shownCut : -9; L.uCuts.value = (1 - 0.65 * this.apart) * (1 + 1.6 * x);
    this.drawing.fade.value = this.fade * (1 - fk);
    // ---- the glass
    const want = this.mode === 'on' && this.over && !this.onUI ? (this.dragging && !this.touch ? 0.13 : this.focus >= 0 ? 0.16 : 0.185) * (port ? 0.85 : 1) : 0;
    this.lens.z = damp(this.lens.z, want, want > this.lens.z ? 7 : 11, dt); if (this.lens.z < 0.003 && !want) this.lens.z = 0;
    if (this.lens.z < 0.02) { this.lens.x = this.ptr.x; this.lens.y = this.ptr.y; } else { this.lens.x = damp(this.lens.x, this.ptr.x, 22, dt); this.lens.y = damp(this.lens.y, this.ptr.y, 22, dt); }
    void cam;
  }
  /** once everything has been placed and the camera is where it will be */
  after(cam: THREE.PerspectiveCamera) {
    if (!this.active) return; v.copy(this.work.shared.uHub.value as THREE.Vector3).project(cam); this.mid.set(v.x * this.aspect, v.y);
    if (!this.dragging) this.look(cam); else this.lastCam = cam;
    this.drawing.showCut(this.shownCut, this.cutK * (this.bend > 0.9 ? 1 : 0) * (this.mode === 'on' ? 1 : 0) * (1 - ss(0, 1, this.focusK)));
    if (this.mode === 'closing' && this.T <= 0) { this.set('off'); this.work.study.k = 0; this.work.shared.uBend.value = 1; this.front = 0; this.lens.z = 0; for (const p of this.work.pieces) { p.off.set(0, 0, 0); p.offV.set(0, 0, 0); p.vis = 1; } this.drawing.vis.fill(1); this.drawing.hot.fill(0); }
  }
  /** are the hands wanted at the work? */
  get hands() { return this.mode === 'closing' ? this.T < END - 0.05 || Math.abs(this.s.x) < 0.3 : this.T < 2.0; }
}
