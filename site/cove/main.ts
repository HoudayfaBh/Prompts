// COVE: a place you walk through. One picture fills the screen; pointing at a part of it keeps that
// part in the sun; each step on is a short film from this picture to the next, and Back plays it home.
import { Stage, type Look, type Plate } from './stage';
import { back, chip, films, route, stands, type Card, type Id, type Spot } from './place';

const $ = <T extends Element>(q: string, from: ParentNode = document) => from.querySelector(q) as T;
const query = new URLSearchParams(location.search);
const phone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
const lite = phone || query.has('lite');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]cove|public[\\/]cove)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/cove/');
  if (!mine) return new Promise<void>(() => {});
});

const REST = 1.06;            // how far into a picture the view rests, which leaves room to drift
const PUSH = Math.log(2.4);   // how far a still is pushed into before it hands over
const DISSOLVE = 2.6;         // seconds for a journey that has no film
const IN = 0.22, OUT = 0.3;   // seconds over which a still gives way to its film, and a film to its still
const LEAD = 0.8, TAIL = 1.0; // seconds a still travels alone before joining a film part-way, and after leaving one
const RUSH = 0.13;             // strength of the blur at a hand-over

const canvas = $<HTMLCanvasElement>('.stage');
const pinsEl = $<HTMLElement>('.pins');
const backEl = $<HTMLButtonElement>('.back');
const chipEl = $<HTMLElement>('.chip');
const heroEl = $<HTMLElement>('.hero');
const barEl = $<HTMLElement>('.bar');
const cardEl = $<HTMLElement>('.card');
const stepEl = $<HTMLAnchorElement>('.step');
const whereEl = $<HTMLElement>('.where');
const bar = { figure: $<HTMLElement>('.figure', barEl), name: $<HTMLElement>('.name', barEl), caption: $<HTMLElement>('.caption', barEl), dots: $<HTMLElement>('.dots', barEl), go: $<HTMLButtonElement>('.go', barEl) };

let stage: Stage;
try { stage = new Stage(canvas); } catch {
  // no WebGL 2: the photograph, plain
  canvas.remove(); document.body.classList.remove('intro');
  document.body.style.background = `url(${base}cove/cove-m.jpg) center / cover`;
  throw new Error('COVE needs WebGL 2');
}
stage.grain = lite ? 0 : 0.016;

// a screen held upright sees a slice of each picture: it gets its own centre of interest,
// and where there are words (the headland) the picture leaves them the foot of the screen
const upright = matchMedia('(max-width: 700px) and (orientation: portrait)');
const eye = (id: Id): [number, number] => (stage.slack > 0.45 && stands[id].narrow) || stands[id].focus;
const roomOf = (id: Id) => (upright.matches && stands[id].headline ? 0.64 : 1);

// ---------------------------------------------------------------- pictures and films
const ready = new Map<Id, Plate>();
const loading = new Map<Id, Promise<Plate>>();
const plate = (id: Id): Promise<Plate> => {
  let p = loading.get(id);
  if (!p) loading.set(id, p = (async () => {
    const r = await fetch(`${base}cove/${stands[id].still}${lite ? '-m' : ''}.jpg`);
    const bmp = await createImageBitmap(await r.blob());
    const made = stage.still(bmp, bmp.width, bmp.height);
    bmp.close();
    ready.set(id, made);
    return made;
  })());
  return p;
};

interface Reel { el: HTMLVideoElement; ok: boolean }
const reels = new Map<string, Reel>();
const reelPlate = stage.film();
const reel = (file: string): Reel => {
  let r = reels.get(file);
  if (!r) {
    const el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.preload = 'auto';
    const made: Reel = r = { el, ok: false };
    el.addEventListener('canplaythrough', () => { made.ok = true; }, { once: true });
    el.src = `${base}cove/${file}${lite ? '-m' : ''}.mp4`;
    el.load();
    reels.set(file, r);
  }
  return r;
};
/** Whether all of a film is in hand. */
const whole = (r: Reel) => {
  const e = r.el, n = e.buffered.length;
  return r.ok || (e.duration > 0 && n > 0 && e.buffered.end(n - 1) >= e.duration - 0.05);
};
const WAIT = 9;               // seconds a step waits for its film before going without it

