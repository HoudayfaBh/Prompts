import '@fontsource-variable/host-grotesk/wght.css';
import '@fontsource/martian-mono/400.css';
import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { prismGeometry, rng, shardGeometry } from './geometry';
import * as S from './shaders';
import { card, CARD_PIC, DISPLAY, indexPic, marquee, statement, wordmark, words } from './type';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smoother = (t: number) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const root = document.documentElement;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]prism|public[\\/]prism)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/prism/');
  if (!mine) { console.info('[prism] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

// ---------------------------------------------------------------- timeline (in screens of scroll)
// hero -> (portal) -> the angle: sentence, then practice cards -> (column sweeps) -> four plates -> index -> studio
const T = { portal0: 0.08, portal1: 1.45, angle1: 4.15, prac: 4.0, sweep: 1.0, hold: 0.85, index: 2.6, finale: 1.3 };
const PR0 = T.angle1, PR1 = PR0 + T.prac;
const SEQ = ['angle', 'p0', 'p1', 'p2', 'p3', 'index', 'studio'] as const;
const HOLD: Record<string, number> = { p0: T.hold, p1: T.hold, p2: T.hold, p3: T.hold, index: T.index };
const SW: number[] = [];
{ let t = PR1; for (let k = 0; k < SEQ.length - 1; k++) { SW.push(t); t += T.sweep; if (k < SEQ.length - 2) t += HOLD[SEQ[k + 1]]; } }
const sweepAt = (k: number) => SW[k];
const FIN0 = SW[SW.length - 1] + T.sweep;
const FIN1 = FIN0 + T.finale;
const END = FIN1 + 0.2;
const WORLDS = ['hero', 'angle', 'p0', 'p1', 'p2', 'p3', 'index', 'studio'] as const;
type World = (typeof WORLDS)[number];
/** From the sweep that brings a world in to the end of the sweep that takes it away. */
const lifeOf = (w: World) => { const k = SEQ.indexOf(w as never); return [SW[k - 1], k < SEQ.length - 1 ? SW[k] + T.sweep : END]; };
const ALIGN = T.portal1 + (T.angle1 - T.portal1) * 0.5;
const STOPS: Record<string, number> = {
  top: 0, perspective: ALIGN, practice: PR0 + 1.05, work: SW[0] + T.sweep + 0.35, index: SW[4] + T.sweep + 1.1, contact: END,
};

// ---------------------------------------------------------------- renderer
const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setClearColor(0x0b0c10, 1);
renderer.autoClear = false;
const DPR = Math.min(devicePixelRatio || 1, lite ? 1.25 : 1.75);
let W = innerWidth, H = innerHeight;
renderer.setPixelRatio(DPR);
renderer.setSize(W, H, false);
const res = new THREE.Vector2(W * DPR, H * DPR);
const rtOpt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const rtA = new THREE.WebGLRenderTarget(res.x, res.y, rtOpt);
const rtB = new THREE.WebGLRenderTarget(res.x, res.y, rtOpt);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const quad = new THREE.PlaneGeometry(2, 2);
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) => {
  const material = new THREE.ShaderMaterial({ vertexShader: S.quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return { material, mesh, scene };
};
const poly = () => Array.from({ length: 8 }, () => new THREE.Vector2());

// ---------------------------------------------------------------- world 1: the page
const wordCanvas = document.createElement('canvas');
const wordTex = new THREE.CanvasTexture(wordCanvas);
wordTex.colorSpace = THREE.NoColorSpace;
wordTex.generateMipmaps = false;
wordTex.minFilter = THREE.LinearFilter;
const hero = pass(S.heroFrag, {
  uWord: { value: wordTex }, uRes: { value: res }, uTime: { value: 0 },
  uPoly: { value: poly() }, uPolyN: { value: 0 }, uCen: { value: new THREE.Vector2() }, uAxis: { value: new THREE.Vector2(0, 1) },
  uSpan: { value: 1 }, uOff: { value: new THREE.Vector2() }, uBlur: { value: 20 }, uScroll: { value: 0 }, uShade: { value: 1 },
});
// the shadow fades as the prism leaves the page
hero.material.fragmentShader = hero.material.fragmentShader
  .replace('uniform float uScroll;', 'uniform float uScroll;\nuniform float uShade;')
  .replace('float sh = 1.0 - smoothstep(-uBlur, uBlur * 1.4, d);', 'float sh = (1.0 - smoothstep(-uBlur, uBlur * 1.4, d)) * uShade;')
  .replace('* inner * (1.0 - cov * 0.7)', '* inner * uShade * (1.0 - cov * 0.7)');

// ---------------------------------------------------------------- world 2: the angle
const camB = new THREE.PerspectiveCamera(32, W / H, 0.05, 60);
const R_B = 7.5;
const C0 = new THREE.Vector3(0, 0, R_B);
const marqCanvas = document.createElement('canvas');
const marqTex = new THREE.CanvasTexture(marqCanvas);
marqTex.colorSpace = THREE.NoColorSpace;
marqTex.wrapS = THREE.RepeatWrapping;
marqTex.anisotropy = 4;
const marqU = { uMarq: { value: marqTex }, uMarqAsp: { value: 8 }, uMarqX: { value: 2 } };
const angleBg = pass(S.angleBgFrag, { uRes: { value: res }, uYaw: { value: 0 }, uTime: { value: 0 }, ...marqU });
angleBg.mesh.renderOrder = -1;
const textCanvas = document.createElement('canvas');
const textTex = new THREE.CanvasTexture(textCanvas);
textTex.colorSpace = THREE.NoColorSpace;
textTex.anisotropy = 8;
const shardMat = new THREE.ShaderMaterial({
  vertexShader: S.shardVert, fragmentShader: S.shardFrag,
  uniforms: { uText: { value: textTex }, uRes: { value: res }, uYaw: { value: 0 }, uC0: { value: C0 }, uScatter: { value: 1 }, uRim: { value: 0.3 }, uTime: { value: 0 }, uBurst: { value: 0 }, ...marqU },
  transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
});
const shards = new THREE.Mesh(new THREE.BufferGeometry(), shardMat);
shards.frustumCulled = false;
angleBg.scene.add(shards);

// the practice: four glass cards on a ring, in the same room as the sentence
const PRACTICE = [
  ['01', 'Identity', 'Marks, type and systems that hold their shape from every side.'],
  ['02', 'Art direction', 'Sets, light and image, directed until one frame says it all.'],
  ['03', 'Digital experiences', 'Websites and rooms that people move through, not past.'],
  ['04', 'Motion', 'Identity in time: the moment the light changes direction.'],
] as const;
const CARD = { w: 1.5, h: 2.0, ring: 2.05 };
// the print inside each card, in card units (matches the canvas layout in type.ts)
const PIC = (() => {
  const m = CARD_PIC.m * CARD.w, ph = CARD_PIC.h * CARD.h;
  return new THREE.Vector4(0, CARD.h / 2 - m - ph / 2, CARD.w / 2 - m, ph / 2);
})();
const ring = new THREE.Group();
ring.userData.dy = 0;
angleBg.scene.add(ring);
const cards = PRACTICE.map((_, i) => {
  const material = new THREE.ShaderMaterial({
    vertexShader: S.cardVert, fragmentShader: S.cardFrag, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uTex: { value: null }, uSize: { value: new THREE.Vector2(CARD.w, CARD.h) }, uKey: { value: new THREE.Vector3(-0.5, 0.6, 0.7) }, uFocus: { value: 1 }, uTurn: { value: 0 }, uRes: { value: res }, uYaw: { value: 0 }, uPic: { value: PIC }, uPicR: { value: CARD_PIC.r * CARD.w }, ...marqU },
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(CARD.w, CARD.h), material);
  const a = (i * Math.PI) / 2;
  m.position.set(Math.sin(a) * CARD.ring, 0, Math.cos(a) * CARD.ring);
  m.rotation.y = a;
  m.userData.a = a;
  ring.add(m);
  return m;
});
let textLines = '';
const buildShards = () => {
  const portrait = W / H < 0.8;
  const lines = portrait ? ['Change', 'the angle,', 'change', 'the light.'] : ['Change the angle,', 'change the light.'];
  const key = lines.join('|');
  if (key !== textLines) { textLines = key; textTex.userData.aspect = statement(textCanvas, lines, lite ? 1600 : 2048); textTex.needsUpdate = true; }
  const aspect = textTex.userData.aspect as number;
  const visH = 2 * R_B * Math.tan(THREE.MathUtils.degToRad(camB.fov / 2));
  const visW = visH * (W / H);
  let tw = visW * (portrait ? 0.92 : 0.8);
  let th = tw / aspect;
  if (th > visH * (portrait ? 0.56 : 0.5)) { th = visH * (portrait ? 0.56 : 0.5); tw = th * aspect; }
  const nx = lite ? 9 : 13, ny = Math.max(3, Math.round((nx * th) / tw * 1.6));
  shards.geometry.dispose();
  shards.geometry = shardGeometry(tw, th, nx, ny, 11);
  shards.position.y = portrait ? 0.15 : 0.12;
};

// ---------------------------------------------------------------- world 3: the work
const loader = new THREE.TextureLoader();
const plateTex: THREE.Texture[] = [];
const plate = pass(S.plateFrag, {
  uTex: { value: null }, uRes: { value: res }, uImg: { value: new THREE.Vector2(2400, 1357) },
  uZoom: { value: 1 }, uPar: { value: new THREE.Vector2() }, uScrim: { value: 0.4 }, uTime: { value: 0 },
});
const SCRIM = [0.42, 0.18, 0.3, 0.5];

// ---------------------------------------------------------------- world 5: the index
const camI = new THREE.PerspectiveCamera(40, W / H, 0.05, 80);
const indexBg = pass(S.indexBgFrag, { uRes: { value: res }, uTime: { value: 0 }, uLook: { value: new THREE.Vector2() } });
indexBg.mesh.renderOrder = -1;
const INDEX = [
  ['a1', 'Orb', 'Still life, 2025'], ['a2', 'Halden', 'Portrait series, 2024'], ['a3', 'Stair', 'Architecture study, 2023'],
  ['a4', 'Lumen', 'Packaging, 2025'], ['a5', 'Fracture', 'Poster, 2024'], ['a6', 'Salt', 'Campaign, 2026'],
  ['a7', 'Hands', 'Editorial, 2025'], ['a8', 'Dichroic', 'Product, 2026'], ['a10', 'Fins', 'Pavilion identity, 2025'],
] as const;
const PIC_Z = [-1.5, -5.6, -9.7, -13.8, -17.4, -24.6, -28.7, -32.8, -36.9];
const WORDS_Z = -21;
const pics: THREE.Mesh[] = [];
const picMat = (tex: THREE.Texture | null, imgH = 1) => new THREE.ShaderMaterial({
  vertexShader: S.picVert, fragmentShader: S.picFrag, transparent: true, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uTex: { value: tex }, uHover: { value: 0 }, uImgH: { value: imgH }, uFog: { value: new THREE.Vector2(16, 30) } },
});
let wordsMesh: THREE.Mesh | null = null;
const raycaster = new THREE.Raycaster();
let hovered: THREE.Mesh | null = null;

// ---------------------------------------------------------------- world 4: the studio
const studio = pass(S.studioFrag, {
  uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uRes: { value: res }, uTime: { value: 0 },
  uPoly: { value: poly() }, uPolyN: { value: 0 }, uBase: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) },
  uLen: { value: 4 }, uFoot: { value: 0.3 },
});

