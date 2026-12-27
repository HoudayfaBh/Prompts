// CRUNCH: gourmet popcorn.
//
// Hero: the flavour names are the menu. Five code-made cans stand in a loose
// group; hover a name and its can shoots up from below while the others drop
// away, the lid pops, popcorn bursts out, and the page takes the flavour's
// colour in a popcorn-edged bloom that starts at the can's mouth. Every piece
// of text takes the colour of the ground under it as the bloom passes.
// Popped: one kernel bursts in slow motion, played by the scroll.
// Inside: the same can turns round to show its back, the flavour's ingredients
// float around it. Shop: five cans on a shelf hop and pop when you point at them.
//
// One fixed canvas paints the coloured ground and the 3D for the hero and the
// inside section (the dark film sheet covers the swap between the two); the
// shelf has its own small canvas.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import Lenis from 'lenis';
import { flavours, HOUSE } from './data';
import { labelCanvas, pileCanvas, makeCan, H, type Can } from './can';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}crunch/`;
const $ = <T extends Element>(q: string, el: ParentNode = document) => el.querySelector(q) as T;
const $$ = <T extends Element>(q: string, el: ParentNode = document) => Array.from(el.querySelectorAll(q)) as T[];
const lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]crunch|public[\\/]crunch)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/crunch/');
  if (!mine) { console.info('[crunch] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const N = flavours.length;

// ------------------------------------------------------------- springs --
class Spring {
  v = 0; t: number;
  constructor(public x: number) { this.t = x; }
  step(dt: number, k: number, z: number) {
    const c = 2 * Math.sqrt(k) * z;
    this.v += (k * (this.t - this.x) - c * this.v) * dt;
    this.x += this.v * dt;
  }
  snap(x: number) { this.x = this.t = x; this.v = 0; }
}
const springs3 = (a: number[]) => a.map((x) => new Spring(x));

// ------------------------------------------------------------ renderer --
const canvas = $<HTMLCanvasElement>('canvas.gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, lite ? 1.6 : 2);
renderer.setPixelRatio(DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.autoClear = false;
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const pmrem = new THREE.PMREMGenerator(renderer);
const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const scene = new THREE.Scene();
scene.environment = env;
const FOV = 22, CAM_Z = 10;
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 40);
camera.position.set(0, 0, CAM_Z);
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const key = new THREE.DirectionalLight(0xfff3e6, 2.1); key.position.set(-4, 5, 7); scene.add(key);
const rimL = new THREE.DirectionalLight(0xffffff, 0.7); rimL.position.set(5, 2, -3); scene.add(rimL);
const rig = new THREE.Group(); scene.add(rig);

// ------------------------------------------------------------- ground --
// The coloured ground: a base colour plus up to four blooms, each a disc with
// a scalloped popcorn edge growing from where its can popped.
const MAXB = 4;
const bgMat = new THREE.ShaderMaterial({
  uniforms: {
    uBase: { value: new THREE.Color(HOUSE.bg) },
    uCol: { value: Array.from({ length: MAXB }, () => new THREE.Color()) },
    uC: { value: Array.from({ length: MAXB }, () => new THREE.Vector2()) },
    uR: { value: new Array(MAXB).fill(0) },
    uRot: { value: new Array(MAXB).fill(0) },
    uN: { value: 0 },
    uSpot: { value: new THREE.Vector3(0, 0, 1) },
    uDpr: { value: DPR },
    uTime: { value: 0 },
  },
  vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */`
    uniform vec3 uBase; uniform vec3 uCol[${MAXB}]; uniform vec2 uC[${MAXB}];
    uniform float uR[${MAXB}]; uniform float uRot[${MAXB}]; uniform int uN;
    uniform vec3 uSpot; uniform float uDpr; uniform float uTime;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 p = gl_FragCoord.xy;
      vec3 col = uBase;
      for (int i = 0; i < ${MAXB}; i++) {
        if (i >= uN) break;
        vec2 d = p - uC[i];
        float r = length(d);
        float a = atan(d.y, d.x);
        float lobe = sqrt(abs(sin(a * 6.5 + uRot[i])));            // 13 round lobes, sharp cusps
        float amp = min(uR[i] * 0.075, 54. * uDpr);
        float edge = uR[i] - amp * (1. - lobe);
        col = mix(col, uCol[i], clamp(edge - r + .5, 0., 1.));
      }
      // a soft studio light behind the stage, a touch of falloff, fine grain
      float s = length((p - uSpot.xy) / uSpot.z);
      col *= 1. + .085 * exp(-s * s * 1.6) - .05 * smoothstep(.9, 2.4, s);
      col += (hash(p + fract(uTime) * 91.) - .5) * .018;
      gl_FragColor = vec4(col, 1.);
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
});
const bgScene = new THREE.Scene();
const bgTri = new THREE.Mesh(new THREE.BufferGeometry(), bgMat);
bgTri.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
bgTri.frustumCulled = false; bgScene.add(bgTri);
const bgCam = new THREE.Camera();

