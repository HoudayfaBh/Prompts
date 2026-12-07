// Pens in code. Every part is turned from a profile (r, y in mm, y = 0 at the barrel end) or swept along the
// cap, so each pen is exact, light and the same object on the shelf, in the flight and on its own page.
import * as THREE from 'three';
import { type Pen, type Trim, TRIM } from './pens';
import { bodyMaterial } from './body';

type Pt = [number, number]; // [radius, y]

const same = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Turn a profile around y. A repeated point makes a hard edge. With facets the section is a polygon whose flat
 * faces sit at the profile radius (facet 0 faces +z, where the clip is). `splits` start new material groups.
 */
function lathe(pts: Pt[], seg = 72, facets = 0, splits: number[] = []): THREE.BufferGeometry {
  const n = pts.length;
  // profile normals, one-sided at repeated points
  const nrm: Pt[] = pts.map((p, i) => {
    const a = i > 0 && !same(pts[i - 1], p) ? pts[i - 1] : p;
    const b = i < n - 1 && !same(pts[i + 1], p) ? pts[i + 1] : p;
    let tr = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tr, ty) || 1; tr /= l; ty /= l;
    return [ty, -tr];
  });
  const len: number[] = [0];
  for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[n - 1] || 1;

  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  let ring = 0;
  if (facets) {
    const k = 1 / Math.cos(Math.PI / facets);
    ring = facets * 2;
    for (let i = 0; i < n; i++) {
      const [r, y] = pts[i];
      for (let f = 0; f < facets; f++) {
        const c = (f / facets) * Math.PI * 2;
        for (const e of [-0.5, 0.5]) {
          const t = ((f + e) / facets) * Math.PI * 2;
          pos.push(r * k * Math.sin(t), y, r * k * Math.cos(t));
          nor.push(nrm[i][0] * Math.sin(c), nrm[i][1], nrm[i][0] * Math.cos(c));
          uv.push((f + e + 0.5) / facets, len[i] / total);
        }
      }
    }
  } else {
    ring = seg + 1;
    for (let i = 0; i < n; i++) {
      const [r, y] = pts[i];
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * Math.PI * 2;
        const s = Math.sin(t), c = Math.cos(t);
        pos.push(r * s, y, r * c);
        nor.push(nrm[i][0] * s, nrm[i][1], nrm[i][0] * c);
        uv.push(j / seg, len[i] / total);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  const idx: number[] = [];
  const bounds = [0, ...splits, n - 1];
  for (let gi = 0; gi < bounds.length - 1; gi++) {
    const start = idx.length;
    for (let i = bounds[gi]; i < bounds[gi + 1]; i++) {
      if (same(pts[i], pts[i + 1])) continue;
      const quads = facets ? facets : seg;
      for (let j = 0; j < quads; j++) {
        const a0 = i * ring + (facets ? j * 2 : j), a1 = i * ring + (facets ? j * 2 + 1 : j + 1);
        const b0 = a0 + ring, b1 = a1 + ring;
        idx.push(a0, a1, b0, a1, b1, b0);
      }
    }
    g.addGroup(start, idx.length - start, gi);
  }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** A metal ring sitting proud of a surface of radius rr between y0 and y1. */
const ringProfile = (rr: number, y0: number, y1: number): Pt[] => [
  [rr - 0.3, y0], [rr - 0.04, y0 + 0.06], [rr + 0.04, y0 + 0.22], [rr + 0.06, y0 + 0.4],
  [rr + 0.06, y1 - 0.4], [rr + 0.04, y1 - 0.22], [rr - 0.04, y1 - 0.06], [rr - 0.3, y1],
];

// ---------------------------------------------------------------------------------------------- textures

const trimHex = (t: Trim) => TRIM[t].color;

/** The nib's face: plating, engraving, breather hole and slit (alpha). x in [-6, 6] mm, y in [0, 26] mm. */
function nibTexture(pen: Pen): THREE.CanvasTexture {
  const W = 1024, H = 2048, sx = W / 12, sy = H / 26;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const X = (x: number) => W / 2 + x * sx, Y = (y: number) => H - y * sy;
  const hw = (y: number) => {
    if (y <= 6) return 5.0;
    const t = (y - 6) / 19.6;
    return 0.42 + 4.58 * Math.pow(1 - t, 0.9) * (1 - 0.22 * t);
  };
  const outline = () => {
    g.beginPath();
    g.moveTo(X(-5.0), Y(0));
    for (let y = 0; y <= 25.6; y += 0.2) g.lineTo(X(-hw(y)), Y(y));
    g.arc(X(0), Y(25.6), 0.42 * sx, Math.PI, 0, false);
    for (let y = 25.6; y >= 0; y -= 0.2) g.lineTo(X(hw(y)), Y(y));
    g.closePath();
  };
  const gold = trimHex(pen.trim === 'ruthenium' ? 'gold' : pen.trim);
  outline(); g.fillStyle = gold; g.fill();
  g.save(); outline(); g.clip();
  // rhodium heart for two-tone nibs
  if (pen.twoTone) {
    g.beginPath();
    g.moveTo(X(0), Y(23.5));
    g.bezierCurveTo(X(-1.2), Y(19), X(-3.6), Y(15.5), X(-3.4), Y(10.2));
    g.bezierCurveTo(X(-3.2), Y(6.8), X(-1.4), Y(6.2), X(0), Y(7.4));
    g.bezierCurveTo(X(1.4), Y(6.2), X(3.2), Y(6.8), X(3.4), Y(10.2));
    g.bezierCurveTo(X(3.6), Y(15.5), X(1.2), Y(19), X(0), Y(23.5));
    g.fillStyle = '#d9dbde'; g.fill();
  }
  // engraving: border line, scroll arcs, mark, carat, grade
  const ink = 'rgba(70,52,24,0.85)';
  g.strokeStyle = ink; g.lineWidth = 3.2;
  g.beginPath();
  for (let y = 6.4; y <= 22; y += 0.2) g.lineTo(X(-hw(y) + 0.42), Y(y));
  g.stroke();
  g.beginPath();
  for (let y = 6.4; y <= 22; y += 0.2) g.lineTo(X(hw(y) - 0.42), Y(y));
  g.stroke();
  g.lineWidth = 2.2;
  for (let k = 0; k < 9; k++) {
    const r = 1.2 + k * 0.42;
    g.beginPath(); g.arc(X(0), Y(13), r * sx, Math.PI * 0.62, Math.PI * 0.95); g.stroke();
    g.beginPath(); g.arc(X(0), Y(13), r * sx, Math.PI * 0.05, Math.PI * 0.38); g.stroke();
  }
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${1.9 * sy}px Boska, serif`;
  g.fillText('NIB', X(0), Y(9.2));
  g.font = `500 ${0.78 * sy}px Switzer, sans-serif`;
  g.fillText('18K · 750', X(0), Y(7.3));
  g.font = `600 ${0.9 * sy}px Switzer, sans-serif`;
  g.fillText(pen.nib === 'Italic' ? 'IT' : pen.nib === 'Stub' ? 'ST' : pen.nib, X(0), Y(16.8));
  g.restore();
  // breather hole and slit
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.ellipse(X(0), Y(12.9), 0.5 * sx, 0.62 * sy, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(X(-0.045), Y(26), 0.09 * sx, (26 - 13) * sy);
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Wide engraved band: the house name and the pen's name, repeated round the cap. */
function bandTexture(pen: Pen): THREE.CanvasTexture {
  const W = 2048, H = 160;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#8c7a5a'; g.fillRect(0, 10, W, 4); g.fillRect(0, H - 14, W, 4);
  g.font = `600 64px Switzer, sans-serif`; g.textBaseline = 'middle';
  const word = `NIB   ·   ${pen.name.toUpperCase()}   ·   `;
  let x = 0; const w = g.measureText(word).width;
  g.fillStyle = '#5e4a2c';
  while (x < W) { g.fillText(word, x, H / 2 + 3); x += w; }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** The finial disc: turned rings and the nib mark. */
function finialTexture(): THREE.CanvasTexture {
  const S = 512;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  for (let r = 40; r < S / 2; r += 7) {
    g.strokeStyle = `rgba(120,100,70,${0.18 + 0.12 * Math.sin(r)})`; g.lineWidth = 2;
    g.beginPath(); g.arc(S / 2, S / 2, r, 0, Math.PI * 2); g.stroke();
  }
  // nib mark
  g.fillStyle = '#6f5a36';
  g.beginPath();
  g.moveTo(S / 2, S / 2 - 120);
  g.bezierCurveTo(S / 2 + 30, S / 2 - 60, S / 2 + 70, S / 2 + 10, S / 2 + 60, S / 2 + 110);
  g.lineTo(S / 2 - 60, S / 2 + 110);
  g.bezierCurveTo(S / 2 - 70, S / 2 + 10, S / 2 - 30, S / 2 - 60, S / 2, S / 2 - 120);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(S / 2, S / 2 + 30, 13, 0, Math.PI * 2); g.fill();
  g.fillRect(S / 2 - 2.5, S / 2 - 120, 5, 150);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function shadowTexture(): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(40,24,16,0.55)');
  gr.addColorStop(0.35, 'rgba(40,24,16,0.28)');
  gr.addColorStop(1, 'rgba(40,24,16,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}

// ---------------------------------------------------------------------------------------------- shared

export interface Shared {
  env: THREE.Texture;
  trim: Record<Trim, THREE.MeshPhysicalMaterial>;
  finial: Record<Trim, THREE.MeshPhysicalMaterial>;
  black: THREE.MeshPhysicalMaterial;
  inner: THREE.MeshStandardMaterial;
  shadowMap: THREE.Texture;
}

export function makeShared(env: THREE.Texture): Shared {
  const trim = {} as Record<Trim, THREE.MeshPhysicalMaterial>;
  const finial = {} as Record<Trim, THREE.MeshPhysicalMaterial>;
  const ft = finialTexture();
  for (const k of Object.keys(TRIM) as Trim[]) {
    trim[k] = new THREE.MeshPhysicalMaterial({ color: TRIM[k].color, metalness: 1, roughness: TRIM[k].rough, envMap: env, envMapIntensity: 1.1 });
    finial[k] = new THREE.MeshPhysicalMaterial({ color: TRIM[k].color, map: ft, metalness: 1, roughness: TRIM[k].rough + 0.04, envMap: env, envMapIntensity: 1.1 });
  }
  return {
    env, trim, finial,
    black: new THREE.MeshPhysicalMaterial({ color: '#0d0b0b', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 0.9 }),
    inner: new THREE.MeshStandardMaterial({ color: '#080706', roughness: 0.9, side: THREE.DoubleSide }),
    shadowMap: shadowTexture(),
  };
}

// ---------------------------------------------------------------------------------------------- the pen

export interface Rig {
  pen: Pen;
  root: THREE.Group;      // place on the row (x, lift, z) and scale
  tilt: THREE.Group;      // leans the pen, pivot at its middle
  spin: THREE.Group;      // turns the barrel round its axis
  capHolder: THREE.Group; // where the cap is relative to the pen (lifted on the shelf, beside it on the page)
  capSpin: THREE.Group;
  shadow: THREE.Mesh;
  body: THREE.MeshPhysicalMaterial;
  L: number;              // capped length
  yb: number;             // where the cap meets the barrel
  tip: number;            // nib tip, mm from the barrel end
  meshes: THREE.Mesh[];
}

export function buildPen(pen: Pen, sh: Shared): Rig {
  const L = pen.len, R = pen.r, T = pen.taper;
  const yb = Math.round(L * 0.6 * 10) / 10;
  const seg = 96;
  const fac = pen.facets;
  const body = bodyMaterial(pen, sh.env);
  const trimM = sh.trim[pen.trim];
  const meshes: THREE.Mesh[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[]) => {
    const o = new THREE.Mesh(g, m); meshes.push(o); return o;
  };

  // ---- barrel
  const endH = pen.end === 'flat' ? 1.3 : pen.end === 'dome' ? R * 0.75 : L * 0.12;
  const barR = (y: number) => R * 0.965 * (1 - T * Math.pow(1 - smooth(endH, yb, y), 1.3));
  const Rend = barR(endH);
  const bar: Pt[] = [];
  if (pen.end === 'flat') {
    bar.push([0, 0], [Rend - 1.3, 0]);
    for (let k = 1; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; bar.push([Rend - 1.3 + 1.3 * Math.sin(a), 1.3 - 1.3 * Math.cos(a)]); }
  } else if (pen.end === 'dome') {
    for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI / 2; bar.push([Rend * Math.sin(a), endH * (1 - Math.cos(a))]); }
  } else {
    for (let k = 0; k <= 16; k++) { const t = k / 16; bar.push([Rend * Math.pow(1 - Math.pow(1 - t, 2.4), 0.55), t * endH]); }
  }
  for (let k = 1; k <= 14; k++) { const y = lerp(endH, yb, k / 14); bar.push([barR(y), y]); }
  const Rs = Math.min(R * 0.84, R - 1.35);
  bar.push([barR(yb), yb], [Rs, yb], [Rs, yb], [Rs, yb + 0.6], [0, yb + 0.6]);
  const barrel = mesh(lathe(bar, seg, fac), body);

  // ---- section, nib, feed
  const ys = yb;
  const sec: Pt[] = [[0, ys + 0.4], [Rs, ys + 0.4], [Rs, ys + 0.4]];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12, y = ys + 0.4 + t * 14;
    sec.push([Rs * (1 - 0.085 * Math.sin(t * Math.PI * 0.85)), y]);
  }
  sec.push([Rs * 0.95, ys + 15.6], [Rs * 0.86, ys + 16.5], [Rs * 0.72, ys + 16.85], [2.7, ys + 16.85], [2.7, ys + 16.85], [2.7, ys + 15.5], [0, ys + 15.5]);
  const secMat = pen.section === 'black' ? sh.black : pen.section === 'metal' ? trimM : body;
  const section = mesh(lathe(sec, seg, fac), secMat);

  const nibY = ys + 11, nibLen = 26;
  const ng = new THREE.PlaneGeometry(12, nibLen, 48, 96);
  {
    const p = ng.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) + nibLen / 2;
      const t = y / nibLen;
      const rr = 5.4 + 8 * t * t;
      const ph = x / rr;
      const zc = 2.75 - 1.9 * t;
      p.setXYZ(i, rr * Math.sin(ph), nibY + y, rr * Math.cos(ph) - rr + zc);
    }
    ng.computeVertexNormals();
  }
  const nibTex = nibTexture(pen);
  const nibMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: nibTex, bumpMap: nibTex, bumpScale: 0.8, metalness: 1, roughness: 0.17,
    envMap: sh.env, envMapIntensity: 1.2, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true,
  });
  const nib = mesh(ng, nibMat);

  const feedPts: Pt[] = [[0, nibY + 1], [2.35, nibY + 1]];
  for (let k = 0; k <= 10; k++) { const t = k / 10; feedPts.push([lerp(2.35, 1.0, Math.pow(t, 1.3)), nibY + 2 + t * 17]); }
  feedPts.push([0, nibY + 19.5]);
  const feed = mesh(lathe(feedPts, 32), sh.black);
  feed.scale.set(1, 1, 0.75);
  feed.position.z = 0.35;

  const spin = new THREE.Group();
  const barrelG = new THREE.Group();
  barrelG.add(barrel, section, nib, feed);
  if (pen.endRing) {
    const y = endH + 2.4;
    barrelG.add(mesh(lathe(ringProfile(barR(y + 0.8), y, y + 1.6), seg, fac), trimM));
  }
  barrelG.position.y = -L / 2;
  spin.add(barrelG);

  // ---- cap
  const y0 = yb - 0.3;
  const topH = pen.top === 'flat' ? 1.5 : pen.top === 'dome' ? R * 0.85 : pen.top === 'cone' ? L * 0.13 : 7;
  const yT = L - topH;
  const capR = (y: number) => R * (1 - T * 0.75 * Math.pow(smooth(y0, yT, y), 1.3));
  const Rt = capR(yT);
  const Ri = R - 1.0, yIn = pen.top === 'flat' || pen.top === 'step' ? L - 3.6 : yT - 0.6;
  const cap: Pt[] = [[0, yIn], [Ri, yIn], [Ri, yIn], [Ri, y0], [Ri, y0], [R - 0.35, y0]];
  const innerEnd = 4; // profile index where the outside begins
  for (let k = 1; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; cap.push([R - 0.35 + 0.35 * Math.sin(a), y0 + 0.35 - 0.35 * Math.cos(a)]); }
  for (let k = 1; k <= 16; k++) { const y = lerp(y0 + 0.35, yT, k / 16); cap.push([capR(y), y]); }
  let finR = 0;
  if (pen.top === 'flat') {
    for (let k = 1; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; cap.push([Rt - 1.5 + 1.5 * Math.cos(a), yT + 1.5 * Math.sin(a)]); }
    cap.push([0, L]);
    finR = Rt - 1.9;
  } else if (pen.top === 'dome') {
    for (let k = 1; k <= 14; k++) { const a = (k / 14) * Math.PI / 2; cap.push([Rt * Math.cos(a), yT + topH * Math.sin(a)]); }
  } else if (pen.top === 'cone') {
    for (let k = 1; k <= 18; k++) { const t = k / 18; cap.push([Rt * Math.pow(1 - Math.pow(t, 2.4), 0.55), yT + t * topH]); }
  } else {
    const r2 = Rt * 0.8;
    for (let k = 1; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; cap.push([Rt - 0.6 + 0.6 * Math.cos(a), yT + 0.6 * Math.sin(a)]); }
    cap.push([r2, yT + 0.6], [r2, yT + 0.6]);
    for (let k = 1; k <= 6; k++) { const y = lerp(yT + 0.6, L - 1.2, k / 6); cap.push([r2, y]); }
    for (let k = 1; k <= 5; k++) { const a = (k / 5) * Math.PI / 2; cap.push([r2 - 1.2 + 1.2 * Math.cos(a), L - 1.2 + 1.2 * Math.sin(a)]); }
    cap.push([0, L]);
    finR = r2 - 1.6;
  }
  const capMesh = mesh(lathe(cap, seg, fac, [innerEnd]), [sh.inner, body]);

  const capG = new THREE.Group();
  capG.add(capMesh);
  // bands
  if (pen.bands === 3) {
    const a = y0 + 1.4, b = y0 + 8.4;
    const g = lathe(ringProfile(capR((a + b) / 2) + 0.12, a, b), seg, fac);
    const bm = sh.trim[pen.trim].clone();
    bm.map = bandTexture(pen); bm.bumpMap = bm.map; bm.bumpScale = 0.6;
    capG.add(mesh(g, bm));
  } else if (pen.bands === 2) {
    for (const a of [y0 + 1.6, y0 + 3.7]) capG.add(mesh(lathe(ringProfile(capR(a) + 0.12, a, a + 1.25), seg, fac), trimM));
  } else {
    const a = y0 + 1.8;
    capG.add(mesh(lathe(ringProfile(capR(a) + 0.12, a, a + 2.6), seg, fac), trimM));
  }
  // clip, hanging from a collar under the top
  const clipTop = pen.top === 'flat' ? yT - 2.2 : pen.top === 'step' ? yT - 1.8 : yT + 0.6;
  const clipLen = Math.min(0.62 * (clipTop - y0), clipTop - y0 - 10);
  capG.add(mesh(clipGeometry(capR, clipTop, clipTop - clipLen, pen.clip), trimM));
  const collarY = clipTop - 0.4;
  capG.add(mesh(lathe(ringProfile(capR(collarY) + 0.1, collarY - 0.6, collarY + 1.7), seg, fac), trimM));
  if (pen.clip === 'ball') {
    const ball = mesh(new THREE.SphereGeometry(1.55, 24, 16), trimM);
    ball.position.set(0, clipTop - clipLen + 0.2, capR(clipTop - clipLen) + 1.25);
    ball.scale.set(1, 1.25, 0.85);
    capG.add(ball);
  }
  if (finR > 0) {
    const disc = mesh(new THREE.CircleGeometry(finR, 64), sh.finial[pen.trim]);
    disc.rotation.x = -Math.PI / 2; disc.position.y = L + 0.06;
    capG.add(disc);
    capG.add(mesh(lathe([[finR - 0.05, L - 0.2], [finR + 0.12, L - 0.05], [finR + 0.12, L + 0.02], [finR - 0.05, L + 0.07]], 64), trimM));
  }
  capG.position.y = -L / 2;
  const capSpin = new THREE.Group(); capSpin.add(capG);
  const capHolder = new THREE.Group(); capHolder.add(capSpin);

  const tilt = new THREE.Group();
  tilt.position.y = L / 2;
  tilt.add(spin, capHolder);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: sh.shadowMap, transparent: true, depthWrite: false, opacity: 0.9 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(R * 5.2, R * 2.6, 1);
  shadow.position.y = 0.05;
  shadow.renderOrder = -1;
  meshes.push(shadow);

  const root = new THREE.Group();
  root.add(tilt, shadow);
  for (const m of meshes) m.frustumCulled = false;

  return { pen, root, tilt, spin, capHolder, capSpin, shadow, body, L, yb, tip: nibY + nibLen, meshes };
}

/** The clip: a rounded bar swept down the cap, lifting off it and pressing back at the end. */
function clipGeometry(capR: (y: number) => number, yTop: number, yBot: number, style: Pen['clip']): THREE.BufferGeometry {
  const M = 90, K = 24;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= M; i++) {
    const t = i / M;
    const y = lerp(yTop, yBot, t);
    let gap = 0.85;
    if (t < 0.08) gap = lerp(0.1, 0.85, smooth(0, 0.08, t));
    if (t > 0.86) gap = lerp(0.85, 0.32, smooth(0.86, 1, t));
    let w = 2.9 - 0.4 * t, th = 1.15;
    if (style === 'arrow') {
      w = t < 0.72 ? 2.5 : t < 0.85 ? lerp(2.5, 4.4, smooth(0.72, 0.85, t)) : lerp(4.4, 0.25, (t - 0.85) / 0.15);
    } else if (style === 'ball') {
      w = 2.4; th = 1.05;
    }
    if (style !== 'arrow' && t > 0.95) { const e = Math.sqrt(Math.max(0, 1 - ((t - 0.95) / 0.05) ** 2)); w *= e; th *= Math.max(e, 0.15); }
    const rc = capR(y) + gap + th / 2;
    for (let k = 0; k < K; k++) {
      const a = (k / K) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const x = (w / 2) * Math.sign(c) * Math.pow(Math.abs(c), 0.4);
      const z = (th / 2) * Math.sign(s) * Math.pow(Math.abs(s), 0.4);
      pos.push(x, y, rc + z);
    }
  }
  for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) {
    const a = i * K + k, b = i * K + ((k + 1) % K), c = a + K, d = b + K;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
