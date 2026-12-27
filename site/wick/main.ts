// WICK: a scent house of thirteen candles, in one evening room. The room is a
// photograph; the candles are 3D, seen through a camera matched to it. Pick a
// candle on the brass shelf and it glides into the niche, a struck match lights
// it, and the room's lamps dim to candle light. The one it replaces is snuffed,
// smokes, and goes home to its gap. Click the flame to blow it out.
import * as THREE from 'three';
import '@fontsource/gloock';
import '@fontsource-variable/instrument-sans';
import { scents, shelfOrder } from './scents';
import type { Candle, Kit } from './candle';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}wick/`;
const $ = <T extends Element>(q: string) => document.querySelector(q) as T;
const lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]wick|public[\\/]wick)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/wick/');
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
const W = 2688, H = 1520, F = 1784, VP = [1331, 738] as const, EYE = 1.7;
const WALL = 5.6;
const SHELF = { x0: 344, x1: 2314, front: 980, back: 969 };
const ARCH = { cx: 1330, cy: 386, r: 317, bottom: 929 };
const NICHE_FLOOR = 1.097;
const PLINTH = { half: 0.285, top: 1.6205, front: 5.91, back: 6.48 };

const shelfFront = ((VP[1] - SHELF.back) / (VP[1] - SHELF.front)) * WALL;
const shelfY = EYE + ((VP[1] - SHELF.front) / F) * shelfFront;
const shelfZ = -(shelfFront + WALL) / 2 + 0.02;
const xAt = (u: number, d: number) => ((u - VP[0]) / F) * d;
const shelfL = xAt(SHELF.x0, -shelfZ), shelfR = xAt(SHELF.x1, -shelfZ);
const STAGE = new THREE.Vector3(0, PLINTH.top, -6.2);
const SHELF_UNIT = 0.29, STAGE_UNIT = 0.62;              // metres per candle unit, on the shelf and on the plinth
const STAGE_R = 0.27;                                   // widest a candle may stand on the plinth
const STAGE_YAW = -0.16;
const toPx = (v: THREE.Vector3) => new THREE.Vector2(VP[0] + (F * v.x) / -v.z, VP[1] - (F * (v.y - EYE)) / -v.z);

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

const [plate] = await Promise.all([
  new THREE.TextureLoader().loadAsync(base + (lite ? 'room-lite.webp' : 'room.webp')),
  document.fonts.load('400 40px Gloock'), document.fonts.load('600 40px "Instrument Sans Variable"'), document.fonts.load('italic 500 40px "Instrument Sans Variable"'),
]);
plate.colorSpace = THREE.SRGBColorSpace;

// The plate, relit. `dim` turns the room's lamps down (bright sources keep an
// ember of orange, like a dimmed bulb); `flame` is the candle in the niche,
// lighting the niche from where its flame stands and spilling onto the shelf.
const U = {
  map: { value: plate }, uv0: { value: new THREE.Vector4(0, 0, 1, 1) },
  dim: { value: 0 }, flame: { value: 0 }, flamePx: { value: new THREE.Vector2(1330, 700) },
};
const plateMat = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: /* glsl */`
    varying vec2 vUv; uniform vec4 uv0;
    void main(){ vUv = mix(uv0.xy, uv0.zw, uv); gl_Position = vec4(position.xy, 0.99999, 1.0); }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D map;
    uniform float dim, flame; uniform vec2 flamePx;
    const vec2 SIZE = vec2(${W}.0, ${H}.0);
    float arch(vec2 p){
      vec2 c = vec2(${ARCH.cx}.0, ${ARCH.cy}.0);
      float side = abs(p.x - c.x) - ${ARCH.r}.0;
      float top = p.y < c.y ? length(p - c) - ${ARCH.r}.0 : side;
      return max(max(top, side), p.y - ${ARCH.bottom}.0);
    }
    void main(){
      vec4 c = texture2D(map, vUv);
      vec2 p = vec2(vUv.x, 1.0 - vUv.y) * SIZE;
      float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      // the lamps turned down
      float inside = smoothstep(3.0, -3.0, arch(p));
      // light sources keep an ember; the niche's hidden light simply goes down
      float hot = smoothstep(0.42, 0.95, lum) * (1.0 - inside * 0.9);
      vec3 low = mix(vec3(0.15, 0.12, 0.125), vec3(0.66, 0.3, 0.08), hot);
      vec3 col = c.rgb * mix(vec3(1.0), low, dim);
      // the candle: the niche lit from its flame
      vec2 q = (p - flamePx) * vec2(1.0, 1.2);
      float r = length(q) / 400.0;
      float L = inside / (1.0 + r * r * 5.5);
      // the plinth's front faces us, away from the flame: it takes less
      float front = step(1238.0, p.x) * step(p.x, 1424.0) * step(772.0, p.y) * step(p.y, 925.0);
      L *= 1.0 - front * 0.55;
      // a little reaches out over the shelf below the opening
      float shelf = smoothstep(952.0, 966.0, p.y) * smoothstep(1000.0, 980.0, p.y);
      float dx = (p.x - flamePx.x) / 520.0;
      L += shelf * exp(-dx * dx) * 0.55;
      col += c.rgb * vec3(1.15, 0.68, 0.34) * L * flame * 1.05;
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
  depthWrite: false, depthTest: false,
});
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), plateMat);
bg.frustumCulled = false;
bg.renderOrder = -10;
scene.add(bg);

