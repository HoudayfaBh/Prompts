import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { Above, glyphAtlas, type CarRect, type RoofRect } from './above';
import { neonCanvas } from './cards';
import { adMothType, adStrip, adTypeOverlay, crestSVG, crestTexture, gateTexture, loadFonts, neonSign } from './draw';
import { Layers, shaders as L, type Plane } from './layers';
import { Pictures, type Box, type PictureKey } from './pictures';
import * as S from './shaders';
import { Strip } from './strip';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const $$ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as E[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lin = (x: number, a: number, b: number) => (b === a ? (x >= a ? 1 : 0) : clamp((x - a) / (b - a)));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const at = (k: string) => `${base}afterhours/${k}`;
const v3 = (k: string) => at(`v3/${k}${lite ? '-s' : ''}.webp`);

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]afterhours|public[\\/]afterhours)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/afterhours/');
  if (!mine) { console.info('[afterhours] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

$$('[data-crest]').forEach((el) => (el.innerHTML = crestSVG()));
history.scrollRestoration = 'manual';

// ---------------------------------------------------------------- assets
const veilBar = $('.veil-bar');
let loaded = 0;
const KEYS = ['sky', 'tower', 'skyline', 'midL', 'midR', 'nearL', 'nearR', 'cables', 'av'];
const tick = () => veilBar.style.setProperty('--p', String(Math.min(1, ++loaded / (KEYS.length + 1))));
async function bitmap(src: string) {
  const b = await createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  tick();
  return b;
}
function tex(img: TexImageSource | HTMLCanvasElement, mip = true) {
  const t = new THREE.Texture(img as HTMLImageElement);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}
type Meta = Record<string, { aspect: number; screen?: [number, number][]; sign?: [number, number][]; disc?: [number, number, number] }>;

await loadFonts();
const meta = await (await fetch(at('v3/layers.json'))).json() as Meta;
const bms = await Promise.all([...KEYS.map((k) => bitmap(v3(k))), bitmap(at('moth.webp'))]);
const T: Record<string, THREE.Texture> = {};
KEYS.forEach((k, i) => (T[k] = tex(bms[i])));
const mothTex = tex(bms[KEYS.length]);

// ---------------------------------------------------------------- the canyon, plane by plane
const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x050507, 1);
const stage = new Layers(renderer);
let W = innerWidth, H = innerHeight, A = W / H;

const sky = stage.plane('sky', T.sky, meta.sky.aspect, { x: 0, y: 0.1, h: 1.3, depth: 14, drift: 1, gamma: 1.12, sat: 0.72 });
const TOWER_H = 1.45, DISC_Y = 0.0;
const tower = stage.plane('tower', T.tower, meta.tower.aspect, { x: 0, y: DISC_Y - (0.5 - meta.tower.disc![1]) * TOWER_H, h: TOWER_H, depth: 7, haze: 0.18 });
// the skyline's low stretch sits under the megatower; its tall tower hides behind the left wall
stage.plane('skyline', T.skyline, meta.skyline.aspect, { x: -0.55, y: -0.28, h: 0.78, depth: 5, haze: 0.32 });
const midL = stage.plane('midL', T.midL, meta.midL.aspect, { x: 0, y: -0.06, h: 1.22, depth: 2.6, haze: 0.06 });
const midR = stage.plane('midR', T.midR, meta.midR.aspect, { x: 0, y: -0.06, h: 1.22, depth: 2.6, haze: 0.06 });
const nearL = stage.plane('nearL', T.nearL, meta.nearL.aspect, { x: 0, y: -0.12, h: 1.55, depth: 1.45 });
const nearR = stage.plane('nearR', T.nearR, meta.nearR.aspect, { x: 0, y: -0.14, h: 1.55, depth: 1.45 });
const cables = stage.plane('cables', T.cables, meta.cables.aspect, { x: 0, y: 0.47, h: 0.5, depth: 1.15, sway: 1 });
const av = stage.plane('av', T.av, meta.av.aspect, { x: 9, y: 0.06, h: 0.12, depth: 3.4, haze: 0.08 });
// pin a point of a plane (its u) to a spot on screen (x, as a fraction of the half-width from the centre)
const pin = (p: Plane, u: number, x: number) => { p.x = x * A / 2 - (u - 0.5) * p.w; };
function place() {
  // the canyon opens around the megatower; walls hold to the edges whatever the screen's shape
  // (a tall phone screen keeps the walls to its edges, so the tower and the title have the middle)
  const f = clamp((A - 0.6) / 0.9), m = (a: number, b: number) => a + (b - a) * f;
  pin(midL, 0.93, m(-0.98, -0.36)); pin(midR, 0.06, m(0.92, 0.25));
  pin(nearL, 0.6, m(-0.8, -0.74)); pin(nearR, 0.1, m(1.3, 0.93));
  sky.mesh.scale.x = Math.max(sky.w, A * 1.3);
  cables.mesh.scale.x = Math.max(cables.w, A * 1.3);
}

// our crest on the megatower's blank panel
const crestT = tex(crestTexture(lite ? 512 : 1024));
const disc = meta.tower.disc!;
const crestMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: L.crestFrag, uniforms: { uTex: { value: crestT }, uTime: stage.time, uDpr: stage.dpr, uOn: { value: 0 }, uSpin: { value: 0 }, uHover: { value: 0 }, uPulse: { value: 1 } },
  transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
}));
crestMesh.position.set(disc[0] - 0.5, 0.5 - disc[1], 0);
crestMesh.scale.set(disc[2] * 4.7, disc[2] * 4.7 * meta.tower.aspect, 1);
stage.attach(tower, crestMesh);

