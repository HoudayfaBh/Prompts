import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { cars, freeIn, describe, chf, journey, stretchAt, CAR_HALF, type Seat } from './data';
import { frames, NOSE } from './layout';
import { buildWorld, Mirror, REFLECT, sky } from './world';
import { buildTrain, stepTrain, settle, applySeatModel, COLORS, mats, type SeatState, type CarView } from './train';
import { loadSeatModel } from './seatmodel';
import { view, loadViews, placeholderViews } from './view';
import { Post } from './post';
import { Rig, overviewPose, introPose, carPose, seatPose, holdPose, ease } from './rig';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const params = new URLSearchParams(location.search);
const coarse = matchMedia('(hover: none)').matches;
const light = params.has('lite') || (!params.has('full') && coarse && Math.min(screen.width, screen.height) < 820);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = THREE.MathUtils.clamp;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- renderer ----------
const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1.5 : 2));
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const post = new Post(renderer, light ? 2 : 4);

const scene = new THREE.Scene();
const HAZE = new THREE.Color('#2a3350');
scene.fog = new THREE.Fog(HAZE, 320, 2400);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.18;

// dawn: a cool sky, a warm light from inside the train (from above, so the open cars glow), a cold rim from the peaks
const DAWN_SKY = new THREE.Color(0x8193c4), DAWN_GROUND = new THREE.Color(0x0e121c);
const CABIN = new THREE.Color(0xf4ede2), CABIN_FLOOR = new THREE.Color(0x8a7f70), TUNNEL_CABIN = new THREE.Color(0xffe2c2);
let envDawn = 0.18;
let warm = 0;
const hemi = new THREE.HemisphereLight(0x8193c4, 0x0e121c, 0.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd9ad, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(light ? 2048 : 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xb3c2ff, 0.9);
rim.position.set(-0.4, 0.5, -1);
scene.add(rim);
const SUN_DIR = new THREE.Vector3(0.2, 1, 0.32).normalize();
function aimSun(center: THREE.Vector3, half: number) {
  sun.position.copy(center).addScaledVector(SUN_DIR, 260);
  sun.target.position.copy(center);
  const c = sun.shadow.camera;
  c.left = c.bottom = -half; c.right = c.top = half; c.near = 120; c.far = 420;
  c.updateProjectionMatrix();
  sun.target.updateMatrixWorld();
  renderer.shadowMap.needsUpdate = true;
}

for (const l of [hemi, sun, rim]) l.layers.enable(1);
placeholderViews();
const mirror = light ? null : new Mirror(0.4);
const world = buildWorld(light, mirror);
scene.add(world.group);
const { root: trainRoot, views } = buildTrain(light);
scene.add(trainRoot);
// the train shows in the water, its halo does not
// only the outside of the train can be seen from under the water
const outside = new Set<THREE.Material>([mats.pearl, mats.line, mats.glow, mats.bellows, mats.dark]);
trainRoot.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && outside.has(m.material as THREE.Material)) o.layers.enable(REFLECT); });

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 1500);
const aspect = () => innerWidth / innerHeight;

// ---------- state ----------
type Stage = 'intro' | 'train' | 'car' | 'seat' | 'hold';
let stage: Stage = 'intro';
let ci = -1;                         // active car index
let hoverCar = -1;
let hoverSeat: SeatState | null = null;
let chosen: SeatState | null = null;
let yaw = 0, pitch = 0, yawT = 0, pitchT = 0;
let inside = 0, insideT = 0;
let journeyP = 0.17;
const filters = new Set<string>();

const rig = new Rig(camera, () => overviewPose(aspect(), light));
// start low on the water beside the nose; the opening flight pulls back to the whole train
{
  const start = introPose(aspect());
  rig.cam.position.copy(start.pos); rig.cam.quaternion.copy(start.quat);
  rig.cam.fov = start.fov; rig.cam.updateProjectionMatrix();
  rig.current = start;
}
aimSun(new THREE.Vector3(0, 0, 130), 106);

// ---------- interface ----------
const body = document.body;
const tip = $('.tip');
const consist = $('.consist-cars');
const order = [...cars.keys()].reverse(); // car 8 on the left, the front on the right

