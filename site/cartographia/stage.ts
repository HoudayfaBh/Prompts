import { loadArt, FIRST, NAMES, lettering, rose, type Art, type Sprite } from './art';
import { GL, OFF, corners, type Program, type Target } from './gl';
import { chartFS, compFS, flatFS, fullVS, lineFS, lineVS, quadVS, rainFS, spriteFS } from './glsl';
import { Island, R1, R2, ROSE, SHEET, Title } from './land';
import { Ripple } from './ripple';
import { C, clamp, type RGB, type V2, type V4 } from './util';

export interface Opt { x?: number; y?: number; w?: number; h?: number; ax?: number; ay?: number; rot?: number; box?: number; flip?: boolean; draw?: number; fill?: number; soft?: number; ink?: RGB; paper?: RGB; red?: RGB; gold?: RGB; alpha?: number; flutter?: number; sway?: number; boil?: number; lines?: boolean; mis?: number; tile?: boolean; shift?: number; clip?: Clip; quad?: Float32Array; size?: V2; look?: V4; gaze?: V2; px?: boolean; fade?: number }
export interface Clip { x: number; y: number; w: number; h: number; r?: number; rough?: number; px?: boolean }
export class Cam {
  constructor(public x: number, public y: number, public z: number, public tilt = 0, public mx = 0, public my = 0, public f = 1) {}
  /** Map to screen px, with px per unit there and the clip-space w. */
  at(x: number, y: number) { const c = Math.cos(this.tilt), s = Math.sin(this.tilt), D = this.f / this.z, dx = x - this.x, dy = y - this.y, depth = D + dy * s, up = dy * c, k = this.f / Math.max(depth, 1e-3); return { x: this.mx + dx * k, y: this.my - up * k, k, w: depth }; }
  /** Screen px to map. */
  un(px: number, py: number): V2 { const c = Math.cos(this.tilt), s = Math.sin(this.tilt), D = this.f / this.z, X = px - this.mx, Y = this.my - py, rz = -c * this.f + s * Y, t = (D * c) / -Math.min(rz, -1e-4); return [this.x + X * t, this.y - s * D + (s * this.f + c * Y) * t]; }
}
export interface ChartOpt { cam: Cam; level?: number; names?: number; grow?: number; sea?: RGB; sea2?: RGB; land?: RGB; line?: RGB; band?: RGB; blank?: RGB; flood?: V4; rhumb?: number; rhumb2?: number; rhumbA?: number; grid?: number; sheet?: boolean; water?: number; ticks?: number; rip?: number; sky?: RGB; rayC?: RGB; sun?: V2; rays?: number; hot?: number; hotLen?: number; head?: V2; out?: RGB }