interface Bloom { f: number; x: number; y: number; t0: number; rot: number }
let baseF = -1;              // flavour under everything (-1 = house)
const blooms: Bloom[] = [];
const BLOOM_T = 1.05;
const bgOf = (f: number) => (f < 0 ? HOUSE.bg : flavours[f].bg);
const inkOf = (f: number) => (f < 0 ? HOUSE.ink : flavours[f].ink);
const bloomR = (b: Bloom, now: number) => {
  const t = clamp((now - b.t0) / BLOOM_T);
  const far = Math.max(Math.hypot(b.x, b.y), Math.hypot(innerWidth - b.x, b.y), Math.hypot(b.x, innerHeight - b.y), Math.hypot(innerWidth - b.x, innerHeight - b.y)) + 90;
  return far * (1 - Math.pow(1 - t, 3.2));
};
function addBloom(f: number, x: number, y: number) {
  blooms.push({ f, x, y, t0: clock, rot: rand(0, 6.28) });
  while (blooms.length > MAXB) baseF = blooms.shift()!.f;
}
/** Which flavour colours the ground at a screen point. */
function groundAt(x: number, y: number) {
  for (let i = blooms.length - 1; i >= 0; i--) {
    const b = blooms[i];
    if (Math.hypot(x - b.x, y - b.y) < bloomR(b, clock) - 20) return b.f;
  }
  return baseF;
}

// ------------------------------------------------------------ textures --
const loader = (src: string) => new Promise<HTMLImageElement>((res) => {
  const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(im); im.src = src;
});
const imgs = new Map<string, HTMLImageElement>();
const texs = new Map<string, THREE.Texture>();
function tex(id: string) {
  let t = texs.get(id);
  if (!t) {
    t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    texs.set(id, t);
    loader(`${base}p/${id}.webp`).then((im) => { imgs.set(id, im); t!.image = im; t!.needsUpdate = true; });
  }
  return t;
}
const aspectOf = (id: string) => { const im = imgs.get(id); return im && im.height ? im.width / im.height : 1; };

// ---------------------------------------------------------------- cans --
type Role = 'cluster' | 'chosen' | 'away';
interface Slot { can: Can; f: number; p: Spring[]; r: Spring[]; s: Spring; role: Role; lid: number; wait: number; hover: Spring }
const slots: Slot[] = [];
const CLUSTER = [
  { p: [-0.9, 0.42, -0.55], r: [0.1, 0.35, 0.07] },
  { p: [0.02, 0.56, -0.8], r: [0.08, -0.15, -0.04] },
  { p: [0.92, 0.36, -0.55], r: [0.1, -0.4, -0.08] },
  { p: [-0.46, -0.3, 0.45], r: [0.12, 0.25, 0.1] },
  { p: [0.48, -0.36, 0.5], r: [0.12, -0.3, -0.09] },
];
const CLUSTER_S = 0.6;
const AWAY_Y = -3.9;

let mode: 'hero' | 'inside' = 'hero';
let chosen = -1;
let turn = 0;              // inside: 0 = front, 1 = back

function target(sl: Slot, i: number) {
  if (sl.role === 'cluster') {
    const c = CLUSTER[i];
    return { p: c.p, r: c.r, s: CLUSTER_S };
  }
  if (sl.role === 'chosen') {
    if (mode === 'inside') return { p: [0, -0.02, 0.2], r: [0.07, -0.32 + turn * (Math.PI + 0.32), -0.035], s: 1.04 };
    return lite ? { p: [0, -0.05, 0.3], r: [0.16, -0.3, -0.1], s: 1.02 } : { p: [0.05, -0.08, 0.35], r: [0.17, -0.32, -0.11], s: 1 };
  }
  return { p: [lite ? 0 : 0.05, AWAY_Y, 0.2], r: [0.35, 0.6, 0.25], s: 1 };
}

// Where the can's mouth is when it gets where it's going, in rig space.
const dummy = new THREE.Object3D();
function mouth(sl: Slot, i: number) {
  const t = target(sl, i);
  dummy.position.fromArray(t.p); dummy.rotation.set(t.r[0], t.r[1], t.r[2]); dummy.scale.setScalar(t.s);
  dummy.updateMatrix();
  return new THREE.Vector3(0, H / 2 + 0.05, 0).applyMatrix4(dummy.matrix);
}

// ------------------------------------------------------------- popcorn --
type Mode = 'fly' | 'float' | 'fall' | 'dead';
interface Piece { sp: THREE.Sprite; mat: THREE.SpriteMaterial; id: string; p: THREE.Vector3; v: THREE.Vector3; rot: number; spin: number; size: number; mode: Mode; anchor: THREE.Vector3; age: number; ph: number; big: Spring; bit: number; fade: number }
const POOL = lite ? 26 : 44;
const pieces: Piece[] = [];
for (let i = 0; i < POOL; i++) {
  const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 1 });
  const sp = new THREE.Sprite(mat); sp.visible = false; rig.add(sp);
  pieces.push({ sp, mat, id: '', p: new THREE.Vector3(), v: new THREE.Vector3(), rot: 0, spin: 0, size: 0.4, mode: 'dead', anchor: new THREE.Vector3(), age: 0, ph: 0, big: new Spring(1), bit: -1, fade: 1 });
}
function spawn(id: string, p: THREE.Vector3, v: THREE.Vector3, size: number, mode: Mode, anchor?: number[], bit = -1) {
  const pc = pieces.find((q) => q.mode === 'dead') ?? pieces.reduce((a, b) => (a.age > b.age && a.mode === 'fall' ? a : b));
  pc.id = id; pc.mat.map = tex(id); pc.mat.needsUpdate = true; pc.mat.opacity = 1;
  pc.p.copy(p); pc.v.copy(v); pc.rot = rand(-3, 3); pc.spin = rand(-5, 5); pc.size = size; pc.mode = mode;
  if (anchor) pc.anchor.fromArray(anchor);
  pc.age = 0; pc.ph = rand(0, 6.28); pc.big.snap(1); pc.bit = bit; pc.fade = 1;
  pc.sp.visible = true;
  return pc;
}
function dropAll() {
  for (const pc of pieces) if (pc.mode === 'float' || pc.mode === 'fly') {
    pc.mode = 'fall'; pc.v.set(rand(-1.2, 1.2), rand(0.4, 2.2), rand(-0.5, 0.5)); pc.spin = rand(-4, 4);
  }
}

