// The SILLAGE flacon, made in code: a thick squircle slab of glass with a heavy base,
// coloured juice, a short brass collar and a hand-shaped stone cap that changes per scent.
import * as THREE from 'three';
import { DIM, bodyGeometry, glassMaterial, juiceLook, neckGeometry } from './glass';

export type Scent = {
  key: string;
  name: string;
  juice: string;       // colour of the liquid
  glow: number;        // how much the liquid seems lit from inside
  density: number;     // how strongly it colours light passing through
  print: string;       // colour of the screen print on the glass
  cap: { color: string; rough: number; grain: 'travertine' | 'basalt' | 'wood' | 'glaze'; metal?: number };
};

export const SCENTS: Scent[] = [
  { key: 'brume', name: 'Brume', juice: '#ddd6e6', glow: 0.1, density: 0.26, print: '#2a2230',
    cap: { color: '#e8e0d3', rough: 0.82, grain: 'travertine' } },
  { key: 'racine', name: 'Racine', juice: '#9a8a4c', glow: 0.1, density: 0.3, print: '#efe9dc',
    cap: { color: '#2a2826', rough: 0.62, grain: 'basalt' } },
  { key: 'ambre', name: 'Ambre', juice: '#e8a650', glow: 0.12, density: 0.3, print: '#fbf1e2',
    cap: { color: '#7a4a2a', rough: 0.45, grain: 'wood' } },
  { key: 'figuier', name: 'Figuier', juice: '#d6d395', glow: 0.1, density: 0.42, print: '#26301f',
    cap: { color: '#8f9f80', rough: 0.28, grain: 'glaze' } },
];

// ---------------------------------------------------------------- procedural surfaces
function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x: number, y: number, wrap: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (i: number, j: number) => hash(((i % wrap) + wrap) % wrap, j);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
function fbm(x: number, y: number, wrap: number, o = 5) {
  let f = 0, amp = 0.5, k = 1;
  for (let i = 0; i < o; i++) { f += amp * vnoise(x * k, y * k, wrap * k); amp *= 0.5; k *= 2; }
  return f;
}

/** Colour and roughness maps for a cap, wrapped around the sphere's u. */
function capMaps(cap: Scent['cap']) {
  const W = 512, Hh = 256;
  const col = document.createElement('canvas'); col.width = W; col.height = Hh;
  const rgh = document.createElement('canvas'); rgh.width = W; rgh.height = Hh;
  const c = col.getContext('2d')!, r = rgh.getContext('2d')!;
  const ci = c.createImageData(W, Hh), ri = r.createImageData(W, Hh);
  const base = new THREE.Color(cap.color);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const u = x / W * 8, v = y / Hh * 4;
    let k = 1, rough = cap.rough;
    if (cap.grain === 'travertine') {
      const band = fbm(u * 0.6, v * 3.2, 8 * 0.6 * 1, 4);
      const pit = fbm(u * 6, v * 6, 48, 2);
      k = 0.9 + band * 0.2 - (pit > 0.72 ? (pit - 0.72) * 2.2 : 0);
      rough = cap.rough + (pit > 0.72 ? 0.1 : 0);
    } else if (cap.grain === 'basalt') {
      const f = fbm(u * 3, v * 3, 24, 5);
      k = 0.82 + f * 0.32 + (hash(x, y) > 0.985 ? 0.5 : 0);
      rough = cap.rough + (f - 0.5) * 0.2;
    } else if (cap.grain === 'wood') {
      const w = fbm(u * 0.5, v * 0.5, 4, 3);
      const ring = Math.sin((v * 7 + w * 6) * Math.PI) * 0.5 + 0.5;
      k = 0.78 + ring * 0.3 + fbm(u * 8, v * 0.6, 64, 2) * 0.12;
      rough = cap.rough + ring * 0.12;
    } else {
      const f = fbm(u * 1.5, v * 1.5, 12, 4);
      k = 0.86 + f * 0.24;
      rough = cap.rough + (f - 0.5) * 0.1;
    }
    const o = (y * W + x) * 4;
    ci.data[o] = Math.min(255, base.r * k * 255); ci.data[o + 1] = Math.min(255, base.g * k * 255); ci.data[o + 2] = Math.min(255, base.b * k * 255); ci.data[o + 3] = 255;
    const rv = Math.max(0, Math.min(1, rough)) * 255;
    ri.data[o] = rv; ri.data[o + 1] = rv; ri.data[o + 2] = rv; ri.data[o + 3] = 255;
  }
  c.putImageData(ci, 0, 0); r.putImageData(ri, 0, 0);
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 4;
  const roughnessMap = new THREE.CanvasTexture(rgh); roughnessMap.wrapS = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

