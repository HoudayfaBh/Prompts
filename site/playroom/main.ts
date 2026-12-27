// PLAYROOM: a collector's room, a lilac lounge in late daylight.
// One photograph of the room, and the collection standing in it as real 3D
// figures, seen through a camera matched to the photo.
// Hover a figure on the red shelf and it hops; pick it and it lifts off, spins
// once on an arc out into the room and lands on the plinth in the niche at full
// size, while the niche light turns to its colour and its small twin steps out
// from behind the plinth. The one it replaces flies home to its gap on the shelf.
import * as THREE from 'three';
import '@fontsource-variable/gabarito';
import '@fontsource-variable/newsreader/opsz-italic.css';
import { figureParts, HEIGHT } from './figure';
import { editions, shelfOrder, type Kit } from './editions';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}playroom/`, artBase = base;
const $ = <T extends Element>(q: string) => document.querySelector(q) as T;
const lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]playroom|public[\\/]playroom)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/playroom/');
  if (!mine) return new Promise<void>(() => {});
});

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const outBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));

// ------------------------------------------------------------- the plate --
// Where the photograph's camera stood, measured off the 2688 x 1520 plate.
const W = 2688, H = 1520, F = 1784, VP = [1344, 690] as const, EYE = 1.75;
const WALL = 5.6;                                       // the back wall, metres in front of the camera
const SHELF = { x0: 341, x1: 2314, front: 966, back: 946 };
const ARCH = { cx: 1340, cy: 367, r: 297, bottom: 890 }; // the niche's opening
const NICHE_BACK = 6.4, NICHE_FLOOR = 1.122, NICHE_HALF = 0.93;
const PLINTH = { half: 0.316, top: 1.625, front: 5.93, back: 6.38 };
const PLINTH_PX = { x0: 1240, x1: 1440, y0: 712, y1: 884, top: 722 }; // its box in the plate, and its top's centre
const CREAM = new THREE.Vector3(0.75, 0.48, 0.3);        // the niche's own light (225, 184, 149), linear
// the dried branch in the vase crosses in front of the shelf's right end
const BRANCH = { x0: 2030, x1: 2350, y0: 640, y1: 940 };

const shelfFront = ((VP[1] - SHELF.back) / (VP[1] - SHELF.front)) * WALL;
const shelfY = EYE + ((VP[1] - SHELF.front) / F) * shelfFront;
const shelfZ = -(shelfFront + WALL) / 2 + 0.03;
const xAt = (u: number, d: number) => ((u - VP[0]) / F) * d;
const shelfL = xAt(SHELF.x0, -shelfZ), shelfR = xAt(SHELF.x1, -shelfZ);
const STAGE = new THREE.Vector3(-0.05, PLINTH.top, -6.14);
const STAGE_H = 1.22, BIG_H = 0.42, SMALL_H = 0.29, TWIN_H = 0.3;
const STAGE_YAW = -0.38;
// the twin waits behind the big one's legs and steps out to the plinth's front corner
const TWIN_IN = new THREE.Vector3(0.0, PLINTH.top, -6.3), TWIN_OUT = new THREE.Vector3(0.21, PLINTH.top, -6.0);
// this room's niche colours, where the house ones would sink into the lilac wall
const WASH: Record<string, string> = { pearl: '#bfe3f2' };

// ------------------------------------------------------------------ scene --
const canvas = $<HTMLCanvasElement>('canvas.room');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = lite ? THREE.PCFShadowMap : THREE.VSMShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
camera.position.set(0, EYE, 0);
camera.updateMatrixWorld();

const loadTex = (src: string) => new THREE.TextureLoader().loadAsync(src);
const ART = ['willow', 'garden', 'memphis'];
const [plate, ...arts] = await Promise.all([
  loadTex(base + (lite ? 'room-lite.webp' : 'room.webp')),
  ...ART.map((n) => loadTex(`${artBase}art/${n}${lite ? '-lite' : ''}.webp`)),
]);
plate.colorSpace = THREE.SRGBColorSpace;
const art: Record<string, THREE.Texture> = {};
ART.forEach((n, i) => {
  const t = arts[i];
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; // mirrored, so any painting tiles without a seam
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  art[n] = t;
});

// The plate, with the niche relit in the chosen edition's colour: a wash that
// spreads out from the plinth and keeps the photograph's own shading.
const washFrom = new THREE.Vector4(1, 1, 1, 0), washTo = new THREE.Vector4(1, 1, 1, 0);
const plateMat = new THREE.ShaderMaterial({
  uniforms: {
    map: { value: plate }, uv0: { value: new THREE.Vector4(0, 0, 1, 1) },
    washFrom: { value: washFrom }, washTo: { value: washTo }, washT: { value: 1 }, cream: { value: CREAM },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv; uniform vec4 uv0;
    void main(){ vUv = mix(uv0.xy, uv0.zw, uv); gl_Position = vec4(position.xy, 0.99999, 1.0); }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D map;
    uniform vec4 washFrom, washTo; uniform float washT; uniform vec3 cream;
    const vec2 SIZE = vec2(${W}.0, ${H}.0);
    float arch(vec2 p){ // signed distance to the niche's opening, < 0 inside
      vec2 c = vec2(${ARCH.cx}.0, ${ARCH.cy}.0);
      float side = abs(p.x - c.x) - ${ARCH.r}.0;
      float top = p.y < c.y ? length(p - c) - ${ARCH.r}.0 : side;
      return max(max(top, side), p.y - ${ARCH.bottom}.0);
    }
    void main(){
      vec4 c = texture2D(map, vUv);
      vec2 p = vec2(vUv.x, 1.0 - vUv.y) * SIZE;
      float d = arch(p);
      float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      float plinth = step(${PLINTH_PX.x0}.0, p.x) * step(p.x, ${PLINTH_PX.x1}.0) * step(${PLINTH_PX.y0}.0, p.y) * step(p.y, ${PLINTH_PX.y1}.0);
      float m = smoothstep(2.0, -3.0, d) * smoothstep(0.06, 0.18, lum) * (1.0 - plinth);
      // the wash front grows out of the plinth top
      float front = washT * 1150.0;
      float k = smoothstep(front, front - 160.0, length(p - vec2(${ARCH.cx}.0, ${PLINTH_PX.top}.0)));
      vec4 w = mix(washFrom, washTo, k);
      // the cream's light, carried by the new colour
      float clum = dot(cream, vec3(0.2126, 0.7152, 0.0722));
      vec3 lit = w.rgb * (lum / clum);
      c.rgb = mix(c.rgb, lit, m * w.a * 0.92);
      // a touch of it spills onto the wall round the opening
      float spill = step(0.0, d) * exp(-d / 90.0) * 0.35 * w.a;
      c.rgb = mix(c.rgb, c.rgb * clamp(w.rgb / cream, 0.0, 2.5), spill);
      gl_FragColor = c;
      #include <colorspace_fragment>
    }`,
  depthWrite: false, depthTest: false,
});
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), plateMat);
bg.frustumCulled = false;
bg.renderOrder = -10;
scene.add(bg);

