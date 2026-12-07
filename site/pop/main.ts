// POP: four flavour slides on one stage. A change of flavour is one number,
// `q` (0..1), so the arrows, the index, keys, the wheel and a finger dragging
// across the stage all drive the same picture:
//  - the incoming slide is clipped by a creamy, wobbling edge that crosses
//    the screen, with a lighter "lip" of the new colour running just ahead;
//  - inside it the word, the ingredients and the popsicle slide in at their
//    own depths and delays (the letters one after another);
//  - each popsicle is held at the foot of its stick, and a small pendulum
//    model turns its sideways acceleration into a swing that settles.
import { flavours } from './data';
import dimsJson from './dims.json';

const dims = dimsJson as unknown as Record<string, [number, number]>;
const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}pop/`;
const $ = <T extends Element>(q: string, el: ParentNode = document) => el.querySelector(q) as T;
const lite = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const N = flavours.length;
const mod = (k: number) => ((k % N) + N) % N;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const outCubic = (t: number) => 1 - (1 - t) ** 3;
const outBack = (t: number, s = 1.25) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
const win = (q: number, d: number, len: number) => clamp((q - d) / len);

const DEPTH = { back: 0.35, mid: 0.75, front: 1.45 } as const;
const POP_ASPECT = dims.pistachio[0] / dims.pistachio[1];
const TILT = -8 * Math.PI / 180;

/* ---------------- geometry ---------------- */
let W = 0, H = 0, u = 0, portrait = false;
const measure = () => {
  W = innerWidth; H = innerHeight;
  portrait = H > W * 1.1;
  u = portrait ? Math.min(H * 0.64, W * 1.5) / 100 : Math.min(H, W / 1.6) / 100;
};
measure();
const popH = () => (portrait ? 74 : 69) * u;
// the pivot sits right of centre so the tilted popsicle looks centred
const popCentre = () => ({ x: W / 2 + Math.sin(-TILT) * popH() * 0.45, y: H * (portrait ? 0.46 : 0.5) });

/* ---------------- slides ---------------- */
type El = { el: HTMLElement; w: number; h: number; x: number; y: number; rot: number; depth: number; delay: number; ph: number };
type Slide = {
  root: HTMLElement; word: HTMLElement; wordWrap: HTMLElement; letters: HTMLElement[];
  pieces: El[]; pop: HTMLElement; imgs: HTMLImageElement[];
  th: number; thv: number; px: number; pv: number; acc: number; fresh: boolean;
};
const stage = $<HTMLElement>('.stage');
const lip = document.createElement('div');
lip.className = 'lip';
stage.append(lip);

const popSrc = (k: string) => `${base}${k}${lite || popH() * devicePixelRatio < 950 ? '-s' : ''}.webp`;

const slides: Slide[] = flavours.map((f, si) => {
  const root = document.createElement('section');
  root.className = 'slide';
  root.setAttribute('aria-label', f.name);
  const bg = document.createElement('div');
  bg.className = 'bg';
  bg.style.background = f.bg;
  const wordWrap = document.createElement('div');
  wordWrap.className = 'word-wrap';
  const word = document.createElement('div');
  word.className = 'word';
  word.style.color = f.ink;
  word.setAttribute('aria-hidden', 'true');
  const letters = [...f.key].map((ch) => {
    const s = document.createElement('span');
    s.textContent = ch;
    word.append(s);
    return s;
  });
  wordWrap.append(word);
  root.append(bg, wordWrap);

  const imgs: HTMLImageElement[] = [];
  const img = (src: string, eager: boolean) => {
    const i = new Image();
    i.decoding = 'async';
    i.alt = '';
    if (eager) i.fetchPriority = 'high';
    i.src = src;
    imgs.push(i);
    return i;
  };
  const mk = (cls: string, src: string) => {
    const d = document.createElement('div');
    d.className = cls;
    d.append(img(src, si === 0));
    return d;
  };
  const pieces: El[] = f.pieces.map((p, k) => {
    const key = `${f.key}-${p.img}${p.z === 'front' ? '-b' : ''}`;
    const [iw, ih] = dims[key];
    const sharp = dims[`${f.key}-${p.img}`];
    // the blurred copy is half-size with padding; scale so the fruit matches
    const scale = p.z === 'front' ? iw / (sharp[0] / 2) : 1;
    return {
      el: mk(`piece ${p.z}`, `${base}${key}.webp`),
      w: p.w * scale, h: p.w * scale * ih / iw, x: p.x, y: p.y, rot: p.rot,
      depth: DEPTH[p.z], delay: p.z === 'front' ? 0 : p.z === 'mid' ? 0.1 + k * 0.012 : 0.15 + k * 0.012,
      ph: si * 1.7 + k * 2.3,
    };
  });
  const pop = mk('pop', popSrc(f.key));
  for (const z of ['back', 'pop', 'mid', 'front'] as const) {
    if (z === 'pop') root.append(pop);
    else pieces.filter((p) => p.el.classList.contains(z)).forEach((p) => root.append(p.el));
  }
  stage.append(root);
  return { root, word, wordWrap, letters, pieces, pop, imgs, th: 0, thv: 0, px: 0, pv: 0, acc: 0, fresh: true };
});

const sizeAll = () => {
  measure();
  const ph = popH();
  for (const s of slides) {
    for (const p of s.pieces) { p.el.style.width = `${p.w * u}px`; }
    s.pop.style.width = `${ph * POP_ASPECT}px`;
    // the word: as wide as the screen allows (on tall screens it runs upwards)
    s.word.style.fontSize = '100px';
    const w = s.word.offsetWidth;
    const fs = portrait ? Math.min(100 * H * 0.7 / w, W * 1.05) : Math.min(100 * W * 0.88 / w, H * 0.44);
    s.word.style.fontSize = `${fs}px`;
    s.word.style.transform = portrait ? 'translate(-50%,-50%) rotate(-90deg)' : '';
  }
  badgeW = clamp(Math.min(W, H) * 0.095, 84, 124);
  badge.style.width = `${badgeW}px`;
  badge.style.height = `${badgeW}px`;
};
let badgeW = 110;

/* ---------------- interface ---------------- */
const index = $<HTMLOListElement>('.index');
const bar = document.createElement('span');
bar.className = 'bar';
flavours.forEach((f, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<button type="button"><sup>0${i + 1}</sup>${f.name}</button>`;
  li.querySelector('button')!.addEventListener('click', () => go(i));
  index.append(li);
});
index.append(bar);
const lis = [...index.querySelectorAll('li')];
const noteSpan = $<HTMLElement>('.note span');
const priceSpan = $<HTMLElement>('.price span');
const logoBang = $<HTMLElement>('.logo i');
const badge = $<SVGSVGElement & HTMLElement>('.badge');
const badgeSpin = $<SVGGElement>('.badge .spin');
const meta = $<HTMLMetaElement>('meta[name="theme-color"]');
const rootStyle = document.documentElement.style;

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
};

