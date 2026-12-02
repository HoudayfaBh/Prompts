import '@fontsource/federo';
import '@fontsource-variable/jost';
import '@fontsource-variable/big-shoulders-display';
import '@fontsource/la-belle-aurore';
import './style.css';
import Lenis from 'lenis';
import { Stage } from './gl';
import { Ticket } from './ticket';
import { Quay, type Anchor } from './quay';
import { stamp, visas, postmark, inks } from './stamps';
import { Sound } from './sound';

// ———————————————————————————————————————————— helpers
const $ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => r.querySelector(q) as T;
const $$ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => [...r.querySelectorAll(q)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const range = (s: number, a: number, b: number) => clamp((s - a) / (b - a));
const io = (t: number) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eo = (t: number) => 1 - Math.pow(1 - t, 3);
const ei = (t: number) => t * t * t;
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => lerp(v, b[i], t));
const bell = (s: number, a: number, b: number, c: number, d: number) => range(s, a, b) * (1 - range(s, c, d));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
const small = touch || innerWidth < 760;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const manual = query.has('manual');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
// A reload comes back to the same place (the browser's own restoring fights the smooth scroll); a new visit starts at the top.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const reloaded = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';
let resumeAt = 0;
try { resumeAt = reloaded ? +(sessionStorage.getItem('passage-s') ?? 0) || 0 : 0; } catch { /* storage may be blocked */ }
if (query.get('s')) resumeAt = +query.get('s')!;
const img = (n: string) => `${base}passage/img/${n}${small ? '-s' : ''}.webp`;

/** Screens of story. */
const LEN = 28.6;
/** The stops on the route, for the bar at the top. */
const stops = [
  { s: 0, name: 'Terminus', time: '19:40' },
  { s: 3.0, name: 'The engine', time: '19:40' },
  { s: 6.6, name: 'Night', time: '22:00' },
  { s: 10.9, name: 'Frontier', time: '00:14' },
  { s: 15.3, name: 'Dawn', time: '06:12' },
  { s: 17.2, name: 'The South', time: '09:00' },
  { s: 21.6, name: 'The sea', time: '19:05' },
  { s: 23.7, name: 'The quay', time: '20:00' },
];

// ———————————————————————————————————————————— the page
const canvas = $<HTMLCanvasElement>('#gl');
let st: Stage;
try { st = new Stage(canvas, small ? 1.25 : 1.5); } catch (e) {
  document.documentElement.classList.add('no-gl');
  throw e;
}
const sound = new Sound();
const track = $('.track');
let unit = innerHeight;
const setTrack = () => { track.style.height = `${(LEN + 1) * unit}px`; };
setTrack();

const lenis = touch || manual ? null : new Lenis({ lerp: .075, wheelMultiplier: .8, anchors: false });
const scrollTo = (s: number, duration = 0) => {
  const y = s * unit;
  if (lenis) lenis.scrollTo(y, duration ? { duration, easing: io, force: true } : { immediate: true, force: true });
  else scrollTo0(y, duration);
};
const scrollTo0 = (y: number, d: number) => window.scrollTo({ top: y, behavior: d ? 'smooth' : 'instant' as ScrollBehavior });

// The date printed on the ticket and stamps is today's.
const now = new Date();
const DATE = `${String(now.getDate()).padStart(2, '0')} ${now.toLocaleString('en', { month: 'short' }).toUpperCase()}`;

// ———————————————————————————————————————————— the ticket
const ticketEl = $('.ticket');
const ticket = new Ticket(ticketEl, 'No 0417', DATE);
let userPunches = 0;
ticketEl.addEventListener('click', (e) => {
  if (S > .35) return;
  const p = ticket.toLocal(e.clientX, e.clientY);
  if (!p || userPunches >= 9) return;
  const h = { x: p.x, y: p.y, die: 0, rot: 0 };
  ticket.punch(h); ticket.chad(h); userPunches++;
  sound.play('punch', .9, .95 + Math.random() * .1);
  ticketEl.classList.remove('clack'); void ticketEl.offsetWidth; ticketEl.classList.add('clack');
});
ticketEl.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault();
  const h = { x: 60 + userPunches * 26, y: 100 + (userPunches % 2) * 30, die: 0, rot: 0 };
  ticket.punch(h); ticket.chad(h); userPunches++; sound.play('punch');
});
// ———————————————————————————————————————————— the title, set in the picture so the traveller can stand in front of it
type Letter = { uv: number[]; w: number; h: number; adv: number };
let letters: Letter[] = [], farewell: Letter[] = [];
function setTitle(word = 'PASSAGE', name = 'title'): Letter[] {
  const F = 300, pad = 60;
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  x.font = `${F}px Federo`;
  const ms = [...word].map((ch) => x.measureText(ch));
  const cellW = ms.map((m) => Math.ceil(m.width) + pad * 2), cellH = F + pad * 2;
  c.width = cellW.reduce((a, b) => a + b, 0); c.height = cellH;
  x.font = `${F}px Federo`; x.textBaseline = 'alphabetic';
  let ox = 0;
  const out = [...word].map((ch, i) => {
    x.save();
    x.shadowColor = 'rgba(8, 12, 30, .55)'; x.shadowBlur = 34; x.shadowOffsetY = 6;
    x.fillStyle = '#f3e7cb'; x.fillText(ch, ox + pad, pad + F * .86);
    x.restore();
    const L = { uv: [ox / c.width, 0, (ox + cellW[i]) / c.width, 1], w: cellW[i], h: cellH, adv: ms[i].width };
    ox += cellW[i];
    return L;
  });
  st.upload(name, c);
  return out;
}

// ———————————————————————————————————————————— the press: the hero is a proof printed in three inks
/** A 2D spring: a little underdamped, so plates overshoot and settle like paper under a roller. */
class Spring2 {
  x = 0; y = 0; vx = 0; vy = 0;
  step(tx: number, ty: number, dt: number, k = 150, c = 11) {
    for (let n = 0; n < 2; n++) {
      const h = dt / 2;
      this.vx += (k * (tx - this.x) - c * this.vx) * h; this.vy += (k * (ty - this.y) - c * this.vy) * h;
      this.x += this.vx * h; this.y += this.vy * h;
    }
  }
}
const PAPER = [.95, .91, .81];
const plates3 = { navy: new Spring2(), gold: new Spring2(), crim: new Spring2() };
/** How much of each ink has been printed (all three at once now), and when the press started (seconds of T). */
const inkAmt = [1, 1, 1];
let pressAt = -1;
const pv = { x: 0, y: 0, lx: 0, ly: 0 };
const proof = $('.proof');
const targets = $$<SVGGElement>('.proof .reg g');
/** The press roller: one soft sweep across the sheet prints all three inks together (0 → 1). */
const rollerAt = (pT: number) => (skipPress ? 1 : io(clamp((pT - .1) / 1.25)));
const roller = (pT: number) => { const w = rollerAt(pT); return [lerp(-.5 * W, 1.85 * W, w), W * .42, w < 1 ? 1 : 0]; };
let pressed = false;
const skipPress = still || manual || resumeAt > .3;