// The branch in the vase stands between us and the shelf's right end: the
// photograph's own branch is laid back over the figures there. A pixel is branch
// where it is darker or less blue than the plaster around it.
const branchMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: plate }, uv0: plateMat.uniforms.uv0 },
  vertexShader: plateMat.vertexShader,
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D map;
    const vec2 SIZE = vec2(${W}.0, ${H}.0);
    void main(){
      vec2 p = vec2(vUv.x, 1.0 - vUv.y) * SIZE;
      if (p.x < ${BRANCH.x0}.0 || p.x > ${BRANCH.x1}.0 || p.y < ${BRANCH.y0}.0 || p.y > ${BRANCH.y1}.0) discard;
      vec4 c = texture2D(map, vUv);
      vec3 g = pow(c.rgb, vec3(0.4545)); // measured in the photo's own 8-bit terms
      float bg = (g.b - g.g) * 255.0, lum = dot(g, vec3(0.2126, 0.7152, 0.0722));
      float wallBg = -99.0, wallLum = 0.0;
      for (int i = 0; i < 10; i++) {
        float a = float(i) * 0.6283;
        vec3 r = pow(texture2D(map, vUv + vec2(cos(a), sin(a)) * 13.0 / SIZE).rgb, vec3(0.4545));
        wallBg = max(wallBg, (r.b - r.g) * 255.0);
        wallLum = max(wallLum, dot(r, vec3(0.2126, 0.7152, 0.0722)));
      }
      float m = max(smoothstep(5.0, 13.0, wallBg - bg), smoothstep(0.06, 0.14, wallLum - lum));
      // soften the rectangle's own edges
      vec2 e = min(p - vec2(${BRANCH.x0}.0, ${BRANCH.y0}.0), vec2(${BRANCH.x1}.0, ${BRANCH.y1}.0) - p);
      m *= smoothstep(0.0, 12.0, min(e.x, e.y));
      if (m < 0.01) discard;
      gl_FragColor = vec4(c.rgb, m);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, depthTest: false,
});
const branch = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), branchMat);
branch.frustumCulled = false;
branch.renderOrder = 50;
scene.add(branch);