// Depth-only stand-ins for the wall (with the arch cut out) and the plinth.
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

// Reflections: the plate wrapped round the room, bright above and dark below.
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
  gr.addColorStop(0.72, 'rgba(26,10,10,0)'); gr.addColorStop(1, 'rgba(26,10,10,0.9)');
  c.fillStyle = gr; c.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(cv);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(t).texture;
  pm.dispose(); t.dispose();
}

// Light: the room's lamps (which dim), the niche's hidden light, and the flame.
const hemi = new THREE.HemisphereLight(0xffeedd, 0x5a2a22, 0.42);
const key = new THREE.DirectionalLight(0xffd6a6, 1.5);
const mid = new THREE.Vector3((shelfL + shelfR) / 2, shelfY, shelfZ);
key.position.copy(mid).add(new THREE.Vector3(-5.5, 5, 3.2));
key.target.position.copy(mid);
key.castShadow = true;
key.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 512 : 1024);
key.shadow.radius = 7; key.shadow.blurSamples = 16;
key.shadow.bias = -0.0004;
Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 1.6, bottom: -1.6, near: 1, far: 16 });
key.shadow.camera.updateProjectionMatrix();
const fill = new THREE.DirectionalLight(0xffc999, 0.5);
fill.position.set(6, 3, -2);
const nicheLight = new THREE.SpotLight(0xfff0da, 26, 5, 0.5, 0.9, 1.3);
nicheLight.position.set(0, 3.75, -5.95);
nicheLight.target.position.set(0, PLINTH.top, -6.25);
// the flame's own light; its position follows the lit candle's flame
const flameLight = new THREE.PointLight(0xff9a45, 0, 6, 1.7);
// what the flame throws out of the niche, down onto the shelf: aimed forward, so the candle behind it stays out
const shelfLight = new THREE.SpotLight(0xff9a45, 0, 3, 0.75, 1, 1.6);
shelfLight.position.set(0, 1.95, -6.0);
shelfLight.target.position.set(0, shelfY, -5.3);
scene.add(shelfLight.target);
scene.add(hemi, key, key.target, fill, nicheLight, nicheLight.target, flameLight, shelfLight);
const LAMP = { hemi: hemi.intensity, key: key.intensity, fill: fill.intensity, niche: nicheLight.intensity, env: 0.95 };