// the screens: one plays our moth, the other a column of kanji that never stops
const quadAspect = (q: [number, number][], asp: number) => {
  const w = (Math.hypot((q[1][0] - q[0][0]) * asp, q[1][1] - q[0][1]) + Math.hypot((q[2][0] - q[3][0]) * asp, q[2][1] - q[3][1])) / 2;
  const h = (Math.hypot((q[3][0] - q[0][0]) * asp, q[3][1] - q[0][1]) + Math.hypot((q[2][0] - q[1][0]) * asp, q[2][1] - q[1][1])) / 2;
  return w / h;
};
const sl = meta.midL.screen!, sr = meta.midR.screen!;
const aL = quadAspect(sl, meta.midL.aspect), aR = quadAspect(sr, meta.midR.aspect);
const screenOn = { value: 0 };
// each light answers when the moth comes to it (hover 0..1), and keeps its own clock
const hot = { ml: { value: 0 }, mr: { value: 0 }, nl: { value: 0 }, nr: { value: 0 }, cr: { value: 0 } };
const clock = { flap: { value: 0 }, scroll: { value: 0 }, spin: { value: 0 } };
stage.quad(midL, sl, L.adMothFrag, { uMoth: { value: mothTex }, uType: { value: tex(adMothType(aL)) }, uOn: screenOn, uAsp: { value: aL }, uPh: clock.flap, uHover: hot.ml });
stage.quad(midR, sr, L.adTypeFrag, { uStrip: { value: tex(adStrip()) }, uType: { value: tex(adTypeOverlay(aR)) }, uOn: screenOn, uScroll: clock.scroll, uHover: hot.mr });
// the sign boxes: neon kanji, and the light they throw on the wall
const signOn = { value: 0 };
const nl = meta.nearL.sign!, nr = meta.nearR.sign!;
stage.quad(nearL, nl, L.neonFrag, { uTex: { value: tex(neonSign('夜光', quadAspect(nl, meta.nearL.aspect))) }, uColor: { value: new THREE.Color(1, 0.16, 0.55) }, uSeed: { value: 1 }, uOn: signOn, uHover: hot.nl });
stage.quad(nearR, nr, L.neonFrag, { uTex: { value: tex(neonSign('終夜', quadAspect(nr, meta.nearR.aspect))) }, uColor: { value: new THREE.Color(1, 0.08, 0.14) }, uSeed: { value: 2 }, uOn: signOn, uHover: hot.nr });

// sprites in the canyon: the title hologram, its light, the flying car's lights, drones
const overlay = new THREE.Scene();       // the moth, over every section
const weather = new THREE.Scene();       // the rain, over the canyon and the Strip
const add = (frag: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending, geo: THREE.BufferGeometry = new THREE.PlaneGeometry(1, 1), vert = S.spriteVert, into: THREE.Scene = stage.scene) => {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthTest: false, depthWrite: false, blending }));
  m.frustumCulled = false; into.add(m);
  return m as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
};
const sprite = () => ({ uPos: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2(1, 1) }, uKey: { value: 0 } });
const gate = add(S.gateFrag, { ...sprite(), uTex: { value: tex(gateTexture(lite ? 1536 : 2048, lite ? 768 : 1024)) }, uOffG: { value: new THREE.Vector2() }, uOffB: { value: new THREE.Vector2() }, uTime: stage.time, uOn: { value: 0 }, uAlpha: { value: 1 }, uDpr: stage.dpr }, THREE.AdditiveBlending);
const spill = add(S.flareFrag, { ...sprite(), uColor: { value: new THREE.Color(1, 0.08, 0.2) }, uAlpha: { value: 0 } }, THREE.AdditiveBlending);
const mothU = { uTex: { value: mothTex }, uPos: { value: new THREE.Vector2() }, uSize: { value: 0.22 }, uRot: { value: 0 }, uFlap: { value: 0 }, uDpr: stage.dpr, uTime: stage.time };
const moth = add(S.mothHoloFrag, { ...mothU, uAlpha: { value: 0 } }, THREE.AdditiveBlending, new THREE.PlaneGeometry(1, 1, 48, 8), S.mothVert, overlay);
const thrust = [0, 1].map(() => add(S.flareFrag, { ...sprite(), uColor: { value: new THREE.Color(0.45, 0.7, 1) }, uAlpha: { value: 0 } }, THREE.AdditiveBlending));
const beacon = add(S.flareFrag, { ...sprite(), uColor: { value: new THREE.Color(1, 0.05, 0.1) }, uAlpha: { value: 0 } }, THREE.AdditiveBlending);
const glowL = add(S.flareFrag, { ...sprite(), uColor: { value: new THREE.Color(1, 0.16, 0.55) }, uAlpha: { value: 0 } }, THREE.AdditiveBlending);
const glowR = add(S.flareFrag, { ...sprite(), uColor: { value: new THREE.Color(1, 0.08, 0.14) }, uAlpha: { value: 0 } }, THREE.AdditiveBlending);
// drones far up the canyon: a steady red light and a white strobe, crossing behind the towers
const drones = [
  { y: 0.36, v: 0.016, o: 0.15, depth: 6.2 }, { y: 0.2, v: -0.022, o: 0.62, depth: 5.6 }, { y: 0.44, v: 0.011, o: 0.4, depth: 9 },
].map((d) => ({ ...d,
  red: add(S.flareFrag, { ...sprite(), uColor: { value: new THREE.Color(1, 0.05, 0.08) }, uAlpha: { value: 0 } }, THREE.AdditiveBlending),
  white: add(S.flareFrag, { ...sprite(), uColor: { value: new THREE.Color(0.75, 0.88, 1) }, uAlpha: { value: 0 } }, THREE.AdditiveBlending),
}));

