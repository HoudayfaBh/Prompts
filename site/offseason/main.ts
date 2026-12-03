import '@fontsource-variable/libre-caslon-condensed/wght.css';
import '@fontsource/unifrakturmaguntia/400.css';
import './style.css';
import Lenis from 'lenis';
import sprites from './sprites.json';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out3 = (t: number) => 1 - Math.pow(1 - t, 3);
const outBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 900 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}offseason/img/${k}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]offseason|public[\\/]offseason)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/offseason/');
  if (!mine) { console.info('[offseason] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
const root = document.documentElement;
root.classList.add('js');
root.classList.toggle('lite', lite);
for (const img of $$<HTMLImageElement>('img[data-src]')) { img.decoding = 'async'; img.src = src(img.dataset.src!); }

const lenis = new Lenis({ lerp: lite ? 1 : 0.11, smoothWheel: !lite });
const bar = () => $('.mast').offsetHeight;

// ---------------------------------------------------------------- the kit
type Piece = { key: keyof typeof sprites.kit; name: string; price: number | null; desc: string };
const KIT: Piece[] = [
  { key: 'jacket', name: 'The Warm-Up Jacket', price: 140, desc: 'Brushed-back jersey, two ivory stripes, a collar that stands up for itself.' },
  { key: 'crew', name: 'The Heavy Crew', price: 95, desc: '480 g loopback cotton in charcoal. Fades at the elbows, like it should.' },
  { key: 'shorts', name: 'The Split Short', price: 55, desc: 'Charcoal, ivory piping, a split hem for the long stride.' },
  { key: 'pants', name: 'The Long Winter Pant', price: 90, desc: 'Heavy charcoal sweatpant, tapered, deep pockets for cold hands.' },
  { key: 'spikes', name: 'The Cinder Spike', price: 160, desc: 'White leather, six steel pins, laces that have seen some tracks.' },
  { key: 'socks', name: 'The Band Sock', price: 18, desc: 'Ivory ribbed crew with two burnt-orange bands. Sold by the pair.' },
  { key: 'beanie', name: 'The Frost Beanie', price: 35, desc: 'Rust rib-knit wool. Rolls once, stays on in a crosswind.' },
  { key: 'watch', name: 'The Stopwatch', price: null, desc: 'Our only prop. Time is free; spend it well.' },
];
const packed = new Set<number>();
const countEl = $('[data-count]');
const kitBtn = $('.kit-btn');
const toastEl = $('.toast');
let toastT = 0;
function toast(html: string) {
  toastEl.innerHTML = html;
  toastEl.classList.add('on');
  clearTimeout(toastT);
  toastT = window.setTimeout(() => toastEl.classList.remove('on'), 2400);
}
kitBtn.addEventListener('click', () => {
  if (!packed.size) return toast('Your kit is empty. <b>The Uniform</b> is on page 3.');
  const sum = [...packed].reduce((s, i) => s + (KIT[i].price ?? 0), 0);
  toast(`${packed.size} piece${packed.size > 1 ? 's' : ''} packed · <b>€${sum}</b>`);
});

// ---------------------------------------------------------------- text splitting
let chIndex = 0;
/** Letters into .ch spans (words kept whole), so a heading can crouch and spring. */
function splitChars(el: HTMLElement) {
  let i = 0;
  const walk = (node: Node) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of (n.textContent ?? '').split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(' '); continue; }
          const wd = document.createElement('span');
          wd.className = 'wd';
          for (const c of part) {
            const ch = document.createElement('span');
            ch.className = 'ch';
            ch.textContent = c;
            ch.style.setProperty('--i', String(i++));
            wd.append(ch);
          }
          frag.append(wd);
        }
        n.replaceWith(frag);
      } else if (n instanceof HTMLElement) {
        if (n.classList.contains('tag')) { n.classList.add('ch'); n.style.setProperty('--i', String(i++ + 2)); } else walk(n);
      }
    }
  };
  walk(el);
  chIndex += i;
}