// Shadow catchers: only the lamp's shadows, on the shelf and wall.
const catcher = (w: number, h: number, opacity: number) => {
  // no depth: the wall catcher spans the niche's opening, and flames and smoke stand behind it
  const mat = new THREE.ShadowMaterial({ opacity, color: 0x1c0605, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
};
const shelfTop = catcher(shelfR - shelfL, WALL - shelfFront, 0.42);
shelfTop.rotation.x = -Math.PI / 2;
shelfTop.position.set((shelfL + shelfR) / 2, shelfY + 0.001, -(shelfFront + WALL) / 2);
const wallC = catcher(12, 3.2, 0.3);
wallC.position.set(0, shelfY + 1.4, -WALL + 0.002);
const catchers = [shelfTop, wallC].map((m) => ({ m: m.material as THREE.ShadowMaterial, o: (m.material as THREE.ShadowMaterial).opacity }));

// ------------------------------------------------------------- the flame --
// A flame is a camera-facing card: a teardrop that sways more towards its tip,
// white at the core, gold, then orange, with a blue root; plus a soft halo.
const flameMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uAmt: { value: 0 }, uSeed: { value: 0 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform float uT, uAmt, uSeed;
    float n(float x){ return sin(x) * 0.5 + sin(x * 2.31 + 1.7) * 0.3 + sin(x * 5.13 + 0.4) * 0.2; }
    void main(){
      float y = vUv.y;
      float t = uT + uSeed * 17.0;
      float top = 0.94 * (0.9 + 0.1 * n(t * 7.0)) * (0.35 + 0.65 * uAmt);
      float sway = n(t * 2.7) * 0.05 * y * y + n(t * 11.0) * 0.012 * y;
      float x = vUv.x - 0.5 - sway;
      float yb = 0.26 * top;
      float wid = y < yb ? 0.17 * sqrt(max(y, 0.0) / yb) : 0.17 * pow(max(1.0 - (y - yb) / max(top - yb, 1e-3), 0.0), 1.25);
      float d = abs(x) / max(wid, 1e-4);
      float body = (1.0 - smoothstep(0.55, 1.0, d)) * step(0.015, y) * step(y, top);
      float core = (1.0 - smoothstep(0.0, 0.62, d)) * smoothstep(0.03, 0.12, y) * (1.0 - smoothstep(0.25, 0.62, y / top));
      vec3 col = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.78, 0.38), smoothstep(0.85, 0.2, d) * smoothstep(1.0, 0.35, y / top));
      col = mix(col, vec3(1.0, 0.97, 0.9), core);
      float root = (1.0 - smoothstep(0.0, 0.16, y)) * smoothstep(0.2, 0.9, d);
      col = mix(col, vec3(0.28, 0.42, 1.0), root * 0.8);
      float a = body * (0.55 + 0.45 * core) * (1.0 - root * 0.4) * uAmt;
      // partly covers what is behind it, so the flame reads even against the cream niche
      gl_FragColor = vec4(col * a * 1.2, a * 0.5);
    }`,
  transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
});
const haloMat = new THREE.ShaderMaterial({
  uniforms: { uAmt: { value: 0 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform float uAmt;
    void main(){
      vec2 p = (vUv - 0.5) * vec2(1.0, 1.25);
      float r = length(p);
      float a = (exp(-r * r * 38.0) * 0.55 + exp(-r * r * 9.0) * 0.18) * uAmt;
      gl_FragColor = vec4(vec3(1.0, 0.6, 0.26) * a, a);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const haloCard = new THREE.PlaneGeometry(1, 1);
interface Flame { root: THREE.Group; body: THREE.Mesh; halo: THREE.Mesh; mat: THREE.ShaderMaterial; hmat: THREE.ShaderMaterial }
const makeFlame = (seed: number): Flame => {
  const mat = flameMat.clone(), hmat = haloMat.clone();
  mat.uniforms.uSeed.value = seed;
  const body = new THREE.Mesh(card, mat), halo = new THREE.Mesh(haloCard, hmat);
  body.renderOrder = 20; halo.renderOrder = 19;
  const root = new THREE.Group();
  root.add(halo, body);
  root.visible = false;
  scene.add(root);
  return { root, body, halo, mat, hmat };
};
// place a flame of height h (metres) with its root at p, facing the camera
const setFlame = (f: Flame, p: THREE.Vector3, h: number, amt: number, t: number) => {
  f.root.visible = amt > 0.002;
  if (!f.root.visible) return;
  f.root.position.copy(p);
  f.root.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
  f.body.scale.set(h * 0.95, h, 1);
  f.halo.scale.setScalar(h * 3.2);
  f.halo.position.y = h * 0.4;
  f.mat.uniforms.uT.value = t; f.mat.uniforms.uAmt.value = amt;
  f.hmat.uniforms.uAmt.value = amt;
};

// ------------------------------------------------------------- the smoke --
// One pool of soft particles: a thin curl from a snuffed wick, a puff from the match.
const SMOKE = lite ? 90 : 180;
const smoke = {
  pos: new Float32Array(SMOKE * 3), a: new Float32Array(SMOKE), size: new Float32Array(SMOKE),
  born: new Float32Array(SMOKE).fill(-99), life: new Float32Array(SMOKE), o: new Float32Array(SMOKE * 3), ph: new Float32Array(SMOKE), k: new Float32Array(SMOKE), next: 0,
};
const smokeGeo = new THREE.BufferGeometry();
smokeGeo.setAttribute('position', new THREE.BufferAttribute(smoke.pos, 3));
smokeGeo.setAttribute('aA', new THREE.BufferAttribute(smoke.a, 1));
smokeGeo.setAttribute('aS', new THREE.BufferAttribute(smoke.size, 1));
const smokeMat = new THREE.ShaderMaterial({
  uniforms: { uPx: { value: 1000 }, uLight: { value: new THREE.Color(0.8, 0.74, 0.68) } },
  vertexShader: /* glsl */`
    attribute float aA, aS; varying float vA; uniform float uPx;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aA; gl_PointSize = aS * uPx / -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */`
    varying float vA; uniform vec3 uLight;
    void main(){ vec2 p = gl_PointCoord - 0.5; float a = exp(-dot(p, p) * 14.0) * vA; if (a < 0.003) discard; gl_FragColor = vec4(uLight, a); }`,
  transparent: true, depthWrite: false,
});
const smokePts = new THREE.Points(smokeGeo, smokeMat);
smokePts.frustumCulled = false;
smokePts.renderOrder = 18;
scene.add(smokePts);
const emit = (at: THREE.Vector3, life: number, k: number) => {
  const i = smoke.next; smoke.next = (i + 1) % SMOKE;
  smoke.born[i] = time; smoke.life[i] = life; smoke.k[i] = k; smoke.ph[i] = Math.random() * 6.28;
  smoke.o.set([at.x, at.y, at.z], i * 3);
};
const emitters: { at: () => THREE.Vector3; from: number; to: number; rate: number; acc: number; life: number; k: number }[] = [];

// ---------------------------------------------------------------- candles --
const kit: Kit = { lite, aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) };
const contact = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(20,4,4,0.7)'); g.addColorStop(0.5, 'rgba(20,4,4,0.25)'); g.addColorStop(1, 'rgba(20,4,4,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
})();
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

