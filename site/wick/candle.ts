// WICK candles: every vessel is turned on a lathe in code, in one shared unit
// (1 = the height of a standard jar candle), so the set keeps true proportions
// to each other on the shelf and on the plinth.
import * as THREE from 'three';

export interface Kit { lite: boolean; aniso: number }
export interface Candle {
  group: THREE.Group;           // base on y = 0, facing +z
  h: number; r: number;         // height and footprint radius, in candle units
  wicks: THREE.Vector3[];       // the top of each wick
  flame: number;                // flame height, in candle units
  glow: { value: number };      // wax glow from its own flame, 0..1
}

type Pt = [number, number];
const V2 = (p: Pt) => new THREE.Vector2(p[0], p[1]);
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 5): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const seg = (k: Kit) => (k.lite ? 36 : 72);
export const lathe = (pts: Pt[], n: number) => new THREE.LatheGeometry(pts.map(V2), n);

// A vessel with a soft foot, a wall and a rounded rim; open at the top.
export function vessel(k: Kit, o: { rb: number; rt: number; h: number; wall: number; base: number; foot?: number; belly?: number; n?: number }) {
  const foot = o.foot ?? 0.03, bel = o.belly ?? 0;
  const w = o.wall, steps = 10;
  const pts: Pt[] = [[0, 0], [o.rb - foot, 0], ...arc(o.rb - foot, foot, foot, -Math.PI / 2, 0, 4)];
  const R = (t: number) => o.rb + (o.rt - o.rb) * t + Math.sin(t * Math.PI) * bel;
  for (let i = 1; i < steps; i++) { const t = i / steps; pts.push([R(t), foot + (o.h - w / 2 - foot) * t]); }
  pts.push([o.rt, o.h - w / 2], ...arc(o.rt - w / 2, o.h - w / 2, w / 2, 0, Math.PI, 6).slice(1));
  for (let i = steps - 1; i > 0; i--) { const t = i / steps; pts.push([R(t) - w, o.base + (o.h - w / 2 - o.base) * t]); }
  pts.push([o.rb - w, o.base + 0.015], [o.rb - w - 0.02, o.base], [0, o.base]);
  const g = lathe(pts, o.n ?? seg(k));
  return g;
}
// radius of the inside wall at height y (for the wax inside)
export const innerAt = (o: { rb: number; rt: number; h: number; wall: number; belly?: number }, y: number) => {
  const t = y / o.h;
  return o.rb + (o.rt - o.rb) * t + Math.sin(t * Math.PI) * (o.belly ?? 0) - o.wall;
};

// Wax: a solid with a slight melt dip in the middle of its top.
export function waxFill(k: Kit, r: number, y0: number, y1: number) {
  return lathe([[0, y0], [r, y0], [r, y1], [r * 0.82, y1 - 0.006], [r * 0.4, y1 - 0.014], [0, y1 - 0.016]], seg(k));
}