const swatch = (c: (typeof cars)[number]) => (c.cls === 'first' ? '#9a5431' : c.cls === 'atelier' ? '#5d3a4f' : c.cls === 'bistro' ? '#6e4b32' : '#2f5447');
const swatchHi = (c: (typeof cars)[number]) => (c.cls === 'first' ? '#e0875a' : c.cls === 'atelier' ? '#c07aa2' : c.cls === 'bistro' ? '#c89870' : '#5fb08f');
function plan(c: (typeof cars)[number], w = 100, h = 22, mine?: Seat) {
  const sx = (x: number) => ((x + CAR_HALF) / (CAR_HALF * 2)) * (w - 8) + 4;
  const sz = (z: number) => h / 2 + (z / 1.5) * (h / 2 - 3);
  const dark = w < 200;
  let s = `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="${h / 2.6}" fill="${dark ? 'rgba(255,255,255,.05)' : '#fff'}" stroke="${dark ? 'rgba(255,255,255,.16)' : 'rgba(21,23,26,.18)'}"/>`;
  if (c.cls === 'bistro') s += `<rect x="${sx(-5.7)}" y="${sz(-1.25)}" width="${sx(3.7) - sx(-5.7)}" height="4" rx="2" fill="${swatch(c)}"/>` + [0, 1, 2, 3].map((i) => `<circle cx="${sx(-6.9 + i * 4.6)}" cy="${sz(0.85)}" r="2" fill="#c9c2b4"/>`).join('');
  for (const t of c.seats) {
    const mineHere = mine && mine.car === t.car && mine.id === t.id;
    const k = w > 200 ? 2.2 : 1;
    s += `<rect x="${sx(t.x) - 1.3 * k}" y="${sz(t.z) - 1.6 * k}" width="${2.6 * k}" height="${3.2 * k}" rx="${0.8 * k}" fill="${mineHere ? '#3b4bff' : t.taken ? (dark ? 'rgba(255,255,255,.22)' : '#d6d0c6') : dark ? swatchHi(c) : swatch(c)}"/>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${s}</svg>`;
}
consist.innerHTML = order
  .map((i) => {
    const c = cars[i];
    const free = c.cls === 'bistro' ? 'Bistro' : `${freeIn(c)} free`;
    return `<li><button type="button" data-car="${i}" aria-label="Car ${c.n}, ${c.name}, ${free}"><span class="k"><b>${c.name}</b><span>${c.n}</span></span>${plan(c)}<span class="free">${free}</span></button></li>`;
  })
  .join('');

// on a narrow screen the strip scrolls; start it at the front of the train
requestAnimationFrame(() => { consist.scrollLeft = consist.scrollWidth; });
const stopsEl = $('.route-stops');
stopsEl.innerHTML = journey.stops.map((s) => `<li style="left:${s.at * 100}%"><span>${s.name.split(' ')[0]}</span></li>`).join('');
const tun = $('.route-tunnel');
tun.style.left = `${journey.tunnel[0] * 100}%`;
tun.style.width = `${(journey.tunnel[1] - journey.tunnel[0]) * 100}%`;

function setStage(s: Stage) {
  stage = s;
  body.dataset.stage = s;
  const idx = ['train', 'car', 'seat', 'hold'].indexOf(s);
  $$('.steps li').forEach((li, i) => { li.classList.toggle('on', i === idx); li.classList.toggle('done', i < idx); });
  hideTip();
}

function showTip(html: string) { tip.innerHTML = html; tip.classList.add('on'); }
function hideTip() { tip.classList.remove('on'); tipAnchor = null; }
let tipAnchor: (() => THREE.Vector3) | null = null;

function carTip(i: number) {
  const c = cars[i];
  const dot = `<i class="dot" style="background:${swatch(c)}"></i>`;
  if (c.cls === 'bistro') return `<p class="t1">${dot}Bistro <span class="mono">Car ${c.n}</span></p><p class="t2">Espresso, risotto, wine from Ticino</p><p class="t3"><span>${c.note}</span></p>`;
  return `<p class="t1">${dot}${c.name} <span class="mono">Car ${c.n}</span></p><p class="t2">${c.note}</p><p class="t3"><span><b>${freeIn(c)}</b> of ${c.seats.length} free</span><span>from <b>${chf(c.price)}</b></span></p>`;
}
function seatTip(s: Seat) {
  const c = cars[s.car - 1];
  if (s.taken) return `<p class="t1">${s.id} <span class="mono">Taken</span></p><p class="t2">${describe(s).slice(0, 2).join(' · ')}</p>`;
  return `<p class="t1">${s.id} <span class="mono">${chf(c.price)}</span></p><p class="t2">${describe(s).join(' · ')}</p>`;
}

function setHoverCar(i: number) {
  if (i === hoverCar) return;
  hoverCar = i;
  views.forEach((v, k) => { v.liftTarget = stage === 'train' && k === i ? 2.2 : 0; });
  $$('.consist-cars button').forEach((b) => b.classList.toggle('hot', Number(b.dataset.car) === i));
  if (i >= 0 && stage === 'train') {
    showTip(carTip(i));
    tipAnchor = () => new THREE.Vector3(0, 2.4, 0).applyMatrix4(views[i].group.matrixWorld);
  } else hideTip();
}

function setHoverSeat(s: SeatState | null) {
  if (s === hoverSeat) return;
  if (hoverSeat) { hoverSeat.hover = false; settle(hoverSeat); }
  hoverSeat = s;
  if (s) {
    s.hover = !s.seat.taken;
    settle(s);
    showTip(seatTip(s.seat));
    const v = views[ci];
    tipAnchor = () => new THREE.Vector3(s.seat.x - s.seat.facing * 0.3, 1.25 + s.lift, s.seat.z).applyMatrix4(v.group.matrixWorld);
  } else hideTip();
  body.classList.toggle('point', !!s && !s.seat.taken);
}

function matches(s: Seat) {
  for (const f of filters) {
    if (f === 'window' && !s.window) return false;
    if (f === 'aisle' && s.window) return false;
    if (f === 'forward' && s.facing !== 1) return false;
    if (f === 'table' && !s.table) return false;
    if (f === 'lake' && s.side !== 'lake') return false;
    if (f === 'mountain' && s.side !== 'mountain') return false;
    if (f === 'solo' && !s.solo) return false;
  }
  return true;
}
function applyFilters() {
  if (ci < 0) return;
  for (const s of views[ci].seats) { s.dim = filters.size > 0 && !matches(s.seat); settle(s); }
  $$('.chip').forEach((b) => b.setAttribute('aria-pressed', String(filters.has(b.dataset.f!))));
}

function fillCarHead() {
  const c = cars[ci];
  $('.carhead-n').innerHTML = `<i style="background:${swatch(c)}"></i>Car ${c.n} of 8`;
  $('.carhead-name').textContent = c.name;
  $('.carhead-note').innerHTML = c.cls === 'bistro'
    ? `${c.note}. Espresso, risotto and wine from Ticino. No seats to book.`
    : `${c.note}. <b>${freeIn(c)} of ${c.seats.length}</b> free, ${chf(c.price)}.`;
  ($('[data-car-step="1"]') as HTMLButtonElement).disabled = ci === cars.length - 1;
  ($('[data-car-step="-1"]') as HTMLButtonElement).disabled = ci === 0;
  $('.chip[data-f="solo"]').hidden = c.cls !== 'first';
  body.classList.toggle('bistro', c.cls === 'bistro');
  document.documentElement.style.setProperty('--seat', swatch(c));
}

// ---------- moving between stages ----------
function toTrain() {
  if (chosen) { chosen.selected = false; settle(chosen); chosen = null; }
  setHoverSeat(null);
  const from = ci;
  ci = -1;
  insideT = 0;
  setStage('train');
  hoverCar = -2; setHoverCar(-1);
  aimSun(new THREE.Vector3(0, 0, 130), 106);
  rig.fly(() => overviewPose(aspect(), light), { dur: 1.8, lift: from >= 0 ? 30 : 0, easing: ease.quint });
}

function toCar(i: number, from: Stage = stage) {
  const prev = ci;
  ci = i;
  setHoverCar(-1);
  setHoverSeat(null);
  views.forEach((v) => { v.liftTarget = 0; });
  if (chosen && from !== 'seat' && from !== 'hold') { chosen.selected = false; settle(chosen); chosen = null; }
  filters.clear();
  views.forEach((v, k) => { if (k !== i) for (const s of v.seats) { s.dim = false; settle(s); } });
  applyFilters();
  fillCarHead();
  insideT = 0;
  setStage('car');
  aimSun(frames[i].pos, 20);
  const opts = from === 'train'
    ? { dur: 1.9, lift: 18, easing: ease.quint }
    : from === 'seat' || from === 'hold'
      ? { dur: 1.5, lift: 4, easing: ease.quint, turnLate: 0.7 }
      : { dur: 1.15, lift: Math.abs(prev - i) * 6, easing: ease.inOut };
  rig.fly(() => carPose(i, aspect(), light), opts);
  views.forEach((v, k) => { v.inside.visible = k === i && false; });
}

function toSeat(s: SeatState, hop = false) {
  if (ci < 0 || !s) return;
  loadViews(light, renderer).then(() => { needs = 2; });
  if (chosen && chosen !== s) { chosen.selected = false; settle(chosen); }
  chosen = s;
  s.selected = true; s.hover = false;
  settle(s);
  setHoverSeat(null);
  yaw = yawT = 0; pitch = pitchT = 0;
  fillSeatBar();
  setStage('seat');
  insideT = 1;
  const v = views[ci];
  v.inside.visible = true;
  const target = () => seatPose(ci, s.seat, yaw, pitch, aspect());
  if (hop) {
    rig.fly(target, { dur: 0.75, lift: 0.15, easing: ease.inOut });
  } else {
    rig.fly(target, {
      dur: 2.1, easing: ease.quint, turnLate: 2.2,
      bend: (a, b) => {
        // drop down over the seat, then level out at eye height
        const over = b.pos.clone().add(new THREE.Vector3(0, 5, 0));
        return [a.pos.clone().lerp(over, 0.7), b.pos.clone().add(new THREE.Vector3(0, 1.6, 0))];
      },
    });
  }
  $('.look-hint').classList.remove('gone');
}

function toHold() {
  if (!chosen || ci < 0) return;
  const s = chosen.seat;
  setStage('hold');
  insideT = 0;
  const v = views[ci];
  void v;
  fillTicket();
  rig.fly(() => holdPose(ci, s, aspect(), light), { dur: 1.9, easing: ease.quint, turnLate: 0.6, bend: (a, b) => [a.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), b.pos.clone().add(new THREE.Vector3(0, 3, 0))] });
  placeBeacon(v, s);
  startClock();
}