// Resting places, in rig units (the stage is 3 units tall).
const HOUSE_SPOTS = [
  { a: [-1.22, 1.08, 0.6], id: 'caramel1', s: 0.36 },
  { a: [1.12, 1.2, -0.2], id: 'choc4', s: 0.32 },
  { a: [1.18, -0.98, 0.7], id: 'lime2', s: 0.38 },
  { a: [-1.28, -0.95, 0.5], id: 'ched6', s: 0.34 },
];
const HERO_SPOTS = lite
  ? [[-1.05, 0.95, 0.5], [1.05, 1.0, -0.3], [1.1, -0.6, 0.7]]
  : [[-1.2, 0.95, 0.55], [1.0, 1.12, -0.35], [1.05, -0.3, 0.85], [-1.2, -0.72, -0.25], [0.62, -1.22, 0.95]];
const INSIDE_POPS = [[1.0, 1.12, -0.3], [0.78, -1.22, 0.85]];
const INSIDE_BITS = [[-1.0, -0.12, 0.65], [1.02, -0.4, 0.6], [-0.7, -1.12, 0.9]];

function placeHouse(arrive: boolean) {
  HOUSE_SPOTS.forEach((h, k) => {
    const pc = spawn(h.id, new THREE.Vector3(h.a[0] * 0.6, AWAY_Y + 1, h.a[2]), new THREE.Vector3(), h.s, 'float', h.a);
    if (!arrive) pc.p.fromArray(h.a);
    pc.age = -0.35 - k * 0.09;
  });
}

/** Pop a can: the lid goes, popcorn of its flavour bursts out; some of it settles at the resting places. */
function burst(sl: Slot, i: number, settle: boolean) {
  const f = flavours[sl.f];
  const m = mouth(sl, i);
  const n = lite ? 9 : 15;
  const spots = settle ? (mode === 'inside' ? INSIDE_POPS : HERO_SPOTS) : [];
  for (let k = 0; k < n; k++) {
    const id = f.pops[(k * 3 + Math.floor(rand(0, 3))) % f.pops.length];
    const v = new THREE.Vector3(rand(-1.6, 1.6), rand(3.6, 6.2), rand(-0.6, 1.4));
    const a = spots[k];
    spawn(id, m.clone().add(new THREE.Vector3(rand(-0.15, 0.15), -0.12, rand(-0.1, 0.1))), v, a ? lerp(0.34, 0.46, (a[2] + 0.4) / 1.4) : rand(0.26, 0.4), a ? 'fly' : 'fall', a);
  }
  if (settle && mode === 'inside') f.bits.forEach((b, k) => {
    const a = INSIDE_BITS[k];
    spawn(b.file, m.clone(), new THREE.Vector3(rand(-1, 1), rand(4, 5.5), 0.6), b.size, 'fly', a, k);
  });
  sl.lid = 0;
}

// ------------------------------------------------------------ choosing --
const lines = $$<HTMLButtonElement>('.fl');
const pickLine = $<HTMLParagraphElement>('.pick-line');
const addBtn = $<HTMLButtonElement>('.pick .add');
let pendingPop: { i: number; at: number } | null = null;

function choose(i: number, quiet = false) {
  if (i === chosen) { if (!quiet) repop(); return; }
  const prev = chosen; chosen = i;
  slots.forEach((sl, k) => {
    if (k === i) {
      if (sl.role === 'away' || quiet) {
        const t = { ...target({ ...sl, role: 'chosen' } as Slot, k) };
        sl.p.forEach((s, j) => s.snap(j === 1 && !quiet ? AWAY_Y : t.p[j]));
        sl.r.forEach((s, j) => s.snap(t.r[j] - (j === 1 && !quiet ? Math.PI : 0)));
        sl.s.snap(t.s);
      }
      sl.role = 'chosen'; sl.wait = 0;
      sl.can.group.visible = true;
    } else if (quiet) {
      sl.role = 'away'; sl.wait = 0;
      const t = target(sl, k);
      sl.p.forEach((s, j) => s.snap(t.p[j])); sl.r.forEach((s, j) => s.snap(t.r[j]));
      sl.can.group.visible = false;
    } else if (sl.role !== 'away') { sl.role = 'away'; sl.wait = k === prev ? 0 : rand(0, 0.08); }
  });
  lines.forEach((b, k) => { b.classList.toggle('out', k !== i); b.setAttribute('aria-pressed', String(k === i)); });
  $$<HTMLButtonElement>('.swatches button').forEach((b, k) => b.classList.toggle('on', k === i));
  const f = flavours[i];
  pickLine.textContent = f.line;
  addBtn.hidden = false;
  fillInside(i, !quiet);
  if (quiet) {
    blooms.length = 0; baseF = i;
    dropAll(); for (const pc of pieces) { pc.mode = 'dead'; pc.sp.visible = false; }
    settleQuiet();
    return;
  }
  dropAll();
  pendingPop = { i, at: clock + (prev < 0 && mode === 'hero' ? 0.16 : 0.24) };
}

