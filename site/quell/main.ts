import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/newsreader/wght-italic.css';
import '@fontsource/geist-mono/400.css';
import Lenis from 'lenis';
import { Mesh, PALETTES, type View } from './mesh';

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/]site[\\/]quell[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/quell/');
  if (!mine) return new Promise<void>(() => {});
});

const $ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => r.querySelector(q) as T;
const $$ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => [...r.querySelectorAll(q)] as T[];
const lite = matchMedia('(pointer: coarse), (max-width: 900px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, calm ? ms * 0.4 : ms));

// ---------------------------------------------------------------- scroll --
const lenis = calm ? null : new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const id = a.getAttribute('href')!.slice(1);
  const el = id === 'top' ? 0 : document.getElementById(id);
  if (el === null) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.6, offset: el === 0 ? 0 : -90 });
  else if (el === 0) scrollTo(0, 0); else el.scrollIntoView();
}));

// ------------------------------------------------------------------ mesh --
const mesh = new Mesh($<HTMLCanvasElement>('canvas.mesh'), lite ? 1 : 1.5);
const views = new Map<HTMLElement, View>();
for (const el of $$('.gl')) {
  const d = el.dataset;
  views.set(el, mesh.add({
    el, pal: PALETTES[d.pal || 'hero'], seed: +(d.seed || 1), radius: +(d.radius ?? 20), mode: +(d.mode || 0), alpha: 0,
  }));
}
const heroV = views.get($('.h-win'))!, ctaV = views.get($('.c-win'))!;
addEventListener('resize', () => mesh.resize());

// the pointer warms the mesh under it (hero and closing band)
const ptr = { x: -1, y: -1, on: false };
addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = e.pointerType === 'mouse'; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { ptr.on = false; });
const glowTo = (v: View, dt: number) => {
  const r = v.el.getBoundingClientRect();
  const inside = ptr.on && ptr.x > r.left && ptr.x < r.right && ptr.y > r.top && ptr.y < r.bottom;
  if (inside) {
    v.glow[0] = damp(v.glow[0], (ptr.x - r.left) / r.height, 2.4, dt);
    v.glow[1] = damp(v.glow[1], 1 - (ptr.y - r.top) / r.height, 2.4, dt);
  }
  v.glow[2] = damp(v.glow[2], inside ? 1 : 0, 1.6, dt);
};

// ------------------------------------------------------------- arrivals --
const t0 = performance.now();
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 900))]).then(() => requestAnimationFrame(() => document.body.classList.remove('boot')));
const rv = (q: string, step = 0) => $$(q).forEach((el, i) => { el.dataset.r = ''; if (step) el.style.setProperty('--d', `${i * step}s`); });
rv('.intro > *', 0.08); rv('.p-stage'); rv('.t-head'); rv('.t-win'); rv('.t-qs');
rv('.hw-l'); rv('.idx li', 0.06); rv('.im-l'); rv('.im-r'); rv('.c-win');
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
$$('[data-r]').forEach((el) => io.observe(el));

// start a loop the first time its panel comes into view
const onSeen = (el: Element, run: () => void) => {
  const o = new IntersectionObserver((es) => { if (es[0].isIntersecting) { o.disconnect(); run(); } }, { rootMargin: '0px 0px -15% 0px' });
  o.observe(el);
};