// Depth-only stand-ins for the photographed wall and plinth, so whatever is
// behind them is hidden: the twin steps out from behind the plinth, and a figure
// entering the niche is cut by its opening.
const hole = (() => {
  const s = new THREE.Shape();
  s.moveTo(-20, -5); s.lineTo(20, -5); s.lineTo(20, 12); s.lineTo(-20, 12); s.lineTo(-20, -5);
  const h = new THREE.Path();
  const k = WALL / F;
  const cx = (ARCH.cx - VP[0]) * k, cy = EYE + (VP[1] - ARCH.cy) * k, r = ARCH.r * k, by = EYE + (VP[1] - ARCH.bottom) * k;
  h.moveTo(cx - r, by); h.lineTo(cx + r, by); h.lineTo(cx + r, cy);
  h.absarc(cx, cy, r, 0, Math.PI, false);
  h.lineTo(cx - r, by);
  s.holes.push(h);
  return new THREE.ShapeGeometry(s, 48);
})();
const occ = new THREE.MeshBasicMaterial({ colorWrite: false });
const wallOcc = new THREE.Mesh(hole, occ);
wallOcc.position.z = -WALL;
const plinthOcc = new THREE.Mesh(new THREE.BoxGeometry(PLINTH.half * 2, PLINTH.top - NICHE_FLOOR, PLINTH.back - PLINTH.front), occ);
plinthOcc.position.set(0, (PLINTH.top + NICHE_FLOOR) / 2, -(PLINTH.front + PLINTH.back) / 2);
for (const o of [wallOcc, plinthOcc]) { o.renderOrder = -5; scene.add(o); }

// Reflections: the plate itself wrapped round the room, with a bright ceiling and
// a dark floor so gloss and metal have something to read.
{
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const c = cv.getContext('2d')!;
  const im = plate.image as HTMLImageElement;
  c.drawImage(im, 0, 0, im.width, im.height * 0.05, 0, 0, 1024, 150);
  c.drawImage(im, 0, im.height * 0.95, im.width, im.height * 0.05, 0, 362, 1024, 150);
  c.drawImage(im, 0, 0, im.width, im.height, 0, 120, 512, 290);
  c.save(); c.scale(-1, 1); c.drawImage(im, 0, 0, im.width, im.height, -1024, 120, 512, 290); c.restore();
  c.filter = 'blur(6px) contrast(1.45) saturate(0.85)'; c.drawImage(cv, 0, 0); c.filter = 'none';
  const gr = c.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, 'rgba(255,244,226,0.95)'); gr.addColorStop(0.22, 'rgba(255,244,226,0)');
  gr.addColorStop(0.72, 'rgba(40,18,40,0)'); gr.addColorStop(1, 'rgba(40,18,40,0.85)');
  c.fillStyle = gr; c.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(cv);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(t).texture;
  scene.environmentIntensity = 0.95;
  pm.dispose(); t.dispose();
}

// Light: late daylight from the window on the left, the paper lamp on the right, the niche's spot.
scene.add(new THREE.HemisphereLight(0xfff3ec, 0x8a5a7e, 0.62));
const key = new THREE.DirectionalLight(0xffe6c8, 1.9);
const mid = new THREE.Vector3((shelfL + shelfR) / 2, shelfY, shelfZ);
key.position.copy(mid).add(new THREE.Vector3(-5.5, 5, 3.2));
key.target.position.copy(mid);
key.castShadow = true;
key.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 512 : 1024);
key.shadow.radius = 7; key.shadow.blurSamples = 16;
key.shadow.bias = -0.0004;
Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 1.6, bottom: -1.6, near: 1, far: 16 });
key.shadow.camera.updateProjectionMatrix();
const fill = new THREE.DirectionalLight(0xffd2a8, 0.5);
fill.position.set(6, 3, -2);
scene.add(key, key.target, fill);

const spot = new THREE.SpotLight(0xfff0da, 21, 5, 0.42, 0.85, 1.3);
spot.position.set(0, 3.62, -5.95);
spot.target.position.set(0, PLINTH.top, -6.15);
spot.castShadow = true;
spot.shadow.mapSize.set(lite ? 512 : 1024, lite ? 512 : 1024);
spot.shadow.radius = 9; spot.shadow.blurSamples = 16;
spot.shadow.bias = -0.0004;
// the niche's own glow round the back of the figure: it takes the wash colour
const rimL = new THREE.PointLight(0xffe3b8, 1.6, 2.6, 1.6), rimR = rimL.clone();
rimL.position.set(-0.72, 2.6, -6.3); rimR.position.set(0.72, 2.2, -6.3);
scene.add(spot, spot.target, rimL, rimR);

