// The HEAT° bottle, built in code so it is the same object in every view:
// a woozy glass shell over opaque sauce, a wrap label with a heat-wave top edge,
// a neck band, and a wax-dipped cap whose drips differ per sauce.
// Units: the bottle is 2.1 tall, origin at its middle.
import * as THREE from 'three';
import type { Sauce } from './data';
import anybodyUrl from './fonts/anybody.woff2?url';
import martianUrl from './fonts/martian.woff2?url';

export const H = 2.1;
const MID = 1.0;                      // origin height inside the profile
const R = 0.3;                        // body radius
export const LABEL = { y0: 0.1, y1: 0.975 };
const NECK_BAND = { y0: 1.42, y1: 1.54 };
const WAX_BASE = 1.63;
const TOP = 2.0;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Outer glass radius at height y (0 = bottom). */
export function radius(y: number) {
  if (y < 0.06) return 0.27 + 0.03 * Math.sqrt(Math.max(0, 1 - ((0.06 - y) / 0.06) ** 2));
  if (y < 1.0) return R;
  if (y < 1.4) { const t = smooth(1.0, 1.4, y); return R + (0.108 - R) * (t * 0.85 + 0.15 * Math.sin(t * Math.PI / 2)); }
  let r = 0.108 - (y - 1.4) * 0.03;
  r += 0.018 * Math.exp(-(((y - 1.72) / 0.016) ** 2));   // the bead under the cap
  if (y > 1.86) r = 0.104;
  return r;
}

function lathe(points: THREE.Vector2[], segs: number) {
  const g = new THREE.LatheGeometry(points, segs);
  g.computeVertexNormals();
  return g;
}

function profile(y0: number, y1: number, n: number, inset = 0, closeBottom = false, closeTop = false) {
  const pts: THREE.Vector2[] = [];
  if (closeBottom) pts.push(new THREE.Vector2(0.0001, y0 - MID));
  for (let i = 0; i <= n; i++) {
    const y = y0 + (y1 - y0) * (i / n);
    pts.push(new THREE.Vector2(Math.max(0.001, radius(y) - inset), y - MID));
  }
  if (closeTop) pts.push(new THREE.Vector2(0.0001, y1 - MID));
  return pts;
}