interface C {
  n: number; c: Candle; root: THREE.Group; body: THREE.Group; blob: THREE.Mesh; hit: THREE.Mesh; flames: Flame[];
  slot: THREE.Vector3; restYaw: number; sShelf: number; sStage: number;
  where: 'shelf' | 'stage' | 'up' | 'down';
  t: number; dur: number; fromP: THREE.Vector3; fromS: number; fromYaw: number; toYaw: number;
  hop: number; land: number; yaw: number;
  lit: number; litTo: number; litAt: number;        // flame amount, its goal, when it was lit
}
const N = scents.length;
const cs: C[] = new Array(N);
const span = shelfR - shelfL - 0.36;
shelfOrder.forEach((n, i) => {
  const c = scents[n].make(kit);
  const root = new THREE.Group(), body = new THREE.Group();
  body.add(c.group);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(c.r * 3.4, c.r * 2.6), new THREE.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false, opacity: 0.85 }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.004; blob.renderOrder = 1;
  const hit = new THREE.Mesh(new THREE.BoxGeometry(Math.max(c.r * 2.4, 0.95), c.h + 0.15, c.r * 2.2).translate(0, (c.h + 0.15) / 2, 0), hitMat);
  hit.userData.n = n;
  body.add(hit);
  root.add(body, blob);
  scene.add(root);
  const slot = new THREE.Vector3(shelfL + 0.18 + (span * (i + 0.5)) / N, shelfY, shelfZ);
  const restYaw = [0.12, -0.1, 0.05, -0.14, 0.08, -0.04][i % 6];
  const sStage = Math.min(STAGE_UNIT, STAGE_R / c.r);
  cs[n] = {
    n, c, root, body, blob, hit, flames: c.wicks.map((_, j) => makeFlame(n * 3.1 + j * 1.7)),
    slot, restYaw, sShelf: SHELF_UNIT, sStage, where: 'shelf', t: 0, dur: 1, fromP: new THREE.Vector3(), fromS: SHELF_UNIT,
    fromYaw: 0, toYaw: 0, hop: 0, land: 1, yaw: restYaw, lit: 0, litTo: 0, litAt: 0,
  };
});
const hits = cs.map((c) => c.hit);

// ------------------------------------------------------------- the match --
const match = (() => {
  const g = new THREE.Group();
  const L = 0.36;
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.016, L, 0.016).translate(0, -L / 2, 0), new THREE.MeshStandardMaterial({ color: '#d8b47e', roughness: 0.85, transparent: true }));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12).scale(1.1, 1.6, 1.1).translate(0, 0.008, 0), new THREE.MeshStandardMaterial({ color: '#3a1712', roughness: 0.7, transparent: true }));
  stick.castShadow = head.castShadow = true;
  g.add(stick, head);
  g.visible = false;
  scene.add(g);
  return { g, mats: [stick.material, head.material] as THREE.MeshStandardMaterial[], flame: makeFlame(99), t: -1, target: -1, puffed: false };
})();

// ---------------------------------------------------------------- framing --
let s = 1, ox = 0, oy = 0, vw = 1, vh = 1, dirty = true;
let pan = 0, panTo = 0, panMax = 0;
function frame() {
  // the canvas's own box: it follows the window, also while a phone's address bar comes and goes
  vw = innerWidth; vh = canvas.clientHeight;
  renderer.setSize(vw, vh, false);
  s = Math.max(vw / W, vh / H);
  panMax = Math.max(0, (2400 - 260 - vw / s) / 2);
  pan = clamp(pan, -panMax, panMax); panTo = clamp(panTo, -panMax, panMax);
  document.documentElement.style.setProperty('--s', String(s));
  smokeMat.uniforms.uPx.value = F * s * renderer.getPixelRatio();
  place();
}
function place() {
  ox = (vw - W * s) / 2 - pan * s;
  oy = (vh - H * s) / 2;
  U.uv0.value.set(-ox / (W * s), 1 - (vh - oy) / (H * s), (vw - ox) / (W * s), 1 + oy / (H * s));
  const n = 0.05;
  const toX = (px: number) => (((px - ox) / s - VP[0]) / F) * n;
  const toY = (py: number) => ((VP[1] - (py - oy) / s) / F) * n;
  camera.projectionMatrix.makePerspective(toX(0), toX(vw), toY(0), toY(vh), n, 40);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const css = document.documentElement.style;
  css.setProperty('--ox', `${ox}px`); css.setProperty('--oy', `${oy}px`);
  dirty = true;
}
addEventListener('resize', frame);

// ---------------------------------------------------------------- the UI --
const ui = {
  kick: $<HTMLElement>('.title .kick'), name: $<HTMLElement>('.title h2'), no: $<HTMLElement>('.title .no'),
  label: $<HTMLElement>('.label'), tip: $<HTMLElement>('.tip'), count: $<HTMLElement>('.count b'),
  index: $<HTMLElement>('.index'), hint: $<HTMLElement>('.hint'),
};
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
  for (const b of ui.index.querySelectorAll<HTMLElement>('button')) b.classList.toggle('on', Number(b.dataset.n) === n);
  const put = () => {
    if (n < 0) {
      ui.kick.textContent = 'Hand-poured in small batches';
      letters(ui.name, 'Thirteen candles');
      ui.no.textContent = 'for the hours after dinner';
      ui.label.innerHTML = '';
      ui.count.textContent = '—';
    } else {
      const e = scents[n];
      ui.kick.textContent = e.id === 'house' ? 'The house candle' : `No. ${e.no}`;
      letters(ui.name, e.name);
      ui.no.textContent = `Burns ${e.burn}`;
      ui.label.innerHTML = `<p class="t">${e.notes}</p><p>${e.made}</p>`;
      ui.count.textContent = String(shelfOrder.indexOf(n) + 1).padStart(2, '0');
    }
    document.body.classList.toggle('empty', n < 0);
    document.body.classList.remove('swap');
  };
  clearTimeout(textTimer);
  if (now) return put();
  document.body.classList.add('swap');
  textTimer = window.setTimeout(put, calm ? 0 : 560);
}
let listHover = -1;
shelfOrder.forEach((n) => {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.n = String(n);
  b.innerHTML = `<span>${scents[n].no}</span><b>${scents[n].name}</b><em>${scents[n].notes.split(',')[0].replace(/\.$/, '')}</em>`;
  b.addEventListener('pointerenter', () => { listHover = n; dirty = true; });
  b.addEventListener('pointerleave', () => { if (listHover === n) listHover = -1; dirty = true; });
  b.addEventListener('click', () => { setMode('shelf'); select(n); });
  ui.index.append(b);
});
const setMode = (m: 'shelf' | 'index') => {
  document.body.classList.toggle('listing', m === 'index');
  const b = $<HTMLElement>('.mode');
  b.textContent = m === 'index' ? 'Close' : 'All candles';
  b.setAttribute('aria-pressed', String(m === 'index'));
  if (m === 'shelf') listHover = -1;
};
$('.mode').addEventListener('click', () => setMode(document.body.classList.contains('listing') ? 'shelf' : 'index'));