// Shadow catchers: only the shadow is drawn, over the photograph.
// Each catcher listens to one light only: the lamp's shadows fall on the shelf and
// wall, the spot's inside the niche (the niche's reveals keep the lamp out).
const catcher = (w: number, h: number, opacity: number, only: 'lamp' | 'spot') => {
  const mat = new THREE.ShadowMaterial({ opacity, color: 0x2a0f2c });
  const drop = only === 'lamp' ? 'SPOT' : 'DIR';
  mat.onBeforeCompile = (sh) => {
    const chunk = THREE.ShaderChunk.shadowmask_pars_fragment.replaceAll(`NUM_${drop}_LIGHT_SHADOWS`, '0');
    sh.fragmentShader = sh.fragmentShader.replace('#include <shadowmask_pars_fragment>', chunk);
  };
  mat.customProgramCacheKey = () => only;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
};
const shelfTop = catcher(shelfR - shelfL, WALL - shelfFront, 0.42, 'lamp');
shelfTop.rotation.x = -Math.PI / 2;
shelfTop.position.set((shelfL + shelfR) / 2, shelfY + 0.001, -(shelfFront + WALL) / 2);
const wallC = catcher(12, 3.2, 0.3, 'lamp');
wallC.position.set(0, shelfY + 1.4, -WALL + 0.002);
const plinthTop = catcher(PLINTH.half * 2, PLINTH.back - PLINTH.front, 0.42, 'spot');
plinthTop.rotation.x = -Math.PI / 2;
plinthTop.position.set(0, PLINTH.top + 0.001, -(PLINTH.front + PLINTH.back) / 2);
const nicheFloor = catcher(NICHE_HALF * 2, NICHE_BACK - WALL, 0.4, 'spot');
nicheFloor.rotation.x = -Math.PI / 2;
nicheFloor.position.set(0, NICHE_FLOOR + 0.001, -(WALL + NICHE_BACK) / 2);
const nicheBack = catcher(NICHE_HALF * 2, 3, 0.22, 'spot');
nicheBack.position.set(0, NICHE_FLOOR + 1.5, -NICHE_BACK + 0.002);

// --------------------------------------------------------------- figures --
const parts = figureParts(lite);
const kit: Kit = { aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()), art, lite };
const contact = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(36,10,34,0.6)'); g.addColorStop(0.45, 'rgba(36,10,34,0.2)'); g.addColorStop(1, 'rgba(36,10,34,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
})();
const hitGeo = new THREE.BoxGeometry(0.72, 1.12, 0.6).translate(0, 0.53, 0);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

const build = (n: number) => {
  const m = editions[n].make(kit);
  const root = new THREE.Group();           // the feet, in the room
  const body = new THREE.Group();           // yaw, squash, hop
  for (const k of ['head', 'body', 'limbs', 'ears'] as const) {
    const mesh = new THREE.Mesh(parts[k], m[k]);
    mesh.castShadow = true;
    body.add(mesh);
  }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.44), new THREE.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false, opacity: 0.85 }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.003; blob.renderOrder = 1;
  root.add(body, blob);
  const hit = new THREE.Mesh(hitGeo, hitMat);
  hit.userData.n = n;
  body.add(hit);
  scene.add(root);
  return { root, body, blob, hit };
};
type Built = ReturnType<typeof build>;

interface Fig extends Built {
  n: number; slot: THREE.Vector3; h: number; restYaw: number;
  where: 'shelf' | 'stage' | 'up' | 'down';
  t: number; dur: number; fromP: THREE.Vector3; fromS: number; fromYaw: number; toYaw: number;
  hop: number; land: number; yaw: number;
}
const N = editions.length;
const figs: Fig[] = new Array(N);
const span = shelfR - shelfL - 0.44;
shelfOrder.forEach((n, i) => {
  const e = editions[n];
  const slot = new THREE.Vector3(shelfL + 0.22 + (span * (i + 0.5)) / shelfOrder.length, shelfY, shelfZ);
  const restYaw = [0.14, -0.08, 0.05, -0.16, 0.1, -0.04][i % 6];
  figs[n] = { n, slot, h: e.big ? BIG_H : SMALL_H, restYaw, ...build(n), where: 'shelf', t: 0, dur: 1, fromP: new THREE.Vector3(), fromS: 1, fromYaw: 0, toYaw: 0, hop: 0, land: 1, yaw: restYaw };
});
const hits = figs.map((f) => f.hit);

// the small twin that steps out beside the one on the plinth
const twin = { n: -1, out: 0, target: 0, at: 0 };
const twins: Built[] = [];
const twinOf = (n: number) => (twins[n] ??= (() => { const t = build(n); t.root.visible = false; t.root.scale.setScalar(TWIN_H / HEIGHT); t.hit.removeFromParent(); return t; })());