// Wax that glows from inside near the flame: the light a lit candle shows through its wax.
export function waxMat(color: THREE.ColorRepresentation, glow: { value: number }, top: number, span = 0.35, extra: THREE.MeshPhysicalMaterialParameters = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.48, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).multiplyScalar(0.9), ...extra });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glow;
    sh.uniforms.uTop = { value: top };
    sh.uniforms.uSpan = { value: span };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vY;\nuniform float uGlow, uTop, uSpan;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float wg = smoothstep(uTop - uSpan, uTop, vY);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.25, 0.72, 0.38) * uGlow * (0.025 + 0.975 * wg * wg * wg) * 1.5;`);
  };
  m.customProgramCacheKey = () => `wax${top.toFixed(3)}${span}`;
  return m;
}

export function wick(x: number, y: number, z: number, h = 0.07) {
  const g = new THREE.CylinderGeometry(0.009, 0.012, h, 6);
  g.translate(x, y + h / 2, z);
  // the burnt tip curls a little
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - y) / h; p.setX(i, p.getX(i) + t * t * 0.012); }
  g.computeVertexNormals();
  return g;
}
export const wickMat = new THREE.MeshStandardMaterial({ color: '#17110d', roughness: 0.9 });

// Unglazed clay below a glaze line that drips a little.
export function glazeLine(g: THREE.BufferGeometry, glaze: string, clay: string, line: (a: number) => number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const a = new THREE.Color(glaze), b = new THREE.Color(clay), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const ang = Math.atan2(p.getX(i), p.getZ(i));
    const t = THREE.MathUtils.smoothstep(p.getY(i), line(ang) - 0.008, line(ang) + 0.008);
    c.copy(b).lerp(a, t);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Ribs round a pillar: radius modulated by angle.
export function ribs(g: THREE.BufferGeometry, n: number, depth: number, from: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < from) continue;
    const a = Math.atan2(x, z), k = 1 - depth * (0.5 - 0.5 * Math.cos(a * n));
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------ textures --
const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
let rnd = 7;
const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
export const speckle = (base: string, dot: string, n = 2600) => canvasTex(512, 512, (c) => {
  c.fillStyle = base; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) {
    c.globalAlpha = 0.35 + rand() * 0.6; c.fillStyle = dot;
    c.beginPath(); c.arc(rand() * 512, rand() * 512, 0.5 + rand() * rand() * 2.6, 0, 7); c.fill();
  }
});
export const mottle = (base: string, tones: string[], n = 900, size = 26) => canvasTex(512, 512, (c) => {
  c.fillStyle = base; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) {
    const x = rand() * 512, y = rand() * 512, r = 4 + rand() * size;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const t = tones[i % tones.length];
    g.addColorStop(0, t); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.12 + rand() * 0.2; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 1400; i++) { c.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'; c.fillRect(rand() * 512, rand() * 512, 1.4, 1.4); }
});

// ---------------------------------------------------------------- labels --
export interface LabelStyle { paper?: string; ink: string; edge?: string; lines: [string, string, string]; metal?: boolean }
// A label wrapped on the front of a vessel: an arc of a cylinder, drawn on canvas.
export function label(s: LabelStyle, r: number, y: number, h: number, arcAng: number, k: Kit) {
  const W = Math.min(1024, Math.round(((arcAng * r) / h) * 256)), H = 256;
  const t = canvasTex(W, H, (c) => {
    if (s.paper) {
      c.fillStyle = s.paper; c.fillRect(0, 0, W, H);
      if (s.edge) { c.strokeStyle = s.edge; c.lineWidth = 3; c.strokeRect(14, 14, W - 28, H - 28); }
    }
    c.fillStyle = s.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${H * 0.11}px "Instrument Sans Variable", sans-serif`;
    (c as unknown as { letterSpacing: string }).letterSpacing = `${H * 0.05}px`;
    c.fillText(s.lines[0], W / 2 + H * 0.025, H * 0.24);
    (c as unknown as { letterSpacing: string }).letterSpacing = '0px';
    c.font = `400 ${H * 0.3}px Gloock, serif`;
    let fs = H * 0.3;
    while (c.measureText(s.lines[1]).width > W * 0.84 && fs > 20) { fs -= 2; c.font = `400 ${fs}px Gloock, serif`; }
    c.fillText(s.lines[1], W / 2, H * 0.53);
    c.font = `italic 500 ${H * 0.1}px "Instrument Sans Variable", sans-serif`;
    c.fillText(s.lines[2], W / 2, H * 0.8);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = k.aniso;
  const g = new THREE.CylinderGeometry(r, r, h, k.lite ? 24 : 48, 1, true, -arcAng / 2, arcAng);
  g.translate(0, y + h / 2, 0);
  const m = new THREE.MeshPhysicalMaterial({
    map: t, transparent: !s.paper, alphaTest: s.paper ? 0 : 0.35, roughness: s.metal ? 0.3 : 0.7, metalness: s.metal ? 0.9 : 0,
    polygonOffset: true, polygonOffsetFactor: -2, depthWrite: !!s.paper,
  });
  return new THREE.Mesh(g, m);
}
