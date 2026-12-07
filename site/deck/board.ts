// One skateboard deck, made in code: a popsicle outline, cross concave, nose and
// tail kicks, seven plies of veneer on the edge. Units are tenths of an inch, so
// an 8.25" x 32" board is 0.825 x 3.2. The top faces +z, the nose is +y.
import * as THREE from 'three';
import type { Deck, Pattern } from './data';
import { CREAM, INK } from './data';

export const W = 0.825;
export const L = 3.2;
const T = 0.045;              // thickness
const CONCAVE = 0.032;        // cross concave depth
const KICK_AT = L / 2 - 0.62; // where the kicks start
const KICK = Math.tan(THREE.MathUtils.degToRad(17));
const BEND = 0.2;             // radius of the bend into the kick
const TIP = W * 0.56;         // length of the rounded end

/** Half width of the outline at y (a squarish semicircle at each end). */
const half = (y: number) => {
  const d = Math.abs(y) - (L / 2 - TIP);
  if (d <= 0) return W / 2;
  const t = Math.min(1, d / TIP);
  return (W / 2) * Math.pow(1 - Math.pow(t, 2.4), 1 / 2.4);
};
const kick = (y: number) => {
  const d = Math.abs(y) - KICK_AT;
  if (d <= 0) return 0;
  return d < BEND ? KICK * d * d / (2 * BEND) : KICK * (d - BEND / 2);
};
const height = (x: number, y: number) => CONCAVE * Math.pow(x / (W / 2), 2) * (1 - Math.min(1, kick(y) * 6)) + kick(y);

/** Rows along the length: even in the middle, packed tight in the rounded ends. */
const rows = (n: number) => {
  const ys: number[] = [];
  const nEnd = Math.round(n * 0.22), nMid = n - 2 * nEnd;
  const a = L / 2 - TIP;
  for (let i = 0; i < nEnd; i++) ys.push(-L / 2 + TIP * (1 - Math.cos((i / nEnd) * Math.PI / 2)));
  for (let i = 0; i < nMid; i++) ys.push(-a + (2 * a * i) / nMid);
  for (let i = 0; i <= nEnd; i++) ys.push(a + TIP * Math.sin((i / nEnd) * Math.PI / 2));
  return ys;
};

export interface BoardGeometry { top: THREE.BufferGeometry; bottom: THREE.BufferGeometry; edge: THREE.BufferGeometry }

export function boardGeometry(lite: boolean): BoardGeometry {
  const ys = rows(lite ? 90 : 150);
  const nx = lite ? 14 : 22;
  const face = (side: 1 | -1) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    ys.forEach((y) => {
      const hw = half(y);
      for (let i = 0; i <= nx; i++) {
        const x = -hw + (2 * hw * i) / nx;
        pos.push(x, y, height(x, y) + (side * T) / 2);
        uv.push(side > 0 ? x / W + 0.5 : 0.5 - x / W, y / L + 0.5);
      }
    });
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // The edge: walk the outline (right side up, left side down) and drop a wall.
  const loop: [number, number][] = [];
  ys.forEach((y) => loop.push([half(y), y]));
  for (let j = ys.length - 2; j > 0; j--) loop.push([-half(ys[j]), ys[j]]);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  loop.forEach(([x, y], k) => {
    const z = height(x, y);
    pos.push(x, y, z - T / 2, x, y, z + T / 2);
    uv.push(k / loop.length, 0, k / loop.length, 1);
  });
  for (let k = 0; k < loop.length; k++) {
    const a = 2 * k, b = 2 * ((k + 1) % loop.length);
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const edge = new THREE.BufferGeometry();
  edge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  edge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  edge.setIndex(idx);
  edge.computeVertexNormals();
  return { top: face(1), bottom: face(-1), edge };
}

// ---------------------------------------------------------------- textures --

/** Truck bolt holes, in texture space (v from the nose). 14.25" wheelbase. */
const HOLES_V = [0.5 - 9.25 / 32, 0.5 - 7.125 / 32, 0.5 + 7.125 / 32, 0.5 + 9.25 / 32];
const HOLES_U = [0.5 - 0.8125 / 8.25, 0.5 + 0.8125 / 8.25];
function holes(g: CanvasRenderingContext2D, w: number, h: number) {
  const r = w * 0.016;
  for (const v of HOLES_V) for (const u of HOLES_U) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath(); g.arc(u * w, v * h, r * 1.7, 0, 7); g.fill();
    g.fillStyle = '#1b1712';
    g.beginPath(); g.arc(u * w, v * h, r, 0, 7); g.fill();
  }
}