// A step whose film is still on its way waits for it, rather than going by the fallback the first time and by the film
// the second. After a moment a small ring fills where the click was, so the wait reads as loading, not as nothing.
const waitEl = document.createElement('div');
waitEl.className = 'wait'; waitEl.setAttribute('aria-hidden', 'true');
document.body.append(waitEl);
const press = { x: innerWidth / 2, y: innerHeight * 0.8 };
addEventListener('pointerdown', (e) => { press.x = e.clientX; press.y = e.clientY; }, { capture: true });
/** Wait for the pictures of a step, and for its film for up to WAIT seconds, with the ring showing after a moment. */
const waitFor = (pictures: Promise<unknown>, r: Reel | null) => new Promise<void>((done) => {
  const t0 = performance.now();
  let have = false;
  void pictures.then(() => { have = true; });
  waitEl.style.left = `${press.x}px`; waitEl.style.top = `${press.y}px`;
  const tick = () => {
    const ms = performance.now() - t0;
    if (have && (!r || whole(r) || ms > WAIT * 1000)) { waitEl.classList.remove('on'); document.body.classList.remove('waiting'); done(); return; }
    if (ms > 250) {
      waitEl.classList.add('on'); document.body.classList.add('waiting');
      const e = r?.el, n = e?.buffered.length ?? 0;
      const film = !r ? 1 : whole(r) ? 1 : e!.duration > 0 && n ? e!.buffered.end(n - 1) / e!.duration : 0;
      waitEl.style.setProperty('--p', String(Math.max(0.04, (have ? 0.15 : 0) + 0.85 * film)));
    }
    requestAnimationFrame(tick);
  };
  tick();
});
/** The film that carries one step, whichever way it is walked. */
const filmOf = (from: Id, to: Id) => {
  const f = films[`${from}>${to}`], b = films[`${to}>${from}`];
  return f ? { file: f.file, cut: f.cut } : b ? { file: `${b.file}-back`, cut: b.cut } : null;
};