// ---------------------------------------------------------------- the glass
const cam = new THREE.PerspectiveCamera(28, W / H, 0.01, 100);
const { geometry: prismGeo, inradius, bevel } = prismGeometry(1, 0.075, 0.06);
const glassMat = new THREE.ShaderMaterial({
  vertexShader: S.glassVert, fragmentShader: S.glassFrag(lite ? 5 : 9),
  uniforms: {
    uA: { value: rtA.texture }, uB: { value: rtB.texture }, uMode: { value: 0 }, uSplit: { value: 0.5 }, uPortal: { value: 1 },
    uRes: { value: res }, uStrength: { value: 0.5 }, uSpread: { value: 0.16 }, uKey: { value: new THREE.Vector3(-0.4, 0.6, 0.8) },
    uHalf: { value: 1.25 }, uDark: { value: 0 },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunK: { value: 0 },
    uCenter: { value: new THREE.Vector3() }, uFaceN: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uFaceD: { value: 0.3 }, uAxisW: { value: new THREE.Vector3(0, 1, 0) }, uCapD: { value: 1 }, uProj: { value: new THREE.Matrix4() }, uDepth: { value: 2 },
  },
});
const prism = new THREE.Mesh(prismGeo, glassMat);
prism.frustumCulled = false;
const glassScene = new THREE.Scene();
glassScene.add(prism);
const comp = pass(S.compositeFrag, { uA: { value: rtA.texture }, uB: { value: rtB.texture }, uMode: { value: 0 }, uSplit: { value: 0.5 } });