const lineSrc = new Map<HTMLElement, string>();
/** Paragraph into measured lines that rise from under their own edge. */
function splitLines(el: HTMLElement) {
  if (!lineSrc.has(el)) lineSrc.set(el, el.innerHTML);
  el.innerHTML = lineSrc.get(el)!;
  const cap = el.querySelector(':scope > .cap');
  const toks: HTMLElement[] = [];
  const nodes = [...el.childNodes];
  el.textContent = '';
  if (cap) el.append(cap);
  for (const n of nodes) {
    if (n === cap) continue;
    if (n.nodeType === 3) {
      for (const w of (n.textContent ?? '').split(/\s+/)) {
        if (!w) continue;
        const t = document.createElement('span');
        t.textContent = w;
        toks.push(t);
      }
    } else if (n instanceof HTMLElement) {
      const t = document.createElement('span');
      t.append(n);
      toks.push(t);
    }
  }
  toks.forEach((t, i) => { el.append(t); if (i < toks.length - 1) el.append(' '); });
  const rows: HTMLElement[][] = [];
  let y = -1e9;
  for (const t of toks) {
    const top = t.offsetTop;
    if (Math.abs(top - y) > 3) { rows.push([]); y = top; }
    rows[rows.length - 1].push(t);
  }
  el.textContent = '';
  if (cap) el.append(cap);
  rows.forEach((r, i) => {
    const ln = document.createElement('span');
    ln.className = 'ln';
    const inner = document.createElement('span');
    inner.style.setProperty('--i', String(i));
    r.forEach((t, k) => { inner.append(t); if (k < r.length - 1) inner.append(' '); });
    ln.append(inner);
    el.append(ln);
  });
}

for (const el of $$('.ss')) splitChars(el);
for (const ul of $$('.ss-lines')) $$('li', ul).forEach((li, i) => { li.innerHTML = `<span style="--i:${i}">${li.innerHTML}</span>`; });

// ---------------------------------------------------------------- fitted type
function fit() {
  for (const el of $$('.fit')) {
    const s = el.firstElementChild as HTMLElement;
    el.style.fontSize = '100px';
    const cs = getComputedStyle(el);
    const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const k = el.classList.contains('slab') ? 0.955 : 0.995;
    el.style.fontSize = `${(100 * inner * k) / s.getBoundingClientRect().width}px`;
  }
}

// ---------------------------------------------------------------- photo finish
/** A slit sweeps left to right; behind it the subject is resolved, ahead of it the
 *  slit's own column is smeared across the rest, the way a finish-line camera draws. */
