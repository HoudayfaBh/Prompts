// OFFPISTE: the page. One number, `s`, is where the cable stands (0 = first
// product; it loops). Wheel, drag, arrows, keys and clicks all move `target`;
// `s` follows on a spring. Dropping in plays `open` (the board lies down, the
// camera cranes up) on a gsap timeline.
import * as THREE from 'three';
import gsap from 'gsap';
import { World, type Open } from './world';
import { products, lanes } from './data';
import { drawBase, drawStandIn } from './bases';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}offpiste/`;
const $ = <T extends Element>(q: string) => document.querySelector(q) as T;
const lite = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.body.classList.toggle('lite', lite);
const params = new URLSearchParams(location.search);
const portrait = () => innerHeight > innerWidth * 1.1;

// generated top sheets so far; the rest wear a stand-in
const ART = new Set(['pigeon-control', 'low-battery']);

const N = products.length;
const world = new World($<HTMLCanvasElement>('canvas.rack'), products, lite);
const mod = (k: number) => ((k % N) + N) % N;

const st = {
  target: params.has('at') ? Number(params.get('at')) : 0,
  s: -6, v: 0,
  stiff: 3.6,                     // low for the arrival, then brisk
  mode: 'row' as 'row' | 'opening' | 'page' | 'closing',
  drag: null as null | { x: number; s0: number; moved: boolean; lastX: number; lastT: number; vel: number },
  px: -100, py: -100, pvx: 0, lastPX: -100, lastPT: 0,
  shown: -1,
  flipWant: 0,
};
const open: Open = { lay: 0, crane: 0, flip: 0 };
if (calm) st.s = st.target;

// ---------------------------------------------------------------- textures

const maxAniso = world.renderer.capabilities.getMaxAnisotropy();
function canvasTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  return t;
}
await Promise.all([document.fonts.load('100px "Dela Gothic One"'), document.fonts.load('20px "Geist Mono"')]);
const loader = new THREE.TextureLoader();
products.forEach((p, i) => {
  const baseTex = canvasTex(drawBase(p, lite ? 320 : 512));
  world.setMaps(i, canvasTex(drawStandIn(p, 256)), baseTex);
  if (ART.has(p.slug)) {
    loader.load(`${base}top/${p.slug}.webp`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
      world.setMaps(i, t, baseTex);
    });
  }
});

// ---------------------------------------------------------------- lanes, label

const laneNav = $<HTMLElement>('nav.lanes');
laneNav.innerHTML = lanes.map((l) => `<button type="button" data-lane="${l.key}">${l.label}</button>`).join('');
laneNav.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button'); if (!b || st.mode !== 'row') return;
  const lane = b.dataset.lane;
  if (lane === 'all') return;
  const c = Math.round(st.target);
  for (let j = 1; j <= N; j++) if (products[mod(c + j)].lane === lane) { go(c + j); return; }
});

const nameEl = $<HTMLElement>('.label .name');
const typeEl = $<HTMLElement>('.facts .type span'), sizesEl = $<HTMLElement>('.facts .sizes span'), priceEl = $<HTMLElement>('.facts .price span');
const countEl = $<HTMLElement>('.count b');
const lines = (name: string) => name.toUpperCase().split(' ').map((w) => `<span class="ln"><span>${w}</span></span>`).join('');

function showLabel(k: number, dir: number) {
  const p = products[mod(k)];
  countEl.textContent = String(mod(k) + 1).padStart(2, '0');
  laneNav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.lane === p.lane));
  // the name: old lines drop out, new ones rise in
  const old = [...nameEl.querySelectorAll<HTMLElement>('.ln > span')];
  if (!old.length) nameEl.innerHTML = lines(p.name);
  else {
    gsap.killTweensOf(old);
    gsap.to(old, { yPercent: -110 * dir, duration: 0.16, ease: 'power2.in', stagger: 0.03, onComplete: () => {
      nameEl.innerHTML = lines(products[mod(st.shown)].name);
      gsap.fromTo(nameEl.querySelectorAll('.ln > span'), { yPercent: 110 * dir }, { yPercent: 0, duration: 0.42, ease: 'power3.out', stagger: 0.05 });
    } });
  }
  const swap = (el: HTMLElement, text: string, delay: number) => {
    gsap.killTweensOf(el);
    gsap.timeline({ delay })
      .to(el, { yPercent: -110 * dir, duration: 0.16, ease: 'power2.in' })
      .add(() => { el.textContent = text; })
      .fromTo(el, { yPercent: 110 * dir }, { yPercent: 0, duration: 0.32, ease: 'power3.out' });
  };
  swap(typeEl, p.type, 0.02);
  swap(sizesEl, `${p.sizes} cm`, 0.05);
  swap(priceEl, `€${p.price}`, 0.08);
}

// ---------------------------------------------------------------- moving

function go(k: number) { if (st.mode === 'row') st.target = k; }
function step(n: number) { go(Math.round(st.target) + n); }

addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Enter' && st.mode === 'row') dropIn();
  else if (e.key === 'Escape') climbOut();
});

// one board per scroll gesture: a step, then nothing until the wheel goes quiet.
// A long, steady scroll still moves on, but no faster than a board a second.
let wheelAcc = 0, wheelReady = true, lastStep = 0, quiet = 0;
addEventListener('wheel', (e) => {
  e.preventDefault();
  if (st.mode !== 'row') return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  const now = performance.now();
  wheelAcc += d;
  clearTimeout(quiet);
  quiet = window.setTimeout(() => { wheelReady = true; wheelAcc = 0; }, 220);
  if (wheelReady && Math.abs(wheelAcc) > 40) {
    step(Math.sign(wheelAcc)); wheelReady = false; lastStep = now; wheelAcc = 0;
  } else if (!wheelReady && now - lastStep > 1000 && Math.abs(wheelAcc) > 600) {
    step(Math.sign(wheelAcc)); lastStep = now; wheelAcc = 0;
  }
}, { passive: false });

addEventListener('pointerdown', (e) => {
  st.px = e.clientX; st.py = e.clientY;
  if (st.mode !== 'row' || (e.target as HTMLElement).closest('button, a')) return;
  st.drag = { x: e.clientX, s0: st.s, moved: false, lastX: e.clientX, lastT: performance.now(), vel: 0 };
});
addEventListener('pointermove', (e) => {
  const now = performance.now();
  const dtp = Math.max(8, now - st.lastPT);
  st.pvx = st.pvx * 0.5 + ((e.clientX - st.lastPX) / dtp) * 0.5;
  st.lastPX = e.clientX; st.lastPT = now;
  st.px = e.clientX; st.py = e.clientY;
  const d = st.drag; if (!d) return;
  const dx = e.clientX - d.x;
  if (Math.abs(dx) > 6) d.moved = true;
  if (d.moved) {
    const slot = world.slotPx(), dt = Math.max(1, now - d.lastT);
    d.vel = d.vel * 0.6 + (-(e.clientX - d.lastX) / slot / dt * 1000) * 0.4;
    d.lastX = e.clientX; d.lastT = now;
    st.s = d.s0 - dx / slot; st.v = 0; st.target = st.s;
  }
});
addEventListener('pointerup', (e) => {
  const d = st.drag; st.drag = null;
  if (!d) return;
  if (d.moved) { st.target = Math.round(st.s + d.vel * 0.18); st.v = d.vel; return; }
  if ((e.target as HTMLElement).closest('button, a')) return;
  const k = world.pick(e.clientX, e.clientY, st.s);
  if (k === null) return;
  if (k === Math.round(st.target) && Math.abs(st.s - st.target) < 0.25) dropIn();
  else go(k);
});

document.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'prev') step(-1);
  else if (act === 'next') step(1);
  else if (act === 'open') dropIn();
  else if (act === 'close') climbOut();
  else if (act === 'add') addToBag(e.target as HTMLElement);
});

let bag = 0;
function addToBag(el: HTMLElement) {
  const btn = el.closest('button')!;
  bag++; $('.bag b').textContent = String(bag);
  btn.textContent = 'In the bag';
  gsap.fromTo('.bag b', { scale: 1.6 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' });
  setTimeout(() => { btn.textContent = 'Add to bag'; }, 1600);
}

// ---------------------------------------------------------------- dropping in

let tl: gsap.core.Timeline | null = null;
const pageEl = $<HTMLElement>('.page');

function fillPage(k: number) {
  const p = products[mod(k)];
  $('.page .kicker').textContent = `${String(mod(k) + 1).padStart(2, '0')} — ${p.type} / ${p.lane}`;
  $('.page .title').innerHTML = lines(p.name);
  $('.page .meta').textContent = `${p.sizes} cm — €${p.price}`;
  $('.page .line').textContent = p.line;
  $('.page .credit').textContent = p.credit;
}

function dropIn() {
  if (st.mode !== 'row') return;
  const k = Math.round(st.target);
  st.mode = 'opening'; st.target = k; st.s = k; st.v = 0;
  fillPage(k);
  document.body.classList.add('leaving');
  cursorEl.classList.remove('go', 'hot');
  tl = gsap.timeline({
    onComplete: () => { st.mode = 'page'; },
    onReverseComplete: () => { st.mode = 'row'; document.body.classList.remove('leaving'); },
  })
    .to(open, { lay: 1, duration: 0.95, ease: 'power1.inOut' }, 0)
    .to(open, { crane: 1, duration: 1.55, ease: 'none' }, 0.12)
    .add(() => {
      const on = !tl!.reversed();
      document.body.classList.toggle('on-page', on);
      pageEl.setAttribute('aria-hidden', on ? 'false' : 'true');
    }, 1.15);
}

function climbOut() {
  if (st.mode !== 'page' || !tl) return;
  st.mode = 'closing';
  st.flipWant = 0;
  document.body.classList.remove('on-page');
  tl.timeScale(1.35).reverse();
}

// ---------------------------------------------------------------- frame

const cursorEl = $<HTMLElement>('.cursor');
let cx = -100, cy = -100;

function resize() { world.resize(innerWidth, innerHeight, portrait()); }
addEventListener('resize', resize);
resize();

let last = performance.now(), t0 = last;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = (now - t0) / 1000;

  if (!st.drag) {
    const w = st.stiff;
    const a = w * w * (st.target - st.s) - 2 * w * st.v;
    st.v += a * dt; st.s += st.v * dt;
    if (Math.abs(st.target - st.s) < 1e-4 && Math.abs(st.v) < 1e-3) { st.s = st.target; st.v = 0; }
  }
  if (t > 1.6) st.stiff = Math.min(6.8, st.stiff + dt * 12);

  const c = Math.round(st.s);
  if (c !== st.shown) { const dir = st.shown < 0 ? 1 : Math.sign(c - st.shown) || 1; st.shown = c; showLabel(c, dir); }

  const hot = st.mode === 'row' && !st.drag ? world.pick(st.px, st.py, st.s) : null;
  const onPick = hot !== null && hot === Math.round(st.target) && Math.abs(st.s - st.target) < 0.3;
  cursorEl.classList.toggle('go', onPick);
  cursorEl.classList.toggle('hot', hot !== null && !onPick);

  // on the page, hovering the board rolls it over to its base
  if (st.mode === 'page' && !lite) {
    st.flipWant = Math.abs(st.py - innerHeight * 0.52) < innerHeight * 0.13 && Math.abs(st.px - innerWidth / 2) < innerWidth * 0.33 ? 1 : 0;
  }
  open.flip += (st.flipWant - open.flip) * (1 - Math.exp(-dt * 4));

  const knock = st.mode === 'row' && Math.abs(st.pvx) > 0.05 ? { x: st.px, y: st.py, vx: st.pvx } : null;
  st.pvx *= Math.exp(-dt * 10);
  world.update({ s: st.s, t, open, knock, portrait: portrait() }, dt);
  world.render();

  cx += (st.px - cx) * (1 - Math.exp(-dt * 30)); cy += (st.py - cy) * (1 - Math.exp(-dt * 30));
  cursorEl.style.transform = `translate(${cx}px, ${cy}px)`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
requestAnimationFrame(() => document.body.classList.remove('boot'));
if (params.has('debug')) Object.assign(window, { op: { st, open, get tl() { return tl; }, dropIn, climbOut } });

// another session's edit to a shared file must not reload this page
if (import.meta.hot) {
  import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) =>
    p?.triggeredBy && !p.triggeredBy.includes('/offpiste/') ? new Promise(() => {}) : undefined);
}