// ---------------------------------------------------------------- layout
let portrait = W / H < 0.8;
const heroCfg = { scale: 1.35, half: 1.25, y: 0 };
const fitHero = () => {
  portrait = W / H < 0.8;
  cam.fov = 28; cam.aspect = W / H; cam.updateProjectionMatrix();
  const visH = 2 * 12 * Math.tan(THREE.MathUtils.degToRad(14));
  const visW = visH * cam.aspect;
  const word = wordmark(wordCanvas, W, H, Math.min(DPR * 1.15, 2.2), portrait);
  wordTex.needsUpdate = true;
  const len = (2 * 1.25 + 2 * bevel);
  heroCfg.scale = Math.min(1.35, (visW * (portrait ? 0.86 : 0.34)) / len);
  heroCfg.half = 1.25;
  // float the prism just over the middle of the word
  const ndcY = 1 - (2 * word.cy) / H;
  heroCfg.y = ndcY * (visH / 2) + (portrait ? 0.02 : 0.08);
};
/** Narrow screens get a smaller ring and a tighter index field. */
const layoutNarrow = () => {
  const visH = 2 * (R_B - CARD.ring) * Math.tan(THREE.MathUtils.degToRad(camB.fov / 2));
  const k = Math.min(1, (visH * (W / H) * 0.66) / CARD.w);
  ring.scale.setScalar(k);
  ring.userData.dy = W / H < 0.8 ? 0.22 : 0;
  const n = clamp((W / H) / 1.6, 0.42, 1);
  for (const m of pics) { m.position.x = m.userData.x * n; m.userData.s = lerp(0.62, 1, (n - 0.42) / 0.58); }
  wordsMesh?.scale.setScalar(lerp(0.5, 1, (n - 0.42) / 0.58));
};
const resize = () => {
  W = innerWidth; H = innerHeight;
  renderer.setSize(W, H, false);
  res.set(Math.round(W * DPR), Math.round(H * DPR));
  rtA.setSize(res.x, res.y); rtB.setSize(res.x, res.y);
  camB.aspect = W / H; camB.updateProjectionMatrix();
  camI.aspect = W / H; camI.updateProjectionMatrix();
  fitHero();
  buildShards();
  layoutNarrow();
  ($('.spacer') as HTMLElement).style.height = `${(END + 1) * H}px`;
};

// ---------------------------------------------------------------- input
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
if (!touch) addEventListener('pointermove', (e) => { mouse.tx = (e.clientX / W) * 2 - 1; mouse.ty = -((e.clientY / H) * 2 - 1); }, { passive: true });

// ---------------------------------------------------------------- scroll
const lenis = touch || still ? null : new Lenis({ lerp: 0.09, wheelMultiplier: 0.85, anchors: false });
const go = (s: number) => {
  const y = s * H;
  if (lenis) lenis.scrollTo(y, { duration: Math.min(4.5, 1.4 + Math.abs(y - scrollY) / H * 0.28), force: true });
  else window.scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
};
$$<HTMLAnchorElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(STOPS[a.dataset.go!] ?? 0); }));

