import type { StrokeSpec } from './stroke';

// The whole site is one tall painting. World units are screen heights, x from 0 to the aspect,
// y down from the top of the painting. Everything (plates, strokes, the dragon) is placed here,
// so that at the end the camera can step back and show it as a hanging scroll.

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type Rect = { x: number; y: number; w: number; h: number };
export type Work = { specs: StrokeSpec[]; rect: Rect; text: { x: number; y: number; align: 'l' | 'r' } };

// A picture is shown through two quick passes of a wide brush, the way a block is painted:
// side by side for a portrait, back and forth for a landscape, two slants for a square.
export function passes(r: Rect, kind: 'v' | 'h' | 'd', seed: number): StrokeSpec[] {
  const base = { dry: 0.5, bristles: 120, split: 0.7 };
  if (kind === 'v') {
    const w = r.w * 0.64;
    const col = (cx: number, y0: number, y1: number, k: number): StrokeSpec => ({ ...base, seed: seed + k,
      pts: [[cx + 0.01, y0], [cx - 0.015, mix(y0, y1, 0.35)], [cx + 0.012, mix(y0, y1, 0.7)], [cx - 0.005, y1]],
      width: [w * 0.92, w * 1.02, w, w * 0.96, w * 0.82] });
    return [col(r.x + r.w * 0.29, r.y - 0.05, r.y + r.h + 0.02, 0), col(r.x + r.w * 0.71, r.y + 0.01, r.y + r.h + 0.06, 7)];
  }
  const w = r.h * 0.64;
  const row = (cy: number, a: number, b: number, tilt: number, k: number): StrokeSpec => ({ ...base, seed: seed + k,
    pts: [[a, cy - tilt], [mix(a, b, 0.35), cy - tilt * 0.3 - 0.012], [mix(a, b, 0.7), cy + tilt * 0.3 + 0.008], [b, cy + tilt]],
    width: [w * 0.9, w * 1.02, w, w * 0.95, w * 0.8] });
  const t = kind === 'd' ? r.h * 0.12 : 0.01;
  return [row(r.y + r.h * 0.29, r.x - 0.05, r.x + r.w + 0.02, t, 0), row(r.y + r.h * 0.71, r.x + r.w + 0.05, r.x - 0.02, -t, 7)];
}

export type Layout = {
  A: number; narrow: boolean;
  storm: Rect; kanji: Rect; dragon: Rect;
  cloudsBack: Rect; cloudsFront: Rect; wisps: (Rect & { k: number; d: number })[];
  big: StrokeSpec; bigFrom: number; bigTo: number;
  statementY: number;
  practice: { spec: StrokeSpec; text: { x: number; y: number; align: 'l' | 'r' } }[];
  coil: Rect;
  workHeadY: number; works: Work[]; workWisps: (Rect & { k: number; d: number })[];
  redTop: number; tail: Rect; mantraY: number; factsY: number;
  endTop: number; endBank: Rect; sign: Rect; seal: Rect;
  H: number;
};

