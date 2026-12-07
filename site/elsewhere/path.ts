// ELSEWHERE — the walk: down the vestibule, a look up into the hall, then the long climb.
import { wallAt, tangentAt, pitch, T0, TL, EYE } from './house';

export type Pose = { x: number; y: number; z: number; a: number; p: number }; // a: heading in xz (forward = cos a, sin a); p: pitch up

const D = Math.PI / 180;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));

export const WALK = 0.85;           // walking line, metres in from the wall
export const BIAS = 13 * D;         // on the stair, look a little in towards the well
/** Where the eye goes on the climb: along the wall at first, out over the well halfway, up to the dome near the top. */
export function gaze(t: number) {
  const deg = t / D;
  const well = smooth(330, 370, deg) * (1 - smooth(410, 450, deg));
  const dome = smooth(480, 548, deg);
  return { bias: BIAS + 14 * D * well, pitch: 9 * D - 9 * D * well + 13 * D * dome };
}
const heading = (t: number) => { const [x, z] = tangentAt(t); return Math.atan2(z, x); };

// walking line: arc length table
const TS = T0 - 7 * D, TE = TL - 7 * D;
const line = (() => {
  const n = 6000, s = new Float64Array(n + 1);
  let p = wallAt(TS, WALK);
  for (let i = 1; i <= n; i++) { const q = wallAt(TS + ((TE - TS) * i) / n, WALK); s[i] = s[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
  return { n, s, len: s[n], tOf(L: number) { L = clamp(L, 0, s[n]); let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; (s[m] < L ? (lo = m) : (hi = m)); } const f = (L - s[lo]) / (s[hi] - s[lo] || 1); return TS + ((TE - TS) * (lo + f)) / n; }, sOf(t: number) { const i = clamp(((t - TS) / (TE - TS)) * n, 0, n); const i0 = Math.floor(i), i1 = Math.min(n, i0 + 1); return mix(s[i0], s[i1], i - i0); } };
})();

// the parts of the walk, each with a length in "metres of scroll"
const Z0 = 12.0, Z1 = 3.6;
export const U_A = Z0 - Z1;          // down the vestibule
export const U_B = 7.0;              // standing just inside, looking up and turning (no travel)
const FOOT = wallAt(TS, WALK);
const H_B = -165 * D;                // heading at the end of the look
const U_C0 = Math.hypot(FOOT[0], FOOT[1] - Z1);
export const U_C = U_C0;             // across to the foot of the stair
export const U_D = line.len;         // the climb
export const U_E = 5.0;              // at the top: turn to the well
export const U_END = U_A + U_B + U_C + U_D + U_E;
export const U_HALL = U_A;           // where you stand in the hall
export const U_STAIR = U_A + U_B + U_C;

export function poseAt(u: number): Pose {
  u = clamp(u, 0, U_END);
  if (u <= U_A) {
    return { x: 0, y: EYE, z: Z0 - u, a: -90 * D, p: 4 * D + 1 * D * smooth(U_A - 4, U_A, u) };
  }
  if (u <= U_A + U_B) {
    const f = (u - U_A) / U_B;
    const up = smooth(0.0, 0.42, f) * (1 - smooth(0.58, 1, f));
    return { x: 0, y: EYE, z: Z1, a: -90 * D + (H_B + 90 * D) * smooth(0.25, 1, f), p: mix(5 * D, 7 * D, f) + 58 * D * up };
  }
  if (u <= U_STAIR) {
    const f = (u - U_A - U_B) / U_C;
    const h1 = heading(TS) + BIAS * 0.4;
    // a short curve: leave along H_B, arrive along the stair
    const p0 = [0, Z1], p1 = FOOT, L = U_C0 * 0.55;
    const m0 = [Math.cos(H_B) * L, Math.sin(H_B) * L], m1 = [Math.cos(h1) * L, Math.sin(h1) * L];
    const t = f, t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    const x = h00 * p0[0] + h10 * m0[0] + h01 * p1[0] + h11 * m1[0];
    const z = h00 * p0[1] + h10 * m0[1] + h01 * p1[1] + h11 * m1[1];
    return { x, y: EYE, z, a: H_B + wrap(h1 - H_B) * smooth(0, 1, f), p: mix(7 * D, 6 * D, f) };
  }
  if (u <= U_STAIR + U_D) {
    const L = u - U_STAIR;
    const t = line.tOf(L), ta = line.tOf(L + 2.2);
    const [x, z] = wallAt(t, WALK);
    const g = gaze(t);
    const a = heading(t) + wrap(heading(ta) - heading(t)) * 0.7 + g.bias * smooth(0, 3, L) + BIAS * 0.4 * (1 - smooth(0, 3, L));
    const climbing = smooth(0, 2, L) * (1 - smooth(U_D - 3, U_D, L));
    return { x, y: pitch(t) + EYE, z, a, p: 6 * D * (1 - climbing) + g.pitch * climbing };
  }
  const f = (u - U_STAIR - U_D) / U_E;
  const [x, z] = wallAt(TE, WALK);
  const a0 = heading(TE) + BIAS;
  const toCentre = Math.atan2(-z, -x);
  return { x, y: pitch(TE) + EYE, z, a: a0 + wrap(toCentre + 18 * D - a0) * smooth(0, 1, f), p: mix(6 * D, -14 * D, smooth(0, 1, f)) };
}

/** Where along the walk a given angle round the stair is reached. */
export const uOfTheta = (t: number) => U_STAIR + line.sOf(t);
export const thetaOfU = (u: number) => line.tOf(u - U_STAIR);

// ---------------------------------------------------------------- photograph stations
// Each is a camera the photographs are taken from; the page lays them over the geometry.
export type Station = { id: string; u: number; pose: Pose; fovY: number };
const st = (id: string, u: number, edit?: Partial<Pose>, fovY = 60): Station => ({ id, u, pose: { ...poseAt(u), ...edit }, fovY });
export const STATIONS: Station[] = [
  st('s0', 0),                                    // the hero: down the vestibule into the hall
  st('e0', U_A - 1.2),                            // through the door: the hall opening up ahead
  st('s1', U_A + U_B * 0.5),                      // the look up
  st('s2', U_A + U_B * 0.93),                     // turned to the stair
  ...[150, 215, 280, 345, 410, 460, 515, 575, 630].map((deg, i) => st(`c${i}`, uOfTheta(deg * D))),
  // in-between stations: the inner parapet hides the treads ahead, so one every ~3 m of climb
  ...[182, 248, 300, 378, 435, 488, 545, 602].map((deg, i) => st(`m${i}`, uOfTheta(deg * D))),
  st('a0', uOfTheta(125 * D)),                    // the first steps: the treads just ahead
  st('t1', U_STAIR + U_D + U_E * 0.5),            // the top: turning from the wall to the well
  st('top', U_END - 0.01),
];
