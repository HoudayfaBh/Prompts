/** What each section shows behind its words, and in which two colours. */
export type Rect = [number, number, number, number];
export interface Sway { at: [number, number]; r: number; by: [number, number]; speed: number; ph?: number }
export interface Scene {
  id: string;
  paper: string; ink: string; hi: string; acc: string;
  /** image names; a section with several changes between them */
  img?: string[];
  kind?: 'field' | 'desk';
  neg?: boolean; flat?: boolean;
  lev?: [number, number, number];
  tone?: number; sat?: boolean;
  /** darkness at which lines begin, and at which they close up */
  cut?: number; solid?: number;
  /** nothing is drawn beyond the edge of the picture */
  edge?: boolean;
  ratio?: number;
  rect?: (w: number, h: number, p: number) => Rect;
  sway?: Sway[][];
}
export const BONE = '#e9e7df', INK = '#0b0b0a', AMBER = '#ff9d0a', COBALT = '#1d2bd6', WHITE = '#fffefa', FLAME = '#ff5a00';

const small = (w: number, h: number) => w < 820 || w / h < 0.9;
/** A picture of the given ratio with its bottom edge on the bottom of the frame. */
const foot = (w: number, h: number, ratio: number, scale: number, x: number, drop = 0): Rect => {
  const pw = Math.max(w * scale, h * ratio * scale * 0.96), ph = pw / ratio;
  return [w * x, h - ph + drop * ph, pw, ph];
};
const caste = (w: number, h: number): Rect => {
  if (small(w, h)) { const pw = w * 1.28; return [-w * 0.14, h * 0.10, pw, pw * 0.747]; }
  const ph = Math.min(h * 0.97, w * 0.57), pw = ph / 0.747;
  return [w - pw * 0.965, h * 0.545 - ph / 2, pw, ph];
};

export const castes = ['scout', 'cutter', 'carrier', 'builder', 'soldier', 'nurse'];

