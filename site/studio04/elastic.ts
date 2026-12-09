// Elastic type: a word that always fills its box. Height sets the size (the ink spans the box from cap/ascender
// to descender), the width axis (wdth 25–151) absorbs the rest. If even the narrowest cut is too wide, the size
// drops; if the widest cut is too narrow, the word keeps its size and sits by its alignment.
//
// Widths are measured once per word at eleven wdth values (DOM spans, so the real variable font is used), ink
// ascent/descent once by canvas. Each fit is then pure arithmetic plus one style write.

export const WD = [25, 35, 45, 55, 65, 75, 87, 100, 114, 130, 151];
const FAMILY = 'Flex';

let probe: HTMLDivElement | null = null;
const ctx = document.createElement('canvas').getContext('2d')!;

export type Box = { x: number; y: number; w: number; h: number };
export type Align = 'left' | 'center' | 'right';

export class Word {
  el: HTMLSpanElement;
  w: number[] = [];       // advance width at font-size 100, per WD
  asc = 72; desc = 2;     // ink above / below the baseline at size 100
  base = 80;              // baseline offset from the top of a line-height:1 box at size 100
  size = -1; wd = -1;     // last applied
  lastKey = '';
  constructor(public text: string, parent: HTMLElement, public weight: number, public rond: number, cls = '') {
    this.el = document.createElement('span');
    this.el.className = `fit ${cls}`.trim();
    this.el.textContent = text;
    parent.appendChild(this.el);
    this.measure();
  }

  measure() {
    if (!probe) {
      probe = document.createElement('div');
      probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;line-height:1;font-size:100px;';
      document.body.appendChild(probe);
    }
    probe.style.fontFamily = FAMILY;
    probe.style.fontWeight = String(this.weight);
    const spans = WD.map((wd) => {
      const s = document.createElement('span');
      s.textContent = this.text;
      s.style.fontVariationSettings = `'wdth' ${wd}, 'ROND' ${this.rond}, 'opsz' 144`;
      s.style.display = 'inline-block';
      probe!.appendChild(s);
      probe!.appendChild(document.createElement('br'));
      return s;
    });
    this.w = spans.map((s) => s.getBoundingClientRect().width);
    probe.textContent = '';
    // baseline inside a line-height:1 box
    const line = document.createElement('div');
    line.style.cssText = `font:${this.weight} 100px ${FAMILY};line-height:1;white-space:pre`;
    line.textContent = 'H';
    const mark = document.createElement('span');
    mark.style.cssText = 'display:inline-block;width:1px;height:0;vertical-align:baseline';
    line.appendChild(mark);
    probe.appendChild(line);
    this.base = mark.getBoundingClientRect().top - line.getBoundingClientRect().top;
    probe.textContent = '';
    ctx.font = `${this.weight} 100px ${FAMILY}`;
    const m = ctx.measureText(this.text);
    // ascent of the tallest glyph, descent only if the word really has a descender
    this.asc = Math.max(m.actualBoundingBoxAscent, 1);
    this.desc = Math.max(m.actualBoundingBoxDescent, 0);
    if (this.desc < 4) this.desc = 0;
    this.lastKey = '';
  }

  /** width at size 100 for a wdth value */
  widthAt(wd: number) {
    let i = 0;
    while (i < WD.length - 2 && WD[i + 1] < wd) i++;
    const t = (wd - WD[i]) / (WD[i + 1] - WD[i]);
    return this.w[i] + (this.w[i + 1] - this.w[i]) * t;
  }

  /** solve wdth for a width-per-100 */
  wdFor(per100: number) {
    const w = this.w;
    if (per100 <= w[0]) return WD[0];
    if (per100 >= w[w.length - 1]) return WD[WD.length - 1];
    let i = 0;
    while (i < w.length - 2 && w[i + 1] < per100) i++;
    const t = (per100 - w[i]) / (w[i + 1] - w[i]);
    return WD[i] + (WD[i + 1] - WD[i]) * t;
  }

  /** compute size + wdth so the ink fills the box; returns the drawn width */
  solve(b: Box, maxWd = 151, minWd = 25) {
    const ink = this.asc + this.desc;
    let size = (100 * b.h) / ink;
    const per = (b.w * 100) / size;
    let wd = this.wdFor(per);
    if (wd > maxWd) wd = maxWd;
    if (wd < minWd) wd = minWd;
    const need = (this.widthAt(wd) * size) / 100;
    if (need > b.w + 0.5) size = (b.w * 100) / this.widthAt(wd);
    return { size, wd, width: (this.widthAt(wd) * size) / 100 };
  }

  fit(b: Box, align: Align = 'left', maxWd = 151, minWd = 25, valign: 'top' | 'bottom' | 'middle' = 'bottom') {
    const { size, wd, width } = this.solve(b, maxWd, minWd);
    const ink = ((this.asc + this.desc) * size) / 100;
    const x = align === 'left' ? b.x : align === 'right' ? b.x + b.w - width : b.x + (b.w - width) / 2;
    const inkTop = valign === 'top' ? b.y : valign === 'middle' ? b.y + (b.h - ink) / 2 : b.y + b.h - ink;
    // the element's box top sits (base - asc) above the ink top
    const y = inkTop - ((this.base - this.asc) * size) / 100;
    this.apply(size, wd, x, y);
    return { size, wd, width, x, y };
  }

  apply(size: number, wd: number, x: number, y: number) {
    const s = Math.round(size * 20) / 20, w = Math.round(wd * 10) / 10;
    if (s !== this.size || w !== this.wd) {
      if (s !== this.size) this.el.style.fontSize = `${s}px`;
      if (w !== this.wd) this.el.style.fontVariationSettings = `'wdth' ${w}, 'ROND' ${this.rond}, 'opsz' 144`;
      this.size = s; this.wd = w;
    }
    this.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
  }
}