// rain, in front of the canyon and the street, catching the colour of the sky behind it
const rain = (() => {
  const n = lite ? 520 : 1500;
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
  const d = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) d.set([Math.random(), Math.random(), Math.random(), Math.pow(Math.random(), 1.8)], i * 4);
  g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(d, 4)); g.instanceCount = n;
  return add(S.rainFrag, {
    uTime: stage.time, uAspect: { value: 1 }, uAmount: { value: 1 }, uH: { value: 800 },
    uLight: { value: T.sky }, uLCenter: { value: new THREE.Vector2(0.5, 0.5) }, uLSpan: { value: new THREE.Vector2(1, 1) },
    uHolo: { value: new THREE.Vector4() }, uHoloAmt: { value: 0 },
  }, THREE.AdditiveBlending, g, S.rainVert, weather);
})();

// where a scene's section ends inside the screen, its edge melts into the night page
const edge = (() => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 vS; void main() { vS = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp float; uniform vec2 uEdge; varying vec2 vS;
      void main() {
        float a = 0.0;
        if (uEdge.x > 0.0) a = max(a, 1.0 - smoothstep(0.0, uEdge.x, 1.0 - vS.y));
        if (uEdge.y > 0.0) a = max(a, 1.0 - smoothstep(0.0, uEdge.y, vS.y));
        gl_FragColor = vec4(vec3(0.0196, 0.0196, 0.0275) * a, a);
      }`,
    uniforms: { uEdge: { value: new THREE.Vector2() } }, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
  }));
  m.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(m);
  return { scene, u: m.material.uniforms };
})();
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// draw order: the title hangs in the canyon, in front of the mid towers (2.6), behind the near walls (1.45)
const between = (d: number) => {
  const sorted = [...stage.planes].sort((a, b) => b.depth - a.depth);
  const i = sorted.findIndex((p) => p.depth < d);
  return (i < 0 ? sorted.length : i) * 10 - 3;
};
spill.renderOrder = between(2.0) - 1; gate.renderOrder = between(2.0);
thrust.forEach((m) => (m.renderOrder = between(3.3))); beacon.renderOrder = between(3.3);
glowL.renderOrder = glowR.renderOrder = between(1.4) + 1;
drones.forEach((d) => (d.red.renderOrder = d.white.renderOrder = between(d.depth)));
moth.renderOrder = 5;

// how close a point is to a quad of a plane: 1 inside, fading to 0 over `reach`
function near(p: Plane, q: [number, number][], px: number, py: number, reach = 0.06) {
  const pts = q.map(([u, v]) => [p.mesh.position.x + (u - 0.5) * p.w, p.mesh.position.y + (0.5 - v) * p.h]);
  let inside = false, d = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, k = clamp(((px - xi) * dx + (py - yi) * dy) / (dx * dx + dy * dy));
    d = Math.min(d, Math.hypot(px - xi - k * dx, py - yi - k * dy));
  }
  return inside ? 1 : 1 - clamp(d / reach);
}

// ---------------------------------------------------------------- the page: real sections that scroll one way
const heroEl = $('.s-hero');
const sec = { above: $('.s-above'), roof: $('.s-roof'), stacks: $('.s-stacks'), shops: $('.s-shops'), market: $('.s-market'), strip: $('.s-strip') };
const spot = { above: $('[data-gl="above"]'), rooftop: $('[data-gl="rooftop"]'), stacks: $('[data-gl="stacks"]'), market: $('[data-gl="market"]'), strip: $('[data-gl="strip"]') };
const marketPin = $('.s-market .pin'), marketType = $('.mk-type');
const facade = $('.facade');
// how far through its pinned stretch a section is (0 as it pins, 1 as it lets go)
const progress = (el: HTMLElement, r = el.getBoundingClientRect()) => clamp(-r.top / Math.max(1, r.height - H));
const travel = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top > 0 ? -r.top / H : progress(el, r); };
const seen = (r: Box & { bottom?: number }) => r.top + r.height > 0 && r.top < H && r.width > 0 && r.height > 0;

// the shops: three floors (six half floors on a tall screen)
let floors: { el: HTMLElement; key: PictureKey; crop: [number, number] }[] = [];
let halves = false;
function buildFacade() {
  halves = A < 1;
  facade.innerHTML = '';
  floors = [];
  for (let r = 0; r < 3; r++) {
    for (const crop of (halves ? [[0, 0.5], [0.5, 1]] : [[0, 1]]) as [number, number][]) {
      const f = document.createElement('div');
      f.className = `floor${halves ? ' half' : ''}`;
      facade.appendChild(f);
      floors.push({ el: f, key: `shop${r}` as PictureKey, crop });
    }
  }
}

// words: in the flow they rise in as they come into view; on a pinned section, over a stretch of its progress
const reveals = $$<HTMLElement>('.rv').map((e) => {
  $$<HTMLElement>('.ln', e).forEach((l, i) => l.style.setProperty('--i', String(i)));
  const show = e.dataset.show?.split(',').map(Number) as [number, number] | undefined;
  return { e, show, pin: e.closest('.pinwrap') as HTMLElement | null, hero: e.classList.contains('hero-foot') };
});

const railBtns = $$<HTMLButtonElement>('.rail button');
const railLine = $('.rail-line');
function chapters() {
  const top = (e: HTMLElement) => e.getBoundingClientRect().top + scrollY;
  const travel = (e: HTMLElement) => e.offsetHeight - H;
  return [
    0,
    top(sec.above) + travel(sec.above) * 0.5,
    top(sec.roof) + travel(sec.roof) * 0.6,
    top(sec.stacks) + travel(sec.stacks) * 0.4,
    top(sec.shops) + H * 0.35,
    top(sec.market) + travel(sec.market) * 0.75,
    top(sec.strip) + travel(sec.strip) * 0.32,
    top(sec.strip) + travel(sec.strip),
  ];
}
let marks = [0];

let dprCap = lite ? 1.5 : 2;
const dprOf = () => Math.min(devicePixelRatio || 1, dprCap);
const slow = { t: 0 };
function watchSpeed(dt: number) {
  slow.t = dt > 0.026 ? slow.t + dt : Math.max(0, slow.t - dt * 0.5);
  if (slow.t > 1.6 && dprOf() > 1) { dprCap = Math.max(1, dprOf() - 0.25); slow.t = 0; resize(); }
}
function resize() {
  W = innerWidth; H = innerHeight; A = W / H;
  const dpr = dprOf();
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, true);
  stage.aspect(A); stage.dpr.value = dpr;
  rain.material.uniforms.uAspect.value = A; rain.material.uniforms.uH.value = H * dpr;
  place();
  if (ready) {
    above!.resize(A, W * dpr, H * dpr); strip!.resize(A, W, H, dpr);
    if ((A < 1) !== halves) buildFacade();
    // the stacks' window looks at the middle of the picture, close enough to travel down it
    pictures!.items.stacks.mat.uniforms.uZoom.value = 1.5;
    lenis.resize();
    marks = chapters();
  }
}

// ---------------------------------------------------------------- the rest of the night loads behind the hero
let pictures: Pictures | null = null, above: Above | null = null, strip: Strip | null = null, ready = false;
(async () => {
  const more = await (await fetch(at('v3/more.json'))).json() as { roofs: RoofRect[]; cars: CarRect[] };
  const scenes = await (await fetch(at('d/scenes.json'))).json();
  const files: [string, string][] = [
    ...['market', 'stacks', 'rooftop'].map((k) => [k, at(`d/${k}${lite ? '-s' : ''}.webp`)] as [string, string]),
    ['roofs', v3('roofs')], ['cars', v3('cars')],
    ...['fac0', 'fac1', 'fac2', 'shop0', 'shop1', 'shop2'].map((k) => [k, at(`strip/${k}${lite ? '-s' : ''}.webp`)] as [string, string]),
  ];
  const load = async (src: string) => createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const [maps, signsBm, winBm] = await Promise.all([Promise.all(files.map(([, src]) => load(src))), load(at('d/market-signs.png')), load(at('d/stacks-windows.png'))]);
  const X: Record<string, THREE.Texture> = {};
  files.forEach(([k], i) => (X[k] = tex(maps[i])));
  // the market's sign ids, readable on the CPU too (which sign is the moth on)
  const cv = document.createElement('canvas'); cv.width = signsBm.width; cv.height = signsBm.height;
  const g2 = cv.getContext('2d', { willReadFrequently: true })!; g2.drawImage(signsBm, 0, 0);
  const signPixels = g2.getImageData(0, 0, cv.width, cv.height);
  const idTex = (b: ImageBitmap) => { const t = tex(b, false); t.magFilter = t.minFilter = THREE.NearestFilter; return t; };
  // the two hotel signs in the pictures came from the reference: they carry our own words instead
  const goth = (z: number) => `900 ${z}px "AH Gothic"`;
  const signs = { market: tex(neonCanvas(['終夜'], { w: 256, h: 592, font: goth, vertical: true })), rooftop: tex(neonCanvas(['夜光'], { w: 256, h: 474, font: goth, vertical: true })) };
  pictures = new Pictures({ tex: X, ids: { market: idTex(signsBm), stacks: idTex(winBm) }, signPixels, meta: scenes, signs });
  pictures.time = stage.time;
  for (const it of Object.values(pictures.items)) it.mat.uniforms.uTime = stage.time;
  const ga = glyphAtlas();
  const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true;
  above = new Above({ roofs: X.roofs, rects: more.roofs, cars: X.cars, carRects: more.cars, glyphs: { tex: tex(ga.canvas), rects: ga.rects, adv: ga.adv }, street: none, lite });
  strip = new Strip(renderer, { tex: X, moth: mothTex, crest: crestT, typeTex: tex(adMothType(1.67)), dpr: stage.dpr, lite });
  ready = true;
  document.documentElement.classList.add('ready');
  buildFacade();
  resize();
  for (const it of Object.values(pictures.items)) renderer.compile(it.scene, pictures.camera);
  renderer.compile(above.scene, above.camera); renderer.compile(strip.scene, strip.camera);
})();

const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
resize();
addEventListener('resize', resize);
renderer.compile(stage.scene, stage.camera);
lenis.scrollTo(0, { immediate: true });
$$<HTMLElement>('[data-go]').forEach((b) => b.addEventListener('click', (e) => {
  e.preventDefault();
  const k = +(b.dataset.go ?? 0);
  if (!ready && k > 0) return;
  lenis.scrollTo(marks[k] ?? 0, { duration: 2.4 });
}));

const ptr = { x: 0, y: 0, sx: 0, sy: 0, last: -99 };
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  ptr.x = (e.clientX / W) * 2 - 1; ptr.y = (e.clientY / H) * 2 - 1; ptr.last = performance.now() / 1000;
}, { passive: true });
document.addEventListener('pointerleave', () => { ptr.last = -99; });
const hands = () => !lite && performance.now() / 1000 - ptr.last < 5;

// the moth: drawn to the hand, anywhere on the page
const mo = { x: 0.5, y: -0.1, vx: 0, vy: 0, rot: 0, ph: 0 };
let rest = 1;
function stepMoth(dt: number, t: number) {
  const on = hands();
  const tx = on ? ptr.x * A * 0.5 + 0.05 * Math.sin(t * 2.1) : mix(A * 0.4, A * (A < 1 ? 0.12 : 0.27), rest) + 0.04 * Math.sin(t * 0.33);
  const ty = on ? -ptr.y * 0.5 + 0.05 + 0.035 * Math.cos(t * 1.6) : mix(-0.38, -0.16, rest) + 0.03 * Math.sin(t * 0.52);
  const k = on ? 6.5 : 1.8, c = on ? 4.0 : 2.4;
  mo.vx += ((tx - mo.x) * k - mo.vx * c + Math.sin(t * 3.1) * Math.sin(t * 1.7 + 1.3) * 0.9) * dt;
  mo.vy += ((ty - mo.y) * k - mo.vy * c + Math.cos(t * 2.7) * Math.sin(t * 2.2 + 0.4) * 0.7) * dt;
  mo.x += mo.vx * dt; mo.y += mo.vy * dt;
  mo.rot = damp(mo.rot, clamp(-mo.vx * 1.1, -0.55, 0.55), 5, dt);
  mo.ph += dt * (on ? 8.5 : 5.2);
}
// the moth in CSS px, and in a section's own screen units (as if that section filled the screen)
const mothPx = (on: boolean) => ({ px: (mo.x / A + 0.5) * W, py: (0.5 - mo.y) * H, on });
function mothIn(r: Box, on: boolean) {
  const m = mothPx(on);
  return { x: ((m.px - r.left) / r.width - 0.5) * (r.width / r.height), y: 0.5 - (m.py - r.top) / r.height, on };
}

// ---------------------------------------------------------------- one rain bed, off until asked
const soundBtn = $<HTMLButtonElement>('.sound');
soundBtn.hidden = false;
const audio = { ctx: null as AudioContext | null, gain: null as GainNode | null, lp: null as BiquadFilterNode | null, on: false, at: 0 };
async function startRain() {
  if (!audio.ctx) {
    const ctx = new AudioContext();
    const gain = ctx.createGain(); gain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 16000;
    lp.connect(gain).connect(ctx.destination);
    Object.assign(audio, { ctx, gain, lp });
    const buf = await ctx.decodeAudioData(await (await fetch(at('rain.m4a'))).arrayBuffer());
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(lp); src.start();
  }
  await audio.ctx!.resume();
}
soundBtn.addEventListener('click', async () => {
  audio.on = !audio.on;
  soundBtn.setAttribute('aria-pressed', String(audio.on));
  soundBtn.querySelector('i')!.textContent = audio.on ? 'ON' : 'OFF';
  if (audio.on) await startRain();
});
function rainSound(level: number, cut: number, t: number) {
  if (!audio.ctx || !audio.gain || !audio.lp || t - audio.at < 0.12) return;
  audio.at = t;
  audio.gain.gain.setTargetAtTime(audio.on ? level : 0, audio.ctx.currentTime, audio.on ? 0.6 : 0.25);
  audio.lp.frequency.setTargetAtTime(cut, audio.ctx.currentTime, 0.4);
}

// ---------------------------------------------------------------- the hero, frame by frame
let start = -1, prevT = performance.now() / 1000, paused = false, pulseAt = -9;
/** u: how far the hero has scrolled away (0..1); off: its top edge, as a fraction of the screen (<= 0) */
function hero(u: number, off: number, t: number, dt: number, on: boolean) {
  const intro = still ? 1 : easeOut(lin(t - start, 0.2, 1.6));
  const lights = still ? 1 : lin(t - start, 0.9, 1.9);
  nearL.ox = -0.35 * (1 - intro); nearR.ox = 0.35 * (1 - intro);
  midL.ox = -0.14 * (1 - intro); midR.ox = 0.14 * (1 - intro);
  cables.oy = 0.12 * (1 - intro);
  screenOn.value = ease(lin(t - start, 1.1, 1.9)); signOn.value = lights;
  (crestMesh.material as THREE.ShaderMaterial).uniforms.uOn.value = ease(lin(t - start, 1.3, 2.3));

  // the eye sinks as the page goes up: near walls rise faster than the far towers, all of it upwards
  stage.view.x = ptr.sx * 0.11;
  stage.view.y = -ptr.sy * 0.06 - 0.4 * u;
  stage.update();

  const gd = 2.0, gw = Math.min(A * 0.9, Math.max(0.6, 0.5 * Math.min(A, 1.9)));
  const gx = -stage.view.x / gd, gy = 0.27 - stage.view.y / gd;
  const gu = gate.material.uniforms;
  gu.uPos.value.set(gx, gy); gu.uSize.value.set(gw, gw / 2); gu.uKey.value = 0.04;
  gu.uOn.value = still ? 1 : ease(lin(t - start, 0.45, 1.8));
  gu.uOffG.value.set(ptr.sx * 0.006, ptr.sy * 0.004); gu.uOffB.value.set(ptr.sx * 0.012, ptr.sy * 0.008);
  spill.material.uniforms.uPos.value.set(gx, gy); spill.material.uniforms.uSize.value.set(gw * 1.6, gw * 0.8);
  spill.material.uniforms.uAlpha.value = 0.16 * gu.uOn.value;
  const sx = gx / A + 0.5, sy = 0.5 - (gy - off);
  rain.material.uniforms.uHolo.value.set(sx - gw / A / 2, sy - gw / 4, sx + gw / A / 2, sy + gw / 4);
  rain.material.uniforms.uHoloAmt.value = gu.uOn.value * 0.8;

  const sg = (p: Plane, q: [number, number][], g: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) => {
    const uu = (q[0][0] + q[2][0]) / 2, v = (q[0][1] + q[2][1]) / 2;
    g.material.uniforms.uPos.value.set(p.mesh.position.x + (uu - 0.5) * p.w, p.mesh.position.y + (0.5 - v) * p.h);
    g.material.uniforms.uSize.value.set(0.55, 0.9);
  };
  sg(nearL, nl, glowL); sg(nearR, nr, glowR);

  const per = 17, ph = ((t - start + 6) % per) / per;
  const crossing = ph < 0.62 ? ph / 0.62 : -1;
  if (crossing >= 0) { av.x = (A / 2 + 0.35) - crossing * (A + 0.7); av.y = 0.05 + 0.02 * Math.sin(t * 1.3); } else av.x = 9;
  stage.update();
  const avp = av.mesh.position;
  thrust.forEach((g, i) => {
    g.material.uniforms.uPos.value.set(avp.x + (i ? 0.06 : -0.07) * av.w / 0.28, avp.y - av.h * 0.32);
    g.material.uniforms.uSize.value.set(0.12, 0.12); g.material.uniforms.uAlpha.value = crossing >= 0 ? 0.9 : 0;
  });
  beacon.material.uniforms.uPos.value.set(avp.x - av.w * 0.45, avp.y + av.h * 0.05);
  beacon.material.uniforms.uSize.value.set(0.08, 0.08);
  beacon.material.uniforms.uAlpha.value = crossing >= 0 ? (Math.sin(t * 9) > 0.6 ? 1 : 0.1) : 0;

  // the moth, in the canyon's own units (the canyon has moved up the page by -off)
  const mx = mo.x, my = mo.y + off, live = on && !still;
  const cp = tower.mesh.position, cr = disc[2] * tower.w * 1.1;
  const want = {
    ml: near(midL, sl, mx, my), mr: near(midR, sr, mx, my), nl: near(nearL, nl, mx, my), nr: near(nearR, nr, mx, my),
    cr: 1 - clamp((Math.hypot(mx - (cp.x + (disc[0] - 0.5) * tower.w), my - (cp.y + (0.5 - disc[1]) * tower.h)) - cr) / 0.06),
  };
  (Object.keys(hot) as (keyof typeof hot)[]).forEach((k) => (hot[k].value = damp(hot[k].value, live ? want[k] : 0, 6, dt)));
  clock.flap.value += dt * (2.2 + 7 * hot.ml.value);
  clock.scroll.value = (clock.scroll.value + dt * (0.06 + 0.55 * hot.mr.value)) % 1;
  clock.spin.value += dt * (0.12 + 1.6 * hot.cr.value);
  const cu = (crestMesh.material as THREE.ShaderMaterial).uniforms;
  cu.uHover.value = hot.cr.value;
  if (hot.cr.value > 0.6 && t - pulseAt > 1.7) pulseAt = t;
  cu.uPulse.value = clamp((t - pulseAt) / 1.3);
  glowL.material.uniforms.uAlpha.value = (0.22 + 0.55 * hot.nl.value) * lights;
  glowR.material.uniforms.uAlpha.value = (0.22 + 0.55 * hot.nr.value) * lights;

  drones.forEach((d, i) => {
    const span = A + 0.8, x = ((((t * d.v + d.o) % 1) + 1) % 1) * span - span / 2;
    const y = d.y + 0.012 * Math.sin(t * 0.9 + i * 2);
    const px = x - stage.view.x / d.depth, py = y - stage.view.y / d.depth;
    d.red.material.uniforms.uPos.value.set(px, py); d.red.material.uniforms.uSize.value.set(0.016, 0.016);
    d.red.material.uniforms.uAlpha.value = 0.8 * lights;
    const strobe = ((t * 0.85 + i * 0.37) % 1) < 0.05 ? 1 : 0;
    d.white.material.uniforms.uPos.value.set(px + 0.008, py + 0.004); d.white.material.uniforms.uSize.value.set(0.04, 0.04);
    d.white.material.uniforms.uAlpha.value = strobe * lights;
  });
}

// ---------------------------------------------------------------- drawing into a section's place on the page
/** viewport = the section's box (it may run off the screen), scissor = what of `clip` is on screen */
function into(view: Box, clip: Box = view) {
  const x0 = Math.max(0, clip.left), y0 = Math.max(0, clip.top), x1 = Math.min(W, clip.left + clip.width), y1 = Math.min(H, clip.top + clip.height);
  if (x1 <= x0 || y1 <= y0) return false;
  renderer.setViewport(view.left, H - view.top - view.height, view.width, view.height);
  renderer.setScissor(x0, H - y1, x1 - x0, y1 - y0);
  return true;
}
/** a scene's top/bottom edge inside the screen fades into the page, more the further in it is */
function melt(r: Box, top = true, bottom = true) {
  const t = top ? Math.min(r.top, H * 0.16) / r.height : 0;
  const b = bottom ? Math.min(H - r.top - r.height, H * 0.16) / r.height : 0;
  if (t <= 0.002 && b <= 0.002) return;
  if (!into(r)) return;
  edge.u.uEdge.value.set(Math.max(0, t), Math.max(0, b));
  renderer.autoClear = false;
  renderer.render(edge.scene, flat);
  renderer.autoClear = true;
}
function rainOver(r: Box, amount: number) {
  if (amount <= 0 || !seen(r)) return;
  const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(W, r.left + r.width), y1 = Math.min(H, r.top + r.height);
  rain.material.uniforms.uAmount.value = amount * (still ? 0.4 : 1);
  renderer.setViewport(0, 0, W, H);
  renderer.setScissor(x0, H - y1, x1 - x0, y1 - y0);
  renderer.autoClear = false;
  renderer.render(weather, stage.camera);
  renderer.autoClear = true;
}

// ---------------------------------------------------------------- every frame
const cue = $('.cue');
function frame(now: number) { requestAnimationFrame(frame); if (!paused) step(now); }
function step(now: number) {
  lenis.raf(now);
  const t = now / 1000, dt = Math.min(0.05, t - prevT); prevT = t;
  if (start < 0) start = t;
  stage.time.value = t;
  const on = hands();
  ptr.sx = damp(ptr.sx, on ? ptr.x : 0, 2.4, dt);
  ptr.sy = damp(ptr.sy, on ? ptr.y : 0, 2.4, dt);
  rest = clamp(1 - scrollY / (H * 0.6));
  stepMoth(dt, t);
  const live = on && !still;

  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.autoClear = true;
  renderer.clear();
  renderer.setScissorTest(true);

  // 23:59 the canyon
  const hr = heroEl.getBoundingClientRect();
  const inHero = seen(hr);
  if (inHero) {
    hero(clamp(-hr.top / H), hr.top / H, t, dt, on);
    if (into(hr)) renderer.render(stage.scene, stage.camera);
    melt(hr, false, true);
    rainOver(hr, 1);
  }
  let level = 0.22, cut = 2400;
  if (inHero) { level = 0.5; cut = 13000; }

  if (ready) {
    const P = pictures!, m = mothPx(live);
    // 00:40 the city from above: the flight runs over the section's scroll
    const ar = spot.above.getBoundingClientRect();
    if (seen(ar)) {
      above!.update(progress(sec.above), t, dt, mothIn(ar, live));
      if (into(ar)) renderer.render(above!.scene, above!.camera);
      melt(ar);
    }
    // 01:30 the roofs: dark as the band rises in, the power comes back while it holds
    const rr = spot.rooftop.getBoundingClientRect();
    if (seen(rr)) {
      const p = travel(sec.roof);
      P.draw(renderer, 'rooftop', rr, rr, W, H, { pan: mix(0.3, 0.62, clamp(p)), power: 0.12 + 0.88 * ease(lin(p, -0.45, 0.66)) }, m);
    }
    // 02:10 the stacks: the window travels down the tower, its rooms waking from the top
    const sr2 = spot.stacks.getBoundingClientRect();
    if (seen(sr2)) {
      const p = progress(sec.stacks);
      P.draw(renderer, 'stacks', sr2, sr2, W, H, { pan: p, wake: lin(p, 0, 0.9) * 1.1 }, m);
    }
    // 02:50 the shops: each floor opens up as it rises into the screen
    floors.forEach((f, i) => {
      const r = f.el.getBoundingClientRect();
      if (!seen(r)) return;
      const enter = clamp((H * 0.96 - r.top) / (H * 0.6));
      P.draw(renderer, f.key, r, r, W, H, { enter, crop: f.crop, feather: [i < (halves ? 2 : 1) ? 0.05 : 0, i >= floors.length - (halves ? 2 : 1) ? 0.12 : 0] }, m);
    });
    // 03:30 the market opens upwards from under its name, its signs switching on
    const pr = marketPin.getBoundingClientRect();
    if (seen(pr)) {
      const p = progress(sec.market), g = ease(lin(p, 0.05, 0.6));
      const w0 = A < 1 ? 0.8 : 0.36, h0 = A < 1 ? 0.18 : 0.22, b0 = 0.05;
      const l = mix((1 - w0) / 2, 0, g) * pr.width, rr2 = mix((1 + w0) / 2, 1, g) * pr.width;
      const b = mix(1 - b0, 1, g) * pr.height, tp = mix(1 - b0 - h0, 0, g) * pr.height;
      const win = { left: pr.left + l, top: pr.top + tp, width: rr2 - l, height: b - tp };
      P.draw(renderer, 'market', pr, win, W, H, { pan: p, ignite: lin(p, 0.02, 0.78), feather: [0, Math.max(0, Math.min(H - pr.bottom, H * 0.16)) / pr.height] }, m);
      // the words sit behind the picture: cut out where the window is
      marketType.style.visibility = g > 0.999 ? 'hidden' : '';
      marketType.style.clipPath = g > 0.001 ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}px ${tp}px, ${rr2}px ${tp}px, ${rr2}px ${b}px, ${l}px ${b}px, ${l}px ${tp}px)` : '';
      if (p > 0.6) { level = 0.3; cut = 4000; }
    }
    // 04:10 the Strip: crane down into the street, walk it, the morning
    const tr = spot.strip.getBoundingClientRect();
    if (seen(tr)) {
      const p = progress(sec.strip);
      strip!.update(p, t, ptr, mothIn(tr, live));
      if (into(tr)) strip!.render();
      melt(tr);
      rainOver(tr, 1 - strip!.dawn.value * 0.5);
      if (tr.top < H * 0.5) { level = 0.55 - strip!.dawn.value * 0.2; cut = 13000; }
    }
  }

  // the moth, over everything
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  const mu = moth.material.uniforms;
  mu.uPos.value.set(mo.x, mo.y); mu.uSize.value = lite ? 0.14 : 0.18; mu.uRot.value = mo.rot;
  mu.uFlap.value = 0.08 + 0.66 * (0.5 + 0.5 * Math.sin(mo.ph));
  // on a touch screen it cannot be led, so it stays in the canyon it belongs to
  mu.uAlpha.value = (still ? 1 : ease(lin(t - start, 1.2, 2.4))) * (lite ? clamp(1 + hr.top / (H * 0.4)) : 1);
  renderer.autoClear = false;
  renderer.render(overlay, stage.camera);
  renderer.autoClear = true;

  rainSound(level, cut, t);
  if (!paused && t - start > 3 && !query.has('fixed') && document.visibilityState === 'visible') watchSpeed(dt);

  // words
  for (const r of reveals) {
    let show: boolean;
    if (r.hero) show = t - start > 1.7 && hr.bottom > H * 0.4;
    else if (r.show && r.pin) {
      const pr2 = r.pin.getBoundingClientRect(), p = progress(r.pin, pr2);
      show = pr2.top < H * 0.72 && pr2.bottom > H * 0.3 && p >= r.show[0] && p <= r.show[1];
    } else {
      const er = r.e.getBoundingClientRect();
      show = er.top < H * 0.86 && er.bottom > H * 0.08;
    }
    r.e.classList.toggle('on', show);
  }
  cue.style.opacity = String(1 - clamp(scrollY / (H * 0.08)));
  const y = scrollY + H * 0.5;
  const ci = marks.reduce((a, c, i) => (y >= c - H * 0.15 ? i : a), 0);
  railBtns.forEach((b, i) => b.classList.toggle('on', i === ci));
  railLine.style.setProperty('--p', String(clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - H))));
}

document.documentElement.classList.remove('pre');
requestAnimationFrame(frame);
(window as unknown as { __ah: object }).__ah = {
  go: (s: number) => lenis.scrollTo(s * H, { immediate: true, force: true }),
  at(s: number, t: number) { paused = true; lenis.scrollTo(s * H, { immediate: true, force: true }); step(t * 1000); },
  resume() { paused = false; },
  ready: () => ready,
  marks: () => marks.map((m) => +(m / H).toFixed(3)),
  length: () => +((document.documentElement.scrollHeight - H) / H).toFixed(3),
  bench(s: number, n = 60) {
    lenis.scrollTo(s * H, { immediate: true, force: true });
    const gl = renderer.getContext(); const px = new Uint8Array(4);
    let t0 = performance.now(); const t = t0;
    for (let i = 0; i < n; i++) { step(t + i * 16.7); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i === 4) t0 = performance.now(); }
    return +((performance.now() - t0) / (n - 5)).toFixed(2);
  },
};