/** A cylinder strip following the profile, u = 0.5 facing +z, seam at the back. */
function wrap(y0: number, y1: number, lift: number, segs: number, rows: number) {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, y = y0 + (y1 - y0) * v, r = radius(y) + lift;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, phi = (u - 0.5) * Math.PI * 2;
      pos.push(Math.sin(phi) * r, y - MID, Math.cos(phi) * r);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < segs; i++) {
    const a = j * (segs + 1) + i, b = a + segs + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

/** Wax over the cap and neck: a grid from the drip line up over a rounded top. */
function waxGeometry(seed: number) {
  const rand = rng(seed);
  const drips: { a: number; len: number; w: number }[] = [];
  const n = 7 + Math.floor(rand() * 3);
  for (let k = 0; k < n; k++) {
    drips.push({ a: (k + rand() * 0.7) / n * Math.PI * 2, len: 0.06 + rand() ** 1.3 * 0.24, w: 0.02 + rand() * 0.016 });
  }
  const A = 192, V = 56;
  const bottom = (phi: number) => {
    let d = 0;
    for (const dr of drips) {
      let da = Math.abs(phi - dr.a); da = Math.min(da, Math.PI * 2 - da);
      const s = da * 0.12;             // arc length at the neck
      if (s < dr.w) d = Math.max(d, dr.len - dr.w + Math.sqrt(dr.w * dr.w - s * s));
    }
    // a soft fillet where a drip leaves the rim
    let fillet = 0;
    for (const dr of drips) {
      let da = Math.abs(phi - dr.a); da = Math.min(da, Math.PI * 2 - da);
      const s = da * 0.12;
      fillet = Math.max(fillet, 0.022 * Math.exp(-(((s - dr.w) / 0.014) ** 2)) * (s > dr.w * 0.6 ? 1 : 0));
    }
    return WAX_BASE - Math.max(d, fillet) - 0.008 * Math.sin(phi * 5 + seed);
  };
  const capR = (y: number) => {
    const cap = y > 1.78 ? 0.128 : 0;
    return Math.max(radius(Math.min(y, 1.86)), cap) + 0.011;
  };
  const pos: number[] = [], idx: number[] = [];
  const DOME = 10;
  for (let j = 0; j <= V + DOME; j++) {
    for (let i = 0; i <= A; i++) {
      const u = i / A, phi = u * Math.PI * 2;
      let r: number, y: number;
      if (j <= V) {
        const yb = bottom(phi), t = j / V;
        // more rows near the drip ends so they round off cleanly
        const tt = t * t * (1.6 - 0.6 * t);
        y = yb + (TOP - yb) * tt;
        r = capR(y);
        const e = (y - yb) / 0.018;                  // round the lower lip of the wax
        if (e < 1) r -= 0.011 * (1 - Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e))));
      } else {
        const t = (j - V) / DOME, a = t * Math.PI / 2;
        r = 0.139 * Math.cos(a) + 0.0001;
        y = TOP + Math.sin(a) * 0.035;
      }
      pos.push(Math.sin(phi) * r, y - MID, Math.cos(phi) * r);
    }
  }
  for (let j = 0; j < V + DOME; j++) for (let i = 0; i < A; i++) {
    const a = j * (A + 1) + i, b = a + A + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // the seam column shares positions but not normals; average them
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let j = 0; j <= V + DOME; j++) {
    const a = j * (A + 1), b = a + A;
    const x = nrm.getX(a) + nrm.getX(b), y = nrm.getY(a) + nrm.getY(b), z = nrm.getZ(a) + nrm.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    nrm.setXYZ(a, x / l, y / l, z / l); nrm.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

// ------------------------------------------------------------------ label art

const LW = 2560, LH = 1180;
const waveTop = (u: number) => 64 + 26 * Math.sin(u * Math.PI * 2 * 9) + 10 * Math.sin(u * Math.PI * 2 * 4 + 1);

let fontsReady: Promise<unknown> | null = null;
export function loadLabelFonts() {
  if (fontsReady) return fontsReady;
  const faces = [
    new FontFace('HeatWide', `url(${anybodyUrl})`, { weight: '100 900', stretch: '150%' }),
    new FontFace('HeatTight', `url(${anybodyUrl})`, { weight: '100 900', stretch: '62%' }),
    new FontFace('HeatMid', `url(${anybodyUrl})`, { weight: '100 900', stretch: '100%' }),
    new FontFace('HeatMono', `url(${martianUrl})`, { weight: '400' }),
  ];
  fontsReady = Promise.all(faces.map((f) => f.load().then((ff) => { document.fonts.add(ff); }))).catch(() => {});
  return fontsReady;
}

function tint(img: CanvasImageSource, w: number, h: number, ink: string) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0, w, h);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = ink;
  x.fillRect(0, 0, w, h);
  return c;
}

function fitText(x: CanvasRenderingContext2D, text: string, font: (px: number) => string, max: number, start: number) {
  let px = start;
  x.font = font(px);
  while (x.measureText(text).width > max && px > 10) { px -= 2; x.font = font(px); }
  return px;
}

function flame(x: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  x.beginPath();
  x.moveTo(cx, cy - s);
  x.bezierCurveTo(cx + s * 0.9, cy - s * 0.2, cx + s * 0.75, cy + s * 0.75, cx, cy + s * 0.8);
  x.bezierCurveTo(cx - s * 0.75, cy + s * 0.75, cx - s * 0.9, cy - s * 0.1, cx - s * 0.15, cy - s * 0.45);
  x.bezierCurveTo(cx - s * 0.1, cy - s * 0.1, cx + s * 0.1, cy - s * 0.3, cx, cy - s);
  x.closePath();
}

