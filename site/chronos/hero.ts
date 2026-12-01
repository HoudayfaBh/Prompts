import * as THREE from 'three';
import { layers } from './content';
import { LINE, type Poses } from './poses';
import type { Stage } from './stage';
import { $, Spring, clamp, lerp, ramp, still, touch } from './util';

/**
 * The first screen. The line rests until it is asked. Under the hand a part eases forward a little and gives its name;
 * a click opens it. Every movement is a spring, so nothing can jump, however the hand moves.
 */
const REACH: Record<string, number> = { crystal: 16.2, bezel: 18.8, hands: 10, dial: 16.6, motion: 17, plate: 15, train: 9.5, bridges: 14.4, balance: 8, winding: 8.5, case: 19.6, back: 18.9 };
/** These can be seen through: only their rim counts, unless there is nothing behind. */
const HOLE: Record<string, number> = { crystal: 0.86, bezel: 0.8, case: 0.84, back: 0.76 };

export class Hero {
  open = -1; hover = -1; /** How far it has come in, and how much of it is there. */ come = 0; fade = 0; private cand = -1; private since = 0; private time = 0; private h = LINE.map(() => new Spring()); private px = new Spring(0.5); private py = new Spring(0.5); private shown = -1; private swap = 0; private blur = new Spring(); private focus = new Spring(); private turn = new Spring();
  private tag = $('.tag'); private name = $('b', this.tag); private text = $('span', this.tag); private pin = $('.pin'); private hinted = false;
  constructor(private st: Stage, private poses: Poses, private root: HTMLElement) {
    this.pin.addEventListener('click', (e) => { if (this.t > 0.3 || (e.target as Element).closest('a, button, input')) return; const i = this.hit(e.clientX, e.clientY); this.choose(i === this.open ? -1 : i); });
    addEventListener('keydown', (e) => {
      if (this.t > 0.3 || document.querySelector('dialog[open]')) return; if (e.key === 'Escape') this.choose(-1);
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d || (document.activeElement && document.activeElement !== document.body)) return; e.preventDefault(); this.choose(this.open < 0 ? (d > 0 ? 0 : LINE.length - 1) : (this.open + d + LINE.length) % LINE.length);
    });
  }
  /** Above the first the headline stands, below the second the words at the foot: the engraving keeps away from both, until they have gone. */
  calm = [0.75, 0.1]; private t = 0;
  private choose(i: number) { this.open = i; if (i >= 0 && !this.hinted) { this.hinted = true; this.root.classList.add('hinted'); } }
  /** Where a layer is on the screen, and how large: an ellipse, because it stands at an angle. */
  private seen(i: number, h: number) {
    const L = this.poses.line, v = new THREE.Vector3(L.tall ? 0 : lerp(L.rest[i], L.x[i], h > 0 ? 1 : 0), L.tall ? -lerp(L.rest[i], L.x[i], h > 0 ? 1 : 0) : 0, 34 - L.rest[i] * 0.36 + h * 19), c = this.st.toScreen(v), px = this.st.h / (2 * this.st.tan * (this.st.cam.position.z - v.z)), R = REACH[LINE[i]], th = 1.02 - h * 0.74, thin = (R * Math.cos(th) + 2.6 * Math.sin(th)) * px, full = R * px * (1 + h * 0.3);
    return { x: c.x, y: c.y, rx: L.tall ? full : thin * (1 + h * 0.3), ry: L.tall ? thin : full };
  }
  private hit(x: number, y: number) {
    const at = (i: number, h: number, grow: number) => { const c = this.seen(i, h); return Math.hypot((x - c.x) / (c.rx * grow), (y - c.y) / (c.ry * grow)); };
    let direct = -1, through = -1, best = 9; for (let i = 0; i < LINE.length; i++) { const q = at(i, 0, 0.95); if (q > 1) continue; if (q < (HOLE[LINE[i]] ?? 0)) { if (through < 0 || LINE[through] === 'crystal') through = i; continue; } if (direct < 0) { direct = i; best = HOLE[LINE[i]] ? 0.4 : q; } }
    // Whatever is open or under the hand keeps it until the hand has really left, or has come to the middle of something else.
    for (const i of [this.hover, this.open]) if (i >= 0) { const q = at(i, this.h[i].x, 1.02); if (q < 1 && !(q > 0.72 && direct >= 0 && direct !== i && best < 0.62)) return i; }
    return direct >= 0 ? direct : through;
  }
  step(t: number, dt: number, ptr: { x: number; y: number; in: boolean }) {
    this.t = t; this.time += dt; if (still || t > 1.4) this.come = this.fade = 1; else if (this.root.classList.contains('open')) { const hurry = 1 + 5 * ramp(0.02, 0.4, t); this.come = Math.min(1, this.come + (dt / 2.4) * hurry); this.fade = Math.min(1, this.fade + (dt / 0.7) * hurry); }
    const L = this.poses.line, c = this.come; L.out = 1 - (1 - 0.30) * (1 - c) ** 4 * (1 + 4 * c); const st = this.st, k = 1 - ramp(0.03, 0.34, t), w = innerWidth, h = st.h; if (t > 0.1) this.open = -1;
    this.px.step(ptr.in ? ptr.x : 0.5, 5.5, dt); this.py.step(ptr.in ? ptr.y : 0.5, 5.5, dt);
    // A part is only under the hand once the hand has stayed for a moment: crossing the line wakes nothing.
    const i = ptr.in && !touch && k > 0.6 && c > 0.55 ? this.hit(ptr.x * w, ptr.y * h) : -1; if (i !== this.cand) { this.cand = i; this.since = this.time; } const stayed = this.time - this.since; if (i >= 0 && stayed > 0.11) this.hover = i; else if (i < 0 && stayed > 0.18) this.hover = -1;
    const cursor = i >= 0 ? 'pointer' : ''; if (this.pin.style.cursor !== cursor && t < 0.5) this.pin.style.cursor = cursor; if (t >= 0.5 && this.pin.style.cursor === 'pointer') this.pin.style.cursor = '';
    LINE.forEach((_, n) => { const to = n === this.open ? 1 : n === this.hover ? (this.open < 0 ? 0.34 : 0.14) : 0; L.h[n] = this.h[n].step(to * k, n === this.open ? 5.6 : 7.5, dt); }); L.time = still ? 0 : this.time; L.sway = k; this.poses.lineUp();
    // What stands behind the open part goes a little out of focus. At rest everything is sharp.
    const o = this.open; st.look.aperture = touch ? 0 : this.blur.step(o >= 0 ? 0.024 * k : 0, 5, dt); if (st.look.aperture < 0.0006) st.look.aperture = 0; st.look.focus = this.focus.step(o >= 0 ? -(19 - L.rest[o] * 0.36) : this.focus.x, 7, dt);
    this.caption(t, w);
  }
  private caption(t: number, w: number) {
    const L = this.poses.line, want = t < 0.12 ? (this.open >= 0 ? this.open : this.hover) : -1, full = this.open >= 0 && want === this.open;
    if (want !== this.shown) { this.tag.classList.remove('on'); if (!this.swap) this.swap = this.time + (this.shown < 0 ? 0.02 : 0.14); if (this.time >= this.swap) { this.shown = want; this.swap = 0; if (want >= 0) { const id = LINE[want]; this.name.textContent = layers[id][0]; this.text.textContent = layers[id][1]; const s = this.st.toScreen(new THREE.Vector3(L.tall ? 0 : L.rest[want], L.tall ? -L.rest[want] : 0, 44)); this.tag.style.transform = L.tall ? `translate(${Math.round(w * 0.54)}px, ${Math.round(clamp(s.y - 40, 64, this.st.h - 170))}px)` : `translateX(${Math.round(clamp(s.x - 190, 16, w - 396))}px)`; } } } else { this.swap = 0; this.tag.classList.toggle('on', want >= 0); }
    this.tag.classList.toggle('full', full);
  }
  /** Where the hand is, as the light and the camera follow it. */
  get lean() { return { x: this.px.x - 0.5, y: this.py.x - 0.5 }; }
  /** The engraving on the page turns with the scroll and shrinks until it is the size of a dial. */
  engrave(t: number, dt: number, whole: number) {
    const E = this.st.engraved, u = ramp(0.06, whole * 0.92, t), s = Date.now() / 1000, a = -(((s % 60) / 60) * Math.PI * 2) + this.turn.step(this.lean.x * 2.2, 6, dt);
    const free = ramp(0.08, 0.55, t); E.uQuiet.value.set(lerp(this.calm[0], 1.35, free), 0, lerp(this.calm[1], -0.3, free), 0);
    E.uEng.value = (1 - ramp(whole * 0.62, whole * 0.9, t)) * ramp(0.02, 0.75, this.come); E.uEngK.value = lerp(1, 0.2, u) * (this.poses.line.tall ? 1.35 : 1) * lerp(1.16, 1, this.poses.line.out); E.uEngC.value.set(0, this.poses.line.tall ? 0 : lerp(-7, 0, u)); E.uEngTurn.value = t * 1.15 + (still ? 0 : this.time * 0.006) - (1 - this.poses.line.out) * 0.5; E.uEngLight.value.set(Math.cos(a), Math.sin(a), 0);
  }
}