/** The screen print on the glass: wordmark, rule, scent name, volume. */
function printTexture(s: Scent) {
  const W = 1024, Hh = 1024;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d')!;
  g.fillStyle = s.print; g.strokeStyle = s.print;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = '500 54px "Instrument Sans Variable", "Instrument Sans", sans-serif';
  // Tracked capitals.
  const word = 'SILLAGE'.split('').join(String.fromCharCode(8202, 8202, 8202));
  g.letterSpacing = '22px';
  g.fillText(word, W / 2 + 11, 330);
  g.letterSpacing = '0px';
  g.lineWidth = 2.5; g.beginPath(); g.moveTo(W / 2 - 70, 392); g.lineTo(W / 2 + 70, 392); g.stroke();
  g.font = 'italic 400 190px "Instrument Serif", serif';
  g.fillText(s.name, W / 2, 590);
  g.font = '500 34px "Instrument Sans Variable", "Instrument Sans", sans-serif';
  g.letterSpacing = '10px';
  g.fillText('EAU DE PARFUM', W / 2 + 5, 700);
  g.fillText('50 ML', W / 2 + 5, 760);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------- the bottle
const shared: { body?: THREE.BufferGeometry; neck?: THREE.BufferGeometry; collar?: THREE.BufferGeometry; pebble?: THREE.BufferGeometry } = {};

function pebbleGeometry() {
  const g = new THREE.SphereGeometry(1, 96, 64);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Flattened underside, a soft lean, a little unevenness by hand.
    const under = v.y < 0 ? 0.5 : 1;
    const wob = 1 + 0.03 * Math.sin(v.x * 3.1 + v.z * 2.3) + 0.022 * Math.sin(v.z * 5.3 - v.y * 2.1);
    v.set(v.x * 2.05 * wob, v.y * 1.18 * under * wob, v.z * 1.42 * wob);
    v.x += v.y * 0.16;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const COLLAR_H = 0.62;
export const BOTTLE_HEIGHT = DIM.H + DIM.NECK_TOP + COLLAR_H + 1.2;

export function makeBottle(s: Scent, lite = false) {
  shared.body ??= bodyGeometry();
  shared.neck ??= neckGeometry();
  shared.collar ??= new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0), new THREE.Vector2(0.9, 0), new THREE.Vector2(0.96, 0.04), new THREE.Vector2(0.98, 0.12),
    new THREE.Vector2(0.98, COLLAR_H - 0.12), new THREE.Vector2(0.94, COLLAR_H - 0.03), new THREE.Vector2(0.86, COLLAR_H), new THREE.Vector2(0.0, COLLAR_H),
  ], 96);
  shared.pebble ??= pebbleGeometry();

  const group = new THREE.Group();
  group.name = s.key;
  const y0 = -BOTTLE_HEIGHT / 2;

  const glass = glassMaterial(new THREE.Color(s.juice), s.density, s.glow, lite);
  const body = new THREE.Mesh(shared.body, glass);
  const neck = new THREE.Mesh(shared.neck, glass);
  body.position.y = neck.position.y = y0;
  group.add(body, neck);

  const brass = new THREE.MeshPhysicalMaterial({ color: '#c9a466', metalness: 1, roughness: 0.24, envMapIntensity: 1.2 });
  const collar = new THREE.Mesh(shared.collar, brass);
  collar.position.y = y0 + DIM.H + DIM.NECK_TOP - 0.05;
  group.add(collar);

  const maps = look(s).maps;
  const capMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', map: maps.map, roughnessMap: maps.roughnessMap, roughness: 1,
    metalness: s.cap.metal ?? 0, clearcoat: s.cap.grain === 'glaze' ? 0.9 : s.cap.grain === 'wood' ? 0.35 : 0, clearcoatRoughness: 0.2,
    envMapIntensity: 0.95,
  });
  const cap = new THREE.Mesh(shared.pebble, capMat);
  cap.position.y = collar.position.y + COLLAR_H + 0.55;
  group.add(cap);

  // Screen print on the front face, a hair in front of the glass.
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({ map: look(s).print, transparent: true, depthWrite: false, opacity: 0.94 }),
  );
  print.position.set(0, y0 + DIM.H * 0.5, DIM.B + 0.012);
  group.add(print);

  group.userData = { scent: s, glass, capMat, print: print.material, cap };
  return group;
}

