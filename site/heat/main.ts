// HEAT°: an independent hot sauce in five heats, told by one bottle.
// One WebGL stage sits under the page. The shelf is a curve of bottles; picking one floods the
// page with its colour from where it stood and sets the heat haze. Scrolling lifts the picked
// bottle into a close-up (front, back label, then a shake that throws its ingredients out),
// and it cartwheels down into the first free slot of the three-bottle flight box.
// Every bottle is the same code-made object (bottle.ts), so it is identical in every view.
import * as THREE from 'three';
import Lenis from 'lenis';
import { SAUCES, PRICE, FLIGHT_PRICE, INK, flightName } from './data';
import { makeShared, makeKit, makeBottle, studioEnv, loadLabelFonts, H, type Bottle, type Kit } from './bottle';

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector(q) as T;
const $$ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => [...from.querySelectorAll(q)] as T[];
const query = new URLSearchParams(location.search);
const phone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
const lite = phone || query.has('lite');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]heat|public[\\/]heat)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/heat/');
  if (!mine) return new Promise<void>(() => {});
});

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const ease = (x: number) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const outCubic = (x: number) => 1 - (1 - clamp(x)) ** 3;
const outBack = (x: number, s = 1.5) => { x = clamp(x) - 1; return 1 + (s + 1) * x * x * x + s * x * x; };
const span = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const wrapK = (k: number, n: number) => ((k % n) + n * 1.5) % n - n / 2;
const lum = (hex: string) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };

// ---------------------------------------------------------------- renderer
const canvas = $<HTMLCanvasElement>('.stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
// the glass only shows a refracted, softened view of what is behind it: half resolution is plenty
renderer.transmissionResolutionScale = 0.5;
const scene = new THREE.Scene();
scene.environment = studioEnv(renderer);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const CAM_Z = 9;
camera.position.set(0, 0, CAM_Z);
const VH = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(15));
let VW = VH, W = innerWidth, HPX = innerHeight, aspect = 1;

scene.add(new THREE.AmbientLight(0xffffff, 1.15));
const key = new THREE.DirectionalLight(0xffffff, 1.7);
key.position.set(-3, 4, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0xfff2e6, 0.9);
rim.position.set(5, 2, -4);
scene.add(rim);

// ---------------------------------------------------------------- the ground
// The page colour, painted by the GPU: a base colour plus up to three floods spreading from
// where a sauce was picked, faint isotherm rings around the heat, a haze that grows with the
// heat level, the heat number in outline, and later the dark of the flight and its glow.
const numCanvas = document.createElement('canvas');
const NUMC = lite ? 512 : 1024;
numCanvas.width = NUMC * 5; numCanvas.height = NUMC;
const numTex = new THREE.CanvasTexture(numCanvas);
const colU = () => [new THREE.Color(), new THREE.Color(), new THREE.Color()];
const U = {
  uRes: { value: new THREE.Vector2(1, 1) },
  uTime: { value: 0 },
  uBase: { value: new THREE.Color() }, uBaseType: { value: new THREE.Color() }, uBaseNum: { value: 0 },
  uCol: { value: colU() }, uType: { value: colU() },
  uCen: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] },
  uRad: { value: [0, 0, 0] }, uNumI: { value: [0, 0, 0] },
  uHeat: { value: 0.5 }, uHot: { value: new THREE.Vector2(0.5, 0.55) },
  uNum: { value: numTex }, uNumPos: { value: new THREE.Vector2(0.5, 0.54) }, uNumSize: { value: 0.8 }, uNumA: { value: 0 },
  uDarkCol: { value: new THREE.Color() }, uDark: { value: 0 },
  uInkCol: { value: new THREE.Color(INK) }, uInk: { value: 0 },
  uGlowCol: { value: new THREE.Color('#6b5a7a') }, uGlowPos: { value: new THREE.Vector2(0.7, 0.5) }, uGlow: { value: 0 },
  uSlotCol: { value: colU() }, uSlotPos: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] }, uSlotA: { value: [0, 0, 0] }, uSlotR: { value: 0.2 },
};
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: U,
  depthWrite: false, depthTest: false,
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform vec2 uRes; uniform float uTime;
    uniform vec3 uBase; uniform vec3 uBaseType; uniform float uBaseNum;
    uniform vec3 uCol[3]; uniform vec3 uType[3]; uniform vec2 uCen[3]; uniform float uRad[3]; uniform float uNumI[3];
    uniform float uHeat; uniform vec2 uHot;
    uniform sampler2D uNum; uniform vec2 uNumPos; uniform float uNumSize; uniform float uNumA;
    uniform vec3 uDarkCol; uniform float uDark; uniform vec3 uInkCol; uniform float uInk;
    uniform vec3 uGlowCol; uniform vec2 uGlowPos; uniform float uGlow;
    uniform vec3 uSlotCol[3]; uniform vec2 uSlotPos[3]; uniform float uSlotA[3]; uniform float uSlotR;
    vec3 hash3(vec2 p){ vec3 q = vec3(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3)), dot(p,vec2(419.2,371.9))); return fract(sin(q)*43758.5453); }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
      float a = hash3(i).x, b = hash3(i+vec2(1,0)).x, c = hash3(i+vec2(0,1)).x, d = hash3(i+vec2(1,1)).x;
      return mix(mix(a,b,u.x), mix(c,d,u.x), u.y)*2.0-1.0;
    }
    void main(){
      float asp = uRes.x/uRes.y;
      vec2 p = vec2(vUv.x*asp, vUv.y);
      float t = uTime;
      // heat haze: rising shimmer, stronger for hotter sauces
      float hz = 0.0015 + 0.0055*uHeat;
      vec2 q = p + hz*vec2(noise(p*vec2(7.0,4.0)+vec2(0.0,-t*1.3)), noise(p*vec2(5.0,3.0)+vec2(3.1,-t*1.1)));

      vec3 col = uBase; vec3 ty = uBaseType; float ni = uBaseNum;
      for (int i = 0; i < 3; i++) {
        if (uRad[i] <= 0.0) continue;
        float d = length(q - vec2(uCen[i].x*asp, uCen[i].y));
        float wob = (noise(q*5.0 + t*0.4)*0.022 + noise(q*13.0 - t*0.3)*0.008) * clamp(uRad[i]*5.0, 0.0, 1.0);
        float m = 1.0 - smoothstep(uRad[i] - 0.0015, uRad[i] + 0.0015, d + wob);
        col = mix(col, uCol[i], m); ty = mix(ty, uType[i], m); ni = m > 0.5 ? uNumI[i] : ni;
      }
      // isotherms around the heat
      vec2 hc = vec2(uHot.x*asp, uHot.y);
      float r = length((q - hc)*vec2(1.0, 1.15));
      float T = exp(-r*r*1.6) + 0.05*noise(q*1.7 + t*0.06);
      float k = T*10.0 - t*(0.12 + 0.35*uHeat);
      float g = abs(fract(k) - 0.5);
      float fw = fwidth(k);
      float line = 1.0 - smoothstep(fw*0.5, fw*1.6, 0.5 - g);
      float ringA = smoothstep(1.25, 0.15, r) * 0.16;
      col = mix(col, ty, line*ringA);
      // the heat number, in outline
      vec2 nuv = (q - vec2(uNumPos.x*asp, uNumPos.y)) / uNumSize + 0.5;
      if (nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) {
        float a = texture2D(uNum, vec2((nuv.x + ni)/5.0, nuv.y)).a;
        col = mix(col, ty, a*uNumA);
      }
      col = mix(col, uDarkCol, uDark);
      col = mix(col, uInkCol, uInk);
      // the flight glow
      vec2 gp = vec2(uGlowPos.x*asp, uGlowPos.y);
      float gd = length((q - gp)*vec2(1.0, 1.25));
      col = mix(col, uGlowCol, uGlow*exp(-gd*gd*7.0));
      for (int i = 0; i < 3; i++) {
        vec2 sp = vec2(uSlotPos[i].x*asp, uSlotPos[i].y);
        float sd = length((q - sp)*vec2(1.0, 0.7)) / uSlotR;
        col = mix(col, uSlotCol[i], uSlotA[i]*exp(-sd*sd*1.4)*0.62);
      }
      col += (hash3(gl_FragCoord.xy + fract(t)).x - 0.5)/255.0;
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
}));
bg.frustumCulled = false;
bg.renderOrder = -10;
scene.add(bg);