let shown = -1;
const showText = (i: number, animate: boolean) => {
  if (i === shown) return;
  shown = i;
  const f = flavours[i];
  lis.forEach((li, k) => li.classList.toggle('on', k === i));
  for (const [el, text] of [[noteSpan, f.note], [priceSpan, f.price]] as const) {
    if (!animate) { el.textContent = text; continue; }
    el.classList.remove('swap-in');
    el.classList.add('swap-out');
    setTimeout(() => {
      el.textContent = text;
      el.classList.remove('swap-out');
      void el.offsetWidth;
      el.classList.add('swap-in');
    }, 200);
  }
};

/* ---------------- state ---------------- */
type Tr = { from: number; to: number; dir: 1 | -1; q: number; t: number; target: 0 | 1; dur: number; drag: boolean };
let cur = 0;
let tr: Tr | null = null;
let queued: number | null = null;
let queuedDir: 1 | -1 | undefined;

const begin = (to: number, dir: 1 | -1, drag = false, dur = 1.0): Tr => {
  const from = tr ? tr.to : cur;
  tr = { from, to, dir, q: 0, t: 0, target: 1, dur: calm ? 0.45 : dur, drag };
  const s = slides[to];
  s.fresh = true;
  logoBang.classList.remove('hop');
  void logoBang.offsetWidth;
  logoBang.classList.add('hop');
  return tr;
};