// ---------- a marker over the held seat ----------
const beacon = new THREE.Group();
{
  const mat = new THREE.MeshBasicMaterial({ color: COLORS.accent, transparent: true, opacity: 0.9, depthWrite: false });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 3.2, 8).translate(0, 1.6 + 1.3, 0), mat);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 48).rotateX(-Math.PI / 2).translate(0, 0.02, 0), mat);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12).translate(0, 4.5, 0), mat);
  beacon.add(stem, ring, dot);
  beacon.visible = false;
  beacon.renderOrder = 3;
}
function placeBeacon(v: CarView, s: Seat) {
  v.group.add(beacon);
  beacon.position.set(s.x, 0, s.z);
  beacon.visible = true;
  beacon.scale.set(1, 0.001, 1);
}

// ---------- seat bar and ticket ----------
function fillSeatBar() {
  if (!chosen) return;
  const s = chosen.seat, c = cars[s.car - 1];
  $('.seatbar-car').textContent = `Car ${c.n} · ${c.name}`;
  $('.seatbar-seat').textContent = s.id;
  $('.seatbar-tags').innerHTML = describe(s).map((t) => `<li class="${t === 'Lake side' ? 'lake' : ''}">${t}</li>`).join('');
  $('.seatbar-price').textContent = chf(c.price);
  $('[data-hold]').textContent = `Hold ${s.id}`;
  $('.back-car').textContent = `Car ${c.n}`;
  updateRoute();
}
function updateRoute() {
  const p = journeyP;
  const stop = [...journey.stops].reverse().find((x) => x.at <= p + 1e-6) ?? journey.stops[0];
  $('.route-now b').textContent = stretchAt(p);
  $('.route-now span').textContent = `after ${stop.name} · ${stop.t}`;
  view.uSouth.value = smooth(0.44, 0.5, p);
  view.uTunnel.value = smooth(0.4, 0.412, p) * (1 - smooth(0.518, 0.53, p));
}