function drawNumbers() {
  const x = numCanvas.getContext('2d')!;
  x.clearRect(0, 0, numCanvas.width, numCanvas.height);
  x.strokeStyle = '#fff';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 5; i++) {
    const cx = i * NUMC + NUMC / 2, s = NUMC / 1024;
    let px = 760 * s;
    x.font = `900 ${px}px HeatWide`;
    while (x.measureText(`${i + 1}`).width > 700 * s) { px -= 10; x.font = `900 ${px}px HeatWide`; }
    x.lineWidth = 4.5 * s;
    const w = x.measureText(`${i + 1}`).width;
    x.strokeText(`${i + 1}`, cx - 70 * s, NUMC / 2 + 40 * s);
    x.beginPath(); x.arc(cx - 70 * s + w / 2 + 92 * s, NUMC / 2 - 205 * s, 70 * s, 0, Math.PI * 2); x.stroke();
  }
  numTex.needsUpdate = true;
}

// ---------------------------------------------------------------- bottles
const sh = makeShared(lite);
const aniso = renderer.capabilities.getMaxAnisotropy();
const kits: Kit[] = SAUCES.map((s) => makeKit(s, Math.min(8, aniso)));
const RING = 10;
const ring: Bottle[] = [];
for (let i = 0; i < RING; i++) {
  const b = makeBottle(kits[i % 5], sh);
  scene.add(b.root);
  ring.push(b);
}
// the flight box takes bottles from a pool: three per sauce, plus one to fly to the cart
const pool: Bottle[][] = kits.map((k) => [0, 1, 2, 3, 4].map(() => {
  const b = makeBottle(k, sh);
  b.root.visible = false;
  b.shadow.visible = false;
  return b;
}));
const takeFromPool = (s: number) => {
  const b = pool[s].find((p) => !p.root.userData.busy);
  if (b) { b.root.userData.busy = true; b.root.visible = true; b.body.scale.set(1, 1, 1); b.body.rotation.set(0, 0, 0); }
  return b ?? null;
};
const giveBack = (b: Bottle) => {
  b.root.userData.busy = false;
  b.root.visible = false;
  b.root.parent?.remove(b.root);
};

// the shadow colour follows the ground
const shadowCol = new THREE.Color();
const setShadowColour = (c: THREE.Color) => {
  for (const b of ring) (b.shadow.material as THREE.MeshBasicMaterial).color.copy(c);
};