// ---------------------------------------------------------------- per-frame state
const layers = Object.fromEntries($$<HTMLElement>('.layer').map((el) => [el.dataset.w, el])) as Record<World, HTMLElement>;
const qHero = new THREE.Quaternion();
const qEnd = new THREE.Quaternion();
const qTmp = new THREE.Quaternion();
const qHover = new THREE.Quaternion();
const eul = new THREE.Euler();
const v3 = new THREE.Vector3();
qEnd.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
const heroRot = (spin: number) => {
  // lying along X, tipped a little, one long edge towards the viewer
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.24, 0.62, 0, 'YXZ'));
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2 + 0.13));
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.28 + spin));
  return q;
};

const toScreen = (p: THREE.Vector3, camera: THREE.Camera, out = new THREE.Vector2()) => {
  v3.copy(p).project(camera);
  return out.set((v3.x * 0.5 + 0.5) * res.x, (v3.y * 0.5 + 0.5) * res.y);
};
const hull = (pts: THREE.Vector2[]) => {
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: THREE.Vector2[] = [], up: THREE.Vector2[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
};
const setPoly = (u: { uPoly: THREE.IUniform; uPolyN: THREE.IUniform }, pts: THREE.Vector2[]) => {
  const n = Math.min(8, pts.length);
  for (let i = 0; i < n; i++) (u.uPoly.value as THREE.Vector2[])[i].copy(pts[i]);
  u.uPolyN.value = n;
};
/** The six corners of the bar (sharp-cornered approximation) in world space. */
const corners = (half: number) => {
  const out: THREE.Vector3[] = [];
  const cR = 2 * inradius;
  for (const e of [-1, 1]) for (let k = 0; k < 3; k++) {
    const a = Math.PI / 2 + (k * 2 * Math.PI) / 3;
    out.push(new THREE.Vector3(Math.cos(a) * cR, e * (half + bevel), Math.sin(a) * cR).applyMatrix4(prism.matrixWorld));
  }
  return out;
};

const LIGHT_HERO = new THREE.Vector3(0.42, -0.62, -0.66).normalize();
const heroShadow = (shade: number) => {
  const u = hero.material.uniforms;
  const zp = -1.7;
  const pts = corners(heroCfg.half).map((p) => {
    const t = (zp - p.z) / LIGHT_HERO.z;
    return toScreen(v3.copy(p).addScaledVector(LIGHT_HERO, t).clone(), cam);
  });
  const h = hull(pts);
  setPoly(u as never, h);
  const c = h.reduce((a, b) => a.add(b), new THREE.Vector2()).multiplyScalar(1 / h.length);
  // across the bar: perpendicular to its projected axis
  const a0 = pts[0].clone().add(pts[1]).add(pts[2]).multiplyScalar(1 / 3);
  const a1 = pts[3].clone().add(pts[4]).add(pts[5]).multiplyScalar(1 / 3);
  const ax = a1.sub(a0).normalize();
  const perp = new THREE.Vector2(-ax.y, ax.x);
  if (perp.y > 0) perp.multiplyScalar(-1);
  let lo = Infinity, hi = -Infinity;
  for (const p of h) { const d = p.clone().sub(c).dot(perp); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  u.uCen.value.copy(c);
  u.uAxis.value.copy(perp);
  u.uSpan.value = Math.max(hi - lo, 1);
  u.uOff.value.copy(perp).multiplyScalar((hi - lo) * 0.06);
  u.uBlur.value = 11 * DPR;
  u.uShade.value = shade;
};

// close camera for the column, and the wide one it pulls back to at the end
const COL = { scale: 0.64, height: 3.3, camZ: 3.2, camY: 1.55, fov: 52 };
const colHalf = () => COL.height / 2 / COL.scale - bevel;
const colEdge = () => COL.camZ * Math.tan(THREE.MathUtils.degToRad(COL.fov / 2)) * (W / H) + COL.scale * 0.75;
const LIGHT_STUDIO = { az: 0.42, len: 4.6 };

type Frame = {
  cur: World; next: World | null; mode: 0 | 1 | 2; split: number; glass: boolean;
  plateK: number; sweepQ: number; fin: number; portal: number;
};

const placeHero = (e: number, time: number) => {
  // e: 0 = resting on the page, 1 = end face filling the screen
  cam.fov = 28; cam.position.set(0, 0, 12); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const rot = smoother(clamp(e / 0.55));
  const idle = still ? 0 : Math.sin(time * 0.35) * 0.06;
  qHero.copy(heroRot(idle));
  qHover.setFromEuler(eul.set(-mouse.y * 0.32 * (1 - rot), mouse.x * 0.5 * (1 - rot), 0));
  qTmp.copy(qHover).multiply(qHero);
  prism.quaternion.copy(qTmp).slerp(qEnd, rot);
  const s = heroCfg.scale;
  prism.scale.setScalar(s);
  glassMat.uniforms.uHalf.value = heroCfg.half;
  const halfLen = (heroCfg.half + bevel) * s;
  // the dive: constant zoom rate from resting to the point where the end face covers the screen
  const tanF = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const cover = ((inradius - bevel) * s) / (tanF * Math.hypot(1, W / H)); // near-face distance at which it covers the screen
  const d0 = 12 - halfLen, d1 = cover * 0.86;
  const dive = smoother(clamp((e - 0.3) / 0.7));
  const d = Math.exp(lerp(Math.log(d0), Math.log(d1), dive));
  const bob = still ? 0 : Math.sin(time * 0.6) * 0.035 * (1 - rot);
  prism.position.set(0, lerp(heroCfg.y + bob, 0, rot), 12 - d - halfLen);
  prism.updateMatrixWorld();
  return d / cover; // < 1 once the screen is covered
};

const placeColumn = (x: number, spin: number) => {
  prism.quaternion.setFromAxisAngle(v3.set(0, 1, 0), spin);
  prism.scale.setScalar(COL.scale);
  glassMat.uniforms.uHalf.value = colHalf();
  prism.position.set(x, COL.height / 2, 0);
  prism.updateMatrixWorld();
};

const finaleCam = (f: number) => {
  const e = smoother(f);
  const colX = -colEdge();
  const fov = lerp(COL.fov, portrait ? 44 : 34, e);
  const dist = lerp(COL.camZ, portrait ? 11 : 7.6, e);
  const tanF = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const ndcT = portrait ? 0 : -0.34;
  const lookX = colX - ndcT * dist * tanF * (W / H);
  const camX = lerp(0, lookX, e);
  const lookY = lerp(COL.camY, portrait ? 2.6 : 1.62, e);
  cam.fov = fov;
  cam.position.set(camX, lerp(COL.camY, portrait ? 3.0 : 2.2, e), dist);
  cam.lookAt(camX, lookY, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
};

const closeCam = () => {
  cam.fov = COL.fov;
  cam.position.set(0, COL.camY, COL.camZ);
  cam.lookAt(0, COL.camY, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
};

const studioUniforms = (time: number) => {
  const u = studio.material.uniforms;
  cam.updateMatrixWorld();
  u.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
  u.uCam.value.copy(cam.position);
  u.uTime.value = time;
  const az = LIGHT_STUDIO.az + mouse.x * 0.6;
  const dir = new THREE.Vector2(Math.cos(az), Math.sin(az));
  const base = new THREE.Vector2(prism.position.x, prism.position.z);
  const foot = corners(colHalf()).slice(0, 3).map((p) => new THREE.Vector2(p.x, p.z));
  const len = LIGHT_STUDIO.len + mouse.y * 0.8;
  const pts = foot.concat(foot.map((p) => p.clone().addScaledVector(dir, len)));
  setPoly(u as never, hull(pts));
  u.uBase.value.copy(base);
  u.uDir.value.copy(dir);
  u.uLen.value = len;
  u.uFoot.value = 2 * inradius * COL.scale;
  const elev = Math.atan2(COL.height, len);
  glassMat.uniforms.uSun.value.set(-Math.cos(az) * Math.cos(elev), Math.sin(elev), -Math.sin(az) * Math.cos(elev));
};

// ---------------------------------------------------------------- angle chapter camera
const A_YAW = 0.92;
/** Where the turning ring stands: 0..3, resting on each card and turning between them. */
const cardIndex = (s: number) => {
  // the ring has settled by PR0 + 0.8; the first card then holds for half a screen before the turning starts
  const c = clamp((s - PR0 - 1.3) / 0.72, 0, 3);
  return c - (Math.sin(c * Math.PI * 2) / (Math.PI * 2)) * 0.82;
};
let ringYaw = 0, ringT = -1;
const angleCam = (s: number, time = 0) => {
  const g = (s - T.portal1) / (T.angle1 - T.portal1); // 0..1 across the sentence
  const x = Math.min(g * 2 - 1, 1);
  const ax = Math.abs(x);
  // flat at the true angle, and no stop where the portal hands over (slope 1.25 both sides of ax = 1)
  const u = clamp((ax - 0.2) / 0.8);
  let reach = ax <= 1 ? u * u * (2 - u) : 1;
  let pitchK = Math.sign(x) * reach;
  // after the sentence the orbit carries on at the same speed and settles
  const h = Math.max(0, s - T.angle1);
  if (h > 0) {
    const v0 = (1.25 * 2) / (T.angle1 - T.portal1), tau = 0.65;
    reach = 1 + v0 * tau * (1 - Math.exp(-h / tau));
    pitchK = lerp(reach, 0.2, smooth(0, 1.1, h));
  }
  const yaw = Math.sign(x || 1) * A_YAW * reach + mouse.x * 0.03;
  const pitch = 0.28 * pitchK - mouse.y * 0.02;
  const intro = smoother(clamp(h / 0.8));
  const lookY = lerp(shards.position.y, 0.05, intro);
  camB.position.set(Math.sin(yaw) * Math.cos(pitch) * R_B, Math.sin(pitch) * R_B + lookY, Math.cos(yaw) * Math.cos(pitch) * R_B);
  camB.lookAt(0, lookY, 0);
  const scatter = ax <= 1 && h === 0 ? smooth(0.2, 0.8, ax) : 1;
  const burst = smooth(T.angle1 - 0.05, T.angle1 + 0.85, s);
  shardMat.uniforms.uScatter.value = scatter;
  shardMat.uniforms.uBurst.value = burst * burst;
  shardMat.uniforms.uRim.value = 0.12 + scatter * 0.55;
  shards.visible = burst < 0.999;
  const yb = (yaw / A_YAW) * 0.5;
  shardMat.uniforms.uYaw.value = yb;
  angleBg.material.uniforms.uYaw.value = yb;
  // the marquee enters from the right as the cards arrive, and keeps flowing with the scroll
  marqU.uMarqX.value = 1 - (s - (T.angle1 + 0.2)) * 0.45;
  // the ring rises into the room, spins into place and turns from card to card
  ring.visible = h > 0;
  if (ring.visible) {
    const idx = cardIndex(s) + Math.max(0, s - PR1) * 0.35;
    ring.position.y = lerp(-3.4, 0, intro) + ring.userData.dy;
    // a little inertia on top of the smooth scroll, so the turn settles instead of stopping
    const target = yaw - (idx * Math.PI) / 2 - (1 - intro) * 1.4 + mouse.x * 0.18;
    const dt = clamp(time - ringT, 0, 0.1);
    ringT = time;
    ringYaw = pinned !== null || Math.abs(target - ringYaw) > 1.5 ? target : damp(ringYaw, target, 6, dt);
    ring.rotation.set(-mouse.y * 0.08, ringYaw, 0);
    cards.forEach((m) => {
      const rel0 = m.userData.a + ring.rotation.y - yaw;
      const rel = Math.atan2(Math.sin(rel0), Math.cos(rel0));
      (m.material as THREE.ShaderMaterial).uniforms.uTurn.value = rel;
      const cu = (m.material as THREE.ShaderMaterial).uniforms;
      cu.uFocus.value = Math.pow(Math.max(0, Math.cos(rel)), 3);
      cu.uYaw.value = yb;
      cu.uKey.value.set(mouse.x * 0.9 - 0.5, 0.6 + mouse.y * 0.4, 0.7);
    });
  }
  return { x, scatter, h };
};

// ---------------------------------------------------------------- index camera
const indexCam = (s: number, time: number) => {
  const [a, b] = lifeOf('index');
  const L = clamp((s - a) / (b - a));
  const z = lerp(7, -41, L);
  const sway = Math.sin(L * Math.PI * 2.2) * 0.35;
  camI.position.set(sway + mouse.x * 0.35, Math.sin(L * Math.PI * 1.3) * 0.18 + mouse.y * 0.22, z);
  camI.lookAt(sway * 0.4, 0, z - 10);
  camI.updateMatrixWorld();
  indexBg.material.uniforms.uLook.value.set(-mouse.x * 0.03, -mouse.y * 0.03);
  indexBg.material.uniforms.uTime.value = time;
};

// ---------------------------------------------------------------- render
const renderWorld = (w: World, target: THREE.WebGLRenderTarget, s: number, time: number, f: Frame) => {
  renderer.setRenderTarget(target);
  renderer.clear();
  if (w === 'hero') { hero.material.uniforms.uTime.value = time; renderer.render(hero.scene, ortho); }
  else if (w === 'angle') {
    angleCam(s, time);
    shards.position.x = 0;
    C0.set(0, 0, R_B);
    angleBg.material.uniforms.uTime.value = time;
    shardMat.uniforms.uTime.value = time;
    renderer.render(angleBg.scene, camB);
  } else if (w === 'studio') { studioUniforms(time); renderer.render(studio.scene, ortho); }
  else if (w === 'index') { indexCam(s, time); renderer.render(indexBg.scene, camI); }
  else {
    const k = +w[1];
    const u = plate.material.uniforms;
    u.uTex.value = plateTex[k];
    const img = (plateTex[k].image as { width: number; height: number });
    u.uImg.value.set(img.width, img.height);
    // a plate lives from the sweep that brings it in to the sweep that takes it away
    const [t0, t1] = lifeOf(w);
    const life = clamp((s - t0) / (t1 - t0));
    u.uZoom.value = 1.1 - 0.075 * life;
    const enter = clamp((s - t0) / T.sweep), exit = clamp((s - (t1 - T.sweep)) / T.sweep);
    u.uPar.value.set(0.05 * (1 - smoother(enter)) - 0.035 * smoother(exit) - mouse.x * 0.006, -mouse.y * 0.006);
    u.uScrim.value = SCRIM[k];
    u.uTime.value = time;
    renderer.render(plate.scene, ortho);
  }
  void f;
};

const frameAt = (s: number): Frame => {
  if (s < T.portal1) {
    const portal = clamp((s - T.portal0) / (T.portal1 - T.portal0));
    return { cur: 'hero', next: 'angle', mode: 1, split: 0, glass: true, plateK: -1, sweepQ: 0, fin: 0, portal };
  }
  if (s < SW[0]) return { cur: 'angle', next: null, mode: 0, split: 0, glass: false, plateK: -1, sweepQ: 0, fin: 0, portal: 1 };
  const n = SW.length;
  for (let k = 0; k < n; k++) {
    if (s < SW[k] + T.sweep) return { cur: SEQ[k], next: SEQ[k + 1], mode: 2, split: 0, glass: true, plateK: k, sweepQ: (s - SW[k]) / T.sweep, fin: 0, portal: 1 };
    if (k < n - 1 && s < SW[k + 1]) return { cur: SEQ[k + 1], next: null, mode: 0, split: 0, glass: false, plateK: k, sweepQ: 0, fin: 0, portal: 1 };
  }
  return { cur: 'studio', next: null, mode: 0, split: 0, glass: true, plateK: 4, sweepQ: 1, fin: clamp((s - FIN0) / (FIN1 - FIN0)), portal: 1 };
};

// ---------------------------------------------------------------- DOM per frame
const clipOf = (el: HTMLElement, l: number, r: number) => { el.style.clipPath = l <= 0 && r >= W ? '' : `inset(0 ${Math.max(0, W - r)}px 0 ${Math.max(0, l)}px)`; };
const rise = (els: HTMLElement[], t: number, stagger = 0.12, dist = 105) => els.forEach((el, i) => {
  const k = smoother(clamp(t * (1 + stagger * (els.length - 1)) - i * stagger));
  el.style.transform = `translate3d(0, ${(1 - k) * dist}%, 0)`;
});
const heroEls = [$('.hero .hero-foot')];
const angleNote = $$('.angle .note > span > span');
const pracNote = $$('.angle .pnote > span > span');
const indexRise = $$('.index .inote > span > span');
const studioRise = [...$$('.studio h2 > span > span'), ...$$('.studio .lead > span > span')];
const studioFade = [$('.studio .mail'), $('.studio .foot')];
let shown = new Set<World>();
const bar = $('.bar');

const updateDom = (s: number, f: Frame, colL: number, colR: number) => {
  const on = new Set<World>([f.cur]);
  if (f.mode === 2 && f.next) on.add(f.next);
  for (const w of WORLDS) {
    const el = layers[w];
    const vis = on.has(w);
    if (vis !== shown.has(w)) el.classList.toggle('on', vis);
    el.classList.toggle('live', vis && (f.mode !== 2 || w === f.next ? true : false));
    if (!vis) continue;
    if (f.mode === 2) clipOf(el, w === f.cur ? -1 : colR, w === f.cur ? colL : W + 1);
    else el.style.clipPath = '';
  }
  shown = on;
  // the bar follows the world in the middle of the screen
  const mid = f.mode === 2 ? (f.split < 0.5 ? f.next! : f.cur) : f.cur;
  const theme = mid === 'hero' && f.portal < 0.72 ? 'dark' : 'light';
  if (bar.dataset.theme !== theme) bar.dataset.theme = theme;
  // hero text leaves as the prism turns towards you
  if (on.has('hero')) {
    const e = clamp(f.portal / 0.32);
    heroEls.forEach((el) => { el.style.transform = `translate3d(0, ${-e * 40}px, 0)`; el.style.opacity = `${1 - smooth(0, 1, e)}`; });
  }
  if (on.has('angle')) {
    const g = (s - T.portal1) / (T.angle1 - T.portal1);
    const near = Math.max(0, 1 - Math.abs(g * 2 - 1)); // 1 at the true angle
    rise(angleNote, smooth(0.45, 0.82, near));
    rise(pracNote, smooth(T.angle1 + 0.35, T.angle1 + 1.0, s));
  }
  if (on.has('index')) {
    const [a] = lifeOf('index');
    rise(indexRise, smooth(a + 0.6, a + 1.2, s));
  }
  if (on.has('studio')) {
    const t = smooth(0.35, 1, f.fin);
    rise(studioRise, t, 0.14);
    studioFade.forEach((el, i) => {
      const k = smooth(0.5 + i * 0.1, 0.95 + i * 0.05, f.fin);
      el.style.opacity = `${k}`; el.style.transform = `translate3d(0, ${(1 - k) * 18}px, 0)`;
    });
  }
};

// ---------------------------------------------------------------- loop
let last = performance.now();
let ready = false;
let pinned: number | null = null; // test hook: hold the timeline at one position
const tick = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const time = now / 1000;
  mouse.x = damp(mouse.x, mouse.tx, 4, dt);
  mouse.y = damp(mouse.y, mouse.ty, 4, dt);
  if (ready) { hoverIndex(dt); draw(pinned ?? scrollY / H, time); }
  requestAnimationFrame(tick);
};

const draw = (s: number, time: number) => {
  const f = frameAt(s);
  const gu = glassMat.uniforms;
  let colL = 0, colR = 0;

  // place the glass and its camera first: the hero shadow and the studio floor depend on it
  if (f.cur === 'hero') {
    const cover = placeHero(f.portal, time);
    if (cover < 1) { f.cur = 'angle'; f.next = null; f.mode = 0; f.glass = false; }
    heroShadow(1 - smooth(0.05, 0.5, f.portal));
    gu.uStrength.value = 1; gu.uSpread.value = 0.09; gu.uDark.value = 0; gu.uDepth.value = 2.2; gu.uSunK.value = 0;
  } else if (f.mode === 2) {
    closeCam();
    const q = f.sweepQ;
    const eased = lerp(q, smoother(q), 0.55);
    const edge = colEdge();
    placeColumn(lerp(edge, -edge, eased), (q - 0.5) * 0.9 + mouse.x * 0.25);
    gu.uStrength.value = 1; gu.uSpread.value = 0.1; gu.uDark.value = f.cur === 'angle' ? 0.8 : 0.45; gu.uDepth.value = 2.5; gu.uSunK.value = 0;
  } else if (f.cur === 'studio') {
    finaleCam(f.fin);
    placeColumn(-colEdge(), 0.45 + mouse.x * 0.25);
    gu.uStrength.value = 1; gu.uSpread.value = 0.12; gu.uDark.value = 0.85; gu.uDepth.value = 3.5;
    gu.uSunK.value = 1;
  }
  if (f.glass && f.mode === 2) {
    const c = toScreen(prism.position, cam);
    const r = 2 * inradius * COL.scale;
    const l = toScreen(v3.set(prism.position.x - r, prism.position.y, 0), cam).x;
    const rr = toScreen(v3.set(prism.position.x + r, prism.position.y, 0), cam).x;
    f.split = c.x / res.x;
    colL = (l / res.x) * W; colR = (rr / res.x) * W;
  }

  renderWorld(f.cur, rtA, s, time, f);
  if (f.next && (f.mode === 2 || f.mode === 1)) renderWorld(f.next, rtB, s, time, f);

  renderer.setRenderTarget(null);
  renderer.clear();
  comp.material.uniforms.uMode.value = f.mode;
  comp.material.uniforms.uSplit.value = f.split;
  renderer.render(comp.scene, ortho);
  if (f.glass) {
    gu.uMode.value = f.mode;
    gu.uSplit.value = f.split;
    gu.uPortal.value = 1;
    v3.set(mouse.x * 1.1 - 0.35, 0.55 + mouse.y * 0.5, 0.85);
    gu.uKey.value.copy(v3).normalize();
    const sc = prism.scale.x;
    gu.uCenter.value.copy(prism.position);
    (gu.uFaceN.value as THREE.Vector3[]).forEach((n, j) => { const a = Math.PI / 2 + (j * 2 * Math.PI) / 3 + Math.PI / 3; n.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(prism.quaternion); });
    gu.uFaceD.value = inradius * sc;
    gu.uAxisW.value.set(0, 1, 0).applyQuaternion(prism.quaternion);
    gu.uCapD.value = (gu.uHalf.value + bevel) * sc;
    gu.uProj.value.copy(cam.projectionMatrix);
    renderer.clearDepth();
    renderer.render(glassScene, cam);
  }
  updateDom(s, f, colL, colR);
};

const hoverIndex = (dt: number) => {
  const live = shown.has('index') && !touch;
  let hit: THREE.Mesh | null = null;
  if (live) {
    raycaster.setFromCamera(new THREE.Vector2(mouse.tx, mouse.ty), camI);
    hit = (raycaster.intersectObjects(pics, false)[0]?.object as THREE.Mesh) ?? null;
  }
  if (hit !== hovered) { hovered = hit; canvas.style.cursor = hit ? 'pointer' : ''; }
  for (const m of pics) {
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uHover.value = damp(u.uHover.value, m === hovered ? 1 : 0, 7, dt);
    const k = u.uHover.value;
    m.rotation.set(-mouse.y * 0.3 * k, mouse.x * 0.45 * k, 0);
    m.scale.setScalar((m.userData.s ?? 1) * (1 + 0.06 * k));
  }
};

// ---------------------------------------------------------------- boot
const boot = async () => {
  await Promise.all([
    document.fonts.load(`800 120px ${DISPLAY}`), document.fonts.load(`700 120px ${DISPLAY}`), document.fonts.load('400 12px "Martian Mono"'),
  ]).catch(() => undefined);
  const load = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
  const [imgs, cardImgs, picImgs] = await Promise.all([
    Promise.all([1, 2, 3, 4].map((i) => loader.loadAsync(`${base}prism/work/w${i}${lite ? '-s' : ''}.webp`))),
    Promise.all([1, 2, 3, 4].map((i) => load(`${base}prism/practice/f${i}.webp`))),
    Promise.all(INDEX.map(([f]) => load(`${base}prism/index/${f}.webp`))),
  ]);
  imgs.forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; plateTex.push(t); });
  const canvasTex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  cards.forEach((m, i) => { const [, title, line] = PRACTICE[i]; (m.material as THREE.ShaderMaterial).uniforms.uTex.value = canvasTex(card(cardImgs[i], title, line, lite ? 720 : 960, lite ? 960 : 1280)); });
  marqU.uMarqAsp.value = marquee(marqCanvas, PRACTICE.map((p) => p[1]), lite ? 260 : 360);
  marqTex.needsUpdate = true;
  const r = rng(5);
  picImgs.forEach((img, i) => {
    const [, name, meta] = INDEX[i];
    const p = indexPic(img, name, meta, lite ? 640 : 900);
    const h = (p.aspect < 1 ? 2.1 : 1.45) + r() * 0.35;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h * p.aspect, h), picMat(canvasTex(p.canvas), p.picShare));
    const side = i % 2 ? 1 : -1;
    m.position.set(side * (1.45 + r() * 0.85), (r() - 0.5) * 1.5, PIC_Z[i]);
    m.userData.x = m.position.x;
    indexBg.scene.add(m);
    pics.push(m);
  });
  const wd = words(['We bend light', 'for a living.'], lite ? 1600 : 2048);
  // white on transparent: the picture shader reads it through alpha
  wordsMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4 / wd.aspect), picMat(canvasTex(wd.canvas)));
  wordsMesh.position.set(0, 0.1, WORDS_Z);
  indexBg.scene.add(wordsMesh);
  layoutNarrow();
  resize();
  // upload and compile everything before the first frame
  imgs.forEach((t) => renderer.initTexture(t));
  for (const m of [...cards, ...pics, wordsMesh!]) renderer.initTexture((m.material as THREE.ShaderMaterial).uniforms.uTex.value as THREE.Texture);
  renderer.initTexture(marqTex);
  renderer.initTexture(wordTex); renderer.initTexture(textTex);
  ring.visible = true;
  for (const sc of [hero.scene, angleBg.scene, plate.scene, studio.scene, indexBg.scene, comp.scene, glassScene]) renderer.compile(sc, sc === angleBg.scene ? camB : sc === indexBg.scene ? camI : sc === glassScene ? cam : ortho);
  let rz = 0;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(resize); });
  const t = parseFloat(query.get('t') ?? '');
  if (!Number.isNaN(t)) window.scrollTo(0, t * H);
  ready = true;
  draw(scrollY / H, performance.now() / 1000);
  requestAnimationFrame(() => root.classList.add('ready'));
};
requestAnimationFrame(tick);
boot();

// test hook
Object.assign(window, { __prism: { T, END, SW, PR0, PR1, lifeOf, sweepAt, FIN0, FIN1, ALIGN, draw: (s: number, t = 1) => draw(s, t), frameAt, pin: (s: number | null) => { pinned = s; }, mouse } });