export function layout(A: number): Layout {
  const narrow = A < 0.9;
  if (narrow) return phone(A);
  const s = Math.max(A, 1.78);
  const storm = { x: (A - s) * 0.5, y: 0, w: s, h: s };
  const dW = Math.min(1.12, A * 0.62);
  const dragon = { x: A - dW * 0.93, y: 0.1, w: dW, h: dW / 1.3355 };
  const kanji = { x: A * 0.075, y: 0.17, w: 0.66, h: 0.66 };

  const big: StrokeSpec = {
    pts: [[-0.12, 1.42], [A * 0.18, 1.3], [A * 0.45, 1.25], [A * 0.72, 1.12], [A + 0.16, 1.0]],
    width: [0.5, 0.6, 0.58, 0.52, 0.44, 0.34],
    seed: 3.1, dry: 0.5, bristles: 150, split: 0.9,
  };

  const P = (y: number, x0: number, x1: number, lift: number, w: number, seed: number, dir = 1): StrokeSpec => ({
    pts: dir > 0
      ? [[x0, y + lift * 0.4], [mix(x0, x1, 0.3), y - lift * 0.2], [mix(x0, x1, 0.7), y - lift * 0.1], [x1, y + lift]]
      : [[x1, y + lift * 0.4], [mix(x1, x0, 0.3), y - lift * 0.2], [mix(x1, x0, 0.7), y - lift * 0.1], [x0, y + lift]],
    width: [w * 0.7, w * 1.08, w, w * 0.86, w * 0.55], seed, dry: 0.75, bristles: 90, split: 0.85,
  });
  const practice = [
    { spec: P(2.62, A * 0.04, A * 0.52, 0.06, 0.21, 11.3), text: { x: A * 0.58, y: 2.56, align: 'l' as const } },
    { spec: P(3.04, A * 0.45, A * 0.96, 0.08, 0.21, 23.7, -1), text: { x: A * 0.39, y: 2.98, align: 'r' as const } },
    { spec: P(3.46, A * 0.08, A * 0.57, 0.05, 0.21, 37.9), text: { x: A * 0.63, y: 3.4, align: 'l' as const } },
  ];
  const coil = { x: -0.05, y: 2.05, w: A + 0.1, h: (A + 0.1) / 1.7778 };

  const works: Work[] = [];
  {
    const r = { x: A * 0.1, y: 4.12, w: 0.56, h: 0.84 };
    works.push({ rect: r, text: { x: r.x + r.w + 0.12, y: 4.42, align: 'l' }, specs: passes(r, 'v', 5.5) });
  }
  {
    const w = Math.min(0.98, A * 0.52), r = { x: A * 0.94 - w, y: 5.2, w, h: w / 1.7684 };
    works.push({ rect: r, text: { x: r.x - 0.1, y: 5.36, align: 'r' }, specs: passes(r, 'h', 17.2) });
  }
  {
    const r = { x: A * 0.12, y: 6.0, w: 0.66, h: 0.66 };
    works.push({ rect: r, text: { x: r.x + r.w + 0.12, y: 6.2, align: 'l' }, specs: passes(r, 'd', 29.4) });
  }

  const redTop = 7.05;
  const tH = 1.1;
  const tail = { x: A * 0.6, y: redTop - 0.5, w: tH / 1.5, h: tH };
  const endTop = 8.35;
  const endBank = { x: -0.1, y: endTop - 0.28, w: A + 0.2, h: (A + 0.2) / 2.357 };
  const H = 9.0;
  const sign = { x: A - 0.2, y: H - 0.62, w: 0.1, h: 0.1 };
  const seal = { x: A - 0.205, y: H - 0.42, w: 0.11, h: 0.11 };

  return {
    A, narrow, storm, kanji, dragon,
    cloudsBack: { x: -0.1, y: 0.5, w: A + 0.2, h: (A + 0.2) / 2.357 },
    cloudsFront: { x: -0.3, y: 0.8, w: A + 0.6, h: (A + 0.6) / 2.357 },
    wisps: [
      { x: A * 0.58, y: -0.06, w: 0.9, h: 0.382, k: 0, d: 1.18 },
    ],
    big, bigFrom: 0.16, bigTo: 0.78,
    statementY: 1.98,
    practice, coil,
    workHeadY: 3.92, works,
    workWisps: [
      { x: A * 0.5, y: 4.0, w: 1.2, h: 0.514, k: 2, d: 0.8 },
      { x: -0.3, y: 5.3, w: 1.1, h: 0.471, k: 3, d: 0.75 },
    ],
    redTop, tail, mantraY: redTop + 0.38, factsY: redTop + 0.86,
    endTop, endBank, sign, seal, H,
  };
}