let clock = 0;
let clockTimer = 0;
function startClock() {
  clock = 600;
  clearInterval(clockTimer);
  const tick = () => { $('.ticket-clock').textContent = `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, '0')}`; clock = Math.max(0, clock - 1); };
  tick();
  clockTimer = window.setInterval(tick, 1000);
}
function fillTicket() {
  if (!chosen) return;
  const s = chosen.seat, c = cars[s.car - 1];
  $('.ticket-seat').textContent = s.id;
  $('.ticket-car').textContent = `Car ${c.n} · ${c.name}${s.cabin ? ` · Cabin ${s.cabin}` : ''}`;
  const facts: [string, string][] = [
    ['Date', journey.date], ['Duration', journey.duration],
    ['Seat', s.window ? 'Window' : 'Aisle'], ['Facing', s.facing === 1 ? 'Forward' : 'Backward'],
    ['View', s.side === 'lake' ? 'Lake side' : 'Mountain side'], ['Table', s.table ? 'Yes' : 'No'],
  ];
  $('.ticket-facts').innerHTML = facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('.ticket-plan').outerHTML = plan(c, 330, 46, s).replace('<svg', '<svg class="ticket-plan" aria-hidden="true"');
  $('.ticket-price').textContent = chf(c.price);
}

// ---------- picking ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const inv = new THREE.Matrix4();
const local = new THREE.Ray();
const hitP = new THREE.Vector3();
const box = new THREE.Box3();

