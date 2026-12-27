import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/fragment-mono/400.css';
import './style.css';
import * as THREE from 'three';
import Lenis from 'lenis';
import { Device, DIM, FINISHES, type Finish } from './device';
import { studioEnvironment } from './studio';
import { Post } from './post';
import { Beam, Dot, Dust, capsuleShadow } from './laser';
import { Room, SHOTS } from './room';
import { drawing } from './drawing';
import { MODES } from './display';

// Decline full reloads caused by other heroes' files on the shared dev server.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) => (p?.triggeredBy && !p.triggeredBy.includes('/vector/') ? new Promise(() => {}) : undefined));

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const q = new URLSearchParams(location.search);
const coarse = matchMedia('(hover: none)').matches;
const lite = q.has('lite') || (!q.has('full') && coarse && Math.min(screen.width, screen.height) < 820);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smoother = (t: number) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const win = (l: number, [a, b, c, d]: number[]) => smooth(a, b, l) * (1 - smooth(c, d, l));
if (lite) document.documentElement.classList.add('lite');

await Promise.race([Promise.all([document.fonts.load('600 40px "Archivo Variable"'), document.fonts.load('400 40px "Fragment Mono"')]), new Promise((r) => setTimeout(r, 2500))]);

// ---------- renderer ----------
const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, lite ? 1.5 : 2);
renderer.setPixelRatio(DPR);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const post = new Post(renderer, lite ? 0 : 4);
const scene = new THREE.Scene();
scene.environment = studioEnvironment(renderer);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 8000);
const dev = new Device(renderer.capabilities.getMaxAnisotropy());
if (lite) { dev.mats.glass.transmission = 0; dev.mats.glass.opacity = 1; dev.mats.glass.color.set('#20262a'); }
const holder = new THREE.Group(); holder.add(dev.root); scene.add(holder);
const beam = new Beam(); const dot = new Dot(); const dust = new Dust(lite ? 500 : 1400);
scene.add(beam.mesh, dot.mesh, dust.points);
const shadowA = capsuleShadow(13.4, 2.0, 0.25, 0.55), shadowB = capsuleShadow(14.5, 3.6, 1.4, 0.32);
const shadow = new THREE.Group(); shadow.add(shadowB, shadowA); shadowA.position.y = 0.01; scene.add(shadow);
const standShadow = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!; const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(0.22, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0, alphaMap: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; scene.add(m); return m;
})();

// ---------- layout ----------
const LEN = 10.9;                  // pinned screens in the instrument track
const track = $('#instrument');
track.style.height = `${(LEN + 1) * 100}vh`;
$('#formats').style.height = '420vh';
// the canvas's own height: on a phone it stays the same whether the address bar shows or not
let vh = canvas.clientHeight, vw = innerWidth;
const L = { instr: 1, field: 0, spec: 0, order: 0, orderLen: 2.3, foot: 0 };
function measure() {
  vh = canvas.clientHeight; vw = innerWidth;
  const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
  L.instr = top(track) / vh; L.field = top($('#formats')) / vh; L.spec = top($('#spec')) / vh; L.order = top($('#order')) / vh; L.foot = top($('.foot')) / vh;
  L.orderLen = $('#order').offsetHeight / vh;
}

// ---------- camera path through the instrument and the room (l = screens into the track) ----------
type Key = { l: number; t: number[]; p: number[]; fov: number };
const K = (l: number, t: number[], p: number[], fov: number): Key => ({ l, t, p, fov });
const KEYS: Key[] = [
  K(-1.0, [-0.9, -1.2, -4.9], [-0.9, 86, 4.6], 23),
  K(0.0, [-3.4, 0.2, 0.4], [13, 9.5, 23], 29),
  K(0.95, [-3.2, 0.2, 0.2], [14, 8.5, 22], 29),
  K(1.75, [-1.8, 0.1, 5.6], [8.2, 3.0, 16.8], 27),
  K(2.15, [-1.4, 0.2, 7.8], [3.5, 2.6, 21], 28),
  K(2.45, [0.2, 0.3, 10.8], [-14.5, 3.6, 10.2], 31),
  K(3.45, [0.2, 0.3, 10.6], [-15, 3.8, 10.0], 31),
  K(3.85, [0, 1.2, 5.5], [-25, 10.5, 15], 31),
  K(4.55, [0, 1.8, 0.5], [-27, 12.5, 6], 33),
  K(5.25, [0, 1.4, -4.5], [-22, 9.5, 0.5], 33),
  K(5.85, [0, 2.9, -5.2], [-8.96, 9.76, -12.62], 25),
  K(6.95, [0, 2.9, -5.0], [-9.52, 10.18, -12.28], 25),
  K(7.5, [0, 0.4, 0.8], [-3.2, 17, 0.9], 30),
  K(8.25, [35, 15, -20], [-1625, 1535, 1530], 15),
  K(9.45, [35, 10, -15], [-1645, 1555, 1550], 15),
  K(10.25, [-170, -120, 83], [-170, 4100, 330], 14.5),
  K(LEN, [-170, -120, 83], [-170, 4100, 330], 14.5),
];
const KD = KEYS.map((k) => {
  const t = new THREE.Vector3(...k.t), d = new THREE.Vector3(...k.p).sub(t);
  return { l: k.l, t, dir: d.clone().normalize(), ld: Math.log(d.length()), fov: k.fov };
});
const cr = (a: number, b: number, c: number, d: number, u: number) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
const crV = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u: number, out: THREE.Vector3) => out.set(cr(a.x, b.x, c.x, d.x, u), cr(a.y, b.y, c.y, d.y, u), cr(a.z, b.z, c.z, d.z, u));
const camT = new THREE.Vector3(), camD = new THREE.Vector3();
function pathAt(l: number) {
  l = clamp(l, KD[0].l, KD[KD.length - 1].l);
  let i = 0; while (i < KD.length - 2 && l > KD[i + 1].l) i++;
  const a = KD[Math.max(0, i - 1)], b = KD[i], c = KD[i + 1], d = KD[Math.min(KD.length - 1, i + 2)];
  const u = smoother((l - b.l) / (c.l - b.l));
  const hold = b.t.distanceTo(c.t) < 1e-6 && b.dir.distanceTo(c.dir) < 1e-6 && Math.abs(b.ld - c.ld) < 1e-6;
  const A = hold ? b : a, Dk = hold ? c : d;
  crV(A.t, b.t, c.t, Dk.t, u, camT);
  crV(A.dir, b.dir, c.dir, Dk.dir, u, camD).normalize();
  const dist = Math.exp(cr(A.ld, b.ld, c.ld, Dk.ld, u));
  camera.position.copy(camT).addScaledVector(camD, dist);
  camera.fov = b.fov + (c.fov - b.fov) * u;
  camera.near = Math.max(0.3, dist * 0.03); camera.far = Math.max(400, dist * 6);
  camera.lookAt(camT);
  fitFov(); camera.updateProjectionMatrix();
}

