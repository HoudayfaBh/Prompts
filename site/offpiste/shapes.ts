// OFFPISTE: board and ski outlines. One source for the 3D geometry, the base
// graphics and the artwork templates given to GPT Image (art/offpiste), so a
// generated top sheet lands on exactly the shape it was painted for.
// Units are metres. y runs from the tail (-L/2) to the nose (+L/2).

export type Kind = 'board' | 'ski';

export interface Outline {
  kind: Kind;
  L: number;          // length
  nose: number;       // full width where the nose curve starts
  waist: number;      // full width at the waist
  tail: number;       // full width where the tail curve starts
  noseCap: number;    // length of the nose curve
  tailCap: number;
  noseP: number;      // superellipse power of the nose curve: 2 = round, higher = blunter
  tailP: number;
  waistAt?: number;   // 0..1 between tail and nose contact, 0.5 = centred
  swallow?: { depth: number; open: number };  // V notch cut into the tail
  kick: [number, number];  // nose and tail rise towards the top sheet
  thick: number;
  gap?: number;       // skis: space between the pair
}

/** Half width of one plank at height y (0 beyond the ends). */
export function halfWidth(s: Outline, y: number): number {
  const yN = s.L / 2 - s.noseCap, yT = -s.L / 2 + s.tailCap;
  const cap = (w: number, v: number, p: number) =>
    v >= 1 ? 0 : (w / 2) * Math.pow(Math.max(0, 1 - Math.pow(v, p)), 1 / p);
  if (y > yN) return cap(s.nose, (y - yN) / s.noseCap, s.noseP);
  if (y < yT) return cap(s.tail, (yT - y) / s.tailCap, s.tailP);
  const u = (y - yT) / (yN - yT);
  const a = s.waistAt ?? 0.5;
  // sidecut: straight line between the contact widths, pulled in to the waist
  const k = u < a ? u / a : (1 - u) / (1 - a);
  const lin = s.tail / 2 + (s.nose / 2 - s.tail / 2) * u;
  const atWaist = s.tail / 2 + (s.nose / 2 - s.tail / 2) * a;
  return lin - (atWaist - s.waist / 2) * (1 - (1 - k) * (1 - k));
}

/** Half width of the swallowtail notch at y (0 = no notch). */
export function notch(s: Outline, y: number): number {
  if (!s.swallow) return 0;
  const d = (y + s.L / 2) / s.swallow.depth;
  return d >= 1 ? 0 : (s.swallow.open / 2) * (1 - d) ** 1.35;
}

/** Rise of the plank towards its top sheet at y (rocker in nose and tail). */
export function rise(s: Outline, y: number): number {
  const yN = s.L / 2 - s.noseCap * 1.6, yT = -s.L / 2 + s.tailCap * 1.6;
  if (y > yN) { const v = (y - yN) / (s.L / 2 - yN); return s.kick[0] * v * v; }
  if (y < yT) { const v = (yT - y) / (yT + s.L / 2); return s.kick[1] * v * v; }
  return 0;
}

/** Planks of a product: one board, or a pair of skis side by side (x offsets). */
export function planks(s: Outline): number[] {
  if (s.kind === 'board') return [0];
  const w = Math.max(s.nose, s.tail), g = s.gap ?? 0.03;
  return [-(w + g) / 2, (w + g) / 2];
}

/** Full width of the product (both skis and the gap). */
export function span(s: Outline): number {
  const w = Math.max(s.nose, s.tail, s.waist);
  return s.kind === 'board' ? w : 2 * w + (s.gap ?? 0.03);
}

/** Closed polygon(s) of the product in metres, for drawing templates and masks. */
export function polygons(s: Outline, rows = 400): [number, number][][] {
  const out: [number, number][][] = [];
  for (const dx of planks(s)) {
    if (!s.swallow) {
      const right: [number, number][] = [], left: [number, number][] = [];
      for (let i = 0; i <= rows; i++) {
        const y = -s.L / 2 + (s.L * i) / rows, h = halfWidth(s, y);
        right.push([dx + h, y]); left.unshift([dx - h, y]);
      }
      out.push([...right, ...left]);
    } else {
      // walk up the right edge, down the left edge, then in and out of the notch
      const pts: [number, number][] = [];
      for (let i = 0; i <= rows; i++) { const y = -s.L / 2 + (s.L * i) / rows; pts.push([dx + halfWidth(s, y), y]); }
      for (let i = rows; i >= 0; i--) { const y = -s.L / 2 + (s.L * i) / rows; pts.push([dx - halfWidth(s, y), y]); }
      const n = 60;
      for (let i = 0; i <= n; i++) { const y = -s.L / 2 + (s.swallow.depth * i) / n; pts.push([dx - Math.min(notch(s, y), halfWidth(s, y)), y]); }
      for (let i = n; i >= 0; i--) { const y = -s.L / 2 + (s.swallow.depth * i) / n; pts.push([dx + Math.min(notch(s, y), halfWidth(s, y)), y]); }
      out.push(pts);
    }
  }
  return out;
}