function pickCar(): number {
  ray.setFromCamera(ndc, camera);
  let best = -1, bd = Infinity;
  views.forEach((v, i) => {
    inv.copy(v.group.matrixWorld).invert();
    local.copy(ray.ray).applyMatrix4(inv);
    if (local.intersectBox(v.hit, hitP)) {
      const d = hitP.applyMatrix4(v.group.matrixWorld).distanceTo(camera.position);
      if (d < bd) { bd = d; best = i; }
    }
  });
  return best;
}
function pickSeat(): SeatState | null {
  if (ci < 0) return null;
  const v = views[ci];
  ray.setFromCamera(ndc, camera);
  inv.copy(v.group.matrixWorld).invert();
  local.copy(ray.ray).applyMatrix4(inv);
  let best: SeatState | null = null, bd = Infinity;
  for (const s of v.seats) {
    const t = s.seat;
    const back = t.facing === 1 ? [t.x - 0.42, t.x + 0.3] : [t.x - 0.3, t.x + 0.42];
    box.min.set(back[0], 0, t.z - t.width / 2);
    box.max.set(back[1], 1.25 + s.lift, t.z + t.width / 2);
    if (local.intersectBox(box, hitP)) {
      const d = hitP.distanceToSquared(local.origin);
      if (d < bd) { bd = d; best = s; }
    }
  }
  return best;
}

// ---------- input ----------
let down: { x: number; y: number; t: number; yaw: number; pitch: number } | null = null;
let dragged = false;
canvas.addEventListener('pointermove', (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  rig.sway.set(ndc.x, ndc.y);
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 6) dragged = true;
    if (stage === 'seat' && dragged) {
      const k = (coarse ? 2.6 : 2.0) / innerWidth * (camera.fov / 64);
      yawT = clamp(down.yaw + dx * k * 1.4, -1.9, 1.9);
      pitchT = clamp(down.pitch + dy * k, -0.55, 0.5);
      $('.look-hint').classList.add('gone');
    }
    return;
  }
  if (coarse || rig.busy) return;
  if (stage === 'train') {
    const i = pickCar();
    setHoverCar(i);
    body.classList.toggle('point', i >= 0);
  } else if (stage === 'car') {
    setHoverSeat(pickSeat());
    if (!hoverSeat) {
      const i = pickCar();
      body.classList.toggle('point', i >= 0 && i !== ci);
    }
  }
});
canvas.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: yawT, pitch: pitchT };
  dragged = false;
  canvas.setPointerCapture(e.pointerId);
  if (stage === 'seat') body.classList.add('grabbing');
});
canvas.addEventListener('pointerup', (e) => {
  const was = down;
  down = null;
  body.classList.remove('grabbing');
  if (!was || dragged || rig.busy) return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (stage === 'train') {
    const i = pickCar();
    if (i < 0) return;
    if (coarse && hoverCar !== i) { setHoverCar(i); return; } // first tap shows the carriage, the second goes in
    toCar(i);
  } else if (stage === 'car') {
    const s = pickSeat();
    if (s) {
      if (s.seat.taken) { setHoverSeat(s); return; }
      if (coarse && hoverSeat !== s) { setHoverSeat(s); return; }
      toSeat(s);
      return;
    }
    const i = pickCar();
    if (i >= 0 && i !== ci) toCar(i);
    else setHoverSeat(null);
  }
});
canvas.addEventListener('pointerleave', () => { rig.sway.set(0, 0); if (!down && stage === 'train') setHoverCar(-1); });

consist.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b && !rig.busy) toCar(Number(b.dataset.car));
});
consist.addEventListener('pointerover', (e) => {
  const b = (e.target as Element).closest('button');
  if (b && stage === 'train') setHoverCar(Number(b.dataset.car));
});
consist.addEventListener('pointerleave', () => { if (stage === 'train') setHoverCar(-1); });
consist.addEventListener('focusin', (e) => {
  const b = (e.target as Element).closest('button');
  if (b && stage === 'train') setHoverCar(Number(b.dataset.car));
});

$$('[data-to]').forEach((b) => b.addEventListener('click', () => {
  if (rig.busy) return;
  const to = b.dataset.to;
  if (to === 'train') toTrain();
  if (to === 'car' && ci >= 0) toCar(ci);
}));
$('.brand').addEventListener('click', (e) => { e.preventDefault(); if (stage !== 'train' && stage !== 'intro' && !rig.busy) toTrain(); });
$$('[data-car-step]').forEach((b) => b.addEventListener('click', () => {
  if (rig.busy) return;
  const n = ci + Number(b.dataset.carStep);
  if (n >= 0 && n < cars.length) toCar(n);
}));
$$('.chip').forEach((b) => b.addEventListener('click', () => {
  const f = b.dataset.f!;
  const pair: Record<string, string> = { window: 'aisle', aisle: 'window', lake: 'mountain', mountain: 'lake' };
  if (filters.has(f)) filters.delete(f);
  else { filters.add(f); if (pair[f]) filters.delete(pair[f]); }
  applyFilters();
}));
$('[data-hold]').addEventListener('click', () => { if (!rig.busy) toHold(); });
$('[data-pay]').addEventListener('click', (e) => {
  const b = e.currentTarget as HTMLButtonElement;
  b.textContent = 'Payment is not part of this concept';
  setTimeout(() => { b.textContent = 'Continue to payment'; }, 2200);
});
const range = $<HTMLInputElement>('.route-track input');
range.value = String(journeyP * 1000);
range.addEventListener('input', () => { journeyP = Number(range.value) / 1000; updateRoute(); });