/** Draws the full wrap: front centred at u = 0.5, back centred on the seam. */
export function drawLabel(s: Sauce, art: HTMLImageElement | null, canvas?: HTMLCanvasElement) {
  const c = canvas ?? document.createElement('canvas');
  c.width = LW; c.height = LH;
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, LW, LH);
  // the paper, with its heat-wave top edge
  x.save();
  x.beginPath();
  x.moveTo(0, LH);
  for (let i = 0; i <= 400; i++) { const u = i / 400; x.lineTo(u * LW, waveTop(u)); }
  x.lineTo(LW, LH);
  x.closePath();
  x.fillStyle = s.paper;
  x.fill();
  x.clip();

  const F = LW / 2;
  const ink = s.ink;
  x.fillStyle = ink; x.strokeStyle = ink;
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';

  // --- front
  // wordmark
  x.font = `900 150px HeatWide`;
  const wm = 'HEAT';
  const ww = x.measureText(wm).width;
  x.fillText(wm, F - 26, 262);
  // degree ring after the wordmark
  x.lineWidth = 15;
  x.beginPath(); x.arc(F + ww / 2 - 6, 160, 24, 0, Math.PI * 2); x.stroke();

  x.font = `400 26px HeatMono`;
  x.fillText(`HOT SAUCE  —  Nº ${s.heat}  —  SMALL BATCH`, F, 318);

  // spot disc and the linocut
  const cy = 578;
  x.fillStyle = s.spot;
  x.beginPath(); x.arc(F, cy, 192, 0, Math.PI * 2); x.fill();
  if (art) {
    const S = 450;
    x.drawImage(tint(art, S, S, ink), F - S / 2, cy - S / 2 - 6, S, S);
  } else {
    x.fillStyle = ink;
    x.font = `900 300px HeatWide`;
    x.textBaseline = 'middle';
    x.fillText(`${s.heat}`, F, cy + 10);
    x.textBaseline = 'alphabetic';
  }
  x.fillStyle = ink;

  // name, two lines, condensed and heavy
  const tight = (px: number) => `900 ${px}px HeatTight`;
  const p1 = fitText(x, s.name[0].toUpperCase(), tight, 620, 132);
  const p2 = fitText(x, s.name[1].toUpperCase(), tight, 620, 132);
  const p = Math.min(p1, p2);
  x.font = tight(p);
  x.fillText(s.name[0].toUpperCase(), F, 922 + (132 - p) * 0.2);
  x.fillText(s.name[1].toUpperCase(), F, 922 + p * 0.98);

  // heat: five flames, n filled
  const fy = 1110;
  for (let i = 0; i < 5; i++) {
    const fx = F - 2 * 46 + i * 46;
    flame(x, fx, fy, 17);
    if (i < s.heat) x.fill(); else { x.lineWidth = 3.5; x.stroke(); }
  }
  x.font = `400 22px HeatMono`;
  x.textAlign = 'right'; x.fillText('5 FL OZ', F - 150, fy + 10);
  x.textAlign = 'left'; x.fillText('148 ML', F + 150, fy + 10);
  x.textAlign = 'center';

  // --- sides: the heat number big, rotated, between front and back
  for (const sx of [F - 640, F + 640]) {
    x.save();
    x.translate(sx, LH / 2 + 30);
    x.rotate(-Math.PI / 2);
    x.font = `900 170px HeatWide`;
    x.lineWidth = 5;
    x.strokeText(`${s.heat}°  HEAT`, 0, 60);
    x.restore();
  }

  // --- back, centred on the seam (drawn twice so it wraps)
  for (const B of [0, LW]) {
    x.save();
    x.translate(B, 0);
    x.textAlign = 'center';
    x.font = `900 64px HeatWide`;
    x.fillText('READ ME', 0, 250);
    x.font = `400 21px HeatMono`;
    x.fillText('INGREDIENTS', 0, 318);
    x.font = `400 25px HeatMono`;
    const words = s.ingredients.toUpperCase().split(' ');
    let line = '', ly = 368;
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (x.measureText(t).width > 470) { x.fillText(line, 0, ly); line = w; ly += 38; } else line = t;
    }
    x.fillText(line, 0, ly);
    // heat scale
    const sy = ly + 78;
    x.font = `400 21px HeatMono`;
    x.fillText('HEAT', 0, sy);
    for (let i = 0; i < 5; i++) {
      const bx = -205 + i * 84;
      x.lineWidth = 4;
      if (i < s.heat) x.fillRect(bx, sy + 22, 74, 30); else x.strokeRect(bx + 2, sy + 24, 70, 26);
    }
    x.textAlign = 'left'; x.fillText('MILD', -205, sy + 86);
    x.textAlign = 'right'; x.fillText('WILD', 205 + 74 - 74 + 74 - 0, sy + 86);
    x.textAlign = 'center';
    x.font = `900 40px HeatMid`;
    x.fillText('SHAKE WELL.', 0, sy + 160);
    x.font = `400 19px HeatMono`;
    x.fillText('REFRIGERATE AFTER OPENING', 0, sy + 196);
    // barcode
    const by = 930, rand = rng(s.heat * 13 + 5);
    let bx = -120;
    while (bx < 120) { const w = 2 + Math.floor(rand() * 3) * 2; x.fillRect(bx, by, w, 84); bx += w + 3 + Math.floor(rand() * 3) * 2; }
    x.font = `400 18px HeatMono`;
    x.fillText(`0 72${s.heat}41 0${s.heat}9 3`, 0, by + 114);
    x.fillText('HALAL  ·  VEGAN  ·  NO SHORTCUTS', 0, by + 152);
    x.restore();
  }
  x.restore();
  return c;
}