// ———————————————————————————————————————————— the engine: hold to raise steam
let pressure = 0, holding = false, blown = false, blast = 0, blownAt = -1;
const gauge = $('.gauge'), needle = $<SVGLineElement>('.g-needle'), holdBtn = $('.hold');
{
  const g = $('.g-ticks'); let d = '';
  for (let i = 0; i <= 12; i++) { const a = (-120 + i * 20) * Math.PI / 180, r0 = i % 3 ? 40 : 36; d += `M${60 + Math.sin(a) * r0} ${60 - Math.cos(a) * r0}L${60 + Math.sin(a) * 45} ${60 - Math.cos(a) * 45}`; }
  g.innerHTML = `<path d="${d}"/>`;
}
const inEngine = () => S > 2.85 && S < 5.05 && !blown;
const blow = () => {
  if (blown) return; blown = true; blast = 1; blownAt = T; holding = false;
  sound.play('whistle', 1);
  scrollTo(Math.max(S, 6.45), 3.4);
};
holdBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (inEngine()) holding = true; });
holdBtn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && inEngine()) { e.preventDefault(); holding = true; } });
holdBtn.addEventListener('keyup', () => { holding = false; });

// ———————————————————————————————————————————— the compartment lamp
let lampOn = true, lampK = 1, lampAt = { x: -999, y: -999, r: 60 };
const toggleLamp = () => { lampOn = !lampOn; sound.play('punch', .35, .55); };

// ———————————————————————————————————————————— the passport
const pp = $('.passport'), ppBook = $('.pp-book'), ppRight = $('.pp-right'), ppStamps = $('.pp-stamps');
let stamped = 0;
const autoSpots = [[.28, .3, -8], [.68, .52, 6], [.36, .76, -3]];
function stampAt(fx: number, fy: number, rot: number, quiet = false) {
  const k = visas[stamped % visas.length];
  const cv = stamp(k, DATE, stamped + 3);
  cv.className = 'visa';
  cv.style.left = `${fx * 100}%`; cv.style.top = `${fy * 100}%`; cv.style.setProperty('--r', `${rot}deg`);
  ppStamps.append(cv); stamped++;
  if (!quiet) sound.play('stamp', 1, .9 + Math.random() * .2);
  ppRight.classList.remove('thump'); void ppRight.offsetWidth; ppRight.classList.add('thump');
}
ppRight.addEventListener('click', (e) => {
  if (S < 10.85 || S > 12.75 || stamped >= 14) return;
  const r = ppStamps.getBoundingClientRect();
  stampAt(clamp((e.clientX - r.left) / r.width, .12, .88), clamp((e.clientY - r.top) / r.height, .1, .9), (Math.random() - .5) * 26);
});
// the crest on the cover is the first arch of the tunnel
$('.pp-cover').innerHTML = `<svg viewBox="0 0 200 280"><g fill="none" stroke="#c9963f">
  <path d="M60 200V128A40 40 0 0 1 140 128V200" stroke-width="5"/><path d="M50 200V128A50 50 0 0 1 150 128V200" stroke-width="2.5"/><path d="M40 200V128A60 60 0 0 1 160 128V200" stroke-width="1.4"/>
  <path d="M100 88V60M80 92L68 66M120 92L132 66M64 104L44 86M136 104L156 86" stroke-width="2.4"/>
  <line x1="30" y1="200" x2="170" y2="200" stroke-width="2"/></g>
  <text x="100" y="236" text-anchor="middle" fill="#c9963f" font-family="Federo" font-size="19" letter-spacing="6">PASSAGE</text>
  <text x="100" y="40" text-anchor="middle" fill="#c9963f" font-family="Big Shoulders Display Variable" font-weight="700" font-size="10" letter-spacing="4">LAISSEZ-PASSER</text></svg>`;

// ———————————————————————————————————————————— postcards
const postcards = [
  { img: 'vines', town: 'VAL MIRÒ', words: 'Woke to vineyards. Coffee comes in silver pots, and the river keeps pace with us all through breakfast.', ink: inks.violet },
  { img: 'lake', town: 'LAC ORSEL', words: 'A paddle steamer raced us the whole length of the lake, and lost. Everyone in the dining car cheered.', ink: inks.blue },
  { img: 'town', town: 'SAN AURE', words: 'Noon. The whole town is asleep, except the olive trees, which never stop moving.', ink: inks.red },
  { img: 'cliffs', town: 'CAP LUMEN', words: 'The line runs along a shelf above the sea. Tomorrow, the end of it. I shall miss the going.', ink: inks.green },
];
const cardsEl = $('.cards');
const cards = postcards.map((p, i) => {
  const el = document.createElement('div');
  el.className = 'card'; el.tabIndex = 0; el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `Postcard from ${p.town.toLowerCase()}. Turn it over.`);
  el.innerHTML = `<div class="card-in">
    <div class="card-front"><img src="${base}passage/img/${p.img}-s.webp" alt="" draggable="false"></div>
    <div class="card-back">
      <p class="cb-words">${p.words}</p>
      <div class="cb-right"><div class="cb-stamp"><img src="${base}passage/img/${p.img}-s.webp" alt=""><span>${12 + i * 5}c</span></div>
      <p class="cb-to">The traveller<br>Carriage seven<br>Passage Night Express</p></div>
      <p class="cb-label">Carte postale · ${p.town}</p>
    </div></div>`;
  const pm = postmark(p.town, DATE, p.ink, i + 11, 220);
  pm.className = 'cb-mark'; $('.card-back', el).append(pm);
  const flip = () => { el.classList.toggle('flipped'); sound.play('flip', 1, .9 + Math.random() * .2); };
  el.addEventListener('click', flip);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--tx', `${((e.clientY - r.top) / r.height - .5) * -14}deg`);
    el.style.setProperty('--ty', `${((e.clientX - r.left) / r.width - .5) * 18}deg`);
  });
  el.addEventListener('pointerleave', () => { el.style.setProperty('--tx', '0deg'); el.style.setProperty('--ty', '0deg'); });
  cardsEl.append(el);
  return el;
});
const DEAL = 17.0, GAP = .92;
const deal = (i: number) => DEAL + i * GAP;
const cardRest = (i: number) => {
  const cw = small ? Math.min(W * .8, 420) : Math.min(W * .3, H * .62, 560);
  const ch = cw * 2 / 3;
  const off = [[-.05, -.03, -5], [.03, .02, 4], [-.02, .05, -2], [.05, -.01, 6]][i];
  const cx = small ? W * .5 + off[0] * W * .5 : W * .66 + off[0] * W;
  const cy = small ? H * .56 + off[1] * H * .5 : H * .54 + off[1] * H;
  return { cx, cy, cw, ch, rot: off[2] };
};

// ———————————————————————————————————————————— the bar
const routeOl = $('.route ol');
routeOl.innerHTML = stops.map((p, i) => `<li><button type="button" data-i="${i}"><i></i><span>${p.name}<em>${p.time}</em></span></button></li>`).join('');
const routeBtns = $$<HTMLButtonElement>('.route button');
routeBtns.forEach((b) => b.addEventListener('click', () => scrollTo(stops[+b.dataset.i!].s + .01, small ? 0 : 1.8)));
const trainDot = $('.route-train');
const soundBtn = $('.sound');
soundBtn.addEventListener('click', () => {
  sound.set(!sound.on);
  soundBtn.setAttribute('aria-pressed', String(sound.on));
  $('.sound-label', soundBtn).textContent = sound.on ? 'Sound on' : 'Sound off';
});
$('.mark').addEventListener('click', (e) => { e.preventDefault(); scrollTo(0, small ? 0 : 2.5); });
$('.again').addEventListener('click', () => { scrollTo(0, 0); resetJourney(); pressed = false; pressAt = T; });