// -------------------------------------------------------------- hero band --
// one row doubled for a seamless loop, and a lit copy masked to the middle that runs in step
{
  const view = $('.hb-view'), track = $('.hb-track', view), row = $('.hb-row', track);
  const twin = row.cloneNode(true) as HTMLElement;
  twin.setAttribute('aria-hidden', 'true');
  track.append(twin);
  const hi = document.createElement('div');
  hi.className = 'hb-hi'; hi.setAttribute('aria-hidden', 'true');
  hi.append(track.cloneNode(true));
  view.append(hi);
  const tracks = $$('.hb-track', view);
  const anims = () => tracks.flatMap((t) => t.getAnimations());
  // both copies share one clock: once they are running, give them the same time
  const sync = () => Promise.all(anims().map((a) => a.ready)).then(() => {
    const as = anims(), t = as[0]?.currentTime ?? 0;
    as.forEach((a) => { a.currentTime = t; });
  });
  const pace = () => {
    const dur = `${(row.offsetWidth / 34).toFixed(1)}s`; // about 34 px a second
    tracks.forEach((t) => t.style.setProperty('--hb-dur', dur));
    sync();
  };
  pace();
  document.fonts.ready.then(pace);
  // hovering slows the band right down rather than stopping it
  const rate = (r: number) => { anims().forEach((a) => { a.playbackRate = r; }); sync(); };
  view.addEventListener('pointerenter', () => rate(0.25));
  view.addEventListener('pointerleave', () => rate(1));
}

// ------------------------------------------------------- product panel --
// three small product UIs share one panel; whichever text is in front plays its loop
type Run = { alive: () => boolean };
const stopped = (r: Run) => !r.alive();

const triage = async (r: Run) => {
  const ui = $('.ui-triage'), stack = $('.stack', ui), inc = $('.inc', ui);
  const ALERTS = ['Checkout latency is high', 'Payments returning errors', 'Order queue backing up', 'Payments pods restarting'];
  while (!stopped(r)) {
    stack.replaceChildren(); inc.classList.remove('on');
    for (const t of ALERTS) {
      const el = document.createElement('div');
      el.className = 'al in';
      el.innerHTML = `<i></i><span>${t}</span>`;
      stack.append(el);
      await sleep(520); if (stopped(r)) return;
    }
    await sleep(900); if (stopped(r)) return;
    ([...stack.children] as HTMLElement[]).forEach((el, i) => { el.style.transform = `translateY(${(1.5 - i) * 56}px) scale(0.9)`; el.style.opacity = '0'; });
    await sleep(380);
    inc.classList.add('on');
    await sleep(3800); if (stopped(r)) return;
    inc.classList.remove('on');
    await sleep(600);
  }
};

const runbook = async (r: Run) => {
  const ui = $('.ui-run'), steps = $$('.steps li', ui), bar = $('.run-bar i', ui);
  while (!stopped(r)) {
    steps.forEach((s) => { s.className = ''; });
    bar.style.width = '0%';
    await sleep(600); if (stopped(r)) return;
    for (let i = 0; i < steps.length; i++) {
      steps[i].classList.add('now');
      await sleep(i === 2 ? 1300 : 900); if (stopped(r)) return;
      steps[i].classList.replace('now', 'ok');
      bar.style.width = `${((i + 1) / steps.length) * 100}%`;
    }
    await sleep(3400);
  }
};

const postmortem = async (r: Run) => {
  const ui = $('.ui-pm'), lines = $$('.lines i', ui), share = $('.share', ui), txt = $('.sh-t', ui), bar = $('.sh-bar b', ui);
  const W = ['100%', '86%', '94%', '58%'];
  while (!stopped(r)) {
    lines.forEach((l) => { l.style.width = '0'; });
    share.classList.remove('done'); txt.textContent = 'Writing the postmortem'; bar.style.width = '0%';
    await sleep(700); if (stopped(r)) return;
    for (let i = 0; i < lines.length; i++) {
      lines[i].style.width = W[i];
      bar.style.width = `${((i + 1) / lines.length) * 100}%`;
      await sleep(760); if (stopped(r)) return;
    }
    txt.textContent = 'Shared with the team'; share.classList.add('done');
    await sleep(3800);
  }
};

