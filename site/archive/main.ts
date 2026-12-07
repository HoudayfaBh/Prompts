// THE ARCHIVE. A hall of five leaning walls; every work the studio has made is a lit panel in its own niche.
// Point at the stone and the panels lean out; choose one and it leaves the wall and comes down to you.
import * as THREE from 'three';
import { World, type Loose } from './world';
import { CELLS, SHELLS, PW, PH, SLAB_IN, SLAB_T, PLINTH, PITCH, OH, ROOF_Y, trace } from './forms';
import { WORKS, TOUR } from './data';
import { hang } from './plan';
import { ART } from './art';

const RAD = Math.PI / 180;
const query = new URLSearchParams(location.search);
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}archive/${k}`;
const $ = <T extends HTMLElement = HTMLElement>(q: string, at: ParentNode = document) => at.querySelector(q) as T;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** Leaves gently, then a long glide in. */
const glide = (t: number) => smoother(Math.pow(clamp(t), 0.78));
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const two = (n: number) => String(n).padStart(2, '0');
const V = THREE.Vector3;

const coarse = matchMedia('(pointer: coarse)').matches;
const lite = query.has('lite') || (coarse && Math.min(screen.width, screen.height) < 820);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const body = document.body;
const canvas = $<HTMLCanvasElement>('#gl');

// ------------------------------------------------------------------ what hangs where
const { slot: SLOT, cells: HANG } = hang(SHELLS, WORKS);
const HOME = HANG.map((c) => c[0]);
const LAYER: number[] = [];
{ let n = 0; HANG.forEach((cells) => cells.forEach((id) => { LAYER[id] = n++; })); }
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
const wallOf = (w: number) => CELLS[HOME[w]].shell;

// the walk: the hall, nine works, then every work at once
type Stop = { kind: 'hall' } | { kind: 'work'; w: number } | { kind: 'index' };
const STOPS: Stop[] = [{ kind: 'hall' }, ...TOUR.map((s) => ({ kind: 'work' as const, w: WORKS.findIndex((x) => x.slug === s) })), { kind: 'index' }];
const rank = (s: Stop) => (s.kind === 'hall' ? -1 : s.kind === 'index' ? 1e6 : s.w);

// ------------------------------------------------------------------ loading
const veil = $('.veil');
let loaded = 0, toLoad = 0;
const track = <T>(p: Promise<T>) => { toLoad++; return p.then((v) => { loaded++; veil.style.setProperty('--p', (loaded / toLoad).toFixed(3)); return v; }); };
const picture = (url: string) => new Promise<HTMLImageElement>((ok, fail) => { const im = new Image(); im.decoding = 'async'; im.onload = () => ok(im); im.onerror = () => fail(new Error(url)); im.src = url; });
const textures = new THREE.TextureLoader();

const PER = 40, COLS = 5, TW = 384, TH = 240;
const sheetCount = Math.ceil(CELLS.length / PER);
const stoneP = track(textures.loadAsync(src('stone.webp')));
const lightP = track(fetch(src('light.bin')).then((r) => r.arrayBuffer()));
const menP = track(textures.loadAsync(src('men.webp')));
const sheetsP = Array.from({ length: sheetCount }, (_, i) => track(picture(src(`t-${i}.webp`))));
const fontsP = Promise.race([Promise.all([document.fonts.load('700 120px "Alumni Sans"'), document.fonts.load('italic 400 20px "Spectral"')]), new Promise((r) => setTimeout(r, 2500))]);

const stone = await stoneP;
stone.wrapS = stone.wrapT = THREE.MirroredRepeatWrapping; stone.colorSpace = THREE.NoColorSpace; stone.anisotropy = 8;
await fontsP;

// the years, set into the floor in bronze in front of each wall
const marksCanvas = document.createElement('canvas'); marksCanvas.width = 1024; marksCanvas.height = 1280;
{
  const g = marksCanvas.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1280);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 300px "Alumni Sans", "Arial Narrow", sans-serif';
  if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = '26px';
  SHELLS.forEach((s, i) => g.fillText(String(s.year), 512 + 13, i * 256 + 136));
}
const marks = new THREE.CanvasTexture(marksCanvas);
marks.colorSpace = THREE.NoColorSpace; marks.generateMipmaps = true; marks.minFilter = THREE.LinearMipmapLinearFilter; marks.anisotropy = 8; marks.flipY = false;
const markAt = SHELLS.map((s) => {
  const a = (s.a0 + s.a1) / 2 * RAD, r = s.R - 15 - s.R * 0.035;
  return new THREE.Vector4(s.cx + Math.cos(a) * r, s.cz + Math.sin(a) * r, a + Math.PI / 2, 5.5 + s.R * 0.045);
});

const world = new World(canvas, { lite, layers: CELLS.length, stone, stoneAvg: new V(0.7913, 0.6559, 0.4931), marks, markAt });
const cam = world.camera;
CELLS.forEach((c) => world.setCellLayer(c.id, LAYER[c.id]));

// ------------------------------------------------------------------ the camera
interface Pose { p: THREE.Vector3; yaw: number; pitch: number; fov: number; sx: number; sy: number }
const copyPose = (a: Pose): Pose => ({ p: a.p.clone(), yaw: a.yaw, pitch: a.pitch, fov: a.fov, sx: a.sx, sy: a.sy });
const aim = (p: THREE.Vector3, at: THREE.Vector3, fov: number, sx = 0, sy = 0): Pose => {
  const d = at.clone().sub(p).normalize();
  return { p: p.clone(), yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(d.y), fov, sx, sy };
};
let aspect = innerWidth / innerHeight;
const upright = () => aspect < 1;
const hallPose = () => (upright() ? aim(new V(2, 1.7, -24), new V(0, 50, -150), 62) : aim(new V(2, 1.7, 34), new V(0, 23, -60), 50));
const ipQ = query.get('ip')?.split(',').map(Number);
const indexPose = () => (ipQ ? aim(new V(ipQ[0], ipQ[1], ipQ[2]), new V(ipQ[3], ipQ[4], ipQ[5]), ipQ[6], 0, ipQ[7]) : upright() ? aim(new V(1, 40, -4), new V(-4, 52, -160), 100, 0, 0.62) : aim(new V(1, 40, -4), new V(-4, 56, -160), 76, 0, 0.46));

const hitInfo = { shell: 0, outer: false, floor: false, y: 0, kind: 0 };
// The list is read from the middle of the hall, where every wall shows its face: the head turns to the work that is named.
const looks = new Map<number, { yaw: number; pitch: number; step: THREE.Vector3; seen: number; of: number }>();
function lookFor(w: number) {
  const key = w * 2 + (upright() ? 1 : 0);
  const had = looks.get(key); if (had) return had;
  const p0 = indexPose().p, ids = HANG[w], m = new V(), d = new V(), p = new V();
  for (const id of ids) { const o = CELLS[id].o; m.x += o[0] / ids.length; m.y += o[1] / ids.length; m.z += o[2] / ids.length; }
  const to = new V(m.x - p0.x, 0, m.z - p0.z), far = to.length(); to.divideScalar(far);
  const across = new V(-to.z, 0, to.x), look = { yaw: 0, pitch: 0, step: new V(), seen: -1, of: ids.length };
  // a short step towards the work; a step to one side as well when the end of a nearer wall stands in the way
  for (const side of [0, 14, -14, 28, -28, 42, -42, 56, -56]) {
    const step = to.clone().multiplyScalar(Math.min(14, far * 0.12)).addScaledVector(across, side);
    p.copy(p0).add(step);
    if (!room(p, 6)) continue;
    let seen = 0;
    for (const id of ids) {
      const { o, t } = CELLS[id]; let whole = true;
      for (const e of [-5.4, 0, 5.4]) {   // both ends of the panel, not only its middle
        d.set(o[0] + t[0] * e - p.x, o[1] + t[1] * e - p.y, o[2] + t[2] * e - p.z);
        const L = d.length(); d.divideScalar(L);
        if (trace(p.x, p.y, p.z, d.x, d.y, d.z, 0.5) < L - 2.5) whole = false;
      }
      if (whole) seen++;
    }
    if (seen > look.seen) {
      d.copy(m).sub(p).normalize();
      look.seen = seen; look.step = step; look.yaw = Math.atan2(-d.x, -d.z); look.pitch = Math.asin(d.y);
      if (seen === ids.length) break;
    }
  }
  looks.set(key, look); return look;
}
/** Is there this much open air around a point? */
function room(p: THREE.Vector3, r: number) {
  if (p.y < 0.5) return false;
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (trace(p.x, p.y, p.z, Math.cos(a), 0, Math.sin(a), 0.01) < r) return false; }
  return true;
}
const bez = (a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number, out = new V()) => {
  const k = 1 - t; return out.set(k * k * a.x + 2 * k * t * c.x + t * t * b.x, k * k * a.y + 2 * k * t * c.y + t * t * b.y, k * k * a.z + 2 * k * t * c.z + t * t * b.z);
};
function clearWay(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3) {
  const prev = a.clone(), q = new V(), d = new V();
  for (let i = 1; i <= 26; i++) {
    bez(a, c, b, i / 26, q); d.copy(q).sub(prev);
    const L = d.length();
    if (L > 1e-3) {
      d.divideScalar(L);
      const t = trace(prev.x, prev.y, prev.z, d.x, d.y, d.z, 0.01, hitInfo);
      if (t < L + 3.5 && !hitInfo.floor) return false;
    }
    if (i < 26 && q.y < 0.8) return false;
    prev.copy(q);
  }
  return true;
}
/** A way from a to b that passes through no stone: straight if it can, else round by the middle of the court, else over the top. */
function route(a: THREE.Vector3, b: THREE.Vector3) {
  const mid = a.clone().add(b).multiplyScalar(0.5), hub = new V(0, mid.y, 6);
  const under = (y: number) => Math.min(y, ROOF_Y - 14);         // never through the roof
  const tries = [mid, ...[0.45, 0.9, 1.4, 2, 2.6].map((k) => mid.clone().lerp(hub, k)), mid.clone().setY(under(mid.y + 40)), hub.clone().setY(under(mid.y + 60)), hub.clone().setY(under(mid.y + 120))];
  for (const c of tries) if (clearWay(a, c, b)) return c;
  return hub;
}

interface Stand { pose: Pose; at: THREE.Vector3; q: THREE.Quaternion }
const stands = new Map<number, Stand>();
const basis = new THREE.Matrix4(), euler = new THREE.Euler();
/** Where to stand for a cell, and where its panel comes to rest in front of you. */
function standFor(id: number): Stand {
  const have = stands.get(id); if (have) return have;
  const c = CELLS[id], o = new V(...c.o), nh = new V(c.n[0], 0, c.n[2]).normalize();
  const up = upright(), fov = up ? 58 : 42, th = Math.tan(fov / 2 * RAD), tw = th * aspect;
  // on the screen: the niche it came from, and the panel itself
  const cell = up ? [0.5, 0.1] : [0.625, 0.4], slab = up ? [0.5, 0.315] : [0.29, 0.52], wide = up ? 0.84 : clamp(0.41 * 1.78 / aspect, 0.36, 0.5);
  const D = PW / (wide * 2 * tw);
  const tx = (cell[0] - 0.5) * 2 * tw, ty = (0.5 - cell[1]) * 2 * th;
  const rise = clamp((o.y - 12) / 16);                          // above the first row the view tips down, to keep the floor in it
  const want = (up ? lerp(2, -9, rise) : lerp(8, -12.5, rise)) * RAD;
  const along = new V(c.t[0], 0, c.t[2]).normalize(), slip = up ? 0 : -0.26;   // stand a little to one side, so the wall runs away from you
  let best: Stand | null = null;
  for (const d of [44, 39, 34, 29, 25, 21]) {
    const y = Math.max(2, o.y - d * Math.tan(want + Math.atan(ty)));
    const p = new V(o.x + nh.x * d * Math.cos(slip) + along.x * d * Math.sin(slip), y, o.z + nh.z * d * Math.cos(slip) + along.z * d * Math.sin(slip));
    const dir = o.clone().sub(p), dist = dir.length(); dir.divideScalar(dist);
    const yaw = Math.atan2(-dir.x, -dir.z) + Math.atan(tx), pitch = Math.asin(dir.y) - Math.atan(ty);
    const q = new THREE.Quaternion().setFromEuler(euler.set(pitch, yaw, 0, 'YXZ'));
    const at = new V((slab[0] - 0.5) * 2 * tw * D, (0.5 - slab[1]) * 2 * th * D, -D).applyQuaternion(q).add(p);
    if (at.y < PH / 2 + 0.7) at.y = PH / 2 + 0.7;
    const s: Stand = { pose: { p, yaw, pitch, fov, sx: 0, sy: 0 }, at, q: q.clone().multiply(new THREE.Quaternion().setFromEuler(euler.set(0, up ? 0 : 0.15, 0))) };
    best ??= s;
    if (trace(p.x, p.y, p.z, dir.x, dir.y, dir.z, 0.5) < dist - 2.5) continue;
    if (!room(p, 7) || !room(at, 7.5)) continue;
    best = s; break;
  }
  stands.set(id, best!);
  return best!;
}

let pose = hallPose();
interface Flight { a: Pose; b: Pose; c: THREE.Vector3; t: number; dur: number; ease: (t: number) => number }
let flight: Flight | null = null;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
function fly(to: Pose, dur = 0, ease = glide) {
  // whatever the head had turned to in the list is where this trip starts from
  pose.p.add(lean); pose.yaw += pan.yaw; pose.pitch += pan.pitch; lean.set(0, 0, 0); pan.yaw = pan.pitch = pan.vy = pan.vp = 0;
  const a = copyPose(pose), b = copyPose(to);
  b.yaw = a.yaw + wrap(b.yaw - a.yaw);
  const c = route(a.p, b.p);
  const len = (a.p.distanceTo(c) + c.distanceTo(b.p) + a.p.distanceTo(b.p)) / 2;
  flight = { a, b, c, t: 0, dur: still ? 0.01 : dur || clamp(2.3 + len / 170 + Math.abs(b.yaw - a.yaw) * 0.32, 2.7, 3.9), ease };
}
const par = { x: 0, y: 0, roll: 0 };
const lean = new V(), leanTo = new V();     // in the list view a step towards the work that is named,
const pan = { yaw: 0, pitch: 0, vy: 0, vp: 0 };   // and the turn of the head to it: a spring, so it starts as softly as it stops
let lastYaw = pose.yaw;
function setCamera(dt: number) {
  if (flight) {
    flight.t = Math.min(1, flight.t + dt / flight.dur);
    const { a, b, c } = flight, e = flight.ease(flight.t);
    bez(a.p, c, b.p, e, pose.p);
    pose.yaw = lerp(a.yaw, b.yaw, e); pose.pitch = lerp(a.pitch, b.pitch, e); pose.fov = lerp(a.fov, b.fov, e);
    pose.sx = lerp(a.sx, b.sx, e); pose.sy = lerp(a.sy, b.sy, e);
    if (flight.t >= 1) flight = null;
  }
  // the head follows the hand a little; more in the hall, hardly at all once a work is in front of you
  const amp = mode === 'hall' ? [5.5, 3] : mode === 'index' ? [2.2, 1.2] : [1.3, 0.8];
  const k = damp(2.4, dt);
  par.x += (-ptr.nx * amp[0] * RAD - par.x) * k; par.y += (ptr.ny * amp[1] * RAD - par.y) * k;
  leanTo.set(0, 0, 0);
  let toYaw = 0, toPitch = 0;
  if (mode === 'index' && listWork >= 0 && !flight) {
    const l = lookFor(listWork), off = wrap(l.yaw - pose.yaw);
    toYaw = Math.sign(off) * Math.max(0, Math.abs(off) - 9 * RAD); toPitch = (l.pitch - pose.pitch) * 0.8;   // near enough to the middle, not pinned to it
    leanTo.copy(l.step);
  }
  {
    const h = Math.min(dt, 1 / 30), w = 2.3, goal = pan.yaw + wrap(toYaw - pan.yaw);   // the short way round
    pan.vy += (w * w * (goal - pan.yaw) - 2 * w * pan.vy) * h; pan.yaw += pan.vy * h;
    pan.vp += (w * w * (toPitch - pan.pitch) - 2 * w * pan.vp) * h; pan.pitch += pan.vp * h;
    if (pan.yaw > Math.PI) pan.yaw -= 2 * Math.PI; else if (pan.yaw < -Math.PI) pan.yaw += 2 * Math.PI;
  }
  const yawNow = pose.yaw + pan.yaw + par.x;
  const turn = dt > 0 ? wrap(yawNow - lastYaw) / dt : 0; lastYaw = yawNow;
  par.roll += (clamp(turn * 0.035, -0.03, 0.03) - par.roll) * damp(3, dt);
  lean.lerp(leanTo, damp(1.9, dt));
  cam.position.copy(pose.p).add(lean);
  cam.rotation.set(pose.pitch + pan.pitch + par.y, pose.yaw + pan.yaw + par.x, par.roll, 'YXZ');
  cam.fov = pose.fov; cam.updateProjectionMatrix();
  cam.projectionMatrix.elements[8] = -pose.sx; cam.projectionMatrix.elements[9] = -pose.sy;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.updateMatrixWorld(true);
}

// ------------------------------------------------------------------ the hand
const ptr = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, moved: false, here: false };
const ray = new THREE.Ray();
function castRay(nx: number, ny: number) {
  ray.origin.setFromMatrixPosition(cam.matrixWorld);
  ray.direction.set(nx, ny, 0.5).unproject(cam).sub(ray.origin).normalize();
  return ray;
}

// ------------------------------------------------------------------ the walls under the hand
type Mode = 'hall' | 'focus' | 'index';
let mode: Mode = 'hall';
let open = false;                      // a whole project is being read
let focus = -1;                        // the cell whose panel has come out
let hover = -1;                        // the cell under the hand
let overSlab = false;
let listWork = -1;                     // the work pointed at in the list
const N = CELLS.length;
const HOVER_DIM = 0.42;                 // how far the other panels step back while one bay is under the hand
const push = new Float32Array(N), pushV = new Float32Array(N), pushT = new Float32Array(N), pushLag = new Float32Array(N), held = new Float32Array(N).fill(-1);
const lit = new Float32Array(N).fill(1), litT = new Float32Array(N).fill(1);
const tmp = new V();
function wallTargets() {
  pushT.fill(0); litT.fill(1);
  const fw = focus >= 0 ? SLOT[focus].work : -1;
  if (fw >= 0) for (const id of HANG[fw]) { pushT[id] = 0.85; litT[id] = 1.45; }
  if (listWork >= 0) {
    for (let i = 0; i < N; i++) litT[i] = 0.5;
    for (const id of HANG[listWork]) { pushT[id] = 2.6; litT[id] = 2.3; }
  }
  if (hover >= 0 && !open) {
    const h = CELLS[hover], far = tmp.set(...h.o).distanceTo(cam.position);
    const reach = clamp(far * 0.022, 1.2, 4.6), hw = SLOT[hover].work;
    const sh = SHELLS[h.shell];
    for (let c = Math.max(0, h.col - 2); c <= Math.min(sh.cols - 1, h.col + 2); c++) for (let r = Math.max(0, h.row - 2); r <= Math.min(sh.rows - 1, h.row + 2); r++) {
      const id = sh.first + c * sh.rows + r, d2 = (c - h.col) ** 2 + ((r - h.row) * 0.8) ** 2;
      pushT[id] = Math.max(pushT[id], reach * Math.exp(-d2 / 1.5));
    }
    for (const id of HANG[hw]) litT[id] = Math.max(litT[id], (id === hover ? 2.1 : 1.6) / HOVER_DIM);
  }
}
const hot = [{ w: -1, k: 0 }, { w: -1, k: 0 }];
function hotStep(dt: number) {
  const want = open ? -1 : listWork >= 0 ? listWork : hover >= 0 ? SLOT[hover].work : -1;
  if (want !== hot[0].w) {
    if (hot[0].k > hot[1].k) { hot[1].w = hot[0].w; hot[1].k = hot[0].k; }
    hot[0].w = want; hot[0].k = 0;
  }
  hot[0].k += ((hot[0].w >= 0 ? 1 : 0) - hot[0].k) * damp(9, dt); hot[1].k += (0 - hot[1].k) * damp(6, dt);
  hot.forEach((h, i) => {
    if (h.w < 0 || h.k < 0.003) { world.setHot(i, -1, 0, 0, 0, 0); return; }
    const cells = HANG[h.w], a = CELLS[cells[0]], b = CELLS[cells[cells.length - 1]];
    world.setHot(i, a.shell, a.col, PLINTH + a.row * PITCH, PLINTH + b.row * PITCH + OH, h.k);
  });
}
function wallStep(dt: number) {
  let moved = false;
  for (let i = 0; i < N; i++) {
    // panels further from the hand answer a moment later, so the push travels across the wall
    const near = hover >= 0 && CELLS[hover].shell === CELLS[i].shell ? Math.hypot(CELLS[i].col - CELLS[hover].col, CELLS[i].row - CELLS[hover].row) : 0;
    pushLag[i] += (pushT[i] - pushLag[i]) * damp(14 / (1 + near * 1.1), dt);
    if (held[i] >= 0) { push[i] = held[i]; pushV[i] = 0; world.setPush(i, push[i]); moved = true; continue; }
    const a = 130 * (pushLag[i] - push[i]) - 18 * pushV[i];
    pushV[i] += a * dt; push[i] += pushV[i] * dt;
    if (Math.abs(pushV[i]) > 1e-4 || Math.abs(pushLag[i] - push[i]) > 1e-4) { world.setPush(i, Math.max(push[i], -0.05)); moved = true; }
    const l = lit[i] + (litT[i] - lit[i]) * damp(7, dt);
    if (Math.abs(l - lit[i]) > 1e-4) { lit[i] = l; world.setLit(i, l); moved = true; }
  }
  if (moved) { world.commitPush(); world.commitLit(); }
}

// ------------------------------------------------------------------ panels that leave the wall
interface Out {
  loose: Loose; cell: number; u: number; dir: 1 | -1; dur: number;
  a: THREE.Vector3; qa: THREE.Quaternion; n: THREE.Vector3; p1: THREE.Vector3; p2: THREE.Vector3; b: THREE.Vector3; qb: THREE.Quaternion;
  mix: number; tex: THREE.Texture | null; tilt: THREE.Vector2; sheen: number;
}
const outs: Out[] = [];
const big = new Map<string, THREE.Texture>();
const bigUrl = (cell: number) => src(`w/${WORKS[SLOT[cell].work].slug}-${SLOT[cell].k}.webp`);
function bigPicture(cell: number, then: (t: THREE.Texture) => void) {
  const url = bigUrl(cell), have = big.get(url);
  if (have) { then(have); return; }
  textures.load(url, (t) => {
    t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = lite ? 4 : 12;
    big.set(url, t);
    if (big.size > 14) { const [k, old] = big.entries().next().value!; if (!outs.some((o) => o.tex === old)) { old.dispose(); big.delete(k); } }
    then(t);
  });
}
const V0 = 0.02;                                         // until here the panel is still sliding straight out of its niche
function bringOut(cell: number, dur: number) {
  let o = outs.find((x) => x.cell === cell);
  if (o) { o.dir = 1; o.dur = Math.max(1.6, dur * (1 - o.u)); return o; }
  // only two panels can be loose at once: the oldest one on its way home is put back at once
  if (outs.length >= 2) { const old = outs.find((x) => x.dir < 0) ?? outs[0]; settle(old); }
  const loose = world.loose.find((l) => !outs.some((x) => x.loose === l))!;
  const c = CELLS[cell], st = standFor(cell);
  const n = new V(...c.n), a = new V(...c.o).addScaledVector(n, -(SLAB_IN + SLAB_T / 2));
  const qa = new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(new V(...c.t), new V(...c.s), n));
  const span = a.distanceTo(st.at), fwd = new V(0, 0, -1).applyQuaternion(st.q);
  o = {
    loose, cell, u: 0, dir: 1, dur, a, qa, n, b: st.at.clone(), qb: st.q.clone(),
    p1: a.clone().addScaledVector(n, clamp(span * 0.42, 9, 34)),
    p2: st.at.clone().addScaledVector(fwd, span * 0.2).add(new V(0, span * 0.07, 0)),
    mix: 0, tex: null, tilt: new THREE.Vector2(), sheen: 0,
  };
  loose.u.uLayer.value = LAYER[cell]; loose.u.uMix.value = 0;
  world.cellLight(cell, loose.u.uAmb.value as THREE.Vector3);
  const mine = o;
  bigPicture(cell, (t) => { if (outs.includes(mine)) { mine.tex = t; mine.loose.u.uMap.value = t; } });
  outs.push(o);
  return o;
}
function sendHome(cell: number, dur = 1.9) { const o = outs.find((x) => x.cell === cell); if (o) { o.dir = -1; o.dur = dur; } }
function settle(o: Out) {
  o.loose.mesh.visible = false; world.setHidden(o.cell, false); held[o.cell] = -1; push[o.cell] = 0; pushV[o.cell] = 0;
  outs.splice(outs.indexOf(o), 1);
}
const pos = new V(), quat = new THREE.Quaternion(), tiltQ = new THREE.Quaternion(), scl = new V(1, 1, 1);
function outsStep(dt: number) {
  overSlab = false;
  let shadow = 0, caster: Out | null = null;
  for (const o of [...outs]) {
    o.u = clamp(o.u + o.dir * dt / o.dur);
    if (o.dir < 0 && o.u <= 0) { settle(o); continue; }
    const v = smoother(o.u), k = 1 - v;
    pos.set(0, 0, 0).addScaledVector(o.a, k * k * k).addScaledVector(o.p1, 3 * k * k * v).addScaledVector(o.p2, 3 * k * v * v).addScaledVector(o.b, v * v * v);
    const along = tmp.copy(pos).sub(o.a).dot(o.n);
    if (v < V0) {
      // still in its drawer: the wall's own panel slides out
      held[o.cell] = along; o.loose.mesh.visible = false; world.setHidden(o.cell, false);
      continue;
    }
    held[o.cell] = 0; world.setHidden(o.cell, true);
    const w = smoother(clamp((v - 0.05) / 0.95));
    quat.copy(o.qa).slerp(o.qb, w);
    // in front of you it leans after the hand, and a band of light crosses the glass
    const arrived = smoother(clamp((v - 0.8) / 0.2));
    let tx = 0, ty = 0, sheen = 0;
    if (o.dir > 0 && arrived > 0 && !open && ptr.here) {
      const r = castRay(ptr.nx, ptr.ny), e = o.loose.mesh.matrixWorld.elements;
      const nx = e[8], ny = e[9], nz = e[10], dn = r.direction.x * nx + r.direction.y * ny + r.direction.z * nz;
      if (Math.abs(dn) > 1e-4) {
        const t = ((e[12] - r.origin.x) * nx + (e[13] - r.origin.y) * ny + (e[14] - r.origin.z) * nz) / dn;
        const hx = r.origin.x + r.direction.x * t - e[12], hy = r.origin.y + r.direction.y * t - e[13], hz = r.origin.z + r.direction.z * t - e[14];
        const lx = hx * e[0] + hy * e[1] + hz * e[2], ly = hx * e[4] + hy * e[5] + hz * e[6];
        (o.loose.u.uPointer.value as THREE.Vector2).set(lx / PW + 0.5, ly / PH + 0.5);
        if (t > 0 && Math.abs(lx) < PW / 2 && Math.abs(ly) < PH / 2 && arrived > 0.6) { overSlab = true; sheen = 1; }
      }
      tx = ptr.nx * 0.11; ty = ptr.ny * 0.07;
    }
    o.tilt.x += (tx - o.tilt.x) * damp(4.5, dt); o.tilt.y += (ty - o.tilt.y) * damp(4.5, dt);
    o.sheen += (sheen - o.sheen) * damp(5, dt);
    quat.multiply(tiltQ.setFromEuler(euler.set(-o.tilt.y * arrived, o.tilt.x * arrived, 0)));
    // it breathes, very slightly, while it waits
    pos.y += Math.sin(clock * 0.7) * 0.07 * arrived;
    o.loose.mesh.matrix.compose(pos, quat, scl); o.loose.mesh.matrixWorld.copy(o.loose.mesh.matrix); o.loose.mesh.visible = true;
    if (o.tex) o.mix = Math.min(1, o.mix + dt / 0.5);
    const U = o.loose.u;
    U.uMix.value = o.mix * smoother(clamp((v - 0.25) / 0.3));
    U.uGlow.value = clamp(along / 1.2);
    U.uDim.value = lerp(world.look.dim * lit[o.cell], 1.22, w);
    U.uSheen.value = o.sheen * 0.14;
    if (!caster || o.dir > 0) { caster = o; shadow = 1; }
  }
  if (caster) world.slabShadow(caster.loose, shadow); else world.uniform('uSlabOn').value = 0;
}

// ------------------------------------------------------------------ the words
const plaque = $('.plaque'), sheet = $('.sheet'), indexEl = $('.index'), tag = $('.tag'), rail = $('.rail'), toIndexBtn = $('.to-index');
const P = { n: $('.no .n', plaque), of: $('.no .of', plaque), name: $('.name', plaque), line: $('.line', plaque), about: $('.about', plaque), credit: $('.credit', plaque), prev: $('.prev span', plaque), next: $('.next span', plaque) };
const creditOf = (w: number) => `${WORKS[w].kind}, ${WORKS[w].year} · Wall ${ROMAN[wallOf(w)]}`;
let shown = -1, swapTimer = 0;
function fillPlaque(w: number) {
  const x = WORKS[w];
  P.n.textContent = `No ${two(w + 1)}`; P.of.textContent = `of ${WORKS.length}`;
  P.name.textContent = x.name; P.name.classList.toggle('long', x.name.length > 8);
  P.line.textContent = x.line; P.about.textContent = x.about; P.credit.textContent = creditOf(w);
  P.prev.textContent = WORKS[(w + WORKS.length - 1) % WORKS.length].name; P.next.textContent = WORKS[(w + 1) % WORKS.length].name;
}
function showWork(w: number) {
  if (w === shown) return;
  clearTimeout(swapTimer);
  if (shown < 0 || !body.classList.contains('at-focus')) { fillPlaque(w); shown = w; return; }
  shown = w; plaque.classList.add('swap');
  swapTimer = window.setTimeout(() => { fillPlaque(w); plaque.classList.remove('swap'); }, 340);
}
function setMode(m: Mode) {
  mode = m;
  body.classList.toggle('at-hall', m === 'hall'); body.classList.toggle('at-focus', m === 'focus'); body.classList.toggle('at-index', m === 'index');
  plaque.inert = m !== 'focus' || open; indexEl.inert = m !== 'index' || open;
  if (m !== 'focus') shown = -1;
  const here = m === 'hall' ? 0 : m === 'index' ? STOPS.length - 1 : STOPS.findIndex((s) => s.kind === 'work' && focus >= 0 && s.w === SLOT[focus].work);
  rail.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === here));
}

// the rail: where you are on the walk
STOPS.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button';
  const name = s.kind === 'hall' ? 'The hall' : s.kind === 'index' ? 'All works' : WORKS[s.w].name;
  b.title = name; b.setAttribute('aria-label', name);
  b.addEventListener('click', () => goStop(i));
  rail.append(b);
});

// the list: every work, wall by wall
{
  const years = $('.years', indexEl);
  SHELLS.forEach((sh, si) => {
    const div = document.createElement('div'); div.className = 'year';
    const mine = WORKS.map((w, i) => ({ w, i })).filter((x) => x.w.year === sh.year);
    div.innerHTML = `<h3>${sh.year}<small>${ORDINAL[si]} wall</small></h3>`;
    const ol = document.createElement('ol'); ol.style.setProperty('--rows', '10'); ol.style.setProperty('--cols', mine.length > 8 ? '2' : '1');
    for (const { w, i } of mine) {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
      b.innerHTML = `<i>${two(i + 1)}</i>${w.name}`;
      b.addEventListener('pointerenter', () => { if (!coarse) { listWork = i; indexEl.classList.add('dim'); } });
      b.addEventListener('pointerleave', () => { listWork = -1; indexEl.classList.remove('dim'); });
      b.addEventListener('focus', () => { listWork = i; }); b.addEventListener('blur', () => { listWork = -1; });
      b.addEventListener('click', () => { listWork = -1; indexEl.classList.remove('dim'); toCell(HOME[i]); });
      li.append(b); ol.append(li);
    }
    div.append(ol); years.append(div);
  });
}

// ------------------------------------------------------------------ going places
let lockUntil = 0;
function leaveFocus() { if (focus >= 0) { sendHome(focus); focus = -1; } }
function toHall() {
  if (open) closeSheet();
  leaveFocus(); setMode('hall'); fly(hallPose());
}
function toIndex() {
  if (open) closeSheet();
  leaveFocus(); setMode('index'); fly(indexPose());
}
function toCell(id: number) {
  if (open) closeSheet();
  if (id === focus) return;
  const st = standFor(id);
  const sameWork = focus >= 0 && SLOT[focus].work === SLOT[id].work;
  if (focus >= 0) sendHome(focus, sameWork ? 1.5 : 1.9);
  focus = id;
  fly(st.pose, sameWork ? 2.2 : 0);
  bringOut(id, (flight?.dur ?? 2.6) + 0.25);
  showWork(SLOT[id].work);
  setMode('focus');
  hover = -1;
}
function goStop(i: number) {
  const s = STOPS[clamp(i, 0, STOPS.length - 1)];
  if (s.kind === 'hall') toHall(); else if (s.kind === 'index') toIndex(); else toCell(HOME[s.w]);
}
function step(dir: 1 | -1) {
  const now = mode === 'hall' ? -1 : mode === 'index' ? 1e6 : SLOT[focus].work;
  const next = dir > 0 ? STOPS.find((s) => rank(s) > now) : [...STOPS].reverse().find((s) => rank(s) < now);
  if (!next) return;
  goStop(STOPS.indexOf(next));
}
function turn(dir: 1 | -1) {
  if (focus < 0) return;
  const w = (SLOT[focus].work + dir + WORKS.length) % WORKS.length;
  toCell(HOME[w]);
}

// ------------------------------------------------------------------ one whole project
const S = { no: $('.no', sheet), name: $('.name', sheet), line: $('.line', sheet), about: $('.about', sheet), credit: $('.credit', sheet), plates: $('.plates', sheet), onward: $('.onward', sheet), onwardName: $('.onward b', sheet) };
let sheetWork = -1;
function fillSheet(w: number) {
  const x = WORKS[w], kinds = ART[x.slug] ?? 'f'.repeat(HANG[w].length);
  sheetWork = w;
  S.no.textContent = `No ${two(w + 1)} of ${WORKS.length}`;
  S.name.textContent = x.name; S.name.classList.toggle('long', x.name.length > 8);
  S.line.textContent = x.line; S.about.textContent = x.about; S.credit.textContent = creditOf(w);
  S.plates.replaceChildren(...HANG[w].map((_, k) => {
    const f = document.createElement('figure'); f.style.setProperty('--i', String(Math.min(k, 3)));
    const im = document.createElement('img'); im.alt = `${x.name}, ${kinds[k] === 'd' ? 'a detail' : `plate ${k + 1}`}`; im.decoding = 'async'; if (k > 1) im.loading = 'lazy';
    im.src = src(`w/${x.slug}-${k}.webp`);
    const cap = document.createElement('figcaption'); cap.textContent = kinds[k] === 'd' ? 'Detail' : `Plate ${two(k + 1)}`;
    f.append(im, cap); return f;
  }));
  S.onwardName.textContent = WORKS[(w + 1) % WORKS.length].name;
}
function openSheet() {
  if (focus < 0 || open) return;
  fillSheet(SLOT[focus].work);
  sheet.scrollTop = 0;
  open = true; body.classList.add('is-open'); sheet.inert = false; plaque.inert = true;
  body.classList.remove('point'); tag.classList.remove('on');
}
function closeSheet() {
  if (!open) return;
  open = false; body.classList.remove('is-open'); sheet.inert = true; plaque.inert = mode !== 'focus';
}
S.onward.addEventListener('click', () => {
  // the next work: the page changes under you while, behind it, the hall moves on
  const w = (sheetWork + 1) % WORKS.length;
  const id = HOME[w], st = standFor(id);
  if (focus >= 0) sendHome(focus);
  focus = id; fly(st.pose); bringOut(id, 2.8); fillPlaque(w); shown = w; setMode('focus');
  sheet.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
  window.setTimeout(() => fillSheet(w), still ? 0 : 420);
});
$('.close', sheet).addEventListener('click', closeSheet);
$('.open', plaque).addEventListener('click', openSheet);
$('.prev', plaque).addEventListener('click', () => turn(-1));
$('.next', plaque).addEventListener('click', () => turn(1));
toIndexBtn.addEventListener('click', () => (mode === 'index' ? toHall() : toIndex()));
$('.ways .home', plaque).addEventListener('click', toHall);
$('.ways .all', plaque).addEventListener('click', toIndex);
$('.brand').addEventListener('click', (e) => { e.preventDefault(); toHall(); });

// ------------------------------------------------------------------ input
addEventListener('pointermove', (e) => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.nx = e.clientX / innerWidth * 2 - 1; ptr.ny = -(e.clientY / innerHeight * 2 - 1);
  ptr.moved = true; ptr.here = e.pointerType !== 'touch' && e.target === canvas;
});
document.addEventListener('pointerleave', () => { ptr.here = false; });
function pickAt(nx: number, ny: number) {
  const hit = world.pick(nx, ny).id;
  return hit >= 0 && outs.some((o) => o.cell === hit && o.u > 0.05) ? -1 : hit;
}
canvas.addEventListener('click', (e) => {
  if (open || performance.now() < swipeAt + 350) return;
  const nx = e.clientX / innerWidth * 2 - 1, ny = -(e.clientY / innerHeight * 2 - 1);
  if (focus >= 0) {
    // the panel in front of you opens its project
    const o = outs.find((x) => x.cell === focus);
    if (o && o.u > 0.9) {
      const r = castRay(nx, ny), el = o.loose.mesh.matrixWorld.elements;
      const n = tmp.set(el[8], el[9], el[10]), dn = r.direction.dot(n);
      const t = (new V(el[12], el[13], el[14]).sub(r.origin).dot(n)) / dn;
      const h = r.origin.clone().addScaledVector(r.direction, t).sub(new V(el[12], el[13], el[14]));
      if (t > 0 && Math.abs(h.dot(new V(el[0], el[1], el[2]))) < PW / 2 && Math.abs(h.dot(new V(el[4], el[5], el[6]))) < PH / 2) { openSheet(); return; }
    }
  }
  const id = pickAt(nx, ny);
  if (id >= 0) toCell(id);
});
let wheelSum = 0, wheelAt = 0;
addEventListener('wheel', (e) => {
  if (open) return;
  if (upright() && mode === 'index' && (e.target as HTMLElement).closest('.index')) return;
  e.preventDefault();
  const now = performance.now();
  if (now - wheelAt > 260) wheelSum = 0;
  wheelAt = now; wheelSum += e.deltaY;
  if (now < lockUntil || Math.abs(wheelSum) < 36) return;
  lockUntil = now + 1250; step(wheelSum > 0 ? 1 : -1); wheelSum = 0;
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (open) closeSheet(); else if (mode !== 'hall') toHall(); return; }
  if (open) return;
  const inField = (e.target as HTMLElement).closest('button, a');
  if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !inField)) { e.preventDefault(); step(1); }
  else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
  else if (e.key === 'ArrowRight' && mode === 'focus') turn(1);
  else if (e.key === 'ArrowLeft' && mode === 'focus') turn(-1);
  else if (e.key === 'Enter' && mode === 'focus' && !inField) openSheet();
});
// a finger: swipe to walk on, tap to choose
let touchY = 0, touchX = 0, swipeAt = 0, touching = false;
canvas.addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; touchX = e.touches[0].clientX; touching = true; }, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (!touching || open) return;
  const dy = e.touches[0].clientY - touchY, dx = e.touches[0].clientX - touchX;
  if (Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(dx) * 1.2) { touching = false; swipeAt = performance.now(); step(dy < 0 ? 1 : -1); }
  else if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4 && mode === 'focus') { touching = false; swipeAt = performance.now(); turn(dx < 0 ? 1 : -1); }
}, { passive: true });
canvas.addEventListener('touchend', () => { touching = false; }, { passive: true });

// ------------------------------------------------------------------ fit
function fit() {
  const was = upright();
  aspect = innerWidth / innerHeight;
  world.resize(innerWidth, innerHeight, devicePixelRatio);
  stands.clear();
  if (was !== upright() || !flight) {
    const to = mode === 'hall' ? hallPose() : mode === 'index' ? indexPose() : standFor(focus).pose;
    if (!flight) { pose = copyPose(to); lastYaw = pose.yaw; } else fly(to);
    for (const o of outs) if (o.dir > 0) { const st = standFor(o.cell); o.b.copy(st.at); o.qb.copy(st.q); }
  }
}
addEventListener('resize', fit);

// ------------------------------------------------------------------ everything else arrives
const light = new Uint16Array(await lightP);
world.setLight(light, 4);
{
  const t = await menP;
  t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  // a few visitors, for the size of the place: near the foot of each wall, and crossing the court
  const spots: number[][] = [[-6, 14, 0], [5, -22, 2], [-28, -8, 4], [22, 10, 1], [-40, -40, 5], [30, -50, 3], [-14, -60, 1], [10, -96, 5], [-22, -118, 2], [34, -128, 0], [-52, -22, 3], [-64, -30, 1], [70, -52, 4], [84, -40, 2], [-18, 30, 5], [38, 22, 3], [-3, -138, 4], [52, -120, 1]];
  const at = new Float32Array(spots.length * 4), turnTo = new Float32Array(spots.length);
  spots.forEach((s, i) => { at.set([s[0], s[1], 1.74 + ((i * 7) % 5) * 0.03, s[2]], i * 4); turnTo[i] = i % 3 === 0 ? -1 : 1; });
  world.setMen(t, 6, at, turnTo);
}
const sheets = await Promise.all(sheetsP);
CELLS.forEach((c) => {
  const l = LAYER[c.id], im = sheets[Math.floor(l / PER)], j = l % PER;
  world.setLayer(l, im, (j % COLS) * TW, Math.floor(j / COLS) * TH, TW, TH);
});
world.flush();

fit();
let clock = 0, last = performance.now(), ready = 0, readyGo = false;
const dimNow = { v: 1, blur: 0, dof: 0, fog: 0.0009 };
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  setCamera(dt);

  // what is under the hand
  // nothing answers the hand while the view is still travelling, or while it rests on the panel in front of you
  hover = !open && ptr.here && !overSlab && !(flight && flight.t < 0.82) ? pickAt(ptr.nx, ptr.ny) : -1;
  wallTargets(); wallStep(dt); hotStep(dt); outsStep(dt);

  const pointing = !open && (overSlab || hover >= 0);
  if (pointing !== body.classList.contains('point')) body.classList.toggle('point', pointing);
  const tagOn = !open && !coarse && (hover >= 0 || overSlab) && ptr.here;
  if (tagOn) {
    const w = overSlab ? SLOT[focus].work : SLOT[hover].work, label = overSlab ? 'Open the project' : `${WORKS[w].year}`;
    const b = tag.firstElementChild as HTMLElement, sp = tag.lastElementChild as HTMLElement;
    if (b.textContent !== WORKS[w].name) b.textContent = WORKS[w].name;
    if (sp.textContent !== label) sp.textContent = label;
    const tw = tag.offsetWidth, x = Math.min(ptr.x + 18, innerWidth - tw - 8), y = Math.min(ptr.y + 20, innerHeight - 40);
    tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }
  if (tagOn !== tag.classList.contains('on')) tag.classList.toggle('on', tagOn);

  // the light answers the mode: the walls step back when one work has the floor
  const L = world.look, k = damp(3, dt);
  const dimT = open ? 0.6 : listWork >= 0 ? 0.42 : hover >= 0 ? HOVER_DIM : mode === 'focus' ? 0.74 : 1;
  dimNow.v += (dimT - dimNow.v) * k; L.dim = dimNow.v;
  dimNow.blur += ((open ? 1 : 0) - dimNow.blur) * damp(2.2, dt); L.blur = dimNow.blur;
  const held1 = mode === 'focus' ? outs.find((o) => o.cell === focus) : undefined;
  dimNow.dof += ((held1 ? 0.55 * smoother(clamp((held1.u - 0.45) / 0.55)) : 0) - dimNow.dof) * damp(3, dt); L.dof = dimNow.dof;
  if (held1) L.focusZ = held1.b.distanceTo(cam.position);
  dimNow.fog += ((mode === 'index' ? 0.0006 : 0.0009) - dimNow.fog) * damp(1.2, dt);
  (world.uniform('uFog').value as THREE.Vector4).x = dimNow.fog;
  if (readyGo) { ready = Math.min(1, ready + dt / 1.3); world.ready = smoother(ready); }

  world.render(clock);
  requestAnimationFrame(frame);
}

// arrive: a short glide into the hall while the pictures come up on the glass
{
  const to = hallPose();
  pose = copyPose(to); pose.p.add(new V(0, 0.5, 13)); pose.pitch -= 4 * RAD; pose.fov += 5; lastYaw = pose.yaw;
  const at = query.get('at');
  if (at) {
    // straight to a place, for checking the picture
    readyGo = true; ready = 1; world.ready = 1;
    const w = WORKS.findIndex((x) => x.slug === at);
    const cellQ = query.get('cell');
    if (at === 'index') { pose = indexPose(); setMode('index'); }
    else if (w >= 0 || cellQ) { const id = cellQ ? +cellQ : HOME[w] + (+(query.get('k') ?? 0)); pose = copyPose(standFor(id).pose); focus = id; const o = bringOut(id, 0.01); o.u = 0.999; fillPlaque(SLOT[id].work); shown = SLOT[id].work; setMode('focus'); }
    else pose = copyPose(to);
    lastYaw = pose.yaw;
    if (query.has('open')) openSheet();
    body.classList.remove('loading');
  } else {
    setMode('hall');
    requestAnimationFrame(() => {
      body.classList.remove('loading'); readyGo = true;
      fly(to, still ? 0.01 : 1.5, (t) => 1 - Math.pow(1 - t, 3));
    });
  }
  requestAnimationFrame(frame);
}

// for checks from the console and from scripts
(window as unknown as Record<string, unknown>).archive = { world, step, toCell, toHall, toIndex, openSheet, closeSheet, HOME, get state() { return { mode, focus, hover, open, flying: !!flight, outs: outs.map((o) => [o.cell, +o.u.toFixed(3), o.dir]) }; }, set list(w: number) { listWork = w; }, pose: () => pose, lookFor };