// --------------------------------------------------------------- choosing --
let current = -1;
let pending = -1, busyUntil = 0, time = 0, tall = false;
let dim = 0, flameSum = 0, flicker = 1;
const clock = new THREE.Timer();

// Light the candle on the plinth: the match comes in, the wick takes.
const strike = (n: number, at: number) => { match.target = n; match.t = at; match.puffed = false; };
const snuff = (c: C, leaving = false) => {
  if (c.litTo === 0 && c.lit === 0) return;
  c.litTo = 0;
  // a thin curl from each wick; it stays in the air where the candle stood
  const stay = c.c.wicks.map((_, j) => wickWorld(c, j));
  if (c.lit > 0.05) stay.forEach((w) => emitters.push({ at: () => w, from: time + 0.04, to: time + (leaving ? 0.55 : 1.4), rate: lite ? 45 : 90, acc: 0, life: 2.8, k: 1 }));
};
const wickWorld = (c: C, j: number) => c.c.wicks[j].clone().applyMatrix4(c.body.matrixWorld);

function select(n: number) {
  if (n === current || n < 0) return;
  if (time < busyUntil) { pending = n; return; }
  const nu = cs[n];
  if (current >= 0) {
    const old = cs[current];
    snuff(old, true);
    old.where = 'down'; old.t = time + (calm ? 0 : 0.55); old.dur = calm ? 0.01 : 1.15;
    old.fromP.copy(old.root.position); old.fromS = old.root.scale.x; old.fromYaw = old.yaw; old.toYaw = old.restYaw;
  }
  if (match.target !== -1) { match.target = -1; match.g.visible = false; match.flame.root.visible = false; }
  nu.where = 'up'; nu.t = time + (current >= 0 && !calm ? 0.2 : 0); nu.dur = calm ? 0.01 : 1.45;
  nu.fromP.copy(nu.root.position); nu.fromS = nu.root.scale.x; nu.fromYaw = nu.yaw; nu.toYaw = STAGE_YAW;
  stageSpin = 0; stageVel = 0;
  current = n;
  busyUntil = time + (calm ? 0.05 : 1.0);
  writeWall(n);
  if (tall) panTo = 0;
  dirty = true;
}
const step = (d: number) => {
  const i = current < 0 ? (d > 0 ? -1 : 0) : shelfOrder.indexOf(current);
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
  // only candles on the shelf can be picked; the one in the niche has its own click
  const h = ray.intersectObjects(hits, false).find((x) => cs[x.object.userData.n as number].where === 'shelf');
  return h ? (h.object.userData.n as number) : -1;
};
const stageBox = () => {
  const c = current >= 0 ? cs[current] : null;
  const hgt = c ? c.c.h * c.sStage + 0.5 : 0.6, half = c ? Math.max(c.c.r * c.sStage, 0.2) + 0.08 : 0.3;
  const a = STAGE.clone().add(new THREE.Vector3(-half, 0, 0)).project(camera), b = STAGE.clone().add(new THREE.Vector3(half, hgt, 0)).project(camera);
  return { x0: (a.x + 1) / 2 * vw, x1: (b.x + 1) / 2 * vw, y0: (1 - b.y) / 2 * vh, y1: (1 - a.y) / 2 * vh };
};
const setNdc = (e: PointerEvent) => ndc.set((e.clientX / vw) * 2 - 1, -(e.clientY / vh) * 2 + 1);
const stageReady = () => current >= 0 && cs[current].where === 'stage';
canvas.addEventListener('pointermove', (e) => {
  setNdc(e);
  px = e.clientX;
  const sb = stageBox();
  overStage = stageReady() && e.clientX > sb.x0 - 30 && e.clientX < sb.x1 + 30 && e.clientY > sb.y0 - 20 && e.clientY < sb.y1;
  if (down) {
    const dx = e.clientX - down.x;
    if (Math.abs(dx) > 6) down.moved = true;
    if (down.onStage) { stageSpin = down.spin + dx * 0.01; stageVel = (e.clientX - lastX) * 0.6; }
    else if (panMax > 0) panTo = clamp(down.pan - dx / s, -panMax, panMax);
    lastX = e.clientX;
  }
  if (e.pointerType === 'mouse') {
    const n = down ? -1 : pick();
    hover = n !== -1 && cs[n].where === 'shelf' ? n : -1;
    canvas.style.cursor = hover !== -1 || (overStage && !down) ? 'pointer' : down?.onStage ? 'grabbing' : '';
  }
  dirty = true;
});
canvas.addEventListener('pointerleave', () => { hover = -1; overStage = false; dirty = true; });
canvas.addEventListener('pointerdown', (e) => {
  setNdc(e);
  const sb = stageBox();
  const onStage = stageReady() && e.clientX > sb.x0 && e.clientX < sb.x1 && e.clientY > sb.y0 && e.clientY < sb.y1 && pick() === -1;
  down = { x: e.clientX, pan: panTo, spin: stageSpin, onStage, moved: false };
  lastX = e.clientX;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointerup', (e) => {
  const d = down; down = null;
  if (!d || d.moved) return;
  setNdc(e);
  const n = pick();
  if (n !== -1 && cs[n].where === 'shelf') { hover = -1; select(n); return; }
  // a click on the candle in the niche blows it out, or lights it again
  if (d.onStage && time >= busyUntil) {
    const c = cs[current];
    if (c.litTo > 0) { snuff(c); document.body.classList.add('out', 'knows'); }
    else if (match.target === -1) { strike(current, time); document.body.classList.remove('out'); }
    busyUntil = time + 0.6;
    dirty = true;
  }
});