function hop(dir: string) {
  if (!chosen || ci < 0 || rig.busy) return;
  const s = chosen.seat;
  const f = s.facing;
  const d = dir === 'row1' ? [f, 0] : dir === 'row-1' ? [-f, 0] : dir === 'col1' ? [0, f] : [0, -f];
  let best: SeatState | null = null, bs = Infinity;
  for (const t of views[ci].seats) {
    if (t === chosen || t.seat.taken) continue;
    const rx = t.seat.x - s.x, rz = t.seat.z - s.z;
    const along = rx * d[0] + rz * d[1];
    if (along < 0.15) continue;
    const lat = Math.abs(rx * d[1] - rz * d[0]);
    const score = along + lat * 2.5;
    if (score < bs) { bs = score; best = t; }
  }
  if (best) toSeat(best, true);
}
$$('[data-hop]').forEach((b) => b.addEventListener('click', () => hop(b.dataset.hop!)));

addEventListener('keydown', (e) => {
  if ((e.target as Element).closest('input')) return;
  if (e.key === 'Escape' && !rig.busy) {
    if (stage === 'car') toTrain();
    else if (stage === 'seat' || stage === 'hold') toCar(ci);
  }
  if (stage === 'seat') {
    const k: Record<string, string> = { ArrowUp: 'row1', ArrowDown: 'row-1', ArrowLeft: 'col-1', ArrowRight: 'col1' };
    if (k[e.key]) { e.preventDefault(); hop(k[e.key]); }
  } else if (stage === 'car' && !rig.busy) {
    // a seat cursor: arrows move it across the plan as seen on screen, Enter sits down
    const seats = views[ci].seats;
    if (!seats.length) return;
    const dirs: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dirs[e.key]) {
      e.preventDefault();
      const from = hoverSeat ?? null;
      if (!from) { setHoverSeat(seats.find((t) => !t.seat.taken) ?? seats[0]); return; }
      const [dx, dz] = dirs[e.key];
      let best: SeatState | null = null, bs = Infinity;
      for (const t of seats) {
        if (t === from) continue;
        const rx = t.seat.x - from.seat.x, rz = t.seat.z - from.seat.z;
        const along = rx * dx + rz * dz;
        if (along < 0.1) continue;
        const score = along + Math.abs(rx * dz - rz * dx) * 3;
        if (score < bs) { bs = score; best = t; }
      }
      if (best) setHoverSeat(best);
    }
    if (e.key === 'Enter' && hoverSeat && !hoverSeat.seat.taken) toSeat(hoverSeat);
  }
});

// ---------- car numbers floating over the train ----------
const labelsEl = $('.labels');
labelsEl.innerHTML = cars.map((c) => `<p class="label" data-car="${cars.indexOf(c)}"><b>${String(c.n).padStart(2, '0')}</b><span>${c.name}</span></p>`).join('');
const labelEls = $$<HTMLElement>('.label', labelsEl);
const placed: [number, number][] = [];
let titleBottom = 0;
function placeLabels() {
  if (stage !== 'train' && stage !== 'intro') return;
  placed.length = 0;
  // nearest first; a label that would sit on top of a nearer one stays hidden
  const order = views.map((v, i) => [i, v.group.position.distanceToSquared(camera.position)] as const).sort((a, b) => a[1] - b[1]);
  for (const [i] of order) {
    const v = views[i], c = cars[i];
    const off = c.nose === 'front' ? -NOSE / 2 : c.nose === 'rear' ? NOSE / 2 : 0;
    v3.set(off * 0.4, 3.2, 0).applyMatrix4(v.group.matrixWorld).project(camera);
    const x = ((v3.x + 1) / 2) * innerWidth, y = ((1 - v3.y) / 2) * innerHeight;
    const clash = placed.some(([px, py]) => Math.abs(px - x) < 64 && Math.abs(py - y) < 34) || v3.z > 1 || y < titleBottom;
    if (!clash) placed.push([x, y]);
    labelEls[i].style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    labelEls[i].classList.toggle('hot', i === hoverCar);
    labelEls[i].classList.toggle('hide', clash);
  }
}

