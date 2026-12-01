import { clamp, lerp } from './util';

/** The statement as a marble run: the plate rolls down sloping shelves and prints the words it passes over. */
const long = ['A plate is the only', 'painting in the house', 'you may eat from.'], short = ['A plate is', 'the only', 'painting in', 'the house you', 'may eat from.'];

type Shelf = { el: HTMLElement; chars: { el: HTMLElement; x: number; on: boolean }[]; cx: number; cy: number; a: number; dir: 1 | -1 };
export class Run {
  shelves: Shelf[] = []; r = 30; L = 1;
  private tall: boolean | null = null; private ROLL = 1; private DROP = 0.24;
  constructor(readonly el: HTMLElement) {}
  get span() { return this.shelves.length * this.ROLL + (this.shelves.length - 1) * this.DROP; }
  resize(W: number, H: number, tall: boolean) {
    if (tall !== this.tall) {
      this.tall = tall; this.el.replaceChildren(); this.shelves = (tall ? short : long).map((text, i) => {
        const el = document.createElement('span'); el.className = 'shelf'; el.setAttribute('aria-hidden', 'true');
        const chars = text.split(' ').flatMap((w, k, all) => { const s = document.createElement('span'); s.className = 'w'; const c = [...w].map((ch) => { const b = document.createElement('b'); b.textContent = ch; s.append(b); return b; }); el.append(s, k < all.length - 1 ? ' ' : ''); return c; });
        this.el.append(el); return { el, chars: chars.map((c) => ({ el: c, x: 0, on: false })), cx: 0, cy: 0, a: 0, dir: i % 2 ? -1 : 1 } as Shelf;
      });
    }
    const n = this.shelves.length, fs = tall ? Math.min(W * 0.145, H * 0.088) : Math.min(W * 0.096, H * 0.19); this.L = tall ? W * 0.82 : Math.min(W * 0.87, H * 1.75); this.r = tall ? fs * 0.46 : fs * 0.47;
    const top = H * (tall ? 0.215 : 0.30), gap = (H * (tall ? 0.89 : 0.915) - top) / (n - 1);
    this.shelves.forEach((s, i) => {
      s.a = s.dir * (tall ? 2.6 : 2.3) * (Math.PI / 180); s.cx = W / 2; s.cy = top + gap * i; s.el.style.fontSize = `${fs}px`; s.el.style.width = `${this.L}px`; s.el.style.textAlign = s.dir > 0 ? 'left' : 'right'; s.el.style.setProperty('--from', s.dir > 0 ? '0' : '100%');
      s.el.style.transform = 'none'; const b = s.el.getBoundingClientRect(); for (const c of s.chars) { const q = c.el.getBoundingClientRect(); c.x = (q.left + q.right) / 2 - b.left - this.L / 2; }
      s.el.style.transform = `translate3d(${s.cx - this.L / 2}px, ${s.cy}px, 0) rotate(${s.a}rad) translateY(-100%)`;
    });
  }
  /** u runs from -L/2 to L/2 along a shelf; the centre of a plate resting there. */
  private on(s: Shelf, u: number) { return { x: s.cx + u * Math.cos(s.a) + Math.sin(s.a) * this.r, y: s.cy + u * Math.sin(s.a) - Math.cos(s.a) * this.r }; }
  private end(s: Shelf, which: 0 | 1) { return this.on(s, (which ? 1 : -1) * s.dir * (this.L / 2 + (which ? this.r * 0.55 : -this.r * 0.35))); }
  get start() { return this.end(this.shelves[0], 0); }
  get finish() { return this.end(this.shelves[this.shelves.length - 1], 1); }
  /** p from 0 to 1 over the whole run. `rolled` is the signed distance the rim has covered. */
  at(p: number) {
    let t = clamp(p) * this.span, rolled = 0; const full = this.L + this.r * 0.2; const n = this.shelves.length;
    for (let i = 0; i < n; i++) {
      const s = this.shelves[i];
      if (t <= this.ROLL || i === n - 1) { const k = Math.min(t / this.ROLL, 1), e = lerp(k, k * k, 0.45), from = -s.dir * (this.L / 2 - this.r * 0.35), to = s.dir * (this.L / 2 + this.r * 0.55), u = lerp(from, to, e); return { ...this.on(s, u), rolled: rolled + s.dir * e * full, row: i, u }; }
      t -= this.ROLL; rolled += s.dir * full;
      if (t <= this.DROP) { const a = this.end(s, 1), b = this.end(this.shelves[i + 1], 0), k = t / this.DROP, fall = k < 0.68 ? (k / 0.68) ** 2 : 1 - Math.sin(((k - 0.68) / 0.32) * Math.PI) * 0.12; return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, fall), rolled: rolled + s.dir * k * this.r * 0.8, row: i, u: s.dir * 1e6 }; }
      t -= this.DROP; rolled += s.dir * this.r * 0.8;
    }
    return { ...this.finish, rolled, row: n - 1, u: 1e6 };
  }
  print(p: number) { const q = this.at(p), off = p <= 0; this.shelves.forEach((s, i) => { s.el.classList.toggle('laid', p > -0.2 - i * 0.02); for (const c of s.chars) { const on = !off && (i < q.row || (i === q.row && (s.dir > 0 ? q.u > c.x : q.u < c.x))); if (on !== c.on) { c.on = on; c.el.classList.toggle('on', on); } } }); }
}
