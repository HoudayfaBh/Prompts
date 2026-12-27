import '@fontsource-variable/red-hat-display';
import './style.css';
import Lenis from 'lenis';
import { Case } from './case';
import { bySlug, featured, me, projects } from './content';
import { blend, pose, type Pose } from './fish';
import { Ground, HOUSE } from './ground';
import { Lead } from './lead';
import { high, Path, PERCH } from './path';
import { reveal, scrub, split } from './type';
import { $, $$, calm, clamp, cover, damp, lite, mix, ss, touch } from './util';
import { Water } from './water';

if (lite) document.documentElement.classList.add('lite');
const root = document.documentElement, q = new URLSearchParams(location.search);
history.scrollRestoration = 'manual';
let vw = innerWidth, vh = innerHeight;
const ptr = { x: .5, y: .5, px: innerWidth / 2, py: innerHeight / 2 };

// ---------- words that come from content.ts ----------
const shapes = ['circle(50%)', 'polygon(50% 0,100% 100%,0 100%)', 'inset(6% round 30%)', 'polygon(50% 0,100% 50%,50% 100%,0 50%)', 'path("M0 13A13 13 0 0 1 13 0V13Z")', 'ellipse(50% 26%)'];
$$('.belt').forEach((b, k) => {
  const set = (k ? [...projects.slice(7), ...projects.slice(0, 7)] : projects).map((p, i) => `<a href="#/work/${p.slug}"><i style="clip-path:${shapes[(i + k) % shapes.length]}"></i>${p.name}</a>`).join('');
  b.innerHTML = set + set.replaceAll('<a ', '<a tabindex="-1" aria-hidden="true" ');
});
$('.rows').innerHTML = projects.map((p) => `<li><a href="#/work/${p.slug}"><span class="n" style="color:inherit">${p.name}</span><span>${p.kind}</span><span>${p.line}</span><span class="go">View project</span></a></li>`).join('');
$('.peek > div').innerHTML = projects.map((p) => `<img data-src="${cover(p.slug, true)}" alt="">`).join('');
$('.mail').innerHTML = `<a href="mailto:${me.email}">${me.email}</a>`;
$('.else').innerHTML = me.links.map((l) => `<a href="${l.href}" target="_blank" rel="noopener">${l.label}</a>`).join('<br>');

// ---------- the two canvases ----------
const ground = new Ground($<HTMLCanvasElement>('#ground'));
ground.frameSkip = lite;
let water: Water | null = null;
try { water = new Water($<HTMLCanvasElement>('#water'), lite); } catch { root.classList.add('flat'); }
const fish = water?.fish ?? null, path = new Path(), lead = new Lead();
if (fish) $('#tris').textContent = (Math.round(fish.triangles / 1000) * 1000).toLocaleString('en');

// ---------- scroll ----------
const lenis = calm || lite ? null : new Lenis({ lerp: .105, wheelMultiplier: 1, anchors: false });
const to = (y: number | HTMLElement, now = false) => {
  const target = typeof y === 'number' ? y : y.getBoundingClientRect().top + scrollY + Number(y.dataset.off ?? 0);
  if (lenis) lenis.scrollTo(target, { immediate: now, force: true, duration: now ? 0 : clamp(Math.abs(target - scrollY) / 2600, .9, 2.4), easing: (t) => 1 - (1 - t) ** 4 });
  else scrollTo({ top: target, behavior: now || calm ? 'auto' : 'smooth' });
};
for (const b of $$('[data-type]')) split(b);
reveal($('main'));
const statement = scrub($('.state'));
const windows = $$('.window'), sections = $$<HTMLElement>('main > *[data-tone]');

// ---------- approach ----------
const approach = $('.approach'), strip = $('.strip'), plates = $$('.strip img'), steps = $$('.steps li');
let step = -1;
function setStep(i: number) {
  if (i === step) return;
  plates.forEach((p, k) => { p.classList.toggle('was', k === step); p.classList.remove('on'); });
  void strip.offsetWidth; plates[i].classList.add('on');
  step = i; approach.dataset.i = String(i); strip.style.setProperty('--i', String(i));
  steps.forEach((s, k) => s.classList.toggle('on', k === i));
}
setStep(0);
steps.forEach((s, i) => { const go = () => { if (vw > 860) to(approach.offsetTop + i * vh * .62 + 4); }; s.querySelector('button')!.addEventListener('click', go); });