// ---------- reveal headings letter by letter ----------
for (const el of $$('.reveal')) {
  const walk = (n: Node) => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const ch of c.textContent!.split(/(\s+)/)) {
          if (!ch) continue;
          if (/^\s+$/.test(ch)) { frag.append(' '); continue; }
          const w = document.createElement('span'); w.style.display = 'inline-block'; w.style.whiteSpace = 'nowrap';
          for (const x of ch) { const s = document.createElement('span'); s.className = 'ch'; s.textContent = x; s.style.setProperty('--d', `${(Math.random() * 0.5).toFixed(2)}s`); w.append(s); }
          frag.append(w);
        }
        c.replaceWith(frag);
      } else if (c.nodeType === 1 && (c as Element).tagName !== 'BR') walk(c);
    }
  };
  walk(el);
}
const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)), { threshold: 0.2 });
$$('.reveal').filter((e) => !e.closest('.beat')).forEach((e) => io.observe(e));

// ---------- beats ----------
const BEATS: Record<string, number[]> = {
  hero: [-0.6, -0.25, 0.9, 1.2], axis: [1.3, 1.6, 2.05, 2.3], time: [2.4, 2.65, 3.4, 3.65], inside: [3.85, 4.15, 5.15, 5.4],
  ring: [5.7, 6.0, 6.95, 7.2], room: [7.85, 8.2, 9.55, 9.8], plan: [9.9, 10.2, 99, 99],
};
const beats = $$('.beat').map((el) => ({ el, w: BEATS[el.dataset.beat!], rev: $$('.reveal', el), on: false }));
const pager = $$('.pager i');

// ---------- labels pinned to the instrument ----------
type TagDef = { mark: string; title: string; sub: string; dx: number; dy: number; beat: number[]; after?: number };
const TAGS: TagDef[] = [
  { mark: 'lens', title: 'Coaxial optic', sub: '[01] Ø 15.6 · f/1.4', dx: 150, dy: 70, beat: [-0.2, 0.15, 0.85, 1.1] },
  { mark: 'display', title: 'OLED strip, 1 400 nit', sub: '[02] 60 mm', dx: 120, dy: -110, beat: [-0.15, 0.2, 0.85, 1.1] },
  { mark: 'ring', title: 'Mode ring, 4 detents', sub: '[03] knurled 316L', dx: -40, dy: -120, beat: [-0.1, 0.25, 0.85, 1.1] },
  { mark: 'datum', title: 'Datum A', sub: '[04] rear reference', dx: -150, dy: 60, beat: [-0.05, 0.3, 0.85, 1.1] },
  { mark: 'front', title: 'Sapphire window & lens', sub: 'Ø 15.6, AR-coated', dx: 40, dy: -150, beat: [4.0, 4.3, 5.05, 5.3], after: 0.55 },
  { mark: 'splitter', title: 'Beam splitter', sub: 'coaxial prism', dx: 60, dy: -90, beat: [4.0, 4.3, 5.05, 5.3], after: 0.8 },
  { mark: 'laser', title: '520 nm laser diode', sub: 'Class 2, < 1 mW', dx: 80, dy: 90, beat: [4.0, 4.3, 5.05, 5.3], after: 0.75 },
  { mark: 'apd', title: 'Avalanche photodiode', sub: 'receiver', dx: -30, dy: 120, beat: [4.0, 4.3, 5.05, 5.3], after: 0.7 },
  { mark: 'tdc', title: 'VX-1 timing core', sub: '9 ps step', dx: -40, dy: -150, beat: [4.0, 4.3, 5.05, 5.3], after: 0.75 },
  { mark: 'display', title: 'OLED module', sub: 'flex to main board', dx: 80, dy: -70, beat: [4.0, 4.3, 5.05, 5.3], after: 0.7 },
  { mark: 'cell', title: '1 600 mAh cell', sub: 'Li-ion, USB-C', dx: -60, dy: 110, beat: [4.0, 4.3, 5.05, 5.3], after: 0.78 },
  { mark: 'spine', title: '6061 spine', sub: 'machined carrier', dx: 50, dy: 120, beat: [4.0, 4.3, 5.05, 5.3], after: 0.85 },
];
const tagsEl = $('.tags');
const tagSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); tagsEl.append(tagSvg);
const tags = TAGS.map((d) => {
  const el = document.createElement('div'); el.className = `tag${d.dx < 0 ? ' left' : ''}`;
  el.innerHTML = `<div class="tag-box"><em>${d.sub}</em>${d.title}</div>`;
  tagsEl.append(el);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); tagSvg.append(path);
  const dotc = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dotc.setAttribute('r', '2.5'); tagSvg.append(dotc);
  return { d, el, box: el.firstElementChild as HTMLElement, path, dotc };
});

