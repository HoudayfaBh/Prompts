export const $ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => r.querySelector<T>(q)!;
export const $$ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => [...r.querySelectorAll<T>(q)];
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt));
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const touch = matchMedia('(hover: none)').matches;
/** Phones and narrow windows: smoothness first. Fewer passes, fewer pixels, no blur, native scroll, no chasing. */
export const lite = touch || innerWidth < 861;
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
export const file = (f: string) => `${base}folio/${f}`;
export const cover = (slug: string, small = false) => `${base}covers/${slug}${small ? '-800' : ''}.webp`;
export const site = (slug: string) => `${base}${slug}/`;