const rand = (s: number) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)), ((s ^= s >>> 16) >>> 0) / 4294967296);

/** Maple under a stain: long wavering grain lines. */
function grain(g: CanvasRenderingContext2D, w: number, h: number, dark: boolean, seed: number) {
  const r = rand(seed);
  for (let k = 0; k < 150; k++) {
    const x0 = r() * w, amp = 2 + r() * 10, f = 0.002 + r() * 0.006, ph = r() * 7, drift = (r() - 0.5) * 40;
    g.strokeStyle = dark ? `rgba(255,240,210,${0.02 + r() * 0.05})` : `rgba(60,30,0,${0.03 + r() * 0.07})`;
    g.lineWidth = 0.6 + r() * 2.4;
    g.beginPath();
    for (let y = 0; y <= h; y += 24) g.lineTo(x0 + Math.sin(y * f + ph) * amp + (drift * y) / h, y);
    g.stroke();
  }
}

function pattern(g: CanvasRenderingContext2D, p: Pattern, w: number, y0: number, y1: number, ink: string) {
  g.save();
  g.beginPath(); g.rect(0, y0, w, y1 - y0); g.clip();
  g.fillStyle = ink; g.strokeStyle = ink;
  const s = w / 6;
  switch (p) {
    case 'checker':
      for (let y = y0, j = 0; y < y1; y += s, j++) for (let i = 0; i < 6; i++) if ((i + j) % 2) g.fillRect(i * s, y, s, s);
      break;
    case 'stripes':
      for (let y = y0; y < y1; y += s * 0.7) g.fillRect(0, y, w, s * 0.33);
      break;
    case 'hazard':
      g.lineWidth = s * 0.55;
      for (let k = -8; k < 16; k++) { g.beginPath(); g.moveTo(k * s * 1.1, y1); g.lineTo(k * s * 1.1 + (y1 - y0), y0); g.stroke(); }
      break;
    case 'stars':
      for (let y = y0 + s * 0.6, j = 0; y < y1; y += s * 1.05, j++) for (let i = 0; i < 4; i++) star(g, (i + 0.5 + (j % 2) * 0.5) * w / 4, y, s * 0.34);
      break;
    case 'dots':
      for (let y = y0 + s * 0.5, j = 0; y < y1; y += s * 0.85, j++) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((i + 0.25 + (j % 2) * 0.5) * s, y, s * 0.27, 0, 7); g.fill(); }
      break;
    case 'zigzag':
      g.lineWidth = s * 0.28; g.lineJoin = 'miter';
      for (let y = y0 + s * 0.4; y < y1 + s; y += s * 0.8) { g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo((i * w) / 12, y + (i % 2 ? -s * 0.28 : s * 0.28)); g.stroke(); }
      break;
    case 'waves':
      g.lineWidth = s * 0.2;
      for (let y = y0 + s * 0.3; y < y1 + s; y += s * 0.62) { g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, y + Math.sin((x / s) * Math.PI) * s * 0.18); g.stroke(); }
      break;
    case 'leaves':
      for (let y = y0 + s * 0.6, j = 0; y < y1 + s; y += s * 1.1, j++) for (let i = 0; i < 3; i++) {
        g.save(); g.translate((i + 0.5 + (j % 2) * 0.5) * w / 3 - w / 12, y); g.rotate(j % 2 ? 0.7 : -0.7);
        g.beginPath(); g.ellipse(0, 0, s * 0.62, s * 0.26, 0, 0, 7); g.fill(); g.restore();
      }
      break;
    case 'rings':
      g.lineWidth = s * 0.16;
      for (let r = s * 0.3; r < w * 1.6; r += s * 0.42) { g.beginPath(); g.arc(w / 2, y0 + (y1 - y0) * 0.55, r, 0, 7); g.stroke(); }
      break;
  }
  g.restore();
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.fill();
}