// ---------- work ----------
const work = $('.work'), left = $('.work .left'), hit = $<HTMLAnchorElement>('.hit'), open = $<HTMLAnchorElement>('.work .open');
let shown = -1, swap = 0;
function showProject(i: number) {
  if (i === shown) return; const first = shown < 0; shown = i; const p = featured[i];
  const write = () => { $('.count b', left).textContent = String(i + 1).padStart(2, '0'); $('h3', left).textContent = p.name; $('.line1', left).textContent = p.line; open.setAttribute('aria-label', `View project: ${p.name}`); left.classList.remove('swap'); };
  hit.href = open.href = `#/work/${p.slug}`;
  hit.style.backgroundImage = root.classList.contains('flat') ? `url(${cover(p.slug)})` : ''; hit.style.backgroundSize = 'cover';
  if (first) return write(); left.classList.add('swap'); clearTimeout(swap); swap = window.setTimeout(write, 260);
}
hit.addEventListener('pointerenter', () => { if (water && !touch) water.hover = 1; }); hit.addEventListener('pointerleave', () => { if (water) water.hover = 0; });
showProject(0);

// ---------- index: a picture follows the hand ----------
const peek = $('.peek'), reel = $('.peek > div'), pk = { x: 0, y: 0, r: 0, on: false };
$$('.rows a').forEach((a, i) => {
  a.addEventListener('pointerenter', () => { if (touch) return; for (const m of $$<HTMLImageElement>('[data-src]', reel)) { m.src = m.dataset.src!; m.removeAttribute('data-src'); } if (!pk.on) { pk.x = ptr.px; pk.y = ptr.py; } pk.on = true; peek.classList.add('on'); reel.style.translate = `0 ${-i * 100}%`; });
});
$('.rows').addEventListener('pointerleave', () => { pk.on = false; peek.classList.remove('on'); });

// ---------- services ----------
const mesh = $<HTMLButtonElement>('#mesh'); let wire = 0;
mesh.addEventListener('click', () => { wire = wire ? 0 : 1; mesh.setAttribute('aria-pressed', String(!!wire)); mesh.textContent = wire ? 'Hide the mesh' : 'Show the mesh'; fish?.flourish(); });
const bez = { a: [.2, .9], b: [.25, 1] }, svg = $<SVGSVGElement & HTMLElement>('.ease svg'), ball = $('.ball');
const X = (v: number) => v * 200, Y = (v: number) => 200 - v * 200;
function drawEase() {
  const [ax, ay] = bez.a, [bx, by] = bez.b;
  $('.bez', svg).setAttribute('d', `M0 200C${X(ax)} ${Y(ay)} ${X(bx)} ${Y(by)} 200 0`);
  $('.arm.a', svg).setAttribute('d', `M0 200L${X(ax)} ${Y(ay)}`); $('.arm.b', svg).setAttribute('d', `M200 0L${X(bx)} ${Y(by)}`);
  for (const k of ['a', 'b'] as const) { const n = $(`.knob.${k}`, svg); n.setAttribute('cx', String(X(bez[k][0]))); n.setAttribute('cy', String(Y(bez[k][1]))); n.setAttribute('aria-valuenow', bez[k][1].toFixed(2)); n.setAttribute('aria-valuetext', `${bez[k][0].toFixed(2)}, ${bez[k][1].toFixed(2)}`); }
}
drawEase();
for (const k of ['a', 'b'] as const) {
  const n = $(`.knob.${k}`, svg);
  n.addEventListener('pointerdown', (e) => { n.setPointerCapture(e.pointerId); e.preventDefault(); });
  n.addEventListener('pointermove', (e) => { if (!n.hasPointerCapture(e.pointerId)) return; const r = svg.getBoundingClientRect(), s = Math.min(r.width, r.height) / 200, cx = r.left + r.width / 2, cy = r.top + r.height / 2; bez[k] = [clamp((e.clientX - cx) / (200 * s) + .5), clamp(.5 - (e.clientY - cy) / (200 * s), -.35, 1.35)]; drawEase(); });
  n.addEventListener('keydown', (e) => { const d = ({ ArrowLeft: [-.05, 0], ArrowRight: [.05, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] } as Record<string, number[]>)[e.key]; if (!d) return; e.preventDefault(); bez[k] = [clamp(bez[k][0] + d[0]), clamp(bez[k][1] + d[1], -.35, 1.35)]; drawEase(); });
}
const ease = (x: number) => { const [ax, ay] = bez.a, [bx, by] = bez.b, f = (t: number, p: number, q2: number) => 3 * (1 - t) ** 2 * t * p + 3 * (1 - t) * t * t * q2 + t ** 3; let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (f(m, ax, bx) < x) lo = m; else hi = m; } return f(lo, ay, by); };

