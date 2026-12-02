export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 at a, 1 at b, straight. */
export const part = (a: number, b: number, v: number) => clamp((v - a) / (b - a));
/** 0 at a, 1 at b, eased at both ends. */
export const ramp = (a: number, b: number, v: number) => { const t = part(a, b, v); return t * t * (3 - 2 * t); };
/** Up between a and b, down between c and d. */
export const hump = (a: number, b: number, c: number, d: number, v: number) => ramp(a, b, v) * (1 - ramp(c, d, v));
/** Interpolates sizes that differ by orders of magnitude. */
export const zoom = (a: number, b: number, t: number) => a * (b / a) ** t;
/** Frame-rate independent approach. */
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const $ = <T extends Element = HTMLElement>(q: string, root: ParentNode = document) => root.querySelector(q) as T;
export const $$ = <T extends Element = HTMLElement>(q: string, root: ParentNode = document) => [...root.querySelectorAll(q)] as T[];
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
export const asset = (f: string) => `${base}singularity-preview/${f}`;
export const query = new URLSearchParams(location.search);
export const touch = matchMedia('(pointer: coarse)').matches;
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Phones, and anything narrow: fewer passes, fewer steps, native scroll. */
export const lite = () => touch || innerWidth < 760;
export const load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
/** The same numbers every time. */
export const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Goes to where it is sent without a jerk and without overshooting, at any frame rate. */
export class Spring { v = 0; constructor(public x = 0) {} step(to: number, w: number, dt: number) { const e = Math.exp(-w * dt), d = this.x - to, q = (this.v + w * d) * dt; this.v = (this.v - w * q) * e; this.x = to + (d + q) * e; return this.x; } }
