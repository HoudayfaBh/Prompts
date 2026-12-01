import { built, drawn, last, turns, AMP, type Turn } from './train';
import { TAU, clamp, damp } from './util';

/** One clock for the whole page. It shows your time, can be held still, and makes up what it lost when it is let go. */
export class Clock {
  /** Beats since midnight, five to the second. */
  beats = 0; amp = AMP; held = false; built!: Turn; drawn!: Turn; hands = { h: 0, m: 0, s: 0, f: 0 }; seconds = 0; arrived = performance.now(); heard = 0; private lost = 0;
  /** When set, the drawn-out train shows this instead: the escapement under the glass. */
  scrub: number | null = null; mixScrub = 0;
  private onBeat: ((n: number) => void)[] = []; private was = -1;
  beat(f: (n: number) => void) { this.onBeat.push(f); }
  get lag() { return this.lost; }
  now() { const d = new Date(); return (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000) * 5; }
  step(dt: number) {
    this.amp = damp(this.amp, this.held ? 0 : AMP, this.held ? 9 : 2.2, dt);
    if (this.held) this.lost += dt * 5; else if (this.lost > 0) this.lost = Math.max(0, this.lost - dt * Math.max(14, this.lost * 1.4));
    const t = this.held ? this.beats : this.now() - this.lost;
    this.beats = Math.abs(t - this.beats) > 5000 || !this.beats ? t : Math.max(this.beats, t);
    const n = Math.floor(this.beats + 0.5); if (n !== this.was) { if (this.was >= 0 && !this.held && n > this.was) { this.heard += n - this.was; for (let i = 0; i < Math.min(n - this.was, 3); i++) for (const f of this.onBeat) f(n); } this.was = n; }
    this.drawn = turns(this.scrub ?? this.beats, drawn, this.scrub === null ? this.amp : AMP);
    this.built = turns(this.beats, built, this.amp); const s = (last.n * 0.2); this.seconds = s;
    this.hands.h = -((s / 43200) % 1) * TAU; this.hands.m = -((s / 3600) % 1) * TAU; this.hands.s = -((s / 60) % 1) * TAU; this.hands.f = -((last.n / 5) % 1) * TAU;
  }
  text() { const s = Math.floor(clamp(this.seconds, 0, 86399)), p = (v: number) => String(v).padStart(2, '0'); return [p(Math.floor(s / 3600) % 24), p(Math.floor(s / 60) % 60), p(s % 60)]; }
}