function resetJourney() {
  blown = false; pressure = 0; blast = 0; lampOn = true;
  quay.clear(); seeded = false; hornAt = -1;
  cards.forEach((c) => c.classList.remove('flipped'));
}

// ———————————————————————————————————————————— words on luggage tags
const tags = $$('.tag').map((el) => ({ el, a: +el.dataset.in!, b: +el.dataset.out!, seen: -1, swing: 0 }));

// ———————————————————————————————————————————— the hand
const badge = $('.badge'), badgeText = $('span', badge), badgeRing = $<SVGCircleElement>('circle', badge);
const ptr = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, in: false, moved: false };
const pm = { x: 0, y: 0 };
let badgePos = { x: ptr.x, y: ptr.y }, badgeOn = 0;
addEventListener('pointermove', (e) => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = true; ptr.moved = true;
  ptr.nx = e.clientX / innerWidth - .5; ptr.ny = e.clientY / innerHeight - .5;
});
document.documentElement.addEventListener('pointerleave', () => { ptr.in = false; });
addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const tgt = e.target as Element;
  if (tgt.closest('button, a, .card, .ticket, .passport')) return;
  if (inEngine()) { holding = true; return; }
  if (inQuay() && !tgt.closest('.tag')) { throwAt(e.clientX); return; }
  if (S > 6.2 && S < 9.6 && Math.hypot(e.clientX - lampAt.x, e.clientY - lampAt.y) < lampAt.r) toggleLamp();
});
addEventListener('pointerup', () => { holding = false; });
addEventListener('blur', () => { holding = false; });

/** What the hand can do where it is. */
function intent(): string {
  if (!ptr.in || touch) return '';
  const el = document.elementFromPoint(ptr.x, ptr.y);
  if (S < .35 && el?.closest('.ticket')) return userPunches ? 'Punch again' : 'Punch';
  if (inEngine()) return el?.closest('.bar') ? '' : 'Hold';
  if (S > 6.2 && S < 9.6 && Math.hypot(ptr.x - lampAt.x, ptr.y - lampAt.y) < lampAt.r) return lampOn ? 'Put out the lamp' : 'Light the lamp';
  if (S > 10.85 && S < 12.75 && el?.closest('.pp-right')) return 'Stamp';
  if (S > 16.9 && S < 20.4) { const c = el?.closest('.card'); if (c) return c.classList.contains('flipped') ? 'Turn back' : 'Turn over'; }
  if (inQuay() && !el?.closest('.bar, .tag')) return 'Throw a streamer';
  return '';
}

// ———————————————————————————————————————————— the score
let S = 0, prevS = 0, T = 0, W = innerWidth, H = innerHeight;
let farX = .1, midX = .3, polesX = 0, tz = 0, speed = 0;
const loaded = { done: false };

/** Plate placement: cover the screen, zoomed k times about the picture point f, which stays where cover put it (or goes to `at`). */
function plate(name: string, k = 1, f = [.5, .5], at?: number[], shift = [0, 0], box = [0, 0, W, H]) {
  const t = st.tex[name];
  const bw = box[2] - box[0], bh = box[3] - box[1], bx = (box[0] + box[2]) / 2, by = (box[1] + box[3]) / 2;
  const sc = Math.max(bw / t.w, bh / t.h);
  const w1 = t.w * sc, h1 = t.h * sc;
  const p = at ?? [bx + (f[0] - .5) * w1, by + (f[1] - .5) * h1];
  const w = w1 * k, h = h1 * k;
  let x = p[0] + (.5 - f[0]) * w + shift[0], y = p[1] + (.5 - f[1]) * h + shift[1];
  // never show the edge of the picture
  if (w >= bw) x = clamp(x, box[2] - w / 2, box[0] + w / 2);
  if (h >= bh) y = clamp(y, box[3] - h / 2, box[1] + h / 2);
  return { x, y, w, h };
}
/** The proof sheet's printed area at rest. */
const insetBox = () => (small ? [12, 62, W - 12, H - 12] : [38, 76, W - 38, H - 38]);
const pt = (r: { x: number; y: number; w: number; h: number }, u: number, v: number) => [r.x + (u - .5) * r.w, r.y + (v - .5) * r.h];

// ———————————————————————————————————————————— the quay
const quay = new Quay();
const finale = $('.finale');
let seeded = false, hornAt = -1;
const inQuay = () => S > 23.5 && S < 25.9;
const railV = (u: number) => (u < .19 ? .6 : u < .82 ? .557 : .645);
const HB = { sun: [.275, .556], horizon: .618 };
/** Where everything on the quay is at story position s: the harbour, the ship (moving off toward the sun), the crowd. */
function quayPose(s: number, par: number[]) {
  const pan = io(range(s, 22.75, 23.55));
  const d = io(range(s, 25.6, 27.8));
  const hr0 = plate('harbour', 1.04, [.5, .5], undefined, [-par[0] * 10, -par[1] * 6]);
  // on a tall screen, bring the sun into the frame: it is where the ship goes
  if (hr0.w > W * 1.2) hr0.x = clamp(hr0.x + W * .36 - pt(hr0, HB.sun[0], HB.sun[1])[0], W - hr0.w / 2, hr0.w / 2);
  const harbour = { ...hr0, x: hr0.x + (1 - pan) * W * .9 };
  const [vx, vy] = pt(harbour, HB.sun[0], HB.horizon);
  const sun = pt(harbour, HB.sun[0], HB.sun[1]);
  const scale = Math.exp(d * Math.log(.075));
  const w0 = small ? W * 2.1 : W * 1.3, h0 = w0 * 1271 / 3774;
  const water0 = small ? H * .62 : H * .8, x0 = small ? W * .62 : W * .54;
  const water = vy + (water0 - vy) * scale + 1.5;
  const cx = vx + (x0 - vx) * scale + (1 - pan) * W * 1.25 - par[0] * 22 * scale;
  const ship = { x: cx, y: water - h0 * scale * .985 + h0 * scale / 2, w: w0 * scale, h: h0 * scale };
  const cw = small ? W * 1.7 : W * 1.02, ch = cw * 1238 / 3840;
  const crowd = { x: W / 2 + (1 - pan) * W * 1.5 - par[0] * 40, y: H + ch * (small ? .08 : .14) - ch / 2 + d * H * (small ? .03 : .1) + (1 - pan) * H * .1 - par[1] * 12, w: cw, h: ch };
  return { pan, d, harbour, sun, ship, crowd, scale, water };
}
let Q: ReturnType<typeof quayPose> | null = null;
const place = (a: Anchor): [number, number] => {
  const r = a.on === 'ship' ? Q!.ship : Q!.crowd;
  return [r.x + (a.u - .5) * r.w, r.y + (a.v - .5) * r.h];
};
function throwAt(x: number) {
  if (!Q) return;
  const sh = Q.ship;
  let u = clamp((x - (sh.x - sh.w / 2)) / sh.w + (Math.random() - .5) * .04, .06, .96);
  if (u > .19 && u < .35) u = u < .27 ? .17 : .37;
  const hu = clamp((x - (Q.crowd.x - Q.crowd.w / 2)) / Q.crowd.w + (Math.random() - .5) * .08, .04, .96);
  quay.throw({ on: 'crowd', u: hu, v: .08 + Math.random() * .2 }, { on: 'ship', u, v: railV(u) - .012 }, place, H / 900);
}