/** The parts of a picture that can be pointed at, painted one to a colour channel. */
const masks = new Map<Id, Plate>();
const zonesOf = (id: Id) => stands[id].spots.filter((s) => s.zone).slice(0, 3);
const mask = (id: Id): Plate | null => {
  const zones = zonesOf(id);
  if (!zones.length) return null;
  let m = masks.get(id);
  if (!m) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'lighter';
    zones.forEach((s, i) => {
      g.fillStyle = ['#f00', '#0f0', '#00f'][i];
      g.beginPath();
      s.zone!.forEach(([x, y], k) => (k ? g.lineTo(x * c.width, y * c.height) : g.moveTo(x * c.width, y * c.height)));
      g.closePath(); g.fill();
    });
    masks.set(id, m = stage.still(c, c.width, c.height));
  }
  return m;
};
const inside = (zone: [number, number][], x: number, y: number) => {
  let hit = false;
  for (let i = 0, j = zone.length - 1; i < zone.length; j = i++) {
    const [xi, yi] = zone[i], [xj, yj] = zone[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

// ---------------------------------------------------------------- state
let at: Id = 'cove';
let hot: Spot | null = null;                        // the spot under the hand, or focused
let picked: Spot | null = null;                     // the side of the cove the pin was dropped on
const shown = () => hot ?? picked;
const heat: [number, number, number] = [0, 0, 0];   // how far each zone has come into the sun
const cur: Look = { cx: 0.5, cy: 0.5, zoom: 1.2 };  // the look on screen
const hand = { x: 0, y: 0, tx: 0, ty: 0 };          // the pointer, -1..1 from the middle, eased
let pan = 0, panTo = 0;                             // sideways travel on a screen narrower than the picture
const via = new Map<Id, Spot | null>();             // the spot each picture was entered through

interface Trip {
  from: Id; to: Id; dir: 1 | -1; anchor: [number, number]; t0: number; look: Look; heat: [number, number, number];
  film?: { el: HTMLVideoElement; a: number; b: number; push: boolean; pull: boolean; started: boolean; seen: boolean; pullAt: number };
}
let trip: Trip | null = null;
let queue: Id[] = [];             // the rest of a journey of several steps
let chosen: Spot | null = null;   // the spot the journey was asked through
let holdUntil = 0;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mixn = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeIn = (x: number) => x * x * x;
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const clock = () => performance.now() / 1000;

// ---------------------------------------------------------------- words
const dots = (el: HTMLElement, d?: [number, number]) => el.replaceChildren(...Array.from({ length: d?.[1] ?? 0 }, (_, i) => {
  const dot = document.createElement('i'); if (i < d![0]) dot.className = 'on'; return dot;
}));

/** The bar under the headline: the whole headland, or the side that is picked out. */
let said: Card | null = null, saying = 0;
const say = (now = false) => {
  const s = stands[at];
  if (!s.headline || !s.card) return;
  const spot = shown(), c = spot?.card ?? s.card;
  clearTimeout(saying);
  const write = () => {
    said = c;
    bar.figure.textContent = c.figure; bar.name.textContent = c.name;
    bar.caption.textContent = `${c.caption} · ${c.facts.find((f) => f[0] === 'Bedrooms')?.[1]} bedrooms`;
    dots(bar.dots, c.dots);
    bar.go.disabled = c === s.card; $('span', bar.go).textContent = c.action;
    barEl.classList.remove('swap');
  };
  if (now) return write();
  if (c === said) { barEl.classList.remove('swap'); return; }
  // leaving a side waits a moment, so crossing to its neighbour changes the words once
  saying = window.setTimeout(() => { barEl.classList.add('swap'); saying = window.setTimeout(write, 120); }, spot ? 0 : 240);
};
bar.go.addEventListener('click', () => { const spot = shown(); if (spot?.to) void go(spot.to, spot); });

/** The card of a house. */
const fill = (c: Card) => {
  $('.eyebrow', cardEl).textContent = c.eyebrow; $('.title', cardEl).textContent = c.title;
  $('.figure', cardEl).textContent = c.figure; $('.name', cardEl).textContent = c.name;
  $<HTMLElement>('.status', cardEl).hidden = !c.status; $('.status span', cardEl).textContent = c.status ?? '';
  $('.facts', cardEl).replaceChildren(...c.facts.map(([k, v]) => {
    const d = document.createElement('div'); d.innerHTML = '<dt></dt><dd></dd>';
    d.firstElementChild!.textContent = k; d.lastElementChild!.textContent = v; return d;
  }));
  $<HTMLElement>('.price', cardEl).hidden = !c.price; $('.price', cardEl).textContent = c.price ?? '';
  $('.go span', cardEl).textContent = c.action;
};
let carded = false;
const openCard = (open: boolean) => {
  carded = open;
  cardEl.classList.toggle('shut', !open);
  cardEl.toggleAttribute('inert', !open);
  stepEl.classList.toggle('away', open);
  whereEl.style.opacity = open ? '0' : '';
};
$('.close', cardEl).addEventListener('click', () => openCard(false));
$('.go', cardEl).addEventListener('click', () => { const to = stands[at].enter; if (to) void go(to); });
stepEl.addEventListener('click', (e) => {
  const s = stands[at].step;
  if (!s || s.href) return;
  e.preventDefault();
  if (s.to) void go(s.to); else openCard(true);
});

// ---------------------------------------------------------------- markers
let pins: { el: HTMLButtonElement; spot: Spot }[] = [];
const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V4M4 7.500 8 3.500l4 4" /></svg>';

const mark = () => { for (const p of pins) { p.el.classList.toggle('hot', p.spot === hot); p.el.classList.toggle('picked', p.spot === picked); } };
const setHot = (spot: Spot | null) => {
  if (hot === spot) return;
  hot = spot;
  // pointing at a side of the headland chooses it: it stays chosen while the hand travels to the button, and one click goes there
  if (spot?.kind === 'side') picked = spot;
  mark();
  canvas.style.cursor = spot ? 'pointer' : '';
  if (!trip) say();
};
const pick = (spot: Spot | null) => {
  if (picked === spot) return;
  picked = spot; mark(); say();
  // on a narrow screen, bring the chosen side to the middle
  if (spot && stage.slack > 0.2) panTo = spot.x - eye(at)[0];
};
/** What a click on a spot does. */
const act = (spot: Spot) => {
  if (spot.kind === 'side') { if (picked === spot && spot.to) void go(spot.to, spot); else pick(spot); }
  else if (spot.kind === 'tag') openCard(true);
  else if (spot.to) void go(spot.to, spot);
};

const build = (id: Id) => {
  const s = stands[id];
  hot = picked = null; said = null;
  canvas.style.cursor = '';
  heroEl.hidden = !s.headline;
  if (s.headline) { $('.kicker', heroEl).textContent = s.headline.kicker; $('h1', heroEl).textContent = s.headline.title; say(true); }
  const house = !!s.card && !s.headline;
  cardEl.hidden = !house;
  if (house) fill(s.card!);
  openCard(false);
  stepEl.hidden = !s.step; stepEl.classList.toggle('narrow', !!s.step?.narrow);
  if (s.step) { $('span', stepEl).textContent = s.step.label; stepEl.setAttribute('href', s.step.href ?? '#'); }
  whereEl.hidden = !s.where; whereEl.textContent = s.where ?? '';
  chipEl.hidden = !s.chip;
  const home = back(id);
  backEl.hidden = !home;
  pins = s.spots.map((spot) => {
    const el = document.createElement('button');
    el.type = 'button';
    if (spot.kind === 'side') {
      el.className = 'pin'; el.innerHTML = '<i class="dot" aria-hidden="true"></i><span class="tag glass"></span>';
      $('.tag', el).textContent = spot.label;
      el.setAttribute('aria-label', `${spot.label}: ${spot.card?.figure} ${spot.card?.caption}`);
    } else if (spot.kind === 'number') {
      el.className = 'pin number'; el.innerHTML = '<span class="disc"><b></b></span><i class="stem" aria-hidden="true"></i><i class="ring" aria-hidden="true"></i>';
      $('b', el).textContent = spot.label;
      // a house that is not open carries its status beside the number
      if (!spot.to && spot.note) { const em = document.createElement('em'); em.textContent = spot.note; $('.disc', el).append(em); $('.disc', el).classList.add('said'); }
      el.setAttribute('aria-label', `No. ${spot.label}${spot.note ? `, ${spot.note.toLowerCase()}` : ''}`);
      el.disabled = !spot.to;
    } else {
      el.className = `pin ${spot.kind === 'tag' ? 'tagged' : 'way'}`;
      el.innerHTML = `<span class="pill glass"><i aria-hidden="true">${spot.kind === 'way' ? ARROW : ''}</i><b></b>${spot.note ? '<em></em>' : ''}</span><i class="stem" aria-hidden="true"></i><i class="ring" aria-hidden="true"></i>`;
      $('b', el).textContent = spot.label;
      if (spot.note) $('em', el).textContent = spot.note;
    }
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && spot.zone) setHot(spot); });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && e.relatedTarget !== canvas) setHot(null); });
    el.addEventListener('focus', () => { if (spot.zone && el.matches(':focus-visible')) setHot(spot); });
    el.addEventListener('blur', () => { if (hot === spot) setHot(null); });
    el.addEventListener('click', () => act(spot));
    return { el, spot };
  });
  pinsEl.replaceChildren(...pins.map((p) => p.el));
};