function settleQuiet() {
  const f = flavours[chosen];
  const spots = mode === 'inside' ? INSIDE_POPS : HERO_SPOTS;
  spots.forEach((a, k) => { const pc = spawn(f.pops[k * 2 % f.pops.length], new THREE.Vector3().fromArray(a), new THREE.Vector3(), lerp(0.34, 0.46, (a[2] + 0.4) / 1.4), 'float', a); pc.age = 1; });
  if (mode === 'inside') f.bits.forEach((b, k) => { const pc = spawn(b.file, new THREE.Vector3().fromArray(INSIDE_BITS[k]), new THREE.Vector3(), b.size, 'float', INSIDE_BITS[k], k); pc.age = 1; });
}

function repop() {
  if (chosen < 0) return;
  const sl = slots[chosen];
  if (sl.lid >= 0 && sl.lid < 0.8) return;
  sl.r[1].v += 9; sl.p[1].v += 2.2;
  dropAll();
  burst(sl, chosen, true);
}

function doPop(i: number) {
  const sl = slots[i];
  burst(sl, i, true);
  const m = mouth(sl, i);
  const s = toScreen(m);
  addBloom(i, s.x, s.y);
}

// ------------------------------------------------------- screen mapping --
let W = canvas.clientWidth, Hh = canvas.clientHeight;
const visH = () => 2 * CAM_Z * Math.tan((FOV / 2) * Math.PI / 180);
const tmpV = new THREE.Vector3();
function toScreen(rigP: THREE.Vector3) {
  rig.updateMatrixWorld();
  tmpV.copy(rigP).applyMatrix4(rig.matrixWorld).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * W, y: (-tmpV.y * 0.5 + 0.5) * Hh };
}
const heroStage = $<HTMLElement>('.hero-stage');
const insideStage = $<HTMLElement>('.inside-stage');
function placeRig(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const k = visH() / Hh;
  rig.position.set((r.left + r.width / 2 - W / 2) * k, -(r.top + r.height / 2 - Hh / 2) * k, 0);
  rig.scale.setScalar((r.height * k) / 3);
  return r;
}

// --------------------------------------------------------- ink (text) --
const inks = $$<HTMLElement>('[data-ink]');
const inkState = new Map<HTMLElement, string>();
const popped = $<HTMLElement>('.popped');
const shop = $<HTMLElement>('.shop');
const foot = $<HTMLElement>('.foot');
function setInk(el: HTMLElement, ink: string, bg: string) {
  const key = ink + bg;
  if (inkState.get(el) === key) return;
  inkState.set(el, key);
  el.style.setProperty('--ink', ink); el.style.setProperty('--bg', bg);
}
function updateInks() {
  const pr = popped.getBoundingClientRect(), sr = shop.getBoundingClientRect(), fr = foot.getBoundingClientRect();
  for (const el of inks) {
    const r = el.getBoundingClientRect();
    if (r.bottom < -50 || r.top > Hh + 50) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (y > fr.top) { setInk(el, '#fff0dc', '#2a130b'); continue; }
    if (y > sr.top - 10) { setInk(el, HOUSE.ink, HOUSE.bg); continue; }
    if (y > pr.top && y < pr.bottom) { setInk(el, '#f3dcc0', '#0d0402'); continue; }
    const f = groundAt(x, y);
    setInk(el, inkOf(f), bgOf(f));
  }
}

// --------------------------------------------------------- inside text --
const ingr = $<HTMLUListElement>('.ingr');
function fillInside(i: number, animate: boolean) {
  const f = flavours[i];
  $<HTMLElement>('.kno').textContent = `No. ${f.no}`;
  $<HTMLElement>('.kname').textContent = f.name;
  const build = () => {
    ingr.innerHTML = f.inside.map(([t, bit], k) => `<li data-bit="${bit}" style="--d:${k}">${t}</li>`).join('');
    requestAnimationFrame(() => ingr.classList.remove('swap'));
  };
  if (animate && ingr.children.length) { ingr.classList.add('swap'); setTimeout(build, 260); } else build();
}
ingr.addEventListener('pointerover', (e) => {
  const li = (e.target as HTMLElement).closest('li'); if (!li) return;
  hoverBit = Number(li.dataset.bit);
});
ingr.addEventListener('pointerleave', () => { hoverBit = -2; });
let hoverBit = -2;

