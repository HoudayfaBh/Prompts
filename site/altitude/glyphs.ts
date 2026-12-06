// The display face is constructed, not set: every letter and figure is a handful of bars with a
// constant stroke, so a glyph can be any height and any width without its weight changing.
// That is what lets the wordmark climb.

/** One bar in the glyph's own box (origin top left). `r`: corner radii, top-left clockwise. */
export type Bar = { x: number; y: number; w: number; h: number; r: [number, number, number, number] };

const Z: [number, number, number, number] = [0, 0, 0, 0];

/**
 * @param w  glyph width
 * @param h  glyph height
 * @param sv thickness of upright strokes
 * @param sh thickness of level strokes
 */
export function glyph(ch: string, w: number, h: number, sv: number, sh: number): Bar[] {
  sh = Math.min(sh, h / 5.2);                 // three level strokes must fit with air between
  const R = Math.min(sv, sh) * 0.92;          // a turn: outer radius about one stroke, inner corner square
  const mid = (h - sh) / 2;
  const b = (x: number, y: number, bw: number, bh: number, r = Z): Bar => ({ x, y, w: bw, h: bh, r });
  const top = (r = Z) => b(0, 0, w, sh, r);
  const bot = (r = Z) => b(0, h - sh, w, sh, r);
  const bar = (r = Z, x0 = 0, x1 = w) => b(x0, mid, x1 - x0, sh, r);
  const left = (y0 = 0, y1 = h, r = Z) => b(0, y0, sv, y1 - y0, r);
  const right = (y0 = 0, y1 = h, r = Z) => b(w - sv, y0, sv, y1 - y0, r);
  const stem = () => b((w - sv) / 2, 0, sv, h);
  switch (ch) {
    case 'A': { const y = Math.min(h - 2 * sh, Math.max(sh * 2, h * 0.57 - sh / 2)); return [left(0, h, [R, 0, 0, 0]), right(0, h, [0, R, 0, 0]), top([R, R, 0, 0]), b(0, y, w, sh)]; }
    case 'L': return [left(), bot()];
    case 'T': return [top(), stem()];
    case 'I': return [top(), bot(), stem()];
    case 'U': return [left(0, h, [0, 0, 0, R]), right(0, h, [0, 0, R, 0]), bot([0, 0, R, R])];
    case 'D': return [left(), top([0, R, 0, 0]), bot([0, 0, R, 0]), right(0, h, [0, R, R, 0])];
    case 'E': return [left(), top(), bar(Z, 0, w * 0.88), bot()];
    case '0': return [left(0, h, [R, 0, 0, R]), right(0, h, [0, R, R, 0]), top([R, R, 0, 0]), bot([0, 0, R, R])];
    case '1': return [stem(), b(w * 0.1, 0, w * 0.4 + sv / 2, sh), bot()];
    case '2': return [top([0, R, 0, 0]), right(0, mid + sh, [0, R, R, 0]), bar([R, 0, R, 0]), left(mid, h, [R, 0, 0, 0]), bot()];
    case '3': return [top([0, R, 0, 0]), bar(Z, w * 0.22), bot([0, 0, R, 0]), right(0, h, [0, R, R, 0])];
    case '4': return [left(0, mid + sh), bar(), right()];
    case '5': return [top(), left(0, mid + sh, [0, 0, 0, R]), bar([0, R, 0, R]), right(mid, h, [0, R, R, 0]), bot([0, 0, R, 0])];
    case '6': return [top([R, 0, 0, 0]), left(0, h, [R, 0, 0, R]), bar([0, R, 0, 0]), right(mid, h, [0, R, R, 0]), bot([0, 0, R, R])];
    case '7': return [top([0, R, 0, 0]), right(0, h, [0, R, 0, 0])];
    case '8': return [left(0, h, [R, 0, 0, R]), right(0, h, [0, R, R, 0]), top([R, R, 0, 0]), bar(), bot([0, 0, R, R])];
    case '9': return [top([R, R, 0, 0]), left(0, mid + sh, [R, 0, 0, R]), bar([0, 0, 0, R]), right(0, h, [0, R, R, 0]), bot([0, 0, R, 0])];
  }
  return [];
}

/** The same glyphs as one SVG path, for the lockups set in the page. `h(i)`: height of the i-th glyph, standing on a shared baseline at `H`. */
export function path(text: string, o: { w: number; gap: number; sv: number; sh?: number; H: number; h?: (i: number) => number }): { d: string; width: number } {
  let d = '', x = 0, i = 0;
  const n = (v: number) => Math.round(v * 100) / 100;
  for (const ch of text) {
    const h = o.h ? o.h(i) : o.H, y0 = o.H - h;
    for (const q of glyph(ch, o.w, h, o.sv, o.sh ?? o.sv)) {
      const [tl, tr, br, bl] = q.r.map(n), X = n(x + q.x), Y = n(y0 + q.y), X1 = n(x + q.x + q.w), Y1 = n(y0 + q.y + q.h);
      d += `M${n(X + tl)} ${Y}H${n(X1 - tr)}${tr ? `A${tr} ${tr} 0 0 1 ${X1} ${n(Y + tr)}` : ''}V${n(Y1 - br)}${br ? `A${br} ${br} 0 0 1 ${n(X1 - br)} ${Y1}` : ''}H${n(X + bl)}${bl ? `A${bl} ${bl} 0 0 1 ${X} ${n(Y1 - bl)}` : ''}V${n(Y + tl)}${tl ? `A${tl} ${tl} 0 0 1 ${n(X + tl)} ${Y}` : ''}Z`;
    }
    x += o.w + o.gap; i++;
  }
  return { d, width: x - o.gap };
}
