import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { Crew } from './crew';
import { AMBER, BONE, FLAME, INK, castes, scenes } from './scenes';
import { Run } from './run';
import { Stage } from './stage';
import { Trails, type Box } from './trails';

const $ = <T extends Element>(q: string) => document.querySelector<T>(q)!;
const $$ = <T extends Element>(q: string) => [...document.querySelectorAll<T>(q)];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const secs = scenes.map((s) => $<HTMLElement>(`#${s.id}`));
const idx = (id: string) => scenes.findIndex((s) => s.id === id);
const lens = secs.map((s) => Number(s.dataset.len ?? 0));

// ---------- castes ----------
const info: Record<string, { title: string; wild: string; here: string; does: string; may: string }> = {
  scout: { title: 'Scout', wild: 'A desert scout walks out alone, counts its own steps, and goes home in a straight line.', here: 'Reads the brief, looks widely, and comes back with a short list of routes worth taking.', does: 'Search, browse, rank', may: 'Read. Never write.' },
  cutter: { title: 'Cutter', wild: 'Leafcutters take a tree home in pieces. Each piece is the size one ant can manage.', here: 'Breaks a large job into parts small enough for one agent to finish and another to check.', does: 'Split, size, put in order', may: 'Edit the board only.' },
  carrier: { title: 'Carrier', wild: 'Harvesters haul seeds heavier than themselves, all day, along a road they keep clear.', here: 'Does the fetching and lifting: exports, forms, files, tables, messages.', does: 'Fetch, fill, move, send', may: 'Use the tools you opened.' },
  builder: { title: 'Builder', wild: 'Weavers line up, pull two leaves together with their jaws, and glue the seam with silk.', here: 'Joins the parts into one finished thing: a report, a sheet, a deck, a pull request.', does: 'Write, assemble, format', may: 'Work on drafts.' },
  soldier: { title: 'Soldier', wild: 'Majors stand in the doorway and check everyone who comes in, by smell.', here: 'Tries to break the result. Reopens every source, reruns every number, returns what fails.', does: 'Verify, rerun, refuse', may: 'Send any work back.' },
  nurse: { title: 'Nurse', wild: 'Nurses move the young from room to room all day, following warmth and damp.', here: 'Looks after what the colony knows. Keeps good trails, clears stale ones, wakes stuck agents.', does: 'Remember, prune, revive', may: 'Edit memory.' },
};
const pick = $('.pick');
pick.innerHTML = castes.map((c) => `<li><button type="button">${info[c].title}</button></li>`).join('');
const picks = [...pick.querySelectorAll('button')];
let caste = -1;
function showCaste(i: number) {
  if (i === caste) return;
  caste = i; const c = info[castes[i]], card = $<HTMLElement>('.card');
  card.querySelector('h3')!.textContent = c.title; card.querySelector('.wild')!.textContent = c.wild; card.querySelector('.here')!.textContent = c.here;
  card.querySelector('.does')!.textContent = c.does; card.querySelector('.may')!.textContent = c.may;
  picks.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
  card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
}
showCaste(0);
const goTo = (y: number) => scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
picks.forEach((b, i) => b.addEventListener('click', () => {
  const s = secs[idx('castes')]; goTo(s.offsetTop + (s.offsetHeight - innerHeight) * ((i + 0.5) / 6));
}));

// ---------- anchors land where a section has settled ----------
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => {
  const i = idx(a.hash.slice(1)); if (i < 0) return;
  e.preventDefault(); goTo(i ? secs[i].offsetTop + 2 : 0); history.replaceState(null, '', a.hash);
  if (a.hash === '#start') setTimeout(() => $<HTMLInputElement>('#job').focus({ preventScroll: true }), calm ? 0 : 1200);
});

// ---------- the picture ----------
let stage: Stage;
try { stage = new Stage($<HTMLCanvasElement>('#stage')); } catch (e) { console.warn(e); document.documentElement.classList.add('plain'); throw e; }
const crew = new Crew($<HTMLCanvasElement>('#crew'));
const trails = new Trails($<HTMLCanvasElement>('.ants'));
const run = new Run($<HTMLElement>('.desk'));
const params = new URLSearchParams(location.search);
if (params.has('debug')) Object.assign(window, { stage, trails, run, crew });

const T = idx('trails'), C = idx('castes'), B = idx('bridge'), N = idx('nest'), Q = idx('quorum'), P = idx('plans');