// ---------------------------------------------------------------- changing one bottle into another
type Look = { absorb: THREE.Vector3; glowCol: THREE.Vector3; glow: number; maps: ReturnType<typeof capMaps>; print: THREE.CanvasTexture; cap: Scent['cap'] };
const looks = new Map<string, Look>();
export function look(s: Scent): Look {
  let l = looks.get(s.key);
  if (!l) {
    const j = juiceLook(new THREE.Color(s.juice), s.density);
    l = { absorb: j.absorb, glowCol: j.glow, glow: s.glow, maps: capMaps(s.cap), print: printTexture(s), cap: s.cap };
    looks.set(s.key, l);
  }
  return l;
}
/** Liquid blends from a to b over t; cap and print switch at the turn's edge-on moment (swap). */
export function setLook(bottle: THREE.Object3D, a: Scent, b: Scent, t: number, swap: boolean) {
  const A = look(a), B = look(b), u = bottle.userData;
  const g = (u.glass as THREE.ShaderMaterial).uniforms;
  g.uJuice.value.copy(A.absorb).lerp(B.absorb, t);
  g.uGlowCol.value.copy(A.glowCol).lerp(B.glowCol, t);
  g.uGlow.value = A.glow + (B.glow - A.glow) * t;
  const L = swap ? B : A;
  const cm = u.capMat as THREE.MeshPhysicalMaterial;
  if (cm.map !== L.maps.map) {
    cm.map = L.maps.map; cm.roughnessMap = L.maps.roughnessMap;
    cm.clearcoat = L.cap.grain === 'glaze' ? 0.9 : L.cap.grain === 'wood' ? 0.35 : 0;
    (u.print as THREE.MeshBasicMaterial).map = L.print;
    cm.needsUpdate = true; (u.print as THREE.MeshBasicMaterial).needsUpdate = true;
  }
}

const vp = new THREE.Matrix4();
/** Per frame: what the glass sees behind it and how to find it on screen. */
export function syncGlass(bottle: THREE.Object3D, cam: THREE.Camera, mode: 'light' | 'dark', back: THREE.Texture | null, ground?: THREE.Color, depth = 6) {
  const m = bottle.userData.glass as THREE.ShaderMaterial;
  vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  m.uniforms.uViewProj.value.copy(vp);
  m.uniforms.uMode.value = mode === 'light' ? 0 : 1;
  m.uniforms.uBack.value = back;
  m.uniforms.uHasBack.value = back ? 1 : 0;
  m.uniforms.uBackDepth.value = depth;
  if (ground) m.uniforms.uGround.value.copy(ground);
}

// ---------------------------------------------------------------- studio light as an environment
export function studioEnv(renderer: THREE.WebGLRenderer, mode: 'light' | 'dark') {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 20, 30), new THREE.MeshBasicMaterial({
    color: mode === 'light' ? new THREE.Color('#d9d3ca').multiplyScalar(0.9) : new THREE.Color('#0b0908'), side: THREE.BackSide,
  }));
  room.position.y = 4;
  scene.add(room);
  const box = (w: number, h: number, x: number, y: number, z: number, k: number, tint = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
  };
  if (mode === 'light') {
    box(14, 10, 0, 13.9, 0, 2.2);            // overhead softbox
    box(3, 12, -12, 3, 4, 4.5);              // tall strip left front
    box(3, 12, 12, 3, -3, 3.2);              // strip right back
    box(10, 6, 0, 2, 14.5, 1.4, '#fff4e6');  // warm fill from the camera side
  } else {
    box(10, 7, 0, 13.9, 0, 3.0);
    box(2.2, 14, -12, 3, 3, 7.5);
    box(2.2, 14, 12, 3, -2, 5.5);
    box(14, 3, 0, -5.9, -8, 0.8, '#ffdcb0');
    box(6, 4, 0, 3, 14.5, 0.6);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.035);
  pm.dispose();
  return rt.texture;
}