// ---------- labels that follow the model ----------
const tags = { lake: $('.side-lake'), mtn: $('.side-mtn'), dir: $('.side-dir') };
const v3 = new THREE.Vector3();
function place(el: HTMLElement, p: THREE.Vector3) {
  v3.copy(p).project(camera);
  const on = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
  el.style.transform = `translate(${((v3.x + 1) / 2) * innerWidth}px, ${((1 - v3.y) / 2) * innerHeight}px) translate(-50%, -50%)`;
  return on;
}
function placeTags() {
  if (ci < 0 || stage !== 'car' || rig.busy) { for (const t of Object.values(tags)) t.classList.remove('on'); return; }
  const g = views[ci].group.matrixWorld;
  const c = cars[ci];
  const front = CAR_HALF + (c.nose === 'front' ? NOSE : 0) + 2.2;
  tags.lake.classList.toggle('on', place(tags.lake, new THREE.Vector3(5, -1.2, 2.6).applyMatrix4(g)));
  tags.mtn.classList.toggle('on', place(tags.mtn, new THREE.Vector3(5, 2.6, -1.9).applyMatrix4(g)));
  tags.dir.classList.toggle('on', place(tags.dir, new THREE.Vector3(front, 0.2, 0).applyMatrix4(g)));
}

// ---------- size ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  const pr = renderer.getPixelRatio();
  post.setSize(Math.floor(w * pr), Math.floor(h * pr));
  mirror?.setSize(w * pr, h * pr);
  // turn the dawn picture to sit behind the train as seen in the opening
  const o = overviewPose(w / h, light);
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quat);
  sky.uAz.value = Math.atan2(f.x, -f.z);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  titleBottom = $('.intro').getBoundingClientRect().bottom + 30;
  needs = 3;
}
let needs = 3;
addEventListener('resize', resize);
resize();

// ---------- loop ----------
let last = performance.now();
let time = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  time += dt;

  yaw += (yawT - yaw) * (1 - Math.exp(-dt * 9));
  pitch += (pitchT - pitch) * (1 - Math.exp(-dt * 9));
  const flying = rig.busy;
  const prevPos = camera.position.clone(), prevQ = camera.quaternion.clone();
  rig.swayAmount = stage === 'seat' ? 0 : stage === 'train' ? 1 : 0.6;
  rig.update(dt);
  const camMoved = prevPos.distanceToSquared(camera.position) > 1e-10 || 1 - Math.abs(prevQ.dot(camera.quaternion)) > 1e-10;

  // inside the car: windows wake up while the camera drops through the roof line
  if (stage === 'seat' && rig.flight) {
    const f = rig.flight;
    insideT = smooth(0.45, 0.85, f.t) || (f.dur < 1 ? 1 : 0);
  }
  if (stage === 'seat' && !rig.flight) insideT = 1;
  if (stage !== 'seat') insideT = 0;
  inside += (insideT - inside) * (1 - Math.exp(-dt * (insideT > inside ? 14 : 6)));
  if (Math.abs(insideT - inside) < 1e-3) inside = insideT;
  view.uInside.value = inside;
  // inside a car the cabin's own light takes over from the dawn
  // (part of the way when looking at one car, so the seat colours read true)
  const warmT = stage === 'seat' ? Math.max(inside, 0.6) : stage === 'car' || stage === 'hold' ? 0.6 : 0;
  warm += (warmT - warm) * (1 - Math.exp(-dt * 2.5));
  hemi.color.copy(DAWN_SKY).lerp(CABIN, warm);
  hemi.groundColor.copy(DAWN_GROUND).lerp(CABIN_FLOOR, warm);
  hemi.intensity = THREE.MathUtils.lerp(0.7, 1.05, warm);
  scene.environmentIntensity = THREE.MathUtils.lerp(envDawn, 0.12, warm);
  rim.intensity = 0.9 * (1 - warm);
  // in the tunnel no daylight reaches the seats: the cabin is lit by its own strips
  const dark = stage === 'seat' ? view.uTunnel.value * inside : 0;
  sun.intensity = 2.6 * (1 - 0.82 * dark);
  hemi.intensity *= 1 - 0.3 * dark;
  hemi.color.lerp(TUNNEL_CABIN, dark);
  views.forEach((v, k) => { v.inside.visible = k === ci && inside > 0.02; });
  view.uTime.value = time;

  if (beacon.visible) {
    if (stage !== 'hold') beacon.visible = false;
    else if (beacon.scale.y < 1) beacon.scale.y = Math.min(1, beacon.scale.y + dt * (rig.busy ? 0.25 : 1.6));
  }
  // once you are sitting, your own seat is around you, not in front of you: hide it, bring it back when you leave
  const self = stage === 'seat' && chosen && (!rig.flight || rig.flight.t > 0.9) ? chosen : null;
  if (self !== hiddenSeat) {
    for (const st of [hiddenSeat, self]) if (st) { st.hidden = st === self; st.vel = st.vel || 1e-9; }
    hiddenSeat = self;
  }
  const moving = stepTrain(views, dt) || (beacon.visible && beacon.scale.y < 1);
  if (moving) renderer.shadowMap.needsUpdate = true;

  if (tipAnchor && tip.classList.contains('on')) {
    v3.copy(tipAnchor()).project(camera);
    tip.style.left = `${((v3.x + 1) / 2) * innerWidth}px`;
    tip.style.top = `${((1 - v3.y) / 2) * innerHeight}px`;
  }
  placeTags();

  placeLabels();
  const animating = Math.abs(warm - (stage === 'seat' ? Math.max(inside, 0.6) : stage === 'car' || stage === 'hold' ? 0.6 : 0)) > 0.002 || flying || moving || camMoved || stage === 'seat' || inside > 0 || needs > 0 || Math.abs(yawT - yaw) > 1e-4;
  // the water keeps breathing at half rate when nothing else moves
  idleTick = (idleTick + 1) % 2;
  if (!animating && (stage === 'seat' || idleTick)) return;
  (world.water.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
  needs = Math.max(0, needs - 1);

  const u = post.mat.uniforms;
  u.uFocus.value = rig.current.focus;
  u.uAperture.value = light || reduced ? 0 : rig.current.aperture;
  u.uBlur.value = light || reduced ? 0 : 1;
  u.uExposure.value = THREE.MathUtils.lerp(1, 1.12, inside);
  if (mirror && stage !== 'seat') mirror.render(renderer, scene, camera);
  post.render(scene, camera, time);
}
let idleTick = 0;
let hiddenSeat: SeatState | null = null;

