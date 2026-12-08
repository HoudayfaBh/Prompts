// A painted butterfly that really flies: the cut-out is split on its body line into
// two wings and a body strip. The wings turn about that line in 3D (the body stays),
// the whole insect is tilted away from us in perspective and turned to its heading.
// Flight is beats in bursts with short glides; perched, the wings stand closed
// and open now and then to bask.

const TAU = Math.PI * 2;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export class Fly {
  el: HTMLDivElement;
  private l: HTMLDivElement;
  private r: HTMLDivElement;
  private w: number;
  private h: number;
  private seed: number;
  private phase = 0;
  private burst = 1;
  private lastKey = '';

  /** Centre in viewport px. */
  x = -999;
  y = -999;
  /** Heading in radians, 0 = flying up the screen. */
  heading = 0;
  /** 0 = flying, 1 = perched with wings closed. */
  rest = 0;
  /** Extra urgency 0..1: beats harder and faster (startled, travelling). */
  hurry = 0;
  /** How far the body is tipped away from us, degrees. */
  tilt = 48;
  scale = 1;
  visible = false;

  constructor(parent: HTMLElement, url: string, width: number, aspect: number, seed = Math.random() * 100) {
    this.w = width;
    this.h = width * aspect;
    this.seed = seed;
    this.el = document.createElement('div');
    this.el.className = 'fly';
    this.el.style.visibility = 'hidden'; // until its first placement
    this.el.style.width = `${this.w}px`;
    this.el.style.height = `${this.h}px`;
    const part = (cls: string) => {
      const d = document.createElement('div');
      d.className = cls;
      d.style.backgroundImage = `url(${url})`;
      this.el.appendChild(d);
      return d;
    };
    this.l = part('w l');
    this.r = part('w r');
    part('b');
    parent.appendChild(this.el);
  }


  update(t: number, dt: number) {
    const off = this.x < -this.w * 2 || this.y < -this.h * 2 || this.x > innerWidth + this.w * 2 || this.y > innerHeight + this.h * 2;
    if (off !== !this.visible) {
      this.visible = !off;
      this.el.style.visibility = off ? 'hidden' : 'visible';
    }
    if (off) return;

    // Bursts of beats and glides, slower and softer when calm.
    const s = this.seed;
    const want = clamp(0.62 + 0.5 * Math.sin(t * 0.83 + s) * Math.sin(t * 0.37 + s * 1.7) + this.hurry);
    this.burst += (want - this.burst) * Math.min(1, dt * 4);
    const fly = 1 - this.rest;
    const freq = (2.4 + 3.4 * this.burst) * fly + 0.2;
    this.phase += dt * TAU * freq;

    const beat = 0.5 - 0.5 * Math.cos(this.phase);
    const flying = 6 + (14 + 42 * this.burst) * beat + 6 * (1 - this.burst);
    // Perched: closed (about 80 degrees), opening to bask every few seconds.
    // Perched: basking open, closing now and then and opening again.
    const closeWave = Math.sin(t * 0.55 + s) * Math.sin(t * 0.21 + s * 0.6);
    const close = smooth(clamp((closeWave - 0.3) * 2.4));
    const perched = 14 + 46 * close + 3 * Math.sin(t * 1.7 + s);
    const a = flying * fly + perched * this.rest;

    // The body lifts a little on each down-beat.
    const bob = fly * (beat - 0.5) * this.h * 0.06;
    const key = `${this.x.toFixed(1)}|${(this.y + bob).toFixed(1)}|${this.heading.toFixed(3)}|${a.toFixed(1)}|${this.tilt.toFixed(1)}|${this.scale.toFixed(3)}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.el.style.transform =
      `translate3d(${(this.x - this.w / 2).toFixed(1)}px, ${(this.y - this.h / 2 + bob).toFixed(1)}px, 0) ` +
      `rotate(${this.heading.toFixed(3)}rad) perspective(${(this.w * 6).toFixed(0)}px) rotateX(${this.tilt.toFixed(1)}deg) scale(${this.scale.toFixed(3)})`;
    this.l.style.transform = `rotateY(${a.toFixed(1)}deg)`;
    this.r.style.transform = `rotateY(${(-a).toFixed(1)}deg)`;
  }
}

/** Turns an angle towards a target by the shortest way. */
export function turn(from: number, to: number, k: number) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return from + d * k;
}