function photoFinish(el: HTMLElement, dur = 950, delay = 0) {
  el.classList.remove('pfi');
  if (still) return;
  const isImg = el.classList.contains('frame');
  const target = (isImg ? el.querySelector('img') : el) as HTMLElement;      // what gets clipped
  const host = (isImg ? el : el.offsetParent) as HTMLElement;
  const smear = document.createElement('div');
  smear.className = 'pf-s';
  if (!isImg) Object.assign(smear.style, { left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px`, right: 'auto', bottom: 'auto' });
  const copy = target.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.classList.remove('pf', 'fit', 'hov', 'pfi');
  copy.style.margin = '0';
  copy.style.clipPath = '';
  smear.append(copy);
  const line = document.createElement('i');
  line.className = 'pf-line';
  smear.append(line);
  host.append(smear);
  const set = (x: number) => {
    const p = (x * 100).toFixed(3);
    target.style.clipPath = `inset(-30% ${(100 - x * 100).toFixed(3)}% -30% -2%)`;
    copy.style.clipPath = `inset(-30% -2% -30% ${p}%)`;
    copy.style.transformOrigin = `${p}% 50%`;
    copy.style.transform = `scaleX(${mix(46, 1, Math.pow(x, 6)).toFixed(3)})`;
    line.style.left = `calc(${p}% - 1px)`;
    line.style.opacity = x < 0.999 ? '1' : '0';
  };
  set(0);
  const t0 = performance.now() + delay;
  const step = (now: number) => {
    const x = clamp((now - t0) / dur);
    set(inOut(x));
    if (x < 1) requestAnimationFrame(step);
    else { smear.remove(); target.style.clipPath = ''; }
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- reveals
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const el = e.target as HTMLElement;
    if (e.isIntersecting) {
      el.classList.add('in');
      if (el.dataset.pf === 'wait') { el.dataset.pf = 'done'; photoFinish(el, 900, 80); }
    } else if (e.boundingClientRect.top > innerHeight && el.dataset.pf !== 'done') el.classList.remove('in');
  }
}, { rootMargin: '0px 0px -10% 0px' });

// ---------------------------------------------------------------- 1. the motion study
const study = (() => {
  const wrap = $('.study');
  const slab = $('.slab');
  const S = sprites.study;
  const hurdle = new Image();
  hurdle.src = src('hurdle');
  hurdle.className = 'hurdle';
  wrap.append(hurdle);
  const solid: HTMLImageElement[] = [], ghost: HTMLImageElement[] = [];
  S.forEach((_, i) => {
    for (const [arr, cls] of [[ghost, 'ghost'], [solid, 'solid']] as const) {
      const im = new Image();
      im.src = src(`study-${i + 1}`);
      im.className = cls;
      im.decoding = 'async';
      wrap.append(im);
      arr.push(im);
    }
  });
  const exp = new Float32Array(8);
  const centres: number[] = [];
  let act = 3, shown = -1, ptrAct = 3;

  function layout() {
    const W = slab.offsetWidth, H = slab.offsetHeight;
    const s = (H * (lite ? 1.18 : 1.12)) / 0.94;           // px per cell unit
    const ground = H * 0.995;
    const x0 = W * 0.035, step = (W * 0.93 - 0.8 * s) / 7;
    centres.length = 0;
    S.forEach((p, i) => {
      const X = x0 + i * step;
      for (const im of [solid[i], ghost[i]]) {
        im.style.left = `${X + p.x * s}px`;
        im.style.top = `${ground + p.y * s}px`;
        im.style.width = `${p.w * s}px`;
      }
      centres.push(X + (p.x + p.w / 2) * s);
    });
    const p = S[3];
    const hc = x0 + 3 * step + (p.x + p.w * 0.48) * s;
    const hh = H * 0.56, hw = (hh * sprites.hurdle.w) / sprites.hurdle.h;
    hurdle.style.width = `${hw}px`;
    hurdle.style.left = `${hc - hw / 2}px`;
    hurdle.style.top = `${ground - hh}px`;
  }

  if (!lite) addEventListener('pointermove', (e) => {
    const r = slab.getBoundingClientRect();
    if (e.clientY < r.top - r.height * 1.2 || e.clientY > r.bottom + r.height * 0.8) return;
    const x = e.clientX - r.left;
    let best = 0;
    centres.forEach((c, i) => { if (Math.abs(c - x) < Math.abs(centres[best] - x)) best = i; });
    ptrAct = best;
  });

  let introAt = -1;
  function intro(now: number) { introAt = now; }

  function tick(now: number, dt: number, scrollY: number) {
    // intro: the shutter fires four times on the way up to the hurdle
    if (introAt > 0) {
      const k = Math.floor((now - introAt) / 105);
      if (k < 4) act = Math.max(0, k); else { introAt = -1; act = 3; }
    } else {
      const sp = span(scrollY, innerHeight * 0.04, innerHeight * 0.62);
      const scrollAct = 3 + Math.min(4, Math.floor(sp * 4.999));
      act = sp > 0 ? scrollAct : ptrAct;
    }
    if (act !== shown) {
      if (shown >= 0) exp[shown] = 1;
      shown = act;
    }
    const k = Math.exp(-dt / 0.95);
    for (let i = 0; i < 8; i++) {
      if (i === act) exp[i] = 0;
      exp[i] *= k;
      solid[i].style.opacity = i === act ? '1' : '0';
      ghost[i].style.opacity = (exp[i] * 0.5).toFixed(3);
    }
  }
  return { layout, tick, intro };
})();

// ---------------------------------------------------------------- 2. the rules
const rules = (() => {
  const sec = $('#rules');
  const man = $('.manifesto', sec);
  const slots = $$('.slot', sec);
  const last = $('.ml:last-child', man);
  last.classList.add('ss');
  last.dataset.manual = '';
  splitChars(last);
  for (const s of slots) {
    const im = new Image();
    im.src = src(s.dataset.src!);
    im.alt = '';
    im.decoding = 'async';
    s.append(im);
  }
  function layout() {
    man.style.setProperty('--mf', '100px');
    slots.forEach((s) => s.style.setProperty('--o', '1'));
    // rows: a line, or its pieces between the breaks that narrow screens show
    const rows: number[] = [];
    for (const l of $$('.ml', man)) {
      let w = 0;
      for (const c of [...l.children] as HTMLElement[]) {
        if (c.classList.contains('br')) { if (c.offsetParent && getComputedStyle(c).display !== 'none') { rows.push(w); w = 0; } continue; }
        const cs = getComputedStyle(c);
        w += c.offsetWidth + parseFloat(cs.marginLeft) + parseFloat(cs.marginRight);
      }
      rows.push(w);
    }
    const pin = $('.rules-pin', sec);
    const free = pin.clientHeight - $('.rules-head', sec).offsetHeight - $('.rules-cols', sec).offsetHeight - 50;
    const mf = Math.min((100 * man.clientWidth * 0.97) / Math.max(...rows), free / (rows.length * 0.9));
    man.style.setProperty('--mf', `${mf}px`);
  }
  function tick() {
    const r = sec.getBoundingClientRect();
    const pinH = innerHeight - bar();
    const p = clamp(-(r.top - bar()) / (r.height - pinH));
    slots.forEach((s, i) => s.style.setProperty('--o', outBack(span(p, 0.06 + i * 0.22, 0.3 + i * 0.22)).toFixed(4)));
    last.classList.toggle('in', p > 0.74);
  }
  return { layout, tick };
})();

// ---------------------------------------------------------------- 3. the uniform
const kit = (() => {
  const sec = $('#kit');
  const board = $('.board', sec);
  const list = $('.list', sec);
  const body = $('.kit-body', sec);
  const pieces: { el: HTMLElement; sh: HTMLElement; li: HTMLElement; rot: number; hov: number; on: boolean; seed: number }[] = [];
  KIT.forEach((k, i) => {
    const m = sprites.kit[k.key];
    const el = document.createElement('div');
    el.className = 'piece';
    const [x0, y0, x1, y1] = m.box;
    Object.assign(el.style, { left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` });
    el.innerHTML = `<img class="sh" src="${src(`kit-${k.key}`)}" alt=""><img src="${src(`kit-${k.key}`)}" alt="${k.name}"><span class="no">${i + 1}</span>`;
    board.append(el);
    const li = document.createElement('li');
    li.innerHTML = `<button type="button"><span class="i">${String(i + 1).padStart(2, '0')}</span><span><b>${k.name}</b><small>${k.desc}</small></span><span class="p">${k.price ? `€${k.price}` : '—'}<span class="add">${k.price ? 'Pack +' : 'Not for sale'}</span></span></button>`;
    list.append(li);
    const rec = { el, sh: el.querySelector('.sh') as HTMLElement, li, rot: (i % 2 ? 1 : -1) * (8 + ((i * 37) % 9)), hov: 0, on: false, seed: i };
    pieces.push(rec);
    const enter = () => { rec.on = true; el.classList.add('on'); li.classList.add('on'); };
    const leave = () => { rec.on = false; el.classList.remove('on'); li.classList.remove('on'); };
    for (const t of [el, li]) { t.addEventListener('pointerenter', enter); t.addEventListener('pointerleave', leave); }
    const pack = () => {
      if (!k.price) return toast('Not for sale. <b>Time is free.</b>');
      const has = packed.has(i);
      if (has) packed.delete(i); else packed.add(i);
      el.classList.toggle('packed', !has);
      li.classList.toggle('packed', !has);
      $('.add', li).textContent = has ? 'Pack +' : 'Packed ✓';
      countEl.textContent = String(packed.size);
      kitBtn.classList.remove('bump'); void kitBtn.offsetWidth; kitBtn.classList.add('bump');
      toast(has ? `${k.name} unpacked.` : `<b>${k.name}</b> packed · €${k.price}`);
      rec.hov = 1.6;
    };
    el.addEventListener('click', pack);
    $('button', li).addEventListener('click', pack);
  });

  function layout() {
    const aspect = sprites.kitAspect;
    if (lite) {
      board.style.width = '100%';
      board.style.height = `${board.clientWidth / aspect}px`;
      return;
    }
    const col = body.clientWidth - 340 - 26;
    const h = body.clientHeight - 24;
    const w = Math.min(col, h * aspect);
    board.style.width = `${w}px`;
    board.style.height = `${w / aspect}px`;
  }
  let last = performance.now();
  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const r = sec.getBoundingClientRect();
    const pinH = innerHeight - bar();
    const p = lite ? span(innerHeight - r.top, innerHeight * 0.3, innerHeight * 1.3) : clamp(-(r.top - bar()) / (r.height - pinH));
    const H = innerHeight;
    pieces.forEach((pc, i) => {
      const a = lite ? i * 0.06 : 0.02 + i * 0.07;
      const q = out3(span(p, a, a + (lite ? 0.4 : 0.24)));
      pc.hov += ((pc.on ? 1 : 0) - pc.hov) * (1 - Math.exp(-dt * 12));
      const air = 1 - q;
      const h = Math.min(1, pc.hov);
      const y = air * H * 0.75 - h * 6;
      const rot = air * pc.rot + h * (pc.seed % 2 ? 1.6 : -1.6);
      const sc = 1 + air * 0.16 + h * 0.035;
      pc.el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      pc.el.style.opacity = q > 0.001 ? '1' : '0';
      const lift = air * 1.4 + h * 0.6;
      pc.sh.style.transform = `translate(${(8 + lift * 26).toFixed(1)}px, ${(12 + lift * 40).toFixed(1)}px) scale(${(1 + lift * 0.05).toFixed(3)})`;
      pc.sh.style.opacity = (0.42 - lift * 0.14).toFixed(3);
    });
  }
  return { layout, tick };
})();