// ---------------------------------------------------------------- framing --
let s = 1, ox = 0, oy = 0, vw = 1, vh = 1, dirty = true;
let pan = 0, panTo = 0, panMax = 0;    // plate pixels, for screens narrower than the shelf
function frame() {
  // the canvas's own box: it follows the window, also while a phone's address bar comes and goes
  vw = innerWidth; vh = canvas.clientHeight;
  renderer.setSize(vw, vh, false);
  s = Math.max(vw / W, vh / H);
  panMax = Math.max(0, (2400 - 260 - vw / s) / 2);
  pan = clamp(pan, -panMax, panMax); panTo = clamp(panTo, -panMax, panMax);
  document.documentElement.style.setProperty('--s', String(s));
  place();
}
function place() {
  ox = (vw - W * s) / 2 - pan * s;
  oy = (vh - H * s) / 2;
  plateMat.uniforms.uv0.value.set(-ox / (W * s), 1 - (vh - oy) / (H * s), (vw - ox) / (W * s), 1 + oy / (H * s));
  const n = 0.05;
  const toX = (px: number) => (((px - ox) / s - VP[0]) / F) * n;
  const toY = (py: number) => ((VP[1] - (py - oy) / s) / F) * n;
  camera.projectionMatrix.makePerspective(toX(0), toX(vw), toY(0), toY(vh), n, 40);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  // the wall text is pinned to places on the wall
  const css = document.documentElement.style;
  css.setProperty('--ox', `${ox}px`); css.setProperty('--oy', `${oy}px`);
  dirty = true;
}
addEventListener('resize', frame);

// ---------------------------------------------------------------- the UI --
const ui = {
  kick: $<HTMLElement>('.title .kick'), name: $<HTMLElement>('.title h2'), no: $<HTMLElement>('.title .no'),
  label: $<HTMLElement>('.label'), tip: $<HTMLElement>('.tip'), count: $<HTMLElement>('.count b'),
  index: $<HTMLElement>('.index'),
};
const pad = (n: number) => String(n).padStart(2, '0');
const letters = (el: HTMLElement, text: string) => {
  el.innerHTML = '';
  let i = 0;
  text.split(' ').forEach((word, wi, ws) => {
    const w = document.createElement('span'); w.className = 'w';
    for (const ch of word) { const c = document.createElement('span'); c.className = 'c'; c.textContent = ch; c.style.setProperty('--i', String(i++)); w.append(c); }
    el.append(w);
    if (wi < ws.length - 1) el.append(' ');
  });
  el.setAttribute('aria-label', text);
};
let textTimer = 0;
function writeWall(n: number, now = false) {
  const e = editions[n];
  const pos = shelfOrder.indexOf(n) + 1;
  for (const b of ui.index.querySelectorAll<HTMLElement>('button')) b.classList.toggle('on', Number(b.dataset.n) === n);
  const put = () => {
    ui.kick.textContent = e.by === 'PLAYROOM' ? 'The house edition' : e.by;
    letters(ui.name, e.name);
    ui.no.textContent = `No. ${pad(pos)} of ${N}`;
    ui.label.innerHTML = `<p class="t"><i>${e.name}</i>, ${e.year}</p><p class="b">${e.by}</p><p>${e.medium}.</p><p>${e.run}.</p>`;
    ui.count.textContent = pad(pos);
    document.body.classList.remove('swap');
  };
  clearTimeout(textTimer);
  if (now) return put();
  document.body.classList.add('swap');
  textTimer = window.setTimeout(put, calm ? 0 : 560);
}
// the index: every edition by name; pointing at one makes it hop on the shelf
let listHover = -1;
shelfOrder.forEach((n, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.n = String(n);
  b.innerHTML = `<span>${pad(i + 1)}</span><b>${editions[n].name}</b><em>${editions[n].by}</em>`;
  b.addEventListener('pointerenter', () => { listHover = n; dirty = true; });
  b.addEventListener('pointerleave', () => { if (listHover === n) listHover = -1; dirty = true; });
  b.addEventListener('click', () => { setMode('shelf'); select(n); });
  ui.index.append(b);
});
const setMode = (m: 'shelf' | 'index') => {
  document.body.classList.toggle('listing', m === 'index');
  for (const b of document.querySelectorAll<HTMLElement>('.mode button')) {
    b.classList.toggle('on', b.dataset.m === m);
    b.setAttribute('aria-pressed', String(b.dataset.m === m));
  }
  if (m === 'shelf') listHover = -1;
};
for (const b of document.querySelectorAll<HTMLElement>('.mode button')) b.addEventListener('click', () => setMode(b.dataset.m as 'shelf' | 'index'));

