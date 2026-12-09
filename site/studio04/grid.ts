import { Word, type Align } from './elastic';

// The hero poster: a grid of rounded cells whose column and row tracks are springs. The cursor pulls the tracks
// nearest to it wider and taller (the rest give way), and every word refits its cell through the width axis,
// so type squeezes and stretches with the layout. On arrival the first cell fills the screen and the others
// push in. Pictures are windows: they scale only enough to keep covering their cell.

type Cell = {
  el: HTMLElement;
  c: [number, number]; r: [number, number];
  word?: Word; align: Align; valign: 'bottom' | 'middle';
  img?: HTMLImageElement; aspect: number; cssW: number; focus: [number, number];
  top: number;      // space kept free above the word (a tag)
  x: number; y: number; w: number; h: number;
  px: number; py: number;   // parallax, smoothed
};

type Track = { b: number; x: number; v: number };

const spring = (t: Track, to: number, k: number, c: number, dt: number) => {
  t.v += ((to - t.x) * k - t.v * c) * dt;
  t.x += t.v * dt;
};

const ph = (s: string | undefined) => (s ?? '').split(' ').map(Number) as [number, number];

export class Grid {
  cells: Cell[] = [];
  cols: Track[] = []; rows: Track[] = [];
  W = 0; H = 0; gap = 10; pad = 20;
  pointer = { x: 0.5, y: 0.5, on: false };
  amp = 1.25; sigma = 0.19;
  settled = false;
  fade = 1;        // how much the pointer still pulls (drops as the next section covers the hero)
  constructor(public root: HTMLElement, public opts: { phone: boolean; pic: (n: string) => string; weight: number; rond: number }) {
    const phone = opts.phone;
    const colB = phone ? [1, 1] : [1.24, 0.76, 0.96, 1.04];
    const rowB = phone ? [0.92, 1.0, 0.62, 0.86] : [1.08, 0.84, 1.08];
    this.cols = colB.map((b) => ({ b, x: b, v: 0 }));
    this.rows = rowB.map((b) => ({ b, x: b, v: 0 }));
    // phone placement: data-pc / data-pr; cells without one are hidden on phones
    const phoneMap: Record<string, [string, string]> = { Design: ['0 2', '0 1'], h1: ['0 1', '1 3'], h2: ['1 2', '1 2'], that: ['1 2', '2 3'], 'moves.': ['0 2', '3 4'] };
    for (const el of [...root.querySelectorAll<HTMLElement>('.cell')]) {
      const key = el.dataset.word ?? el.dataset.pic ?? '';
      let c = ph(el.dataset.c), r = ph(el.dataset.r);
      if (phone) {
        const m = phoneMap[key];
        if (!m) { el.style.display = 'none'; continue; }
        c = ph(m[0]); r = ph(m[1]);
      }
      const cell: Cell = {
        el, c, r, align: (el.dataset.align as Align) ?? 'left', valign: el.dataset.align === 'center' ? 'middle' : 'bottom',
        aspect: 1, cssW: 0, focus: (el.dataset.focus ? ph(el.dataset.focus) : [0.5, 0.5]),
        top: el.querySelector('.tag.tl') ? 30 : 0, x: 0, y: 0, w: 0, h: 0, px: 0, py: 0,
      };
      if (el.dataset.word) cell.word = new Word(el.dataset.word, el, opts.weight, opts.rond);
      if (el.dataset.pic) {
        const img = document.createElement('img');
        img.className = 'img'; img.alt = ''; img.decoding = 'async'; img.draggable = false;
        img.src = opts.pic(el.dataset.pic);
        el.appendChild(img);
        cell.img = img;
      }
      this.cells.push(cell);
    }
  }

  /** the arrival: the first cell fills the screen, the rest are slivers that push in (eased in log space) */
  arr = -1;
  arrive() {
    this.arr = 0;
    this.settled = false;
    this.frameArrival(0);
  }
  frameArrival(dt: number) {
    this.arr = Math.min(1, this.arr + dt / 1.5);
    const t = this.arr;
    // ease out with a small overshoot, so the cells land with a little give
    const c = 1.15, e = t >= 1 ? 1 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    const set = (ts: Track[], big: number, small: number) => ts.forEach((tr, i) => {
      const a = i === 0 ? big : small;
      tr.x = tr.b * Math.pow(a, 1 - e); tr.v = 0;
    });
    set(this.cols, 7, 0.1);
    set(this.rows, 6, 0.12);
    if (t >= 1) this.arr = -1;
  }