function draw(dt: number) {
  const s = S, t = T;
  const vel = (s - prevS) / Math.max(dt, 1e-3);
  st.begin();
  let zoom = 0, zc = [.5, .5], flash = [1, .95, .85, 0], smear = 0;
  const par = still ? [0, 0] : [pm.x, pm.y];

  // —— A. The terminus (0 – 2.6). A proof of the poster on cream paper, printed by one pass of the roller; the hand pulls the inks
  //    out of register. Scrolling opens the margins and walks down the platform into the lamp of the waiting engine.
  if (s < 2.7) {
    const open = eo(range(s, .02, .5));
    const ib = insetBox();
    const box = ib.map((v, i) => lerp(v, [0, 0, W, H][i], open));
    st.rect(0, 0, W, H, PAPER);
    const z = ei(range(s, .04, 2.45));
    const k = Math.exp(z * Math.log(11)) * 1.04;
    const F = [.5, .776];
    const c0 = plate('hall', 1.04, F, undefined, [0, 0], box);
    const go = io(range(s, .1, 2.2));
    const at = [lerp(pt(c0, F[0], F[1])[0], W / 2, go) - par[0] * 22 * (1 - z), lerp(pt(c0, F[0], F[1])[1], H * .5, go) - par[1] * 14 * (1 - z)];
    const r = plate('hall', k, F, at, [0, 0], box);
    const P = plates3;
    const pT0 = pressAt < 0 ? 0 : T - pressAt, wipe = roller(pT0), rev = rollerAt(pT0);
    const ink = { o: [P.navy.x, P.navy.y, P.gold.x, P.gold.y], o3: [P.crim.x, P.crim.y], ink: inkAmt, paper: [1, .985, .95], wipe };
    const clip = open < .999 ? box : undefined;
    st.print('hall', { ...r, blur: z * 1.2, ...ink, clip });
    const [hx, hy] = pt(r, F[0], F[1]);
    const printed = rev;
    // sunlight and dust in the hall, and the engine breathing
    st.pass('shafts', { uC: pt(r, .5, .62), uScale: r.h, uT: t, uAlpha: rev * (1 - range(s, .5, 1.6)), uBox: box });
    const breath = .5 + .5 * Math.sin(t * .9);
    st.soft('steam', { uT: t, uSrc: [hx, hy - 40 * k, (300 + 80 * breath) * k, (110 + 40 * breath) * k], uSrc2: [hx + 120 * k, hy - 140 * k, 160 * k, 90 * k], uDen: .55 + .3 * breath, uFlood: 0, uScale: 120 * Math.pow(k, .85), uRise: .07, uLit: [1, .88, .66], uShade: [.86, .6, .42], uAlpha: .65 * (1 - z * .5) * printed });
    // the quiet zone for the title, under the vault
    const tz0 = 1 - range(s, .05, .6);
    st.pass('veil', { uE: [W / 2, H * .33, W * .58, H * .26], uCol: [.05, .06, .14], uAlpha: .5 * tz0 * rev });
    // the title, set last, letters parting as we go
    if (tz0 > 0 && letters.length) {
      const Wt = small ? W * .88 : Math.min(W * .8, H * 1.75);
      const total = letters.reduce((a, l) => a + l.adv, 0) * 1.16;
      const sc = Wt / total;
      let x = W / 2 - Wt / 2;
      const pT = pressAt < 0 ? 0 : T - pressAt;
      letters.forEach((l, i) => {
        const adv = l.adv * 1.16 * sc, cx = x + adv / 2; x += adv;
        const spread = (i - 3) * W * .3 * eo(range(s, .02, .7));
        const lift = -H * .08 * eo(range(s, .05, 1.0)) * (1 - Math.abs(i - 3) / 4);
        const set = skipPress ? 1 : eo(clamp((pT - .8 - i * .06) / .7));
        const ks = (1 + eo(range(s, .05, 1.0)) * .9) * (1 + (1 - set) * .04);
        st.sprite('title', {
          x: cx + spread - par[0] * 8 + P.navy.x * 1.4, y: H * (small ? .3 : .29) + lift - par[1] * 6 + P.navy.y * 1.4 + (1 - set) * H * .025, w: l.w * sc * ks, h: l.h * sc * ks, uv: l.uv,
          alpha: tz0 * set,
        });
      });
    }
    // the traveller, nearest of all, stands in front of the edge of the print and leaves the frame first
    {
      const tt = st.tex.traveller, th = H * (small ? .52 : .74), tw = th * tt.w / tt.h;
      const kk = 1 + z * 6;
      const bx = small ? W * .16 : W * .19, by = H * 1.02;
      const ox = -W * .75, oy = H * 1.12;      // she grows away from this point
      const cx = ox + (bx - ox) * kk - par[0] * 46, bottom = oy + (by - oy) * kk - par[1] * 18;
      // drawn on a larger quad, so plates pulled out of register are not cut off at the edge of the picture
      const mw = 40, w = tw * kk, h = th * kk, mu = mw / w, mv = mw / h;
      st.print('traveller', { x: cx, y: bottom - h / 2, w: w + mw * 2, h: h + mw * 2, uv: [-mu, -mv, 1 + mu, 1 + mv], bound: true, alpha: 1 - range(z, .12, .3), o: [P.navy.x, P.navy.y, P.gold.x, P.gold.y], o3: [P.crim.x, P.crim.y], ink: inkAmt, paper: [1, 1, 1], wipe });
    }
    // the lamp at the end of the platform grows into all the light there is
    const g = range(s, 1.4, 2.4);
    st.pass('rays', { uC: [hx, hy], uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: 14 * k + ei(g) * H * 1.6, uGlow: (.55 + g * 2.2) * printed, uCore: .9 * printed, uT: t, uSolid: 0, uCol: [1, .82, .55], uCol2: [0, 0, 0] });
    zoom = .05 * z * range(s, .6, 2.4); zc = [hx / W, hy / H];
    flash = [1, .93, .78, ei(range(s, 1.95, 2.45)) * (1 - range(s, 2.45, 2.9))];
  }

  // —— B. The engine (2.4 – 6.4). Hold to raise steam; at full pressure the whistle goes and it leaves.
  if (s > 2.4 && s < 6.45) {
    const e = eo(range(s, 2.4, 3.6));
    const finalH = H * (small ? .78 : 1.0), finalW = finalH * .8;
    const startW = 1.7 * Math.max(W, H) / .19;
    let LW = Math.exp(lerp(Math.log(startW), Math.log(finalW), e));
    const lampY = H * (small ? .2 : .035) + .204 * finalH;
    const d = ei(range(s, 5.0, 6.1));
    LW *= 1 + d * 3.2;
    const shake = still ? 0 : (pressure * pressure * 2.4 + blast * 6) * (1 - d);
    const lamp = [W / 2 + Math.sin(t * 61) * shake - par[0] * 10, lerp(H / 2, lampY, e) + Math.cos(t * 47) * shake * .6 + d * H * .3 - par[1] * 6];
    const LH = LW * 1.25;
    // the sky behind: Deco rays round the lamp
    st.pass('rays', { uC: [lamp[0] + par[0] * 30, lampY], uN: 22, uRot: t * .03, uRayAmt: 0, uRayFall: 1, uGlowR: H * .5, uGlow: .25 + pressure * .2, uCore: 0, uT: t, uSolid: 1, uCol: [.17, .25, .33], uCol2: [.06, .09, .17] });
    st.pass('veil', { uE: [W / 2, H * 1.02, W * .9, H * .22], uCol: [.02, .03, .06], uAlpha: .8 });
    const steamA = 1 - range(s, 6.2, 6.45);
    const den = .5 + pressure * 1.0 + blast * 1.2;
    st.soft('steam', { uT: t * (1 + pressure), uSrc: [lamp[0] - LW * .42, lamp[1] + LH * .72, LW * .5, LH * .3], uSrc2: [lamp[0] + LW * .42, lamp[1] + LH * .72, LW * .5, LH * .3], uDen: den, uFlood: 0, uScale: H * .16, uRise: .06 + pressure * .08, uLit: [.96, .93, .88], uShade: [.5, .56, .66], uAlpha: steamA });
    st.sprite('loco', { x: lamp[0], y: lamp[1] + (.5 - .204) * LH, w: LW, h: LH });
    st.pass('rays', { uC: lamp, uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: LW * .05 * (1 + pressure * .5), uGlow: .55 + pressure * .5, uCore: 0, uT: t, uSolid: 0, uCol: [1, .84, .56], uCol2: [0, 0, 0] });
    // the steam that takes the whole screen as it goes, and clears in the compartment
    const flood = s < 6.05 ? clamp(blast * .9 + ei(range(s, 5.2, 6.05)) * 1.3) : 0;
    if (flood > 0) st.soft('steam', { uT: t * 1.6, uSrc: [W / 2, H, W, H], uSrc2: [0, 0, 0, 0], uDen: 0, uFlood: flood * 1.3, uScale: H * .22, uRise: .12, uLit: [.97, .95, .91], uShade: [.62, .66, .74], uAlpha: 1 });
    zoom = d * .07 * (1 - range(s, 6.0, 6.3)); zc = [lamp[0] / W, lamp[1] / H];
    if (s < 2.9) flash = [1, .93, .78, flash[3]];
  }

  // —— C. The compartment (6.0 – 10.6). Night goes by; put out the lamp to see it.
  const winRect = [0, 0, 0, 0];
  if (s > 6.0 && s < 10.7) {
    const push = io(range(s, 6.3, 9.3)), through = ei(range(s, 9.3, 10.55));
    const k = (1 + push * .1) * Math.exp(through * Math.log(3.1));
    const r = plate('compartment', k, [.5, lerp(.43, .3, through)], undefined, [par[0] * 12, par[1] * 8]);
    const [x0, y0] = pt(r, .2625, .1986), [x1, y1] = pt(r, .737, .6625);
    winRect.splice(0, 4, x0, y0, x1, y1);
    const ww = x1 - x0, wh = y1 - y0;
    const toBorder = range(s, 9.2, 9.9);
    const night = range(s, 6.3, 8.2);
    const dark = 1 - lampK;
    // through the window: the frontier, once the train has stopped
    if (toBorder > 0) {
      const rb = plate('border', 1.06, [.45, .5], undefined, [-par[0] * 20, -par[1] * 10]);
      st.sprite('border', { ...rb, tint: [.9, .92, 1] });
    }
    const outA = 1 - toBorder;
    if (outA > 0) {
      const far = st.tex.far, fh = wh * 1.25, fw = fh * far.w / far.h;
      const rw = ww * 1.1, u0 = farX - par[0] * .02;
      const farTint = mix(mix([1.02, .78, .7], [.72, .82, 1], night), [1.1, 1.12, 1.25], dark);
      const dim = lerp(.62, 1.15, dark);
      st.sprite('far', { x: (x0 + x1) / 2, y: y0 + fh * .44, w: rw, h: fh, uv: [u0, 0, u0 + rw / fw, 1], tint: farTint.map((v) => v * dim), alpha: outA });
      const mid = st.tex.mid, mh = wh * .9, mw = mh * mid.w / mid.h;
      const m0 = midX - par[0] * .05;
      st.sprite('mid', { x: (x0 + x1) / 2, y: y1 - mh * .42, w: rw, h: mh, uv: [m0, 0, m0 + rw / mw, 1], tint: mix([.5, .5, .58], [.85, .85, .95], dark), alpha: outA });
      st.pass('poles', { uWin: [x0, y0, x1, y1], uX: polesX - par[0] * .3, uAlpha: outA * .95, uCol: [.03, .035, .06] });
      // the lamp, seen in the glass
      st.pass('rays', { uC: [lerp(x0, x1, .5), lerp(y0, y1, .62)], uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: wh * .16, uGlow: .16 * lampK * outA, uCore: 0, uT: t, uSolid: 0, uCol: [1, .8, .5], uCol2: [0, 0, 0] });
    }
    const roomTint = mix([1, 1, 1], [.26, .31, .5], dark);
    st.sprite('compartment', { ...r, tint: roomTint, alpha: 1 - range(s, 9.85, 10.15) });
    const [lx, ly] = pt(r, .5, .585);
    lampAt = { x: lx, y: ly, r: Math.max(46, r.h * .08) };
    const flick = .94 + .06 * Math.sin(t * 13) * Math.sin(t * 7.3);
    st.pass('rays', { uC: [lx, ly], uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: r.h * .2, uGlow: .32 * lampK * flick * (1 - range(s, 9.6, 10.2)), uCore: 0, uT: t, uSolid: 0, uCol: [1, .72, .4], uCol2: [0, 0, 0] });
    st.pass('rays', { uC: [(x0 + x1) / 2, (y0 + y1) / 2], uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: wh * .7, uGlow: .12 * dark * outA, uCore: 0, uT: t, uSolid: 0, uCol: [.35, .45, .7], uCol2: [0, 0, 0] });
    // the steam of the departure clears off the scene
    const clear = 1 - range(s, 6.05, 6.75);
    if (clear > 0) st.soft('steam', { uT: t * 1.6, uSrc: [W / 2, H, W, H], uSrc2: [0, 0, 0, 0], uDen: 0, uFlood: clear * 1.3, uScale: H * .22, uRise: .12, uLit: [.97, .95, .91], uShade: [.62, .66, .74], uAlpha: 1 });
    zoom = Math.max(zoom, through * .04); zc = [.5, .45];
  }

  // —— D. The frontier (9.9 – 13.6). Snow under the lamp, a passport to stamp.
  if (s > 9.85 && s < 13.75) {
    const r = plate('border', 1.06 + .05 * range(s, 10, 13.4), [.45, .5], undefined, [-par[0] * 20, -par[1] * 10]);
    if (s > 10.5) st.sprite('border', { ...r, tint: [.9, .92, 1] });
    const flick = .9 + .1 * Math.sin(t * 9) * Math.sin(t * 5.1 + 1);
    const [lx, ly] = pt(r, .39, .3), [ax, ay] = pt(r, .371, .729);
    st.pass('rays', { uC: [lx, ly], uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: H * .2, uGlow: .22, uCore: 0, uT: t, uSolid: 0, uCol: [1, .78, .48], uCol2: [0, 0, 0] });
    st.pass('rays', { uC: [ax, ay], uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: H * .07, uGlow: .45 * flick, uCore: 0, uT: t, uSolid: 0, uCol: [1, .7, .38], uCol2: [0, 0, 0] });
    st.pass('snow', { uT: t, uAlpha: range(s, 9.6, 10.3) * (1 - range(s, 13.3, 13.7)) * .9, uWind: .15 + par[0] * .3 });
    // keep the passport readable over the picture
    st.pass('veil', { uE: [W / 2, H * .55, W * .5, H * .45], uCol: [.02, .03, .07], uAlpha: .55 * bell(s, 10.5, 11.0, 12.9, 13.3) });
  }

  // —— E. The tunnel (13.25 – 15.1), and out into the dawn on the viaduct.
  const vr = plate('viaduct', 1.0 + .2 * (1 - eo(range(s, 14.95, 16.5))), [.494, .333]);
  const sun = pt(vr, .494, .333);
  if (s > 13.2 && s < 15.15) {
    const a = range(s, 13.25, 13.45);
    const crest = [W / 2, H * .47];
    const c = [lerp(crest[0], sun[0], io(range(s, 13.4, 14.8))) - par[0] * 30, lerp(crest[1], sun[1], io(range(s, 13.4, 14.8))) - par[1] * 20];
    st.pass('tunnel', { uC: c, uZ: tz, uExit: ei(range(s, 14.1, 15.0)), uT: t, uAlpha: a });
    zoom = Math.max(zoom, .035 * a); zc = [c[0] / W, c[1] / H];
    flash = [1, .9, .74, ei(range(s, 14.75, 15.0)) * (1 - range(s, 15.0, 15.4))];
  }
  if (s > 14.95 && s < deal(1) + .9) {
    st.sprite('viaduct', { ...vr, x: vr.x - par[0] * 14, y: vr.y - par[1] * 8 });
    st.pass('rays', { uC: sun, uN: 16, uRot: t * .025, uRayAmt: .07, uRayFall: .9, uGlowR: H * .22, uGlow: .35, uCore: 0, uT: t, uSolid: 0, uCol: [1, .82, .55], uCol2: [1, .78, .55] });
    // the train along the deck, car by car, so it follows the curve
    const tr = st.tex.train, th = vr.h * .042, twh = th * tr.w / tr.h;
    const head = lerp(1.25, -.55, range(s, 15.05, 17.6)) + Math.sin(t * .2) * .003;   // as a fraction of the picture width
    const cars = [[0, .335], [.335, .5], [.5, .66], [.66, .82], [.82, 1]];
    for (const [a0, a1] of cars) {
      const um = head + ((a0 + a1) / 2) * twh / vr.w;
      if (um < -.2 || um > 1.2) continue;
      const v = .394 - .293 * (um - .5) ** 2, slope = -2 * .293 * (um - .5) * vr.h / vr.w;
      const [cx, cy] = pt(vr, um, v);
      st.sprite('train', { x: cx - par[0] * 14, y: cy - th * .5 - par[1] * 8, w: (a1 - a0) * twh + 1, h: th, uv: [a0, 0, a1, 1], rot: Math.atan(slope), tint: [1, .9, .85] });
    }
    st.pass('mist', { uT: t, uAlpha: .7, uY: H * .58, uH: H * .34, uCol: [1, .9, .84] });
  }

  // —— F. Postcards (17 – 20.6): each one lands, and the world opens out of it.
  for (let i = 0; i < cards.length; i++) {
    const u = io(range(s, deal(i) + .38, deal(i) + .88));
    if (u <= 0 || s > deal(i + 2) + .9 || s > 21.0) continue;
    const c = cardRest(i);
    const clip = [lerp(c.cx - c.cw / 2 + 6, 0, u), lerp(c.cy - c.ch / 2 + 6, 0, u), lerp(c.cx + c.cw / 2 - 6, W, u), lerp(c.cy + c.ch / 2 - 6, H, u)];
    const r = plate(postcards[i].img, 1.1 - .08 * u, [.5, .5], undefined, [-par[0] * 16, -par[1] * 10]);
    st.sprite(postcards[i].img, { ...r, clip, round: lerp(10, 0, u) });
  }

  // —— G. The sea (20.4 –). The blind comes down on the last postcard and goes up on the shore.
  if (s > 20.75 && s < 23.7) {
    const pan = io(range(s, 22.75, 23.55));
    const r0 = plate('arrival', 1.1 - .1 * eo(range(s, 20.8, 23)), [.3, .62], undefined, [-par[0] * 16, -par[1] * 8]);
    const r = { ...r0, x: r0.x - pan * W * .75 };
    st.sprite('arrival', { ...r, water: [0, .752, .335, .82], glint: 1 }, t);
    const [sx, sy] = pt(r, .082, .708);
    st.pass('rays', { uC: [sx, sy], uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: H * .14, uGlow: .3, uCore: 0, uT: t, uSolid: 0, uCol: [1, .78, .5], uCol2: [0, 0, 0] });
  }
  // —— I. The quay (22.8 –). A whip pan along the front to the harbour, where a liner is waiting. Throw streamers;
  //    scrolling, the ship pulls away, the streamers snap, and it sails into the sun.
  if (s > 22.8 && Q) {
    const q = Q, pan = q.pan;
    st.sprite('harbour', { ...q.harbour, water: [0, .625, 1, .9], glint: .8, alpha: range(pan, .15, .7) }, t);
    st.pass('rays', { uC: q.sun, uN: 0, uRot: 0, uRayAmt: 0, uRayFall: 1, uGlowR: H * .16, uGlow: .35 + q.d * .25, uCore: 0, uT: t, uSolid: 0, uCol: [1, .72, .45], uCol2: [0, 0, 0] });
    // the ship's reflection, then the ship
    const sh = q.ship;
    st.sprite('liner', { x: sh.x, y: q.water + sh.h * .3, w: sh.w, h: sh.h * .6, uv: [0, .985, 1, .3], tint: [.45, .38, .42], alpha: .45 * range(pan, .4, 1), water: [0, 0, 1, 1] }, t);
    st.sprite('liner', { ...sh, tint: mix([1, 1, 1], [.75, .62, .6], q.d) });
    // the crowd on the quay, waving
    st.sprite('crowd', { ...q.crowd, y: q.crowd.y + Math.sin(t * 1.9) * 2.5 });
    const [vb, vn] = quay.build(H / 900, q.scale, 1);
    st.ribbons(vb, vn);
    // the farewell, set over the sea as the ship reaches the sun
    if (s > 27.0 && farewell.length) {
      const Wt = small ? W * .9 : Math.min(W * .78, H * 1.9);
      const total = farewell.reduce((a, l) => a + l.adv, 0) * 1.12;
      const sc = Wt / total;
      let x = W / 2 - Wt / 2;
      farewell.forEach((l, i) => {
        const adv = l.adv * 1.12 * sc, cx = x + adv / 2; x += adv;
        const e = eo(range(s, 27.05 + i * .05, 27.55 + i * .05));
        st.sprite('farewell', { x: cx - par[0] * 10, y: H * .26 + (1 - e) * H * .14 - par[1] * 6, w: l.w * sc, h: l.h * sc, uv: l.uv, alpha: e });
      });
    }
    smear = Math.sin(Math.PI * pan) * (small ? .03 : .06);
  }

  if (s > 20.3 && s < 21.4) {
    const down = eo(range(s, 20.25, 20.7)), up = io(range(s, 20.85, 21.35));
    st.pass('blind', { uY: (down - up) * (H + 30), uCol: [.9, .84, .7], uCol2: [.74, .66, .52], uT: t });
  }

  st.end({ uT: t, uZoom: still ? 0 : zoom, uZC: [zc[0], 1 - zc[1]], uSmear: still ? 0 : smear, uGrain: 1, uFlash: flash, uTaps: small ? 6 : 12 });
  void vel;
}