// ---------------------------------------------------------------- floating ingredients
const loader = new THREE.TextureLoader();
type Bit = { mesh: THREE.Mesh; sauce: number; slot: number; aspect: number };
const bitTex = new Map<string, THREE.Texture | null>();
const loadBit = (name: string) => new Promise<THREE.Texture | null>((res) => {
  if (bitTex.has(name)) return res(bitTex.get(name)!);
  loader.load(`${base}heat/${name}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; bitTex.set(name, t); res(t); }, undefined, () => { bitTex.set(name, null); res(null); });
});
// screen spots on the shelf, in fractions of the screen, plus depth and size (fraction of VH)
const SPOTS = [
  { x: 0.1, y: 0.19, z: -1.2, s: 0.17, r: -0.45, flip: false, b: 0 },
  { x: 0.91, y: 0.17, z: -1.8, s: 0.15, r: 0.55, flip: true, b: 1 },
  { x: 0.31, y: 0.1, z: -4.5, s: 0.09, r: 1.1, flip: true, b: 1 },
];
const shelfBits: Bit[] = [];
const burstBits: Bit[] = [];
const BURST = lite ? 6 : 10;
const bitGeo = new THREE.PlaneGeometry(1, 1);
const bitShow = SAUCES.map(() => 0);
const makeBitMesh = () => {
  const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 }));
  m.visible = false;
  m.renderOrder = 5;
  scene.add(m);
  return m;
};
SAUCES.forEach((s, si) => {
  SPOTS.forEach((_, k) => shelfBits.push({ mesh: makeBitMesh(), sauce: si, slot: k, aspect: 1 }));
  for (let k = 0; k < BURST; k++) burstBits.push({ mesh: makeBitMesh(), sauce: si, slot: k, aspect: 1 });
  Promise.all(s.bits.map(loadBit)).then((ts) => {
    for (const b of [...shelfBits, ...burstBits]) {
      if (b.sauce !== si) continue;
      const which = burstBits.includes(b) ? b.slot % 2 : SPOTS[b.slot].b;
      const t = ts[which] ?? ts[0] ?? ts[1];
      if (!t) continue;
      const m = b.mesh.material as THREE.MeshBasicMaterial;
      m.map = t; m.needsUpdate = true;
      const img = t.image as { width: number; height: number };
      b.aspect = img.width / img.height;
      b.mesh.userData.ready = true;
    }
  });
});

// ---------------------------------------------------------------- the flight box
const crate = new THREE.Group();
const crateBody = new THREE.Group();
crate.add(crateBody);
scene.add(crate);
const CW = 2.5, CD = 0.92, CH = 0.42, SLOT_X = [-0.78, 0, 0.78];
const frontCanvas = document.createElement('canvas');
frontCanvas.width = 2048; frontCanvas.height = Math.round(2048 * CH / CW);
const frontTex = new THREE.CanvasTexture(frontCanvas);
frontTex.colorSpace = THREE.SRGBColorSpace;
frontTex.anisotropy = 8;
const CREAM = '#f4ecdf';
function drawFront(heats: (number | null)[]) {
  const x = frontCanvas.getContext('2d')!, w = frontCanvas.width, h = frontCanvas.height;
  x.fillStyle = CREAM; x.fillRect(0, 0, w, h);
  x.fillStyle = INK; x.strokeStyle = INK;
  x.textBaseline = 'alphabetic';
  x.font = '900 150px HeatWide';
  x.textAlign = 'left';
  x.fillText('HEAT', 90, h - 118);
  const ww = x.measureText('HEAT').width;
  x.lineWidth = 16;
  x.beginPath(); x.arc(90 + ww + 36, h - 118 - 96, 24, 0, Math.PI * 2); x.stroke();
  x.font = '400 26px HeatMono';
  x.fillText('THREE BOTTLE FLIGHT  —  3 × 148 ML', 96, h - 56);
  // the three heats, and the sum
  x.textAlign = 'center';
  const total = heats.reduce<number>((a, b) => a + (b ?? 0), 0);
  const cells = [1180, 1340, 1500];
  heats.forEach((v, i) => {
    x.lineWidth = 5;
    x.strokeRect(cells[i] - 66, 56, 132, 132);
    x.font = '900 92px HeatWide';
    if (v) x.fillText(`${v}`, cells[i] - 4, 158);
    else { x.font = '400 24px HeatMono'; x.fillText(`Nº ${i + 1}`, cells[i], 132); }
  });
  x.font = '900 70px HeatWide';
  x.fillText('=', 1640, 150);
  x.font = '900 120px HeatWide';
  x.fillText(total ? `${total}°` : '—', 1830, 166);
  x.font = '400 24px HeatMono';
  x.textAlign = 'left';
  x.fillText(heats.every(Boolean) ? `${flightName(total).toUpperCase()}` : 'PICK THREE', 1114, 236);
  frontTex.needsUpdate = true;
}
{
  const card = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.78, envMapIntensity: 0.15 });
  const inside = new THREE.MeshStandardMaterial({ color: '#2a2230', roughness: 0.9, envMapIntensity: 0.1 });
  const front = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.75, envMapIntensity: 0.15 });
  // top plate with three holes
  const shape = new THREE.Shape();
  const r = 0.06;
  shape.moveTo(-CW / 2 + r, -CD / 2);
  shape.lineTo(CW / 2 - r, -CD / 2); shape.quadraticCurveTo(CW / 2, -CD / 2, CW / 2, -CD / 2 + r);
  shape.lineTo(CW / 2, CD / 2 - r); shape.quadraticCurveTo(CW / 2, CD / 2, CW / 2 - r, CD / 2);
  shape.lineTo(-CW / 2 + r, CD / 2); shape.quadraticCurveTo(-CW / 2, CD / 2, -CW / 2, CD / 2 - r);
  shape.lineTo(-CW / 2, -CD / 2 + r); shape.quadraticCurveTo(-CW / 2, -CD / 2, -CW / 2 + r, -CD / 2);
  for (const sx of SLOT_X) { const hole = new THREE.Path(); hole.absarc(sx, 0, 0.325, 0, Math.PI * 2, true); shape.holes.push(hole); }
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 48 }), card);
  top.rotation.x = -Math.PI / 2;
  top.position.y = CH / 2 - 0.035;
  crateBody.add(top);
  const wall = (w: number, h: number, d: number, x: number, z: number, mats: THREE.Material | THREE.Material[]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    m.position.set(x, -0.0175, z);
    crateBody.add(m);
  };
  const T = 0.03;
  // front wall: the printed face on +z
  wall(CW, CH - 0.035, T, 0, CD / 2 - T / 2, [card, card, card, card, front, inside]);
  wall(CW, CH - 0.035, T, 0, -CD / 2 + T / 2, [card, card, card, card, inside, card]);
  wall(T, CH - 0.035, CD - 2 * T, -CW / 2 + T / 2, 0, [inside, card, card, card, card, card]);
  wall(T, CH - 0.035, CD - 2 * T, CW / 2 - T / 2, 0, [card, inside, card, card, card, card]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(CW, CD), inside);
  floor.rotation.x = -Math.PI / 2; floor.position.y = -CH / 2 + 0.02;
  crateBody.add(floor);
  for (const sx of [-0.39, 0.39]) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.02, CH - 0.1, CD - 2 * T), inside);
    d.position.set(sx, -0.04, 0); crateBody.add(d);
  }
  const shadowMat = new THREE.MeshBasicMaterial({ map: sh.shadow, transparent: true, depthWrite: false, opacity: 0.9, color: '#000' });
  const cs = new THREE.Mesh(new THREE.PlaneGeometry(CW * 1.5, CD * 2.2), shadowMat);
  cs.rotation.x = -Math.PI / 2; cs.position.y = -CH / 2 - 0.005; cs.renderOrder = 1;
  crateBody.add(cs);
}
// where a bottle stands in a slot: its middle sits above the box floor
const SLOT_Y = -CH / 2 + 0.22 + H / 2;
type Slot = { sauce: number | null; b: Bottle | null; t0: number; mode: 'in' | 'rest'; from: THREE.Vector3; fromS: number; auto: boolean };
const slots: Slot[] = [0, 1, 2].map(() => ({ sauce: null, b: null, t0: 0, mode: 'rest', from: new THREE.Vector3(), fromS: 1, auto: false }));
// bottles taken out of the box, rising out of their slot (they no longer belong to it)
const leaving: { b: Bottle; i: number; t0: number }[] = [];
// The close-up bottle on its way down: the slot it is heading for (kept free for it), and whether it
// has landed there. Once landed it is an ordinary pick, and the close-up bottle never shows in the box
// a second time. Only while it is still untouched does scrolling well back up take it out again.
let carrySlot = -1, landed = false;
const emptySlot = (s: Slot) => s.sauce === null;
const clearSlot = (sl: Slot) => { if (sl.b) giveBack(sl.b); Object.assign(sl, { sauce: null, b: null, mode: 'rest', auto: false }); };

// ---------------------------------------------------------------- DOM
const root = document.documentElement;
const nameEl = $('.name');
const noteEl = $('.note');
const flamesEl = $('.flames');
const heroUi = $('.hero-ui');
const pinEl = $('.pin');
const countEl = $('.count');
const cartBtn = $('.cart');
const navLinks = $$<HTMLAnchorElement>('.nav a');
const navBlob = $('.nav-blob');
const says = $$('.say');
const railLis = $$('.rail li');
const railCap = $('.rail-cap');
const picksEl = $('.picks');
const gaugeBar = $('.gauge-bar i');
const gaugeName = $('.gauge-name');
const goBtn = $<HTMLButtonElement>('.go');
const anchorEl = $('.crate-anchor');
const slotX = $('.slot-x');
const metaTheme = $<HTMLMetaElement>('meta[name="theme-color"]');
const FLAME = '<svg viewBox="0 0 16 20"><path d="M8 1c4 4 6 7 6 11a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3 0-5 1-8z"/></svg>';
flamesEl.innerHTML = [0, 1, 2, 3, 4].map(() => `<i>${FLAME}</i>`).join('');

const CAPTIONS = ['Field to kettle,<br>same day', 'Everything is<br>on the back', 'One good shake,<br>then pour'];

// split the statements into rows for the roll
for (const s of says) {
  const h = $('h2', s);
  h.innerHTML = h.innerHTML.split('<br>').map((r) => `<span class="row"><span>${r}</span></span>`).join('');
}

const cards: HTMLButtonElement[] = [];
SAUCES.forEach((s, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<button class="pick" type="button" style="--g:${s.ground}" aria-label="Add ${s.name.join(' ')}"><img alt=""></button>
    <p class="pick-name">${s.name[0]}<br>${s.name[1]}</p><p class="pick-dots"><i></i><i></i><i></i></p>`;
  picksEl.append(li);
  const btn = $<HTMLButtonElement>('button', li);
  btn.addEventListener('click', () => addPick(i, btn));
  cards.push(btn);
});
const xBtns = slots.map((_, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', `Take bottle ${i + 1} out`);
  b.innerHTML = '<svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8"/></svg>';
  b.addEventListener('click', () => removePick(i));
  slotX.append(b);
  return b;
});

// ---------------------------------------------------------------- state
let cur = 2;                       // the sauce at the front (index into SAUCES)
let pos = 2, vel = 0, target = 2;  // the shelf: which ring index is at the front
let cartN = 0;
const pointer = { x: 0, y: 0, sx: 0, sy: 0, px: -1, py: -1, inside: false };
let hovered = -1;
const hoverAmt = new Array(RING).fill(0);
let arrival = 0;                   // 0..1 time since the page opened, for the entrance
let started = -1;
let wiggle = 0, wiggleT = -10;     // a shiver when a sauce arrives at the front, stronger when hotter

type Flood = { col: THREE.Color; type: THREE.Color; cen: THREE.Vector2; rad: number; max: number; t0: number; num: number; themed: boolean; sauce: number };
const floods: Flood[] = [];
const toLin = (hex: string) => new THREE.Color(hex);

function startFlood(si: number, uvx: number, uvy: number, now: number) {
  const s = SAUCES[si];
  if (floods.length === 3) {
    const f = floods.shift()!;
    U.uBase.value.copy(f.col); U.uBaseType.value.copy(f.type); U.uBaseNum.value = f.num;
  }
  const a = aspect;
  const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([cx, cy]) => Math.hypot((cx - uvx) * a, cy - uvy));
  floods.push({ col: toLin(s.ground), type: toLin(s.type), cen: new THREE.Vector2(uvx, uvy), rad: 0, max: Math.max(...corners) + 0.05, t0: now, num: si, themed: false, sauce: si });
}