function wallBoxes(): Box[] {
  const pin = $<HTMLElement>('#trails .pin').getBoundingClientRect();
  return $$<HTMLElement>('#trails [data-wall]').map((e) => { const r = e.getBoundingClientRect(); return { x: r.left - pin.left, y: r.top - pin.top, w: r.width, h: r.height }; }).concat([{ x: 0, y: -10, w: innerWidth, h: 50 }])
    // the reading side is kept clear
    .concat(innerWidth < 820 ? [{ x: 0, y: 0, w: innerWidth, h: $<HTMLElement>('#trails .words').offsetHeight + 60 }] : [{ x: -20, y: 0, w: $<HTMLElement>('#trails .steps').getBoundingClientRect().right + 30, h: innerHeight + 20 }]);
}
let W = 0;
function size() {
  secs.forEach((s, i) => { if (lens[i]) s.style.height = `${lens[i] * 100}lvh`; });
  stage.resize();
  document.documentElement.style.setProperty('--u', `${stage.u}px`);
  crew.resize(stage.u);
  if (innerWidth !== W) { W = innerWidth; trails.resize(innerWidth, $<HTMLElement>('#trails .pin').clientHeight, stage.u, wallBoxes()); warm(); }
}
/** Walk the colony ahead so that nobody meets a blank floor. */
function warm() { const p = trails.phase; trails.phase = 0; for (let i = 0; i < 240; i++) { trails.step(); trails.stroll(1); } trails.carried = 0; trails.phase = p; }

// ---------- quorum ----------
const votes = $('.votes');
votes.innerHTML = '<i></i>'.repeat(10) + '<b>0/10</b>';
const ticks = [...votes.querySelectorAll('i')], count = votes.querySelector('b')!;
const order = [0, 5, 2, 8, 4, 9, 1, 6, 3, 7];
const says: Record<string, string> = {
  4: 'Fast and cheap. For first drafts, rough research and anything you plan to read closely yourself.',
  7: 'The default. Seven of ten agents, starting from different places, have to land on the same answer.',
  10: 'All ten, or it comes back to you with the disagreement written out. For money, law and production.',
};
let need = 7, voted = 0, voteAt = 0;
function setQ(n: number) {
  need = n; voted = 0; voteAt = performance.now();
  $$('.set button').forEach((b) => b.setAttribute('aria-checked', String(+(b as HTMLElement).dataset.q! === n)));
  $('.says').textContent = says[n];
}
$$<HTMLElement>('.set button').forEach((b, i, all) => {
  b.addEventListener('click', () => setQ(+b.dataset.q!));
  b.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = all[(i + d + 3) % 3]; n.focus(); n.click(); } });
});
setQ(7);
function vote(now: number) {
  const seen = stage.a === Q || stage.b === Q; if (!seen) return;
  if (calm) voted = need; else if (now - voteAt > (voted >= need ? 4200 : 330 + (voted * 137) % 280)) { voteAt = now; voted = voted >= need ? 0 : voted + 1; }
  ticks.forEach((t, k) => {
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2, [x, y] = stage.place(Q, 0.493 + Math.cos(a) * 0.335, 0.493 + Math.sin(a) * 0.335);
    t.style.transform = `translate(${Math.round(x)}px,${Math.round(y - offs(Q))}px)`; t.classList.toggle('on', order.indexOf(k) < voted);
  });
  const [x, y] = stage.place(Q, 0.493, 0.493);
  count.style.left = `${Math.round(x)}px`; count.style.top = `${Math.round(y - offs(Q))}px`;
  count.textContent = `${voted}/10`; count.classList.toggle('yes', voted >= need);
}
/** where a section's pinned frame is on screen */
const pins = secs.map((s) => s.querySelector<HTMLElement>('.pin, .desk')!);
const offs = (i: number) => pins[i].getBoundingClientRect().top;

// ---------- bubble ----------
const lines = ['Found it. Three sources, one trail.', 'Carrying the last piece now.', 'Seven of ten agree. Shipping.', 'Dead end. Let it fade.'];
const bubble = $<HTMLElement>('.bubble'), said = bubble.querySelector('span')!;
let line = 0, typed = 0, typeAt = 0, talk = false;
function speak(now: number) {
  if (!talk) return;
  const small = innerWidth < 820 || innerWidth / innerHeight < 0.9;
  const [x, y] = small ? [innerWidth - bubble.offsetWidth - 18, stage.place(0, 0.5, 0)[1] + 4] : stage.place(0, 0.735, 0.0);
  const bx = Math.min(x, innerWidth - bubble.offsetWidth - 20), by = Math.max(y - 26, 60);
  bubble.style.transform = `translate(${Math.round(bx)}px,${Math.round(by - offs(0))}px)`;
  bubble.style.visibility = 'visible';
  if (calm) { said.textContent = lines[0]; return; }
  if (now < typeAt) return;
  const s = lines[line];
  if (typed < s.length) { said.textContent = s.slice(0, ++typed); typeAt = now + 34; if (typed === s.length) typeAt = now + 3800; } else { line = (line + 1) % lines.length; typed = 0; said.textContent = ''; typeAt = now + 300; }
}