/** Everything that is not the canvas. */
function layout(dt: number) {
  const s = S;
  document.documentElement.style.setProperty('--s', s.toFixed(4));
  // hero words and the ticket
  const pT = pressAt < 0 ? 0 : T - pressAt;
  const heroA = (1 - range(s, .05, .55)) * (skipPress ? 1 : eo(clamp((pT - 1.1) * 1.6)));
  $('.hero').style.opacity = String(heroA);
  // the proof sheet: marks in the margins, the registration targets split exactly as the inks do
  const proofA = 1 - range(s, .02, .3);
  proof.style.opacity = String(proofA);
  proof.style.visibility = proofA > 0 ? 'visible' : 'hidden';
  if (proofA > 0) {
    const ib = insetBox();
    proof.style.setProperty('--x0', `${ib[0]}px`); proof.style.setProperty('--y0', `${ib[1]}px`);
    proof.style.setProperty('--x1', `${W - ib[2]}px`); proof.style.setProperty('--y1', `${H - ib[3]}px`);
    const P = plates3, o = [P.navy, P.gold, P.crim];
    targets.forEach((g, i) => { const p = o[i % 3]; g.style.transform = `translate(${(p.x * .6).toFixed(2)}px, ${(p.y * .6).toFixed(2)}px)`; g.style.opacity = String(inkAmt[i % 3]); });
  }
  document.body.classList.toggle('paper', s < .3);
  $('.hero').style.transform = `translateY(${-s * 60}px)`;
  const tOut = eo(range(s, .08, .8));
  if (s < 2) {
    const come = skipPress ? 1 : eo(clamp((pT - 1.3) * 1.5));
    ticketEl.style.removeProperty('width');
    ticketEl.style.transform = `translate(${-pm.x * 14 + (1 - come) * W * .3}px, ${tOut * H * .7 - pm.y * 10}px) rotate(${-6 + tOut * 24 + (1 - come) * 14}deg)`;
    ticketEl.style.opacity = String(come * (1 - range(s, .5, .8)));
    ticketEl.classList.remove('home', 'flying');
  } else ticketEl.style.opacity = '0';
  ticketEl.style.visibility = ticketEl.style.opacity === '0' ? 'hidden' : 'visible';

  // the engine
  const gA = bell(s, 2.9, 3.25, 4.75, 5.05) * (blown ? 0 : 1);
  gauge.style.opacity = String(gA); holdBtn.style.opacity = String(gA);
  gauge.style.visibility = holdBtn.style.visibility = gA > 0 ? 'visible' : 'hidden';
  needle.style.transform = `rotate(${-120 + 240 * pressure + Math.sin(T * 40) * pressure * 3}deg)`;
  holdBtn.classList.toggle('on', holding);

  // the passport: up from below, stamped, shut, and into its crest
  const up = eo(range(s, 10.45, 11.0)), shut = io(range(s, 12.8, 13.2)), dive = ei(range(s, 13.2, 13.6));
  const ppA = up * (1 - range(s, 13.4, 13.6));
  pp.style.opacity = String(ppA);
  pp.style.visibility = ppA > 0 ? 'visible' : 'hidden';
  pp.style.setProperty('--shut', String(shut));
  pp.style.transform = `translate(${-pm.x * 8 - shut * (small ? 0 : 0)}px, ${(1 - up) * H}px) scale(${1 + dive * 9})`;
  ppBook.style.setProperty('--shut', String(shut));
  const fin = range(s, 27.75, 28.1);
  finale.style.opacity = String(fin); finale.style.visibility = fin > 0 ? 'visible' : 'hidden';
  finale.style.transform = `translateY(${(1 - fin) * 18}px)`;
  const want = Math.floor(range(s, 11.55, 12.75) * 3.01);
  while (stamped < want && stamped < 3) { const a = autoSpots[stamped]; stampAt(a[0], a[1], a[2], false); }

  // postcards
  cards.forEach((el, i) => {
    const c = cardRest(i);
    const a = eo(range(s, deal(i), deal(i) + .4));
    const gone = io(range(s, 19.95 + i * .05, 20.3 + i * .05));
    const x = lerp(W * 1.15, c.cx, a) - gone * W * 1.2 - pm.x * 10 * (i + 1) / 4;
    const y = lerp(H * 1.35, c.cy, a) + gone * H * .1 - pm.y * 8;
    const rot = lerp(28, c.rot, a) - gone * 18;
    const vis = a > 0 && gone < 1;
    el.style.visibility = vis ? 'visible' : 'hidden';
    el.style.width = `${c.cw}px`; el.style.height = `${c.ch}px`;
    el.style.transform = `translate(${x - c.cw / 2}px, ${y - c.ch / 2}px) rotate(${rot}deg)`;
    el.style.zIndex = String(10 + i);
  });

  // tags swing in on their strings
  for (const g of tags) {
    const on = s > g.a && s < g.b;
    if (on && g.seen < 0) g.seen = T;
    if (!on) g.seen = -1;
    const age = g.seen < 0 ? 0 : T - g.seen;
    const swing = on ? Math.exp(-age * 2.2) * Math.cos(age * 7.5) * 16 : 0;
    g.el.classList.toggle('on', on);
    g.el.style.setProperty('--swing', `${swing.toFixed(2)}deg`);
  }


  // route
  let cur = 0; stops.forEach((p, i) => { if (s >= p.s - .3) cur = i; });
  routeBtns.forEach((b, i) => { b.classList.toggle('here', i === cur); b.classList.toggle('past', i < cur); });
  const segs = stops.length - 1;
  let f = cur; if (cur < segs) f += clamp((s - stops[cur].s) / (stops[cur + 1].s - stops[cur].s));
  trainDot.style.setProperty('--f', (f / segs).toFixed(4));
  document.body.classList.toggle('dark-bar', (s > 2.6 && s < 15.1));

  // the hand
  const want2 = intent();
  if (want2) badgeText.textContent = want2;
  badgeOn = lerp(badgeOn, want2 ? 1 : 0, 1 - Math.exp(-dt * 14));
  badgePos = { x: lerp(badgePos.x, ptr.x, 1 - Math.exp(-dt * 18)), y: lerp(badgePos.y, ptr.y, 1 - Math.exp(-dt * 18)) };
  const off = inEngine() ? 0 : 34;
  badge.style.transform = `translate(${badgePos.x + off}px, ${badgePos.y + off}px) scale(${.6 + badgeOn * .4})`;
  badge.style.opacity = String(badgeOn);
  badge.classList.toggle('wide', want2.length > 6);
  badgeRing.style.strokeDashoffset = String(289 * (1 - (inEngine() ? pressure : 0)));
  document.body.classList.toggle('acting', !!want2);
}

