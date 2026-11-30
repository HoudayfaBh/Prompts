import { drawn } from './art';
import { DEFAULT, R2, ROSE, SHEET, type Mark } from './land';
import { Cam, type Stage } from './stage';
import { C, POINTS, bell, clamp, damp, es, inOut, into, mix, mix3, out, rng, span, type V2 } from './util';

/** Where each part of the voyage starts, in screens of scroll. */
export const AT = { title: 0, flood: 0.35, rose: 1.7, course: 2.7, tilt: 4.1, sea: 5.3, deep: 8.0, eye: 11.1, storm: 12.7, night: 15.1, dawn: 17.4, land: 18.0, sheet: 20.4, draw: 21.1, map: 23.0, end: 24.4 };
const TRACK: V2[] = [[1.6, 13.1], [5, 13.42], [9, 13.5], [13, 13.5], [17, 13.2], [18.8, 11.6], [18.2, 9.8], [15.6, 8.6], [ROSE[0], ROSE[1]], [14.6, 4.4], [17.2, 4.6], [18.6, 7.4], [19.6, 10.9], [22, 12.3], [26, 12.1], [28.9, 13.6], [30.4, 12.4], [29.2, 10.9], [27.6, 9.6]];
const curve = (p: V2[], n: number): V2[] => { const o: V2[] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)) as V2); } } o.push(p[p.length - 1]); return o; };
export const ROUTE = curve(TRACK, 14), ROSE_I = 8 * 14;
const EYE = { x: 0.4907, y: 0.5022, r: 0.2178, a: 1800 / 1018 }, HUB = 0.6016;

export class Voyage {
  s = 0; v = 0; ptr: V2 = [0, 0]; here = false; hold = false; heading = 8; headA = Math.PI / 2; aim = -0.7; lat = 38.2; sighted = 0; helm = 0; calm = 1; private fall = 0; private flashT = 0; flash = 0; private nextFlash = 2; gaze: V2 = [0, 0]; private spy: V2 = [0, 0];
  path: V2[] = []; auto = 0; drawing = false; grown = 0; closedAt = -1; small = 0; own = false; birds = 0; cart?: ReturnType<typeof drawn>; private shipScreen: V2 = [0, 0]; private lastShip: V2 = [0, 0]; private lastPtr: V2 = [0, 0]; lastCam?: Cam; onClose = () => {}; reduced = false; stars = rng(9);
  constructor(public st: Stage) {}

  // -------------------------------------------------------------- the chart
  private marks(list: Mark[], cam: Cam, birth: (m: Mark) => number) { const st = this.st; for (const m of list) { const k = birth(m); if (k <= 0) continue; const p = cam.at(m.x, m.y); st.sprite('marks', { px: true, x: p.x, y: p.y + m.h * 0.3 * p.k, h: m.h * p.k * (0.35 + 0.65 * out(k)), ax: 0.5, ay: 1, box: m.k, draw: k, fill: 1, boil: 0.8, mis: 0.5 }); } }
  private route(cam: Cam, a: number, b: number, alpha = 1) { const pts: V2[] = []; const i0 = Math.max(0, Math.floor(a)), i1 = Math.min(ROUTE.length - 1, b); for (let i = i0; i <= Math.floor(i1); i++) { const p = cam.at(ROUTE[i][0], ROUTE[i][1]); pts.push([p.x, p.y]); } const f = Math.floor(i1), k = i1 - f; if (k > 0 && f < ROUTE.length - 1) { const p = cam.at(mix(ROUTE[f][0], ROUTE[f + 1][0], k), mix(ROUTE[f][1], ROUTE[f + 1][1], k)); pts.push([p.x, p.y]); } const d = dense(pts), w = this.st.dpr * clamp(cam.z / (82 * this.st.dpr), 0.8, 1.2); this.st.stroke(d, { w: 6.4 * w, dash: 15 * w, alpha: alpha * 0.95, c: C.paper }); this.st.stroke(d, { w: 3.4 * w, dash: 15 * w, alpha }); }
  private on(i: number): V2 { const f = clamp(Math.floor(i), 0, ROUTE.length - 2), k = clamp(i - f); return [mix(ROUTE[f][0], ROUTE[f + 1][0], k), mix(ROUTE[f][1], ROUTE[f + 1][1], k)]; }
  private flatRose(cam: Cam, x: number, y: number, size: number, draw: number, rot: number) {
    const st = this.st, q = new Float32Array(16), h = size / 2, c = Math.cos(rot), s = Math.sin(rot); ([[-1, 1], [1, 1], [-1, -1], [1, -1]] as const).forEach(([i, j], n) => { const p = cam.at(x + (i * c - j * s) * h, y + (i * s + j * c) * h); q.set([((p.x / st.W) * 2 - 1) * p.w, (1 - (p.y / st.H) * 2) * p.w, 0, p.w], n * 4); });
    const k = cam.at(x, y).k * size; st.sprite('rose', { quad: q, size: [k, k], draw, fill: draw, boil: 1.2, mis: 1.6, soft: 0.03 });
  }
  titleCam() { const st = this.st, z = Math.min((st.W * 0.91) / 15.4, (st.H * 0.8) / 8.6); return new Cam(9.9, 13.72, z, 0, st.W / 2, st.H * (st.aspect < 0.8 ? 0.45 : 0.5), st.H * 1.45); }

