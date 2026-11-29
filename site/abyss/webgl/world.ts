import { CONFIG } from '../config';

/**
 * The camera path, shared by the CPU (camera rig) and the GPU (organisms are
 * placed around it). `s` is the distance travelled; the world advances
 * towards −z, so the path centre at `s` is (pathX(s), pathY(s), −s).
 */
export function pathX(s: number) {
  let v = 0;
  for (const [a, f, p] of CONFIG.path.x) v += Math.sin(s * f + p) * a;
  return v;
}

export function pathY(s: number) {
  let v = 0;
  for (const [a, f, p] of CONFIG.path.y) v += Math.sin(s * f + p) * a;
  return v;
}

/** Second derivative of pathX: used to bank the camera into curves. */
export function pathXCurvature(s: number) {
  let v = 0;
  for (const [a, f, p] of CONFIG.path.x) v -= Math.sin(s * f + p) * a * f * f;
  return v;
}

const num = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/** The same path as GLSL, generated from the config so both always agree. */
export function pathGLSL() {
  const sum = (terms: [number, number, number][]) =>
    terms.map(([a, f, p]) => `sin(s * ${num(f)} + ${num(p)}) * ${num(a)}`).join(' + ');
  return /* glsl */ `
vec2 pathXY(float s) {
  return vec2(${sum(CONFIG.path.x)}, ${sum(CONFIG.path.y)});
}
vec3 pathPos(float s) { return vec3(pathXY(s), -s); }
`;
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Frame-rate independent exponential smoothing. */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

/** Small deterministic PRNG so the world is identical on every load. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rand: () => number) {
  const u = Math.max(rand(), 1e-7);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