// ---------- contact ----------
const form = $<HTMLFormElement>('form'), out = $('output', form);
for (const f of $$<HTMLInputElement | HTMLTextAreaElement>('form > label input, form textarea')) f.addEventListener('input', () => { f.closest('label')!.classList.toggle('has', !!f.value); f.closest('label')!.classList.remove('bad'); });
let focused: HTMLElement | null = null;
form.addEventListener('focusin', (e) => { const t = e.target as HTMLElement; focused = t.matches('input:not([type=radio]), textarea') ? t : null; });
form.addEventListener('focusout', () => { focused = null; });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const bad = $$<HTMLInputElement>('form > label input, form textarea').filter((f) => { const no = !f.checkValidity(); f.closest('label')!.classList.toggle('bad', no); f.setAttribute('aria-invalid', String(no)); return no; });
  if (bad.length) { bad[0].focus(); out.textContent = bad[0].name === 'email' && bad[0].value ? 'That email address doesn’t look complete.' : 'Please fill in the marked lines.'; return; }
  const d = Object.fromEntries(new FormData(form)) as Record<string, string>;
  fish?.flourish();
  if (me.endpoint) {
    out.textContent = 'Sending…';
    try { const r = await fetch(me.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(d) }); if (!r.ok) throw 0; form.reset(); $$('form > label').forEach((l) => l.classList.remove('has')); out.textContent = 'Sent. I’ll write back soon.'; } catch { out.textContent = `That didn’t send. Please write to ${me.email} instead.`; }
  } else {
    location.href = `mailto:${me.email}?subject=${encodeURIComponent(`${d.kind}, from ${d.name}`)}&body=${encodeURIComponent(`${d.idea}\n\n${d.name}\n${d.email}`)}`;
    out.textContent = `Your mail app should have opened with this filled in. If not, write to ${me.email}.`;
  }
});

// ---------- menu ----------
const sheet = $('#sheet'), burger = $('.burger');
const menu = (on: boolean) => { sheet.hidden = !on; burger.setAttribute('aria-expanded', String(on)); burger.textContent = on ? 'Close' : 'Menu'; if (on) lenis?.stop(); else if (!page) lenis?.start(); tone(); };
burger.addEventListener('click', () => menu(sheet.hidden));