// --------------------------------------------------------------- choosing --
let current = editions.findIndex((e) => e.id === 'house');
let pending = -1, busyUntil = 0, time = 0, washStart = -10, tall = false;
const clock = new THREE.Timer();
const washOf = (n: number) => {
  const w = WASH[editions[n].id] ?? editions[n].wash;
  if (!w) return new THREE.Vector4(CREAM.x, CREAM.y, CREAM.z, 0);
  const c = new THREE.Color(w); // linear, like the plate in the shader
  return new THREE.Vector4(c.r, c.g, c.b, 1);
};
const washNow = () => washFrom.clone().lerp(washTo, clamp((time - washStart) / 0.95));
const rimColor = new THREE.Color(0xffe3b8), rimTo = new THREE.Color(0xffe3b8);

function select(n: number) {
  if (n === current || n < 0) return;
  if (time < busyUntil) { pending = n; return; }
  const old = figs[current], nu = figs[n];
  twin.target = 0; // the old twin ducks back behind the plinth first
  old.where = 'down'; old.t = time + (calm ? 0 : 0.12); old.dur = calm ? 0.01 : 1.15;
  old.fromP.copy(old.root.position); old.fromS = old.root.scale.x; old.fromYaw = old.yaw; old.toYaw = old.restYaw - Math.PI * 2;
  nu.where = 'up'; nu.t = time; nu.dur = calm ? 0.01 : 1.45;
  nu.fromP.copy(nu.root.position); nu.fromS = nu.root.scale.x; nu.fromYaw = nu.yaw; nu.toYaw = STAGE_YAW + Math.PI * 2;
  stageSpin = 0; stageVel = 0;
  const w = washNow();
  washFrom.copy(w); washTo.copy(washOf(n)); washStart = time + (calm ? 0 : 0.55);
  rimTo.set(WASH[editions[n].id] ?? (editions[n].wash || '#ffe3b8'));
  current = n;
  busyUntil = time + (calm ? 0.05 : 0.9);
  writeWall(n);
  if (tall) panTo = 0;
  dirty = true;
}
const step = (d: number) => {
  const i = shelfOrder.indexOf(current);
  select(shelfOrder[(i + d + N) % N]);
};
$('.prev').addEventListener('click', () => step(-1));
$('.next').addEventListener('click', () => step(1));
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Escape') setMode('shelf');
});
let wheelAcc = 0, wheelAt = 0;
addEventListener('wheel', (e) => {
  if (document.body.classList.contains('listing')) return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (performance.now() - wheelAt > 260) wheelAcc = 0;
  wheelAt = performance.now();
  wheelAcc += d;
  if (Math.abs(wheelAcc) > 70 && time >= busyUntil) { step(Math.sign(wheelAcc)); wheelAcc = 0; }
}, { passive: true });

// --------------------------------------------------------------- pointer --
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2(-9, -9);
let hover = -1, overStage = false, px = 0, lastX = 0;
let down: { x: number; pan: number; spin: number; onStage: boolean; moved: boolean } | null = null;
let stageSpin = 0, stageVel = 0, stageLook = 0;
const pick = () => {
  ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects(hits, false)[0];
  return h ? (h.object.userData.n as number) : -1;
};
const stageBox = () => { // the stage figure's rough box on screen
  const a = STAGE.clone().add(new THREE.Vector3(-0.42, 0, 0)).project(camera), b = STAGE.clone().add(new THREE.Vector3(0.42, STAGE_H, 0)).project(camera);
  return { x0: (a.x + 1) / 2 * vw, x1: (b.x + 1) / 2 * vw, y0: (1 - b.y) / 2 * vh, y1: (1 - a.y) / 2 * vh };
};
const setNdc = (e: PointerEvent) => ndc.set((e.clientX / vw) * 2 - 1, -(e.clientY / vh) * 2 + 1);
canvas.addEventListener('pointermove', (e) => {
  setNdc(e);
  px = e.clientX;
  const sb = stageBox();
  overStage = e.clientX > sb.x0 - 40 && e.clientX < sb.x1 + 40 && e.clientY > sb.y0 - 20 && e.clientY < sb.y1;
  if (down) {
    const dx = e.clientX - down.x;
    if (Math.abs(dx) > 6) down.moved = true;
    if (down.onStage) { stageSpin = down.spin + dx * 0.012; stageVel = (e.clientX - lastX) * 0.72; }
    else if (panMax > 0) panTo = clamp(down.pan - dx / s, -panMax, panMax);
    lastX = e.clientX;
  }
  if (e.pointerType === 'mouse') {
    const n = down ? -1 : pick();
    hover = n !== -1 && figs[n].where === 'shelf' ? n : -1;
    canvas.style.cursor = hover !== -1 ? 'pointer' : overStage ? (down ? 'grabbing' : 'grab') : '';
  }
  dirty = true;
});
canvas.addEventListener('pointerleave', () => { hover = -1; overStage = false; dirty = true; });
canvas.addEventListener('pointerdown', (e) => {
  setNdc(e);
  const sb = stageBox();
  const onStage = e.clientX > sb.x0 && e.clientX < sb.x1 && e.clientY > sb.y0 && e.clientY < sb.y1 && pick() === -1;
  down = { x: e.clientX, pan: panTo, spin: stageSpin, onStage, moved: false };
  lastX = e.clientX;
  canvas.setPointerCapture(e.pointerId);
  if (onStage) canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointerup', (e) => {
  const d = down; down = null;
  if (!d) return;
  if (d.onStage) canvas.style.cursor = 'grab';
  if (d.moved) return;
  setNdc(e);
  const n = pick();
  if (n !== -1 && figs[n].where === 'shelf') { hover = -1; select(n); }
});