/** The quiet side: stain, nose pattern band, a cream label with the name, a seal, the mark. */
export function topCanvas(d: Deck, n: number, w: number): HTMLCanvasElement {
  const h = Math.round((w * L) / W);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = d.top; g.fillRect(0, 0, w, h);
  const dark = luminance(d.top) < 0.35;
  grain(g, w, h, dark, n * 7919 + 3);
  // nose band
  const bandEnd = h * 0.185;
  pattern(g, d.pattern, w, 0, bandEnd, d.ink);
  g.fillStyle = d.ink; g.fillRect(0, bandEnd, w, w * 0.018);
  // the label, between the trucks
  const lx = w * 0.24, lw = w * 0.52, ly = h * 0.315, lh = h * 0.37;
  g.fillStyle = 'rgba(0,0,0,0.18)'; round(g, lx + w * 0.012, ly + w * 0.016, lw, lh, w * 0.05); g.fill();
  g.fillStyle = CREAM; round(g, lx, ly, lw, lh, w * 0.05); g.fill();
  g.strokeStyle = INK; g.lineWidth = w * 0.006; round(g, lx + w * 0.025, ly + w * 0.025, lw - w * 0.05, lh - w * 0.05, w * 0.035); g.stroke();
  // name, running up the board
  const name = d.name.toUpperCase();
  g.save();
  g.translate(w / 2, ly + lh * 0.44); g.rotate(-Math.PI / 2);
  let size = lw * 0.5;
  g.font = `${size}px "Bowlby One"`;
  const room = lh * 0.68;
  const tw = g.measureText(name).width;
  if (tw > room) size *= room / tw;
  g.font = `${size}px "Bowlby One"`;
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name, 0, size * 0.04);
  g.restore();
  // seal
  const ss = lw * 0.36, sx = w / 2 - ss / 2, sy = ly + lh - ss - lw * 0.17;
  g.fillStyle = '#d63b22'; round(g, sx, sy, ss, ss, ss * 0.12); g.fill();
  g.fillStyle = CREAM; g.font = `${ss * 0.36}px "Space Mono"`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n + 1).padStart(2, '0'), w / 2, sy + ss / 2 + ss * 0.02);
  // the mark near the tail
  mark(g, w / 2, h * 0.875, w * 0.5, d.ink);
  g.fillStyle = d.ink; g.globalAlpha = 0.8; g.font = `${w * 0.045}px "Space Mono"`; g.textAlign = 'center';
  g.fillText(`${d.series.toUpperCase()} SERIES`, w / 2, h * 0.925);
  g.globalAlpha = 1;
  holes(g, w, h);
  return c;
}

/** The loud side: the artist's graphic, drilled. */
export function bottomCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  holes(g, c.width, c.height);
  return c;
}

/** The edge: seven plies, bottom first. */
export function edgeCanvas(d: Deck): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 4; c.height = 70;
  const g = c.getContext('2d')!;
  const n = d.plies.length, hp = c.height / n;
  d.plies.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, c.height - (i + 1) * hp, 4, hp + 0.5); });
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 1; i < n; i++) g.fillRect(0, c.height - i * hp - 0.5, 4, 1);
  return c;
}

/** The DECK mark: a board seen from above, with its eight bolt holes. */
export function mark(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, col: string) {
  const h = w * 0.36;
  g.save();
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = h * 0.09;
  round(g, cx - w / 2, cy - h / 2, w, h, h / 2); g.stroke();
  g.font = `${h * 0.56}px "Bowlby One"`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('DECK', cx, cy + h * 0.04);
  for (const sx of [-1, 1]) for (const dx of [0.355, 0.415]) for (const dy of [-0.2, 0.2]) {
    g.beginPath(); g.arc(cx + sx * dx * w, cy + dy * h, h * 0.055, 0, 7); g.fill();
  }
  g.restore();
}

/** A soft shadow of the outline, for the wall behind each board. */
export function shadowCanvas(): HTMLCanvasElement {
  const w = 128, h = Math.round((w * L) / W) + 64;
  const c = document.createElement('canvas'); c.width = w + 64; c.height = h;
  const g = c.getContext('2d')!;
  g.filter = 'blur(14px)';
  g.fillStyle = '#000';
  round(g, 32, 32, w, h - 64, w / 2); g.fill();
  return c;
}

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
}
export function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}