const place = () => {
  for (const { el, spot } of pins) {
    const [x, y] = stage.toScreen(spot.x, spot.y);
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    el.classList.toggle('left', spot.side ? spot.side === 'left' : x > stage.width * 0.72);
    el.classList.toggle('right', spot.side === 'right');
    el.classList.toggle('off', x < -30 || x > stage.width + 30);
  }
};

// ---------------------------------------------------------------- travel
/** Set out for another standpoint, by as many steps as lie between. */
async function go(target: Id, spot: Spot | null = null) {
  if (trip || queue.length) return;
  const path = route(at, target);
  if (!path.length) return;
  document.body.classList.add('moving');
  const f = calm ? null : filmOf(at, path[0]);
  await waitFor(Promise.all(path.map(plate)), f ? reel(f.file) : null);
  if (trip || queue.length) return;
  queue = path; chosen = spot;
  leg();
}

/** Go straight to a standpoint that is not next door: one soft hand-over, no films. */
async function jump(target: Id) {
  if (trip || queue.length || target === at) return;
  document.body.classList.add('moving');
  await plate(target);
  if (trip || queue.length) return;
  stage.b = ready.get(target)!;
  trip = { from: at, to: target, dir: -1, anchor: eye(target), t0: clock(), look: { ...cur }, heat: [...heat] };
  setHot(null);
}