// Phones: one column, the same painting told narrower and a little shorter.
function phone(A: number): Layout {
  // the plate is placed so that its fire burns behind the calligraphy
  const s = 1.75;
  const storm = { x: A * 0.42 - 0.32 * s, y: 0.27 - 0.4 * s, w: s, h: s };
  const dW = A * 1.3;
  const dragon = { x: A - dW * 0.84, y: 0.34, w: dW, h: dW / 1.3355 };
  const kanji = { x: A * 0.07, y: 0.1, w: A * 0.78, h: A * 0.78 };
  const big: StrokeSpec = {
    pts: [[-0.08, 1.4], [A * 0.3, 1.36], [A * 0.7, 1.3], [A + 0.1, 1.22]],
    width: [0.36, 0.42, 0.4, 0.34, 0.24], seed: 3.1, dry: 0.5, bristles: 110, split: 0.9,
  };
  const P = (y: number, w: number, seed: number): StrokeSpec => ({
    pts: [[A * 0.08, y + 0.02], [A * 0.35, y - 0.015], [A * 0.65, y - 0.01], [A * 0.92, y + 0.03]],
    width: [w * 0.75, w * 1.05, w, w * 0.9, w * 0.6], seed, dry: 0.55, bristles: 60, split: 0.7,
  });
  const practice = [0, 1, 2].map((i) => ({ spec: P(2.45 + i * 0.42, 0.09, 11.3 + i * 12), text: { x: A * 0.08, y: 2.53 + i * 0.42, align: 'l' as const } }));
  const coil = { x: -0.3, y: 2.2, w: A + 0.6, h: (A + 0.6) / 1.7778 };
  const works: Work[] = [];
  const rw = A * 0.86;
  const rects = [{ x: A * 0.07, y: 3.85, w: rw * 0.78, h: rw * 0.78 * 1.5 }, { x: A * 0.07, y: 4.75, w: rw, h: rw / 1.7684 }, { x: A * 0.07, y: 5.35, w: rw, h: rw }];
  rects.forEach((r, i) => works.push({ rect: r, text: { x: A * 0.08, y: r.y + r.h + 0.04, align: 'l' }, specs: passes(r, i === 0 ? 'v' : i === 1 ? 'h' : 'd', 5.5 + i * 9) }));
  const redTop = 6.3;
  const tail = { x: A * 0.42, y: redTop - 0.35, w: A * 0.6, h: A * 0.9 };
  const endTop = 7.6;
  const H = 8.15;
  return {
    A, narrow: true, storm, kanji, dragon,
    cloudsBack: { x: -0.4, y: 0.62, w: A + 0.8, h: (A + 0.8) / 2.357 },
    cloudsFront: { x: -0.5, y: 0.86, w: A + 1.0, h: (A + 1.0) / 2.357 },
    wisps: [{ x: A * 0.3, y: 0.02, w: 0.6, h: 0.257, k: 0, d: 1.18 }],
    big, bigFrom: 0.12, bigTo: 0.7,
    statementY: 1.85, practice, coil,
    workHeadY: 3.6, works,
    workWisps: [{ x: -0.2, y: 4.3, w: 0.9, h: 0.386, k: 2, d: 0.8 }],
    redTop, tail, mantraY: redTop + 0.3, factsY: redTop + 0.66,
    endTop, endBank: { x: -0.3, y: endTop - 0.2, w: A + 0.6, h: (A + 0.6) / 2.357 },
    sign: { x: A - 0.14, y: H - 0.5, w: 0.07, h: 0.07 }, seal: { x: A - 0.15, y: H - 0.34, w: 0.08, h: 0.08 }, H,
  };
}

// Scroll (screens) -> camera. The camera walks down the painting 1:1, pauses on the signature
// while the seal is pressed, then steps straight back until the whole scroll hangs in the alcove.
export type Cam = { top: number; height: number; zoom: number; cx: number };
export const timeline = (L: Layout) => {
  const end = L.H - 1, hold = 0.45, back = 1.8;
  return { end, hold, back, total: end + hold + back };
};
export function camera(L: Layout, S: number, fin: { top: number; height: number; left: number }): Cam {
  const { end, hold, back } = timeline(L);
  if (S <= end + hold) return { top: Math.min(Math.max(S, 0), end), height: 1, zoom: 0, cx: L.A / 2 };
  const z = smooth(0, 1, (S - end - hold) / back);
  const height = Math.exp(Math.log(fin.height) * z);
  // a dolly about the one point that stays fixed on screen between the two framings
  const F = (fin.top - end * fin.height) / (1 - fin.height);
  const Fx = fin.left / (1 - fin.height);
  return { top: F - (F - end) * height, height, zoom: z, cx: Fx * (1 - height) + (L.A * height) / 2 };
}