// ------------------------------------------------------------------ loop --
const INTRO = 0.15;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const bez = (a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number, out: THREE.Vector3) =>
  out.copy(a).multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * (1 - t) * t).addScaledVector(b, t * t);
const blobOpacity = (f: Built, o: number) => { (f.blob.material as THREE.MeshBasicMaterial).opacity = o; };

function tick() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 1 / 20);
  time += dt;
  let moving = dirty;
  dirty = false;

  if (Math.abs(panTo - pan) > 0.05) { pan = damp(pan, panTo, 7, dt); place(); moving = true; }

  for (const f of figs) {
    const s0 = f.h / HEIGHT;
    if (f.where === 'shelf') {
      // the arrival: every figure drops onto the shelf, from the middle outward
      const k = calm ? 1 : clamp((time - INTRO - Math.abs(shelfOrder.indexOf(f.n) - 8) * 0.05) / 0.5);
      if (k < 1) moving = true;
      const up = (1 - outBack(k)) * 0.35;
      const target = f.n === hover || f.n === listHover ? 1 : 0;
      const h0 = f.hop, y0 = f.yaw;
      f.hop = damp(f.hop, target, 14, dt);
      f.yaw = damp(f.yaw, target ? 0 : f.restYaw, 9, dt);
      f.land = Math.min(1, f.land + dt / 0.35);
      if (Math.abs(f.hop - h0) > 1e-4 || Math.abs(f.yaw - y0) > 1e-4 || f.land < 1) moving = true;
      const squash = 1 - Math.sin(f.land * Math.PI) * 0.09;
      f.root.position.copy(f.slot);
      f.root.scale.setScalar(s0);
      f.body.position.y = (f.hop * 0.065 + up) / s0;
      f.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      f.body.rotation.y = f.yaw;
      blobOpacity(f, 0.85 * (1 - f.hop * 0.45) * k);
      f.root.visible = k > 0;
      f.blob.visible = true;
    } else if (f.where === 'up' || f.where === 'down') {
      moving = true;
      const k = clamp((time - f.t) / f.dur);
      const e = inOut(k);
      const up = f.where === 'up';
      const toP = up ? STAGE : f.slot;
      const toS = (up ? STAGE_H : f.h) / HEIGHT;
      // an arc out into the room, towards you: high on the way up, lower on the way home
      tmp.copy(f.fromP).lerp(toP, 0.5);
      tmp.y = Math.max(f.fromP.y, toP.y) + (up ? 0.55 : 0.3);
      tmp.z += up ? 1.25 : 0.85;
      if (!up) tmp.x += f.slot.x > 0 ? -0.25 : 0.25;
      bez(f.fromP, tmp, toP, e, tmp2);
      f.root.position.copy(tmp2);
      // grows late on the way up, shrinks early on the way home
      const ks = up ? Math.pow(e, 1.4) : 1 - Math.pow(1 - e, 1.4);
      f.root.scale.setScalar(lerp(f.fromS, toS, ks));
      f.yaw = lerp(f.fromYaw, f.toYaw, outCubic(k));
      f.body.rotation.y = f.yaw;
      f.body.position.y = 0;
      f.body.scale.set(1, 1, 1);
      f.blob.visible = k > 0.9;
      blobOpacity(f, 0.85 * clamp((k - 0.9) / 0.1));
      if (k >= 1) {
        f.where = up ? 'stage' : 'shelf';
        f.land = 0; f.hop = 0;
        f.yaw = up ? STAGE_YAW : f.restYaw;
        if (up) { twin.n = f.n; twin.target = 1; twin.at = time + (calm ? 0 : 0.3); }
      }
    } else { // on the plinth
      f.root.position.copy(STAGE);
      f.root.scale.setScalar(STAGE_H / HEIGHT);
      f.land = Math.min(1, f.land + dt / 0.45);
      const squash = 1 - Math.sin(f.land * Math.PI) * 0.06 * (1 - f.land * 0.5);
      f.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      f.body.position.y = 0;
      // it turns with the pointer while you're over it; a drag spins it, then it settles
      const look = overStage && !down ? clamp((px - vw / 2) / (vw * 0.18), -1, 1) * 0.9 : 0;
      stageLook = damp(stageLook, look, 5, dt);
      if (!down) {
        stageSpin += stageVel * dt;
        stageVel = damp(stageVel, 0, 2.2, dt);
        if (Math.abs(stageVel) < 0.4) stageSpin = damp(stageSpin, Math.round(stageSpin / (Math.PI * 2)) * Math.PI * 2, 2.4, dt);
      }
      const y = STAGE_YAW + stageLook + stageSpin;
      if (Math.abs(y - f.yaw) > 1e-4 || f.land < 1) moving = true;
      f.yaw = y;
      f.body.rotation.y = y;
      f.blob.visible = true;
      blobOpacity(f, 0.85);
    }
  }

  // the twin steps out from behind the plinth, or ducks back
  if (twin.n !== -1) {
    const t = twinOf(twin.n);
    for (const [i, g] of twins.entries()) if (g && i !== twin.n) g.root.visible = false;
    const goal = twin.target && time > twin.at ? 1 : 0;
    const o = twin.out;
    twin.out = goal ? Math.min(1, twin.out + dt / 0.75) : Math.max(0, twin.out - dt / 0.22);
    if (o !== twin.out) moving = true;
    const k = goal ? outCubic(twin.out) : twin.out;
    t.root.visible = twin.out > 0;
    t.root.position.lerpVectors(TWIN_IN, TWIN_OUT, k);
    const hop = goal ? Math.sin(clamp(twin.out * 1.3) * Math.PI) * 0.09 : 0;
    t.body.position.y = hop / (TWIN_H / HEIGHT);
    t.body.rotation.y = lerp(1.1, -0.42, k);
    blobOpacity(t, 0.85 * (1 - hop * 4));
  }

  // the niche's colour
  const wk = clamp((time - washStart) / 0.95);
  if (wk > 0 && wk < 1) moving = true;
  plateMat.uniforms.washT.value = calm ? (wk > 0 ? 1 : 0) : inOut(wk);
  if (!rimColor.equals(rimTo)) {
    rimColor.lerp(rimTo, 1 - Math.exp(-3 * dt));
    rimL.color.copy(rimColor); rimR.color.copy(rimColor);
  }

  // the hover label, above the figure
  const tipN = hover !== -1 ? hover : listHover;
  if (tipN !== -1 && figs[tipN].where === 'shelf') {
    const f = figs[tipN];
    tmp.copy(f.slot); tmp.y += f.h * 1.06 + 0.075; tmp.project(camera);
    ui.tip.style.transform = `translate(${((tmp.x + 1) / 2) * vw}px, ${((1 - tmp.y) / 2) * vh}px) translate(-50%, -100%)`;
    if (ui.tip.dataset.n !== String(tipN)) {
      ui.tip.dataset.n = String(tipN);
      ui.tip.innerHTML = `<b>${editions[tipN].name}</b><span>${editions[tipN].by}</span>`;
    }
    ui.tip.classList.add('on');
  } else ui.tip.classList.remove('on');

  if (pending !== -1 && time >= busyUntil) { const p = pending; pending = -1; select(p); }

  if (moving) {
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }
}

// ------------------------------------------------------------------ start --
const tallQ = matchMedia('(max-aspect-ratio: 21/20)');
tall = tallQ.matches;
tallQ.addEventListener('change', (e) => { tall = e.matches; });
frame();
{ // the house edition opens the room, on the plinth, its twin stepping out
  const f = figs[current];
  f.where = 'stage'; f.yaw = STAGE_YAW; f.land = 1;
  twin.n = current; twin.target = 1; twin.at = 0.75;
  writeWall(current, true);
}
// compile everything and upload every texture before the first visible frame
for (const n of shelfOrder) twinOf(n).root.visible = true;
renderer.compile(scene, camera);
for (const t of twins) t.root.visible = false;
renderer.setAnimationLoop(tick);
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('boot')));
// for checks in development
if (import.meta.env.DEV) (window as unknown as { playroom: object }).playroom = { select, figs, step, setMode, renderer, scene, camera, get time() { return time; } };