// ---------- scroll ----------
let lastY = scrollY, vel = 0, ready = false, t0 = 0, lastStep = 0, simT = 0;
const steps = $$<HTMLElement>('.steps li'), rooms = $$<HTMLElement>('.rooms li'), banks = $$<HTMLElement>('.bank');
const navs = $$<HTMLAnchorElement>('.bar nav a'), builds = $$<HTMLElement>('[data-build]');
let nestTop = 0;
const nestWords = $<HTMLElement>('#nest .words');
const tally = $('.tally b');
function layout() {
  const h = innerHeight, y = scrollY;
  const tops = secs.map((s) => s.offsetTop - y);
  let a = 0; tops.forEach((t, i) => { if (t <= 0) a = i; });
  const b = Math.min(a + 1, secs.length - 1);
  stage.a = a; stage.b = b; stage.bound = b === a ? 1e5 : tops[b];
  secs.forEach((s, i) => {
    const len = s.offsetHeight - h;
    stage.prog[i] = len > 8 ? clamp(-tops[i] / len) : 0;
    // a picture moves a little slower than its words, on the way in and on the way out
    const inn = Math.max(0, tops[i]), out = Math.min(0, tops[i] + s.offsetHeight - h);
    const tied = i === B || i === P; // these stand on or under their words
    if (i === P || (i === Q && innerWidth < 820)) { stage.shift[i] = tops[i]; return; } // not pinned: scroll with the page
    stage.shift[i] = inn * (tied ? 1 : 0.35) + out * (tied ? 1 : 0.6);
  });
  { const p = stage.prog[N]; stage.prog[N] = 0; const l = stage.lean.y; stage.lean.y = 0; nestTop = stage.rect(N)[1] - stage.shift[N]; stage.lean.y = l; stage.prog[N] = p; }
  for (const i of [a, b, b + 1]) for (const n of scenes[i]?.img ?? []) void stage.load(n);
  navs.forEach((n) => n.setAttribute('aria-current', String(n.hash === `#${scenes[tops[b] < h * 0.5 ? b : a].id}`)));
  // trails
  const p = stage.prog[T], ph = Math.min(3, Math.floor(p * 4.0001));
  steps.forEach((s, i) => s.classList.toggle('on', i === ph));
  trails.setPhase(ph);
  // castes
  const c = Math.min(5, Math.floor(stage.prog[C] * 6.0001)); showCaste(c); stage.pic[C] = c;
  // bridge: grown by the time it is half read
  const q = stage.prog[B], into = clamp(1 - tops[B] / h);
  stage.gap = calm ? 0 : Math.max(0, 1 - clamp((into - 0.5) * 0.5) - clamp(q * 1.5) * 1.0);
  if (a === B || b === B) banks.forEach((e, i) => { const [x, yy] = stage.place(B, i ? 0.985 : 0.015, i ? 0.53 : 0.53); e.style.transform = `translate(${Math.round(clamp(i ? x - e.offsetWidth : x, 14, innerWidth - e.offsetWidth - 14))}px,${Math.round(yy - offs(B))}px)`; });
  // nest
  if (a === N || b === N) {
    nestWords.style.transform = `translateY(${Math.round(stage.rect(N)[1] - stage.shift[N] - nestTop)}px)`; // they belong to the ground and go up with it
    const off = offs(N), small = innerWidth < 820;
    for (const li of rooms) {
      const [x, yy] = stage.place(N, +li.dataset.x!, +(small ? li.dataset.m! : li.dataset.at!)), l = li.dataset.side === 'l';
      const X = small ? (l ? 14 : innerWidth - li.offsetWidth - 14) : clamp(l ? x - li.offsetWidth - 18 : x + 60, 20, innerWidth - li.offsetWidth - 20);
      li.style.transform = `translate(${Math.round(X)}px,${Math.round(yy - off)}px)`;
      li.classList.toggle('on', yy < h * 0.8 && yy > -80 && stage.prog[N] > 0.02);
    }
  }
}
function words(now: number) {
  if (!ready) return;
  for (const e of builds) {
    if (e.dataset.built) continue;
    const r = e.getBoundingClientRect();
    if (r.bottom < 0) { e.dataset.built = 'yes'; continue; }
    if (r.top > innerHeight * 0.82) continue;
    if (calm) { e.dataset.built = 'yes'; continue; }
    const s = scenes[secs.findIndex((x) => x.contains(e))];
    const color = s.id === 'run' ? BONE : s.id === 'bridge' ? '#1d2bd6' : s.id === 'nest' ? BONE : s.paper === INK ? AMBER : INK;
    crew.build(e, color, FLAME, now, e.classList.contains('big') ? 2000 : s.id === 'trails' ? 1900 : 1500, s.id === 'trails');
  }
}

addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.k = 1; });
document.addEventListener('pointerleave', () => { mouse.k = 0; });
const mouse = { x: -9999, y: -9999, k: 0 };

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(50, now - lastStep); lastStep = now;
  const y = scrollY; vel += (clamp((y - lastY) / Math.max(8, dt) / 2.6, -1, 1) - vel) * 0.25; lastY = y;
  if (Math.abs(vel) < 0.02) vel = 0;
  stage.vel = vel;
  const m = stage.mouse;
  if (m.k < 0.01) { m.x = mouse.x; m.y = mouse.y; }
  m.x += (mouse.x - m.x) * 0.16; m.y += (mouse.y - m.y) * 0.16; m.k += (mouse.k - m.k) * 0.08;
  const lx = mouse.k ? mouse.x / innerWidth - 0.5 : 0, ly = mouse.k ? mouse.y / innerHeight - 0.5 : 0;
  if (!calm) { stage.lean.x += (-lx - stage.lean.x) * 0.06; stage.lean.y += (-ly - stage.lean.y) * 0.06; }
  if (t0) stage.reveal[0] = calm ? 1 : clamp((now - t0) / 1500);
  layout(); words(now); speak(now); vote(now);
  const inTrails = stage.a === T || stage.b === T;
  if (inTrails) {
    if (!calm) { simT = Math.min(simT + dt, 50); while (simT > 5.5) { trails.step(); simT -= 5.5; } trails.stroll(dt * 0.02); }
    stage.setField(trails.cols, trails.rows, trails.paint(AMBER, BONE, 1, calm ? 1 : 0.035));
    tally.textContent = String(trails.carried);
  }
  run.seen = stage.a === 3 || stage.b === 3 && stage.bound < innerHeight * 0.6;
  run.frame(now);
  crew.road = calm || now - t0 < 1400 ? null : secs[0].getBoundingClientRect().bottom - (innerWidth < 820 ? 14 : 30);
  crew.frame(now);
  stage.draw(now);
}

// ---------- closing form ----------
$<HTMLFormElement>('#start form').addEventListener('submit', (e) => {
  e.preventDefault();
  const i = $<HTMLInputElement>('#job'), r = $('.reply'), v = i.value.trim();
  if (!v) { r.textContent = 'Type one job. One sentence is plenty.'; i.focus(); return; }
  const n = Math.min(180, 24 + v.length * 2), a = Math.max(6, Math.round(v.length / 5));
  r.textContent = `A cutter would make about ${a} pieces of that and wake ${n} agents. This is a concept, so nothing was sent.`;
});

const tick = () => { const d = new Date(); $('.now').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
tick(); setInterval(tick, 10_000);
addEventListener('resize', size);

stage.reveal[0] = 0;
size();
await Promise.all([document.fonts.load('60px Petiole'), document.fonts.load('15px "IBM Plex Mono"'), document.fonts.load('500 15px "IBM Plex Mono"')]);
W = 0; size(); layout();
if (calm) { trails.phase = 2; for (let i = 0; i < 900; i++) { trails.step(); trails.stroll(1); } }
await stage.load(scenes[stage.a].img?.[0] ?? 'hero').catch(() => {});
if (stage.a > 0) void stage.load('hero');
const s = params.get('s'); // ?s=castes.5 starts part way, for photographs
if (s) { const [id, f] = s.split('.'); const e = $<HTMLElement>(`#${id}`); scrollTo(0, e.offsetTop + (e.offsetHeight - innerHeight) * Number(`0.${f ?? 0}`) + 2); }
else if (location.hash && idx(location.hash.slice(1)) > 0) scrollTo(0, secs[idx(location.hash.slice(1))].offsetTop + 2);
t0 = performance.now(); ready = true;
setTimeout(() => { talk = true; }, calm ? 0 : 3000);
requestAnimationFrame(frame);