// ---------- one project over another: the fish pulls the next page in behind it ----------
const host = $('#case'), main = $('main'), bar = $('.bar');
let page: Case | null = null, under: Case | null = null, busy = false, homeY = 0;
type Sweep = { dir: number; t: number; el: HTMLElement; done: () => void; y: number };
let sweep: Sweep | null = null;
const EDGE = 28;
function cut(s: Sweep, x: number) {
  const pts: string[] = [], g = vh / 900; water?.cut.set(x, s.t, s.dir, s.y);
  for (let i = 0; i <= EDGE; i++) { const v = i / EDGE, w = (Math.sin(v * 4.2 + s.t * 5) * 26 + Math.sin(v * 9 - s.t * 7) * 12) * g + (Math.abs(v - s.y) * 1.2) ** 2 * -s.dir * vw * .24; pts.push(`${(x * vw + w).toFixed(1)}px ${(v * 100).toFixed(1)}%`); }
  s.el.style.clipPath = `polygon(0 0,${pts.join(',')},0 100%)`;
}
function run(dir: number, el: HTMLElement, done: () => void) {
  if (lite && !calm) {                                            // phones: a plain, cheap slide
    busy = true; const a = [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }], k = dir > 0 ? [a[1], a[0]] : a;
    el.animate(k, { duration: 420, easing: 'cubic-bezier(.3,.8,.2,1)', fill: 'forwards' }).onfinish = (e) => { if (dir > 0) (e.target as Animation).cancel(); busy = false; done(); }; return;
  }
  if (!fish || !water || calm) { done(); return; }
  busy = true; const y = .5; sweep = { dir, t: 0, el, y, done: () => { el.style.clipPath = ''; sweep = null; busy = false; water?.cut.set(0, 0, 0, 0); root.classList.remove('sweeping'); done(); } };
  water.gl.domElement.classList.add('high'); root.classList.add('sweeping');
  fish.place(pose({ x: dir > 0 ? -.75 : 1.75, y, size: 1.55, yaw: .12, face: dir, flare: .8 }), water.asp); cut(sweep, dir > 0 ? -.2 : 1.2);
}
function openCase(slug: string, instant = false) {
  if (busy || page?.slug === slug) return; const prev = page;
  if (!prev) homeY = scrollY;
  lenis?.stop(); host.hidden = false; page = new Case(slug, host); under = prev; prev?.lenis?.stop();
  root.classList.add('in-case'); main.inert = true; document.title = `${bySlug(slug)!.name} — ${me.name}`;
  const done = () => { prev?.remove(); under = null; $('.top h1', page!.el).focus({ preventScroll: true }); };
  if (instant) { if (!lite) water?.gl.domElement.classList.add('high'); done(); } else run(1, page.el, done);
}
function closeCase(then?: () => void, instant = false) {
  if (!page || busy) return; const p = page; page = null; p.lenis?.stop();
  root.classList.remove('in-case'); main.inert = false; document.title = `${me.name} — Websites that feel alive`;
  if (then) then(); else to(homeY, true);
  const done = () => { p.remove(); host.hidden = true; water?.gl.domElement.classList.remove('high'); if (!page) lenis?.start(); };
  lenis?.start();
  if (instant) done(); else run(-1, p.el, done);
}
function route(first = false) {
  const m = location.hash.match(/^#\/work\/([\w-]+)/), t = location.hash.length > 1 && !m ? document.getElementById(location.hash.slice(1)) : null;
  if (m && bySlug(m[1])) { if (busy) setTimeout(route, 300); else openCase(m[1], first); }
  else if (page) { if (busy) setTimeout(route, 300); else closeCase(t ? () => to(t, true) : undefined); }
  else if (t) to(t, first); else if (first) to(0, true);
}
addEventListener('popstate', () => route());
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey || a.classList.contains('skip')) return;
  e.preventDefault(); if (busy) return; if (!sheet.hidden) menu(false);
  if (a.hasAttribute('data-home') && page) { const y = homeY || work.offsetTop; history.pushState(null, '', location.pathname + location.search); closeCase(() => to(y, true)); return; }
  const h = a.getAttribute('href')!; if (h !== location.hash || page) history.pushState(null, '', h === '#top' ? location.pathname + location.search : h);
  if (h === '#top') { if (page) closeCase(() => to(0, true)); else to(0); return; }
  route();
  if (h === '#contact') setTimeout(() => form.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }), 2300);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!sheet.hidden) menu(false); else if (page && !busy) { history.pushState(null, '', location.pathname + location.search); closeCase(); } } });

function tone() {
  let t = 'light';
  if (!sheet.hidden) t = 'dark';
  else if (page && !sweep) t = page.y < page.toneY ? 'dark' : 'light';
  else for (const s of sections) { const r = s.getBoundingClientRect(); if (r.top <= 36 && r.bottom > 36) t = s.dataset.tone!; }
  if (bar.dataset.tone !== t) bar.dataset.tone = t;
}