const prod = {
  texts: $$('.p-texts .f-text'),
  uis: [$('.ui-triage'), $('.ui-run'), $('.ui-pm')],
  tabs: $$<HTMLButtonElement>('.p-tabs button'),
  pill: $('.p-pill'),
  cur: $('.p-cur'),
  plays: [triage, runbook, postmortem],
  pals: [PALETTES.tide, PALETTES.sea, PALETTES.ember].map((p) => p.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255))),
  active: -1,
  blend: 0,
  gen: 0,
  seen: false,
};
const placePill = () => {
  const b = prod.tabs[Math.max(0, prod.active)];
  prod.pill.style.width = `${b.offsetWidth}px`;
  prod.pill.style.transform = `translateX(${b.offsetLeft}px)`;
};
const setProduct = (i: number) => {
  if (i === prod.active) return;
  prod.active = i;
  prod.texts.forEach((t, j) => t.classList.toggle('on', j === i));
  prod.uis.forEach((u, j) => u.classList.toggle('on', j === i));
  prod.tabs.forEach((t, j) => t.classList.toggle('on', j === i));
  prod.cur.textContent = `0${i + 1}`;
  placePill();
  if (!prod.seen) return;
  const g = ++prod.gen;
  prod.plays[i]({ alive: () => prod.gen === g });
};
const narrow = matchMedia('(max-width: 900px)');
prod.tabs.forEach((t, i) => t.addEventListener('click', () => {
  if (narrow.matches) return setProduct(i);
  const r = prod.texts[i].getBoundingClientRect();
  const y = (lenis ? lenis.scroll : scrollY) + r.top + r.height / 2 - innerHeight * (lite ? 0.78 : 0.5);
  if (lenis) lenis.scrollTo(y, { duration: 1.4 }); else scrollTo(0, y);
}));
setProduct(0);
addEventListener('resize', placePill);
document.fonts.ready.then(placePill);
onSeen($('.p-win'), () => { prod.seen = true; const a = prod.active; prod.active = -1; setProduct(a); });
const pickProduct = () => {
  if (narrow.matches) return;
  const mid = innerHeight * (lite ? 0.78 : 0.5);
  let best = 0, bd = Infinity;
  prod.texts.forEach((t, i) => { const b = t.getBoundingClientRect(); const d = Math.abs(b.top + b.height / 2 - mid); if (d < bd) { bd = d; best = i; } });
  setProduct(best);
};
const prodV = views.get($('.p-win'))!;
const prodCols = new Float32Array(15);
const blendProduct = (dt: number) => {
  prod.blend = damp(prod.blend, prod.active, 2.2, dt);
  const k = Math.min(1.999, Math.max(0, prod.blend)), i = Math.floor(k), f = k - i;
  const A = prod.pals[i], B = prod.pals[Math.min(2, i + 1)];
  for (let c = 0; c < 5; c++) for (let j = 0; j < 3; j++) prodCols[c * 3 + j] = A[c][j] + (B[c][j] - A[c][j]) * f;
  prodV.cols = prodCols;
};

