import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/inter/wght.css';
import './style.css';
import { scenes } from './scenes';
import { Sound } from './sound';
import { Stage } from './stage';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}solitude/`;
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const $$ = <T extends HTMLElement>(q: string) => [...document.querySelectorAll<T>(q)];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const body = document.body;
const params = new URLSearchParams(location.search);

// ---------- words ----------
for (const h of $$('.words h1, .words h2')) {
  const said = h.textContent!.replace(/\s+/g, ' ');
  let i = 0;
  for (const part of [...h.childNodes]) {
    const to = part.nodeType === 3 ? document.createDocumentFragment() : (part as HTMLElement);
    const text = part.textContent!;
    const bits = text.split(/(\s+)/).filter(Boolean).map((w) => {
      if (/^\s+$/.test(w)) return document.createTextNode(' ');
      const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', String(i++)); s.textContent = w; s.ariaHidden = 'true';
      return s;
    });
    if (part.nodeType === 3) { (to as DocumentFragment).append(...bits); part.replaceWith(to); } else (to as HTMLElement).replaceChildren(...bits);
  }
  h.setAttribute('aria-label', said);
  let k = i + 2;
  for (let n = h.nextElementSibling as HTMLElement | null; n; n = n.nextElementSibling as HTMLElement | null) { n.style.setProperty('--i', String(k)); k += 4; }
}
// "Still water" has its own reflection, rippling
$('#remember h2').insertAdjacentHTML('afterend', `<div class="mirror" aria-hidden="true"><span>Still water <i>remembers.</i></span></div>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="ripple" x="-5%" width="110%"><feTurbulence type="fractalNoise" baseFrequency=".008 .085" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="11" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`);
for (const n of ['garden', 'sill', 'hands']) $(`.${n} .pic`).style.backgroundImage = `url("${base}${n}.webp")`;

// ---------- the stage ----------
let stage: Stage | null = null;
try { stage = new Stage($<HTMLCanvasElement>('#stage')); } catch { body.classList.add('plain'); $('#stage').remove(); $('.frame').style.backgroundImage = `url("${base}drift.webp")`; }
const sound = new Sound();

const sections = $$('main > section');
const links = $$<HTMLAnchorElement>('.bar nav a');
let tops: number[] = [], vh = innerHeight;
const measure = () => { vh = innerHeight; tops = sections.map((s) => s.offsetTop); stage?.resize(); };

/** Story position for a scroll position. Each picture gives way over the last screen before the next one begins. */
function story(y: number) {
  let s = 0;
  for (let i = 1; i < tops.length; i++) s += clamp((y - (tops[i] - vh)) / vh);
  return s;
}

let target = 0, pos = 0, sitting = false, introAt = 0, last = 0, clock = 0;
let px = 0, py = 0;
const plates = $$('.plate').map((el) => ({ el, x: .5, y: .6, tx: .5, ty: .6, lit: 0, tl: 0, box: new DOMRect() }));

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; clock += dt;
  const settle = 1 - Math.exp(-dt * 5.2);
  if (!sitting) target = story(scrollY);
  pos += (target - pos) * settle; if (Math.abs(target - pos) < .0004) pos = target;

  const lit = stage ? (stage.calm ? 1 : clamp((now - introAt) / 4200)) : 1;
  if (stage) {
    stage.s = pos; stage.intro = introAt ? lit : 0;
    stage.lean.x += (px - stage.lean.x) * (1 - Math.exp(-dt * 1.8)); stage.lean.y += (py - stage.lean.y) * (1 - Math.exp(-dt * 1.8));
    const near = Math.round(pos);
    if (introAt && now - introAt > 1500) { void stage.load(near); void stage.load(near + 1); if (near === 3) void stage.load(5); void stage.load(near - 1); }
    stage.draw(clock, dt);
  }
  sound.follow(pos);

  const here = Math.round(pos);
  const spoken = introAt && now - introAt > (stage?.calm ? 0 : 1900);
  sections.forEach((s, i) => {
    const on = !!spoken && !sitting && Math.abs(pos - i) < (s.classList.contains('on') ? .30 : .22) && (!stage || stage.ready(i));
    if (on !== s.classList.contains('on')) s.classList.toggle('on', on);
  });
  links.forEach((a, i) => { if (i + 1 === here) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });

  body.classList.toggle('indark', pos > 2.8 && pos < 3.2);
  if (here === 3 || Math.abs(pos - 3) < .99) for (const p of plates) {
    const r = p.el.querySelector('.pic')!.getBoundingClientRect(); p.box = r;
    if (r.bottom < -200 || r.top > vh + 200) continue;
    const seen = clamp(1.25 - Math.abs((r.top + r.height / 2) - vh / 2) / vh);
    p.x += (p.tx - p.x) * (1 - Math.exp(-dt * 3)); p.y += (p.ty - p.y) * (1 - Math.exp(-dt * 3)); p.lit += (Math.max(p.tl, seen * .5) - p.lit) * (1 - Math.exp(-dt * 2.2));
    p.el.style.setProperty('--mx', `${(p.x * 100).toFixed(2)}%`); p.el.style.setProperty('--my', `${(p.y * 100).toFixed(2)}%`);
    p.el.style.setProperty('--lit', (p.lit * (1 + .04 * Math.sin(clock * 2.1) + .03 * Math.sin(clock * 5.3))).toFixed(3));
    p.el.style.opacity = clamp(1 - Math.abs(pos - 3) * 1.5).toFixed(3);
  }
  if (sitting) minute(now);
}

addEventListener('pointermove', (e) => {
  px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1;
  for (const p of plates) {
    const x = (e.clientX - p.box.left) / p.box.width, y = (e.clientY - p.box.top) / p.box.height, over = x > -.05 && x < 1.05 && y > -.05 && y < 1.05;
    if (over) { p.tx = x; p.ty = y; }
    p.tl = over ? 1 : 0;
  }
  if (sitting) stir();
}, { passive: true });

// ---------- getting about ----------
let gliding = 0;
/** A slow pan to a section; any touch of the wheel, keys or screen takes over. */
function glide(y: number) {
  const from = scrollY, far = y - from, long = stage?.calm ? 0 : clamp(Math.abs(far) / vh * 900, 1500, 4600), id = ++gliding;
  if (!long) { scrollTo(0, y); return; }
  const t0 = performance.now();
  const step = (now: number) => {
    if (id !== gliding) return;
    const k = clamp((now - t0) / long), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    scrollTo(0, from + far * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
for (const ev of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(ev, () => { gliding++; }, { passive: true });
const rest = (i: number) => tops[i] + (i === 3 ? vh * .16 : Math.max(0, sections[i].offsetHeight - 2 * vh) * .35);
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => {
  e.preventDefault();
  const i = scenes.findIndex((s) => `#${s.id}` === a.getAttribute('href'));
  const far = Math.abs(i - pos) > 1.6;
  if (far && stage) void stage.load(i);
  glide(rest(i));
});