// ---------- room ----------
const room = new Room($<SVGSVGElement>('.room'));

// ---------- drawing ----------
{
  const d = drawing(); const svg = $<SVGSVGElement>('.drawing');
  svg.setAttribute('viewBox', d.viewBox); svg.innerHTML = d.svg;
  const rows = $$('.spec-t tr[data-dim]');
  const hot = (id: string | null) => {
    $$('.drawing g.dim').forEach((g) => g.classList.toggle('hot', g.getAttribute('data-dim') === id));
    rows.forEach((r) => r.classList.toggle('hot', r.dataset.dim === id));
  };
  rows.forEach((r) => { r.addEventListener('pointerenter', () => hot(r.dataset.dim!)); r.addEventListener('pointerleave', () => hot(null)); });
  $$('.drawing g.dim').forEach((g) => { g.addEventListener('pointerenter', () => hot(g.getAttribute('data-dim'))); g.addEventListener('pointerleave', () => hot(null)); });
}

// ---------- formats wall ----------
const dots = Array.from({ length: 60 }, (_, i) => { const x = 10 + (i % 10) * 9 + (((i / 10) | 0) % 2) * 4, y = 12 + ((i / 10) | 0) * 11; return `<circle class="f" cx="${x}" cy="${y}" r="${i % 7 === 0 ? 1.8 : 1.1}"/>`; }).join('');
const FORMATS: { n: string; d: string; tags: string[]; g: string }[] = [
  { n: 'DXF', d: 'Plan, layers kept', tags: ['arch', 'int', 'survey'], g: '<path d="M8 10h84v60H8zM8 40h34M58 10v26M58 50v20M42 40a16 16 0 0 1 16-16"/><path class="g" d="M8 76h84M8 73v6M92 73v6"/>' },
  { n: 'DWG', d: 'For CAD offices', tags: ['arch', 'eng'], g: '<path d="M14 14h60v20h12v32H14z M14 46h30v20M44 34h30"/><path class="g" d="M96 14v52M93 14h6M93 66h6"/>' },
  { n: 'IFC', d: 'Walls, slabs, openings', tags: ['arch', 'eng'], g: '<path d="M10 52l40-20 40 20-40 20zM10 52V22l40-20v30M50 2l40 20v30"/><path d="M60 15l18 9v14l-18-9z" class="g"/>' },
  { n: 'PDF', d: 'Dimensioned sheet', tags: ['arch', 'int'], g: '<path d="M14 6h72v68H14zM14 58h72M54 58v16M54 66h32M24 18h40v26H24z"/><path class="g" d="M24 50h40M24 47v6M64 47v6"/>' },
  { n: 'CSV', d: 'Every reading, raw', tags: ['eng', 'survey'], g: '<path d="M8 12h84M8 26h84M8 40h84M8 54h84M8 68h84M30 12v56M62 12v56"/><path class="g" d="M8 26h84"/>' },
  { n: 'USDZ', d: 'The room in AR', tags: ['arch', 'int'], g: '<path d="M30 30l20-10 20 10v24L50 64 30 54zM30 30l20 10 20-10M50 40v24"/><path class="g" d="M8 8h12M8 8v12M92 8H80M92 8v12M8 72h12M8 72V60M92 72H80M92 72V60"/>' },
  { n: 'E57', d: 'Point list, georeferenced', tags: ['eng', 'survey'], g: dots + '<path class="g" d="M10 66L91 12"/>' },
  { n: 'SVG', d: 'Elevations to scale', tags: ['arch', 'int'], g: '<path d="M6 70h88M14 70V22h72v48M24 32h16v22H24zM60 32h16v22H60zM44 70V46h12v24"/><path class="g" d="M14 16h72M14 13v6M86 13v6"/>' },
  { n: 'JSON', d: 'API for your tools', tags: ['eng', 'survey'], g: '<path d="M30 8q-10 0-10 10v14q0 8-8 8 8 0 8 8v14q0 10 10 10M70 8q10 0 10 10v14q0 8 8 8-8 0-8 8v14q0 10-10 10"/><path class="g" d="M38 30h24M38 40h16M38 50h20"/>' },
  { n: 'OBJ', d: 'Mesh for rendering', tags: ['int'], g: '<path d="M50 6l38 20v28L50 74 12 54V26zM12 26l38 20 38-20M50 46v28M31 16l38 20M69 16L31 36M12 40l38 20 38-20"/><path class="g" d="M50 6l38 20"/>' },
];
const strip = $('.strip');
strip.innerHTML = FORMATS.map((f, i) => `<article class="tile" data-tags="${f.tags.join(' ')}"><div class="tile-h"><span>${String(i + 1).padStart(2, '0')}</span><span>.${f.n.toLowerCase()}</span></div><svg viewBox="0 0 100 80" aria-hidden="true">${f.g}</svg><div class="tile-f"><b>${f.n}</b><span>${f.d}</span></div><i class="tile-go">Export ↗</i></article>`).join('');
const tiles = $$('.tile', strip);
let chipLock = 'all';
const showTags = (d: string) => tiles.forEach((t) => t.classList.toggle('dim', d !== 'all' && !t.dataset.tags!.split(' ').includes(d)));
$$('.chips button').forEach((b) => {
  b.addEventListener('pointerenter', () => showTags(b.dataset.d!));
  b.addEventListener('pointerleave', () => showTags(chipLock));
  b.addEventListener('click', () => { chipLock = b.dataset.d!; $$('.chips button').forEach((x) => x.classList.toggle('on', x === b)); showTags(chipLock); });
});
const fmtI = $('.fmt-i');
let lastFmt = -1;

