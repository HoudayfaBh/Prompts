// One vertical painted world, measured in screen heights from the top of the hero.
// Scroll (S, screens) moves a camera (C, screens) through it; the camera slows at the arcade.
// Every layer's screen position is (worldY - C * k), k < 1 for distant plates.

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Measured on the plates (art/aurel/info.json).
export const ASPECT = { dusk: 16 / 9, pines: 2.3301, night: 0.8, arcade: 1.7885, mist: 2.3301, dawn: 16 / 9, world: 0.6641 };
export const ARCHES: [number, number, number, number][] = [
  [0.1466, 0.3055, 0.3484, 0.8314],
  [0.4000, 0.3051, 0.5982, 0.8314],
  [0.6487, 0.3051, 0.8492, 0.8309],
];
export const PINES_BOTTOM = [0.0514, 0.0621, 0.1459];
export const MIST_BOTTOM = [0.2864, 0.3021, 0.4999];
export const DUSK_HORIZON = 0.705; // lake horizon on the dusk / dawn plates
export const DAWN_SUN: [number, number] = [0.535, 0.70];
/** The upside-down mist under each band is squashed to this fraction of its painted height. */
export const TAIL_K = 0.7;

export type Layout = ReturnType<typeof layout>;

export function layout(asp: number) {
  const narrow = asp < 1;
  // Plates cover the width (with a little room for pointer parallax).
  const wDusk = Math.max(asp, ASPECT.dusk) * 1.05;
  const hDusk = wDusk / ASPECT.dusk;
  const wBand = Math.max(asp, 1.3) * 1.04;
  const hPines = wBand / ASPECT.pines;
  const hMist = wBand / ASPECT.mist;
  const wNight = Math.max(asp, 1.0) * 1.04;
  const hNight = wNight / ASPECT.night;
  const wArc = narrow ? asp * 1.0 : Math.min(asp * 0.7, 1.32);
  const hArc = wArc / ASPECT.arcade;

  const PINES_Y = narrow ? 0.86 : 0.8;   // crowns just peeking at the bottom of the hero
  const TAIL = 0.86 * TAIL_K; // the upside-down mist under each band: its billows end at this fraction of its height
  const HOUSE_Y = PINES_Y + hPines + hMist * TAIL + 0.08; // the house text, just under the night clouds
  const LIST_Y = HOUSE_Y + 0.95;            // "Three doors"
  const ARCADE_Y = LIST_Y + (narrow ? 0.3 : 0.1);
  const WATER_Y = ARCADE_Y + hArc;          // the terrace's bottom step meets the water
  const ARC_FRAME = ARCADE_Y - (narrow ? 0.3 : 0.2); // camera C at which the arcade is framed
  const CRAFT_Y = WATER_Y + 0.55;
  const MIST_Y = CRAFT_Y + 1.05;
  const END = MIST_Y + hMist + hMist * TAIL_K + 0.02; // camera at rest on the dawn, the last billow just gone
  const dawnFinalTop = (narrow ? 0.56 : 0.6) - DUSK_HORIZON * hDusk; // horizon a little above centre

  return {
    asp, narrow, wDusk, hDusk, wBand, hPines, hMist, wNight, hNight, wArc, hArc,
    PINES_Y, TAIL, HOUSE_Y, LIST_Y, ARCADE_Y, WATER_Y, ARC_FRAME, CRAFT_Y,
    MIST_Y, END, dawnFinalTop,
    // Where the hero text sits (screen y at C = 0).
    duskTop: (narrow ? 0.62 : 0.7) - DUSK_HORIZON * hDusk,
  };
}

/** The camera holds still a while at the arcade, so it can be looked into. Returns S <-> C maps. */
export function camera(L: Layout) {
  const holds = [{ c: L.ARC_FRAME, half: 0.07, ramp: 0.12, extra: 2.6 }];
  const step = 0.001, n = Math.ceil((L.END + 0.001) / step) + 1;
  const sOf = new Float32Array(n);
  let s = 0;
  for (let i = 0; i < n; i++) {
    sOf[i] = s;
    const c = i * step;
    let v = 1;
    for (const h of holds) {
      const d = Math.abs(c - h.c);
      v += h.extra * (d < h.half ? 1 : d < h.half + h.ramp ? 0.5 + 0.5 * Math.cos(Math.PI * (d - h.half) / h.ramp) : 0);
    }
    s += v * step;
  }
  const total = sOf[n - 1];
  const cOf = (S: number) => {
    if (S <= 0) return 0; if (S >= total) return L.END;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sOf[m] <= S) lo = m; else hi = m; }
    const t = (S - sOf[lo]) / (sOf[hi] - sOf[lo] || 1);
    return (lo + t) * step;
  };
  const sAt = (C: number) => sOf[Math.round(clamp(C / step, 0, n - 1))];
  return { total, cOf, sAt };
}

/** Past the terrace the arcade and its water slow down, as if the camera tilted down to the reflection. */
export function waterCam(L: Layout, C: number) {
  const c0 = L.WATER_Y - 0.32, x = C - c0;
  return x <= 0 ? C : c0 + 0.4 * x + 0.18 * (1 - Math.exp(-x / 0.3));
}

/** Screen-space positions (in screen heights) of the plates for camera C. */
export function plates(L: Layout, C: number) {
  const pinesTop = L.PINES_Y - C;
  const mistTop = L.MIST_Y - C;
  const Cw = waterCam(L, C);
  return {
    Cw,
    duskTop: L.duskTop - C * 0.35,
    pinesTop,
    nightTop: 0.62 - C * 0.3,
    arcadeTop: L.ARCADE_Y - Cw,
    waterY: L.WATER_Y - Cw,
    mistTop,
    dawnTop: L.dawnFinalTop + Math.max(0, L.END - C) * 0.45,
  };
}