function go(i: number, dir?: 1 | -1) {
  i = mod(i);
  if (tr) { queued = i; queuedDir = dir; return; }
  if (i === cur) return;
  begin(i, dir ?? (i > cur ? 1 : -1), false, queued !== null ? 0.8 : 1.0);
}
const step = (d: 1 | -1) => {
  if (tr) { queued = mod((queued ?? tr.to) + d); queuedDir = d; return; }
  go(cur + d, d);
};

const finish = () => {
  if (!tr) return;
  const done = tr.target === 1 ? tr.to : tr.from;
  for (const [k, s] of slides.entries()) {
    s.root.classList.toggle('on', k === done);
    s.root.style.clipPath = '';
    s.root.style.zIndex = '';
  }
  lip.classList.remove('on');
  cur = done;
  tr = null;
  meta.content = flavours[cur].bg;
  showText(cur, true);
  if (queued !== null) {
    const q = queued;
    queued = null;
    if (q !== cur) begin(q, queuedDir ?? (q > cur ? 1 : -1), false, 0.8);
    queuedDir = undefined;
  }
};

/* ---------------- the wobbling edge ---------------- */
const SEG = lite ? 40 : 84;
const edge = (E: number, A: number, dir: 1 | -1, time: number, shift: number, phase: number) => {
  const M = 0.03 * W;
  const X = dir > 0 ? lerp(W + M, -M, E) : lerp(-M, W + M, E);
  const pts: string[] = [];
  const lobe = (s: number, c: number, w: number) => Math.exp(-(((s - c) / w) ** 2));
  for (let i = 0; i <= SEG; i++) {
    const s = i / SEG;
    const y = lerp(-4, H + 4, s);
    // a soft belly that leads, a slow swell along it, and three rounded
    // tongues of cream that stretch ahead and pull back
    const lead = (1 - (2 * s - 1) ** 2) * 0.07 * W;
    const wave = 0.016 * W * (0.65 * Math.sin(s * 4.1 + time * 2.2 + phase) + 0.35 * Math.sin(s * 7.7 - time * 2.9 + phase * 1.7));
    const drip = 0.04 * W * (
      lobe(s, 0.22, 0.075) * (0.65 + 0.35 * Math.sin(time * 2.6 + phase))
      + lobe(s, 0.56, 0.06) * (0.55 + 0.45 * Math.sin(time * 2.0 + 1 + phase))
      + lobe(s, 0.84, 0.08) * 0.75);
    const x = X - dir * A * (lead + drip) + A * wave - dir * shift;
    pts.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`);
  }
  if (dir > 0) return `polygon(${W + 9}px -9px, ${pts.join(',')}, ${W + 9}px ${H + 9}px)`;
  return `polygon(-9px -9px, ${pts.join(',')}, -9px ${H + 9}px)`;
};

/* ---------------- pointer, wheel, keys ---------------- */
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
if (!lite) addEventListener('pointermove', (e) => { mouse.x = e.clientX / W * 2 - 1; mouse.y = e.clientY / H * 2 - 1; });

let drag: { x0: number; id: number; last: number; lt: number; v: number } | null = null;
stage.addEventListener('pointerdown', (e) => {
  if (tr && !tr.drag) return;
  drag = { x0: e.clientX, id: e.pointerId, last: e.clientX, lt: performance.now(), v: 0 };
});
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const now = performance.now();
  drag.v = lerp(drag.v, (e.clientX - drag.last) / Math.max(1, now - drag.lt), 0.5);
  drag.last = e.clientX; drag.lt = now;
  const dx = e.clientX - drag.x0;
  if (!tr && Math.abs(dx) > 10) {
    const dir: 1 | -1 = dx < 0 ? 1 : -1;
    begin(mod(cur + dir), dir, true);
    stage.classList.add('drag');
    stage.setPointerCapture(drag.id);
  }
  if (tr?.drag) tr.q = clamp(-tr.dir * dx / (W * 0.7));
});
const release = (e: PointerEvent) => {
  if (!drag || e.pointerId !== drag.id) return;
  stage.classList.remove('drag');
  if (tr?.drag) {
    const fling = -tr.dir * drag.v;            // px per ms in the direction of travel
    tr.target = tr.q > 0.3 || fling > 0.4 ? 1 : 0;
    tr.drag = false;
    tr.dur = 0.85;
  }
  drag = null;
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

// One flavour per scroll gesture. A trackpad keeps sending a long tail of
// momentum events after the fingers lift, so after a step the wheel stays
// shut until the events stop for a moment (or a clearly new, stronger flick
// starts once the switch has finished). Wheel steps never queue.
let wheelAcc = 0, wheelArmed = true, wheelShutAt = 0, wheelLast = 0, wheelQuiet = 0;
addEventListener('wheel', (e) => {
  e.preventDefault();
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  const a = Math.abs(d), now = performance.now();
  clearTimeout(wheelQuiet);
  wheelQuiet = window.setTimeout(() => { wheelArmed = true; wheelAcc = 0; }, 220);
  if (!wheelArmed && !tr && now - wheelShutAt > 1100 && a > 30 && a > wheelLast * 2.5) wheelArmed = true;
  wheelLast = a;
  if (!wheelArmed || tr) { wheelAcc = 0; return; }
  wheelAcc += d;
  if (Math.abs(wheelAcc) > 50) {
    step(wheelAcc > 0 ? 1 : -1);
    wheelAcc = 0;
    wheelArmed = false;
    wheelShutAt = now;
  }
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (/^[1-4]$/.test(e.key)) go(Number(e.key) - 1);
});
$('.arrow.next').addEventListener('click', () => step(1));
$('.arrow.prev').addEventListener('click', () => step(-1));

/* ---------------- add to bag: a small popsicle flies to the bag ---------------- */
const bagBtn = $<HTMLButtonElement>('.bag');
const bagCount = $<HTMLElement>('.bag b');
let inBag = 0;
$('.add').addEventListener('click', () => {
  const f = flavours[tr ? tr.to : cur];
  const from = slides[tr ? tr.to : cur].pop.getBoundingClientRect();
  const to = bagBtn.getBoundingClientRect();
  const fly = document.createElement('div');
  fly.className = 'fly';
  const w = popH() * POP_ASPECT;
  fly.style.width = `${w}px`;
  const im = new Image();
  im.src = `${base}${f.key}-s.webp`;
  fly.append(im);
  document.body.append(fly);
  const x0 = from.left + from.width / 2 - w / 2, y0 = from.top + from.height / 2 - popH() / 2;
  const x1 = to.left + to.width / 2 - w / 2, y1 = to.top + to.height / 2 - popH() / 2;
  const s1 = 26 / popH();
  const anim = fly.animate([
    { transform: `translate(${x0}px,${y0}px) rotate(-8deg) scale(1)` },
    { transform: `translate(${lerp(x0, x1, 0.6)}px,${H * 0.2 - popH() / 2}px) rotate(14deg) scale(0.42)`, offset: 0.45 },
    { transform: `translate(${x1}px,${y1}px) rotate(200deg) scale(${s1})` },
  ], { duration: calm ? 10 : 850, easing: 'cubic-bezier(.45,.05,.4,1)' });
  anim.onfinish = () => {
    fly.remove();
    bagCount.textContent = String(++inBag);
    bagBtn.classList.remove('bump');
    void bagBtn.offsetWidth;
    bagBtn.classList.add('bump');
  };
});

/* ---------------- frame ---------------- */
let last = performance.now();
let clock = 0;
let badgeAngle = 0;
let started = false;

const place = (el: HTMLElement, cx: number, cy: number, w: number, h: number, rot: number, originBottom = false) => {
  const x = cx - w / 2, y = originBottom ? cy - h : cy - h / 2;
  el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${rot.toFixed(3)}rad)`;
};

const drawSlide = (k: number, role: 'rest' | 'in' | 'out', q: number, dir: 1 | -1, dt: number) => {
  const s = slides[k];
  const E = smooth(q);
  const away = role === 'out' ? -dir * W * 0.09 * E : 0;
  const travel = (depth: number, delay: number) => {
    if (role !== 'in' || calm) return role === 'out' && !calm ? away * (0.5 + depth) : 0;
    return dir * W * (0.28 + 0.3 * depth) * (1 - outCubic(win(q, delay, 0.8 - delay * 0.5)));
  };
  const mx = mouse.sx, my = mouse.sy;
  const tall = portrait ? 1.55 : 1;

  for (const p of s.pieces) {
    const w = p.w * u, h = p.h * u;
    const bob = Math.sin(clock * 0.9 + p.ph) * 0.8 * u * (0.6 + p.depth * 0.5);
    const px = clamp(p.x * tall, -0.47, 0.47), py = p.y * (portrait ? 1.12 : 1);
    const cx = W / 2 + px * W + travel(p.depth, p.delay) + mx * 16 * p.depth;
    const cy = H / 2 + py * H + bob + my * 11 * p.depth;
    const rot = (p.rot + Math.sin(clock * 0.7 + p.ph * 1.3) * 3 + (role === 'in' ? dir * 40 * (1 - outCubic(win(q, p.delay, 0.8))) : 0)) * Math.PI / 180;
    place(p.el, cx, cy, w, h, rot);
  }

  // popsicle, held at the foot of its stick
  const ph = popH(), pw = ph * POP_ASPECT;
  const c = popCentre();
  const pivotX = c.x + travel(0.55, 0.05) + mx * 7;
  if (s.fresh) { s.px = pivotX; s.pv = 0; s.acc = 0; s.th = role === 'in' ? dir * 0.12 : 0; s.thv = 0; s.fresh = false; }
  if (dt > 0) {
    const v = (pivotX - s.px) / dt;
    const a = (v - s.pv) / dt;
    s.px = pivotX; s.pv = v;
    s.acc += (a - s.acc) * Math.min(1, dt * 22);
    const w0 = 2 * Math.PI * 1.05, zeta = 0.2;
    const n = Math.ceil(dt / (1 / 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const thA = -w0 * w0 * s.th - 2 * zeta * w0 * s.thv - 1.5 * s.acc / ph;
      s.thv += thA * h;
      s.th = clamp(s.th + s.thv * h, -0.6, 0.6);
    }
  }
  const bob = Math.sin(clock * 1.1 + k) * 0.55 * u;
  const rot = TILT + s.th + mx * 0.035 + Math.sin(clock * 0.8 + k) * 0.012;
  place(s.pop, pivotX, c.y + ph / 2 + bob + my * 5, pw, ph, rot, true);

  // the word
  const wx = role === 'out' ? away * 0.6 : 0;
  if (lite || calm) {
    s.wordWrap.style.transform = `translate3d(${(wx + (role === 'in' ? travel(0.4, 0.06) : 0)).toFixed(1)}px,0,0)`;
  } else {
    s.wordWrap.style.transform = `translate3d(${(wx - mx * 8).toFixed(1)}px,${(-my * 5).toFixed(1)}px,0)`;
    const n = s.letters.length;
    s.letters.forEach((l, i) => {
      if (role !== 'in') { if (l.style.transform) l.style.transform = ''; return; }
      const order = dir > 0 ? i : n - 1 - i;
      const e = outBack(win(q, 0.08 + order * 0.028, 0.62), 1.1);
      l.style.transform = `translate3d(${(dir * W * 0.45 * (1 - e)).toFixed(1)}px,0,0)`;
    });
  }
};

const frame = (now: number) => {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  const ease = 1 - Math.exp(-dt * 5);
  mouse.sx += (mouse.x - mouse.sx) * ease;
  mouse.sy += (mouse.y - mouse.sy) * ease;
  if (!started) return;

  let ink = flavours[cur].ink, paper = flavours[cur].bg;
  let spin = 10;
  let shrink = 0;
  if (tr) {
    if (!tr.drag) {
      tr.t += dt;
      tr.q = tr.target === 1 ? Math.min(1, tr.q + dt / tr.dur) : Math.max(0, tr.q - dt / (tr.dur * 0.7));
    }
    const { from, to, dir, q } = tr;
    const E = smooth(q);
    const A = Math.sin(Math.PI * q);
    const inS = slides[to];
    for (const [k, s] of slides.entries()) s.root.classList.toggle('on', k === to || k === from);
    inS.root.style.zIndex = '3';
    if (from >= 0 && from !== to) slides[from].root.style.zIndex = '1';
    if (calm) {
      inS.root.style.clipPath = '';
      inS.root.style.opacity = String(E);
    } else {
      inS.root.style.clipPath = edge(E, A, dir, tr.t, 0, 0);
      lip.classList.add('on');
      lip.style.background = flavours[to].lip;
      lip.style.clipPath = edge(E, A, dir, tr.t, A * W * 0.05, 0.8);
    }
    if (from >= 0 && from !== to) drawSlide(from, 'out', q, dir, dt);
    drawSlide(to, 'in', q, dir, dt);
    const f0 = flavours[from >= 0 ? from : to], f1 = flavours[to];
    ink = mix(f0.ink, f1.ink, E);
    paper = mix(f0.bg, f1.bg, E);
    spin = 10 + 260 * A;
    shrink = A;
    showText(q > 0.5 ? to : (from >= 0 ? from : to), true);
    // index underline glides between the two names
    if (from >= 0) placeBar(from, to, E); else placeBar(to, to, 1);
    if ((tr.target === 1 && q >= 1) || (tr.target === 0 && q <= 0)) {
      inS.root.style.opacity = '';
      finish();
    }
  } else {
    drawSlide(cur, 'rest', 0, 1, dt);
    placeBar(cur, cur, 1);
  }
  rootStyle.setProperty('--ink', ink);
  rootStyle.setProperty('--paper', paper);

  // the round badge rides by the popsicle's shoulder
  badgeAngle += spin * dt;
  const c = popCentre(), ph = popH();
  const bx = c.x + ph * POP_ASPECT * (portrait ? 0.62 : 0.78), by = c.y - ph * (portrait ? 0.44 : 0.36);
  badge.style.transform = `translate3d(${(bx - badgeW / 2 + mouse.sx * 10).toFixed(1)}px,${(by - badgeW / 2 + mouse.sy * 7).toFixed(1)}px,0) scale(${(1 - 0.35 * shrink).toFixed(3)})`;
  badgeSpin.setAttribute('transform', `rotate(${(badgeAngle % 360).toFixed(2)} 100 100)`);
};

let barCache = '';
const placeBar = (a: number, b: number, t: number) => {
  const key = `${a}|${b}|${t.toFixed(3)}|${W}`;
  if (key === barCache) return;
  barCache = key;
  const ra = lis[a].offsetLeft, wa = lis[a].offsetWidth;
  const rb = lis[b].offsetLeft, wb = lis[b].offsetWidth;
  // stretch towards the new name, then catch up (a liquid underline)
  const lead = smooth(clamp(t * 1.4)), tail = smooth(clamp(t * 1.4 - 0.4));
  const l = b >= a ? lerp(ra, rb, tail) : lerp(ra, rb, lead);
  const r = b >= a ? lerp(ra + wa, rb + wb, lead) : lerp(ra + wa, rb + wb, tail);
  bar.style.transform = `translate3d(${l}px,0,0) scaleX(${Math.max(1, r - l)})`;
};

/* ---------------- start ---------------- */
addEventListener('resize', () => { sizeAll(); barCache = ''; });

const ready = async () => {
  await document.fonts.ready;
  sizeAll();
  const first = slides[0].imgs.map((i) => i.decode().catch(() => {}));
  await Promise.race([Promise.all(first), new Promise((r) => setTimeout(r, 3000))]);
  showText(0, false);
  requestAnimationFrame(() => {
    document.body.classList.remove('boot');
    started = true;
    last = performance.now();
    const params = new URLSearchParams(location.search);
    const at = params.has('at') ? mod(Number(params.get('at'))) : 0;
    tr = { from: -1, to: at, dir: 1, q: 0, t: 0, target: 1, dur: calm ? 0.4 : 1.25, drag: false };
    // decode the other flavours in the background so the first switch never stalls
    setTimeout(() => slides.slice(1).forEach((s) => s.imgs.forEach((i) => i.decode().catch(() => {}))), 400);
  });
};
ready();
requestAnimationFrame(frame);

// dev: freeze a transition for stills, e.g. __freeze(0, 1, 0.5)
Object.assign(window, {
  __go: go,
  __freeze: (from: number, to: number, q: number) => {
    tr = { from, to, dir: to > from ? 1 : -1, q, t: q, target: 1, dur: 1, drag: true };
  },
});

if (import.meta.hot) {
  import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) =>
    p?.triggeredBy && !p.triggeredBy.includes('/pop/') ? new Promise(() => {}) : undefined);
}