// ------------------------------------------------------------------ talk --
// one question, one answer; the three questions under the panel step on their own
{
  const QA: [string, string][] = [
    ['Checkout feels slow. Did something change?', 'Yes. The payments deploy at 03:00 slowed it down. I rolled it back at 03:12 and checkout is fast again.'],
    ['Who takes the follow-up?', 'The payments team. I opened the ticket, assigned it to them and linked it in the postmortem.'],
    ['Can you mute the staging alerts tonight?', 'Muted until 08:00. I will still keep a log, and wake you if production starts to look the same.'],
  ];
  const win = $('.t-win'), q = $('.m-q', win), a = $('.m-a', win);
  const qt = $('.m-t', q), at = $('.m-t', a);
  const btns = $$<HTMLButtonElement>('.t-qs button');
  let gen = 0, k = 0;
  const words = (el: HTMLElement, t: string) => { el.innerHTML = t.split(' ').map((w) => `<w>${w}</w>`).join(' '); return $$('w', el); };
  const mark = (i: number, ms: number) => btns.forEach((b, j) => {
    b.classList.toggle('on', j === i);
    const bar = $('b', b);
    bar.style.transition = 'none'; bar.style.width = '0';
    if (j === i) { void bar.offsetWidth; bar.style.transition = `width ${ms}ms linear`; bar.style.width = '100%'; }
  });
  const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  const DWELL = 9600;
  const play = async (i: number) => {
    const my = ++gen, live = () => my === gen;
    k = i;
    mark(i, DWELL);
    // the last pair drifts up and out
    if (q.classList.contains('in') || a.classList.contains('in')) {
      q.classList.add('out'); a.classList.add('out');
      await sleep(620); if (!live()) return;
    }
    // reset below, unseen, with the answer already in its small thinking shape
    for (const m of [q, a]) { m.classList.add('snap'); m.classList.remove('in', 'out', 'grow'); }
    a.style.width = a.style.height = '';
    a.classList.add('think');
    const [qs, as] = QA[i];
    const qw = words(qt, qs), aw = words(at, as);
    await frames(); if (!live()) return;
    q.classList.remove('snap'); a.classList.remove('snap');
    await frames(); if (!live()) return;
    q.classList.add('in');
    qw.forEach((w, j) => { w.style.transitionDelay = `${120 + j * 28}ms`; w.classList.add('on'); });
    await sleep(1000); if (!live()) return;
    a.classList.add('in');
    await sleep(1500); if (!live()) return;
    // the bubble opens to the answer's size, then the words rise in
    const w0 = a.offsetWidth, h0 = a.offsetHeight;
    a.classList.remove('think');
    const w1 = a.offsetWidth, h1 = a.offsetHeight;
    a.style.width = `${w0}px`; a.style.height = `${h0}px`;
    void a.offsetWidth;
    a.classList.add('grow');
    a.style.width = `${w1}px`; a.style.height = `${h1}px`;
    aw.forEach((w, j) => { w.style.transitionDelay = `${220 + j * 42}ms`; w.classList.add('on'); });
    await sleep(800); if (!live()) return;
    a.classList.remove('grow'); a.style.width = a.style.height = '';
    await sleep(DWELL - 4800); if (!live()) return;
    play((i + 1) % QA.length);
  };
  btns.forEach((b, i) => b.addEventListener('click', () => { if (i !== k || !b.classList.contains('on')) play(i); }));
  onSeen(win, () => play(0));
}

// ----------------------------------------------------------- index lit --
const rows = $$<HTMLLIElement>('.idx li');
rows.forEach((li, j) => {
  const m = $('.mini', li);
  for (let i = 0; i < 7; i++) {
    const b = document.createElement('b');
    b.style.setProperty('--i', String(i));
    b.style.setProperty('--h', `${Math.round(30 + 70 * Math.abs(Math.sin(i * 1.7 + j * 2.3)))}%`);
    m.append(b);
  }
});
let lit = -1;
const lightIndex = () => {
  const mid = innerHeight * 0.52;
  let best = -1, bd = Infinity;
  rows.forEach((r, i) => { const b = r.getBoundingClientRect(); const d = Math.abs(b.top + b.height / 2 - mid); if (d < bd && b.bottom > 0 && b.top < innerHeight) { bd = d; best = i; } });
  if (best !== lit) { rows.forEach((r, i) => r.classList.toggle('on', i === best)); lit = best; }
};

// ----------------------------------------------------------------- stats --
$$('.stats b').forEach((b) => onSeen(b, () => {
  const to = +(b.dataset.to || 0), suf = b.dataset.suf || '', s = performance.now();
  const tick = () => { const u = ease((performance.now() - s) / 1600); b.textContent = `${Math.round(to * u)}${suf}`; if (u < 1) requestAnimationFrame(tick); };
  tick();
}));