/** Start the next step of the journey: by its film if it is in hand, by a push and a hand-over if not. */
const leg = () => {
  const from = at, to = queue.shift()!;
  const dir = stands[to].parent === from ? 1 : -1;
  // the spot the step goes through: forwards, the one asked for; back, the one it came in by
  let spot: Spot | null;
  if (dir > 0) { spot = (chosen?.to === to ? chosen : stands[from].spots.find((s) => s.to === to)) ?? null; via.set(to, spot); }
  else spot = via.get(from) ?? null;
  const anchor: [number, number] = spot ? [spot.x, spot.y] : eye(dir > 0 ? from : to);
  trip = { from, to, dir, anchor, t0: clock(), look: { ...cur }, heat: [...heat] };
  const f = calm ? null : filmOf(from, to), r = f ? reels.get(f.file) : undefined;
  if (f && r && whole(r) && r.el.duration) {
    // a film that did not start (or end) at this spot is joined part-way, inside a push
    const part = !!f.cut && !spot?.whole, d = r.el.duration;
    const a = part && dir > 0 ? f.cut! * d : 0, b = part && dir < 0 ? (1 - f.cut!) * d : d;
    r.el.pause(); r.el.currentTime = a;
    trip.film = { el: r.el, a, b, push: part && dir > 0, pull: part && dir < 0, started: false, seen: false, pullAt: 0 };
  } else stage.b = ready.get(to)!;
  setHot(null);
};

const film = (t: Trip, now: number) => {
  const f = t.film!, v = f.el, e = now - t.t0;
  const lead = f.push ? LEAD : 0;
  if (!f.started && e >= lead - IN) { f.started = true; void v.play().catch(() => {}); }
  if (f.started && v.readyState >= 2) { stage.frame(reelPlate, v); f.seen = true; }
  const vt = v.currentTime, q = clamp((vt - f.a) / (f.b - f.a));
  // the film opens on exactly what the still was showing, and widens to the whole frame as it goes
  const w = f.push ? 1 : smooth(0, 0.55, q), c = f.push ? 1 : smooth(0, 1, q);
  const frame: Look = { cx: mixn(t.look.cx, eye(t.to)[0], c), cy: mixn(t.look.cy, eye(t.to)[1], c), zoom: mixn(t.look.zoom, 1, w) };
  const win = stage.window(frame);
  for (let i = 0; i < 3; i++) stage.hot[i] = t.heat[i] * (1 - smooth(0, f.push ? 0.45 : IN * 0.8, e));

  if (f.pull && !f.pullAt && vt >= f.b - IN) f.pullAt = e;
  if (f.pullAt) {
    // back to a spot the film never left from: hand over to the still, close on that spot, and draw away
    const u = clamp((e - f.pullAt) / TAIL), k = smooth(0.25, 1, u);
    const still: Look = { cx: mixn(t.anchor[0], eye(t.to)[0], k), cy: mixn(t.anchor[1], eye(t.to)[1], k), zoom: REST * Math.exp(PUSH * (1 - easeOut(u))) };
    stage.a = reelPlate; stage.winA = win; stage.focA = [win.cx, win.cy];
    stage.b = ready.get(t.to)!; stage.winB = stage.window(still); stage.focB = t.anchor;
    stage.mix = smooth(0, IN, e - f.pullAt);
    stage.blur = RUSH * (1 - smooth(0.12, 0.7, u));
    if (u >= 1) arrive(t.to, still);
    return;
  }

  const pre = !f.seen ? 0 : f.push ? smooth(lead - IN, lead, e) : smooth(0, IN, e);
  const post = f.pull ? 0 : clamp((vt - (f.b - OUT)) / OUT);
  if (pre < 1) {
    // still giving way to film
    const q0 = easeIn(clamp(e / LEAD)), c0 = smooth(0, LEAD * 0.8, e);
    const still: Look = f.push ? { cx: mixn(t.look.cx, t.anchor[0], c0), cy: mixn(t.look.cy, t.anchor[1], c0), zoom: t.look.zoom * Math.exp(PUSH * q0) } : t.look;
    stage.a = ready.get(t.from)!; stage.winA = stage.window(still); stage.focA = t.anchor;
    stage.b = reelPlate; stage.winB = win; stage.focB = [win.cx, win.cy];
    stage.mix = pre;
    stage.blur = f.push ? RUSH * smooth(0.1, lead, e) : 0;
  } else if (post <= 0) {
    stage.a = reelPlate; stage.winA = win; stage.focA = [win.cx, win.cy]; stage.b = null; stage.mix = 0;
    stage.blur = f.push ? RUSH * (1 - smooth(lead, lead + 0.5, e)) : f.pull ? RUSH * smooth(f.b - 0.45, f.b - 0.05, vt) : 0;
  } else {
    // film giving way to the still it ends on
    stage.a = reelPlate; stage.winA = win; stage.b = ready.get(t.to)!; stage.winB = win;
    stage.mix = smooth(0, 1, post); stage.blur = 0;
  }
  // a stalled film must not strand the visitor
  if (post >= 1 || v.ended || e > lead + (f.b - f.a) + 3) arrive(t.to, frame);
};

