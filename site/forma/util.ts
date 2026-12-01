export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 at a, 1 at b, eased at both ends. */
export const ramp = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach. */
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const $ = <T extends Element = HTMLElement>(q: string, root: ParentNode = document) => root.querySelector(q) as T;
export const $$ = <T extends Element = HTMLElement>(q: string, root: ParentNode = document) => [...root.querySelectorAll(q)] as T[];
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
export const asset = (f: string) => `${base}forma/${f}`;
export const touch = matchMedia('(pointer: coarse)').matches;
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const load = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => fail(new Error(src)); i.src = src;
});