  /** Title, flood, rose, tilt, sea and descent: one unbroken plate. */
  one = () => {
    const st = this.st, s = this.s, { W, H, U } = st, K = st.k, t0 = this.titleCam();
    const drift = es(s, 0.2, 1.6), toRose = inOut(span(s, AT.rose - 0.35, AT.course - 0.15)), tilt = inOut(span(s, AT.tilt, AT.sea + 0.1)), zR = (Math.min(W * 0.92, H * 0.66)) / 5.4;
    const cam = new Cam(mix(t0.x, ROSE[0], toRose), mix(t0.y, ROSE[1], toRose), Math.exp(mix(Math.log(t0.z * (1 + 0.06 * drift)), Math.log(zR), toRose)), tilt * 1.37, W / 2, mix(t0.my, H * 0.5, toRose), H * 1.45);
    cam.my = mix(cam.my, H * 0.8, tilt); cam.z = cam.z * mix(1, 0.8, tilt); this.lastCam = cam;
    const camY = this.camY(), up = -camY, sunP = cam.at(ROSE[0], ROSE[1]), sunK = es(s, AT.tilt + 0.1, AT.sea + 0.2, inOut);
    const sunX = mix(sunP.x, W / 2 + (st.aspect < 0.8 ? 0 : -60 * U), sunK), sunY = mix(sunP.y, H / 2 + (-120 + up * 0.5) * U, sunK) - Math.sin(sunK * Math.PI) * 60 * U;
    const level = es(s, AT.flood, AT.rose, (x) => x * x * (3 - 2 * x)) * 1.9, under = camY > 420;
    if (!under) {
      const c2 = new Cam(cam.x, cam.y, cam.z, cam.tilt, cam.mx, cam.my + up * U, cam.f); const ha = this.headA;
      st.chart({ cam: c2, level, names: 1 - es(s, AT.flood, AT.flood + 0.5), rhumb: Math.max(es(this.intro, 0.2, 1) * 22, es(s, AT.rose, AT.course + 0.3) * 34), rhumb2: es(this.intro, 0.1, 0.9) * 22, rhumbA: mix(0.5, 1, es(s, AT.rose, AT.course)) * (1 - 0.75 * tilt), sun: [sunX, sunY], rays: es(s, AT.tilt + 0.5, AT.sea + 0.4), rayC: C.gamboge, sky: C.paper, hot: es(s, AT.course, AT.course + 0.4) * (1 - es(s, AT.tilt + 0.4, AT.sea)), hotLen: 2.1 + es(s, AT.course, AT.course + 0.7) * 30, head: [Math.sin(ha), Math.cos(ha)], band: C.gamboge, water: 1 - 0.5 * tilt, ticks: 1 });
      const sunk = (m: Mark) => clamp((this.intro - m.t) * 3) * (1 - clamp(level * 4.2 - 0.25 - m.t * 0.5)); if (level < 0.6) this.marks(st.title.marks, cam, sunk);
      const beasts = es(this.intro, 0.45, 1, (q) => q) * (1 - es(s, AT.flood + 0.1, AT.flood + 0.8, (q) => q)); if (beasts > 0) { const o = { draw: beasts, fill: beasts, boil: 1, mis: 0.8, px: true }, narrow = st.aspect < 0.8, b = cam.at(narrow ? 12.6 : 15.3, narrow ? 20.6 : 17.92), l = cam.at(narrow ? 7.4 : 4.1, narrow ? 5.6 : 18.0); st.sprite('boreas', { ...o, x: b.x, y: b.y, h: (narrow ? 4.4 : 1.75) * b.k, rot: this.reduced ? 0 : Math.sin(st.t * 1.1) * 0.015 }); st.sprite('leviathan', { ...o, x: l.x, y: l.y + (this.reduced ? 0 : Math.sin(st.t * 0.8) * 3), h: (narrow ? 4.6 : 1.5) * l.k }); }
    }
    // the rose, engraved once round the circle, with the sun already in it
    const rd = es(s, AT.rose, AT.course + 0.1, (x) => x) * (1 - es(s, AT.sea - 0.8, AT.sea - 0.35, (x) => x)), wob = this.reduced ? 0 : Math.sin(st.t * 0.7) * 0.012;
    if (!under) this.flatRose(cam, ROSE[0], ROSE[1], 5.4, rd, wob);
    const sd = es(s, AT.course - 0.35, AT.course + 0.25, (x) => x), sh = mix(cam.at(ROSE[0], ROSE[1]).k * 2.3 * (1 - 0.25 * tilt), 600 * U * mix(K, 1, 0.35), sunK);
    if (!under) st.sprite('sun', { px: true, x: sunX, y: sunY, h: sh, rot: wob + (this.reduced ? 0 : Math.sin(st.t * 0.12) * 0.1 * sunK), draw: sd, fill: sd });
    // the ship: first a mark on the map, then the thing itself
    const ri = mix(6, 44, this.intro * 0.3 + span(s, 0, 0.5) * 0.7) + span(s, 0.5, AT.course) ** 1.2 * (ROSE_I - 44), along = s < 0.5 ? mix(6 + this.intro * 11, 44, span(s, 0, 0.5)) : ri, mp = this.on(along), sp = cam.at(mp[0], mp[1]);
    const stand = es(s, AT.tilt, AT.sea, inOut), off = 1 - bell(s, AT.rose + 0.3, AT.course - 0.1, AT.tilt - 0.35, AT.tilt + 0.25);
    const bob = this.reduced ? 0 : Math.sin(st.t * 1.3), roll = this.reduced ? 0 : Math.sin(st.t * 0.9) * 0.022;
    if (!under && s < AT.sea) this.route(cam, 0, along, 1 - es(s, AT.tilt, AT.tilt + 0.4));
    const shipH = mix(1.5 * sp.k * (1 - 0.0 * stand), 590 * U * K, stand), sx = mix(sp.x, W / 2 + 40 * U * K, stand), sy = mix(sp.y, H / 2 + (235 + up) * U, stand) + bob * mix(1.4, 9 * U, stand);
    // sea, in three cut strips
    const rise = (a: number) => (1 - es(s, AT.tilt + 0.35 + a, AT.sea + a, out)) * 620;
    const par = this.reduced ? 0 : (st.t * 14) / 1000, sea = 1 - es(camY, 560, 900);
    const strip = (h: number, y: number, spd: number, a: number, paper = C.paper, ph = 0, fade = 0) => st.sprite('swell', { tile: true, fade, h: h * mix(1, K, 0.5), y: y + rise(a) + up + (this.reduced ? 0 : Math.sin(st.t * 0.8 + ph) * 7), ay: 0, shift: ph + par * spd + s * spd * 0.22, sway: 1, paper, fill: 1, boil: 1 });
    if (s > AT.tilt && sea > 0) { strip(150, 78, 0.5, 0, mix3(C.shoal, C.paper, 0.35), 0.31); strip(190, 128, 0.8, 0.07, mix3(C.shoal, C.paper, 0.65), 0.74); }
    if (!under || camY < 1100) { const a = Math.min(1, off); if (along > 0) st.sprite('ship', { px: true, x: sx, y: sy, h: shipH, ax: 0.48, ay: 0.975, rot: roll * mix(1.4, 1, stand), flutter: 0.5 + stand * 0.5, alpha: s < AT.sea ? mix(a, 1, stand) : 1, mis: mix(0.5, 1.5, stand), boil: mix(0.5, 1.6, stand), draw: es(this.intro, 0.35, 1), fill: es(this.intro, 0.35, 1) }); }
    this.shipScreen = [sx / W, sy / H];
    if (s > AT.tilt + 0.3) {
      const top = 305 + up; // where the underwater plate begins, hidden behind the near swell
      if (s > AT.deep - 0.6) this.under(top, camY);
      if (sea > 0) { const dv = es(camY, 2, 160) * 0.75; strip(250, 190, 1.2, 0.14, mix3(C.shoal, C.paper, 0.82), 0.1, dv); strip(330, 284 - camY * 0.5, 1.9, 0.2, C.paper, 0.55, dv); }
    }
    this.gulls(s, up);
    this.tools(s);
    if (s > AT.eye - 0.2) this.eye();
  };
  camY() { const s = this.s; const a = AT.deep - 0.35; if (s <= a) return 0; const x = s - a; return x < 0.6 ? (x * x / 1.2) * 820 : (x - 0.3) * 820; }
  private gulls(s: number, up: number) { if (s < AT.tilt + 0.5 || s > AT.deep + 1) return; const st = this.st, seq = [0, 2, 4, 5, 4, 3]; for (let i = 0; i < 4; i++) { const f = Math.floor(st.t * 6 + i * 1.7) % 6; const x = ((st.t * (26 + i * 7) + i * 530 + s * 160) % (st.hw * 2 + 500)) - 250; st.sprite('birds', { x: -st.hw + x, y: -330 + i * 64 + Math.sin(st.t + i * 2) * 14 + up * 1.15, h: (62 + i * 9) * st.k, box: seq[f], flip: true, boil: 0.8, alpha: es(s, AT.sea - 0.6, AT.sea - 0.1) }); } }
  /** Three instruments, three panels, each rising at its own speed. */
  private tools(s: number) {
    if (s < AT.sea - 0.2 || s > AT.deep + 1) return; const st = this.st, tall = st.aspect < 0.8, bg = [C.vermilion, C.ink, C.verdigris], at = [6.35, 6.6, 6.85], spd = [880, 1080, 1290];
    for (let i = 0; i < 3; i++) {
      const y = (at[i] + (tall ? i * 0.42 - 0.2 : 0) - s) * spd[tall ? 1 : i] + (tall ? 0 : [40, -20, 60][i]); const hw = tall ? st.hw * 0.4 : Math.min(st.hw * 0.265, 260), hh = tall ? 185 : [330, 380, 300][i], x = tall ? [-0.16, 0.16, -0.1][i] * st.hw : (i - 1) * (hw * 2 + Math.min(26, st.hw * 0.02)); if (y > 560 + hh || y < -560 - hh) continue;
      const clip = { x, y, w: hw, h: hh }, pal = i === 0 ? { gold: C.gamboge } : {}; st.flat({ a: bg[i], b: C.ink, clip, border: 2.2 * st.dpr, tone: [0.02, 0.5], y: [y - hh * 0.2, y + hh * 1.5], pitch: 7.5, wave: 0.5 });
      const k = es(s, at[i] + (tall ? i * 0.42 - 0.2 : 0) - 0.58, at[i] + (tall ? i * 0.42 - 0.2 : 0) - 0.05, (q) => q), h = hh * 1.6, sw = this.reduced ? 0 : Math.sin(st.t * 1.1 + i) * 0.02; const tipped = i === 0 ? inOut(span(s, 6.5, 7.15)) * Math.PI : 0;
      if (i === 1) st.flat({ a: C.ink, b: C.deep, clip: { x, y, w: hw - 3, h: hh - 3 }, tone: [0, 0.7], y: [y - hh, y + hh * 1.3], pitch: 7.5, wave: 0.6 });
      st.sprite('tools', { box: i, x: x + (i === 1 ? -hw * 0.02 : 0), y: y + hh * 0.02, h, w: undefined, rot: sw + tipped, draw: k, fill: es(k, 0.3, 1), clip, ...pal, mis: 2 });
    }
  }
  /** Under the keel. The tone is cut in lines that swell until there is no paper left between them. */
  private under(top: number, camY: number) {
    const st = this.st, s = this.s, d = span(camY, 300, 2300), tall = st.aspect < 0.8, hw = st.hw; const clip = { x: 0, y: top + 4000, w: hw + 20, h: 4000 };
    st.flat({ a: mix3(C.verdigris, C.deep, es(d, 0, 0.8)), b: mix3(C.deep, C.ink, es(d, 0.1, 0.75)), clip, tone: [-0.12, 1.12], y: [top + 60, top + 2500], pitch: mix(9, 11, d), wave: 1, drift: -camY * 0.6 });
    const body = mix3(C.paper, C.shoal, d * 0.45), r = rng(21), n = tall ? 14 : 24;
    for (let i = 0; i < n; i++) { const z = 0.55 + r() * 0.75, depth = 520 + i * (2150 / n) + r() * 70, kind = Math.floor(r() * 12), y = (depth - camY) * z + (z < 1 ? (1 - z) * 260 : (1 - z) * 260), spd = (8 + r() * 26) * (r() < 0.5 ? 1 : -1), ph = r() * 4000, h = (64 + r() * 96) * z * (tall ? 0.72 : 1); const L = hw * 2 + 700, x = (((ph + st.t * spd * z + s * 60 * Math.sign(spd)) % L) + L) % L - L / 2; if (Math.abs(y) > 700) continue; const box = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11][kind] % (st.art.deep?.b?.length ?? 12); st.sprite('deep', { box, x, y: y + (this.reduced ? 0 : Math.sin(st.t * 0.9 + i) * 8), h, flip: spd > 0, rot: (this.reduced ? 0 : Math.sin(st.t * 0.7 + i * 2) * 0.05), sway: 0.5, draw: es(y, 560, 120, (q) => q), fill: es(y, 480, 60), paper: mix3(body, C.deep, z < 0.8 ? 0.4 : 0), boil: 1, mis: 0.8 }); }
    // the line goes down
    const lx = tall ? -40 : 40, haul = es(s, AT.eye - 0.5, AT.eye + 0.2, into), ly = Math.min(150, 235 - camY + (s - (AT.deep - 0.2)) * 1500) - haul * 1500, y0 = Math.max(-560, 150 - camY); if (s > AT.deep - 0.15) {
      const pts: V2[] = []; for (let i = 0; i <= 60; i++) { const k = i / 60, y = mix(y0, ly - 150, k); const w = this.reduced ? 0 : Math.sin(y * 0.006 + st.t * 1.2 + camY * 0.004) * 10 * Math.sin(k * Math.PI) + bell(s, AT.eye - 1.1, AT.eye - 0.7, AT.eye - 0.5, AT.eye) * Math.sin(st.t * 19 + k * 9) * 5; pts.push([st.X(lx + w), st.Y(y)]); }
      if (ly > y0 + 150) st.stroke(pts, { w: 13 * st.U, twist: 26 * st.U, c: C.vermilion, c2: mix3(C.vermilion, C.ink, 0.75) });
      st.sprite('lead', { x: lx, y: ly - 160, h: 320, ay: 0, rot: this.reduced ? 0 : Math.sin(st.t * 1.2) * 0.015, mis: 1 });
    }
    // and something comes to look at it
    const lk = span(s, AT.eye - 1.25, AT.eye + 0.1); if (lk > 0) { const w = tall ? hw * 4.4 : hw * 2.7; st.sprite('leviathan', { x: mix(hw + w * 0.5, tall ? hw * 1.1 : hw * 0.22, out(lk)), y: 210 - lk * 120 + (this.reduced ? 0 : Math.sin(st.t * 0.6) * 10), w, draw: es(lk, 0.1, 0.8, (q) => q), fill: es(lk, 0.02, 0.72, (q) => q), paper: mix3(C.deep, C.shoal, 0.75), ink: mix3(C.ink, C.abyss, 0.3), sway: 0.6, boil: 2, soft: 0.1 }); }
  }
  private eyeBox() { const st = this.st, s = this.s, open = es(s, AT.eye, AT.eye + 0.6, out), z = into(span(s, AT.eye + 0.75, AT.storm)), w0 = Math.max(st.hw * 1.78, 700), h0 = w0 / EYE.a, g = Math.exp(z * 4.2); const h = h0 * g, w = w0 * g, gx = this.gaze[0] * (1 - z), gy = this.gaze[1] * (1 - z); return { open, z, w, h, x: (0.5 - EYE.x) * w * z, y: (0.5 - EYE.y) * h * z + mix(0, 0, z), hh: Math.min(h0 * 0.5, 330) * open * g, hw: (Math.min(w0, st.hw * 1.74) / 2) * Math.max(1, g), r: EYE.r * h * (1 - 0.06 * Math.sin(st.t * 1.7) * (1 - z)), px: (EYE.x - 0.5 + gx / EYE.a) * w + (0.5 - EYE.x) * w * z, py: (EYE.y - 0.5 + gy) * h + (0.5 - EYE.y) * h * z }; }
  private eye() { const st = this.st, e = this.eyeBox(); if (e.open <= 0) return; const clip = { x: 0, y: 0, w: e.hw, h: Math.max(2, e.hh) }; st.flat({ a: C.ink, alpha: es(this.s, AT.eye, AT.eye + 0.5) * 0.72, clip: { x: 0, y: 0, w: 9000, h: 9000 } }); st.sprite('eye', { x: e.x, y: e.y, w: e.w, clip, look: [EYE.x, EYE.y, EYE.a, EYE.r * 1.32], gaze: [(this.gaze[0] / EYE.a) * (1 - e.z), this.gaze[1] * (1 - e.z)], boil: 1.6, mis: 2, paper: C.paper }); }
  pupil() { const st = this.st, s = this.s; if (s < AT.eye + 0.02) return null; const e = this.eyeBox(); return { x: st.X(e.x + (EYE.x - 0.5 + (this.gaze[0] / EYE.a) * (1 - e.z)) * e.w), y: st.Y(e.y + (EYE.y - 0.5 + this.gaze[1] * (1 - e.z)) * e.h), r: Math.min(e.r, e.hh * 0.99) * st.U, full: e.z >= 1 }; }

  // -------------------------------------------------------------- storm, then night
  two = () => {
    const st = this.st, s = this.s, K = st.k, hw = st.hw, rough = this.calm, tall = st.aspect < 0.8, n = es(s, AT.night - 0.5, AT.night + 0.5), sw = es(s, AT.night - 0.52, AT.night - 0.1);
    st.flat({ a: mix3(mix3(C.abyss, C.deep, 0.3), C.night, n), b: mix3(C.ink, C.dusk, n), tone: [mix(1.05, 0.0, n), mix(0.35, 0.55, n)], y: [-520, 340], pitch: 8, wave: mix(2.2, 0.3, n), drift: st.t * 16 * rough });
    // the sky is a chart too
    const sk = es(s, AT.night + 0.1, AT.night + 1.1, (x) => x); if (sk > 0) { const d = tall ? hw * 2.5 : Math.min(1500, hw * 1.75); st.sprite('sky', { x: 0, y: -70 + (1 - sk) * 30 + span(s, AT.night, AT.dawn) * 90, h: d, rot: -s * 0.16 - st.t * 0.006, lines: true, draw: sk, fill: 0, ink: mix3(C.paper, C.dusk, 0.25), alpha: 0.72, boil: 0.8, clip: { x: 0, y: -2000 + 262, w: 5000, h: 2000 } }); }
    const len = es(rough, 0.06, 0.8); st.rain({ len, speed: this.fall, slant: mix(0.12, 0.5, rough), alpha: mix(1, 0.55, len), twinkle: 1 - len, dens: mix(0.62, 0.75, len), clip: { x: 0, y: -2000 + mix(262, 2600, len), w: 5000, h: 2000 } });
    const R = es(s, AT.storm - 1.2, AT.storm + 0.1), leave = es(s, AT.night - 0.7, AT.night + 0.4), shake = this.reduced ? 0 : Math.sin(st.t * 31) * 2.5 * rough * (this.hold ? 0.3 : 1);
    if (leave < 1) {
      st.sprite('clouds', { tile: true, h: 330 * mix(1, K, 0.5), y: -520 - leave * 420 + shake * 0.4, ay: 0, shift: st.t * 0.02 + 0.2, fill: 1, paper: mix3(C.paper, C.shoal, 0.45), sway: 0.35 });
      const bk = es(s, AT.storm - 0.75, AT.storm + 0.25, (x) => x) * (1 - es(s, AT.storm + 0.95, AT.storm + 1.45, (x) => x)), puff = this.reduced ? 0 : Math.max(0, Math.sin(st.t * 1.7)); st.sprite('boreas', { x: hw * (tall ? 0.42 : 0.56) + puff * 10, y: -190 + shake, h: (560 + puff * 16) * mix(1, K, 0.65), rot: -0.04 + puff * 0.015, draw: bk, fill: bk, sway: 0.7, boil: 2.4, mis: 2 });
      const wk = es(s, AT.storm + 0.85, AT.storm + 1.75), gone = es(s, AT.night - 0.55, AT.night + 0.35); st.sprite('wave', { x: mix(hw + 800, hw * (tall ? 0.95 : 0.5), wk) + gone * 1100, y: mix(560, 150, wk) + (this.reduced ? 0 : Math.sin(st.t * 0.9) * 16 * rough) + gone * 500, h: mix(820, 1080, wk) * mix(1, K, 0.35), rot: 0.06 - wk * 0.07, sway: 1, boil: 2.2, paper: C.paper, mis: 2 });
    }
    const down = es(s, AT.night - 0.3, AT.night + 0.25), cr = (h: number, y: number, sp: number, ph: number, paper = C.paper) => st.sprite('crests', { tile: true, h: h * mix(1, K, 0.5), y: y + down * 640 + (1 - R) * 120 + (this.reduced ? 0 : Math.sin(st.t * 1.5 + ph * 9) * 22 * rough), ay: 0, shift: ph + st.t * sp, sway: 1.1, paper, boil: 2, fill: 1 });
    if (down < 1) { cr(400, 10, -0.03, 0.2, mix3(C.shoal, C.paper, 0.18)); cr(430, 95, -0.05, 0.63, mix3(C.shoal, C.paper, 0.55)); }
    const ny = 262, night = (h: number, y: number, sp: number, ph: number, paper: typeof C.ink) => st.sprite('swell', { tile: true, h: h * mix(1, K, 0.5), y: y + (1 - sw) * 420, ay: 0, shift: ph + st.t * sp, sway: 0.4, paper, ink: C.ink, fill: 1, boil: 1 });
    if (sw > 0) { st.flat({ a: C.night, b: C.ink, clip: { x: 0, y: ny + 1000 + (1 - sw) * 420, w: 5000, h: 1000 }, alpha: 1, tone: [0.2, 1], y: [ny, 620], pitch: 8 }); night(110, ny - 8, 0.004, 0.3, mix3(C.dusk, C.shoal, 0.32)); }
    const roll = this.reduced ? 0 : Math.sin(st.t * 1.5) * mix(0.02, 0.2, rough) * (this.hold ? 0.35 : 1) - rough * (this.hold ? 0.12 : 0.02), shY = mix(330, 296, n) + (this.reduced ? 0 : Math.sin(st.t * 1.5 + 0.8) * mix(4, 34, rough)); st.sprite('ship', { x: mix(tall ? -60 : -hw * 0.22, tall ? 0 : 40, n) + shake, y: shY, h: mix(400, 200, n) * mix(1, K, 0.7), ax: 0.48, ay: 0.96, rot: roll, flutter: mix(0.5, 1.5, rough), paper: mix3(C.paper, C.shoal, n * 0.35), red: mix3(C.vermilion, C.night, n * 0.12), boil: mix(1, 2.2, rough) });
    const front = es(s, AT.night - 0.55, AT.night - 0.2); if (front < 1) cr(440, 235 + front * 420, -0.085, 0.4);
    if (sw > 0) { night(150, ny + 48, 0.008, 0.6, mix3(C.dusk, C.shoal, 0.18)); night(230, ny + 120, 0.014, 0.1, mix3(C.night, C.dusk, 0.55)); }
    // the astrolabe comes down between you and the sky
    const ak = es(s, AT.night + 0.75, AT.night + 1.35, out) * (1 - es(s, AT.dawn - 0.25, AT.dawn + 0.5, into)); if (ak > 0) { const h = tall ? 520 : 780, x = tall ? 0 : -hw * 0.34, y = mix(-1150, tall ? -90 : -30, ak), sw = this.reduced ? 0 : Math.sin(st.t * 0.8) * 0.018; const top = y - h * 0.5; st.stroke([[st.X(x), st.Y(-520)], [st.X(x), st.Y(top + 12)]], { w: 5 * st.U, c: C.gamboge, c2: C.ink, twist: 14 * st.U }); st.sprite('astrolabe', { x, y: top, h, ay: 0, rot: sw, mis: 2 }); const hx = x - Math.sin(sw) * h * HUB, hy = top + Math.cos(sw) * h * HUB; this.hub = [hx, hy]; const good = this.sighted; st.sprite('alidade', { x: hx, y: hy, w: h * 0.84, ay: 0.58, rot: this.aim + sw, mis: 2 }); const p0: V2 = [st.X(hx), st.Y(hy)], L = 3000 * st.U, d: V2 = [Math.cos(this.aim + sw), Math.sin(this.aim + sw)]; const r0 = h * 0.43 * st.U; const star = this.star(), far = Math.hypot(star[0] - hx, star[1] - hy) * st.U; st.stroke([[p0[0] + d[0] * r0, p0[1] + d[1] * r0], [p0[0] + d[0] * mix(L, far, good), p0[1] + d[1] * mix(L, far, good)]], { w: 1.8 * st.dpr, c: C.vermilion, dash: 10 * st.dpr, alpha: ak * mix(0.55, 1, good) }); const pu = 1 + Math.sin(st.t * 3) * 0.12; for (let i = 0; i < 3; i++) { const f = (st.t * 0.45 + i / 3) % 1, rr = (26 + f * 62) * st.U, c: V2[] = []; for (let a = 0; a <= 48; a++) c.push([st.X(star[0]) + Math.cos((a / 24) * Math.PI) * rr, st.Y(star[1]) + Math.sin((a / 24) * Math.PI) * rr]); st.stroke(c, { w: 1.8 * st.dpr, c: mix3(C.gamboge, C.vermilion, 1 - good), alpha: ak * (1 - f) }); } st.sprite('sun', { x: star[0], y: star[1], h: (58 + good * 34) * pu, gold: mix3(C.gamboge, C.vermilion, 1 - good), boil: 0, alpha: ak, mis: 0, rot: st.t * 0.2 }); }
  };
  hub: V2 = [0, 0]; star(): V2 { const st = this.st; return st.aspect < 0.8 ? [st.hw * 0.62, -385] : [st.hw * 0.3, -335]; }

  // -------------------------------------------------------------- landfall
  three = () => {
    const st = this.st, s = this.s, hw = st.hw, K = st.k, tall = st.aspect < 0.8, a = s - AT.land, hor = 110 - a * 18;
    st.flat({ a: C.gamboge, b: mix3(C.gamboge, C.vermilion, 0.75), tone: [0.0, 0.55], y: [-300, hor + 120], pitch: 8, wave: 0.8 });
    st.sprite('sun', { x: hw * 0.2, y: hor + 130 - a * 120 - span(s, AT.dawn, AT.land) * 160, h: 560 * mix(1, K, 0.5), gold: C.paper, rot: st.t * 0.01, fill: 1, draw: es(s, AT.dawn, AT.land + 0.3, (q) => q) });
    const ck = es(s, AT.dawn + 0.45, AT.land + 0.85, (x) => x), cw = Math.max(hw * 1.75, 1050) * (1 + a * 0.05), cx = hw * (tall ? 0.3 : 0.16) - a * 34; const coast = (o: object, k = 1, ox = 0, oy = 0) => st.sprite('coast', { x: ox + (cx - ox) * k, y: oy + (hor + 6 - oy) * k, w: cw * k, ay: 1, draw: ck, fill: es(ck, 0.15, 1), ...o });
    coast({});
    st.flat({ a: C.verdigris, b: C.ink, clip: { x: 0, y: hor + 1000, w: 5000, h: 1000 }, tone: [0.08, 0.62], y: [hor, 640], pitch: 8, wave: 0.7 });
    const strip = (h: number, y: number, sp: number, ph: number, p: typeof C.ink) => st.sprite('swell', { tile: true, h: h * mix(1, K, 0.5), y: y + (this.reduced ? 0 : Math.sin(st.t + ph * 9) * 6), ay: 0, shift: ph + st.t * sp, sway: 0.8, paper: p, fill: 1, boil: 1 });
    strip(90, hor - 4, 0.006, 0.2, mix3(C.shoal, C.paper, 0.3)); strip(140, hor + 60, 0.01, 0.6, mix3(C.shoal, C.paper, 0.15));
    const hd = es(s, AT.land + 0.2, AT.land + 1.3, out); st.sprite('headland', { x: hw + mix(900, 40, hd) - a * 46, y: hor + 296, h: 780 * mix(1, K, 0.4), ax: 0.62, ay: 1, boil: 1.4, draw: es(hd, 0, 0.7, (q) => q), fill: 1 });
    strip(215, hor + 158, 0.018, 0.85, mix3(C.shoal, C.paper, 0.5));
    const seq = [0, 2, 4, 5, 4, 3]; for (let i = 0; i < 6; i++) { const f = Math.floor(st.t * 6.5 + i * 1.3) % 6, L = hw * 2 + 600, x = hw + 300 - ((st.t * (38 + i * 8) + i * 331 + a * 260) % L); st.sprite('birds', { x, y: -330 + (i * 97) % 260 + Math.sin(st.t * 1.1 + i) * 16, h: (58 + (i % 3) * 26) * mix(1, K, 0.5), box: seq[f], boil: 0.8 }); }
    strip(280, hor + 300, 0.03, 0.4, C.paper);
    // the glass
    const g = es(s, AT.land + 0.75, AT.land + 1.2, out) * (1 - es(s, AT.sheet - 0.1, AT.sheet + 0.3)); if (g > 0) { const r = (tall ? 165 : 205) * g, [x, y] = this.spy, clip = { x, y, w: r, h: r, r }, M = 2.5, hz = y + (hor + 6 - y) * M; st.flat({ a: C.gamboge, b: mix3(C.gamboge, C.vermilion, 0.7), clip, tone: [0.0, 0.5], y: [y - r * 2, hz], pitch: 10 }); coast({ clip, draw: 1, fill: 1, boil: 2.6 }, M, x, y); this.ring(x, y, r); }
    const nk = es(s, AT.land + 0.35, AT.land + 1.15, out); st.sprite('navigator', { x: tall ? -hw * 0.42 : -hw * 0.56, y: 560 + (1 - nk) * 1150 + a * 8 + (this.reduced ? 0 : Math.sin(st.t * 0.9) * 5), h: tall ? 720 : 1010, ay: 1, rot: this.reduced ? 0 : Math.sin(st.t * 0.9) * 0.008, boil: 1.6, mis: 2.2, flutter: 0.15 });
  };
  private ring(x: number, y: number, r: number) { const st = this.st, pts: V2[] = []; for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2; pts.push([st.X(x + Math.cos(a) * (r + 5)), st.Y(y + Math.sin(a) * (r + 5))]); } st.stroke(pts, { w: 17 * st.U, c: C.ink }); st.stroke(pts, { w: 10 * st.U, c: C.gamboge }); st.stroke(pts.map(([a, b]) => [a, b] as V2), { w: 1.5 * st.dpr, c: C.ink }); }

  // -------------------------------------------------------------- the blank, and what was drawn there
  mapCam(W = this.st.W, H = this.st.H, tall = this.st.aspect < 0.8) {
    const k = inOut(span(this.s, AT.map - 0.15, AT.map + 0.95)), za = Math.min((W * 0.9) / R2[2], (H * 0.8) / R2[3]) * (tall ? 1.02 : 1), zb = Math.min((W * 0.955) / SHEET[0], (H * 0.9) / SHEET[1]); const ax = Math.min(R2[0] + R2[2] / 2 - 0.2, SHEET[0] - 0.12 - W / za / 2), ay = R2[1] + R2[3] / 2;
    const z = Math.exp(mix(Math.log(za), Math.log(zb), k)), q = za === zb ? k : (1 / z - 1 / za) / (1 / zb - 1 / za); return new Cam(mix(ax, SHEET[0] / 2, q), mix(ay, SHEET[1] / 2, q), z, 0, W / 2, mix(H / 2, H * 0.478, k), H * 1.45);
  }
  four = () => this.map(this.mapCam(), inOut(span(this.s, AT.map - 0.15, AT.map + 0.95)));
  map(cam: Cam, k: number, still = false) {
    const st = this.st, s = this.s, isl = st.island, g = still ? 1 : this.grown, flood = still ? 60 : g <= 0 ? 0 : 0.2 + span(g, 0.08, 1) ** 1.5 * 34, ha = this.headA;
    this.lastCam = cam;
    st.chart({ cam, level: 0, names: 1, grow: isl.closed ? es(g, 0, 0.55) : 0, rhumb: 40, rhumb2: 24, rhumbA: mix(0.34, 0.5, k), sheet: true, flood: [isl.centre[0], isl.centre[1], g > 0 ? flood : -20, 2.6], grid: 0.5, hot: es(k, 0.4, 0.9), hotLen: 2.4 + es(k, 0.5, 1) * 2.6, head: [Math.sin(ha), Math.cos(ha)], rip: still ? 0 : 0.8, out: C.vermilion, blank: C.paper });
    const D = es(k, 0.15, 0.85);
    if (D > 0) {
      this.marks(st.title.marks.filter((_, i) => i % 2 === 0), cam, () => D); this.flatRose(cam, ROSE[0], ROSE[1], 4.4, D, 0); const r = cam.at(ROSE[0], ROSE[1]); st.sprite('sun', { px: true, x: r.x, y: r.y, h: 1.9 * r.k, draw: D, boil: 0.6, mis: 0.4 });
      const put = (n: string, x: number, y: number, h: number, o = {}) => { const p = cam.at(x, y); st.sprite(n, { px: true, x: p.x, y: p.y, h: h * p.k, draw: D, fill: D, boil: 0.8, mis: 0.5, ...o }); };
      put('leviathan', 22.5, 15.1, 3.4); put('boreas', 28.7, 17.0, 3.5); put('deep', 18.3, 2.3, 1.1, { box: 4 }); for (const [x, y] of [[23.3, 10.42]]) if (isl.at(x, y) > 0.9) this.flatRose(cam, x, y, 1.15, D, 0); put('cartouche', 5.75, 4.65, 6.3);
      if (this.cart) put2(this, cam, 5.75, 4.12, 4.35, D);
      for (const [n, x, y, h] of [['nobottom', 24.9, 13.1, 0.5], ['wind', 28.2, 14.75, 0.46], ['course', 17.0, 8.35, 0.46]] as [string, number, number, number][]) { const p = cam.at(x, y); st.sprite(st.text[n], { px: true, x: p.x, y: p.y, h: h * p.k, ink: C.paper, draw: D, boil: 0.3 }); }
      put('deep', 18.9, 12.2, 0.9, { box: 2 }); put('deep', 8.8, 8.5, 0.85, { box: 10, flip: true }); put('deep', 29.8, 2.0, 0.8, { box: 6 });
    }
    // the track, and the ship at the end of it
    const ri = still ? ROUTE.length - 1 : es(k, 0.1, 1) * (ROUTE.length - 1); if (D > 0) { this.route(cam, 0, ri); const e = this.on(ri), p = cam.at(e[0], e[1]); st.sprite('ship', { px: true, x: p.x, y: p.y, h: 1.45 * p.k, ay: 0.95, flutter: 0.4, boil: 0.4, mis: 0.4, rot: this.reduced ? 0 : Math.sin(st.t) * 0.03, flip: ri > 220 }); }
    if (isl.closed) this.marks(isl.marks, cam, (m) => span(g, 0.18 + m.t * 0.5, 0.32 + m.t * 0.5));
    // terra incognita, and what becomes of the "in"
    const T = st.text, size = 1.5, ins = isl.closed ? es(g, 0.35, 0.62) : 0, ys = isl.closed ? Math.max(R2[1] + 0.55, Math.min(...isl.path.map((p) => p[1])) - 0.85) : 5.6, y = mix(5.7, ys, ins), sc = mix(1, 0.52, ins) * size, w = [T.terra.a, T.in.a, T.cognita.a].map((q) => q * sc * 0.86), total = w[0] + w[1] + w[2] + 0.7 * sc, cxm = mix(24.1, isl.closed ? clamp(isl.centre[0], R2[0] + total / 2, R2[0] + R2[2] - total / 2) : 24.1, ins); let x = cxm - total / 2; const lk = still ? 1 : es(s, AT.sheet + 0.25, AT.draw + 0.1, (q) => q), fade = isl.closed ? 1 : 1 - 0.72 * es(this.path.length, 0, 40); const ink = mix3(mix3(C.paper, C.ink, 0.42 * fade + 0.1), C.paper, isl.closed ? es(g, 0.25, 0.4) : 0);
    [T.terra, T.in, T.cognita].forEach((sp, i) => { if (i === 1) x += 0.7 * sc; const p = cam.at(x + (sp.a * sc) / 2 - 0.07 * sc * sp.a, y); st.sprite(sp, { px: true, x: p.x, y: p.y, h: sc * p.k, draw: span(lk, i * 0.28, i * 0.28 + 0.44), ink, boil: 0.5, alpha: i === 1 ? 1 - 0.35 * ins : 1 }); if (i === 1 && isl.closed) { const a = cam.at(x - 0.05, y - 0.02), b = cam.at(x + w[1] + 0.02, y + 0.1 * sc); st.stroke([[a.x, a.y], [(a.x + b.x) / 2, (a.y + b.y) / 2 - 3], [b.x, b.y]], { w: 6 * st.dpr * clamp(cam.z / (82 * st.dpr), 0.6, 1.2), c: C.vermilion, len: still ? 1 : es(g, 0.58, 0.72), taper: true }); } x += w[i]; });
    // the line as it is drawn
    if (!isl.closed && this.path.length > 1) { const pts = this.path.map(([a, b]) => { const p = cam.at(a, b); return [p.x, p.y] as V2; }); st.stroke(dense(pts, 5), { w: 4.2 * st.dpr, c: C.ink, taper: true }); const a = pts[0]; st.sprite('sun', { px: true, x: a[0], y: a[1], h: 20 * st.U * (1 + 0.1 * Math.sin(st.t * 4)), gold: C.vermilion, boil: 0, mis: 0 }); }
    if (!still && this.handA > 0.01) { const tip = this.tip(cam); const h = clamp((st.H - tip[1]) * 1.04, 560 * st.U * mix(st.k, 1, 0.3), 860 * st.U * mix(st.k, 1, 0.3)); st.sprite('hand', { px: true, x: tip[0] + (1 - this.handA) * st.W * 0.7, y: tip[1] + (1 - this.handA) * st.H * 0.6 + (this.drawing || this.auto > 0 ? 0 : -6 * st.U + Math.sin(st.t * 1.6) * 4 * st.U), h, ax: 0.002, ay: 0.01, boil: 1.2, mis: 2, rot: Math.sin(tip[0] * 0.004 + tip[1] * 0.006) * 0.03 }); }
  }
  handA = 0; private tipS: V2 = [0, 0];
  private tip(cam: Cam): V2 { if (this.auto > 0 && this.path.length && !this.drawing && !this.st.island.closed) { const p = cam.at(...this.path[this.path.length - 1]); return [p.x, p.y]; } return this.tipS; }

  // -------------------------------------------------------------- what the visitor does
  get canDraw() { return this.s > AT.sheet + 0.45 && this.s < AT.map - 0.1 && !this.st.island.closed; }
  press() { this.hold = true; if (this.canDraw) { this.drawing = true; this.auto = 0; this.path = []; this.own = true; this.add(); } if (this.s < AT.tilt) this.st.ripple.drop(this.ptr[0] / this.st.W, this.ptr[1] / this.st.H, 0.03, 0.9); }
  release() { this.hold = false; if (this.drawing) { this.drawing = false; this.finish(); } }
  add() { const p = this.lastCam!.un(this.ptr[0], this.ptr[1]), q: V2 = [clamp(p[0], R2[0] + 0.5, R2[0] + R2[2] - 0.6), clamp(p[1], R2[1] + 0.5, R2[1] + R2[3] - 0.5)], l = this.path[this.path.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 0.05) this.path.push(q); if (this.path.length > 40) { const a = this.path[0]; let len = 0; for (let i = 1; i < this.path.length; i++) len += Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]); if (len > 5 && Math.hypot(a[0] - q[0], a[1] - q[1]) < 0.22) { this.drawing = false; this.finish(); } } }
  finish() { if (this.st.island.close(this.path)) { this.closedAt = this.st.t; this.grown = 0; this.make(); this.onClose(); } else { this.path = []; this.own = false; this.small = this.st.t; } }
  redraw() { this.st.island.clear(); this.path = []; this.grown = 0; this.auto = 0; this.own = false; }
  /** The title in the corner, which is different for everyone. */
  make() {
    const gl = this.st.gl, d = new Date(), date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), l = Math.abs(this.lat), deg = `${Math.floor(l)}° ${String(Math.floor((l % 1) * 60)).padStart(2, '0')}′`; const lines: [string, string, number, number][] = [['Cartographia', '$ "Young Serif"', 118, 0.27], ['being a true chart of one voyage', 'italic $ "IM Fell Double Pica"', 54, 0.46], [`Course ${POINTS[this.heading].toLowerCase()}`, '$ "IM Fell Double Pica"', 50, 0.615], [`Latitude ${deg}. Depth, no bottom`, '$ "IM Fell Double Pica"', 50, 0.735], [`${this.own ? 'Coast drawn by hand' : 'Coast drawn in passing'}, ${date}`, 'italic $ "IM Fell Double Pica"', 44, 0.865]];
    this.cart = drawn(gl, 1000, 560, (c) => { c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [t, f, z, y] of lines) { let q = z; c.font = f.replace('$', `${q}px`); while (c.measureText(t).width > 940) c.font = f.replace('$', `${--q}px`); c.fillText(t, 500, y * 560); } }, null, (x, y) => y * 0.8 + x * 0.2);
  }
  intro = 0;
  update(dt: number) {
    const st = this.st, s = this.s, { W, H } = st, u: V2 = [(this.ptr[0] - W / 2) / st.U, (this.ptr[1] - H / 2) / st.U], near = (p: V2, q: V2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    this.intro = Math.min(1, this.intro + dt / (this.reduced ? 0.4 : 3.4));
    // water
    if (s < AT.sea && this.here) { const d = near(this.ptr, this.lastPtr) / W; if (d > 0.001) st.ripple.drop(this.ptr[0] / W, this.ptr[1] / H, 0.02, Math.min(0.3, d * 9) * (Math.sin(st.t * 30) > 0 ? 1 : 0.7)); }
    if (s < AT.tilt) { const d = near(this.shipScreen, this.lastShip); if (d > 0.0004 && d < 0.1) st.ripple.drop(this.shipScreen[0], this.shipScreen[1], 0.012, Math.min(0.22, d * 24)); }
    if (this.drawing || (this.auto > 0 && !st.island.closed && this.path.length)) { const p = this.tip(this.lastCam!); st.ripple.drop(p[0] / W, p[1] / H, 0.012, 0.06); }
    this.lastShip = [...this.shipScreen]; this.lastPtr = [...this.ptr]; if (s < AT.sea || s > AT.sheet) st.ripple.step([0, s > AT.tilt && s < AT.sheet ? 0 : clamp((-this.v * dt) * (s > AT.rose - 0.3 && s < AT.course ? 0.25 : 0.0), -0.05, 0.05)]);
    // the heading, boxed to the nearest of thirty-two
    if (s > AT.course && s < AT.tilt && this.here && this.lastCam) { const c = this.lastCam.at(...ROSE), a = Math.atan2(this.ptr[0] - c.x, c.y - this.ptr[1]); this.heading = (Math.round((a / (Math.PI * 2)) * 32) + 32) % 32; } const want = (this.heading / 32) * Math.PI * 2; this.headA += Math.atan2(Math.sin(want - this.headA), Math.cos(want - this.headA)) * (1 - Math.exp(-dt * 9));
    const gz: V2 = this.here ? [clamp(u[0] / st.hw, -1, 1) * 0.16, clamp(u[1] / 500, -1, 1) * 0.1] : [Math.sin(st.t * 0.5) * 0.1, Math.sin(st.t * 0.37) * 0.05]; this.gaze = [damp(this.gaze[0], gz[0], 5, dt), damp(this.gaze[1], gz[1], 5, dt)];
    // weather
    const c0 = 1 - es(s, AT.night - 0.7, AT.night + 0.25); this.calm = c0; if (s > AT.eye && s < AT.dawn + 1) { this.fall = (this.fall + dt * 1500 * c0 * c0) % 1e6; this.nextFlash -= dt; const storm = bell(s, AT.eye + 0.8, AT.storm, AT.night - 0.8, AT.night - 0.4); if (this.nextFlash < 0) { this.nextFlash = 2.2 + Math.random() * 4; this.flashT = 0.26; } this.flashT = Math.max(0, this.flashT - dt); this.flash = this.reduced ? 0 : storm * (this.flashT > 0.2 ? 0.42 : this.flashT > 0.14 ? 0 : this.flashT * 1.6); if (this.hold && storm > 0.3) this.helm += dt; } else this.flash = 0;
    // the star
    if (s > AT.night + 0.9 && s < AT.dawn) { const [hx, hy] = this.hub, st2 = this.star(), toStar = Math.atan2(st2[1] - hy, st2[0] - hx); let a = this.here && !this.sighted0 ? Math.atan2(u[1] - hy, u[0] - hx) : mix(0.1, toStar, es(s, AT.night + 1.3, AT.dawn - 0.5)); const miss = Math.abs(Math.atan2(Math.sin(a - toStar), Math.cos(a - toStar))); if (!this.sighted0 && this.here && miss < 0.035 && near(u, this.hub) > 150) this.sighted0 = true; if (s > AT.dawn - 0.5) this.sighted0 = true; if (this.sighted0) a = toStar; this.aim += Math.atan2(Math.sin(a - this.aim), Math.cos(a - this.aim)) * (1 - Math.exp(-dt * 10)); this.sighted = damp(this.sighted, this.sighted0 ? 1 : 0, 6, dt); const el = (-this.aim * 180) / Math.PI; this.lat = this.sighted0 ? mix(el, Math.abs((-toStar * 180) / Math.PI), this.sighted) : el; }
    // the glass
    const tall = st.aspect < 0.8, idle: V2 = [st.hw * (tall ? 0.1 : 0.22) + Math.sin(st.t * 0.33) * st.hw * 0.22, -10 + Math.sin(st.t * 0.5) * 40], sp: V2 = this.here ? u : idle; this.spy = [damp(this.spy[0], sp[0], 6, dt), damp(this.spy[1], Math.min(sp[1], 60), 6, dt)];
    // the coast
    const A = s > AT.sheet + 0.3 && s < AT.map && (!st.island.closed || this.grown < 0.06) ? 1 : 0; this.handA = damp(this.handA, A, A ? 5 : 3, dt); const rest: V2 = [W * 0.5, H * 0.62]; const tw = this.here ? this.ptr : rest; this.tipS = [damp(this.tipS[0], tw[0], this.drawing ? 60 : 14, dt), damp(this.tipS[1], tw[1], this.drawing ? 60 : 14, dt)];
    if (this.drawing) this.add();
    if (!st.island.closed && s > AT.map - 0.12) { this.drawing = false; if (this.path.length > 8 && this.own) this.finish(); if (!st.island.closed) { this.own = false; this.path = DEFAULT.slice(); this.finish(); } }
    if (!st.island.closed && !this.drawing && s > AT.draw + 0.5) { const k = span(s, AT.draw + 0.6, AT.map - 0.35); if (k > 0 && !this.own) { this.auto = k; const n = Math.max(2, Math.floor(DEFAULT.length * k)); this.path = DEFAULT.slice(0, n); if (k >= 1) this.finish(); } } else if (!st.island.closed && this.auto > 0 && s <= AT.draw + 0.5 && !this.drawing) { this.auto = 0; if (!this.own) this.path = []; }
    if (st.island.closed) this.grown = Math.min(1, this.grown + dt / (this.reduced ? 0.6 : 4.6));
  }
  sighted0 = false;
}
function put2(v: Voyage, cam: Cam, x: number, y: number, w: number, D: number) { const p = cam.at(x, y); v.st.sprite(v.cart!, { px: true, x: p.x, y: p.y, w: w * p.k, draw: es(D, 0.5, 1), boil: 0, soft: 0.1 }); }
function dense(p: V2[], step = 9): V2[] { if (p.length < 2) return p; const o: V2[] = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (step * 1.5))); for (let k = 1; k <= n; k++) o.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); } return o; }