// ------------------------------------------------------------- the film --
const film = $<HTMLCanvasElement>('canvas.film');
const fctx = film.getContext('2d')!;
const FRAMES = 121, STEP = lite ? 2 : 1;
const frames: (HTMLImageElement | null)[] = new Array(FRAMES).fill(null);
let lastFrame = -1;
function loadFilm() {
  const order: number[] = [];
  for (let s = 16; s >= 1; s = s / 2 | 0) { for (let i = 0; i < FRAMES; i += s * STEP) if (!order.includes(i)) order.push(i); if (s === 1) break; }
  let k = 0;
  const next = () => {
    if (k >= order.length) return;
    const i = order[k++];
    loader(`${base}film/f${String(i + 1).padStart(3, '0')}.webp`).then((im) => { frames[i] = im; lastFrame = -1; next(); });
  };
  for (let c = 0; c < 4; c++) next();
}
// Most of the scroll goes to the moment of the pop.
function filmTime(p: number) {
  const pts = [[0, 0], [0.22, 0.4], [0.62, 0.62], [1, 1]];
  for (let k = 1; k < pts.length; k++) if (p <= pts[k][0]) {
    const t = (p - pts[k - 1][0]) / (pts[k][0] - pts[k - 1][0]);
    return lerp(pts[k - 1][1], pts[k][1], t);
  }
  return 1;
}
function drawFilm(p: number) {
  let i = Math.round(filmTime(p) * (FRAMES - 1));
  i -= i % STEP;
  let j = i; while (j > 0 && !frames[j]) j--;
  if (!frames[j]) { let u = i; while (u < FRAMES - 1 && !frames[u]) u++; j = u; }
  const im = frames[j]; if (!im || j === lastFrame) return;
  lastFrame = j;
  const cw = film.width, ch = film.height;
  const s = Math.max(cw / im.width, ch / im.height) * 1.04;
  const w = im.width * s, h = im.height * s;
  fctx.fillStyle = '#0d0402'; fctx.fillRect(0, 0, cw, ch);
  fctx.drawImage(im, (cw - w) / 2, (ch - h) / 2, w, h);
}

// -------------------------------------------------------------- shelf --
const shelf = $<HTMLCanvasElement>('canvas.shelf');
const cards = $$<HTMLElement>('.card');
let shelfR: THREE.WebGLRenderer | null = null;
const shelfScene = new THREE.Scene();
const shelfCam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 40); shelfCam.position.set(0, 0, CAM_Z);
interface ShelfCan { can: Can; y: Spring; rz: Spring; ry: Spring; lid: number; hot: boolean; last: number }
const shelfCans: ShelfCan[] = [];
interface Hop { sp: THREE.Sprite; p: THREE.Vector3; v: THREE.Vector3; spin: number; life: number }
const hops: Hop[] = [];

// ---------------------------------------------------------- the build --
let clock = 0;
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

async function start() {
  await Promise.all([document.fonts.load('900 100px "Crunch Cond"'), document.fonts.load('700 30px "Crunch Sans"'), document.fonts.load('500 30px "Crunch Sans"')]);
  // pile images for the open tops (one per flavour) come first
  const pileIds = flavours.map((f) => f.pops.slice(0, 6));
  await Promise.all(pileIds.flat().concat(HOUSE_SPOTS.map((h) => h.id)).map((id) => { tex(id); return loader(`${base}p/${id}.webp`); }));

  const labels = flavours.map((f) => labelCanvas(f));
  flavours.forEach((f, i) => {
    const can = makeCan(f, labels[i], maxAniso, lite);
    const pile = new THREE.CanvasTexture(pileCanvas(pileIds[i].map((id) => imgs.get(id)!).filter(Boolean), '#e9d3a8'));
    pile.colorSpace = THREE.SRGBColorSpace; can.pileMat.map = pile; can.pileMat.needsUpdate = true;
    rig.add(can.group);
    const c = CLUSTER[i];
    const sl: Slot = { can, f: i, p: springs3([c.p[0], AWAY_Y, c.p[2]]), r: springs3(c.r), s: new Spring(CLUSTER_S), role: 'cluster', lid: -1, wait: calm ? 0 : 0.12 + i * 0.075, hover: new Spring(0) };
    slots.push(sl);
  });
  placeHouse(!calm);

  // preload the rest of the popcorn
  flavours.forEach((f) => [...f.pops, ...f.bits.map((b) => b.file)].forEach((id) => tex(id)));

  // shelf
  shelfR = new THREE.WebGLRenderer({ canvas: shelf, antialias: true, alpha: true, powerPreference: 'high-performance' });
  shelfR.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 2));
  shelfR.outputColorSpace = THREE.SRGBColorSpace;
  shelfR.setClearColor(0x000000, 0);
  const pm2 = new THREE.PMREMGenerator(shelfR);
  shelfScene.environment = pm2.fromScene(new RoomEnvironment(), 0.04).texture;
  shelfScene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const k2 = new THREE.DirectionalLight(0xfff3e6, 2.1); k2.position.set(-4, 5, 7); shelfScene.add(k2);
  const r2 = new THREE.DirectionalLight(0xffffff, 0.7); r2.position.set(5, 2, -3); shelfScene.add(r2);
  flavours.forEach((f, i) => {
    const can = makeCan(f, labels[i], maxAniso, true);
    const pile = new THREE.CanvasTexture(pileCanvas(pileIds[i].map((id) => imgs.get(id)!).filter(Boolean), '#e9d3a8'));
    pile.colorSpace = THREE.SRGBColorSpace; can.pileMat.map = pile;
    shelfScene.add(can.group);
    shelfCans.push({ can, y: new Spring(0), rz: new Spring(0), ry: new Spring(-0.25 + (i - 2) * 0.06), lid: -1, hot: false, last: -9 });
  });

  resize();
  document.documentElement.classList.add('ready');
  loadFilm();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- input --
let intent = 0;
lines.forEach((b, i) => {
  const w = b.querySelector('.w')!; w.innerHTML = w.textContent!.trim().split('').map((ch, k) => ch === ' ' ? ' ' : `<span class="ch" style="--i:${k};--r:${(Math.random() * 6 - 3).toFixed(1)}deg">${ch}</span>`).join('');
  b.style.setProperty('--d', String(i));
  const kick = () => { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); };
  b.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    kick();
    clearTimeout(intent);
    intent = window.setTimeout(() => choose(i), 70);
  });
  b.addEventListener('pointerleave', () => clearTimeout(intent));
  b.addEventListener('click', () => { kick(); choose(i); });
});