export const scenes: Scene[] = [
  { id: 'top', paper: BONE, ink: INK, hi: '#f8f6f0', acc: FLAME, img: ['hero'], sat: true, ratio: 16 / 9, lev: [0.0, 0.94, 1.5], cut: 0.17, solid: 0.87, tone: 0.5,
    rect: (w, h) => (small(w, h) ? (() => { const pw = Math.max(w * 1.62, h * 0.62); return [w * 1.06 - pw, h - pw / (16 / 9) - h * 0.015, pw, pw / (16 / 9)] as Rect; })() : foot(w, h, 16 / 9, 0.96, 0.085, 0.0)) },
  { id: 'trails', paper: INK, ink: AMBER, hi: INK, acc: BONE, kind: 'field', flat: true, tone: 0.2 },
  { id: 'castes', paper: AMBER, ink: INK, hi: '#ffc04d', acc: WHITE, img: castes, ratio: 1 / 0.747, lev: [0.0, 0.92, 1.1], cut: 0.24, solid: 0.9, tone: 0.4,
    rect: caste,
    sway: [
      [{ at: [0.08, 0.07], r: 0.16, by: [0.02, -0.035], speed: 1.3 }, { at: [0.05, 0.2], r: 0.12, by: [0.012, 0.03], speed: 1.7, ph: 2 }, { at: [0.75, 0.5], r: 0.2, by: [0, 0.008], speed: 0.8 }],
      [{ at: [0.6, 0.2], r: 0.4, by: [-0.018, 0.012], speed: 0.9 }, { at: [0.04, 0.72], r: 0.12, by: [0.02, 0.02], speed: 1.9 }, { at: [0.66, 0.68], r: 0.2, by: [0, 0.007], speed: 0.8, ph: 1 }],
      [{ at: [0.3, 0.22], r: 0.36, by: [0.016, 0.014], speed: 1 }, { at: [0.06, 0.55], r: 0.14, by: [0.014, 0.03], speed: 1.8, ph: 1 }, { at: [0.55, 0.78], r: 0.2, by: [0.004, 0.008], speed: 0.8 }],
      [{ at: [0.5, 0.2], r: 0.8, by: [0, 0.011], speed: 0.8 }, { at: [0.12, 0.42], r: 0.09, by: [-0.014, 0.018], speed: 1.8 }, { at: [0.45, 0.42], r: 0.09, by: [0.012, 0.02], speed: 2.1, ph: 2 }, { at: [0.62, 0.42], r: 0.09, by: [-0.012, 0.016], speed: 1.6, ph: 4 }],
      [{ at: [0.22, 0.74], r: 0.15, by: [0.024, 0.004], speed: 1.1 }, { at: [0.36, 0.74], r: 0.15, by: [-0.024, 0.004], speed: 1.1 }, { at: [0.84, 0.08], r: 0.2, by: [0.01, 0.03], speed: 1.7, ph: 1 }, { at: [0.1, 0.22], r: 0.14, by: [-0.015, 0.03], speed: 1.5, ph: 3 }],
      [{ at: [0.22, 0.6], r: 0.2, by: [0.006, 0.02], speed: 1 }, { at: [0.14, 0.5], r: 0.13, by: [-0.016, 0.024], speed: 1.8, ph: 2 }, { at: [0.78, 0.5], r: 0.24, by: [0, 0.01], speed: 0.7 }],
    ] },
  { id: 'run', paper: COBALT, ink: '#0f1790', hi: COBALT, acc: AMBER, kind: 'desk' },
  { id: 'bridge', paper: BONE, ink: COBALT, hi: '#f4f2ea', acc: FLAME, img: ['bridge'], ratio: 2688 / 1152, lev: [0.0, 0.92, 1.2], cut: 0.13, solid: 0.9, tone: 0.4,
    rect: (w, h) => { const r = 2688 / 1152, pw = small(w, h) ? h * 0.5 * r : Math.max(w * 1.03, h * 0.6 * r), ph = pw / r; return [(w - pw) / 2, h - ph * (small(w, h) ? 1.06 : 0.97), pw, ph]; },
    sway: [[{ at: [0.17, 0.78], r: 0.09, by: [0.006, 0.004], speed: 1.2 }, { at: [0.27, 0.8], r: 0.1, by: [0.007, 0.003], speed: 1, ph: 2 }, { at: [0.35, 0.82], r: 0.1, by: [-0.007, 0.006], speed: 1.1, ph: 1 }, { at: [0.65, 0.78], r: 0.1, by: [0.006, 0.005], speed: 1.3, ph: 3 }]] },
  { id: 'nest', paper: '#0a0a09', ink: BONE, hi: INK, acc: AMBER, img: ['nest'], neg: true, edge: true, ratio: 1520 / 2688, lev: [0.05, 0.86, 0.9], tone: 0.3,
    rect: (w, h, p) => {
      const sm = small(w, h), pw = sm ? w * 2.5 : Math.min(w * 0.78, h * 1.35), ph = pw * 2688 / 1520, top = sm ? h * 0.5 : 0;
      return [(sm ? w * 0.5 : w * 0.6) - pw * 0.493, top - p * (ph + top - h), pw, ph];
    } },
  { id: 'quorum', paper: BONE, ink: INK, hi: '#f8f6f0', acc: FLAME, img: ['ring'], edge: true, ratio: 1, lev: [0.0, 0.92, 1.05], cut: 0.22, solid: 0.92, tone: 0.42,
    rect: (w, h) => { if (small(w, h)) { const s = w * 0.98; return [w * 0.01, h * 0.1, s, s]; } const s = Math.min(h * 0.86, w * 0.52); return [w - s - w * 0.02, (h - s) / 2 + 16, s, s]; },
    sway: [[{ at: [0.4, 0.4], r: 0.1, by: [0.006, 0.006], speed: 1.9 }, { at: [0.6, 0.42], r: 0.1, by: [-0.006, 0.006], speed: 1.6, ph: 2 }, { at: [0.6, 0.6], r: 0.1, by: [-0.006, -0.006], speed: 1.8, ph: 1 }, { at: [0.4, 0.6], r: 0.1, by: [0.006, -0.006], speed: 1.5, ph: 3 }]] },
  { id: 'plans', paper: AMBER, ink: INK, hi: '#ffc04d', acc: WHITE, img: ['sizes'], ratio: 2688 / 1152, lev: [0.0, 0.92, 1.1], cut: 0.24, solid: 0.9, tone: 0.4,
    rect: (w, h) => { if (small(w, h)) { const pw = w * 1.02; return [-w * 0.01, 192, pw, pw * 0.4286]; } const pw = w * 0.875; return [w - pw, Math.max(36, h * 0.565 - pw * 0.362), pw, pw * 0.4286]; },
    sway: [[{ at: [0.5, 0.25], r: 0.14, by: [-0.006, 0.02], speed: 1.4 }, { at: [0.22, 0.6], r: 0.08, by: [-0.006, 0.018], speed: 1.8, ph: 2 }, { at: [0.04, 0.7], r: 0.05, by: [-0.005, 0.014], speed: 2.2, ph: 1 }, { at: [0.9, 0.5], r: 0.2, by: [0, 0.01], speed: 0.7 }]] },
  { id: 'start', paper: INK, ink: AMBER, hi: INK, acc: FLAME, img: ['hero'], sat: true, flat: true, ratio: 16 / 9, lev: [0.0, 0.94, 1.5], cut: 0.3, solid: 0.95, tone: 0.22,
    rect: (w, h) => (small(w, h) ? (() => { const pw = Math.max(w * 1.6, h * 0.6); return [w * 1.04 - pw, h * 0.52 - pw / (16 / 9) / 2, pw, pw / (16 / 9)] as Rect; })() : foot(w, h, 16 / 9, 0.9, 0.155, -0.02)) },
];