// ---------- units ----------
let unit: 'mm' | 'in' = 'mm';
const unitEls = $$('[data-mm]').concat($$('[data-m]'));
function applyUnits() {
  for (const el of unitEls) {
    if (el.dataset.mm) { const v = +el.dataset.mm; el.textContent = unit === 'mm' ? el.dataset.mm : `${(v / 25.4).toFixed(v < 5 ? 3 : 2)}″`; }
    else if (el.dataset.m) { const v = +el.dataset.m; el.textContent = unit === 'mm' ? `${v} m` : `${Math.round(v * 3.2808)} ft`; }
  }
  dev.display.unit = unit; readingU.textContent = unit;
  $$('.units button').forEach((b) => b.classList.toggle('on', b.dataset.u === unit));
}
$$('.units button').forEach((b) => b.addEventListener('click', () => { unit = b.dataset.u as 'mm' | 'in'; applyUnits(); }));

// ---------- finish ----------
let wipeT = 1, wipeOn = false;
function setFinish(f: Finish) {
  if (f === dev.finish && !wipeOn) return;
  dev.beginFinish(f); wipeT = 0; wipeOn = true;
  $$('.sw').forEach((s) => s.classList.toggle('on', s.dataset.finish === f));
  $$('.finish-name').forEach((n) => (n.textContent = FINISHES[f].name));
}
$$('.sw').forEach((s) => s.addEventListener('click', () => setFinish(s.dataset.finish as Finish)));

// ---------- nav ----------
const pillWrap = $('.pill-wrap'), pillN = $('.pill-n'), pillT = $('.pill-t');
$('.pill').addEventListener('click', () => { const o = pillWrap.classList.toggle('open'); $('.pill').setAttribute('aria-expanded', String(o)); });
document.addEventListener('pointerdown', (e) => { if (!pillWrap.contains(e.target as Node)) pillWrap.classList.remove('open'); });
const SECS = ['Introduction', 'Instrument', 'Space', 'Formats', 'Specification', 'Order'];
const lenis = new Lenis({ lerp: reduced ? 1 : 0.1, smoothWheel: !reduced, wheelMultiplier: 0.9, touchMultiplier: 1.2 });
const goto = (S: number) => lenis.scrollTo(S * vh, { duration: 1.6 });
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault(); pillWrap.classList.remove('open');
  const id = a.getAttribute('href')!.slice(1); const at = a.dataset.at;
  const finish = a.dataset.finish as Finish | undefined; if (finish) setFinish(finish);
  if (at) goto(L.instr + +at);
  else if (id === 'instrument') goto(L.instr);
  else if (id === 'order') goto(L.order + 0.6);
  else if (id === 'field') goto(L.field);
  else if (id === 'spec') goto(L.spec);
  else goto(0);
}));

// ---------- pointer ----------
const pointer = { x: vw * 0.7, y: vh * 0.6, has: false, last: 0, inside: true };
addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.has = true; pointer.last = performance.now(); pointer.inside = true; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; });
addEventListener('pointerdown', (e) => { if (coarse) { pointer.x = e.clientX; pointer.y = e.clientY; pointer.has = true; pointer.last = performance.now(); pointer.inside = true; } }, { passive: true });

const reading = $('.reading'), readingV = $('.reading-v'), readingU = $('.reading-u');
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const paperPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), DIM.R - 0.2); // y = -1.2
const aim = { yaw: Math.PI / 2 - 0.42, vel: 0, on: 0, target: new THREE.Vector3(9, -1.2, 2), smoothT: new THREE.Vector3(9, -1.2, 2), dist: 0 };
const REST_YAW = Math.PI / 2 - 0.42;
const tilt = { x: 0, y: 0 };

// ---------- measuring rings on the paper: labels (the lines are drawn in the composite) ----------
const ringLabels = [10, 15, 20, 25].map((r) => ({ r, a: 24, deg: false, el: document.createElement('span') }))
  .concat([0, 45, 135, 180, 225, 270, 315].map((d) => ({ r: 29.2, a: d, deg: true, el: document.createElement('span') })));
const introHead = $('.intro-head');
ringLabels.forEach((l) => { l.el.className = l.deg ? 'deg' : ''; $('.rings-l').append(l.el); });
let ringUnit = '';