$$<HTMLButtonElement>('.swatches button').forEach((b, i) => {
  b.style.setProperty('--c', flavours[i].wrap);
  b.addEventListener('click', () => choose(i));
});

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let hoverCan = -1;
function pickCan(cx: number, cy: number) {
  ndc.set((cx / W) * 2 - 1, -(cy / Hh) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(slots.filter((s) => s.can.group.visible && s.role !== 'away').map((s) => s.can.body), true);
  if (!hits.length) return -1;
  let o: THREE.Object3D | null = hits[0].object;
  while (o && !slots.some((s) => s.can.body === o)) o = o.parent;
  return slots.findIndex((s) => s.can.body === o);
}
addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / W) * 2 - 1; pointer.y = (e.clientY / Hh) * 2 - 1;
  if (!fine || coveredMain) { hoverCan = -1; return; }
  hoverCan = pickCan(e.clientX, e.clientY);
  document.body.style.cursor = hoverCan >= 0 ? 'pointer' : '';
}, { passive: true });
addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button, a') || coveredMain) return;
  const k = pickCan(e.clientX, e.clientY);
  if (k < 0) return;
  if (k === chosen) repop(); else choose(k);
});

// bag
let bagN = 0;
const bag = $<HTMLElement>('.bag'), count = $<HTMLElement>('.count');
function addToBag(n: number, btn?: HTMLElement) {
  bagN += n; count.textContent = String(bagN);
  bag.classList.remove('bump'); void bag.offsetWidth; bag.classList.add('bump');
  if (btn) { const t = btn.textContent; btn.classList.add('done'); btn.textContent = 'Added'; setTimeout(() => { btn.textContent = t; btn.classList.remove('done'); }, 1100); }
}
addBtn.addEventListener('click', () => { addToBag(1, addBtn); repop(); });
cards.forEach((c, i) => {
  c.querySelector('button')!.addEventListener('click', (e) => { addToBag(1, e.currentTarget as HTMLElement); hop(i, true); });
  c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { shelfCans[i] && (shelfCans[i].hot = true); hop(i); } });
  c.addEventListener('pointerleave', () => { if (shelfCans[i]) shelfCans[i].hot = false; });
});
$<HTMLButtonElement>('.all').addEventListener('click', (e) => { addToBag(5, e.currentTarget as HTMLElement); for (let i = 0; i < N; i++) setTimeout(() => hop(i, true), i * 90); });

// scrolling
const lenis = lite || calm ? null : new Lenis({ lerp: 0.11, wheelMultiplier: 0.9 });
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href')!; const el = id.length > 1 ? $<HTMLElement>(id) : null; if (!el) return;
  e.preventDefault();
  const y = id === '#inside' ? el.offsetTop + innerHeight * 0.95 : el.offsetTop;
  if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else scrollTo({ top: y, behavior: 'smooth' });
}));

// ---------------------------------------------------------------- shelf --
function hop(i: number, big = false) {
  const sc = shelfCans[i]; if (!sc) return;
  if (clock - sc.last < 0.5 && !big) return;
  sc.last = clock;
  sc.y.v += big ? 3.4 : 2.6; sc.rz.v += rand(-2.5, 2.5); sc.ry.v += big ? 9 : 5;
  sc.lid = 0;
  const f = flavours[i];
  for (let k = 0; k < (big ? 6 : 3); k++) {
    const mat = new THREE.SpriteMaterial({ map: tex(f.pops[(k * 4 + i) % f.pops.length]), transparent: true, depthWrite: false });
    const sp = new THREE.Sprite(mat); shelfScene.add(sp);
    const p = sc.can.group.position.clone(); p.y += (H / 2) * sc.can.group.scale.y;
    hops.push({ sp, p, v: new THREE.Vector3(rand(-0.9, 0.9), rand(3, 4.6), rand(0.2, 1)), spin: rand(-6, 6), life: 0 });
  }
}

// ---------------------------------------------------------------- frame --
let coveredMain = false;
const topBar = $<HTMLElement>('.top');
let lastY = 0;
let last = performance.now();
let shelfVisible = false;
const io = new IntersectionObserver((es) => { for (const e of es) shelfVisible = e.isIntersecting; }, { rootMargin: '100px' });
io.observe(shelf);

function lidMotion(can: Can, t: number, h: number) {
  // up, a turn in the air, down with a little bounce
  const u = clamp(t);
  const air = clamp(u / 0.72);
  const up = Math.sin(air * Math.PI) * h;
  const settle = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI) * 0.06 * h * (1 - (u - 0.72) / 0.28) : 0;
  can.lid.position.y = H / 2 - 0.17 / 2 + 0.03 + up + settle;
  can.lid.rotation.set(Math.sin(air * Math.PI) * 0.55, air * 2.4, -Math.sin(air * Math.PI) * 0.35);
  can.lid.position.x = Math.sin(air * Math.PI) * 0.18;
}