export class Stage {
  gl: GL; art: Art = {}; W = 1; H = 1; U = 1; aspect = 1; dpr = 1; t = 0; dt = 0; px: V2 = [0, 0]; title!: Title; island!: Island; ripple: Ripple; text: Record<string, Sprite> = {};
  private ps: Program; private pf: Program; private pc: Program; private pr: Program; private pl: Program; private pk: Program; private A?: Target; private B?: Target; ready = new Set<string>(); private line = new Float32Array(4 * 6000); target: Target | null = null; cap = 2;
  constructor(public canvas: HTMLCanvasElement) {
    const gl = (this.gl = new GL(canvas)); this.ps = gl.program(quadVS, spriteFS); this.pf = gl.program(fullVS, flatFS); this.pc = gl.program(fullVS, chartFS); this.pr = gl.program(fullVS, rainFS); this.pl = gl.program(lineVS, lineFS, 'aL'); this.pk = gl.program(fullVS, compFS); this.ripple = new Ripple(gl);
  }
  async load(on: (k: number) => void) {
    let n = 0; const all = FIRST.length + 2, up = () => on(++n / all);
    await Promise.all([document.fonts.load('80px "Young Serif"', 'CARTOGRAPHIA'), document.fonts.load('italic 40px "IM Fell Double Pica"', 'abc'), document.fonts.load('40px "IM Fell Double Pica"', 'abc'), document.fonts.load('40px "IM Fell Double Pica SC"', 'abc')]); up();
    await loadArt(this.gl, FIRST, this.art, up); this.title = new Title(this.gl); this.island = new Island(this.gl); this.art.rose = rose(this.gl); up();
    const T = this.text, sc = '$ "IM Fell Double Pica SC"', it = 'italic $ "IM Fell Double Pica"';
    T.terra = lettering(this.gl, 'TERRA', sc, { track: 40 }); T.in = lettering(this.gl, 'IN', sc, { track: 40 }); T.cognita = lettering(this.gl, 'COGNITA', sc, { track: 40 });
    T.nobottom = lettering(this.gl, 'No bottom', it, { track: 4, size: 90 }); T.wind = lettering(this.gl, 'Back in his corner', it, { track: 4, size: 90 }); T.course = lettering(this.gl, 'A new course', it, { track: 4, size: 90 }); T.drowned = lettering(this.gl, 'The old names, drowned', it, { track: 4, size: 90 });
    const rest = NAMES.filter((x) => !FIRST.includes(x)) as string[]; const order = ['swell', 'tools', 'lead', 'deep', 'eye', 'crests', 'clouds', 'wave', 'sky', 'astrolabe', 'alidade', 'coast', 'headland', 'navigator', 'hand', 'cartouche']; order.forEach((x) => { if (!rest.includes(x)) console.warn('missing sprite', x); });
    return (async () => { for (let i = 0; i < order.length; i += 4) await loadArt(this.gl, order.slice(i, i + 4), this.art, () => {}); })();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.dpr = Math.min(devicePixelRatio || 1, this.cap); this.W = Math.round(w * this.dpr); this.H = Math.round(h * this.dpr); this.aspect = w / h; this.U = this.H / 1000; this.canvas.width = this.W; this.canvas.height = this.H;
    this.gl.drop(this.A); this.gl.drop(this.B); this.A = this.gl.target(this.W, this.H); this.B = this.gl.target(this.W, this.H); this.ripple.resize(this.aspect);
  }
  /** Half the width of the screen, in units. The height is always 1000. */
  get hw() { return this.aspect * 500; }
  /** Shrinks a composition meant for a wide screen until it fits a tall one. */
  get k() { return clamp(this.hw / 640, 0.42, 1); }
  X(x: number) { return this.W / 2 + x * this.U; } Y(y: number) { return this.H / 2 + y * this.U; }
  private common(p: Program, clip?: Clip) { const line = this.dpr * clamp(Math.min(innerHeight / 900, innerWidth / 1000) , 0.75, 1.5); p.set('uRes', [this.W, this.H]); p.set('uT', this.t); p.set('uPx', line); p.set('uClip', clip ? (clip.px ? [clip.x, clip.y, clip.w, clip.h] : [this.X(clip.x), this.Y(clip.y), clip.w * this.U, clip.h * this.U]) : OFF); p.set('uRound', clip ? (clip.r ?? 0) * (clip.px ? 1 : this.U) : 0); p.set('uRough', clip ? (clip.rough ?? 0) * this.U : 0); }
  sprite(n: string | Sprite, o: Opt) {
    const s = typeof n === 'string' ? this.art[n] : n; if (!s) return; const draw = o.draw ?? 1, fill = o.fill ?? draw, al = o.alpha ?? 1; if ((draw <= 0 && fill <= 0) || al <= 0) return;
    const bx = o.box !== undefined && s.b ? s.b[o.box] : [0, 0, 1, 1], asp = s.a * ((bx[2] - bx[0]) / (bx[3] - bx[1])), u = o.px ? 1 : this.U;
    let w: number, h: number; if (o.tile) { h = o.h! * u; w = this.W; } else if (o.h !== undefined) { h = o.h * u; w = o.w !== undefined ? o.w * u : h * asp; } else { w = (o.w ?? 100) * u; h = w / asp; }
    const X = o.px ? (o.x ?? 0) : this.X(o.x ?? 0), Y = o.px ? (o.y ?? 0) : this.Y(o.y ?? 0), rot = o.rot ?? 0, dx = (0.5 - (o.ax ?? 0.5)) * w, dy = (0.5 - (o.ay ?? 0.5)) * h, c = Math.cos(rot), sn = Math.sin(rot), cx = o.tile ? this.W / 2 : X + dx * c - dy * sn, cy = Y + dx * sn + dy * c;
    const R = Math.abs(w * c) / 2 + Math.abs(h * sn) / 2, V = Math.abs(h * c) / 2 + Math.abs(w * sn) / 2; if (!o.quad && (cx + R * 1.15 < 0 || cx - R * 1.15 > this.W || cy + V * 1.15 < 0 || cy - V * 1.15 > this.H)) return;
    const pad = o.tile ? 0 : o.flutter || o.sway ? 0.05 : 0.012; const p = this.ps; this.gl.use(p); this.common(p, o.clip);
    p.set('uQ', o.quad ?? corners(this.W, this.H, cx, cy, w, h, rot, pad)); p.set('uPad', o.quad ? 0 : pad); p.set('uInkT', s.ink); p.set('uWashT', s.wash); p.set('uBox', bx); p.set('uSize', o.size ?? [w, h]);
    p.set('uTile', o.tile ? w / (h * asp) : 0); p.set('uShift', o.shift ?? 0); p.set('uDraw', draw); p.set('uFill', fill); p.set('uSoft', o.soft ?? 0.05); p.set('uAlpha', al); p.set('uFlutter', o.flutter ?? 0); p.set('uSway', o.sway ?? 0); p.set('uBoil', o.boil ?? 1.5); p.set('uLines', o.lines ? 1 : 0); p.set('uFlip', o.flip ? 1 : 0); p.set('uMis', o.mis ?? 1.1); p.set('uFade', o.fade ?? 0);
    p.set('uInk', o.ink ?? C.ink); p.set('uPaper', o.paper ?? C.paper); p.set('uRed', o.red ?? C.vermilion); p.set('uGold', o.gold ?? C.gamboge); p.set('uLook', o.look ?? OFF); p.set('uGaze', o.gaze ?? [0, 0]); this.gl.quad();
  }
  flat(o: { a: RGB; b?: RGB; clip?: Clip; alpha?: number; tone?: V2; y?: V2; pitch?: number; border?: number; wave?: number; vert?: boolean; drift?: number }) {
    const p = this.pf; if ((o.alpha ?? 1) <= 0) return; this.gl.use(p); this.common(p, o.clip); p.set('uA', o.a); p.set('uB', o.b ?? C.ink); p.set('uAlpha', o.alpha ?? 1); p.set('uTone0', o.tone?.[0] ?? 0); p.set('uTone1', o.tone?.[1] ?? 0); const y = o.y ?? [-500, 500]; p.set('uY0', this.Y(y[0])); p.set('uY1', this.Y(y[1])); p.set('uPitch', o.tone ? (o.pitch ?? 9) : 0); p.set('uBorder', o.border ?? 0); p.set('uWave', o.wave ?? 1); p.set('uVert', o.vert ? 1 : 0); p.set('uDrift', (o.drift ?? 0) * this.U); this.gl.quad();
  }
  chart(o: ChartOpt) {
    const p = this.pc, c = o.cam; this.gl.use(p); this.common(p); p.set('uCam', [c.x, c.y, c.z]); p.set('uPx', this.dpr * clamp(c.z / (82 * this.dpr), 0.62, 1.3)); p.set('uMid', [c.mx, c.my]); p.set('uTilt', c.tilt); p.set('uF', c.f); p.set('uSdf1', this.title.sdf); p.set('uSdf2', this.island.tex); p.set('uNames', this.title.names); p.set('uRip', this.ripple.tex); p.set('uR1', R1); p.set('uR2', R2);
    p.set('uLevel', o.level ?? 0); p.set('uGrow', o.grow ?? 0); p.set('uHas2', (o.grow ?? 0) > 0 ? 1 : 0); p.set('uNamesA', o.names ?? 0); p.set('uSea', o.sea ?? C.verdigris); p.set('uSea2', o.sea2 ?? C.shoal); p.set('uLand', o.land ?? C.paper); p.set('uLine', o.line ?? C.paper); p.set('uCoast', C.ink); p.set('uBand', o.band ?? C.gamboge); p.set('uBlankC', o.blank ?? C.sheet); p.set('uFlood', o.flood ?? [0, 0, 999, 1]);
    p.set('uRhumb', o.rhumb ?? 0); p.set('uRhumb2', o.rhumb2 ?? 0); p.set('uRhumbA', o.rhumbA ?? 1); p.set('uGrid', o.grid ?? 0); p.set('uSheet', o.sheet ? 1 : 0); p.set('uMargin', 1); p.set('uSize', SHEET); p.set('uWater', o.water ?? 1); p.set('uTicks', o.ticks ?? 1); p.set('uRipA', this.ripple.on ? (o.rip ?? 1) : 0); p.set('uSky', o.sky ?? C.paper); p.set('uRayC', o.rayC ?? C.gamboge); p.set('uSun', o.sun ?? [0, 0]); p.set('uSkyRays', o.rays ?? 0); p.set('uRose', ROSE); p.set('uHot', o.hot ?? 0); p.set('uHotLen', o.hotLen ?? 60); p.set('uHead', [...(o.head ?? [1, 0]), 0, 0]); p.set('uOut', o.out ?? C.ink); this.gl.quad();
  }
  rain(o: { len: number; speed: number; slant: number; alpha: number; twinkle: number; c?: RGB; dens?: number; off?: V2; clip?: Clip }) { if (o.alpha <= 0) return; const p = this.pr; this.gl.use(p); this.common(p, o.clip); p.set('uLen', o.len); p.set('uSpeed', o.speed); p.set('uSlant', o.slant); p.set('uAlpha', o.alpha); p.set('uTwinkle', o.twinkle); p.set('uDens', o.dens ?? 0.7); p.set('uC', o.c ?? C.paper); p.set('uOff', o.off ?? [0, 0]); this.gl.quad(); }
  /** A pen line through points in px. */
  stroke(pts: V2[], o: { c?: RGB; c2?: RGB; w: number; dash?: number; len?: number; alpha?: number; twist?: number; taper?: boolean; clip?: Clip }) {
    const n = Math.min(pts.length, 2900); if (n < 2) return; const d = this.line; let L = 0, h = o.w * 0.5 + 1.5;
    for (let i = 0; i < n; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m; if (i) L += Math.hypot(p[0] - a[0], p[1] - a[1]); d.set([p[0] - ty * h, p[1] + tx * h, L, h, p[0] + ty * h, p[1] - tx * h, L, -h], i * 8); }
    const p = this.pl; this.gl.use(p); this.common(p, o.clip); p.set('uC', o.c ?? C.vermilion); p.set('uC2', o.c2 ?? C.ink); p.set('uW', o.w); p.set('uDash', o.dash ?? 0); p.set('uLen', o.len === undefined ? 1e6 : o.len * L); p.set('uAlpha', o.alpha ?? 1); p.set('uTwist', o.twist ?? 0); p.set('uTaper', o.taper ? 1 : 0); this.gl.strip(d, n * 2);
  }
  /** Draws two scenes, or one, and prints them. */
  print(a: () => void, b: (() => void) | null, mode: number, k: number, at: V2, rad: number, vel: number, flash: number, dest: Target | null = null) {
    const g = this.gl.g, full = mode > 0 && b && k >= 1; this.target = full ? this.B! : this.A!;
    if (!full) { this.gl.to(this.A!); a(); } if (mode > 0 && b) { this.gl.to(this.B!); b(); }
    this.gl.to(dest); g.disable(g.BLEND); const p = this.pk; this.gl.use(p); this.common(p); p.set('uA', full ? this.B!.t : this.A!.t); p.set('uB', this.B!.t); p.set('uMode', full ? 0 : mode); p.set('uK', k); p.set('uAt', at); p.set('uRad', rad); p.set('uVel', vel); p.set('uFlash', flash); p.set('uGrain', 1); this.gl.quad(); g.enable(g.BLEND);
  }
}
