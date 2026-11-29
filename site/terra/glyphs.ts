// The house letters. Wide, low, and waisted: stems thin at mid-height and spread at head and foot,
// the way wind wears a standing rock. Cap height is 100 units, y runs down.

/** A standing stroke centred on x, from y0 to y1. */
const stem = (x: number, y0 = 0, y1 = 100, w = 17.5, e = 3.4) => {
  const a = w / 2, b = a + e, h = y1 - y0, m = y0 + h / 2;
  return `M${x - b} ${y0}L${x + b} ${y0}C${x + a + 1} ${y0 + h * 0.14} ${x + a} ${y0 + h * 0.3} ${x + a} ${m}`
    + `C${x + a} ${y1 - h * 0.3} ${x + a + 1} ${y1 - h * 0.14} ${x + b} ${y1}L${x - b} ${y1}`
    + `C${x - a - 1} ${y1 - h * 0.14} ${x - a} ${y1 - h * 0.3} ${x - a} ${m}C${x - a} ${y0 + h * 0.3} ${x - a - 1} ${y0 + h * 0.14} ${x - b} ${y0}Z`;
};
/** A lying stroke from x0 that spreads toward its end at x1; `flat` keeps one edge straight. */
const arm = (x0: number, x1: number, y: number, t: number, e: number, flat: 'top' | 'foot' | '' = '') => {
  const d = x1 - x0, up = flat === 'top' ? 0 : e, dn = flat === 'foot' ? 0 : e;
  return `M${x0} ${y}L${x0 + d * 0.35} ${y}C${x0 + d * 0.7} ${y} ${x0 + d * 0.9} ${y - up * 0.5} ${x1} ${y - up}`
    + `L${x1} ${y + t + dn}C${x0 + d * 0.9} ${y + t + dn * 0.5} ${x0 + d * 0.7} ${y + t} ${x0 + d * 0.35} ${y + t}L${x0} ${y + t}Z`;
};
/** The same, mirrored to open leftward. */
const armL = (x0: number, x1: number, y: number, t: number, e: number, flat: 'top' | 'foot' | '' = '') => {
  const d = x0 - x1, up = flat === 'top' ? 0 : e, dn = flat === 'foot' ? 0 : e;
  return `M${x0} ${y}L${x0} ${y + t}L${x0 - d * 0.35} ${y + t}C${x0 - d * 0.7} ${y + t} ${x0 - d * 0.9} ${y + t + dn * 0.5} ${x1} ${y + t + dn}`
    + `L${x1} ${y - up}C${x0 - d * 0.9} ${y - up * 0.5} ${x0 - d * 0.7} ${y} ${x0 - d * 0.35} ${y}Z`;
};

export interface Glyph { w: number; d: string }
export const glyphs: Record<string, Glyph> = {
  T: { w: 126, d: stem(63) + arm(63, 126, 0, 13, 3, 'top') + armL(63, 0, 0, 13, 3, 'top') },
  E: { w: 94, d: stem(12) + arm(12, 94, 0, 13, 3, 'top') + arm(12, 84, 43.5, 12, 1.6) + arm(12, 96, 87, 13, 3, 'foot') },
  R: {
    w: 120,
    d: stem(12)
      + 'M12 0L70 0C100 0 112 12 112 28.5C112 45 100 57 70 57L12 57L12 44.5L69 44.5C86 44.5 93 39 93 28.7C93 18.4 86 13 69 13L12 13Z'
      + 'M54 53L77 53C88 68 102 84 121 100L95 100C78 86 65 71 54 53Z',
  },
  A: { w: 140, d: 'M58 0L81 0C92 34 112 68 142 100L116 100C95 77 78 51 69.5 22C61 51 45 77 24 100L-2 100C28 68 48 34 58 0ZM35 69L105 69L111 81.5L28 81.5Z' },
  H: { w: 126, d: stem(12) + stem(114) + 'M12 43.5L114 43.5L114 56L12 56Z' },
};
/** Space between letters, with the pairs that need help. */
const GAP = 13;
const kern: Record<string, number> = { TE: 0, RA: -8, AE: -7, RR: -3, ER: 1, ET: 0, TH: 0, HE: 3 };

export interface Word { width: number; letters: { c: string; x: number; w: number; d: string }[] }
export function setWord(text: string): Word {
  let x = 0;
  const letters = [...text].map((c, i) => {
    const g = glyphs[c];
    if (i) x += GAP + (kern[text[i - 1] + c] ?? 0);
    const l = { c, x, w: g.w, d: g.d };
    x += g.w;
    return l;
  });
  return { width: x, letters };
}
/** The wordmark as inline SVG. */
export function wordSVG(text: string) {
  const w = setWord(text);
  return `<svg viewBox="-2 0 ${w.width + 4} 100" aria-hidden="true" fill="currentColor">${w.letters.map((l) => `<path transform="translate(${l.x} 0)" d="${l.d}"/>`).join('')}</svg>`;
}