// ---------- state ----------
let S = 0, lastT = performance.now(), time = 0;
let renderScale = lite ? 0.8 : (q.has('rs') ? +q.get('rs')! : 0.85);
const frameTimes: number[] = [];
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), fwd = new THREE.Vector3();
const qHero = new THREE.Quaternion(), qStand = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, Math.PI, 0, 'YXZ'));
let mode: 'instr' | 'order' = 'instr';

function resize() {
  measure();
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh; camera.updateProjectionMatrix();
  applyScale();
  room.setSize(vw, vh);
}
function applyScale() {
  post.setSize(Math.max(2, Math.round(vw * DPR * renderScale)), Math.max(2, Math.round(vh * DPR * renderScale)), DPR * renderScale);
}
addEventListener('resize', resize);
resize();
applyUnits();

/** On narrow screens keep the horizontal field of a 1.25:1 frame so the instrument stays whole. */
function fitFov() {
  const A0 = 1.25;
  if (camera.aspect >= A0) return;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * A0 / camera.aspect));
}
function project(v: THREE.Vector3): [number, number, boolean] {
  tmp2.copy(v).applyMatrix4(camera.matrixWorldInverse);
  const front = tmp2.z < 0;
  tmp2.applyMatrix4(camera.projectionMatrix);
  return [(tmp2.x * 0.5 + 0.5) * vw, (-tmp2.y * 0.5 + 0.5) * vh, front];
}

