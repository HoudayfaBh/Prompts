// MASA: one taco tells the page. It starts in a hand on cobalt; scrolling lets it go, takes it apart
// into its six ingredients over the cream sheet, then folds it back together onto a plate.
// The food is two films (hand -> parts, parts -> plate) keyed off their cobalt backdrop into transparent
// frames, played by the scroll on one canvas that sits between the coloured sheets and the words.
// At each resting point the film hands over to the sharp still it starts or ends on (they line up to the pixel).
import Lenis from 'lenis';

const $ = <T extends Element>(q: string, from: ParentNode = document) => from.querySelector(q) as T;
const query = new URLSearchParams(location.search);
const phone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
const lite = phone || query.has('lite');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const dir = `${base}masa/${lite ? 'm' : 'd'}/`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]masa|public[\\/]masa)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/masa/');
  if (!mine) return new Promise<void>(() => {});
});

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------- frames
const LAST = 120;                 // each film is 121 frames, 0..120
const STEP = lite ? 2 : 1;        // phones carry every other frame
const ASPECT = 1912 / 1080;
const BLEND = 7;                  // frames over which a film gives way to its still
type Still = 'hero' | 'explode' | 'plate';
const name = (f: number, i: number) => `${f + 1}-${String(i).padStart(3, '0')}`;

const stills = new Map<Still, ImageBitmap>();
const blobs = new Map<string, Blob>();
const maps = new Map<string, ImageBitmap>();
const decoding = new Set<string>();
let dirty = true;

const fetchBlob = async (n: string) => (await fetch(`${dir}${n}.webp`)).blob();

async function loadStills() {
  // the hand first: it is the opening picture
  for (const s of ['hero', 'explode', 'plate'] as Still[]) {
    stills.set(s, await createImageBitmap(await fetchBlob(s)));
    dirty = true;
    if (s === 'hero') canvas.classList.add('ready');
  }
}