function frame(now: number) {
  const dt = Math.min(0.034, (now - last) / 1000); last = now;
  clock += dt;
  lenis?.raf(now);

  // ----- where are we?
  const pr = popped.getBoundingClientRect();
  const sr = shop.getBoundingClientRect();
  const want: typeof mode = pr.top + pr.height / 2 < Hh / 2 ? 'inside' : 'hero';
  if (want !== mode) {
    mode = want;
    if (chosen < 0) choose(0, true);
    else {
      // swap behind the film sheet: put things straight where they belong
      for (const pc of pieces) { pc.mode = 'dead'; pc.sp.visible = false; }
      slots.forEach((sl, k) => {
        if (k !== chosen && mode === 'inside') { sl.role = 'away'; }
        const t = target(sl, k);
        sl.p.forEach((s, j) => s.snap(t.p[j])); sl.r.forEach((s, j) => s.snap(t.r[j])); sl.s.snap(t.s);
        sl.can.group.visible = sl.role !== 'away';
        sl.lid = -1; lidMotion(sl.can, 1, 0);
      });
      settleQuiet();
    }
  }
  coveredMain = (pr.top <= 0 && pr.bottom >= Hh) || sr.top <= 0;

  const ir = $<HTMLElement>('.inside').getBoundingClientRect();
  turn = clamp((-ir.top - Hh * 0.05) / (Hh * 0.85));
  turn = turn * turn * (3 - 2 * turn);

  // ----- header
  const sy = scrollY;
  if (Math.abs(sy - lastY) > 4) { topBar.classList.toggle('hide', sy > lastY && sy > Hh * 0.6); lastY = sy; }

  // ----- popped film
  if (pr.top < Hh && pr.bottom > 0) {
    const p = clamp(-pr.top / (pr.height - Hh));
    drawFilm(p);
    popped.classList.toggle('p1', p > 0.04);
    popped.classList.toggle('p2', p > 0.4);
    popped.classList.toggle('p3', p > 0.55);
  }

  if (pendingPop && clock >= pendingPop.at) { doPop(pendingPop.i); pendingPop = null; }

  if (!coveredMain) {
    const sr2 = placeRig(mode === 'hero' ? heroStage : insideStage);
    // pointer parallax
    pointer.sx = lerp(pointer.sx, pointer.x, 0.06); pointer.sy = lerp(pointer.sy, pointer.y, 0.06);
    rig.rotation.y = pointer.sx * 0.14; rig.rotation.x = pointer.sy * 0.06;

    // ----- cans
    slots.forEach((sl, k) => {
      if (sl.wait > 0) { sl.wait -= dt; return; }
      const t = target(sl, k);
      sl.hover.t = k === hoverCan && sl.role === 'cluster' ? 1 : 0;
      sl.hover.step(dt, 120, 0.6);
      const bob = sl.role === 'away' ? 0 : Math.sin(clock * 0.9 + k * 1.7) * 0.035;
      sl.p.forEach((s, j) => { s.t = t.p[j] + (j === 1 ? bob + sl.hover.x * 0.12 : 0); });
      sl.r.forEach((s, j) => { s.t = t.r[j] + (j === 2 ? Math.sin(clock * 0.7 + k) * 0.02 : 0) + (j === 1 ? sl.hover.x * 0.35 : 0); });
      sl.s.t = t.s;
      const kp = sl.role === 'chosen' ? 85 : sl.role === 'away' ? 55 : 70;
      const zp = sl.role === 'chosen' ? 0.52 : sl.role === 'away' ? 0.9 : 0.62;
      for (let n = 0; n < 2; n++) {
        sl.p.forEach((s) => s.step(dt / 2, kp, zp));
        sl.r.forEach((s) => s.step(dt / 2, 60, 0.62));
        sl.s.step(dt / 2, 80, 0.7);
      }
      const g = sl.can.group;
      g.position.set(sl.p[0].x, sl.p[1].x, sl.p[2].x);
      g.scale.setScalar(sl.s.x);
      sl.can.body.rotation.set(sl.r[0].x, sl.r[1].x, sl.r[2].x);
      // a shadow on the floor under it, fading as it lifts
      const lift = sl.p[1].x - t.p[1];
      sl.can.shadow.position.set(0, -H / 2 - 0.42 - (sl.role === 'cluster' ? 0 : 0.08), -0.3);
      (sl.can.shadow.material as THREE.MeshBasicMaterial).opacity = clamp(0.75 - Math.abs(lift) * 0.5) * (sl.role === 'cluster' ? 0.55 : 0.85);
      g.visible = sl.role !== 'away' || sl.p[1].x > AWAY_Y + 0.3;
      if (sl.lid >= 0) { sl.lid += dt / 1.0; lidMotion(sl.can, sl.lid, 0.62); if (sl.lid >= 1) sl.lid = -1; }
    });

    // ----- popcorn
    const g = 9.5;
    for (const pc of pieces) {
      if (pc.mode === 'dead') continue;
      pc.age += dt;
      if (pc.age < 0) { pc.sp.visible = false; continue; }
      pc.sp.visible = true;
      if (pc.mode === 'fall' || (pc.mode === 'fly' && pc.age < 0.3)) {
        pc.v.y -= g * dt; pc.v.multiplyScalar(1 - 0.25 * dt);
        pc.p.addScaledVector(pc.v, dt);
        if (pc.mode === 'fall' && pc.p.y < -3.4) { pc.mode = 'dead'; pc.sp.visible = false; continue; }
      } else {
        if (pc.mode === 'fly' && pc.age > 1.6) pc.mode = 'float';
        const bob = Math.sin(clock * 0.8 + pc.ph) * 0.06;
        const ax = pc.anchor.x + Math.sin(clock * 0.5 + pc.ph * 2) * 0.03;
        const ay = pc.anchor.y + bob;
        const az = pc.anchor.z + (pc.bit >= 0 && pc.bit === hoverBit ? 0.6 : 0);
        const k = pc.mode === 'fly' ? 26 : 30, c = 2 * Math.sqrt(k) * 0.72;
        pc.v.x += (k * (ax - pc.p.x) - c * pc.v.x) * dt;
        pc.v.y += (k * (ay - pc.p.y) - c * pc.v.y) * dt;
        pc.v.z += (k * (az - pc.p.z) - c * pc.v.z) * dt;
        pc.p.addScaledVector(pc.v, dt);
        pc.spin = lerp(pc.spin, Math.sin(clock * 0.4 + pc.ph) * 0.25, 0.04);
      }
      pc.rot += pc.spin * dt;
      pc.big.t = pc.bit >= 0 && pc.bit === hoverBit ? 1.35 : (hoverBit >= -1 && pc.bit >= 0 ? 0.92 : 1);
      if (hoverBit === -1 && pc.bit < 0 && pc.mode !== 'fall') pc.big.t = 1.25;
      pc.big.step(dt, 140, 0.55);
      const s = pc.size * pc.big.x;
      pc.sp.scale.set(s * aspectOf(pc.id), s, 1);
      pc.sp.position.copy(pc.p);
      pc.mat.rotation = pc.rot;
    }

    // ----- ground
    while (blooms.length && clock - blooms[0].t0 > BLOOM_T) baseF = blooms.shift()!.f;
    const u = bgMat.uniforms;
    u.uBase.value.set(bgOf(baseF));
    u.uN.value = blooms.length;
    blooms.forEach((b, i) => {
      u.uCol.value[i].set(bgOf(b.f));
      u.uC.value[i].set(b.x * DPR, (Hh - b.y) * DPR);
      u.uR.value[i] = bloomR(b, clock) * DPR;
      u.uRot.value[i] = b.rot;
    });
    u.uSpot.value.set((sr2.left + sr2.width / 2) * DPR, (Hh - (sr2.top + sr2.height * 0.45)) * DPR, Math.max(sr2.width, sr2.height) * 0.55 * DPR);
    u.uTime.value = clock;

    renderer.clear();
    renderer.render(bgScene, bgCam);
    renderer.render(scene, camera);
    const top = bgOf(groundAt(W / 2, 10));
    if (top !== themeNow) { themeNow = top; themeMeta.content = top; }
  }

  updateInks();

  // ----- shelf
  if (shelfVisible && shelfR) {
    const wr = shelf.getBoundingClientRect();
    const k = visH() / wr.height;
    shelfCans.forEach((sc, i) => {
      const cr = cards[i].getBoundingClientRect();
      const cx = cr.left + cr.width / 2 - wr.left;
      const s = Math.min((wr.height * 0.74 * k) / H, (cr.width * 0.62 * k) / (2 * 0.45));
      const g = sc.can.group;
      sc.y.t = sc.hot ? 0.1 : 0; sc.rz.t = 0; sc.ry.t = -0.25 + (i - 2) * 0.06 + (sc.hot ? Math.sin(clock * 1.3) * 0.15 : 0);
      sc.y.step(dt, 90, 0.42); sc.rz.step(dt, 90, 0.4); sc.ry.step(dt, 50, 0.5);
      g.scale.setScalar(s);
      g.position.set((cx - wr.width / 2) * k, -(wr.height - (H / 2) * s / k - wr.height / 2 - 6) * k + sc.y.x * s * 2, 0);
      sc.can.body.rotation.set(0.06, sc.ry.x, sc.rz.x * 0.2);
      sc.can.shadow.position.set(0, -H / 2 - 0.02 - sc.y.x * 2, -0.5);
      (sc.can.shadow.material as THREE.MeshBasicMaterial).opacity = 0.7 - Math.min(0.4, sc.y.x * 2);
      if (sc.lid >= 0) { sc.lid += dt / 0.85; lidMotion(sc.can, sc.lid, 0.75); if (sc.lid >= 1) sc.lid = -1; }
    });
    for (let h = hops.length - 1; h >= 0; h--) {
      const o = hops[h]; o.life += dt;
      o.v.y -= 9.5 * dt; o.p.addScaledVector(o.v, dt);
      const s = 0.3 * shelfCans[0].can.group.scale.x * 1.6;
      o.sp.scale.set(s, s, 1); o.sp.position.copy(o.p); (o.sp.material as THREE.SpriteMaterial).rotation += o.spin * dt;
      if (o.life > 2.2 || o.p.y < -visH()) { shelfScene.remove(o.sp); (o.sp.material as THREE.Material).dispose(); hops.splice(h, 1); }
    }
    shelfR.render(shelfScene, shelfCam);
  }

  requestAnimationFrame(frame);
}

const themeMeta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement;
let themeNow = '';

function resize() {
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  W = canvas.clientWidth; Hh = canvas.clientHeight;
  renderer.setSize(W, Hh, false);
  camera.aspect = W / Hh; camera.updateProjectionMatrix();
  const fd = Math.min(devicePixelRatio, 1.5);
  film.width = Math.round(film.clientWidth * fd); film.height = Math.round(film.clientHeight * fd); lastFrame = -1;
  if (shelfR) {
    shelfR.setSize(shelf.clientWidth, shelf.clientHeight, false);
    shelfCam.aspect = shelf.clientWidth / shelf.clientHeight; shelfCam.updateProjectionMatrix();
  }
}
addEventListener('resize', resize);

start();
