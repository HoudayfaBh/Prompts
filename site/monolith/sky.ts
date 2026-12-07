// The light of the place, as numbers. The same model is written again in GLSL (shaders.ts: skyL); keep the two alike.
import { SUN } from './forms';

export type RGB = [number, number, number];
export const ZENITH: RGB = [0.24, 0.32, 0.47];
export const HORIZON: RGB = [0.64, 0.575, 0.52];
export const GLOW: RGB = [1.0, 0.70, 0.44];
export const DIRECT: RGB = [1.75, 1.22, 0.80];       // sunlight through the haze, already divided by pi
export const BASIN: RGB = [0.33, 0.30, 0.275];       // what the pale floor under the water sends back up
export const LM_MAX = 2.0;                            // lightmap values are stored as sqrt(v / LM_MAX)
export const PHASE_G = 0.6;

/** How strongly the haze throws sunlight towards the eye, by the cosine of the angle to the sun. */
export const phase = (mu: number) => ((1 - PHASE_G * PHASE_G) / Math.pow(1 + PHASE_G * PHASE_G - 2 * PHASE_G * mu, 1.5)) * 0.25;

/** Radiance arriving from direction d (unit, pointing away from the surface). */
export function skyL(x: number, y: number, z: number): RGB {
  const ph = phase(x * SUN.x + y * SUN.y + z * SUN.z), up = Math.max(y, 0), low = Math.exp(-up * 3.2);
  return [0, 1, 2].map((i) => {
    const air = HORIZON[i] * 0.86 + GLOW[i] * (0.08 + 0.6 * ph), high = ZENITH[i] + GLOW[i] * 0.45 * ph;
    return high + (air - high) * low;
  }) as RGB;
}
/** The same, for light that comes up off the water: a mirror at grazing angles, the pale basin otherwise. */
export function waterL(x: number, y: number, z: number): RGB {
  const f = 0.02 + 0.98 * Math.pow(1 - Math.min(1, Math.abs(y)), 5), s = skyL(x, -y, z);
  return [0, 1, 2].map((i) => s[i] * f + BASIN[i] * (1 - f)) as RGB;
}