// ---------- size, pointer ----------
let h1: { c: HTMLElement; x: number; y: number; k: number }[] = [];
function size() {
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  vw = innerWidth; vh = high(); ground.resize(vw, vh); water?.resize(vw, vh); path.measure();
  h1 = $$('.hero h1 .c').map((c) => { const r = c.getBoundingClientRect(); return { c, x: r.left + r.width / 2, y: r.top + scrollY + r.height / 2, k: -1 }; });
}
let rw = 0; addEventListener('resize', () => { if (touch && innerWidth === rw) return; rw = innerWidth; size(); });
if (!touch) {
  addEventListener('pointermove', (e) => { ptr.px = e.clientX; ptr.py = e.clientY; ptr.x = e.clientX / vw; ptr.y = e.clientY / vh; lead.move(e.clientX, e.clientY, e.timeStamp); }, { passive: true });
  root.addEventListener('pointerleave', () => lead.leave());
}
// touch the water: the fish shows its fins and a ring of light goes out through the room
$('.hero').addEventListener('click', (e) => { if (busy || page || (e.target as Element).closest('a, button')) return; ring(e.clientX, e.clientY); });
addEventListener('pointerdown', () => { if (!touch && fish && water && !busy && scrollY > vh * .5) { const [x, y] = water.project(); if (Math.hypot((ptr.x - x) * water.asp, ptr.y - y) < (fish.size / 10) * .42) fish.flourish(); } });
function ring(x: number, y: number) { fish?.flourish(); ground.ring = { x: x / vw, y: 1 - y / vh, t: 0 }; hint.classList.add('gone'); }
const hint = $('.hint');

// ---------- every frame ----------
const fpsEl = $('#fps'), pulse = $<HTMLCanvasElement>('#pulse'), beats: number[] = [];
let lastY = 0, slow = 0, last = performance.now(), T = 0, fps = 60, tickT = 0, seenWindow: Element | null = null, beltX = 0, smooth = 0, entered = false, look = { x: 0, y: 0 };

// Beside the projects it changes sides once every two of them, and not while they are being flicked through.
const side = { now: 0, x: PERCH[0].x, y: PERCH[0].y, rest: 0, quiet: 0 };
function settle(dt: number, i: number, rush: number) {
  side.rest += dt; side.quiet = rush > 14 ? 0 : side.quiet + dt;
  const want = Math.floor(i / 2) % 2;
  if (want !== side.now && side.quiet > .22 && side.rest > 1.6) { side.now = want; side.rest = 0; }
  side.x = damp(side.x, PERCH[side.now].x, 2.3, dt); side.y = damp(side.y, PERCH[side.now].y, 1.9, dt);
}
function perch(): Pose { const a = PERCH[side.now]; return { ...a, x: side.x, y: side.y, size: a.size * Path.scale() }; }

function homePose(y: number): Pose {
  if (focused && fish) { const r = focused.getBoundingClientRect(); return pose({ x: (r.right - 46) / vw, y: (r.top + r.height / 2 - 12) / vh, size: .15, yaw: .3, face: -1 }); }
  let p = path.at(y);
  const r = work.getBoundingClientRect();
  if (!lite && r.top < vh * .3 && r.bottom > vh * .7) p = blend(p, perch(), ss(.3, 0, r.top / vh) * ss(.7, 1, r.bottom / vh));
  if (!entered) return { ...p, x: -.5, y: .7, face: 1, flare: .5 };
  return p;
}
// However fast the page moves under it, it may only be asked to cross the screen at a swimming pace.
const asked = { x: .5, y: .5, on: false };
function unhurried(p: Pose, dt: number, scrolled: number): Pose {
  if (!asked.on) { asked.on = true; asked.x = p.x; asked.y = p.y; return p; }
  // both it and the place it is wanted are out of sight: no need to swim there
  const gone = (x: number, y: number, size: number) => { const r = size * .62; return x * water!.asp < -r || (x - 1) * water!.asp > r || y < -r || y > 1 + r; };
  const [sx, sy] = water!.project();
  if (gone(sx, sy, fish!.size / 10) && gone(p.x, p.y, p.size) && Math.hypot(p.x - sx, p.y - sy) > .12) { asked.x = p.x; asked.y = p.y; fish!.place(p, water!.asp); return p; }
  const k = 1 - Math.exp(-dt * 9), mx = .62 * dt, my = (1.0 + scrolled) * dt;
  asked.x += clamp((p.x - asked.x) * k, -mx, mx); asked.y += clamp((p.y - asked.y) * k, -my, my);
  return { ...p, x: asked.x, y: asked.y };
}
function casePose(c: Case): Pose {
  const s = c.y / vh, e = c.left / vh, k = Path.scale();
  const a = pose({ x: .80, y: .33, size: .46 * k, yaw: .5, face: -1 }), gone = pose({ x: 1.3, y: -.25, size: .4 * k, face: 1 }), n = pose({ x: .5, y: .22, size: .46 * k, yaw: .5, face: -1 });
  if (e < .75 && s > .6) return { ...n, size: .36 * k, x: mix(1.2, .5, ss(.75, .15, e)), y: mix(.8, .46, ss(.75, .05, e)) };
  return { ...a, x: mix(a.x, gone.x, ss(.05, .5, s)), y: mix(a.y, gone.y, ss(.05, .5, s)), face: s > .12 ? 1 : -1 };
}