const dissolve = (t: Trip, now: number) => {
  const p = clamp((now - t.t0) / (calm ? 0.7 : DISSOLVE));
  let a: Look, b: Look;
  if (t.dir > 0) {
    // forwards: this picture rushes at the chosen point, the next one eases the last of the way in
    const q = easeIn(clamp(p / 0.62)), c = smooth(0, 0.5, p);
    a = { cx: mixn(t.look.cx, t.anchor[0], c), cy: mixn(t.look.cy, t.anchor[1], c), zoom: t.look.zoom * Math.exp(PUSH * q) };
    b = { cx: eye(t.to)[0], cy: eye(t.to)[1], zoom: mixn(1, REST, easeOut(clamp((p - 0.4) / 0.6))) };
    stage.focA = t.anchor; stage.focB = eye(t.to);
  } else {
    // back: this picture falls away, the earlier one pulls out from the point it was entered through
    const q = easeOut(clamp((p - 0.38) / 0.62)), c = smooth(0.5, 1, p);
    a = { cx: t.look.cx, cy: t.look.cy, zoom: mixn(t.look.zoom, 1, easeIn(clamp(p / 0.6))) };
    b = { cx: mixn(t.anchor[0], eye(t.to)[0], c), cy: mixn(t.anchor[1], eye(t.to)[1], c), zoom: REST * Math.exp(PUSH * (1 - q)) };
    stage.focA = [t.look.cx, t.look.cy]; stage.focB = t.anchor;
  }
  stage.winA = stage.window(a); stage.winB = stage.window(b);
  stage.mix = calm ? smooth(0.1, 0.9, p) : smooth(0.43, 0.6, p);
  stage.blur = calm ? 0 : RUSH * Math.sin(Math.PI * clamp((p - 0.04) / 0.92)) ** 1.4;
  for (let i = 0; i < 3; i++) stage.hot[i] = t.heat[i] * (1 - smooth(0, 0.22, p));
  if (p >= 1) arrive(t.to, b);
};

function arrive(id: Id, look: Look) {
  trip?.film?.el.pause();
  at = id; trip = null;
  stage.a = ready.get(id)!; stage.b = null; stage.mix = 0; stage.blur = 0;
  heat.fill(0); stage.hot.fill(0);
  Object.assign(cur, look);
  pan = panTo = 0;
  if (queue.length) {
    // more of the journey to go: a breath on a picture the tour passes through, then on
    stage.mask = null; pins = []; pinsEl.replaceChildren();
    holdUntil = clock() + (stands[id].pass ? 0.3 : 0.05);
    return;
  }
  stage.mask = mask(id); stage.shade = stands[id].headline ? 1 : 0.45;
  build(id);
  document.body.classList.remove('moving');
  setTimeout(() => prepare(id), 300);
}

/** Have the pictures and films of every way on, and of the way back, in hand before they are asked for. */
const prepare = (id: Id) => {
  if (id !== at) return;
  const s = stands[id];
  const targets = new Set<Id>([...s.spots.map((x) => x.to), s.step?.to, s.enter, back(id)].filter((x): x is Id => !!x));
  for (const target of targets) {
    let from = id;
    for (const to of route(id, target)) { void plate(to); const f = filmOf(from, to); if (f && !calm) reel(f.file); from = to; }
  }
};

const goBack = () => { const home = back(at); if (home) void go(home); };
backEl.addEventListener('click', goBack);
$('.mark').addEventListener('click', (e) => { e.preventDefault(); void jump('cove'); });
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (carded) openCard(false); else goBack(); });

