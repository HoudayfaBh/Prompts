import type { GL } from './gl';
import meta from './sprites.json';

export interface Sprite { ink: WebGLTexture; wash: WebGLTexture; a: number; b?: number[][] }
export type Art = Record<string, Sprite>;
export const NAMES = Object.keys(meta) as (keyof typeof meta)[];
/** What the first screen needs; the rest follows while it is being looked at. */
export const FIRST = ['ship', 'sun', 'marks', 'birds', 'leviathan', 'boreas'];

const bitmap = async (url: string) => createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
export async function loadArt(gl: GL, names: string[], into: Art, tick: () => void) {
  const base = `${import.meta.env.BASE_URL}cartographia/`.replace(/^\.\//, '../');
  await Promise.all(names.map(async (n) => {
    const m = (meta as Record<string, { a: number; b?: number[][] }>)[n];
    const [i, w] = await Promise.all([bitmap(`${base}${n}.webp`), bitmap(`${base}${n}-wash.webp`)]);
    into[n] = { ink: gl.image(i, true, true), wash: gl.image(w, false, true), a: m.a, b: m.b }; i.close(); w.close(); tick();
  }));
}

/** Ink drawn here rather than engraved: lettering and the compass rose. */
export function drawn(gl: GL, w: number, h: number, ink: (c: CanvasRenderingContext2D) => void, wash: ((c: CanvasRenderingContext2D) => void) | null, time: (x: number, y: number) => number): Sprite {
  const make = (f: (c: CanvasRenderingContext2D) => void) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const c = e.getContext('2d', { willReadFrequently: true })!; f(c); return c.getImageData(0, 0, w, h); };
  const a = make(ink).data, d = new Uint8Array(w * h * 2);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { d[i * 2] = a[i * 4 + 3]; d[i * 2 + 1] = 8 + 247 * Math.min(1, Math.max(0, time(x / w, y / h))); }
  return { ink: gl.bytes(d, w, h), wash: gl.image(make(wash ?? (() => {}))), a: w / h };
}

export function lettering(gl: GL, text: string, font: string, opts: { track?: number; size?: number } = {}): Sprite {
  const size = opts.size ?? 120, c0 = document.createElement('canvas').getContext('2d')!; c0.font = font.replace('$', `${size}px`); (c0 as any).letterSpacing = `${opts.track ?? 0}px`;
  const w = Math.ceil(c0.measureText(text).width + size * 0.4), h = Math.ceil(size * 1.5);
  return drawn(gl, w, h, (c) => { c.font = c0.font; (c as any).letterSpacing = `${opts.track ?? 0}px`; c.textBaseline = 'middle'; c.fillText(text, size * 0.2, h * 0.5); }, null, (x, y) => x * 0.9 + Math.abs(y - 0.5) * 0.15);
}

/** Thirty-two winds. Cut by a burin that goes once round the circle. */
export function rose(gl: GL): Sprite {
  const S = 1400, R = S / 2, T = Math.PI * 2;
  const pt = (a: number, r: number) => [R + Math.sin(a) * r, R - Math.cos(a) * r] as const;
  const tri = (c: CanvasRenderingContext2D, ...p: (readonly [number, number])[]) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  // [every, offset, tip, waist half angle, waist radius]
  const stars: [number, number, number, number, number][] = [[32, 1, 470, 3.2, 300], [16, 1, 520, 5.4, 250], [8, 1, 560, 9, 190], [8, 0, 620, 12, 175]].map((s) => s as [number, number, number, number, number]);
  const each = (f: (a: number, tip: number, half: number, waist: number, level: number) => void) => stars.forEach(([n, o, tip, half, waist], l) => { const m = l === 0 ? 32 : l === 1 ? 16 : l === 2 ? 8 : 4; void n; for (let i = 0; i < m; i++) f(((i + (l === 3 ? 0 : o / 2)) / m) * T, tip, (half / 360) * T, waist, l); });
  return drawn(gl, S, S, (c) => {
    c.lineWidth = 2.4; c.strokeStyle = '#000'; c.fillStyle = '#000';
    for (const [r, w] of [[690, 5], [676, 1.6], [640, 1.6], [632, 3], [300, 1.6], [286, 3.4]]) { c.lineWidth = w; c.beginPath(); c.arc(R, R, r, 0, T); c.stroke(); }
    for (let i = 0; i < 360; i++) { const a = (i / 360) * T; c.lineWidth = i % 10 ? 1.6 : 3; const r = i % 10 ? (i % 5 ? 662 : 654) : 640; const [x, y] = pt(a, 676), [u, v] = pt(a, r); c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke(); if (i % 10 === 0 && (i / 10) % 2 === 0) { c.beginPath(); c.arc(R, R, 683, a - Math.PI / 2, a - Math.PI / 2 + (10 / 360) * T); c.lineWidth = 12; c.stroke(); } }
    each((a, tip, half, waist, l) => {
      const t = pt(a, tip), L = pt(a - half, waist), Rr = pt(a + half, waist), o = pt(a, 60);
      c.save(); c.globalCompositeOperation = 'destination-out'; tri(c, t, L, o, Rr); c.fill(); c.restore();
      c.lineWidth = l > 1 ? 3 : 2; tri(c, t, L, o, Rr); c.stroke(); tri(c, t, o, Rr); if (l >= 2) c.fill(); else { c.stroke(); c.save(); c.clip(); c.lineWidth = 1.5; for (let k = 0; k < 60; k++) { const p = pt(a, 60 + k * 8), q = pt(a + half * 1.1, 30 + k * 8); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); } c.restore(); }
      if (l >= 2) { c.save(); tri(c, t, L, o); c.clip(); c.lineWidth = 1.4; for (let k = 0; k < 74; k++) { const p = pt(a - half, 120 + k * 8), q = pt(a - half * 0.1, 150 + k * 8); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(mix2(p[0], q[0]), mix2(p[1], q[1])); c.stroke(); } c.restore(); }
    });
    // the lily that marks north
    c.save(); c.translate(R, 92); c.lineWidth = 3; for (const s of [-1, 0, 1]) { c.beginPath(); if (s) { c.moveTo(0, 44); c.bezierCurveTo(s * 14, 10, s * 44, 18, s * 46, -8); c.bezierCurveTo(s * 34, -26, s * 18, -6, s * 26, 2); c.bezierCurveTo(s * 10, -2, s * 6, 20, 0, 44); } else { c.moveTo(0, 46); c.bezierCurveTo(-22, 14, -14, -14, 0, -62); c.bezierCurveTo(14, -14, 22, 14, 0, 46); } c.fill(); } c.fillRect(-30, 26, 60, 7); c.restore();
  }, (c) => {
    c.fillStyle = '#fff'; c.beginPath(); c.arc(R, R, 696, 0, T); c.fill(); c.fillStyle = '#f0b23c'; c.beginPath(); c.arc(R, R, 632, 0, T); c.arc(R, R, 300, 0, T, true); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(R, R, 300, 0, T); c.fill();
    each((a, tip, half, waist, l) => { const t = pt(a, tip), L = pt(a - half, waist), Rr = pt(a + half, waist), o = pt(a, 60); c.fillStyle = l === 2 ? '#e5452b' : l === 0 ? '#e5452b' : '#fff'; tri(c, t, L, o, Rr); c.fill(); });
  }, (x, y) => { const a = (Math.atan2(x - 0.5, 0.5 - y) / T + 1) % 1; return a * 0.72 + Math.hypot(x - 0.5, y - 0.5) * 0.5; });
}
const mix2 = (a: number, b: number) => a + (b - a) * 0.5;