let themeKey = '';
let themeSauce = 2;
function applyTheme(kind: 'sauce' | 'dark' | 'ink', si: number) {
  const s = SAUCES[si];
  const k = `${kind}-${si}`;
  if (k === themeKey) return;
  themeKey = k;
  const dl = lum(s.dark), cr = (h: string) => { const l = lum(h); return (Math.max(l, dl) + 0.05) / (Math.min(l, dl) + 0.05); };
  const light = [s.paper, s.ink, s.ground, '#f6efe6'].sort((a, b) => cr(b) - cr(a))[0];
  const type = kind === 'ink' ? '#f6efe6' : kind === 'dark' ? light : s.type;
  const ground = kind === 'ink' ? INK : kind === 'dark' ? s.dark : s.ground;
  root.style.setProperty('--type', type);
  root.style.setProperty('--ground', ground);
  metaTheme.content = ground;
}

// the name: letters roll up out of their line, the new ones roll in from below
let nameWord: HTMLElement | null = null;
function setName(si: number, dir: number, first = false) {
  const s = SAUCES[si];
  const word = document.createElement('span');
  word.className = 'word';
  word.innerHTML = s.name.map((l) => `<span class="line">${[...l.toUpperCase()].map((c) => c === ' ' ? '<span class="ch sp"> </span>' : `<span class="ch">${c}</span>`).join('')}</span>`).join('');
  nameEl.setAttribute('aria-label', s.name.join(' '));
  const old = nameWord;
  nameEl.append(word);
  nameWord = word;
  // long names shrink to fit beside the buy column (measured once per name, before the roll)
  const room = innerWidth > 760 ? $('.buy').getBoundingClientRect().left - nameEl.getBoundingClientRect().left - 28 : nameEl.clientWidth;
  const widest = Math.max(...Array.from(word.querySelectorAll<HTMLElement>('.line'), (l) => l.scrollWidth));
  if (widest > room) word.style.fontSize = `${(room / widest).toFixed(3)}em`;
  const ins = $$('.ch', word);
  const d = dir >= 0 ? 1 : -1;
  ins.forEach((c, i) => c.animate([{ transform: `translateY(${110 * d}%)` }, { transform: 'translateY(0)' }], { duration: first ? 1100 : 720, delay: (first ? 260 : 230) + i * 20, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' }));
  if (old) {
    const outs = $$('.ch', old);
    outs.forEach((c, i) => c.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-110 * d}%)` }], { duration: 300, delay: i * 8, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }));
    setTimeout(() => old.remove(), 300 + outs.length * 8 + 40);
  }
  noteEl.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 200, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  noteEl.textContent = s.note;
  $$('i', flamesEl).forEach((f, i) => f.classList.toggle('off', i >= s.heat));
}

// ---------------------------------------------------------------- picking on the shelf
const tmpV = new THREE.Vector3();
function toScreen(v: THREE.Vector3) {
  tmpV.copy(v).project(camera);
  return { x: (tmpV.x + 1) / 2 * W, y: (1 - tmpV.y) / 2 * HPX };
}
const worldAt = (px: number, py: number) => new THREE.Vector3((px / W - 0.5) * VW, (0.5 - py / HPX) * VH, 0);

function select(ringIndex: number, now: number) {
  const si = ((ringIndex % RING) + RING) % RING % 5;
  if (si === cur) return;
  const dir = Math.sign(wrapK(ringIndex - pos, RING)) || 1;
  cur = si;
  const b = ring[((ringIndex % RING) + RING) % RING];
  const sp = toScreen(b.root.position);
  startFlood(si, sp.x / W, 1 - sp.y / HPX, now);
  setName(si, dir);
  wiggleT = now + 0.55;
}

function goTo(ringTarget: number, now: number) {
  target = ringTarget;
  select(Math.round(ringTarget), now);
}

// ---------------------------------------------------------------- layout
let insideTop = 0, insideLen = 1, flightTop = 0;
const lenis = new Lenis({ lerp: calm ? 1 : 0.1, smoothWheel: !calm });
function layout() {
  W = innerWidth; HPX = innerHeight;
  aspect = W / HPX;
  VW = VH * aspect;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(W, HPX, false);
  const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
  U.uRes.value.copy(sz);
  const ins = $('#inside'), fl = $('#flight');
  insideTop = ins.offsetTop;
  insideLen = ins.offsetHeight - HPX;
  flightTop = fl.offsetTop;
  placeNavBlob(true);
}
addEventListener('resize', layout);

// how big the shelf may be on this screen
const fit = () => clamp(aspect / 1.6, 0.42, 1);
const portrait = () => aspect < 0.9;

function arcPose(k: number) {
  const f = fit(), P = portrait();
  const sp = P ? 1.3 : 1.32 * f;
  return {
    x: k * sp,
    y: (P ? 0.5 : 0.36) - 0.07 * k * k,
    z: -0.22 * k * k * (P ? 0.6 : 1),
    rz: -k * 0.085,
    ry: k * 0.3,
    s: (0.88 + 0.2 * Math.exp(-k * k * 1.6)) * (P ? 0.86 : 1),
    vis: clamp((P ? 2.2 : 3.6) - Math.abs(k)),
  };
}

// ---------------------------------------------------------------- input
const dragState = { on: false, moved: false, x0: 0, pos0: 0, lastX: 0, lastT: 0, v: 0, id: -1 };
const heroActive = () => lenis.scroll < HPX * 0.25;
const spacingPx = () => W * (portrait() ? 0.42 : 0.13);

function hitTest(px: number, py: number) {
  let best = -1, bestZ = -Infinity;
  ring.forEach((b, i) => {
    if (!b.root.visible || b.root.userData.vis < 0.5) return;
    const c = toScreen(b.root.position);
    const scale = b.root.scale.y * CAM_Z / (CAM_Z - b.root.position.z);
    const hh = (H * scale / VH) * HPX, hw = hh * 0.32;
    if (Math.abs(px - c.x) < hw && Math.abs(py - c.y) < hh / 2 && b.root.position.z > bestZ) { best = i; bestZ = b.root.position.z; }
  });
  return best;
}

addEventListener('pointermove', (e) => {
  pointer.x = e.clientX / W * 2 - 1;
  pointer.y = e.clientY / HPX * 2 - 1;
  pointer.px = e.clientX; pointer.py = e.clientY;
  pointer.inside = true;
  if (dragState.on && e.pointerId === dragState.id) {
    const dx = e.clientX - dragState.x0;
    if (Math.abs(dx) > 6) dragState.moved = true;
    if (dragState.moved) {
      const now = performance.now() / 1000;
      const dt = Math.max(1e-3, now - dragState.lastT);
      dragState.v = mix(dragState.v, -(e.clientX - dragState.lastX) / spacingPx() / dt, 0.3);
      dragState.lastX = e.clientX; dragState.lastT = now;
      target = dragState.pos0 - dx / spacingPx();
      pos = target; vel = 0;
      select(Math.round(target), now);
    }
  }
});
document.addEventListener('pointerleave', () => { pointer.inside = false; });
canvas.addEventListener('pointerdown', (e) => {
  if (!heroActive()) return;
  dragState.on = true; dragState.moved = false; dragState.x0 = e.clientX; dragState.pos0 = pos;
  dragState.lastX = e.clientX; dragState.lastT = performance.now() / 1000; dragState.v = 0; dragState.id = e.pointerId;
});
addEventListener('pointerup', (e) => {
  if (!dragState.on || e.pointerId !== dragState.id) return;
  dragState.on = false;
  const now = performance.now() / 1000;
  if (dragState.moved) { goTo(Math.round(pos + clamp(dragState.v * 0.18, -2, 2)), now); return; }
  const hit = hitTest(e.clientX, e.clientY);
  if (hit < 0) return;
  const k = Math.round(wrapK(hit - pos, RING));
  if (k === 0) lenis.scrollTo('#inside', { duration: 1.6 });
  else goTo(Math.round(pos) + k, now);
});
let wheelAcc = 0, wheelCool = 0;
addEventListener('wheel', (e) => {
  if (!heroActive() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  const now = performance.now() / 1000;
  wheelAcc += e.deltaX;
  if (Math.abs(wheelAcc) > 70 && now > wheelCool) { goTo(Math.round(target) + Math.sign(wheelAcc), now); wheelAcc = 0; wheelCool = now + 0.32; }
}, { passive: true });
addEventListener('keydown', (e) => {
  if (!heroActive()) return;
  const now = performance.now() / 1000;
  if (e.key === 'ArrowRight') goTo(Math.round(target) + 1, now);
  if (e.key === 'ArrowLeft') goTo(Math.round(target) - 1, now);
});
$('.next').addEventListener('click', () => goTo(Math.round(target) + 1, performance.now() / 1000));
$('.prev').addEventListener('click', () => goTo(Math.round(target) - 1, performance.now() / 1000));
for (const a of navLinks) a.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(a.getAttribute('href')!, { duration: 1.8 }); });
$('.mark').addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(0, { duration: 1.8 }); });

// ---------------------------------------------------------------- cart
type Fly = { b: Bottle | null; obj: THREE.Object3D; t0: number; dur: number; from: THREE.Vector3; fromS: number; fromQ: THREE.Quaternion; done: () => void; spin: number };
const flies: Fly[] = [];
function cartWorld() {
  const r = cartBtn.getBoundingClientRect();
  return worldAt(r.right - 22, r.top + r.height / 2);
}
function bumpCart(n: number) {
  cartN += n;
  countEl.dataset.n = `${cartN}`;
  countEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
countEl.dataset.n = '0';
$('.add').addEventListener('click', () => {
  const b = takeFromPool(cur);
  const front = ring.find((_, i) => i % 5 === cur && Math.abs(wrapK(i - pos, RING)) < 0.5);
  if (!b || !front) { bumpCart(1); return; }
  scene.add(b.root);
  b.root.position.copy(front.root.position);
  b.root.scale.copy(front.root.scale);
  b.root.quaternion.copy(front.body.getWorldQuaternion(new THREE.Quaternion()));
  b.body.rotation.set(0, 0, 0);
  flies.push({ b, obj: b.root, t0: performance.now() / 1000, dur: 0.85, from: b.root.position.clone(), fromS: b.root.scale.x, fromQ: b.root.quaternion.clone(), spin: 1, done: () => { giveBack(b); bumpCart(1); } });
});

// ---------------------------------------------------------------- flight picks
function refreshFlight() {
  const heats = slots.map((s) => (s.sauce === null ? null : SAUCES[s.sauce].heat));
  const n = heats.filter(Boolean).length;
  const total = heats.reduce<number>((a, b) => a + (b ?? 0), 0);
  drawFront(heats);
  gaugeBar.style.transform = `scaleX(${total / 15})`;
  gaugeName.textContent = n === 0 ? 'Pick three' : n < 3 ? `${total}° so far` : `${flightName(total)} · ${total}°`;
  goBtn.disabled = n < 3;
  goBtn.innerHTML = n < 3 ? `Pick ${3 - n} more <span class="sep"></span> $${FLIGHT_PRICE}` : `Add flight <span class="sep"></span> $${FLIGHT_PRICE}`;
  SAUCES.forEach((_, i) => {
    const c = slots.filter((s) => s.sauce === i).length;
    $$('.pick-dots i', cards[i].parentElement!).forEach((d, k) => d.classList.toggle('on', k < c));
  });
}
function addPick(si: number, from: HTMLElement) {
  const reserved = landed ? -1 : carrySlot;
  const free = slots.findIndex((s, i) => emptySlot(s) && i !== reserved);
  if (free < 0 || crateBusy) {
    from.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 });
    return;
  }
  for (const s of slots) s.auto = false;
  const b = takeFromPool(si);
  if (!b) return;
  const slot = slots[free];
  const r = from.getBoundingClientRect();
  const p = worldAt(r.left + r.width / 2, r.top + r.height * 0.5);
  crate.add(b.root);
  slot.from.copy(crate.worldToLocal(p));
  slot.fromS = (r.height * 0.9 / HPX * VH) / H / crate.scale.x;
  slot.sauce = si; slot.b = b; slot.t0 = performance.now() / 1000; slot.mode = 'in';
  refreshFlight();
}
function removePick(i: number) {
  const s = slots[i];
  if (s.sauce === null || !s.b || crateBusy) return;
  for (const x of slots) x.auto = false;
  leaving.push({ b: s.b, i, t0: performance.now() / 1000 });
  Object.assign(s, { sauce: null, b: null, mode: 'rest' });
  refreshFlight();
}
let crateBusy = false, crateFly = -1, cratePop = -1;
goBtn.addEventListener('click', () => {
  if (slots.some((s) => s.sauce === null) || crateBusy) return;
  crateBusy = true;
  crateFly = performance.now() / 1000;
});

// ---------------------------------------------------------------- thumbnails for the cards
async function makeThumbs() {
  const tw = 220, th = 440;
  const rt = new THREE.WebGLRenderTarget(tw * 2, th * 2, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const ts = new THREE.Scene();
  ts.environment = scene.environment;
  ts.add(new THREE.AmbientLight(0xffffff, 1.15));
  const k2 = key.clone(); ts.add(k2);
  const r2 = rim.clone(); ts.add(r2);
  const cam = new THREE.PerspectiveCamera(22, tw / th, 0.1, 50);
  cam.position.set(0, 0.1, 7);
  const px = new Uint8Array(tw * 2 * th * 2 * 4);
  const c2 = document.createElement('canvas');
  c2.width = tw * 2; c2.height = th * 2;
  const x2 = c2.getContext('2d')!;
  for (let i = 0; i < SAUCES.length; i++) {
    const b = makeBottle(kits[i], sh);
    b.shadow.visible = false;
    b.body.rotation.set(0.04, -0.25, -0.06);
    ts.add(b.root);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(ts, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, tw * 2, th * 2, px);
    const img = x2.createImageData(tw * 2, th * 2);
    for (let y = 0; y < th * 2; y++) img.data.set(px.subarray((th * 2 - 1 - y) * tw * 2 * 4, (th * 2 - y) * tw * 2 * 4), y * tw * 2 * 4);
    x2.putImageData(img, 0, 0);
    $<HTMLImageElement>('img', cards[i]).src = c2.toDataURL('image/png');
    ts.remove(b.root);
  }
  renderer.setRenderTarget(null);
  rt.dispose();
}

// ---------------------------------------------------------------- frame
const clock = new THREE.Clock();
let navI = -1;
function placeNavBlob(instant = false) {
  const a = navLinks[Math.max(0, navI)];
  if (!a) return;
  navBlob.style.transition = instant ? 'none' : 'transform .6s cubic-bezier(.2,.8,.2,1), width .6s cubic-bezier(.2,.8,.2,1)';
  navBlob.style.width = `${a.offsetWidth}px`;
  navBlob.style.transform = `translateX(${a.offsetLeft}px)`;
}
let sayI = -1;
function setSay(i: number) {
  if (i === sayI) return;
  const prev = sayI;
  sayI = i;
  says.forEach((s, k) => {
    const rows = $$('.row > span', s), p = $('p', s);
    if (k === i) {
      s.style.visibility = 'visible';
      rows.forEach((r, j) => r.animate([{ transform: 'translateY(105%)' }, { transform: 'translateY(0)' }], { duration: 800, delay: 120 + j * 70, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'both' }));
      p.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 320, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
    } else if (k === prev) {
      rows.forEach((r, j) => r.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-105%)' }], { duration: 420, delay: j * 40, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'both' }));
      p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'both' });
    } else if (prev === -1) {
      rows.forEach((r) => r.animate([{ transform: 'translateY(105%)' }], { duration: 0, fill: 'forwards' }));
      p.animate([{ opacity: 0 }], { duration: 0, fill: 'forwards' });
    }
  });
  railLis.forEach((l, k) => l.classList.toggle('on', k === i));
  railCap.innerHTML = CAPTIONS[i];
}

const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), eul = new THREE.Euler();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const carriedTo = new THREE.Vector3();

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  const now = performance.now() / 1000;
  const t = clock.elapsedTime;
  if (started < 0) started = now;
  arrival = calm ? 1 : clamp((now - started) / 1.9);
  U.uTime.value = t;
  const sy = lenis.scroll;

  // ---- scroll phases
  const tA = ease(span(sy, 0, HPX));                                    // shelf -> close-up
  const k = clamp((sy - insideTop) / Math.max(1, insideLen)) * 3;     // close-up steps 0..3
  const tTurn = ease(span(k, 0.7, 1.3));
  const tShake = span(k, 1.7, 2.45);
  const tOut = span(sy, flightTop - HPX, flightTop - HPX * 0.06);     // close-up -> flight box
  const ink = smooth(span(sy, flightTop - HPX * 0.9, flightTop - HPX * 0.35));
  setSay(k < 1 ? 0 : k < 2 ? 1 : 2);
  const nI = sy < HPX * 0.6 ? 0 : sy < flightTop - HPX * 0.5 ? 1 : 2;
  if (nI !== navI) { navI = nI; navLinks.forEach((a, i) => a.classList.toggle('on', i === nI)); placeNavBlob(); }

  // ---- pointer, smoothed
  pointer.sx = mix(pointer.sx, pointer.inside ? pointer.x : 0, 1 - Math.exp(-dt * 4));
  pointer.sy = mix(pointer.sy, pointer.inside ? pointer.y : 0, 1 - Math.exp(-dt * 4));

  // ---- the shelf spring
  if (!dragState.on) {
    const kS = 70, dS = 2 * Math.sqrt(kS) * 0.92;
    vel += ((target - pos) * kS - vel * dS) * dt;
    pos += vel * dt;
  }
  // hover (only on the shelf, only on a bottle that is not at the front)
  const hit = heroActive() && pointer.inside && !dragState.on ? hitTest(pointer.px, pointer.py) : -1;
  if (hit !== hovered) { hovered = hit; canvas.style.cursor = hit >= 0 ? 'pointer' : ''; }

  // ---- floods
  for (const f of floods) {
    const p = clamp((now - f.t0) / 1.05);
    f.rad = f.max * (1 - (1 - p) ** 2.4);
    if (!f.themed && p > 0.28) { f.themed = true; themeSauce = f.sauce; }
  }
  while (floods.length && floods[0].rad >= floods[0].max - 1e-4) {
    const f = floods.shift()!;
    U.uBase.value.copy(f.col); U.uBaseType.value.copy(f.type); U.uBaseNum.value = f.num;
  }
  for (let i = 0; i < 3; i++) {
    const f = floods[i];
    U.uRad.value[i] = f ? Math.max(1e-4, f.rad) : 0;
    if (f) { U.uCol.value[i].copy(f.col); U.uType.value[i].copy(f.type); U.uCen.value[i].copy(f.cen); U.uNumI.value[i] = f.num; }
  }
  const s = SAUCES[cur];
  U.uHeat.value = mix(U.uHeat.value, (s.heat - 1) / 4, 1 - Math.exp(-dt * 2));
  U.uDarkCol.value.lerp(toLin(s.dark), 1 - Math.exp(-dt * 6));
  U.uNumA.value = 0.42 * smooth(arrival * 1.6 - 0.3) * (1 - smooth(tShake * 2)) * (1 - ink);
  U.uNumSize.value = portrait() ? 0.62 : 0.86;
  U.uNumPos.value.set(0.5, portrait() ? 0.62 : 0.53);
  shadowCol.copy(U.uBase.value).multiplyScalar(0.35);
  setShadowColour(shadowCol);

  // ---- the box
  const ar2 = anchorEl.getBoundingClientRect();
  const cc = worldAt(ar2.left + ar2.width / 2, ar2.top + ar2.height * 0.8);
  const cScale = Math.min((ar2.height / HPX * VH) / 2.45, (ar2.width / W * VW) / 2.9);
  crate.position.copy(cc);
  crate.scale.setScalar(cScale);
  crate.rotation.set(0.42, portrait() ? -0.15 : -0.32, 0.02);
  crate.visible = ar2.top < HPX * 1.4 && ar2.bottom > -HPX * 0.4;
  if (crateFly > 0) {
    const p = clamp((now - crateFly) / 0.95);
    const cw = cartWorld();
    const e = ease(p);
    crate.position.lerp(cw, e);
    crate.position.y += Math.sin(p * Math.PI) * 0.8;
    crate.scale.multiplyScalar(1 - 0.96 * e);
    crate.rotation.z += e * 0.6;
    if (p >= 1) {
      crateFly = -1;
      for (const sl of slots) clearSlot(sl);
      bumpCart(3);
      refreshFlight();
      cratePop = now;
    }
  }
  if (cratePop > 0) {
    const p = clamp((now - cratePop) / 0.6);
    crate.scale.multiplyScalar(outBack(p, 2));
    if (p >= 1) { cratePop = -1; crateBusy = false; }
  }
  crate.updateMatrixWorld();

  // ---- the close-up bottle and the box
  let autoSlot = landed && carrySlot >= 0 && slots[carrySlot].auto ? carrySlot : -1;
  if (autoSlot >= 0 && tOut < 0.5) { clearSlot(slots[autoSlot]); landed = false; autoSlot = -1; refreshFlight(); }
  if (tOut <= 0.001) { carrySlot = -1; landed = false; }
  else if (!landed && (carrySlot < 0 || !emptySlot(slots[carrySlot]))) carrySlot = slots.findIndex(emptySlot);
  if (!landed && carrySlot >= 0 && tOut >= 0.999 && !crateBusy) {
    const b = takeFromPool(cur);
    if (b) {
      crate.add(b.root);
      Object.assign(slots[carrySlot], { sauce: cur, b, mode: 'rest', auto: true, t0: now });
      landed = true; autoSlot = carrySlot;
      refreshFlight();
    }
  }
  // where it flies: its slot while it is (or is about to be) the untouched pick there, else away below
  const carryTarget = !landed || autoSlot >= 0 ? carrySlot : -1;
  // drawn as the flying bottle, or as the bottle in the slot, never both
  const carryHidden = landed && tOut >= 0.999;
  const slotHidden = autoSlot >= 0 && tOut < 0.999 ? autoSlot : -1;

  // ---- the shelf
  const scrollW = sy / HPX * VH;
  const fk = fit();
  if (now > wiggleT && wiggleT > 0) { wiggle = 1; wiggleT = -10; }
  wiggle = Math.max(0, wiggle - dt * 1.6);
  ring.forEach((b, i) => {
    const kk = wrapK(i - pos, RING);
    const P = arcPose(kk);
    const front = i % 5 === cur && Math.abs(kk) < 0.5;
    hoverAmt[i] = mix(hoverAmt[i], i === hovered && !front ? 1 : 0, 1 - Math.exp(-dt * 10));
    const h = hoverAmt[i];
    // entrance: rise from below, centre first
    const delay = Math.abs(kk) * 0.07;
    const ar = calm ? 1 : outCubic((now - started - 0.15 - delay) / 1.5);
    const bob = Math.sin(t * 1.1 + i * 1.7) * 0.03;
    let x = P.x, y = P.y + bob + h * 0.22 - (1 - ar) * 3.2 + scrollW * 0.55, z = P.z + h * 0.4;
    let rx = 0, ry = mix(P.ry, 0, h) + (1 - ar) * 1.2, rz = mix(P.rz, 0, h * 0.7);
    let sc = P.s * (1 + h * 0.05);
    let vis = P.vis * clamp(ar * 3);
    if (front) {
      // the front bottle turns to the hand, then becomes the close-up
      ry += pointer.sx * 0.55 * (1 - tA) * (1 - tTurn);
      rx += pointer.sy * 0.08 * (1 - tA);
      const wig = Math.sin(t * 38) * wiggle * wiggle * (0.02 + 0.03 * s.heat);
      rz += wig;
      const holdX = portrait() ? 0 : 0.15 * fk, holdS = (portrait() ? 1.2 : 1.6) * (0.75 + 0.25 * fk);
      x = mix(x, holdX, tA); y = mix(P.y + bob - (1 - ar) * 3.2, portrait() ? 0.35 : -0.05, tA) + bob * tA * 0.6;
      z = mix(z, 0, tA);
      sc = mix(sc, holdS, tA);
      rz = mix(rz, -0.2, tA);
      // turn to the back, then back to the front while it shakes
      ry += tTurn * Math.PI + ease(tShake) * Math.PI;
      const shakeAmp = Math.sin(tShake * Math.PI) * 0.38;
      y += Math.sin(tShake * Math.PI * 7) * shakeAmp;
      rz += Math.sin(tShake * Math.PI * 7 + 0.6) * shakeAmp * 0.25;
      // and then down into the box
      if (tOut > 0) {
        if (carryTarget >= 0) carriedTo.set(SLOT_X[carryTarget], SLOT_Y, 0).applyMatrix4(crate.matrixWorld);
        else carriedTo.set(x, -VH, 0);
        const e = ease(tOut);
        const drop = outBack(span(tOut, 0.1, 1), 0.6);
        x = mix(x, carriedTo.x, e);
        y = mix(y, carriedTo.y, drop) + Math.sin(e * Math.PI) * 0.9;
        z = mix(z, carriedTo.z, e);
        sc = mix(sc, crate.scale.x, e);
        rz = mix(rz, 0, e) - e * Math.PI * 2;
        eul.set(rx, ry, rz);
        qA.setFromEuler(eul);
        crate.getWorldQuaternion(qB);
        qA.slerp(qB, smooth(span(tOut, 0.55, 1)));
      }
      vis = Math.max(vis, tA > 0 ? 1 : vis);
      b.shadow.visible = tA < 0.98;
    } else {
      // the rest fall away as the close-up begins
      const fall = tA * tA;
      y -= fall * 5.5 + Math.abs(kk) * fall * 0.6;
      x += Math.sign(kk) * fall * 1.2;
      rz += Math.sign(kk) * fall * 0.9;
      vis *= 1 - smooth(tA * 1.4);
      b.shadow.visible = true;
    }
    b.root.userData.vis = vis;
    b.root.visible = vis > 0.01 && !(front && carryHidden);
    b.root.position.set(x, y, z);
    b.root.scale.setScalar(sc * (front ? 1 : 0.4 + 0.6 * vis) * (portrait() ? 1 : 1));
    if (front && tOut > 0) { b.root.quaternion.copy(qA); b.body.rotation.set(0, 0, 0); }
    else { b.root.rotation.set(0, 0, 0); b.body.rotation.set(rx, ry, rz); }
    (b.shadow.material as THREE.MeshBasicMaterial).opacity = 0.5 * vis * (1 - tA);
    b.shadow.position.y = -1.3 - bob / Math.max(0.01, sc);
  });

  // ---- floating ingredients on the shelf
  SAUCES.forEach((_, si) => { bitShow[si] = mix(bitShow[si], si === cur ? 1 : 0, 1 - Math.exp(-dt * (si === cur ? 3.2 : 5))); });
  for (const bt of shelfBits) {
    const sp = SPOTS[bt.slot];
    const show = bitShow[bt.sauce] * outCubic((now - started - 0.5 - bt.slot * 0.08) / 1.4);
    const m = bt.mesh;
    m.visible = !!m.userData.ready && show > 0.01 && tA < 0.99;
    if (!m.visible) continue;
    const away = 1 - show;
    const dirx = sp.x < 0.5 ? -1 : 1, diry = sp.y < 0.5 ? 1 : -1;
    const depthK = (CAM_Z - sp.z) / CAM_Z;
    const sx = portrait() ? (sp.x - 0.5) * 1.25 + 0.5 : sp.x;
    const base = worldAt(sx * W, sp.y * HPX).multiplyScalar(depthK);
    const size = sp.s * VH * depthK * (portrait() ? 0.8 : 1);
    m.position.set(
      base.x + dirx * away * 2.2 + pointer.sx * (0.12 - sp.z * 0.07),
      base.y + diry * away * 1.2 + Math.sin(t * 0.9 + bt.slot * 2) * 0.05 + scrollW * (1.15 - sp.z * 0.06) - pointer.sy * (0.08 - sp.z * 0.05),
      sp.z,
    );
    m.rotation.z = sp.r + Math.sin(t * 0.6 + bt.slot) * 0.08 + away * 1.6 * dirx;
    m.scale.set(size * bt.aspect * (sp.flip ? -1 : 1), size, 1);
    (m.material as THREE.MeshBasicMaterial).opacity = smooth(show * 1.6) * (sp.z > 0.5 ? 0.92 : 1) * (1 - tA);
  }

  // ---- the burst: ingredients thrown out of the bottle, orbiting it
  const frontB = ring.find((_, i) => i % 5 === cur && Math.abs(wrapK(i - pos, RING)) < 0.5);
  const bp = frontB ? frontB.root.position : v1.set(0, 0, 0);
  const burst = outBack(span(k, 1.85, 2.6), 1.1);
  const scatter = smooth(span(tOut, 0, 0.6));
  for (const bt of burstBits) {
    const m = bt.mesh;
    m.visible = bt.sauce === cur && !!m.userData.ready && burst > 0.001 && scatter < 0.999;
    if (!m.visible) continue;
    const j = bt.slot, n = BURST;
    const a0 = (j / n) * Math.PI * 2 + t * (0.18 + (j % 3) * 0.05);
    const rr = (1.75 + (j % 3) * 0.55) * (portrait() ? 0.6 : 1) * (1 + scatter * 2.5);
    const yy = ((j * 0.37) % 1 - 0.5) * 3.2 * (portrait() ? 0.7 : 1);
    const neck = v2.set(bp.x + 0.25, bp.y + 1.4, 0);
    const ox = bp.x + 0.3 + Math.cos(a0) * rr * 0.78, oy = bp.y + yy + Math.sin(t * 0.7 + j) * 0.1, oz = Math.sin(a0) * rr * 0.9;
    m.position.set(mix(neck.x, ox, burst), mix(neck.y, oy, burst), mix(0, oz, burst));
    const size = (0.55 + ((j * 0.61) % 1) * 0.4) * (portrait() ? 0.7 : 1);
    m.scale.set(size * bt.aspect * clamp(burst) * (j % 2 ? -1 : 1), size * clamp(burst), 1);
    m.rotation.z = a0 * 0.7 + j;
    (m.material as THREE.MeshBasicMaterial).opacity = clamp(burst * 3) * (1 - scatter);
  }

  slots.forEach((sl, i) => {
    const b = sl.b;
    const xb = xBtns[i];
    if (!b) { xb.classList.remove('on'); return; }
    b.root.visible = i !== slotHidden;
    const dest = v1.set(SLOT_X[i], SLOT_Y, 0);
    const age = now - sl.t0;
    b.root.rotation.set(0, 0, 0);
    if (sl.mode === 'in') {
      const p = clamp(age / 0.85);
      const e = ease(p);
      b.root.position.set(mix(sl.from.x, dest.x, e), mix(sl.from.y, dest.y, outBack(p, 0.9)) + Math.sin(e * Math.PI) * 2.2, mix(sl.from.z, dest.z, e));
      b.root.scale.setScalar(mix(sl.fromS, 1, e));
      b.body.rotation.set(0, (1 - e) * Math.PI * 2, (1 - e) * 0.5);
      if (p >= 1) sl.mode = 'rest';
    } else {
      b.root.position.copy(dest);
      b.root.scale.setScalar(1);
      const land = clamp((now - sl.t0 - 0.85) / 0.5);
      b.body.rotation.set(0, Math.sin(t * 0.8 + i) * 0.05 * (sl.auto ? 0 : 1), 0);
      b.body.scale.set(1, 1, 1);
      if (land < 1 && !sl.auto) b.body.scale.set(1 + Math.sin(land * Math.PI) * 0.03, 1 - Math.sin(land * Math.PI) * 0.05, 1 + Math.sin(land * Math.PI) * 0.03);
    }
    // the remove button above the bottle
    v2.set(SLOT_X[i], SLOT_Y + H / 2 + 0.25, 0).applyMatrix4(crate.matrixWorld);
    const sp = toScreen(v2);
    xb.style.transform = `translate(${sp.x - 17}px, ${sp.y - 17}px)`;
    xb.classList.toggle('on', sl.mode === 'rest' && i !== slotHidden && crate.visible && ink > 0.9 && !crateBusy);
  });
  for (let j = leaving.length - 1; j >= 0; j--) {
    const L = leaving[j], p = clamp((now - L.t0) / 0.45);
    L.b.root.position.set(SLOT_X[L.i], SLOT_Y + outCubic(p) * 2.2, 0);
    L.b.root.rotation.set(0, 0, 0);
    L.b.root.scale.setScalar(1 - ease(p));
    L.b.body.rotation.set(0, p * 2, 0);
    if (p >= 1) { giveBack(L.b); leaving.splice(j, 1); }
  }
  // glow: the colours of what is in the box
  // glow: one pool of colour behind each bottle in the box, and a faint one for the box
  U.uGlowCol.value.set(0.11, 0.08, 0.16);
  const cs = toScreen(crate.position);
  U.uGlowPos.value.set(cs.x / W, 1 - cs.y / HPX + 0.1);
  U.uGlow.value = ink * 0.7 * (crate.visible ? 1 : 0);
  U.uSlotR.value = (crate.scale.x * 1.1) / VH;
  slots.forEach((sl, i) => {
    const want = sl.sauce !== null && i !== slotHidden && crateFly < 0 ? ink : 0;
    U.uSlotA.value[i] = mix(U.uSlotA.value[i], want, 1 - Math.exp(-dt * (want > U.uSlotA.value[i] ? 2.5 : 6)));
    if (sl.sauce !== null) U.uSlotCol.value[i].lerp(toLin(SAUCES[sl.sauce].ground), 1 - Math.exp(-dt * 8));
    v2.set(SLOT_X[i], SLOT_Y + 0.35, 0).applyMatrix4(crate.matrixWorld);
    const p = toScreen(v2);
    U.uSlotPos.value[i].set(p.x / W, 1 - p.y / HPX);
  });

  // ---- flights to the cart
  for (let i = flies.length - 1; i >= 0; i--) {
    const fl = flies[i];
    const p = clamp((now - fl.t0) / fl.dur);
    const e = ease(p);
    const cw = cartWorld();
    fl.obj.position.lerpVectors(fl.from, cw, e);
    fl.obj.position.y += Math.sin(p * Math.PI) * 1.2;
    fl.obj.scale.setScalar(fl.fromS * (1 - 0.92 * e));
    if (fl.b) fl.b.body.rotation.set(0, e * Math.PI * 2 * fl.spin, e * 0.8);
    if (p >= 1) { fl.done(); flies.splice(i, 1); }
  }

  // ---- ground: heat centre, dark, ink
  const hotTarget = frontB ? toScreen(frontB.root.position) : { x: W / 2, y: HPX / 2 };
  const hx = mix(hotTarget.x / W, pointer.inside ? pointer.px / W : 0.5, 0.3 * (1 - tA));
  const hy = mix(1 - hotTarget.y / HPX, pointer.inside ? 1 - pointer.py / HPX : 0.5, 0.3 * (1 - tA));
  U.uHot.value.x = mix(U.uHot.value.x, hx, 1 - Math.exp(-dt * 3));
  U.uHot.value.y = mix(U.uHot.value.y, hy, 1 - Math.exp(-dt * 3));
  U.uDark.value = smooth(span(k, 1.8, 2.3));
  U.uInk.value = ink;
  applyTheme(ink > 0.5 ? 'ink' : U.uDark.value > 0.5 ? 'dark' : 'sauce', themeSauce);

  // ---- DOM over the shelf
  heroUi.style.transform = `translateY(${-sy * 0.35}px)`;
  pinEl.style.opacity = `${1 - smooth(tOut * 2.2)}`;
  heroUi.style.opacity = `${(1 - smooth(span(sy, 0, HPX * 0.45))) * (calm ? 1 : smooth((now - started - 0.35) / 0.9))}`;

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- start
async function start() {
  layout();
  await Promise.all([loadLabelFonts(), document.fonts.ready]);
  drawNumbers();
  const s0 = SAUCES[cur];
  U.uBase.value.copy(toLin(s0.ground)); U.uBaseType.value.copy(toLin(s0.type)); U.uBaseNum.value = cur;
  U.uDarkCol.value.copy(toLin(s0.dark));
  U.uHeat.value = (s0.heat - 1) / 4;
  applyTheme('sauce', cur);
  // labels are redrawn now that the fonts exist, then again with their linocut
  kits.forEach((k) => k.setArt(null));
  const arts = kits.map((k, i) => { const img = new Image(); img.decoding = 'async'; img.src = `${base}heat/${SAUCES[i].art}.webp`; return img.decode().then(() => k.setArt(img)).catch(() => {}); });
  drawFront([null, null, null]);
  refreshFlight();
  setSay(0);
  renderer.compile(scene, camera);
  setName(cur, 1, true);
  root.classList.remove('loading');
  const loop = (time: number) => { lenis.raf(time); frame(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  Promise.all(arts).then(() => setTimeout(makeThumbs, 700));
}
start();

// dev hooks
Object.assign(window, { __heat: {
  bench: (n = 60) => {
    const gl = renderer.getContext(), px = new Uint8Array(4);
    renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    return +((performance.now() - t0) / n).toFixed(2);
  },
  go: (y: number) => lenis.scrollTo(y, { immediate: true }),
  box: () => ({
    picks: slots.map((x) => x.sauce),
    inBox: pool.flat().filter((b) => b.root.parent === crate && b.root.visible).length,
    leaving: leaving.length,
    carried: ring.some((b, i) => i % 5 === cur && Math.abs(wrapK(i - pos, RING)) < 0.5 && b.root.visible),
    landed, carrySlot,
  }),
  probe: () => {
    const out: Record<string, number> = {};
    const g = sh.glassMat as THREE.MeshPhysicalMaterial;
    const bench = (n = 40) => { const gl = renderer.getContext(), px = new Uint8Array(4); renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < n; i++) { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t0) / n).toFixed(2); };
    out.all = bench();
    const tr = g.transmission; g.transmission = 0; g.needsUpdate = true; out.noTransmission = bench(); g.transmission = tr; g.needsUpdate = true;
    bg.visible = false; out.noGround = bench(); bg.visible = true;
    const vis = scene.children.map((c) => c.visible); scene.children.forEach((c) => { if (c !== bg) c.visible = false; }); out.groundOnly = bench(); scene.children.forEach((c, i) => { c.visible = vis[i]; });
    out.calls = renderer.info.render.calls; out.tris = renderer.info.render.triangles;
    out.dpr = renderer.getPixelRatio();
    return out;
  }, pick: (i: number) => goTo(Math.round(pos) + Math.round(wrapK(i - (Math.round(pos) % 5), 5)), performance.now() / 1000), price: PRICE } });
