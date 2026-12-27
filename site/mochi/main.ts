// MOCHI: handmade daifuku, told as soft matter.
// One WebGL stage under the page, drawn in CSS pixels. Eight pages follow each other on the scroll:
// the powdered board (five mochi that give way under the cursor), five flavours (scrolling tears
// each mochi open, and its name tears with it), the mortar and mallet, and the box of five.
// Between pages the old page rides up while its lower edge stays stuck to the bottom of the
// screen, so it stretches like dough, opens into strands and snaps (sheetMat in gl.ts).
import * as THREE from 'three';
import Lenis from 'lenis';
import { FLAVOURS, PRICE, BOX_PRICE, BOARD, HAND, BOX, STRIKES } from './data';
import dimsJson from './dims.json';
import { hex, spriteMat, pullMat, shadowMat, groundMat, boardMat, powderBakeMat, trailMat, sheetMat, puffMat } from './gl';

type Dim = { whole: number[]; open: number[]; band: number[]; vc: number };
const dims = dimsJson as unknown as Record<string, Dim> & Record<string, number[] | number[][]>;

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector(q) as T;
const $$ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => [...from.querySelectorAll(q)] as T[];
const query = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;
const lite = (coarse && Math.min(innerWidth, innerHeight) < 600) || query.has('lite');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}mochi/`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]mochi|public[\\/]mochi)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/mochi/');
  if (!mine) return new Promise<void>(() => {});
});

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const smooth = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const ease = (x: number) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const outCubic = (x: number) => 1 - (1 - clamp(x)) ** 3;
const outBack = (x: number, s = 1.4) => { x = clamp(x) - 1; return 1 + (s + 1) * x * x * x + s * x * x; };

// a damped spring: x follows a target, with as much wobble as the damping allows
class Spring {
  x = 0; v = 0;
  constructor(public k = 160, public c = 12) {}
  step(target: number, dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (this.k * (target - this.x) - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}

// ---------------------------------------------------------------- renderer
THREE.ColorManagement.enabled = false;
const canvas = $<HTMLCanvasElement>('.stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;
const DPR = Math.min(devicePixelRatio, lite ? 1.5 : 2);
renderer.setPixelRatio(DPR);
const cam = new THREE.Camera();
// SCR is one screen of scroll: 100vh, which stays the same while a phone's address bar comes and goes. H is the height one sees.
let W = innerWidth, H = innerHeight, SCR = H;
const RES = new THREE.Vector2(W, H);
const portrait = () => W < H;

const QUAD = new THREE.PlaneGeometry(1, 1);
const GRID = new THREE.PlaneGeometry(1, 1, 44, 44);
const mesh = (mat: THREE.ShaderMaterial, geo = QUAD, order = 0) => {
  if (mat.uniforms.uRes) mat.uniforms.uRes.value = RES;
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; return m;
};
const rect = (m: THREE.Mesh, x: number, y: number, w: number, h: number) => (m.material as THREE.ShaderMaterial).uniforms.uRect.value.set(x, y, w, h);
const U = (m: THREE.Mesh | THREE.Points) => (m.material as THREE.ShaderMaterial).uniforms;

const rtOpts = { depthBuffer: false, stencilBuffer: false, type: THREE.UnsignedByteType } as const;
const sheetRT = new THREE.WebGLRenderTarget(4, 4, rtOpts);

// ---------------------------------------------------------------- assets
const loader = new THREE.TextureLoader();
const alphaMaps = new Map<THREE.Texture, { w: number; h: number; a: Uint8ClampedArray }>();
const load = (name: string) => new Promise<THREE.Texture>((res, rej) => loader.load(`${base}${name}.webp`, (t) => {
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  const img = t.image as HTMLImageElement, c = document.createElement('canvas');
  c.width = 96; c.height = Math.round(96 * img.height / img.width);
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  alphaMaps.set(t, { w: c.width, h: c.height, a });
  res(t);
}, undefined, rej));
const alphaAt = (t: THREE.Texture, u: number, v: number) => {
  const m = alphaMaps.get(t); if (!m || u < 0 || v < 0 || u >= 1 || v >= 1) return 0;
  return m.a[Math.floor(v * m.h) * m.w + Math.floor(u * m.w)] / 255;
};

const ingDims = (k: string) => (dims[`ing_${k}`] as number[][]);
const [wholes, opens, ings, usuTex, kineTex, boxTex, closedTex] = await Promise.all([
  Promise.all(FLAVOURS.map((f) => load(`whole_${f.key}`))),
  Promise.all(FLAVOURS.map((f) => load(`open_${f.key}`))),
  Promise.all(FLAVOURS.map((f) => Promise.all(ingDims(f.key).map((_, i) => load(`ing_${f.key}_${i}`))))),
  load('usu'), load('kine'), load('box'), load('box_closed'),
  document.fonts.load('100px Dela'), document.fonts.load('20px Mincho'),
]);

// ---------------------------------------------------------------- pointer
const ptr = { x: -9999, y: -9999, px: -9999, py: -9999, in: false, sx: 0.5, sy: 0.5 };
addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = true; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { ptr.in = false; });

// ---------------------------------------------------------------- puffs of starch
const PUFFS = 160;
const puffGeo = new THREE.BufferGeometry();
const puffPos = new Float32Array(PUFFS * 3), puffSize = new Float32Array(PUFFS), puffAlpha = new Float32Array(PUFFS);
puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
puffGeo.setAttribute('aSize', new THREE.BufferAttribute(puffSize, 1));
puffGeo.setAttribute('aAlpha', new THREE.BufferAttribute(puffAlpha, 1));
const puffs = new THREE.Points(puffGeo, puffMat());
puffs.frustumCulled = false; U(puffs).uRes.value = RES; U(puffs).uDpr.value = DPR;
const puffScene = new THREE.Scene(); puffScene.add(puffs);
type Puff = { x: number; y: number; vx: number; vy: number; s: number; life: number; age: number; a: number };
const live: Puff[] = [];
const puff = (x: number, y: number, n: number, spread: number, up = 1) => {
  if (calm) return;
  for (let i = 0; i < n && live.length < PUFFS; i++) {
    const ang = Math.random() * Math.PI * 2, sp = (0.3 + Math.random()) * spread;
    live.push({ x: x + (Math.random() - 0.5) * spread * 0.4, y: y + (Math.random() - 0.5) * spread * 0.15, vx: Math.cos(ang) * sp * 1.6, vy: Math.sin(ang) * sp * 0.6 - up * spread * (0.4 + Math.random() * 0.8), s: 6 + Math.random() * 26, life: 0.7 + Math.random() * 0.8, age: 0, a: 0.25 + Math.random() * 0.35 });
  }
};
const stepPuffs = (dt: number) => {
  for (let i = live.length - 1; i >= 0; i--) {
    const p = live[i]; p.age += dt;
    if (p.age > p.life) { live.splice(i, 1); continue; }
    const drag = Math.exp(-dt * 3.2); p.vx *= drag; p.vy = p.vy * drag + 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.s += dt * 22;
  }
  for (let i = 0; i < PUFFS; i++) {
    const p = live[i];
    if (p) { puffPos[i * 3] = p.x; puffPos[i * 3 + 1] = p.y; puffSize[i] = p.s; puffAlpha[i] = p.a * (1 - p.age / p.life) * Math.min(1, p.age * 12); }
    else puffAlpha[i] = 0;
  }
  puffGeo.attributes.position.needsUpdate = true; puffGeo.attributes.aSize.needsUpdate = true; puffGeo.attributes.aAlpha.needsUpdate = true;
};

// ---------------------------------------------------------------- pages
type Page = { scene: THREE.Scene; dough: string; ink: string; ground: string; layer: HTMLElement; layout(): void; update(q: number, dt: number, time: number, active: boolean): void };
const pages: Page[] = [];
// while a clicked mochi flies from the board to its page, both copies of it stay hidden
const flyHide = { hero: -1, chap: -1 };
const heroRects: { x: number; y: number; w: number; h: number }[] = [];
const chapRects: (() => { x: number; y: number; w: number; h: number })[] = [];
const chapLand: ((v: number) => void)[] = [];

// A mochi that gives way: a dent where it is pressed and a squash that wobbles back.
class Soft {
  dent = new Spring(140, 15); sq = new Spring(230, 8.5); px = 0.5; py = 0.38;
  impulse(v: number) { this.sq.v += v; }
  apply(m: THREE.Mesh, dt: number, press: boolean, extraX = 0, extraY = 0) {
    const d = this.dent.step(press ? 1 : 0, dt), s = this.sq.step(press ? 0.075 : 0, dt);
    const u = U(m); u.uDent.value = d; u.uPress.value.set(this.px, this.py); u.uSquash.value.set(s * 0.8 + extraX, s + extraY);
    return s;
  }
}

// ---------------------------------------------------------------- 0 · the powdered board
const hero = (() => {
  const scene = new THREE.Scene();
  const layer = $('.layer.hero');
  // what has been wiped clear: the cursor's trails (fading) in one target, the words in a canvas
  const tw = () => Math.max(2, Math.round(W / 2)), th = () => Math.max(2, Math.round(H / 2));
  const trailOpts = { depthBuffer: false, stencilBuffer: false, type: THREE.HalfFloatType } as const;
  let trA = new THREE.WebGLRenderTarget(tw(), th(), trailOpts), trB = new THREE.WebGLRenderTarget(tw(), th(), trailOpts);
  const trail = trailMat(trA.texture);
  const trailScene = new THREE.Scene(); trailScene.add(mesh(trail));
  const wordCanvas = document.createElement('canvas');
  const words = new THREE.CanvasTexture(wordCanvas); words.flipY = false; words.colorSpace = THREE.NoColorSpace;
  const densRT = new THREE.WebGLRenderTarget(4, 4, rtOpts);
  const bake = powderBakeMat();
  const bakeScene = new THREE.Scene(); bakeScene.add(mesh(bake));
  const board = boardMat(trB.texture, words, densRT.texture);
  board.uniforms.uBoard.value = hex(BOARD.ground); board.uniforms.uPowder.value = hex(BOARD.powder);
  scene.add(mesh(board));
  const order = [4, 2, 0, 3, 1]; // back to front
  const mochi = FLAVOURS.map((_, i) => {
    const m = mesh(spriteMat(wholes[i]), GRID, 10 + order.indexOf(i));
    scene.add(m);
    return { m, soft: new Soft(), r: { x: 0, y: 0, w: 0, h: 0 }, hover: false, reveal: new Spring(40, 11), seen: -99, drop: 0 };
  });
  // fixed spots: [centre x, base y, height] as fractions of the screen; farther = higher and smaller
  const SPOTS_WIDE = [[0.165, 0.84, 0.3], [0.405, 0.975, 0.33], [0.6, 0.7, 0.245], [0.815, 0.95, 0.31], [0.87, 0.43, 0.185]];
  const SPOTS_TALL = [[0.27, 0.62, 0.17], [0.7, 0.75, 0.2], [0.33, 0.9, 0.2], [0.78, 0.97, 0.19], [0.74, 0.5, 0.12]];
  let wordRect = { x: 0, y: 0, w: 0, h: 0 };

  const layout = () => {
    const spots = portrait() ? SPOTS_TALL : SPOTS_WIDE;
    mochi.forEach((o, i) => {
      const [cx, by, hh] = spots[i], d = dims[FLAVOURS[i].key] as Dim;
      const h = hh * H * (portrait() ? 1 : Math.min(1, (W / H) / 1.5)), w = h * d.whole[0] / d.whole[1];
      o.r = { x: cx * W - w / 2, y: by * H - h, w, h };
      heroRects[i] = o.r;
    });
    // the wordmark and names, wiped into the powder
    const s = Math.min(DPR, 1.5);
    wordCanvas.width = Math.round(W * s); wordCanvas.height = Math.round(H * s);
    const x = wordCanvas.getContext('2d')!;
    x.setTransform(s, 0, 0, s, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    x.filter = 'blur(1.2px)';
    let fs = 100; x.font = `${fs}px Dela`;
    const ww = x.measureText('MOCHI').width;
    fs = Math.min((portrait() ? 0.9 : 0.74) * W / ww * 100, (portrait() ? 0.2 : 0.34) * H);
    x.font = `${fs}px Dela`;
    const mw = x.measureText('MOCHI');
    const capT = mw.actualBoundingBoxAscent, wx = (W - mw.width) / 2, wy = (portrait() ? 0.3 : 0.2) * H + capT;
    x.fillStyle = 'rgb(255,0,0)'; x.letterSpacing = '0px'; x.fillText('MOCHI', wx, wy);
    wordRect = { x: wx, y: wy - capT, w: mw.width, h: capT };
    const nfs = Math.max(15, Math.min(26, H * 0.027));
    x.font = `${nfs}px Dela`;
    mochi.forEach((o, i) => {
      const f = FLAVOURS[i], label = `${f.word} ${f.jp}`, lw = x.measureText(label).width;
      let lx = o.r.x + o.r.w * 0.5 - lw / 2, ly = o.r.y + o.r.h + nfs * 1.15;
      if (ly + nfs > H - 8) { lx = o.r.x + o.r.w * 0.97; ly = o.r.y + o.r.h * 0.82; }
      lx = clamp(lx, 18, W - lw - 18);
      x.fillStyle = 'rgb(0,255,0)'; x.fillText(label, lx, ly);
      board.uniforms.uName.value[i].set(lx, ly - nfs * 0.8, lw, nfs);
    });
    x.filter = 'none'; x.globalCompositeOperation = 'source-over';
    words.needsUpdate = true;
    // the statement sits under the wordmark, in a patch where the powder is thin
    const say = $('.hero .say'), small = $('.hero .small'), cue = $('.hero .cue');
    const sx = wordRect.x + fs * 0.03, sy = wordRect.y + wordRect.h + (portrait() ? 22 : 30);
    say.style.cssText = `left:${sx}px;top:${sy}px;bottom:auto`;
    small.style.cssText = `left:${sx}px;top:${sy + say.offsetHeight + 10}px;bottom:auto`;
    const bw = Math.max(say.offsetWidth, small.offsetWidth), bh = say.offsetHeight + small.offsetHeight + 10;
    const qz = bake.uniforms.uQuiet.value;
    qz[0].set(sx + bw / 2, sy + bh / 2, bw * 0.78, bh * 1.05);
    qz[1].set(W / 2, 0, W * 0.75, 80);
    qz[2].set(W - cue.offsetWidth / 2 - 40, H - 50, cue.offsetWidth + 50, 70);
    const db = renderer.getDrawingBufferSize(new THREE.Vector2());
    densRT.setSize(db.x, db.y);
    renderer.setRenderTarget(densRT); renderer.render(bakeScene, cam); renderer.setRenderTarget(null);
    trA.setSize(tw(), th()); trB.setSize(tw(), th());
    trail.uniforms.uAspect.value = W / H; trail.uniforms.uR.value = portrait() ? 0.03 : 0.028;
  };

  let hovered = -1, introAt = -1;
  const hit = (x: number, y: number) => {
    for (let k = order.length - 1; k >= 0; k--) {
      const i = order[k], o = mochi[i], u = (x - o.r.x) / o.r.w, v = (y - o.r.y) / o.r.h;
      if (alphaAt(wholes[i], u, v) > 0.5) return i;
    }
    return -1;
  };
  canvas.addEventListener('click', (e) => {
    if (current !== 0) return;
    const i = hit(e.clientX, e.clientY);
    if (i >= 0) go(1 + i, 0.62, i);
  });

  const update = (q: number, dt: number, time: number, active: boolean) => {
    if (introAt < 0) introAt = time;
    const it = time - introAt;
    board.uniforms.uIntro.value = calm ? 1 : smooth(span(it, 0.25, 1.4));
    // trails: decay and paint the cursor's path
    const onBoard = active && ptr.in && !lite;
    trail.uniforms.uDecay.value = Math.pow(0.5, dt / 3.2);
    trail.uniforms.uOn.value = onBoard && ptr.px > -999 ? 1 : 0;
    trail.uniforms.uA.value.set(ptr.px / W, ptr.py / H); trail.uniforms.uB.value.set(ptr.x / W, ptr.y / H);
    trail.uniforms.uPrev.value = trA.texture;
    renderer.setRenderTarget(trB); renderer.render(trailScene, cam);
    board.uniforms.uTrail.value = trB.texture;
    [trA, trB] = [trB, trA];
    // which mochi is under the cursor
    const h = active && ptr.in ? hit(ptr.x, ptr.y) : -1;
    if (h !== hovered) { hovered = h; document.body.style.cursor = h >= 0 ? 'pointer' : ''; }
    mochi.forEach((o, i) => {
      // arrival: each drops onto the board and settles with a squash
      const drop = calm ? 1 : outCubic(span(it, 0.15 + i * 0.09, 0.75 + i * 0.09));
      if (o.drop < 1 && drop >= 1) o.soft.impulse(-1.6);
      o.drop = drop;
      const press = hovered === i;
      if (press) {
        o.seen = time;
        o.soft.px += (clamp((ptr.x - o.r.x) / o.r.w, 0.2, 0.8) - o.soft.px) * Math.min(1, dt * 14);
        o.soft.py += (clamp((ptr.y - o.r.y) / o.r.h, 0.15, 0.75) - o.soft.py) * Math.min(1, dt * 14);
      }
      const s = o.soft.apply(o.m, dt, press);
      const lift = (1 - drop) * (H * 0.45 + o.r.h);
      rect(o.m, o.r.x, o.r.y - lift, o.r.w, o.r.h);
      const gone = flyHide.hero === i ? 0 : 1;
      U(o.m).uOpacity.value = smooth(drop * 4) * gone;
      board.uniforms.uShadow.value[i].set(o.r.x + o.r.w * 0.5, o.r.y + o.r.h * 0.95, o.r.w * (0.5 + s * 0.4) * (0.6 + 0.4 * drop) * (gone || 0.001), o.r.h * 0.085);
      board.uniforms.uReveal.value[i] = o.reveal.step(time - o.seen < 3.5 ? 1 : 0, dt);
    });
    void q;
  };
  return { scene, dough: BOARD.dough, ink: BOARD.ink, ground: BOARD.ground, layer, layout, update, wordRect: () => wordRect } as Page & { wordRect(): typeof wordRect };
})();
pages.push(hero);

// ---------------------------------------------------------------- 1..5 · the flavours
const chapterLayers: HTMLElement[] = [];
FLAVOURS.forEach((f, k) => {
  const sec = document.createElement('section');
  sec.className = 'layer chap'; sec.dataset.page = String(k + 1); sec.setAttribute('aria-label', f.name);
  sec.style.setProperty('--c', f.ink); sec.style.setProperty('--a', f.accent);
  sec.innerHTML = `
    <div class="col">
      <p class="idx" data-in="1">0${k + 1} / 05 — ${f.name}</p>
      <p class="jp" data-in="2">${f.jp}</p>
      <p class="line">${f.line}</p>
      <p class="meta">${PRICE} · ${f.inside}</p>
    </div>`;
  $('.layer.hand').before(sec);
  chapterLayers.push(sec);
});

const makeChapter = (k: number): Page => {
  const f = FLAVOURS[k], d = dims[f.key] as Dim;
  const scene = new THREE.Scene();
  const ground = groundMat(); ground.uniforms.uCol.value = hex(f.ground);
  scene.add(mesh(ground));
  const wordCanvas = document.createElement('canvas');
  const wordTex = new THREE.CanvasTexture(wordCanvas); wordTex.flipY = false; wordTex.colorSpace = THREE.NoColorSpace;
  const word = mesh(pullMat(wordTex), QUAD, 1);
  const shadow = mesh(shadowMat(), QUAD, 2);
  U(shadow).uCol.value = hex(f.ground).multiplyScalar(0.35);
  const whole = mesh(spriteMat(wholes[k]), GRID, 6);
  const open = mesh(pullMat(opens[k]), QUAD, 6);
  U(open).uBand.value.set(d.band[0], d.band[1]); U(open).uVc.value = d.vc;
  scene.add(word, shadow, whole, open);
  // ingredients: the four biggest pieces, which fly out from behind the mochi as it opens
  const pd = ingDims(f.key).map((s, i) => ({ i, s, area: s[0] * s[1] })).sort((a, b) => b.area - a.area).slice(0, 4);
  const SPOT_W = [[0.355, 0.25, 0.14, -0.25, 1], [0.71, 0.2, 0.17, 0.2, 0.6], [0.83, 0.55, 0.13, -0.12, 1.3], [0.22, 0.66, 0.1, 0.35, 1.6]];
  const SPOT_T = [[0.17, 0.41, 0.09, -0.2, 1], [0.85, 0.39, 0.1, 0.2, 0.6], [0.84, 0.93, 0.08, -0.1, 1.3], [0.16, 0.94, 0.07, 0.3, 1.6]];
  const pieces = pd.map((p, j) => {
    const m = mesh(spriteMat(ings[k][p.i]), QUAD, j === 2 || j === 3 ? 8 : 4);
    scene.add(m);
    return { m, s: p.s, j, r: { x: 0, y: 0, w: 0, h: 0 }, rot: 0, depth: 0 };
  });
  const soft = new Soft();
  let L = { ww: 0, wh: 0, wx: 0, wy: 0, ow: 0, oh: 0, ox: 0, oy: 0, tw: 0, th: 0, tx: 0, ty: 0, cx: 0, cy: 0 };
  let opened = false, burst = false;
  chapRects[k] = () => ({ x: L.wx, y: L.wy, w: L.ww, h: L.wh });
  chapLand[k] = (v) => soft.impulse(v);
  const layout = () => {
    const P = portrait();
    // the big word, sized so that it still fits once torn
    const ts = Math.min(DPR, 2);
    const x = wordCanvas.getContext('2d', { willReadFrequently: true })!;
    x.font = '100px Dela';
    const w100 = x.measureText(f.word).width;
    const fs = Math.min((P ? 0.62 : 0.6) * W / w100 * 100, (P ? 0.14 : 0.3) * H);
    x.font = `${fs}px Dela`;
    const mt = x.measureText(f.word);
    const asc = mt.actualBoundingBoxAscent, pad = Math.ceil(fs * 0.06);
    const cw = Math.ceil(mt.width + pad * 2), ch = Math.ceil(asc + pad * 2);
    wordCanvas.width = Math.ceil(cw * ts); wordCanvas.height = Math.ceil(ch * ts);
    x.setTransform(ts, 0, 0, ts, 0, 0);
    x.clearRect(0, 0, cw, ch);
    x.font = `${fs}px Dela`; x.fillStyle = f.ink; x.textBaseline = 'alphabetic';
    x.fillText(f.word, pad, pad + asc);
    wordTex.needsUpdate = true;
    // tear through the stem nearest the middle, so the stretch is one solid bar of the letter itself
    const img = x.getImageData(0, 0, wordCanvas.width, wordCanvas.height).data;
    const CW = wordCanvas.width, y0 = Math.round((pad + asc * 0.04) * ts), y1 = Math.round((pad + asc * 0.96) * ts);
    const full = (c: number) => { let n = 0; for (let y = y0; y < y1; y++) n += img[(y * CW + c) * 4 + 3] > 140 ? 1 : 0; return n / (y1 - y0) > 0.985; };
    let best = CW / 2, bestD = 1e9;
    for (let c = 0; c < CW; c++) {
      if (!full(c)) continue;
      let e = c; while (e + 1 < CW && full(e + 1)) e++;
      const mid = (c + e) / 2, dd = Math.abs(mid - CW / 2);
      if (dd < bestD) { bestD = dd; best = mid; }
      c = e;
    }
    U(word).uBand.value.set((best - 0.5) / CW, (best + 0.5) / CW);
    U(word).uVc.value = (pad + asc * 0.5) / ch;
    const base = H * (P ? 0.83 : 0.955);
    L.tw = cw; L.th = ch; L.tx = (W - cw) / 2; L.ty = base - asc - pad;
    // the mochi rests on the word
    // sized for the torn width: the open mochi plus its gap is about twice the whole one
    const wh = P ? Math.min(0.26 * H, 0.46 * W * d.whole[1] / d.whole[0]) : Math.min(0.45 * H, 0.3 * W);
    const ww = wh * d.whole[0] / d.whole[1];
    L.wh = wh; L.ww = ww; L.wx = W / 2 - ww / 2; L.wy = base - asc + wh * 0.04 - wh;
    L.ow = ww * 1.42; L.oh = L.ow * d.open[1] / d.open[0];
    L.ox = W / 2 - L.ow / 2; L.oy = L.wy + wh - L.oh * 0.97;
    L.cx = W / 2; L.cy = L.wy + wh * 0.55;
    const spots = P ? SPOT_T : SPOT_W;
    pieces.forEach((p) => {
      const [sx, sy, sz, rot, depth] = spots[p.j], sc = sz * H / Math.max(p.s[0], p.s[1]);
      p.r = { x: sx * W, y: sy * H, w: p.s[0] * sc, h: p.s[1] * sc }; p.rot = rot; p.depth = depth;
    });
  };
  const update = (q: number, dt: number, time: number, active: boolean) => {
    const a = smooth(span(q, 0.06, 0.56));
    const sq = smooth(span(a, 0, 0.24)), swap = smooth(span(a, 0.2, 0.28));
    const g = ease(span(a, 0.24, 1));
    // whole: pressed by the cursor before it opens, pulled wide as it starts to tear
    const over = active && ptr.in && a < 0.2 && alphaAt(wholes[k], (ptr.x - L.wx) / L.ww, (ptr.y - L.wy) / L.wh) > 0.5;
    if (over) { soft.px = clamp((ptr.x - L.wx) / L.ww, 0.2, 0.8); soft.py = clamp((ptr.y - L.wy) / L.wh, 0.2, 0.7); }
    const wob = soft.apply(whole, dt, over, sq * 0.34 + Math.sin(time * 30) * sq * (1 - swap) * 0.01, sq * 0.13);
    rect(whole, L.wx, L.wy, L.ww, L.wh);
    U(whole).uOpacity.value = 1 - swap;
    whole.visible = swap < 1 && flyHide.chap !== k;
    // open: the halves part, the strands stretch and thin
    const gapPx = L.ow * 0.42 * g;
    rect(open, L.ox - gapPx / 2, L.oy, L.ow + gapPx, L.oh);
    const ou = U(open); ou.uGap.value = gapPx / L.ow; ou.uPinch.value = 0.55 * g; ou.uSag.value = 0.035 * g; ou.uErode.value = 0.25 * g; ou.uOpacity.value = swap;
    open.visible = swap > 0;
    // the word tears with it, by the same distance
    rect(word, L.tx - gapPx / 2, L.ty, L.tw + gapPx, L.th);
    const wu = U(word); wu.uGap.value = gapPx / L.tw; wu.uPinch.value = 0.95 * g; wu.uSag.value = 0;
    // shadow widens with the halves
    rect(shadow, L.cx - (L.ww * 0.5 + gapPx * 0.5 + L.ww * 0.18 * swap) , L.wy + L.wh * 0.88, L.ww + gapPx + L.ww * 0.36 * swap, L.wh * 0.2);
    U(shadow).uAlpha.value = (0.45 + wob) * (flyHide.chap === k ? 0.25 : 1);
    // a puff of starch the moment it tears
    if (active && a > 0.22 && !burst) { burst = true; puff(L.cx, L.wy + L.wh * 0.5, 46, L.ww * 0.5, 0.6); }
    if (a < 0.12) burst = false;
    // ingredients fly out from behind, then drift
    const e = outBack(span(a, 0.26, 0.86), 1.2);
    pieces.forEach((p) => {
      const ex = (ptr.sx - 0.5) * 22 * p.depth, ey = (ptr.sy - 0.5) * 14 * p.depth;
      const dx = Math.sin(time * 0.45 + p.j * 1.7) * 7 * p.depth, dy = Math.cos(time * 0.38 + p.j * 2.3) * 9;
      const x = mix(L.cx, p.r.x, e) + (dx + ex) * e, y = mix(L.cy, p.r.y, e) + (dy + ey) * e, s = mix(0.25, 1, clamp(e));
      rect(p.m, x - p.r.w * s / 2, y - p.r.h * s / 2, p.r.w * s, p.r.h * s);
      const u = U(p.m); u.uRot.value = mix(p.rot * 3, p.rot, clamp(e)) + Math.sin(time * 0.5 + p.j) * 0.04; u.uOpacity.value = smooth(span(a, 0.24, 0.36));
      p.m.visible = a > 0.24;
    });
    const isOpen = a > 0.6;
    if (isOpen !== opened) { opened = isOpen; chapterLayers[k].classList.toggle('open', isOpen); }
  };
  return { scene, dough: f.ground, ink: f.ink, ground: f.ground, layer: chapterLayers[k], layout, update };
};
FLAVOURS.forEach((_, k) => pages.push(makeChapter(k)));

// ---------------------------------------------------------------- 6 · by hand
const strikesEl = $('.strikes');
strikesEl.innerHTML = STRIKES.map((s, i) => `<li><b>0${i + 1}</b><span>${s}</span></li>`).join('');
const strikeLis = $$('li', strikesEl);
const pettan = $('.pettan');
const hand = (() => {
  const scene = new THREE.Scene();
  const ground = groundMat(); ground.uniforms.uCol.value = hex(HAND.ground); ground.uniforms.uGlowCol.value = hex('#3b4a86');
  scene.add(mesh(ground));
  const shadow = mesh(shadowMat(), QUAD, 1); U(shadow).uCol.value = hex('#05081a');
  const usu = mesh(spriteMat(usuTex), GRID, 3);
  const uu = U(usu); uu.uRegion.value.set(0.49, 0.4, 0.4, 0.27); uu.uBase.value = 0.62; uu.uRadius.value = 0.3;
  const kine = mesh(spriteMat(kineTex), GRID, 5);
  const KP = new THREE.Vector2(0.977, 0.035), KF = new THREE.Vector2(0.26, 0.83);
  scene.add(shadow, usu, kine);
  const THS = 0.66, THR = THS + 0.62;
  let R = { x: 0, y: 0, w: 0, h: 0 }, K = { w: 0, h: 0, px: 0, py: 0 }, D = { x: 0, y: 0 };
  const sq = new Spring(260, 7);
  let count = 0, strikeAt = -9, hit = false;
  const layout = () => {
    const P = portrait();
    const h = P ? Math.min(0.36 * H, 0.82 * W) : Math.min(0.56 * H, 0.38 * W), w = h * 1200 / 1174;
    R = { x: (P ? 0.5 : 0.64) * W - w / 2, y: H * (P ? 0.97 : 0.975) - h, w, h };
    D = { x: R.x + 0.49 * w, y: R.y + 0.33 * h };
    K.w = w * 1.12 * 1300 / 1200; K.h = K.w * 855 / 1300;
    // place the handle's end so the striking face lands on the dough at THS
    const fx = (KF.x - KP.x) * K.w, fy = (KF.y - KP.y) * K.h, c = Math.cos(THS), s = Math.sin(THS);
    K.px = D.x - (c * fx - s * fy); K.py = D.y - (s * fx + c * fy);
    rect(usu, R.x, R.y, R.w, R.h);
    rect(shadow, R.x - w * 0.08, R.y + h * 0.84, w * 1.16, h * 0.24);
    ground.uniforms.uGlow.value.set(D.x / W, D.y / H, 0.55, 0.55);
  };
  const update = (q: number, dt: number, time: number, active: boolean) => {
    const n = [0.1, 0.32, 0.54, 0.76].filter((t) => q >= t).length;
    if (n > count && active) { strikeAt = time; hit = false; }
    if (n !== count) { count = n; strikeLis.forEach((li, i) => { li.classList.toggle('on', i < n); li.classList.toggle('last', i === n - 1); }); }
    // the swing: down fast, a beat on the dough, back up with a little float
    const st = time - strikeAt;
    let th = THR;
    if (st < 0.2) th = mix(THR, THS, (st / 0.2) ** 2.2);
    else if (st < 0.95) th = mix(THS, THR, ease(span(st, 0.28, 0.95)));
    if (!hit && st >= 0.2 && st < 1) {
      hit = true; sq.v += 3.4;
      puff(D.x, D.y, 40, R.w * 0.32, 1);
      if (!calm) {
        pettan.style.left = `${D.x + (Math.random() - 0.3) * R.w * 0.5}px`; pettan.style.top = `${D.y - R.h * 0.42}px`;
        pettan.style.setProperty('--r', `${(Math.random() - 0.5) * 16}deg`);
        pettan.classList.remove('go'); void pettan.offsetWidth; pettan.classList.add('go');
      }
    }
    const s = sq.step(0, dt);
    uu.uSquash.value.set(s * 0.22, s * 0.5); uu.uDent.value = clamp(s * 3); uu.uPress.value.set(0.49, 0.33);
    const ku = U(kine); ku.uRot.value = th; ku.uPivot.value.copy(KP);
    rect(kine, K.px - KP.x * K.w, K.py - KP.y * K.h, K.w, K.h);
    void q; void dt;
  };
  return { scene, dough: HAND.ground, ink: HAND.ink, ground: HAND.ground, layer: $('.layer.hand'), layout, update };
})();
pages.push(hand);

// ---------------------------------------------------------------- 7 · the box
$('.box .price').textContent = BOX_PRICE;
const addBtn = $('.box .add');
addBtn.addEventListener('click', () => { addBtn.classList.add('done'); addBtn.textContent = 'Ordered — see you tomorrow'; });
const box = (() => {
  const scene = new THREE.Scene();
  const ground = groundMat(); ground.uniforms.uCol.value = hex(BOX.ground); ground.uniforms.uGlowCol.value = hex('#fbf6ee');
  scene.add(mesh(ground));
  const shadow = mesh(shadowMat(), QUAD, 1); U(shadow).uCol.value = hex('#3a2a1a');
  const sleeveShadow = mesh(shadowMat(), QUAD, 1); U(sleeveShadow).uCol.value = hex('#3a2a1a');
  const img = mesh(spriteMat(boxTex), QUAD, 2);
  // the closed box is the same photograph with its banded sleeve on: it slides in along the box's
  // own long axis from off-screen right and over the open box, band and all
  const sleeve = mesh(spriteMat(closedTex), QUAD, 4);
  scene.add(shadow, sleeveShadow, img, sleeve);
  const AX = new THREE.Vector2(1950, -282).normalize(); // back-left to back-right of the rim in the photo
  const BH = (dims.box as number[])[1] / (dims.box as number[])[0];
  let B = { x: 0, y: 0, w: 0, h: 0 };
  const layout = () => {
    const P = portrait();
    const w = P ? 0.94 * W : Math.min(0.6 * W, 1.5 * H), h = w * BH;
    B = { x: (P ? 0.5 : 0.6) * W - w / 2, y: (P ? 0.62 : 0.56) * H - h / 2, w, h };
    rect(img, B.x, B.y, B.w, B.h);
    rect(shadow, B.x + w * 0.02, B.y + h * 0.62, w * 0.98, h * 0.5);
    ground.uniforms.uGlow.value.set(0.6, 0.5, 0.6, 0.5);
  };
  const update = (q: number) => {
    const e = smooth(span(q, 0.08, 0.8));
    const travel = (W - B.x + 80) / AX.x;
    const d = (1 - e) ** 1.6 * travel;
    const x = B.x + AX.x * d, y = B.y + AX.y * d;
    rect(sleeve, x, y, B.w, B.h);
    sleeve.visible = e > 0.001;
    rect(sleeveShadow, x + B.w * 0.02, y + B.h * 0.62, B.w * 0.98, B.h * 0.5);
    U(sleeveShadow).uAlpha.value = 0.3 * (1 - e);
  };
  return { scene, dough: BOX.ground, ink: BOX.ink, ground: BOX.ground, layer: $('.layer.box'), layout, update };
})();
pages.push(box);

// ---------------------------------------------------------------- the timeline
const N = pages.length;
const TR = 0.95;
const DWELL = [0.4, 1.7, 1.7, 1.7, 1.7, 1.7, 2.3, 1.5];
const START: number[] = [];
let acc = 0;
DWELL.forEach((d, i) => { START[i] = acc; acc += d + (i < N - 1 ? TR : 0); });
const END = acc; // screens of scroll until the box has closed
const track = $('.track');
pages.forEach((p) => { p.layer.dataset.page = String(pages.indexOf(p)); });

const sheet = sheetMat(sheetRT.texture);
const sheetScene = new THREE.Scene(); sheetScene.add(mesh(sheet));

const indexEl = $('.index');
indexEl.innerHTML = FLAVOURS.map((f, k) => `<li><a href="#${f.key}" data-go="${k + 1}">0${k + 1}<b>${f.jp}</b></a></li>`).join('');
const indexLinks = $$('a', indexEl);

const lenis = calm ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.9 });
// Going somewhere (a mochi on the board, the menu, the index) is one stretch of dough straight to
// that page, never a scroll through everything between. A mochi clicked on the board flies across.
type Jump = { from: number; fromQ: number; to: number; at: number; endQ: number; fly: number; landed: boolean };
let jump: Jump | null = null;
const JUMP_MS = 2400;
const pageY = (i: number, q: number) => (START[i] + DWELL[i] * q) * SCR + 2;
const glide = (y: number, duration: number) => {
  if (lenis) lenis.scrollTo(y, { duration, easing: ease });
  else scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
};
const go = (i: number, q = 0, fly = -1) => {
  if (jump) return;
  if (i === current || calm) { glide(pageY(i, q), 1.6); return; }
  const s = (lenis ? lenis.scroll : scrollY) / SCR;
  jump = { from: current, fromQ: (s - START[current]) / DWELL[current], to: i, at: performance.now(), endQ: q, fly, landed: false };
  if (fly >= 0) { flyHide.hero = fly; flyHide.chap = fly; U(flyer).uTex.value = wholes[fly]; }
  lenis?.stop();
};
const flyer = mesh(spriteMat(wholes[0]), GRID, 20);
const flyScene = new THREE.Scene(); flyScene.add(flyer);
const flySoft = new Soft();
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(+a.dataset.go!, a.dataset.go === '7' ? 0.95 : 0); }));

const resize = () => {
  W = innerWidth; H = innerHeight; RES.set(W, H);
  renderer.setSize(W, H, false);
  const b = renderer.getDrawingBufferSize(new THREE.Vector2());
  sheetRT.setSize(b.x, b.y);
  track.style.height = `${(END + 1) * 100}vh`;
  SCR = track.getBoundingClientRect().height / (END + 1);
  pages.forEach((p) => p.layout());
};
resize();
let rt: ReturnType<typeof setTimeout>;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });

// ---------------------------------------------------------------- frame
let current = 0, last = performance.now(), shownInk = '';
const bootAt = performance.now();
const draw = (i: number) => { renderer.render(pages[i].scene, cam); };
const tick = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const time = now / 1000;
  let jp = -1;
  if (jump && now - jump.at >= JUMP_MS) {
    const j = jump; jump = null; flyHide.hero = flyHide.chap = -1;
    if (lenis) { lenis.start(); lenis.scrollTo(pageY(j.to, 0), { immediate: true, force: true }); }
    else scrollTo(0, pageY(j.to, 0));
    if (j.endQ > 0) setTimeout(() => glide(pageY(j.to, j.endQ), 2), 120);
  }
  if (jump) jp = (now - jump.at) / JUMP_MS;
  lenis?.raf(now);
  const s = (lenis ? lenis.scroll : scrollY) / SCR;
  ptr.sx += ((ptr.in ? ptr.x / W : 0.5) - ptr.sx) * Math.min(1, dt * 3); ptr.sy += ((ptr.in ? ptr.y / H : 0.5) - ptr.sy) * Math.min(1, dt * 3);

  // which pages are on screen
  let leave = -1, enter = -1, t = 0, cur = N - 1;
  for (let i = 0; i < N - 1; i++) {
    const a = START[i] + DWELL[i];
    if (s < a) { cur = i; break; }
    if (s < START[i + 1]) { leave = i; enter = i + 1; t = (s - a) / TR; cur = -1; break; }
  }
  if (jump) { leave = jump.from; enter = jump.to; t = ease(jp); cur = -1; }
  const after = cur === N - 1 && !jump ? Math.max(0, 1 - (END + 1 - s) * SCR / H) : 0; // the box page scrolling away to the footer
  const vis = new Set(cur >= 0 ? [cur] : [leave, enter]);
  current = cur >= 0 ? cur : t > 0.5 ? enter : leave;

  pages.forEach((p, i) => {
    if (!vis.has(i)) return;
    const q = jump ? (i === jump.from ? jump.fromQ : 0) : (s - START[i]) / DWELL[i];
    p.update(q, dt, time, !jump && i === current && (cur >= 0 || i === enter));
  });

  // DOM layers
  pages.forEach((p, i) => {
    const v = vis.has(i) && !(i === N - 1 && after >= 1);
    p.layer.classList.toggle('vis', v);
    if (!v) { p.layer.classList.remove('on'); return; }
    const rise = i === leave ? t * H : i === N - 1 ? after * H : 0;
    p.layer.style.transform = rise ? `translate3d(0,${-rise}px,0)` : '';
    if (rise) p.layer.style.setProperty('--rise', `${rise.toFixed(1)}px`);
    p.layer.classList.toggle('on', (i === leave || cur === i || (i === enter && t > 0.72)) && (i !== 0 || now - bootAt > 900 || s > 0.05));
    p.layer.classList.toggle('leaving', rise > 0);
  });
  const ink = pages[current].ink;
  if (ink !== shownInk) {
    shownInk = ink;
    document.body.style.setProperty('--ink', ink); document.body.style.setProperty('--ground', pages[current].ground);
    const theme = $('meta[name="theme-color"]'); theme.setAttribute('content', pages[current].ground);
  }
  indexEl.classList.toggle('on', current >= 1 && current <= 5);
  indexLinks.forEach((a, k) => a.classList.toggle('on', current === k + 1));

  // draw
  renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1); renderer.clear();
  if (leave >= 0 || after > 0) {
    const top = leave >= 0 ? leave : N - 1;
    if (leave >= 0) draw(enter);
    renderer.setRenderTarget(sheetRT); renderer.clear(); draw(top);
    renderer.setRenderTarget(null);
    sheet.uniforms.uRise.value = leave >= 0 ? t * H : after * H;
    sheet.uniforms.uT.value = leave >= 0 ? t : 1;
    sheet.uniforms.uCol.value = hex(pages[top].dough);
    sheet.uniforms.uSeed.value = top * 3.7;
    renderer.render(sheetScene, cam);
  } else draw(cur);
  // the clicked mochi crossing from the board to its page, over the stretching dough
  if (jump && jump.fly >= 0) {
    const k = jump.fly, a = heroRects[k], b = chapRects[k](), f = ease(span(jp, 0.04, 0.8));
    if (f < 1) {
      const arc = Math.sin(Math.PI * f), x = mix(a.x, b.x, f), w = mix(a.w, b.w, f), h = mix(a.h, b.h, f), y = mix(a.y, b.y, f) - arc * H * 0.12;
      flySoft.apply(flyer, dt, false, -0.06 * arc, -0.1 * arc);
      U(flyer).uRot.value = arc * 0.12 * (b.x > a.x ? 1 : -1);
      rect(flyer, x, y, w, h);
      renderer.render(flyScene, cam);
    } else if (!jump.landed) { jump.landed = true; flyHide.chap = -1; chapLand[k](-2.2); puff(b.x + b.w / 2, b.y + b.h * 0.95, 26, b.w * 0.45, 0.4); }
  }
  stepPuffs(dt);
  if (live.length) renderer.render(puffScene, cam);

  ptr.px = ptr.x; ptr.py = ptr.y;
  if (document.body.classList.contains('boot') && now - bootAt > 100) document.body.classList.remove('boot');
};
const frame = (now: number) => { tick(now); requestAnimationFrame(frame); };
requestAnimationFrame(frame);

// dev hook for checks
const bench = (n = 60) => {
  const gl = renderer.getContext(), px = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const t0 = performance.now();
  for (let i = 0; i < n; i++) { tick(last + 16.7); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  return ((performance.now() - t0) / n).toFixed(2);
};
(window as unknown as { __mochi: unknown }).__mochi = { START, DWELL, TR, END, go, pages, bench };