// ------------------------------------------------------------ dot field --
// ninety days of every service, an hour to a dot; a slow shimmer runs through it
const field = $<HTMLCanvasElement>('canvas.field');
const fx = field.getContext('2d')!;
let fw = 0, fh = 0, fdpr = 1, fieldOn = false;
type Dot = { x: number; y: number; b: number; inc: number; ph: number };
let dots: Dot[] = [];
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const buildField = () => {
  fdpr = Math.min(2, devicePixelRatio || 1);
  fw = field.clientWidth; fh = field.clientHeight;
  field.width = Math.round(fw * fdpr); field.height = Math.round(fh * fdpr);
  dots = [];
  // a grid of services (rows) by days (columns), softly vignetted at its edges
  const cols = lite ? 46 : 60, rowsN = Math.round(cols * fh / fw);
  const gx = fw / cols, gy = fh / rowsN;
  for (let j = 0; j < rowsN; j++) for (let i = 0; i < cols; i++) {
    const u = (i + 0.5) / cols, v = (j + 0.5) / rowsN;
    const dx = (u - 0.55) / 0.55, dy = (v - 0.5) / 0.55;
    const r = Math.pow(Math.pow(Math.abs(dx), 3) + Math.pow(Math.abs(dy), 3), 1 / 3) + 0.22 * (hash(Math.floor(i / 2), Math.floor(j / 2)) - 0.5);
    if (r > 1) continue;
    const inc = hash(i * 3.1, j * 7.3) > 0.982 ? 1 : 0;
    const b = (0.35 + 0.65 * hash(i + 9, j + 4)) * Math.min(1, (1 - r) * 2.4);
    dots.push({ x: i * gx + gx / 2, y: j * gy + gy / 2, b, inc, ph: hash(i + 1, j + 2) * 6.28 });
  }
};
buildField();
new ResizeObserver(() => { if (field.clientWidth !== fw) buildField(); }).observe(field);
new IntersectionObserver((es) => { fieldOn = es[0].isIntersecting; }).observe(field);
let fieldT = 0;
const drawField = (t: number) => {
  fx.setTransform(fdpr, 0, 0, fdpr, 0, 0);
  fx.clearRect(0, 0, fw, fh);
  const fr = field.getBoundingClientRect();
  const px = ptr.on ? ptr.x - fr.left : -999, py = ptr.on ? ptr.y - fr.top : -999;
  for (const d of dots) {
    const wave = 0.5 + 0.5 * Math.sin(d.x * 0.012 - d.y * 0.008 - t * 0.9);
    const near = Math.exp(-((d.x - px) ** 2 + (d.y - py) ** 2) / 2400);
    let a = d.b * (0.45 + 0.75 * wave * wave) + near * 0.6;
    if (d.inc) {
      fx.fillStyle = `rgba(239,154,107,${clamp(0.55 + 0.45 * Math.sin(t * 1.6 + d.ph))})`;
      fx.fillRect(d.x - 1.5, d.y - 1.5, 3, 3);
      continue;
    }
    a = clamp(a);
    fx.fillStyle = `rgba(243,241,244,${a.toFixed(3)})`;
    const s = 1.2 + a * 1.4 + near * 0.8;
    fx.fillRect(d.x - s / 2, d.y - s / 2, s, s);
  }
};

// ------------------------------------------------------------------- loop --
const nav = $('.nav');
let last = performance.now(), clock = 0, fieldAcc = 0;
const frame = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  clock += calm ? dt * 0.25 : dt;
  lenis?.raf(now);
  const y = lenis ? lenis.scroll : scrollY;

  const intro = ease((now - t0 - 100) / 1100);
  for (const v of views.values()) v.alpha = intro;
  nav.classList.toggle('tight', y > 60);
  glowTo(heroV, dt); glowTo(ctaV, dt);

  lightIndex();
  pickProduct();
  blendProduct(dt);
  if (fieldOn) { fieldAcc += dt; if (!lite || fieldAcc > 1 / 30) { fieldT += fieldAcc; fieldAcc = 0; drawField(fieldT); } }

  mesh.render(clock);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