  layout() {
    const r = this.root.getBoundingClientRect();
    this.W = r.width; this.H = r.height;
    const cs = getComputedStyle(this.root);
    this.gap = parseFloat(cs.getPropertyValue('--gap')) || 10;
    this.pad = parseFloat(cs.getPropertyValue('--pad')) || 20;
    for (const c of this.cells) {
      if (!c.img) continue;
      const iw = c.img.naturalWidth || 1, ih = c.img.naturalHeight || 1;
      c.aspect = iw / ih;
      // CSS size: half the file's pixels, so it stays sharp on 2x screens; scaled per frame by transform
      c.cssW = iw / 2;
      c.img.style.width = `${c.cssW}px`;
      c.img.style.height = `${c.cssW / c.aspect}px`;
    }
    for (const c of this.cells) c.word?.measure();
  }

  frame(dt: number) {
    const { cols, rows } = this;
    const sumB = (t: Track[]) => t.reduce((s, x) => s + x.b, 0);
    const pull = (ts: Track[], p: number) => {
      const tot = sumB(ts);
      let acc = 0;
      return ts.map((t) => {
        const c = (acc + t.b / 2) / tot; acc += t.b;
        const g = Math.exp(-((p - c) * (p - c)) / (2 * this.sigma * this.sigma));
        return t.b * (1 + this.amp * g * this.fade);
      });
    };
    const on = this.pointer.on && this.fade > 0.01;
    const tc = on ? pull(cols, this.pointer.x) : cols.map((t) => t.b);
    const tr = on ? pull(rows, this.pointer.y) : rows.map((t) => t.b);
    const k = this.settled ? 70 : 58, c = this.settled ? 14 : 9.5;
    if (this.arr >= 0) this.frameArrival(dt);
    else {
      cols.forEach((t, i) => spring(t, tc[i], k, c, dt));
      rows.forEach((t, i) => spring(t, tr[i], k, c, dt));
      this.settled = true;
    }

    const sizes = (ts: Track[], total: number) => {
      const avail = total - this.gap * (ts.length - 1);
      const s = ts.reduce((a, t) => a + Math.max(0.001, t.x), 0);
      return ts.map((t) => (avail * Math.max(0.001, t.x)) / s);
    };
    const cw = sizes(cols, this.W), rh = sizes(rows, this.H);
    const cx: number[] = [], ry: number[] = [];
    cw.reduce((a, w, i) => { cx[i] = a; return a + w + this.gap; }, 0);
    rh.reduce((a, h, i) => { ry[i] = a; return a + h + this.gap; }, 0);

    const px = this.pointer.on ? this.pointer.x - 0.5 : 0, py = this.pointer.on ? this.pointer.y - 0.5 : 0;
    for (const cell of this.cells) {
      const x = cx[cell.c[0]], y = ry[cell.r[0]];
      const w = cx[cell.c[1] - 1] + cw[cell.c[1] - 1] - x;
      const h = ry[cell.r[1] - 1] + rh[cell.r[1] - 1] - y;
      if (Math.abs(w - cell.w) > 0.05 || Math.abs(h - cell.h) > 0.05) {
        cell.el.style.width = `${w.toFixed(2)}px`;
        cell.el.style.height = `${h.toFixed(2)}px`;
      }
      if (Math.abs(x - cell.x) > 0.05 || Math.abs(y - cell.y) > 0.05 || cell.w === 0) cell.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      cell.x = x; cell.y = y; cell.w = w; cell.h = h;

      if (cell.word) {
        const p = Math.min(this.pad, w * 0.08, h * 0.1);
        cell.word.fit({ x: p, y: p + cell.top, w: Math.max(4, w - 2 * p), h: Math.max(4, h - 2 * p - cell.top) }, cell.align, 151, 25, cell.valign);
      }
      if (cell.img) {
        // cover the cell with 7% to spare, plus a little parallax against the pointer
        const dw = Math.max(w, h * cell.aspect) * 1.07, dh = dw / cell.aspect;
        cell.px += (-px * 0.035 * dw - cell.px) * Math.min(1, dt * 6);
        cell.py += (-py * 0.035 * dh - cell.py) * Math.min(1, dt * 6);
        const ix = (w - dw) * cell.focus[0] + cell.px, iy = (h - dh) * cell.focus[1] + cell.py;
        const s = dw / cell.cssW;
        cell.img.style.transform = `translate3d(${ix.toFixed(2)}px, ${iy.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
        cell.img.style.transformOrigin = '0 0';
      }
    }
  }
}