// ------------------------------------------------------------------ loop --
const INTRO = 0.15;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3();
const bez = (a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number, out: THREE.Vector3) =>
  out.copy(a).multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * (1 - t) * t).addScaledVector(b, t * t);
const blobOpacity = (c: C, o: number) => { (c.blob.material as THREE.MeshBasicMaterial).opacity = o; };
const noise = (t: number) => Math.sin(t * 7.1) * 0.5 + Math.sin(t * 13.7 + 1.3) * 0.3 + Math.sin(t * 23.3 + 0.7) * 0.2;

function tick() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 1 / 20);
  time += dt;
  let moving = dirty, shadows = dirty;
  dirty = false;

  if (Math.abs(panTo - pan) > 0.05) { pan = damp(pan, panTo, 7, dt); place(); moving = true; }

  for (const c of cs) {
    const scale = c.where === 'stage' ? c.sStage : c.sShelf;
    if (c.where === 'shelf') {
      const k = calm ? 1 : clamp((time - INTRO - Math.abs(shelfOrder.indexOf(c.n) - 6) * 0.055) / 0.55);
      if (k < 1) moving = shadows = true;
      const up = (1 - outBack(k)) * 0.3;
      const target = c.n === hover || c.n === listHover ? 1 : 0;
      const h0 = c.hop, y0 = c.yaw;
      c.hop = damp(c.hop, target, 12, dt);
      c.yaw = damp(c.yaw, target ? 0 : c.restYaw, 8, dt);
      c.land = Math.min(1, c.land + dt / 0.4);
      if (Math.abs(c.hop - h0) > 1e-4 || Math.abs(c.yaw - y0) > 1e-4 || c.land < 1) moving = shadows = true;
      const squash = 1 - Math.sin(c.land * Math.PI) * 0.05;
      c.root.position.copy(c.slot);
      c.root.scale.setScalar(scale);
      c.body.position.y = (c.hop * 0.05 + up) / scale;
      c.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      c.body.rotation.y = c.yaw;
      blobOpacity(c, 0.85 * (1 - c.hop * 0.5) * k);
      c.root.visible = k > 0;
    } else if (c.where === 'up' || c.where === 'down') {
      moving = shadows = true;
      const k = clamp((time - c.t) / c.dur);
      const e = inOut(k);
      const up = c.where === 'up';
      const toP = up ? STAGE : c.slot;
      const toS = up ? c.sStage : c.sShelf;
      // a careful glide: out into the room and up, no tumbling, a quarter turn to show the label
      tmp.copy(c.fromP).lerp(toP, 0.5);
      tmp.y = Math.max(c.fromP.y, toP.y) + (up ? 0.45 : 0.25);
      tmp.z += up ? 0.95 : 0.7;
      bez(c.fromP, tmp, toP, e, tmp2);
      c.root.position.copy(tmp2);
      const ks = up ? Math.pow(e, 1.3) : 1 - Math.pow(1 - e, 1.3);
      c.root.scale.setScalar(lerp(c.fromS, toS, ks));
      c.yaw = lerp(c.fromYaw, c.toYaw, outCubic(k)) + Math.sin(k * Math.PI) * (up ? 0.5 : -0.35);
      c.body.rotation.y = c.yaw;
      c.body.position.y = 0;
      c.body.scale.set(1, 1, 1);
      blobOpacity(c, 0.85 * clamp((k - 0.88) / 0.12));
      if (k >= 1) {
        c.where = up ? 'stage' : 'shelf';
        c.land = 0; c.hop = 0;
        c.yaw = up ? STAGE_YAW : c.restYaw;
        if (up) { strike(c.n, time + (calm ? 0 : 0.25)); document.body.classList.remove('out'); }
      }
    } else { // on the plinth
      c.root.position.copy(STAGE);
      c.root.scale.setScalar(c.sStage);
      c.land = Math.min(1, c.land + dt / 0.45);
      const squash = 1 - Math.sin(c.land * Math.PI) * 0.035 * (1 - c.land * 0.5);
      c.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      c.body.position.y = 0;
      const look = overStage && !down ? clamp((px - vw / 2) / (vw * 0.2), -1, 1) * 0.5 : 0;
      stageLook = damp(stageLook, look, 4, dt);
      if (!down) {
        stageSpin += stageVel * dt;
        stageVel = damp(stageVel, 0, 2.4, dt);
        if (Math.abs(stageVel) < 0.4) stageSpin = damp(stageSpin, Math.round(stageSpin / (Math.PI * 2)) * Math.PI * 2, 2.2, dt);
      }
      const y = STAGE_YAW + stageLook + stageSpin;
      if (Math.abs(y - c.yaw) > 1e-4 || c.land < 1) moving = shadows = true;
      c.yaw = y;
      c.body.rotation.y = y;
      blobOpacity(c, 0.85);
    }
  }

  // the match: in from the right, holds at the wick until it takes, then is shaken out
  if (match.target !== -1) {
    moving = true;
    const c = cs[match.target];
    c.body.updateMatrixWorld();
    const w = wickWorld(c, 0);
    const T = calm ? 0.3 : 1;
    const aIn = 0.5 * T, hold = 0.32 * T, aOut = 0.55 * T;
    const start = tmp.copy(w).add(tmp3.set(0.85, 0.42, 0.75));
    const at = tmp2.copy(w).add(tmp3.set(0.045, 0.035, 0.02));
    const away = new THREE.Vector3().copy(w).add(tmp3.set(0.95, 0.75, 0.55));
    const el = time - match.t;
    let p: THREE.Vector3, fl = 0, fade = 1, wob = 0;
    if (el < 0) { match.g.visible = false; p = start; }
    else if (el < aIn) { p = start.clone().lerp(at, outCubic(el / aIn)); fl = clamp(el / 0.12); }
    else if (el < aIn + hold) { p = at.clone(); fl = 1; }
    else {
      const u = clamp((el - aIn - hold) / aOut);
      p = at.clone().lerp(away, inOut(u));
      wob = Math.sin(u * 40) * (1 - u) * 0.5 * clamp(u * 4);
      fl = clamp(1 - u * 4.5);
      fade = 1 - clamp((u - 0.55) / 0.45);
      // shaken out: one small puff, left in the air where the flame went out
      if (u > 0.22 && !match.puffed) { match.puffed = true; const at = match.g.position.clone(); emitters.push({ at: () => at, from: time, to: time + 0.2, rate: 110, acc: 0, life: 1.7, k: 1.4 }); }
    }
    // light the wick(s) while the match is there
    if (el > aIn + hold * 0.35 && c.litTo === 0 && el < aIn + hold + 0.1) { c.litTo = 1; c.litAt = time; }
    match.g.visible = el >= 0 && fade > 0.01;
    match.g.position.copy(p);
    // head first, tilted towards the wick, as if held from the right
    match.g.rotation.set(0.25, 0.4, 0.75 + wob);
    for (const m of match.mats) m.opacity = fade;
    const head = match.g.position;
    setFlame(match.flame, head.clone().add(tmp3.set(-0.006, 0.012, 0)), 0.11 * (0.85 + 0.15 * noise(time * 1.3 + 9)), fl * fade, time);
    if (el > aIn + hold + aOut + 0.05) { match.target = -1; match.g.visible = false; match.flame.root.visible = false; }
  }

  // flames: catch, flare, settle, flicker; snuffed ones die quickly
  flameSum = 0;
  let flamePos: THREE.Vector3 | null = null;
  for (const c of cs) {
    const was = c.lit;
    if (c.litTo > 0) {
      const a = time - c.litAt;
      c.lit = calm ? 1 : Math.min(1, clamp(a / 0.1) * 0.45 + clamp((a - 0.1) / 0.9) * 0.55) * (1 + Math.sin(clamp(a / 1.2) * Math.PI) * 0.15);
    } else c.lit = Math.max(0, c.lit - dt / 0.18);
    if (c.lit > 0 || was > 0) moving = true;
    c.c.glow.value = damp(c.c.glow.value, c.litTo > 0 ? 1 : 0, c.litTo > 0 ? 1.2 : 0.8, dt) * 1;
    if (c.c.glow.value > 0.002) moving = true;
    c.body.updateMatrixWorld();
    c.flames.forEach((f, j) => {
      const amt = c.lit * (1 + noise(time * 1.1 + j * 3 + c.n) * 0.04);
      const scale = c.root.scale.x;
      setFlame(f, wickWorld(c, j).add(tmp3.set(0, -0.012 * scale, 0)), c.c.flame * scale * (0.92 + 0.08 * noise(time * 0.8 + j)), amt, time);
    });
    if (c.lit > 0.01) {
      flameSum += c.lit * c.c.wicks.length ** 0.5;
      const w = wickWorld(c, 0);
      if (c.c.wicks.length > 1) { const w2 = wickWorld(c, c.c.wicks.length - 1); w.lerp(w2, 0.5); }
      flamePos = w.add(tmp3.set(0, c.c.flame * c.root.scale.x * 0.4, 0));
    }
  }
  // the room's lamps follow: down while a candle burns
  // between two candles the room stays low; blown out, the lamps come back up
  // the lamps go down as a candle comes to the plinth, so the match is struck in the dark
  const arriving = match.target !== -1 || cs.some((c) => c.where === 'up');
  const goal = cs.some((c) => c.litTo > 0) ? 1 : arriving ? 0.9 : 0;
  const d0 = dim;
  dim = calm ? goal : damp(dim, goal, goal > dim ? 1.6 : 1.3, dt);
  if (Math.abs(dim - d0) > 1e-4) moving = shadows = true;
  flicker = 1 + noise(time * 1.7) * 0.06 + noise(time * 4.3 + 2) * 0.03;
  const fl = clamp(flameSum, 0, 1.6) * flicker;
  U.dim.value = dim;
  U.flame.value = fl;
  if (flamePos) {
    const fp = toPx(flamePos);
    U.flamePx.value.copy(fp);
    flameLight.position.copy(flamePos);
    shelfLight.position.x = shelfLight.target.position.x = flamePos.x;
  }
  flameLight.intensity = fl * 2.4;
  shelfLight.intensity = fl * 3 * dim;
  const on = 1 - dim;
  hemi.intensity = LAMP.hemi * lerp(0.22, 1, on);
  key.intensity = LAMP.key * lerp(0.14, 1, on);
  fill.intensity = LAMP.fill * lerp(0.1, 1, on);
  nicheLight.intensity = LAMP.niche * lerp(0.08, 1, on);
  scene.environmentIntensity = LAMP.env * lerp(0.28, 1, on);
  for (const c of catchers) c.m.opacity = c.o * lerp(0.25, 1, on);
  document.documentElement.style.setProperty('--dim', dim.toFixed(3));

  // smoke
  for (const e of emitters) {
    if (time < e.from) continue;
    e.acc += dt * e.rate;
    while (e.acc >= 1) { e.acc -= 1; emit(e.at(), e.life * (0.8 + Math.random() * 0.4), e.k); }
  }
  for (let i = emitters.length - 1; i >= 0; i--) if (time > emitters[i].to) emitters.splice(i, 1);
  let alive = 0;
  for (let i = 0; i < SMOKE; i++) {
    const age = time - smoke.born[i], life = smoke.life[i];
    if (age < 0 || age > life) { smoke.a[i] = 0; continue; }
    alive++;
    const u = age / life, ph = smoke.ph[i], k = smoke.k[i];
    const rise = age * 0.2 * k;
    smoke.pos[i * 3] = smoke.o[i * 3] + Math.sin(age * 2.1 + ph) * 0.025 * age * k + Math.sin(age * 0.7 + ph * 2) * 0.05 * u;
    smoke.pos[i * 3 + 1] = smoke.o[i * 3 + 1] + rise;
    smoke.pos[i * 3 + 2] = smoke.o[i * 3 + 2] + Math.cos(age * 1.7 + ph) * 0.02 * age;
    smoke.size[i] = (0.03 + u * 0.14) * k;
    smoke.a[i] = Math.pow(1 - u, 1.5) * Math.min(1, age * 10) * 0.5;
  }
  if (alive || emitters.length) {
    moving = true;
    smokeGeo.attributes.position.needsUpdate = true;
    smokeGeo.attributes.aA.needsUpdate = true;
    smokeGeo.attributes.aS.needsUpdate = true;
  }
  smokeMat.uniforms.uLight.value.setRGB(lerp(0.86, 0.62, dim), lerp(0.8, 0.46, dim), lerp(0.74, 0.32, dim));

  // the hover label
  const tipN = hover !== -1 ? hover : listHover;
  if (tipN !== -1 && cs[tipN].where === 'shelf') {
    const c = cs[tipN];
    tmp.copy(c.slot); tmp.y += c.c.h * c.sShelf + 0.11; tmp.project(camera);
    ui.tip.style.transform = `translate(${((tmp.x + 1) / 2) * vw}px, ${((1 - tmp.y) / 2) * vh}px) translate(-50%, -100%)`;
    if (ui.tip.dataset.n !== String(tipN)) {
      ui.tip.dataset.n = String(tipN);
      ui.tip.innerHTML = `<b>${scents[tipN].name}</b><span>No. ${scents[tipN].no}</span>`;
    }
    ui.tip.classList.add('on');
  } else ui.tip.classList.remove('on');

  if (pending !== -1 && time >= busyUntil) { const p = pending; pending = -1; select(p); }

  if (moving) {
    if (shadows) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }
}

// ------------------------------------------------------------------ start --
const tallQ = matchMedia('(max-aspect-ratio: 21/20)');
tall = tallQ.matches;
tallQ.addEventListener('change', (e) => { tall = e.matches; });
frame();
writeWall(-1, true);
// compile everything and upload every texture before the first visible frame
for (const c of cs) c.flames.forEach((f) => { f.root.visible = true; });
match.g.visible = match.flame.root.visible = true;
renderer.compile(scene, camera);
for (const c of cs) c.flames.forEach((f) => { f.root.visible = false; });
match.g.visible = match.flame.root.visible = false;
renderer.setAnimationLoop(tick);
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('boot')));
if (import.meta.env.DEV) (window as unknown as { wick: object }).wick = { select, cs, step, setMode, renderer, scene, camera, match, get time() { return time; }, get dim() { return dim; } };