function frame(now: number) {
  const raw = (now - last) / 1000; last = now; const dt = Math.min(raw, 1 / 24); T += calm ? dt * .35 : dt; smooth += dt;
  if (raw > 0 && raw < .25) fps = damp(fps, 1 / raw, 2.5, raw);
  lenis?.raf(now); page?.frame(now); under?.frame(now);
  const y = scrollY, covered = !!page && (!sweep || !!under);

  // windows
  let open_: HTMLElement | null = null;
  if (!covered) {
    for (const w of windows) {
      const r = w.getBoundingClientRect(); if (r.bottom < -40 || r.top > vh + 40) continue;
      if (r.bottom > 0 && r.top < vh && (!open_ || r.top < vh * .5)) open_ = w;
      const k = Math.max(clamp(r.top / (vh * .7)), clamp((vh - r.bottom) / (vh * .34))); w.style.setProperty('--k', w.classList.contains('end') ? clamp(r.top / (vh * .7)).toFixed(3) : k.toFixed(3));
    }
    statement();
    const ar = approach.getBoundingClientRect(); if (vw > 860 && ar.top < vh && ar.bottom > 0) setStep(clamp(Math.floor(-ar.top / (vh * .62) + .12), 0, 3));
  }
  const wr = work.getBoundingClientRect(), f = clamp(-wr.top / (vh * .92), 0, featured.length - 1), rest = Math.floor(f) + ss(.16, .84, f - Math.floor(f));
  const inWork = wr.top < vh && wr.bottom > 0 && !covered;
  const at = clamp(Math.round(rest), 0, featured.length - 1), rush = Math.abs(y - lastY) * (1 / 60) / Math.max(dt, .001), moved = Math.abs(y - lastY) / vh / Math.max(dt, .001); lastY = y;
  if (inWork) { showProject(at); settle(dt, at, rush); }
  else if (!covered) { side.now = wr.top > 0 ? 0 : 1; side.x = PERCH[side.now].x; side.y = PERCH[side.now].y; side.rest = 9; }
  if (open_) {
    ground.lift = clamp(open_.querySelector('.pane')!.getBoundingClientRect().top / vh, -1, 1) * (open_.offsetHeight > vh * 1.05 && open_.classList.contains('end') ? 0 : 1);
    const now_ = seenWindow !== open_; seenWindow = open_;
    if (open_ === work) ground.tint(featured[shown].tint, 1, now_); else ground.tint(HOUSE, 0, now_);
  }
  if (!covered) tone(); else if (page) tone();

  // parallax, belts, peek
  if (!covered) {
    if (!lite) for (const i of pics) { const r = i.parentElement!.getBoundingClientRect(); if (r.bottom > 0 && r.top < vh) i.style.setProperty('--p', ((r.top + r.height / 2) / vh - .5).toFixed(3)); }
    beltX += dt * (34 + Math.abs(lenis?.velocity ?? 0) * 9) * (calm ? 0 : 1);
    if (y < vh * 2.2) belts.forEach((b, k) => { const w = b.scrollWidth / 2; b.style.transform = `translate3d(${k ? -w + ((beltX * .8) % w) : -(beltX % w)}px,0,0)`; });
    if (pk.on || peek.classList.contains('on')) { const px = pk.x; pk.x = damp(pk.x, ptr.px, 9, dt); pk.y = damp(pk.y, ptr.py, 9, dt); pk.r = damp(pk.r, clamp((pk.x - px) * .35, -9, 9), 7, dt); const pw = peek.offsetWidth, ph = peek.offsetHeight; peek.style.transform = `translate3d(${clamp(pk.x + 30, 0, vw - pw - 12)}px,${clamp(pk.y - ph * .5, 8, vh - ph - 8)}px,0) rotate(${pk.r.toFixed(2)}deg)`; }
    const t2 = (smooth % 3.2) / 1.6, e = ease(t2 < 1 ? t2 : 2 - t2), er = ball.parentElement!; ball.style.translate = `0 ${(-e * (er.clientHeight - 34)).toFixed(1)}px`;
  }

  // the fish
  if (water && fish) {
    const onLight = page ? page.y > page.toneY * .72 : !open_ || open_.getBoundingClientRect().top > vh * .6 || (open_ !== work && open_.getBoundingClientRect().bottom < vh * .45);
    const S = fish.shared; S.uWire.value = damp(S.uWire.value, wire && !page ? tankNear() : 0, 5, dt);
    water.dark = onLight ? 0 : 1; water.shade = sweep ? .10 : onLight ? .30 * (1 - S.uWire.value * .8) : 0;
    if (sweep) {
      sweep.t += dt / 1.25; const p = clamp(sweep.t), e = p < .5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2, x = sweep.dir > 0 ? mix(-.75, 1.85, e) : mix(1.75, -.85, e);
      fish.update(dt, T, pose({ x, y: sweep.y + Math.sin(p * 5) * .035, size: 1.55, yaw: .14, face: sweep.dir, flare: 1.1 }), water.asp, 16);
      cut(sweep, water.project()[0] - sweep.dir * .13 * (1.55 / water.asp) - sweep.dir * .02);
      if (sweep.t >= 1) { const s = sweep; s.done(); const p2 = page ? casePose(page) : homePose(scrollY); fish.place({ ...p2, x: s.dir > 0 ? 1.4 : -.4 }, water.asp); }
    } else {
      const base = page ? casePose(page) : lite || lead.on > .004 || focused ? homePose(y) : unhurried(homePose(y), dt, moved), [fx, fy] = water.project();
      if (page || lead.on > .004) asked.on = false;
      const live = !page && entered && heroIn > 0 && y < vh * .4 && !touch && !calm && vw > 860;
      const { p, stiff, hold } = page || touch ? { p: base, stiff: 1, hold: false } : lead.pose(dt, fish, base, live, water.asp, vw, vh);
      // elsewhere it only turns its head: towards you if you are in front of it, round to you if you are behind
      if (!touch) { const k = 1 - lead.on; look.x = damp(look.x, clamp((ptr.x - fx) * 1.8, -1, 1) * (fish.facing < 0 ? 1 : -1) * k, 4, dt); look.y = damp(look.y, clamp((fy - ptr.y) * 2, -1, 1) * k, 4, dt); }
      if (lead.used > 1.6) hint.classList.add('gone');
      fish.update(dt, T, p, water.asp, stiff, calm || live ? 0 : look.x, calm || live ? 0 : look.y, hold);
    }
    water.drumTo(rest, -Math.max(0, wr.top) / vh + Math.max(0, vh - wr.bottom) / vh, inWork && wr.top < vh * 1.1, dt);
    if (!(lite && covered)) water.frame(dt);
    const [fx, fy] = water.project();
    ground.glow = damp(ground.glow, open_ && open_.classList.contains('hero') ? lead.on : 0, 4, dt);
    if (open_ && !covered) ground.draw(dt, T, [ptr.x, 1 - ptr.y], [fx, 1 - fy, (fish.size / 10) * .62]);
    // the headline is lit by the fish
    if (y < vh && h1.length && heroIn > 0) {
      const X0 = fx * vw, Y0 = fy * vh + y, wide = vw * mix(.34, .17, lead.on), low = mix(.74, .52, lead.on), rr = ground.ring.t * 1.15 * vh, rk = Math.max(0, 1 - ground.ring.t / 1.35);
      for (const l of h1) {
        const dd = Math.hypot(l.x - X0, l.y - Y0), rd = Math.abs(Math.hypot(l.x - ground.ring.x * vw, l.y - y - (1 - ground.ring.y) * vh) - rr) / (vh * .14);
        const k = Math.round(Math.min(1, low + (1 - low) * Math.exp(-((dd / wide) ** 2)) + rk * Math.exp(-rd * rd)) * 40) / 40;
        if (k !== l.k) { l.k = k; l.c.style.color = `rgb(255 255 255 / ${k})`; }
      }
    }
  } else if (open_) ground.draw(dt, T, [ptr.x, 1 - ptr.y], [.5, .5, .4]);

  // a slow machine gets fewer pixels rather than fewer frames
  if (water && raw < .25 && document.visibilityState === 'visible') { slow = fps < 42 ? slow + raw : 0; if (slow > 3 && water.gl.getPixelRatio() > 1) { slow = 0; water.gl.setPixelRatio(Math.max(1, water.gl.getPixelRatio() - .4)); water.resize(vw, vh); } }

  // the live figure
  tickT += dt; if (tickT > .2) { tickT = 0; beats.push(fps); if (beats.length > 48) beats.shift(); const r = pulse.getBoundingClientRect(); if (!covered && r.top < vh && r.bottom > 0) { fpsEl.textContent = String(Math.round(fps)); drawPulse(r); } }
  if (!q.has('manual')) requestAnimationFrame(frame);
}
const pics = $$('.pic img, .fan img'), belts = $$('.belt'), tank = $('.tank');
const tankNear = () => { const r = tank.getBoundingClientRect(); return ss(1.15, .75, Math.abs((r.top + r.height / 2) / vh - .5) * 2); };
function drawPulse(r: DOMRect) {
  const c = pulse.getContext('2d')!, d = Math.min(2, devicePixelRatio); if (pulse.width !== Math.round(r.width * d)) { pulse.width = Math.round(r.width * d); pulse.height = Math.round(r.height * d); }
  const w = pulse.width, h = pulse.height, top = Math.max(70, ...beats) * 1.05; c.clearRect(0, 0, w, h); const bw = w / 48;
  beats.forEach((b, i) => { const k = b / top, x = (48 - beats.length + i) * bw; c.fillStyle = i === beats.length - 1 ? '#ff4d14' : '#1a0912'; c.globalAlpha = i === beats.length - 1 ? 1 : .16 + (.5 * i) / 48; c.beginPath(); c.roundRect(x, h - k * h, bw * .52, k * h, bw * .26); c.fill(); });
}
let heroIn = 0;

// phones show the approach as a list, with its pictures behind the words' place
size(); rw = innerWidth;
const start = async () => {
  await Promise.race([Promise.all([fish?.ready, document.fonts.ready]), new Promise((r) => setTimeout(r, 6000))]);
  size(); route(true);
  if (fish && water) fish.place(page ? casePose(page) : scrollY > vh * .5 ? homePose(scrollY) : pose({ x: -.35, y: .78, size: .5 * Path.scale(), face: 1, flare: .4 }), water.asp);
  requestAnimationFrame(() => { entered = true; $('.hero h1').classList.add('in'); $$('.hero [data-rise]').forEach((e, i) => { e.style.setProperty('--d', `${.55 + i * .16}s`); e.classList.add('in'); }); setTimeout(() => { heroIn = 1; hint.classList.add('in'); }, 1900); });
  last = performance.now(); requestAnimationFrame(frame);
};
void start();
addEventListener('load', () => setTimeout(() => path.measure(), 400));
new ResizeObserver(() => path.measure()).observe($('main'));
if (q.has('debug')) Object.assign(window, { step: (s: number, n = 1) => { for (let i = 0; i < n; i++) frame(last + s * 1000); }, water, fish, path, to, lenis, lead, ground, S: { get page() { return page; } } });