async function loadFrames() {
  // coarse to fine over both films, so a fast scroll always finds a frame near where it is
  const queue: string[] = [];
  const seen = new Set<string>();
  for (const stride of [24, 12, 6, 4, 2, 1]) {
    if (stride % STEP) continue;
    for (let f = 0; f < 2; f++) for (let i = 0; i <= LAST; i += stride) {
      const n = name(f, i);
      if (!seen.has(n)) { seen.add(n); queue.push(n); }
    }
  }
  const worker = async () => {
    for (let n = queue.shift(); n; n = queue.shift()) {
      try { blobs.set(n, await fetchBlob(n)); dirty = true; } catch { /* a missing frame falls back to its neighbours */ }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

// keep only a window of decoded frames around where the scroll is; the rest stay compressed
const WINDOW = lite ? 10 : 16;
function keepNear(f: number, i: number) {
  for (let d = 0; d <= WINDOW; d += STEP) for (const k of d ? [i + d, i - d] : [i]) {
    if (k < 0 || k > LAST) continue;
    const n = name(f, k);
    if (maps.has(n) || decoding.has(n) || !blobs.has(n)) continue;
    if (decoding.size >= 4) return;
    decoding.add(n);
    createImageBitmap(blobs.get(n)!).then((bm) => { maps.set(n, bm); decoding.delete(n); dirty = true; }, () => decoding.delete(n));
  }
  for (const [n, bm] of maps) {
    const ff = +n[0] - 1, k = +n.slice(2);
    if (ff !== f || Math.abs(k - i) > WINDOW + 4) { bm.close(); maps.delete(n); }
  }
}
function nearest(f: number, i: number): ImageBitmap | undefined {
  for (let d = 0; d <= 40; d += STEP) {
    const a = maps.get(name(f, i + d)) ?? maps.get(name(f, i - d));
    if (a) return a;
  }
}

// ---------------------------------------------------------------- page
const canvas = $<HTMLCanvasElement>('.taco');
const ctx = canvas.getContext('2d')!;
const heroCopy = $<HTMLElement>('.hero .intro');
const partsEl = $<HTMLElement>('.parts');
const plateEl = $<HTMLElement>('.plate');
const footEl = $<HTMLElement>('.foot');
const aside = $<HTMLElement>('.parts .aside');
const partsWords = [...document.querySelectorAll<HTMLElement>('.parts h2 .w')];
const labelsEl = $<HTMLOListElement>('.labels');

// where each floating layer sits in the parted picture (fractions of the frame), and what it is
const PARTS = [
  { y: .110, l: .462, r: .540, short: 'Lime', name: 'Lime', note: 'Squeezed at the table' },
  { y: .250, l: .412, r: .588, short: 'Salsa verde', name: 'Salsa verde', note: 'Tomatillo, serrano, burnt garlic' },
  { y: .352, l: .388, r: .604, short: 'Cilantro', name: 'Cilantro', note: 'Picked by the leaf' },
  { y: .450, l: .385, r: .604, short: 'Onion', name: 'White onion', note: 'Diced fine, rinsed cold' },
  { y: .545, l: .370, r: .606, short: 'Piña', name: 'Piña', note: 'Charred under the trompo' },
  { y: .690, l: .356, r: .626, short: 'Al pastor', name: 'Pollo al pastor', note: 'Halal chicken, guajillo, achiote' },
  { y: .876, l: .356, r: .620, short: 'Tortilla', name: 'Tortilla', note: 'Yellow corn, pressed to order' },
];
// a number pinned beside each layer, and the same number in the legend; on upright screens the
// short name hangs beside the layer instead
const labels = PARTS.map((p, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<i class="dot">${i + 1}</i><i class="line"></i><span class="t">${p.short}</span>`;
  labelsEl.append(li);
  return li;
});
const legend = PARTS.map((p, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<span class="n">0${i + 1}</span><b>${p.name}</b><small>${p.note}</small>`;
  li.addEventListener('pointerenter', () => { li.classList.add('on'); labels[i].classList.add('on'); });
  li.addEventListener('pointerleave', () => { li.classList.remove('on'); labels[i].classList.remove('on'); });
  $<HTMLOListElement>('.legend').append(li);
  return li;
});

type Box = { x: number; y: number; h: number; ax: number };
let vw = 0, vh = 0, dpr = 1, upright = false;
let boxes: { hero: Box; parts: Box; plate: Box; rest: Box };
// scroll marks, in screen heights
let partsTop = 1, partsEnd = 2.7, plateTop = 3.7, plateEnd = 5, footTop = 6;

function layout() {
  vw = innerWidth; vh = innerHeight; upright = vw / vh < 1.1;
  dpr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 2);
  canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
  const top = (el: HTMLElement) => el.getBoundingClientRect().top / vh + scrollY / vh;
  partsTop = top(partsEl); partsEnd = partsTop + partsEl.offsetHeight / vh - 1;
  plateTop = top(plateEl); plateEnd = plateTop + plateEl.offsetHeight / vh - 1;
  footTop = top(footEl);
  boxes = upright
    ? {
      hero: { x: .5 * vw, y: .42 * vh, h: 1.3 * vw, ax: .58 },
      parts: { x: .37 * vw, y: .56 * vh, h: Math.min(1.3 * vw, .62 * vh), ax: .5 },
      plate: { x: .5 * vw, y: .45 * vh, h: Math.min(1.08 * vw, .62 * vh), ax: .5 },
      rest: { x: 0, y: 0, h: 0, ax: 0 },
    }
    : {
      // the taco centred; the frame is wide enough that the arm still reaches the right edge
      hero: { x: .5 * vw, y: .52 * vh, h: Math.max(1.12 * vh, .74 * vw), ax: .58 },
      parts: { x: .5 * vw, y: .545 * vh, h: .97 * vh, ax: .5 },
      plate: { x: .5 * vw, y: .55 * vh, h: .8 * vh, ax: .5 },
      rest: { x: 0, y: 0, h: 0, ax: 0 },
    };
  boxes.rest = { ...boxes.plate };
  // the plate rises in through the bottom of its film: while it plays, the frame's lower edge stays below
  // the screen's; once the plate has landed it settles up to where it rests
  boxes.plate.y = Math.max(boxes.plate.y, vh * 1.03 - boxes.plate.h / 2);
  dirty = true;
}

// ---------------------------------------------------------------- pointer: the food leans a little towards it
const lean = { x: 0, y: 0, tx: 0, ty: 0 };
if (!phone && !calm) addEventListener('pointermove', (e) => { lean.tx = e.clientX / vw - .5; lean.ty = e.clientY / vh - .5; }, { passive: true });

// ---------------------------------------------------------------- smooth scroll on desktop
const lenis = !phone && !calm ? new Lenis({ lerp: .1, wheelMultiplier: .9 }) : null;
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => {
  const to = $<HTMLElement>(a.getAttribute('href')!);
  if (!to) return;
  e.preventDefault();
  // the plate is set once its section has pinned and the film has landed
  const y = to === plateEl ? (plateTop + .6) * vh : to === partsEl ? (partsTop + .55) * vh : to.getBoundingClientRect().top + scrollY;
  lenis ? lenis.scrollTo(y, { duration: 2.4 }) : scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
});

// ---------------------------------------------------------------- each frame
let last = '';
function frame(t: number) {
  lenis?.raf(t);
  const s = scrollY / vh;

  // timeline: film one plays while the cream sheet rises over the hand; the parts hang, named;
  // film two plays as the parts sheet lets go and the plate's section arrives
  const in1 = .03, out1 = partsTop + .3;
  const in2 = partsEnd - .12, out2 = plateTop + .35;
  const f1 = clamp((s - in1) / (out1 - in1));
  const f2 = clamp((s - in2) / (out2 - in2));
  const m1 = smooth((s - in1) / (out1 - in1 + .1));
  const m2 = smooth(f2 / .3);   // the stack drops to where the plate will land before the plate shows
  const film = f2 > 0 ? 1 : 0;
  const pos = (film ? f2 : f1) * LAST;
  const idx = Math.round(pos / STEP) * STEP;

  // the stills the films start and end on take over at rest
  let still: Still | null = null, w = 0;
  if (!film && pos < BLEND) { still = 'hero'; w = 1 - pos / BLEND; }
  else if (!film && pos > LAST - BLEND) { still = 'explode'; w = (pos - LAST + BLEND) / BLEND; }
  else if (film && pos < BLEND) { still = 'explode'; w = 1 - pos / BLEND; }
  else if (film && pos > LAST - BLEND) { still = 'plate'; w = (pos - LAST + BLEND) / BLEND; }
  w = smooth(w);

  // where the picture sits: hand on the right, then centred, then down onto the plate; once the
  // plate's section lets go, the plate leaves with the page
  const b = boxes;
  const m3 = smooth((s - out2) / .4);
  const lerp = (k: keyof Box) => mix(mix(mix(b.hero[k], b.parts[k], m1), b.plate[k], m2), b.rest[k], m3);
  lean.x += (lean.tx - lean.x) * .06; lean.y += (lean.ty - lean.y) * .06;
  const H = lerp('h'), W = H * ASPECT;
  const leave = Math.max(0, s - plateEnd) * vh;
  const x0 = lerp('x') - lerp('ax') * W + lean.x * 14;
  const y0 = lerp('y') - H / 2 - leave + lean.y * 10;

  if (w < 1) keepNear(film, idx);
  const key = `${idx}|${film}|${w.toFixed(3)}|${x0.toFixed(1)}|${y0.toFixed(1)}|${H.toFixed(1)}`;
  if (dirty || key !== last) {
    last = key; dirty = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    ctx.imageSmoothingQuality = 'high';
    if (y0 < vh && y0 + H > 0) {
      const bm = w < 1 ? nearest(film, idx) : undefined;
      const st = still ? stills.get(still) : undefined;
      if (bm) ctx.drawImage(bm, x0, y0, W, H);
      if (st && (w > 0 || !bm)) { ctx.globalAlpha = bm ? w : 1; ctx.drawImage(st, x0, y0, W, H); ctx.globalAlpha = 1; }
    }
  }

  // labels: drawn out once the parts hang still, taken back before the plate film starts
  const show = smooth((s - (out1 - .05)) / .5), hide = smooth((s - (in2 - .3)) / .26);
  const d = show * (1 - hide);
  labelsEl.style.visibility = d > 0 ? 'visible' : 'hidden';
  labelsEl.classList.toggle('tags', upright);
  if (d <= 0) legend.forEach((li) => li.style.setProperty('--o', '0'));
  if (d > 0) labels.forEach((li, i) => {
    const p = PARTS[i];
    const fx = upright ? p.r - .008 : p.r + .022;
    li.style.transform = `translate(${(x0 + fx * W).toFixed(1)}px, ${(y0 + p.y * H).toFixed(1)}px)`;
    const di = clamp(d * 1.7 - i * .1);
    li.style.setProperty('--d', di.toFixed(3));
    legend[i].style.setProperty('--o', di.toFixed(3));
  });

  // words: the parts title rises out of its lines; the hero copy drifts up a little slower than the page
  const say = smooth((s - (partsTop - .3)) / .45);
  partsWords.forEach((el, i) => { el.style.transform = `translateY(${((1 - clamp(say * 1.4 - i * .3)) * 105).toFixed(1)}%)`; });
  heroCopy.style.opacity = (1 - smooth(s / .55)).toFixed(3);
  aside.style.opacity = (smooth((s - out1 + .15) / .3) * (1 - smooth((s - in2 + .1) / .25))).toFixed(3);
  document.body.classList.toggle('on-cream', s > partsTop - .03 && s < footTop - .04);

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- menu: the dish follows the pointer over its row
const peek = $<HTMLImageElement>('.peek');
const dishes = new Map<string, string>();
const at = { x: 0, y: 0, tx: 0, ty: 0, tilt: 0, on: false };
if (!phone) {
  for (const li of document.querySelectorAll<HTMLLIElement>('.tacos li')) {
    const src = li.querySelector('img')!.getAttribute('src')!;
    new Image().src = src;
    dishes.set(li.dataset.dish!, src);
    li.addEventListener('pointerenter', (e) => {
      if (!at.on) { at.x = at.tx = e.clientX; at.y = at.ty = e.clientY; }
      peek.src = dishes.get(li.dataset.dish!)!; peek.classList.add('on'); at.on = true;
    });
    li.addEventListener('pointerleave', () => { peek.classList.remove('on'); at.on = false; });
  }
  addEventListener('pointermove', (e) => { at.tx = e.clientX; at.ty = e.clientY; }, { passive: true });
  const follow = () => {
    const dx = at.tx - at.x;
    at.x += dx * .14; at.y += (at.ty - at.y) * .14;
    at.tilt += (clamp(dx * .06, -9, 9) - at.tilt) * .12;
    peek.style.transform = `translate(${(at.x + 36).toFixed(1)}px, ${(at.y - peek.offsetHeight * .62).toFixed(1)}px) rotate(${at.tilt.toFixed(2)}deg)`;
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}

layout();
addEventListener('resize', layout);
loadStills().then(loadFrames);
requestAnimationFrame(frame);
