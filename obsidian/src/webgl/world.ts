import { CONFIG } from '../config';

/**
 * CPU mirror of the GLSL path functions (see shaders/chunks.ts).
 * The camera follows exactly the same curve the GPU uses to lay out the world.
 */
const P = CONFIG.path;

export function pathX(z: number): number {
  return (
    P.ax[0] * Math.sin(z * P.fx[0] + P.px[0]) +
    P.ax[1] * Math.sin(z * P.fx[1] + P.px[1]) +
    P.ax[2] * Math.sin(z * P.fx[2] + P.px[2])
  );
}

export function pathY(z: number): number {
  return P.ay * Math.sin(z * P.fy + P.py);
}

/** Analytic second derivative of pathX — used for camera banking. */
export function pathCurvature(z: number): number {
  return -(
    P.ax[0] * P.fx[0] * P.fx[0] * Math.sin(z * P.fx[0] + P.px[0]) +
    P.ax[1] * P.fx[1] * P.fx[1] * Math.sin(z * P.fx[1] + P.px[1]) +
    P.ax[2] * P.fx[2] * P.fx[2] * Math.sin(z * P.fx[2] + P.px[2])
  );
}

/** Small deterministic PRNG (mulberry32) so the landscape is reproducible. */
export function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = ReturnType<typeof createRng>;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential damping. */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));