// ---------------------------------------------------------------- 4. the press
const press = (() => {
  const sec = $('#back');
  const ads = $$('.press', sec);
  const line = $('.press-line');
  return {
    tick(scrollY: number) {
      if (lite) return;
      const ly = innerHeight * 0.8;
      line.style.setProperty('--py', `${ly}px`);
      const r = sec.getBoundingClientRect();
      line.classList.toggle('on', r.top < ly - 40 && r.bottom > ly + 40);
      line.style.setProperty('--roll', `${(-scrollY * 0.6).toFixed(1)}px`);
      for (const a of ads) {
        const b = a.getBoundingClientRect();
        a.style.setProperty('--u', clamp((b.bottom - ly) / b.height).toFixed(4));
      }
    },
  };
})();

// stamps: a sun coming up over the lane lines, perforated
function stamp(el: HTMLElement) {
  const rays = Array.from({ length: 15 }, (_, i) => {
    const a = Math.PI * (0.06 + (0.88 * i) / 14);
    const c = Math.cos(a), s = Math.sin(a);
    return `<line x1="${50 + c * 17}" y1="${74 - s * 17}" x2="${50 + c * 38}" y2="${74 - s * 38}"/>`;
  }).join('');
  const holes: string[] = [];
  for (let x = 4; x <= 96; x += 7.66) holes.push(`<circle cx="${x}" cy="0" r="2.6"/><circle cx="${x}" cy="122" r="2.6"/>`);
  for (let y = 4; y <= 118; y += 7.6) holes.push(`<circle cx="0" cy="${y}" r="2.6"/><circle cx="100" cy="${y}" r="2.6"/>`);
  const id = `m${Math.random().toString(36).slice(2, 8)}`;
  el.innerHTML = `<svg viewBox="0 0 100 122"><defs><mask id="${id}"><rect width="100" height="122" fill="#fff"/><g fill="#000">${holes.join('')}</g></mask></defs>
  <g mask="url(#${id})"><rect width="100" height="122" fill="#f3ecdd"/></g>
  <rect x="8" y="8" width="84" height="106" fill="none" stroke="#1e1b18" stroke-width=".6"/>
  <g stroke="#c4521c" stroke-width="2.4" stroke-linecap="round">${rays}</g>
  <path d="M38 74a12 12 0 0 1 24 0z" fill="#c4521c"/>
  <g stroke="#1e1b18" stroke-width=".9" fill="none"><path d="M12 80h76M14 86h72M18 93h64M24 101h52"/><path d="M50 80l-8 21M50 80l8 21"/></g>
  <text x="50" y="21" text-anchor="middle" font-family="OS Display" font-size="11" fill="#1e1b18">OFFSEASON A.C.</text>
  <text x="50" y="111" text-anchor="middle" font-family="OS Display" font-size="8.5" fill="#1e1b18">POSTAGE · 26</text></svg>`;
}
$$('.stamp').forEach(stamp);