// ---------- one frame ----------
function frame(now: number) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; time += dt;
  lenis.raf(now);
  S = (q.has('s') && !pointer.has && lenis.scroll === 0) ? +q.get('s')! : lenis.scroll / vh;
  const l = S - L.instr;
  const fieldIn = S >= L.field - 0.001;
  const hidden = S > L.field + 0.01 && S < L.order - 1.005;
  mode = fieldIn ? 'order' : 'instr';
  const U = post.comp.uniforms;
  U.uTime.value = time;
  beam.u.uTime.value = time; dot.u.uTime.value = time; dust.u.uTime.value = time;

  // finish wipe
  if (wipeOn) { wipeT += dt / 1.3; dev.wipe(smoother(wipeT)); if (wipeT >= 1) { wipeOn = false; dev.wipe(1); } }

  // nav
  const sec = S < 0.6 ? 0 : l < 7.5 ? 1 : S < L.field - 0.4 ? 2 : S < L.spec - 0.4 ? 3 : S < L.order - 0.5 ? 4 : 5;
  if (pillT.textContent !== SECS[sec]) { pillT.textContent = SECS[sec]; pillN.textContent = `0${sec + 1}`; $$('.menu a').forEach((a, i) => a.classList.toggle('on', i === sec)); }
  const navDark = S > 1 - 32 / vh && S < L.field - 32 / vh;
  if ((document.body.dataset.theme === 'dark') !== navDark) document.body.dataset.theme = navDark ? 'dark' : 'light';

  if (mode === 'instr') {
    // ----- camera along the path -----
    camera.clearViewOffset();
    pathAt(l);
    const heroK = 1 - smooth(-1, -0.45, l);      // how much of the hero (aiming on paper) is left
    // aiming on the paper
    const inHero = S < 0.35 && pointer.has && pointer.inside;
    if (inHero) {
      ndc.set((pointer.x / vw) * 2 - 1, -(pointer.y / vh) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(paperPlane, tmp)) {
        const r = Math.hypot(tmp.x, tmp.z);
        if (r > 8.5) aim.target.copy(tmp); else aim.target.set(tmp.x / Math.max(r, 1e-3) * 8.5, -1.2, tmp.z / Math.max(r, 1e-3) * 8.5);
      }
    }
    const active = inHero && now - pointer.last < (coarse ? 6000 : 1e9);
    aim.on += ((active ? 1 : 0) - aim.on) * Math.min(1, dt * (active ? 5 : 3));
    const wantYaw = active ? Math.atan2(aim.target.x, aim.target.z) : REST_YAW;
    let dy = wantYaw - aim.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const k = 38, c = 2 * Math.sqrt(k) * 0.92;
    aim.vel += (dy * k - aim.vel * c) * dt; aim.yaw += aim.vel * dt;
    const yaw = aim.yaw * heroK;
    qHero.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    holder.quaternion.copy(qHero);
    // idle drift in the dark
    const drift = 1 - heroK;
    dev.root.rotation.set(Math.sin(time * 0.37) * 0.012 * drift, Math.sin(time * 0.23) * 0.02 * drift, Math.sin(time * 0.31) * 0.01 * drift);
    holder.position.set(0, 0, 0);
    standShadow.visible = false;
    // shadow on the paper: lifts away as the dark rises
    const lift = smooth(-1, -0.55, l);
    shadow.visible = lift < 0.999;
    shadow.position.set(0, -1.199 - lift * 3, 0); shadow.rotation.y = yaw;
    shadow.scale.setScalar(1 + lift * 0.6);
    (shadowA.material as THREE.MeshBasicMaterial).opacity = 1 - smooth(0, 0.35, lift);
    (shadowB.material as THREE.MeshBasicMaterial).opacity = 1 - lift;

    // explode, ring, laser
    const ex = smooth(3.85, 4.75, l) * (1 - smooth(5.2, 5.8, l));
    dev.setExplode(ex);
    const mf = clamp((l - 6.05) / 0.24, 0, 3);
    const shaped = Math.floor(mf) + smooth(0.55, 1, mf - Math.floor(mf));
    dev.ring.rotation.z = Math.PI / 4 - shaped * Math.PI / 2;
    const m = Math.round(shaped);

    // laser beam: hero (ink on paper) or the dark (light in haze)
    fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    const emitter = dev.marks.emitter.getWorldPosition(new THREE.Vector3());
    let laser = 0;
    if (heroK > 0.001) {
      beam.paper = true; dot.paper = true;
      aim.smoothT.lerp(aim.target, Math.min(1, dt * 14));
      const D = Math.max(1, Math.hypot(aim.smoothT.x - emitter.x, aim.smoothT.z - emitter.z));
      const end = emitter.clone().addScaledVector(fwd, D); end.y = -1.19;
      laser = aim.on * smooth(-0.55, -0.85, l);
      beam.u.uA.value.copy(emitter); beam.u.uB.value.copy(end); beam.u.uLen.value = 1;
      beam.u.uWidth.value = 0.05; beam.u.uGlow.value = 0.1; beam.u.uI.value = laser; beam.u.uPulseK.value = 0;
      dot.mesh.position.copy(end); dot.u.uSize.value = 0.55; dot.u.uI.value = laser;
      aim.dist = (D + DIM.zFront - DIM.zRear) * 10;
      dev.display.draw(aim.on > 0.5 ? 'distance' : 'idle', aim.dist, aim.on);
      const [rx, ry] = project(end);
      reading.style.opacity = String(laser * (1 - smooth(0.02, 0.2, S)));
      reading.style.transform = `translate(${(rx + 16).toFixed(1)}px, ${(ry - 34).toFixed(1)}px)`;
      readingV.textContent = unit === 'mm' ? aim.dist.toFixed(1) : (aim.dist / 25.4).toFixed(2);
      dust.u.uI.value = 0;
    } else {
      reading.style.opacity = '0';
      beam.paper = false; dot.paper = false;
      const fire = smooth(1.95, 2.25, l) * (1 - smooth(3.5, 3.75, l));
      laser = fire;
      const far = emitter.clone().add(new THREE.Vector3(0, 0, 140));
      beam.u.uA.value.copy(emitter); beam.u.uB.value.copy(far);
      beam.u.uLen.value = smooth(1.95, 2.2, l);
      beam.u.uWidth.value = 0.014; beam.u.uGlow.value = 0.05; beam.u.uI.value = fire * 0.55;
      const pulsing = win(l, [2.45, 2.65, 3.35, 3.55]);
      beam.u.uPulseK.value = pulsing * 2.2; beam.u.uPulse.value = (time * 0.45) % 1;
      dot.u.uI.value = 0;
      dust.u.uA.value.copy(emitter).add(new THREE.Vector3(0, 0, 0.3)); dust.u.uB.value.copy(emitter).add(new THREE.Vector3(0, 0, 40));
      dust.u.uI.value = fire * 0.6; dust.u.uScale.value = vh * 0.9 * DPR * renderScale / 813;
      const mode = l > 5.8 && l < 7.4 ? MODES[m] : 'distance';
      const vals = { distance: 4271.6, area: 38.72, volume: 119.88, angle: 12.4, idle: 0 };
      dev.display.draw(mode, vals[mode], fire > 0.5 || l > 5.8 ? 1 : 0);
    }
    dev.setLaser(Math.max(laser, l > -0.3 && l < 7.6 ? 0.25 : 0) );

    // measuring rings round the pivot, on the paper (they scroll away with it)
    {
      const [cx, cy] = project(tmp.set(0, -1.2, 0));
      const [ex] = project(tmp.set(10, -1.2, 0));
      const pxcm = Math.abs(ex - cx) / 10;
      const cyS = cy - lenis.scroll;
      U.uHero.value = heroK > 0 ? 1 - smooth(0, 0.9, S) : 0;
      U.uCenter.value.set(cx, cyS); U.uPxCm.value = pxcm;
      const hr = introHead.getBoundingClientRect();
      U.uQuiet.value.set(hr.left + hr.width / 2, hr.top + hr.height / 2, hr.width * 0.62, hr.height * 0.72);
      if (heroK > 0.001) {
        const [dx, dyp] = project(dot.mesh.position);
        U.uLive.value = Math.hypot(dx - cx, dyp - cy); U.uLiveK.value = laser;
      } else U.uLiveK.value = 0;
      const show = U.uHero.value > 0.001;
      if (unit !== ringUnit) { ringUnit = unit; ringLabels.forEach((l) => (l.el.textContent = l.deg ? `${l.a}°` : unit === 'mm' ? `R${l.r * 10}` : `R${(l.r / 2.54).toFixed(1)}″`)); }
      for (const l of ringLabels) {
        if (!show) { l.el.style.opacity = '0'; continue; }
        const rad = (l.a * Math.PI) / 180, rr = l.r * pxcm + (l.deg ? 0 : 4);
        const x = cx + Math.cos(rad) * rr, y = cyS - Math.sin(rad) * rr;
        l.el.style.opacity = String(U.uHero.value);
        l.el.style.transform = `translate(${(x - (l.deg ? 8 : 0)).toFixed(1)}px, ${(y - (l.deg ? 6 : 12) + lenis.scroll).toFixed(1)}px)`;
      }
    }
    // background: paper above the rising edge, dark below
    U.uEdge.value = vh * (1 - clamp(S));
    U.uScroll.value = lenis.scroll;
    const [sx, sy] = project(new THREE.Vector3(0, 0, 0));
    U.uSpot.value.set(sx / vw, 1 - sy / vh); U.uSpotK.value = 1 - smooth(7.4, 8.2, l) * 0.8;

    // beats + pager
    for (const b of beats) {
      const o = win(l, b.w);
      b.el.style.opacity = o.toFixed(3);
      b.el.classList.toggle('live', o > 0.6);
      const on = o > 0.35;
      if (on !== b.on) { b.on = on; b.rev.forEach((r) => r.classList.toggle('in', on)); }
    }
    const pi = l < 1.2 ? 0 : l < 2.35 ? 1 : l < 3.75 ? 2 : l < 5.55 ? 3 : l < 7.6 ? 4 : 5;
    pager.forEach((p, i) => p.classList.toggle('on', i === pi));
    $('.pager').style.opacity = String(smooth(-0.3, 0, l));
    // ToF panel
    const tab = l < 2.85 ? 0 : l < 3.15 ? 1 : 2;
    if (tab !== lastTab) {
      lastTab = tab;
      $$('.tof .tabs span').forEach((s, i) => s.classList.toggle('on', i === tab));
      $('.tof-n').textContent = ['6.67', '66.7', '800.6'][tab];
      $('.tof-l').textContent = ['ROUND TRIP AT 1 M', 'ROUND TRIP AT 10 M', 'ROUND TRIP AT 120 M'][tab];
    }
    const hot = Math.floor((time * 9) % 22);
    if (hot !== lastHot) { lastHot = hot; bars.forEach((b, i) => b.classList.toggle('hot', i === hot)); }
    countN.textContent = String(Math.round(ex * 41)).padStart(2, '0');
    $$('.modes li').forEach((li, i) => li.classList.toggle('on', l > 5.8 && i === m));

    // tags
    camera.updateMatrixWorld();
    holder.updateMatrixWorld(true);
    for (const t of tags) {
      const o = win(l, t.d.beat) * (t.d.after ? smooth(t.d.after - 0.1, t.d.after + 0.05, ex) : 1);
      if (o < 0.01) { t.el.style.opacity = '0'; t.path.setAttribute('d', ''); t.dotc.style.opacity = '0'; continue; }
      const p = t.d.mark === 'display' && t.d.after ? dev.marks.display : dev.marks[t.d.mark];
      const [x, y, front] = project(p.getWorldPosition(tmp));
      if (!front) { t.el.style.opacity = '0'; continue; }
      const bx = x + t.d.dx, by = y + t.d.dy;
      t.el.style.opacity = o.toFixed(3);
      t.el.style.transform = `translate(${bx.toFixed(1)}px, ${by.toFixed(1)}px)`;
      const ex2 = bx - Math.sign(t.d.dx) * 18;
      t.path.setAttribute('d', `M${x.toFixed(1)},${y.toFixed(1)}L${ex2.toFixed(1)},${by.toFixed(1)}H${bx.toFixed(1)}`);
      t.path.style.opacity = String(o); t.dotc.style.opacity = String(o);
      t.dotc.setAttribute('cx', x.toFixed(1)); t.dotc.setAttribute('cy', y.toFixed(1));
    }
    // room
    const roomA = smooth(7.45, 7.8, l);
    const shots = clamp((l - 8.35) / 0.17, 0, 6.2);
    room.update(camera, smooth(7.55, 8.35, l), shots, smooth(9.95, 10.3, l), roomA, new THREE.Vector3(0, 0, 0));
    if (roomA > 0 && shots > 0 && shots < 6) {
      const s = SHOTS[Math.min(5, Math.floor(shots))];
      if (s.dir !== 'y') holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(s.to[0], s.to[2]));
    }
    // once the pin lets go, slide the picture up with the page
    const over = Math.max(0, S - (L.instr + LEN));
    if (over > 0) camera.setViewOffset(vw, vh, 0, over * vh, vw, vh);
    U.uGrid.value = 1;
    U.uBloom.value = 0.25 + 0.3 * (1 - heroK);
  } else {
    U.uBloom.value = 0.25;
    // ----- the finale: standing on its datum, one line up the page -----
    reading.style.opacity = '0';
    tagsEl.style.opacity = '1';
    for (const t of tags) { t.el.style.opacity = '0'; t.path.setAttribute('d', ''); t.dotc.style.opacity = '0'; }
    room.update(camera, 0, 0, 0, 0, tmp.set(0, 0, 0));
    beats.forEach((b) => (b.el.style.opacity = '0'));
    const lo = S - L.order;                       // -1 → revealed, 0 → pinned … orderLen-1 → leaves
    dev.setExplode(0); dev.ring.rotation.z = Math.PI / 4;
    shadow.visible = false; standShadow.visible = true;
    standShadow.position.set(0, DIM.zRear - 0.01, 0); standShadow.scale.setScalar(9);
    // pointer tilts the instrument toward the hand, a little
    const tx = pointer.has ? clamp((pointer.x / vw - 0.5) * 2, -1, 1) : 0, ty = pointer.has ? clamp((pointer.y / vh - 0.5) * 2, -1, 1) : 0;
    tilt.x += (tx - tilt.x) * Math.min(1, dt * 3); tilt.y += (ty - tilt.y) * Math.min(1, dt * 3);
    holder.quaternion.setFromEuler(new THREE.Euler(-tilt.y * 0.05, 0, -tilt.x * 0.09));
    dev.root.rotation.set(0, 0, 0);
    dev.root.quaternion.copy(qStand);
    holder.position.set(0, 0, 0);
    holder.updateMatrixWorld(true);
    const push = smooth(-1, 0.8, lo);
    camera.clearViewOffset();
    camera.position.set(Math.sin(push * 0.5 - 0.25) * 52, 6 - push * 2.5, Math.cos(push * 0.5 - 0.25) * 52);
    camera.fov = 26 - push * 3; camera.near = 1; camera.far = 2000;
    camera.lookAt(0, 3 + push * 0.4, 0);
    fitFov(); camera.updateProjectionMatrix();
    const end = Math.max(0, S - (L.order + L.orderLen - 1));
    if (end > 0) camera.setViewOffset(vw, vh, 0, end * vh, vw, vh);
    const emitter = dev.marks.emitter.getWorldPosition(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(holder.quaternion);
    const fire = smooth(-0.35, 0.15, lo);
    beam.paper = true; dot.paper = false;
    beam.u.uA.value.copy(emitter); beam.u.uB.value.copy(emitter).addScaledVector(up, 400);
    beam.u.uLen.value = fire; beam.u.uWidth.value = 0.06; beam.u.uGlow.value = 0.14; beam.u.uI.value = Math.min(1, fire * 3); beam.u.uPulseK.value = 0;
    dot.u.uI.value = 0; dust.u.uI.value = 0;
    dev.setLaser(fire);
    dev.display.draw(fire > 0.5 ? 'distance' : 'idle', 2841.0, fire);
    U.uEdge.value = 1e5; U.uSpotK.value = 0;
    U.uHero.value = 0;
    U.uScroll.value = lenis.scroll;
    U.uGrid.value = 1;
    // order text
    const ot = smooth(-0.45, 0.05, lo);
    $('.order-l').style.opacity = String(ot); $('.order-r').style.opacity = String(ot);
  }

  // formats wall: tiles laid on the inside of a cylinder, turning past as you scroll
  if (S > L.field - 1.2 && S < L.spec + 0.2) {
    const fp = clamp((S - L.field + 0.6) / (4.2 - 0.6));
    const tw = tiles[0].offsetWidth || 300, total = tw * tiles.length;
    const off = vw * 0.55 - fp * (total - vw * 0.1);
    const R = Math.max(vw * 0.95, 900);
    let best = 0, bestD = 1e9;
    tiles.forEach((t, i) => {
      const a = off + (i + 0.5) * tw - vw / 2, th = a / R;
      if (Math.abs(a) < bestD) { bestD = Math.abs(a); best = i; }
      const vis = Math.abs(th) < 1.25;
      t.style.visibility = vis ? 'visible' : 'hidden';
      if (vis) t.style.transform = `translate3d(${(vw / 2 - tw / 2 + R * Math.sin(th)).toFixed(1)}px,0,${(R * (1 - Math.cos(th))).toFixed(1)}px) rotateY(${(-th).toFixed(4)}rad)`;
    });
    if (best !== lastFmt) { lastFmt = best; fmtI.textContent = String(best + 1).padStart(2, '0'); }
  }

  // render
  if (!hidden || q.has('always')) {
    const t0 = performance.now();
    post.render(scene, camera);
    adapt(performance.now() - t0, dt);
  }
  requestAnimationFrame(frame);
}
let lastTab = -1, lastHot = -1;
const barsEl = $('.tof-bars');
for (let i = 0; i < 22; i++) { const b = document.createElement('i'); b.style.height = `${(18 + 82 * Math.exp(-((i - 11) ** 2) / 18)).toFixed(0)}%`; barsEl.append(b); }
const bars = $$('.tof-bars i');
const countN = $('.count-n');