/** The thin band around the neck: the heat number, repeated. */
export function drawNeck(s: Sauce) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 96;
  const x = c.getContext('2d')!;
  x.fillStyle = s.paper; x.fillRect(0, 0, 1024, 96);
  x.fillStyle = s.ink;
  x.font = `900 54px HeatWide`;
  x.textBaseline = 'middle'; x.textAlign = 'center';
  for (let i = 0; i < 4; i++) x.fillText(`${s.heat}°`, 128 + i * 256, 52);
  x.font = `400 16px HeatMono`;
  for (let i = 0; i < 4; i++) x.fillText('HEAT', 256 + i * 256, 50);
  return c;
}

// ------------------------------------------------------------------ the bottle

export type Shared = {
  glass: THREE.BufferGeometry;
  sauce: THREE.BufferGeometry;
  label: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  glassMat: THREE.Material;
  shadow: THREE.Texture;
  shadowGeo: THREE.BufferGeometry;
};

export function makeShared(lite: boolean): Shared {
  const glass = lathe(profile(0, 1.88, 120, 0, true, false), lite ? 48 : 96);
  const sauce = lathe(profile(0.025, 1.47, 90, 0.014, true, true), lite ? 40 : 80);
  const label = wrap(LABEL.y0, LABEL.y1, 0.004, lite ? 64 : 128, 24);
  const neck = wrap(NECK_BAND.y0, NECK_BAND.y1, 0.003, 64, 6);
  const glassMat = lite
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false })
    : new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.06, ior: 1.5, envMapIntensity: 1.6, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.04 });
  // the soft shadow under a floating bottle
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const sx = sc.getContext('2d')!;
  const gr = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.CanvasTexture(sc);
  return { glass, sauce, label, neck, glassMat, shadow, shadowGeo: new THREE.PlaneGeometry(1.5, 0.6) };
}

