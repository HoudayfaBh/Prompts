import { TAU, clamp } from './util';
import type { P } from './forge';

/**
 * How it goes. Tooth counts are those of a real 18 000 train:
 * barrel 84 → 12 centre 80 → 10 third 75 → 10 fourth 70 → 7 escape 15, five beats a second.
 * Seen from the bridge side, with the crown on the left.
 */
export const N = { barrel: 84, centreP: 12, centre: 80, thirdP: 10, third: 75, fourthP: 10, fourth: 70, escapeP: 7, escape: 15 };
export const M = { barrel: 0.155, centre: 0.105, third: 0.095, fourth: 0.085 };
export const gap = { barrel: M.barrel * 48, centre: M.centre * 45, third: M.third * 42.5, fourth: M.fourth * 38.5, escape: 2.4 / Math.cos(Math.PI / 6), lever: 3.6 };
const D = Math.PI / 180, step = (p: P, d: number, a: number): P => [p[0] + d * Math.cos(a * D), p[1] + d * Math.sin(a * D)];

/** Directions from each arbor to the next, in degrees. Two layouts: as built, and drawn out on the bench. */
export type Lay = { dir: [number, number, number, number, number, number]; at: P[] };
const lay = (start: P, dir: Lay['dir']): Lay => {
  const g = [gap.barrel, gap.centre, gap.third, gap.fourth, gap.escape, gap.lever], at: P[] = [start]; for (let i = 0; i < 6; i++) at.push(step(at[i], g[i], dir[i])); return { dir, at };
};
const A: P = [gap.barrel * Math.cos(110 * D), gap.barrel * Math.sin(110 * D)], C: P = [0, 0], T = step(C, gap.centre, -130.65), F: P = [0, -6.2];
const tf = Math.atan2(F[1] - T[1], F[0] - T[0]) / D;
export const built = lay(A, [-70, -130.65, tf, 20, 50, 50]);
export const [ARBOR_A, ARBOR_C, ARBOR_T, ARBOR_F, ARBOR_E, ARBOR_P, ARBOR_B] = built.at;

/** Where b must stand so that its gaps meet a's teeth, with b in direction dir from a. */
const mesh = (ra: number, na: number, dir: number, nb: number) => { const pa = TAU / na, pb = TAU / nb, f = ((dir - ra) / pa) % 1; return dir + Math.PI + (f - 0.5) * pb; };

export type Turn = { barrel: number; centre: number; third: number; fourth: number; escape: number; lever: number; balance: number };
/** Drawn out on the bench, top to bottom. */
export const drawn = lay([0, 18.5], [-82, -99, -79, -103, -90, -90]);
export const AMP = 280, LIFT = 26, HZ = 2.5;
export const last = { n: 0 };
/** beats: how many beats have passed, with the fraction. It is the only clock the train has. */
export function turns(beats: number, l: Lay, amp = AMP): Turn {
  const ph = beats * Math.PI, phi = amp * Math.sin(ph); // degrees, unmirrored
  const near = Math.round(beats), k = near; // the crossing that is nearest
  const up = near % 2 === 0 ? 1 : -1, x = clamp((up * phi + LIFT) / (2 * LIFT));
  const within = Math.abs(beats - near) < 0.25, u = amp < 1 ? 0.5 : within ? x : beats > near ? 1 : 0;
  const prof = u < 0.18 ? -0.022 * Math.sin((u / 0.18) * Math.PI) : u < 0.84 ? 0.875 * (((u - 0.18) / 0.66) ** 1.15) : 0.875 + 0.125 * (1 - (1 - (u - 0.84) / 0.16) ** 3);
  const n = k - 1 + prof, lam = up * (5 - 10 * u * u * (3 - 2 * u)); // unmirrored lever, degrees
  const esc0 = l.dir[4] * D - (-30 + 0) * D, escape = esc0 - n * 12 * D; // mirrored
  const d4 = l.dir[3] * D + Math.PI, r4 = mesh(esc0, N.escapeP, d4, N.fourth), fourth = r4 + ((n * 12 * D) * N.escapeP) / N.fourth;
  const d3 = l.dir[2] * D + Math.PI, r3 = mesh(r4, N.fourthP, d3, N.third), third = r3 - ((fourth - r4) * N.fourthP) / N.third;
  const d2 = l.dir[1] * D + Math.PI, r2 = mesh(r3, N.thirdP, d2, N.centre), centre = r2 - ((third - r3) * N.thirdP) / N.centre;
  const d1 = l.dir[0] * D + Math.PI, r1 = mesh(r2, N.centreP, d1, N.barrel), barrel = r1 - ((centre - r2) * N.centreP) / N.barrel;
  last.n = n; return { barrel, centre, third, fourth, escape, lever: l.dir[5] * D - lam * D, balance: l.dir[5] * D + Math.PI - phi * D };
}