/** Lower the internal resolution if frames run long; never raise it above the start. */
let budget = 0, cool = 0;
function adapt(_cpu: number, dt: number) {
  if (q.has('rs')) return;
  frameTimes.push(dt);
  if (frameTimes.length < 45) return;
  const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length; frameTimes.length = 0;
  if (document.hidden) return;
  if (avg > 0.024 && renderScale > 0.55 && ++budget >= 2) { renderScale = Math.max(0.55, renderScale - 0.1); applyScale(); budget = 0; cool = 0; }
  else if (avg < 0.0175) { budget = 0; if (++cool > 6 && renderScale < 0.85) { renderScale = Math.min(0.85, renderScale + 0.05); applyScale(); cool = 0; } }
}

// warm up every material and pass before showing anything
function warm() {
  const keep = S;
  for (const l of [-1, 0.5, 2.8, 4.5, 6.3]) { pathAt(l); dev.setExplode(l > 4 && l < 5 ? 1 : 0); beam.paper = l < 0; renderer.compile(scene, camera); post.render(scene, camera); }
  beam.paper = false; dot.paper = false; renderer.compile(scene, camera);
  dev.setExplode(0); void keep;
}
warm();
(window as any).__v = { lenis, camera, dev, L, post, goto: (s: number) => lenis.scrollTo(s * vh, { immediate: true }), get S() { return S; }, setFinish, room };
requestAnimationFrame((t) => { lastT = t; frame(t); });
setTimeout(() => $$('.intro .reveal').forEach((e) => e.classList.add('in')), 150);