// ---------- start ----------
async function start() {
  const veil = $<HTMLElement>('.veil-line');
  veil.style.setProperty('--p', '0.3');
  // the dawn behind everything, and in every reflection
  const dawn = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL.replace(/^\.\//, '../')}linea/dawn${light ? '-s' : ''}.webp`);
  dawn.colorSpace = THREE.SRGBColorSpace;
  dawn.mapping = THREE.EquirectangularReflectionMapping;
  sky.tSky.value = dawn;
  scene.environment = pmrem.fromEquirectangular(dawn).texture;
  envDawn = 0.55;
  scene.environmentIntensity = envDawn;
  veil.style.setProperty('--p', '0.5');
  // modelled seats on laptops and desktops; phones keep the light code-made ones
  if (!light && !params.has('simple')) {
    // the three seats made with Higgsfield, one per class, each instanced across its carriages
    const kinds: [string, string, number][] = [['seat-first', 'first', 0.6], ['seat-standard', 'standard', 0.48], ['seat-atelier', 'atelier', 0.62]];
    await Promise.all(kinds.map(async ([file, cls, width]) => {
      try {
        const seat = await loadSeatModel(file, width, renderer);
        applySeatModel(views, cls, seat.geometry, seat.material);
      } catch (e) { console.warn('seat model', file, e); }
    }));
  }
  views.forEach((v) => { v.inside.visible = true; });
  await renderer.compileAsync(scene, camera);
  views.forEach((v) => { v.inside.visible = false; });
  veil.style.setProperty('--p', '0.7');
  renderer.shadowMap.needsUpdate = true;
  mirror?.render(renderer, scene, camera);
  post.render(scene, camera, 0);
  veil.style.setProperty('--p', '1');
  requestAnimationFrame(frame);
  setTimeout(() => {
    setStage('train');
    rig.fly(() => overviewPose(aspect(), light), {
      dur: reduced ? 0.01 : 4.2, easing: ease.inOut, turnLate: 0.9,
      // rise off the water beside the nose and drift back until the whole train is in the picture
      bend: (a, b) => [a.pos.clone().add(new THREE.Vector3(0, 3, 0)), b.pos.clone().lerp(a.pos, 0.35).add(new THREE.Vector3(0, 10, 0))],
      // the window views are only needed inside a car: fetch them once the opening shot has landed
      done: () => { setTimeout(() => loadViews(light, renderer).then(() => { needs = 2; }), 400); },
    });
  }, 250);

}
start();

// In development the server is shared with other projects: a reload caused by one of their files is declined,
// so working on them does not throw this page back to its opening. (The client awaits these listeners; a
// promise that never settles cancels the reload.)
if (import.meta.hot) {
  import.meta.hot.on('vite:beforeFullReload', ((p: { triggeredBy?: string }) => {
    const by = p?.triggeredBy ?? '';
    if (by && !by.includes('/site/linea/')) return new Promise(() => {});
  }) as never);
}

// for checks from the console
Object.assign(window, { __linea: { mirror, rig, views, cars, toCar, toSeat, toTrain, toHold, hop, get stage() { return stage; }, get ci() { return ci; }, renderer, scene, camera, post, COLORS } });