export type Kit = {
  sauce: Sauce;
  sauceMat: THREE.Material;
  labelMat: THREE.Material;
  neckMat: THREE.Material;
  waxMat: THREE.Material;
  wax: THREE.BufferGeometry;
  setArt: (img: HTMLImageElement | null) => void;
};

/** Everything one sauce's bottles share: materials, label print, wax. */
export function makeKit(s: Sauce, anisotropy: number): Kit {
  const sauceMat = new THREE.MeshPhysicalMaterial({ color: s.sauce, roughness: 0.3, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.18, envMapIntensity: 0.6, sheen: 0.35, sheenColor: new THREE.Color(s.sauce) });
  // thick sauce looks deeper and richer where the glass curves away
  sauceMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float ndv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
      vec3 deep = pow(gl_FragColor.rgb, vec3(1.35)) * 0.7;
      gl_FragColor.rgb = mix(deep, gl_FragColor.rgb, smoothstep(0.0, 0.75, ndv));`);
  };
  const labelCanvas = drawLabel(s, null);
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = anisotropy;
  const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.62, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.12 });
  const neckTex = new THREE.CanvasTexture(drawNeck(s));
  neckTex.colorSpace = THREE.SRGBColorSpace;
  neckTex.anisotropy = anisotropy;
  const neckMat = new THREE.MeshStandardMaterial({ map: neckTex, roughness: 0.6, envMapIntensity: 0.12 });
  const waxMat = new THREE.MeshPhysicalMaterial({ color: s.wax, roughness: 0.26, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.75 });
  const wax = waxGeometry(s.drips);
  const setArt = (img: HTMLImageElement | null) => { drawLabel(s, img, labelCanvas); labelTex.needsUpdate = true; neckTex.image = drawNeck(s); neckTex.needsUpdate = true; };
  return { sauce: s, sauceMat, labelMat, neckMat, waxMat, wax, setArt };
}

export type Bottle = {
  kit: Kit;
  root: THREE.Group;      // placed by the page
  body: THREE.Group;      // turned and shaken by the page
  shadow: THREE.Mesh;
};

export function makeBottle(kit: Kit, sh: Shared): Bottle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(new THREE.Mesh(sh.sauce, kit.sauceMat));
  const glass = new THREE.Mesh(sh.glass, sh.glassMat);
  glass.renderOrder = 2;
  body.add(glass);
  const label = new THREE.Mesh(sh.label, kit.labelMat);
  label.renderOrder = 3;
  body.add(label);
  body.add(new THREE.Mesh(sh.neck, kit.neckMat));
  body.add(new THREE.Mesh(kit.wax, kit.waxMat));
  const shadow = new THREE.Mesh(sh.shadowGeo, new THREE.MeshBasicMaterial({ map: sh.shadow, transparent: true, depthWrite: false, opacity: 0.5 }));
  shadow.rotation.x = -Math.PI / 2 + 0.32;
  shadow.position.y = -MID - 0.3;
  shadow.renderOrder = 1;
  root.add(shadow);
  return { kit, root, body, shadow };
}

/** A small studio for reflections: two soft boxes, a rim strip and a dim floor. */
export function studioEnv(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3a3a40);
  const box = (w: number, h: number, c: number, p: [number, number, number], look = true, power = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...p);
    if (look) m.lookAt(0, 0, 0);
    scene.add(m);
  };
  box(4, 7, 0xffffff, [-6, 3, 4], true, 3);        // key, upper left front
  box(0.9, 10, 0xe8f0ff, [7, 1, 1.5], true, 5);    // tall strip, right
  box(0.6, 10, 0xffffff, [-7.5, 0, -1], true, 4);  // thin strip, back left (rim)
  box(8, 2, 0xfff4e0, [0, 8, 0], true, 1.5);       // top
  box(3, 3, 0x8a8a96, [2, 1, 7]);                  // soft front fill
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x1a1a1e }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -6;
  scene.add(floor);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.02);
  pm.dispose();
  return rt.texture;
}