// ---------------------------------------------------------------- 5. the club
const club = (() => {
  const card = $('.card');
  const zone = $('.club-r');
  const mq = $('.mq');
  mq.innerHTML = mq.innerHTML.repeat(4);
  let tx = 0, ty = 0, rx = 0, ry = 0, x = 0, skew = 0;
  zone.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    tx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * 0.6), -1, 1) * 14;
    ty = clamp((e.clientY - (r.top + r.height / 2)) / (r.height * 0.6), -1, 1) * -12;
  });
  zone.addEventListener('pointerleave', () => { tx = 0; ty = 0; });
  const form = $<HTMLFormElement>('.join');
  form.addEventListener('submit', () => {
    const v = $<HTMLInputElement>('input', form);
    if (!v.checkValidity()) return v.reportValidity();
    form.classList.add('done');
    $('button', form).textContent = 'Signed ✓';
    $('.card-name').textContent = 'Member';
    toast('Welcome to the club. <b>See you at 6.</b>');
  });
  return {
    tick(dt: number, vel: number) {
      const k = 1 - Math.exp(-dt * 7);
      const t = performance.now() / 1000;
      rx += (tx + Math.sin(t * 0.7) * 3 - rx) * k;
      ry += (ty + Math.cos(t * 0.6) * 2 - ry) * k;
      card.style.setProperty('--rx', rx.toFixed(2));
      card.style.setProperty('--ry', ry.toFixed(2));
      const w = mq.scrollWidth / 4;
      x -= (70 + Math.abs(vel) * 40) * dt;
      if (x < -w) x += w;
      skew += (clamp(vel * -0.6, -14, 14) - skew) * k;
      mq.style.transform = `translate3d(${x.toFixed(1)}px,0,0) skewX(${skew.toFixed(2)}deg)`;
    },
  };
})();