const soundButton = $('.sound');
function hear(on: boolean) { sound.set(on); soundButton.setAttribute('aria-pressed', String(on)); soundButton.querySelector('span')!.textContent = on ? 'on' : 'off'; }
soundButton.addEventListener('click', () => hear(!sound.on));
document.addEventListener('visibilitychange', () => { if (sound.on) sound.set(!document.hidden && sound.on); });

// ---------- one minute ----------
const room = $('.minute'), say = $('.say'), thread = $('.thread'), bar = $('.thread i');
const long = Number(params.get('minute')) || 60;
let sat = 0, spokenLine = -1, heardBefore = false, from: HTMLElement | null = null, stirring = 0;
const lines: [number, number, string][] = [[.6, 6, 'One minute. Nothing to do.'], [long * .48, long * .48 + 4.5, 'Still here.'], [long, long + 4.6, 'That was a minute. Nobody missed it.']];
function stir() { body.classList.add('stir'); clearTimeout(stirring); stirring = window.setTimeout(() => body.classList.remove('stir'), 1800); }
function sit(e: Event) {
  from = e.currentTarget as HTMLElement; gliding++;
  // the dark room has nothing to look at from a chair: go back to the boat
  target = Math.round(pos) === 3 ? 0 : Math.round(pos);
  if (stage) void stage.load(target);
  sitting = true; sat = performance.now(); spokenLine = -1; heardBefore = sound.on;
  body.classList.add('sitting'); $('main').inert = true; $('.bar').inert = true;
  room.dataset.at = scenes[target].id; room.hidden = false; bar.style.transform = 'scaleX(0)'; say.textContent = ''; say.classList.remove('on'); thread.style.opacity = '1';
  hear(true); stir(); $('.rise').focus({ preventScroll: true });
}
function rise() {
  if (!sitting) return;
  sitting = false; body.classList.remove('sitting', 'stir'); $('main').inert = false; $('.bar').inert = false; room.hidden = true;
  if (!heardBefore) hear(false);
  from?.focus({ preventScroll: true });
}
function minute(now: number) {
  const t = (now - sat) / 1000;
  bar.style.transform = `scaleX(${clamp(t / long)})`;
  const n = lines.findIndex(([a, b]) => t > a && t < b);
  if (n !== spokenLine) { spokenLine = n; if (n >= 0) say.textContent = lines[n][2]; say.classList.toggle('on', n >= 0); if (n === 2) thread.style.opacity = '0'; }
  if (t > long + 7) rise();
}
for (const b of $$('.sit')) b.addEventListener('click', sit);
$('.rise').addEventListener('click', rise);
addEventListener('keydown', (e) => { if (e.key === 'Escape') rise(); });

// ---------- dusk ----------
addEventListener('resize', measure);
new ResizeObserver(measure).observe($('main'));
measure();
void Promise.all([stage?.load(0), document.fonts.load('400 80px "Instrument Serif"'), document.fonts.load('italic 400 80px "Instrument Serif"')].map((p) => Promise.resolve(p).catch(() => {}))).then(async () => {
  body.classList.remove('dusk'); measure();
  const hash = scenes.findIndex((s) => `#${s.id}` === location.hash);
  const start = Number(params.get('s')) || (hash > 0 ? hash : 0);
  if (start > 0) { scrollTo(0, start % 1 ? tops[Math.ceil(start)] - vh * (1 - start % 1) : rest(start)); }
  await new Promise((r) => requestAnimationFrame(r));
  pos = target = story(scrollY);
  await stage?.load(Math.round(pos)).catch(() => {});
  introAt = performance.now();
});
requestAnimationFrame(frame);
if (params.has('debug')) Object.assign(window, { stage, story, jump: (y: number) => { scrollTo(0, y * vh); } });