function tick(dt: number) {
  T += dt;
  const y = lenis ? lenis.animatedScroll : scrollY;
  prevS = S; S = clamp(y / unit, 0, LEN + .99);
  const ds = S - prevS;
  pm.x = lerp(pm.x, ptr.nx, 1 - Math.exp(-dt * 3.5)); pm.y = lerp(pm.y, ptr.ny, 1 - Math.exp(-dt * 3.5));

  // the engine's pressure
  if (inEngine() && holding) pressure = Math.min(1, pressure + dt * .42);
  else if (!blown) pressure = Math.max(0, pressure - dt * .35);
  else pressure = Math.max(0, pressure - dt * .6);
  if (pressure >= 1 && !blown) blow();
  if (S < 2.4 && blown && T - blownAt > 4) { blown = false; }
  blast = Math.max(0, blast - dt * .45);
  if (!blown && S > 5.25 && S < 6) { blown = true; blownAt = T; sound.play('whistle', .8); }

  // the train's speed and everything it moves
  const target = S < 5.3 ? 0 : S < 9.1 ? 1 : S < 9.9 ? 1 - (S - 9.1) / .8 : S > 13.2 && S < 20.5 ? 1 : 0;
  speed = lerp(speed, target, 1 - Math.exp(-dt * 1.2));
  farX += dt * speed * .006 + ds * .03; midX += dt * speed * .045 + ds * .08; polesX += dt * speed * 1.4 + ds * 2;
  tz += dt * (.9 + speed * 1.2) + Math.max(0, ds) * 9;
  lampK = lerp(lampK, lampOn ? 1 : 0, 1 - Math.exp(-dt * 6));

  // the quay: streamers thrown when we arrive, physics, the horn, confetti at the end
  if (loaded.done && S > 22.8) {
    Q = quayPose(S, still ? [0, 0] : [pm.x, pm.y]);
    if (!seeded && S > 23.45) { seeded = true; for (let i = 0; i < (small ? 14 : 26); i++) setTimeout(() => { if (Q && S < 25.6) throwAt(Math.random() * W); }, 90 * i); }
    if (S > 23.5 && hornAt < 0) { hornAt = T; sound.play('horn', .9); }
    if (S > 25.7 && hornAt > 0) { hornAt = 0; sound.play('horn', 1, .92); }
    const drift = ds > 0 && S > 25.6 && S < 27.8 ? clamp(ds / Math.max(dt, 1e-3)) : 0;
    quay.step(dt, place, H / 900, Q.scale, Q.water, drift);
    if (S > 26.9) quay.rain(W, Math.random() < dt * (small ? 18 : 36) ? 1 : 0, H / 900);
  } else if (S < 22.5 && seeded) { quay.clear(); seeded = false; hornAt = -1; }

  // the press: one roller prints the sheet, then the plates follow the hand (and the scroll) out of register and back
  if (loaded.done && pressAt < 0) pressAt = T;
  const pT = T - pressAt;
  if (skipPress) inkAmt.fill(1);
  else {
    // the plates start a touch out of register and drift in, without bouncing
    if (!pressed && pressAt >= 0) { pressed = true; Object.assign(plates3.gold, { x: -16, y: 8, vx: 0, vy: 0 }); Object.assign(plates3.crim, { x: 14, y: -10, vx: 0, vy: 0 }); Object.assign(plates3.navy, { x: -4, y: -5, vx: 0, vy: 0 }); }
  }
  if (dt > 0) {
    const vx = ptr.in ? (ptr.x - pv.lx) / dt : 0, vy = ptr.in ? (ptr.y - pv.ly) / dt : 0;
    pv.lx = ptr.x; pv.ly = ptr.y;
    pv.x = lerp(pv.x, clamp(vx, -4000, 4000), 1 - Math.exp(-dt * 14)); pv.y = lerp(pv.y, clamp(vy, -4000, 4000), 1 - Math.exp(-dt * 14));
  }
  const live = S < 2.7 && !still ? 1 : 0;
  const sv = clamp(ds / Math.max(dt, 1e-3), -3, 3) * H * live;
  const rot = (x: number, y: number, a: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const cap = (v: number[], m: number) => { const l = Math.hypot(v[0], v[1]); return l > m ? [v[0] * m / l, v[1] * m / l] : v; };
  const g = cap(rot(pv.x * .016 * live, pv.y * .016 * live + sv * .014, .45), 18);
  const c = cap(rot(pv.x * -.013 * live, pv.y * -.013 * live - sv * .011, -.6), 15);
  const n = cap([pv.x * .003 * live, pv.y * .003 * live + sv * .003], 5);
  const settling = !skipPress && pT < 1.9;           // critically damped while the sheet is printing, lively afterwards
  plates3.gold.step(g[0], g[1], dt, settling ? 9 : 150, settling ? 6 : 11); plates3.crim.step(c[0], c[1], dt, settling ? 9 : 150, settling ? 6 : 11); plates3.navy.step(n[0], n[1], dt, settling ? 9 : 170, settling ? 6 : 13);

  sound.follow(S, pressure + blast, speed);
  if (loaded.done) draw(dt);
  layout(dt);
}

// ———————————————————————————————————————————— size
function resize() {
  W = innerWidth; H = innerHeight;
  if (Math.abs(innerHeight - unit) > 120 || !touch) unit = innerHeight;
  setTrack();
  st.resize();
}
addEventListener('resize', resize);

// ———————————————————————————————————————————— start
const plates: [string, boolean][] = [['hall', false], ['traveller', false], ['loco', false], ['compartment', false], ['far', true], ['mid', true], ['border', false], ['viaduct', false], ['train', false], ['vines', false], ['lake', false], ['town', false], ['cliffs', false], ['arrival', false], ['harbour', false], ['liner', false], ['crowd', false]];
const bar = $('.loader-rail i');
let got = 0;
async function boot() {
  const fonts = Promise.all(['400 40px Federo', '700 40px "Big Shoulders Display Variable"', '400 40px "La Belle Aurore"', '400 16px "Jost Variable"'].map((f) => document.fonts.load(f)));
  await Promise.all([fonts, ...plates.map(([n, rep]) => st.load(n, img(n), rep).then(() => { got++; bar.style.transform = `scaleX(${got / plates.length})`; }))]);
  letters = setTitle(); farewell = setTitle('BON VOYAGE', 'farewell');
  // draw every act once behind the loader, so no shader or texture is first used mid-journey
  loaded.done = true;
  const keep = S;
  for (const v of [0.3, 1.8, 3.6, 5.6, 6.3, 8, 10.2, 11.5, 13.5, 14.6, 15.8, 17.6, 18.6, 19.5, 20.5, 21.2, 22.5, 23.1, 24.5, 27.5]) { S = v; Q = quayPose(v, [0, 0]); draw(1 / 60); }
  Q = null;
  S = keep;
  tick(0); draw(0);
  requestAnimationFrame(() => { document.documentElement.classList.add('ready'); });
}
addEventListener('pagehide', () => { try { sessionStorage.setItem('passage-s', S.toFixed(3)); } catch { /* storage may be blocked */ } });
if (resumeAt > 0) requestAnimationFrame(() => scrollTo(resumeAt, 0)); else window.scrollTo(0, 0);

let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, .05); last = now;
  lenis?.raf(now);
  tick(dt);
}
if (!manual) requestAnimationFrame(frame);
boot().catch((e) => { console.error(e); document.documentElement.classList.add('ready'); });

if (query.has('debug') || manual) Object.assign(window, {
  passage: {
    st, sound, get s() { return S; },
    press: () => { pressed = false; pressAt = T; },
    get plates() { return [plates3.navy, plates3.gold, plates3.crim].map((p) => Math.hypot(p.x, p.y).toFixed(1)).join(" "); },
    wiggle: (dx: number, dy: number) => { plates3.gold.vx += dx * 30; plates3.gold.vy += dy * 30; plates3.crim.vx -= dx * 24; plates3.crim.vy -= dy * 18; plates3.navy.vx += dx * 6; },
    jump: (s: number) => { window.scrollTo(0, s * unit); lenis?.scrollTo(s * unit, { immediate: true, force: true }); },
    step: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { lenis?.raf(performance.now()); tick(dt); } },
    set: (k: string, v: number | boolean) => { ({ pressure: () => { pressure = +v; }, lamp: () => { lampOn = !!v; lampK = v ? 1 : 0; } } as Record<string, () => void>)[k]?.(); },
  },
});