// ---------------------------------------------------------------- navigation
const menuBtn = $('.menu-btn');
const contents = $('#contents');
function menu(open: boolean) {
  menuBtn.setAttribute('aria-expanded', String(open));
  if (open) contents.hidden = false;
  requestAnimationFrame(() => contents.classList.toggle('open', open));
}
menuBtn.addEventListener('click', () => menu(menuBtn.getAttribute('aria-expanded') !== 'true'));
for (const a of $$<HTMLAnchorElement>('[data-go]')) a.addEventListener('click', (e) => {
  e.preventDefault();
  menu(false);
  const t = $(`#${a.dataset.go}`);
  lenis.scrollTo(a.dataset.go === 'front' ? 0 : t, { offset: a.dataset.go === 'front' ? 0 : -bar() + 1, duration: 1.6 });
});
// photographs pull their orange plate toward the cursor
for (const f of $$('.hov')) {
  const plate = document.createElement('div');
  plate.className = 'plate';
  plate.setAttribute('aria-hidden', 'true');
  const im = f.querySelector('img')!.cloneNode() as HTMLImageElement;
  im.alt = '';
  plate.append(im);
  f.querySelector('img')!.after(plate);
}
for (const f of $$('.hov')) f.addEventListener('pointermove', (e) => {
  const r = f.getBoundingClientRect();
  f.style.setProperty('--hx', (((e.clientX - r.left) / r.width - 0.5) * 22).toFixed(1));
  f.style.setProperty('--hy', (((e.clientY - r.top) / r.height - 0.5) * 16).toFixed(1));
});

// ---------------------------------------------------------------- layout + loop
function layout() {
  fit();
  for (const el of $$('.lines')) splitLines(el);
  study.layout();
  rules.layout();
  kit.layout();
}

const secs = new Map<string, HTMLElement>();
function near(sel: string) {
  let el = secs.get(sel);
  if (!el) { el = $<HTMLElement>(sel); secs.set(sel, el); }
  const r = el.getBoundingClientRect();
  return r.bottom > -innerHeight * 0.25 && r.top < innerHeight * 1.25;
}

let prev = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  lenis.raf(now);
  const y = lenis.scroll;
  // only the sections on (or next to) the screen do any work
  if (near('#front')) study.tick(now, dt, y);
  if (near('#rules')) rules.tick();
  if (near('#kit')) kit.tick(now);
  if (near('#back')) press.tick(y);
  if (near('#club')) club.tick(dt, lenis.velocity);
  requestAnimationFrame(frame);
}

document.fonts.ready.then(() => {
  layout();
  // the slab and the photographs arrive by photo finish; headings crouch and spring
  for (const el of $$('.pf')) el.classList.add('pfi');
  for (const el of $$('.ss, .lines, .ss-lines')) if (!('manual' in el.dataset)) io.observe(el);
  for (const f of $$('.frame')) if (!f.closest('.press')) { f.dataset.pf = 'wait'; f.querySelector('img')!.style.clipPath = 'inset(0 100% 0 0)'; io.observe(f); }
  const kt = $('.kit-title');
  kt.dataset.pf = 'wait';
  io.observe(kt);
  requestAnimationFrame((t) => {
    prev = t;
    document.body.classList.remove('intro');
    setTimeout(() => photoFinish($('.slab'), 1000), 120);
    setTimeout(() => study.intro(performance.now()), 260);
    requestAnimationFrame(frame);
  });
  let rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(layout, 150); });
});

Object.assign(window, { __lenis: lenis, __layout: layout });
void chIndex;