// ---------------------------------------------------------------- the hand
const under = (px: number, py: number): Spot | null => {
  const [x, y] = stage.toPicture(px, py);
  return stands[at].spots.find((s) => s.zone && inside(s.zone, x, y)) ?? null;
};

let drag: { id: number; x: number; moved: boolean } | null = null;
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  if (e.pointerType === 'mouse') {
    hand.tx = ((e.clientX - r.left) / r.width) * 2 - 1; hand.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (!trip && !queue.length) setHot(under(e.clientX - r.left, e.clientY - r.top));
  } else if (drag && drag.id === e.pointerId && !trip) {
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) drag.moved = true;
    if (drag.moved) { panTo = pan = pan - (dx / r.width) * stage.winA.w; drag.x = e.clientX; }
  }
});
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'mouse') return;
  hand.tx = hand.ty = 0;
  if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest('.pin'))) setHot(null);
});
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { drag = { id: e.pointerId, x: e.clientX, moved: false }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointerup', (e) => {
  if (trip || queue.length) return;
  const r = canvas.getBoundingClientRect();
  const spot = under(e.clientX - r.left, e.clientY - r.top);
  if (e.pointerType !== 'mouse') { const moved = drag?.moved; drag = null; if (moved) return; }
  if (spot) act(spot); else pick(null);
});
canvas.addEventListener('pointercancel', () => { drag = null; });

// ---------------------------------------------------------------- frames
const size = () => {
  const r = canvas.getBoundingClientRect();
  stage.resize(r.width, r.height, Math.min(devicePixelRatio || 1, lite ? 1.5 : 2));
};
new ResizeObserver(size).observe(canvas);
size();

let last = 0;
const frame = (ms: number) => {
  const now = ms / 1000, dt = Math.min(0.05, now - last || 0.016); last = now;
  // upright: the picture gives up its foot to the words where there are words, and takes the whole screen where there are none
  const room = roomOf(trip ? trip.to : at);
  stage.fill = Math.abs(room - stage.fill) < 0.002 ? room : stage.fill + (room - stage.fill) * (1 - Math.exp(-dt * 5));
  if (!trip && queue.length && clock() >= holdUntil) leg();
  if (trip) (trip.film ? film : dissolve)(trip, clock());
  else {
    const k = 1 - Math.exp(-dt * 2.6);
    hand.x += (hand.tx - hand.x) * (1 - Math.exp(-dt * 4)); hand.y += (hand.ty - hand.y) * (1 - Math.exp(-dt * 4));
    // keep sideways travel inside the picture
    const half = stage.window({ cx: 0.5, cy: 0.5, zoom: REST }).w / 2;
    panTo = clamp(panTo, half - eye(at)[0], 1 - half - eye(at)[0]);
    pan += (panTo - pan) * (1 - Math.exp(-dt * (drag ? 30 : 5)));
    const reach = 0.007 + stage.slack * 0.22;
    const breath = calm ? 0 : 0.008 * Math.sin(now * 0.23);
    cur.cx += (eye(at)[0] + pan + hand.x * reach - cur.cx) * k;
    cur.cy += (eye(at)[1] + hand.y * 0.006 - cur.cy) * k;
    cur.zoom += (REST + breath - cur.zoom) * k;
    stage.winA = stage.window(cur);
    const zones = zonesOf(at), lit = shown();
    for (let i = 0; i < 3; i++) {
      heat[i] += ((lit && zones[i] === lit ? 1 : 0) - heat[i]) * (1 - Math.exp(-dt * 7));
      stage.hot[i] = heat[i];
    }
  }
  place();
  stage.draw(now);
  requestAnimationFrame(frame);
};

// ---------------------------------------------------------------- arrival
$('b', chipEl).textContent = chip.name; $('span', chipEl).textContent = chip.facts;
(async () => {
  const first = await plate('cove');
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]);
  stage.a = first; stage.mask = mask('cove');
  stage.fill = roomOf('cove');
  Object.assign(cur, { cx: eye('cove')[0], cy: eye('cove')[1], zoom: calm ? REST : 1.2 });
  build('cove');
  requestAnimationFrame(frame);
  requestAnimationFrame(() => document.body.classList.remove('intro'));
  setTimeout(() => prepare('cove'), 700);
})();

// a handle for checks in the console
Object.assign(window, { cove: { stage, go, jump, at: () => at, busy: () => !!trip || queue.length > 0, reels, trip: () => trip } });
