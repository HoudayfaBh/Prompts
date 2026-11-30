export type V2 = [number, number];
export type V4 = [number, number, number, number];
export type RGB = [number, number, number];
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Linear progress of x through a..b, clamped. */
export const span = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const out = (t: number) => 1 - (1 - t) ** 3;
export const into = (t: number) => t * t * t;
/** Eased progress through a..b. */
export const es = (x: number, a: number, b: number, f = ease) => f(span(x, a, b));
/** Rises over a..b, falls over c..d. */
export const bell = (x: number, a: number, b: number, c: number, d: number) => es(x, a, b) * (1 - es(x, c, d));
export const damp = (a: number, b: number, rate: number, dt: number) => mix(b, a, Math.exp(-rate * dt));
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hex = (h: string): RGB => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
/** The colour box: what a map colourist would have had on the bench. */
export const C = {
  ink: hex('11181d'), paper: hex('f3ead8'), sheet: hex('e9dcc0'), verdigris: hex('14796f'), shoal: hex('2f9585'), deep: hex('0b4a4d'),
  abyss: hex('08262c'), vermilion: hex('e5452b'), gamboge: hex('f0b23c'), night: hex('101a38'), dusk: hex('1c2c57'),
};
export const POINTS = ['North', 'North by East', 'North-northeast', 'Northeast by North', 'Northeast', 'Northeast by East', 'East-northeast', 'East by North',
  'East', 'East by South', 'East-southeast', 'Southeast by East', 'Southeast', 'Southeast by South', 'South-southeast', 'South by East',
  'South', 'South by West', 'South-southwest', 'Southwest by South', 'Southwest', 'Southwest by West', 'West-southwest', 'West by South',
  'West', 'West by North', 'West-northwest', 'Northwest by West', 'Northwest', 'Northwest by North', 'North-northwest', 'North by West'];
