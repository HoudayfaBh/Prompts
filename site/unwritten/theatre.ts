import * as THREE from 'three';
import { ASPECT, CELADON, GREEN, INK, IVORY, OCHRE, RED, canvasTexture, rgb, tex, type Name, type Sheet } from './cast';
import * as paper from './paper';
import { blank, glyph, type Hand } from './type';
import { BH, BW, type Book } from './book';
import { clamp, damp, ease, lerp, rng, Spring, ss } from './util';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A flat thing standing in the fold. d is how far out along the floor it stands; the pages do the rest. */
class Layer {
  g = new THREE.Group(); mesh: THREE.Mesh; shade: THREE.Mesh | null; foot: THREE.Mesh | null; tilt = new Spring(0, 60, 7); dx = 0; dy = 0; rot = 0; scale = 1; k = 0.34; lift = 0.16; hinge = 0; show = true; x0: number; on = 0; word = false;
  constructor(public s: number, public d: number, public x: number, public y: number, public w: number, public h: number, map: THREE.Texture, o: { mat?: THREE.ShaderMaterial; geo?: THREE.BufferGeometry; shade?: boolean; foot?: boolean; tint?: string } = {}) {
    this.x0 = x; const geo = o.geo ?? new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0); this.mesh = new THREE.Mesh(geo, o.mat ?? paper.cutout(map, o.tint ? { tint: o.tint, print: true } : {})); this.mesh.frustumCulled = false; this.g.add(this.mesh);
    const pad = 0.7, drop = (W: number, H: number) => { const m = paper.dropped(map); m.uniforms.uPad.value.set((w + pad) / w, (h + pad) / h); m.uniforms.uAsp.value.set(1, w / h); return new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(0, h / 2, 0), m); };
    this.shade = o.shade === false ? null : drop(w + pad, h + pad); if (this.shade) this.g.add(this.shade); this.foot = o.foot === false ? null : drop(w + pad, h + pad);
    if (this.foot) { const m = this.foot.material as THREE.ShaderMaterial; m.uniforms.uK.value = 0.0; m.uniforms.uBlur.value = 0.05; }
  }
  get m() { return this.mesh.material as THREE.ShaderMaterial; }
}

export class Theatre {
  root = new THREE.Group(); layers: Layer[] = []; private book: Book; spread = 0; t = 0; ptr = new THREE.Vector2(); raw = new THREE.Vector2(); private lag = new THREE.Vector2(); pressed = false; ready = false; private prev = new Float32Array(5);
  onSound: (k: string, v?: number) => void = () => {}; onState: () => void = () => {}; ray = new THREE.Raycaster();
  constructor(book: Book) { this.book = book; }
  private put(s: number, d: number, x: number, y: number, h: number, n: Name, o: any = {}) { const l = new Layer(s, d, x, y, h * ASPECT[n], h, tex(n), o); return this.keep(l); }
  private keep(l: Layer) { this.layers.push(l); this.root.add(l.g); if (l.foot) this.root.add(l.foot); return l; }
  private word(s: number, text: [string, Hand, string, string?][], x: number, y: number, cap: number, d: number[], gap = 0.12) { const gl = text.map(([c, h, col, b]) => glyph(c, h, col, { block: b })); let w = gl.reduce((a, g) => a + g.adv + gap, -gap) * cap, cx = x - w / 2; return gl.map((g, i) => { const W = g.w * cap, H = g.h * cap, l = new Layer(s, d[i % d.length], cx + (g.adv * cap) / 2, y - g.base * cap, W, H, g.map); cx += (g.adv + gap) * cap; l.lift = 0.22; l.word = true; return this.keep(l); }); }

  // ---------------------------------------------------------------- building
  private wallMat!: THREE.ShaderMaterial; private puppets: Layer[] = []; private fire!: Layer; private men!: Layer; private sticks: Layer[] = [];
  private rows: { l: Layer; y: Float32Array; v: Float32Array; speed: number; off: number; geo: THREE.PlaneGeometry }[] = []; private wader!: Layer; private boat!: Layer; private river!: Layer[]; rivers = 1; private wipe = 99; private wipeAt = V(); private dyes = [GREEN, RED, INK, '#8c5a12', '#a8475a', '#274f8f']; private sun!: Layer;
  private arrow!: Layer; halves = 0; private ax = new Spring(0, 150, 15); private ghosts: Layer[] = []; private tort!: Layer; private from = 0; private target = 0; private ruler!: Sheet; private loupe!: Sheet; private loupeL!: Layer; private zoom = 0; private bust!: Layer;
  private slate!: Sheet; private hand!: Layer; own = ''; private row = 0; private goalRow = 0; private face!: Face; private nib = V(0, 3, 0); private crowd: Layer[] = []; private upto = 0; done = false;
  build() {
    const { book } = this; const back = (i: number, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => { const t = canvasTexture(w, h, (g) => draw(g, w, h)); const m = book.fronts[i].material as THREE.ShaderMaterial; m.uniforms.map.value = t; m.uniforms.uMap.value = 1; return t; };
    const floor = (i: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => { const t = canvasTexture(1400, 990, (g) => draw(g, 1400, 990)); const m = book.floors[i].material as THREE.ShaderMaterial; m.uniforms.map.value = t; m.uniforms.uMap.value = 1; };
    const boards = (g: CanvasRenderingContext2D, w: number, h: number, c: string, line: string) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 1.6; const r = rng(5); for (let i = 0; i < 60; i++) { const y = (i / 60) * h; g.beginPath(); for (let x = 0; x <= w; x += 20) g.lineTo(x, y + Math.sin(x * 0.006 + i * 0.7) * 8 + Math.sin(x * 0.02 + i) * 3 + r() * 1.5); g.stroke(); } };
    const curved = (g: CanvasRenderingContext2D, text: string, cx: number, cy: number, R: number, a0: number, font: string) => { g.font = font; g.textAlign = 'center'; let a = a0 - g.measureText(text).width / R / 2; for (const ch of text) { const w = g.measureText(ch).width; a += w / R / 2; g.save(); g.translate(cx + Math.sin(a) * R, cy - Math.cos(a) * R); g.rotate(a); g.fillText(ch, 0, 0); g.restore(); a += w / R / 2; } g.textAlign = 'left'; };

    // I. the cave
    { const names: Name[] = ['pop-bird', 'pop-tree', 'pop-tower', 'pop-boat']; this.wallMat = paper.wall(names.map(tex), tex('head-marble')); const f = book.fronts[0]; f.material = this.wallMat; floor(0, (g, w, h) => boards(g, w, h, '#1c1611', 'rgba(230,150,70,.16)'));
      const spec: [number, number, number, number][] = [[-2.3, 2.15, 1.1, 1.3], [-0.85, 2.05, 1.15, 1.6], [0.55, 1.85, 1.6, 1.2], [2.05, 2.2, 1.1, 1.5]]; spec.forEach(([x, y, h, d], i) => { const l = this.put(1, d, x, y, h, names[i], { foot: false }); this.puppets.push(l); const st = new Layer(1, d - 0.02, x, 0, 0.035, y + 0.1, names.length ? tex('pop-ladder') : tex('pop-ladder'), { mat: paper.sheet('#b98a45'), shade: false, foot: false }); this.sticks.push(this.keep(st)); });
      this.word(1, [['C', 'didone', RED], ['a', 'script', IVORY], ['v', 'black', OCHRE], ['e', 'cut', IVORY]], 0, 3.50, 0.62, [0.5, 0.62, 0.56, 0.5], 0.16);
      this.men = this.put(1, 2.9, 0, -0.04, 2.15, 'men', { foot: false }); this.men.lift = 0.3; const rk = this.put(1, 3.75, 0, -0.62, 5.5, 'rock', { foot: false }); rk.lift = 0.3; this.rock = rk;
      this.fire = this.keep(new Layer(1, 3.2, 0, 0, 0.95, 1.15, tex('apple'), { mat: paper.flame(), shade: false, foot: false })); (this.fire as any).free = true; }

    // II. the river
    back(1, 2048, 1440, (g, w, h) => { g.fillStyle = CELADON; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(13,74,57,.55)'; for (let i = 0; i < 46; i++) { g.lineWidth = i % 5 ? 1.2 : 2.6; g.beginPath(); g.arc(w / 2, h * 0.42, 150 + i * 31, 0, 7); g.stroke(); } g.fillStyle = INK; curved(g, 'ποταμοῖσι τοῖσιν αὐτοῖσιν ἐμβαίνουσιν', w / 2, h * 0.42, 468, 0, '43px "GFS Didot"'); g.fillStyle = RED; curved(g, 'ἕτερα καὶ ἕτερα ὕδατα ἐπιρρεῖ', w / 2, h * 0.42, 540, 0, '60px "GFS Didot"'); g.fillStyle = INK; g.font = 'italic 30px "Old Standard TT"'; ['5', '10', '15'].forEach((s, i) => g.fillText(s, w - 92, 300 + i * 300)); g.fillText('fr. 12', 56, 80); });
    floor(1, (g, w, h) => boards(g, w, h, '#0f5240', 'rgba(241,229,204,.30)'));
    this.sun = this.put(2, 0.55, 0, 1.66, 2.2, 'sun', { foot: false }); this.sun.lift = 0.2;
    { const ds = [0.95, 1.55, 2.2, 2.9, 3.65], hs = [1.05, 1.15, 1.2, 1.3, 1.25], ys = [0.35, 0.2, 0.0, -0.22, -0.55]; ds.forEach((d, i) => { const h = hs[i], W = 15, per = h * ASPECT.wave, geo = new THREE.PlaneGeometry(W, h, 120, 1).translate(0, h / 2, 0); const uv = geo.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setX(k, (geo.attributes.position.getX(k) / per) * (i % 2 ? -1 : 1)); const l = this.keep(new Layer(2, d, 0, ys[i], W, h, tex('wave'), { geo, foot: false, shade: false })); l.m.uniforms.uHue.value = 1; this.rows.push({ l, y: new Float32Array(121), v: new Float32Array(121), speed: [0.05, 0.075, 0.1, 0.13, 0.17][i] * (i % 2 ? -1 : 1), off: i * 0.31, geo }); }); }
    this.river = this.word(2, [['R', 'black', INK], ['i', 'cut', INK], ['v', 'script', RED], ['e', 'didoneI', IVORY, INK], ['r', 'gothic', INK]], 1.15, 1.22, 0.84, [1.25, 1.9, 1.3, 1.25, 1.85], 0.30);
    this.boat = this.put(2, 1.22, -4, 0.9, 1.25, 'pop-boat', { foot: false }); this.wader = this.put(2, 2.55, -1.95, 0.30, 3.0, 'wader', { foot: false }); this.wader.lift = 0.25;

    // III. the arrow
    this.ruler = back(2, 2048, 1440, (g, w, h) => this.drawRuler(g, w, h)); floor(2, (g, w, h) => { g.fillStyle = OCHRE; g.fillRect(0, 0, w, h); g.fillStyle = INK; const n = 14; for (let i = 0; i < n; i++) for (let j = 0; j < 10; j++) if ((i + j) % 2) g.fillRect((i * w) / n, (j * h) / 10, w / n, h / 10); });
    this.put(3, 1.55, -2.55, 0, 3.1, 'archer'); this.target = 2.36; { const l = this.put(3, 1.35, 2.72, -1.62, 3.45, 'head-marble', { foot: false, mat: paper.scrap({ tO: tex('head-oil'), tE: tex('head-eng'), tM: tex('head-marble'), tG: tex('head-geo'), tY: tex('head-oil') }, 2, 0, IVORY) }); l.mesh.scale.x = -1; l.lift = 0.22; l.m.uniforms.uCut.value = 0.2; (l.shade!.material as THREE.ShaderMaterial).uniforms.uCut.value = 0.2; this.bust = l; this.put(3, 1.36, 2.60, 1.72, 0.56, 'apple', { foot: false }); }
    const aw = 2.3, ah = aw / ASPECT.arrow; this.from = -2.55 - 0.04; this.arrow = this.put(3, 1.62, this.from, 1.9, ah, 'arrow', { foot: false }); this.arrow.lift = 0.3; this.ax.x = 0;
    this.word(3, [['A', 'didone', RED], ['r', 'black', INK], ['r', 'script', INK], ['o', 'cut', INK], ['w', 'gothic', IVORY, GREEN]], 0.05, 2.95, 0.94, [0.5, 1.0, 0.7, 0.9, 0.6], 0.14); this.tort = this.put(3, 3.0, -2.7, 0, 0.95, 'tortoise');
    this.loupe = canvasTexture(512, 512, (g) => this.drawLoupe(g)); this.loupeL = this.keep(new Layer(3, 2.15, -0.1, 0.0, 1.12, 1.12, this.loupe, { foot: false })); this.loupeL.lift = 0.3; for (let i = 0; i < 7; i++) { const l = this.put(3, 1.5 + i * 0.012, 0, 1.9, ah, 'arrow', { foot: false, shade: false }); l.show = false; this.ghosts.push(l); }

    // IV. nothing yet
    this.slate = back(3, 2600, 1828, (g, w, h) => this.drawSlate(g, w, h)); floor(3, (g, w, h) => { blank(g, w, h); });
    this.hand = this.put(4, 1.0, 2, 1, 1.75, 'hand', { foot: false }); this.hand.lift = 0.35; (this.hand as any).free = true;
    const cr: [Name, number, number, number][] = [['pop-door', -3.0, 1.35, 2.3], ['pop-moon', -2.45, 1.5, 1.7], ['pop-ladder', -3.55, 2.1, 1.5], ['pop-tree', -1.65, 1.0, 2.5], ['pop-chair', 3.1, 0.95, 2.6], ['pop-clock', 2.5, 1.35, 2.0], ['pop-window', 3.75, 1.1, 1.8], ['pop-stair', -4.15, 1.6, 2.1], ['tortoise', 1.35, 0.55, 2.9]]; for (const [n, x, h, d] of cr) this.crowd.push(this.put(4, d, x, 0, h, n));
    this.face = faceOf();
    this.ready = true; this.place();
  }
  private rock!: Layer;
  private drawRuler(g: CanvasRenderingContext2D, w: number, h: number) {
    g.fillStyle = OCHRE; g.fillRect(0, 0, w, h); g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.2; for (let i = 0; i < 40; i++) { g.globalAlpha = 0.28; g.beginPath(); g.moveTo(w * 0.78, h * 0.34); const a = (i / 40) * 6.2832; g.lineTo(w * 0.78 + Math.cos(a) * 2600, h * 0.34 + Math.sin(a) * 2600); g.stroke(); } g.globalAlpha = 1; g.font = '58px "GFS Didot"'; g.fillText('ἡ ὀϊστὸς φερομένη ἕστηκεν', 64, 104);
    const x0 = 330, x1 = 1640, y = h * 0.70; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.lineWidth = 2; g.textAlign = 'center'; for (let n = 0; n <= 11; n++) { const x = x0 + (x1 - x0) * (1 - Math.pow(0.5, n)), hit = n <= this.halves; g.beginPath(); g.moveTo(x, y - (n < 6 ? 34 : 18)); g.lineTo(x, y + (n < 6 ? 34 : 18)); g.stroke(); if (n < 5) { const a = Math.pow(2, n) - 1, b = Math.pow(2, n); g.fillStyle = hit ? RED : INK; g.font = '52px "Old Standard TT"'; if (!n) g.fillText('0', x, y + 88); else { g.fillText(String(a), x, y + 84); g.fillRect(x - 24, y + 96, 48, 3); g.fillText(String(b), x, y + 144); } g.fillStyle = INK; } if (n) { const xp = x0 + (x1 - x0) * (1 - Math.pow(0.5, n - 1)); g.beginPath(); g.arc((x + xp) / 2, y - 4, (x - xp) / 2, Math.PI, 0); g.lineWidth = hit ? 5 : 1.6; g.strokeStyle = hit ? RED : INK; g.stroke(); g.strokeStyle = INK; g.lineWidth = 2; } } g.textAlign = 'left';
  }
  /** what is left of the distance, magnified until it looks the same as before */
  private drawLoupe(g: CanvasRenderingContext2D) {
    const z = this.zoom; g.clearRect(0, 0, 512, 512); g.save(); g.beginPath(); g.arc(256, 256, 238, 0, 7); g.fillStyle = IVORY; g.fill(); g.clip(); const A = tex('apple').image as CanvasImageSource, R = tex('arrow').image as CanvasImageSource, s = 1 + z; g.strokeStyle = 'rgba(19,33,27,.22)'; g.lineWidth = 1.4; for (let i = -14; i < 30; i++) { const x = 330 + (i * 26 - 60) * s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    g.drawImage(A, 330 - 10 * s, 256 - 250 * s * 0.72, 500 * s, 500 * s); const gap = 150 * (z > 0 ? 1 : 1); const tip = 330 - gap * (z > 0 ? lerp(1, 1, z) : 1); const L = 1500; g.drawImage(R, tip - L * s * 0.995 + (1 - 1 / s) * 0, 256 - (L * s) / ASPECT.arrow / 2, L * s, (L * s) / ASPECT.arrow); g.restore(); g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.arc(256, 256, 240, 0, 7); g.stroke(); g.strokeStyle = RED; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 226, 0, 7); g.stroke(); g.fillStyle = INK; g.fillRect(150, 400, 212, 62); g.fillStyle = IVORY; g.font = '44px "Old Standard TT"'; g.textAlign = 'center'; g.fillText(`× ${this.halves < 40 ? Math.pow(2, this.halves).toLocaleString('en-US') : `2^${this.halves}`}`, 256, 447, 200); g.textAlign = 'left';
  }
  get left(): string { const m = 22 / Math.pow(2, this.halves), f = (v: number, u: string) => `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u}`; return m >= 1 ? f(m, 'metres') : m >= 0.01 ? f(m * 100, 'cm') : m >= 1e-3 ? f(m * 1e3, 'mm') : m >= 1e-6 ? f(m * 1e6, 'millionths of a metre') : m >= 1e-9 ? f(m * 1e9, 'billionths of a metre') : 'less than an atom'; }

  // ---------------------------------------------------------------- the portrait in your words
  private ROWS = 92;
  private drawSlate(g: CanvasRenderingContext2D, w: number, h: number) { blank(g, w, h); g.fillStyle = 'rgba(19,33,27,.55)'; g.font = '50px "GFS Didot"'; g.textAlign = 'left'; g.fillText('ὥσπερ ἐν γραμματείῳ', 80, 112); g.fillText('ᾧ μηθὲν ἐνυπάρχει', 80, 176); g.fillText('ἐντελεχείᾳ γεγραμμένον', 80, 240); }
  /** Rows of writing, heavier where he is darker. One function draws it on the page, and afterwards on the scraps of the portrait. */
  static written(g: CanvasRenderingContext2D, face: Face, text: string, x0: number, y0: number, W: number, H: number, rows: number, r0: number, r1: number, start = 0): [number, number] {
    const lh = H / rows, px = lh * 1.12; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round'; let i = start, lastX = x0; g.font = `${px}px "Old Standard TT"`;
    for (let r = r0; r < r1; r++) { const v = (r + 0.5) / rows; let x = x0, skip = false; while (x < x0 + W) { let ch = text[i % text.length]; if (ch === ' ' && skip) { i++; ch = text[i % text.length]; } const cw = g.measureText(ch).width * (ch === ' ' ? 0.62 : 0.93), u = (x + cw / 2 - x0) / W, k = (Math.min(FH - 1, Math.floor(v * FH)) * FW + Math.min(FW - 1, Math.max(0, Math.floor(u * FW)))) * 4, al = face[k + 3]; i++; skip = ch === ' ';
      if (al > 0.45) { const d = face[k], hue = face[k + 1]; g.globalAlpha = 0.14 + 0.86 * Math.pow(d, 0.85); g.fillStyle = g.strokeStyle = hue > 0.5 ? (d > 0.8 ? '#6e1a10' : '#bd3018') : hue < -0.5 ? '#0d4a39' : '#13211b'; const b = Math.pow(d, 1.9) * lh * 0.29, y = y0 + (r + 0.82) * lh + (0.5 - d) * -lh * 0.18; if (ch !== ' ') { if (b > 0.5) { g.lineWidth = b; g.strokeText(ch, x, y); } g.fillText(ch, x, y); } lastX = x; } x += cw; } } g.globalAlpha = 1; return [i, lastX];
  }
  readonly area: [number, number, number, number] = [622, 14, 1356, 1808];
  say(s: string) { this.own = s; if (!s.trim()) return; this.done = false; const want = Math.min(this.ROWS, 8 + Math.floor(s.length * 1.0)); this.goalRow = Math.max(this.goalRow, want); this.repaint(); this.onSound('pen'); }
  finish() { if (this.own.trim().length < 2) return; this.goalRow = this.ROWS; this.repaint(); }
  private repaint() { const { g, c } = this.slate; this.drawSlate(g, c.width, c.height); const [x, y, w, h] = this.area; this.upto = Theatre.written(g, this.face, this.text(), x, y, w, h, this.ROWS, 0, Math.floor(this.row))[0]; this.slate.needsUpdate = true; }
  private text() { const s = this.own.trim(); return (/[.?!…]$/.test(s) ? s : `${s}.`) + ' '; }
  portrait(t: Sheet, text: string) { const { g, c } = t; blank(g, c.width, c.height); const s = text.trim(); Theatre.written(g, this.face ?? faceOf(), (/[.?!…]$/.test(s) ? s : `${s}.`) + ' ', 0, 0, c.width, c.height, 104, 0, 104); t.needsUpdate = true; }

  // ---------------------------------------------------------------- what pressing does
  press(p: THREE.Vector3 | null) {
    if (this.spread === 2 && p) { this.rivers++; this.wipeAt.copy(p); this.wipe = 0; const n = this.rows.length; this.rows.forEach((r, i) => { const a = r.l.m.uniforms; a.uDye.value.copy(a.uDye2.value); a.uDye2.value.copy(rgb(this.dyes[(this.rivers - 1 + (i % 2) * 0) % this.dyes.length])); a.uWipe.value.set(p.x, p.y, 0); const k = Math.round(((p.x + 7.5) / 15) * 120); for (let j = -5; j <= 5; j++) if (r.v[k + j] !== undefined) r.v[k + j] -= 6.2 * Math.exp(-j * j * 0.12) * (1 - Math.abs(i - n / 2) * 0.12); }); this.onSound('step'); this.onState(); }
    if (this.spread === 3) { const g = this.ghosts[this.halves % this.ghosts.length]; g.show = true; g.x = this.arrow.x; g.on = 1; this.halves++; this.zoom = 1; const { g: c, c: cv } = this.ruler; this.drawRuler(c, cv.width, cv.height); this.ruler.needsUpdate = true; this.onSound('half', this.halves); this.onState(); }
    if (this.spread === 4 && this.goalRow >= this.ROWS) this.onState();
  }
  stir(p: THREE.Vector3 | null, vx: number) { if (this.spread !== 2 || !p) return; const k = Math.round(((p.x + 7.5) / 15) * 120); for (const r of this.rows) for (let j = -4; j <= 4; j++) if (r.v[k + j] !== undefined) r.v[k + j] += clamp(Math.abs(vx) * 0.018, 0, 0.55) * Math.exp(-j * j * 0.2); }
  reset(s: number) { if (s === 3) { this.halves = 0; this.ghosts.forEach((g) => { g.show = false; }); const { g: c, c: cv } = this.ruler; this.drawRuler(c, cv.width, cv.height); this.ruler.needsUpdate = true; this.drawLoupe(this.loupe.g); this.loupe.needsUpdate = true; } if (s === 4) { this.own = ''; this.row = this.goalRow = 0; this.done = false; this.repaintBlank(); } if (s === 2) this.rivers = 1; }
  private repaintBlank() { this.drawSlate(this.slate.g, this.slate.c.width, this.slate.c.height); this.slate.needsUpdate = true; }

  // ---------------------------------------------------------------- every frame
  /** what each of the toys does while its page is open */
  private live(dt: number) {
    const T = this.t; this.lag.x = damp(this.lag.x, this.ptr.x, 7, dt); this.lag.y = damp(this.lag.y, this.ptr.y, 7, dt);
    if (this.spread === 1) { const lx = this.lag.x * 3.3, ly = clamp(this.lag.y * 2.1 + 2.5, 1.1, 4.0); this.fire.x = lx; this.fire.y = ly - 0.35; this.fire.m.uniforms.uT.value = T; const u = this.wallMat.uniforms; u.uT.value = T; u.uL.value.set(lx, ly, 3.35); u.uLit.value = damp(u.uLit.value, 1, 2, dt);
      this.puppets.forEach((l, i) => { l.dx = Math.sin(T * 0.5 + i * 2.1) * 0.10; l.dy = Math.sin(T * 0.7 + i) * 0.05; l.rot = Math.sin(T * 0.6 + i * 1.3) * 0.05; u.uR.value[i].set(l.x + l.dx, l.y + l.dy, l.w, l.h); u.uZ.value[i] = l.d; u.uA.value[i] = l.rot; l.m.uniforms.uLit.value.setScalar(0.42).add(V(0.5, 0.34, 0.22).multiplyScalar(Math.exp(-Math.hypot(l.x - lx, l.y + l.h / 2 - ly) * 0.55))); this.sticks[i].dx = l.dx; this.sticks[i].rot = l.rot * 0.25; });
      const near = Math.exp(-Math.pow(Math.hypot(lx - 1.02, (ly - 1.75) * 0.8) / 0.62, 2)); u.uOne.value = damp(u.uOne.value, near > 0.30 ? 1 : 0, 2.6, dt); u.uHd.value.set(0.05, 0.25, 3.45, 4.6); this.rock.m.uniforms.uLit.value.set(0.52, 0.42, 0.34).multiplyScalar(0.8 + 0.2 * Math.sin(T * 6.0) * 0.3); this.men.m.uniforms.uLit.value.setScalar(0.95 + Math.sin(T * 7) * 0.04); }
    if (this.spread === 2) { this.wipe = Math.min(99, this.wipe + dt * 9); for (const r of this.rows) { r.off += dt * r.speed * 0.5; r.l.m.uniforms.uOff.value = r.off; r.l.m.uniforms.uWipe.value.z = this.wipe; const n = 121; for (let s = 0; s < 2; s++) { for (let i = 1; i < n - 1; i++) r.v[i] += (r.y[i - 1] + r.y[i + 1] - 2 * r.y[i]) * 60 * dt * 0.5 * 1.6 - r.y[i] * 4.0 * dt * 0.5; for (let i = 0; i < n; i++) { r.v[i] *= Math.exp(-dt * 0.8); r.y[i] += r.v[i] * dt * 0.5; } r.y[0] = r.y[1]; r.y[n - 1] = r.y[n - 2]; } const pos = r.geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < n; i++) { const x = (i / 120 - 0.5) * 15, y = clamp(r.y[i], -0.55, 0.75) + Math.sin(x * 0.9 + T * 0.9 + r.l.d * 2) * 0.05; pos.setY(i, r.l.h + y); pos.setY(i + n, 0); } pos.needsUpdate = true; }
      const hAt = (row: number, x: number) => { const r = this.rows[row], k = clamp(Math.round(((x + 7.5) / 15) * 120), 0, 120); return r.y[k] + Math.sin(x * 0.9 + T * 0.9 + r.l.d * 2) * 0.05; }; this.river.forEach((l, i) => { const row = l.d > 1.6 ? 1 : 0; l.dy = damp(l.dy, hAt(row, l.x) * 0.9 + Math.sin(T * 0.8 + i) * 0.03, 9, dt); l.rot = damp(l.rot, (hAt(row, l.x + 0.3) - hAt(row, l.x - 0.3)) * 0.6 + Math.sin(T * 0.6 + i * 2) * 0.03, 6, dt); }); this.boat.x = ((T * 0.22 + 2.2) % 10.5) - 5.2; this.boat.dy = hAt(0, this.boat.x); this.boat.rot = Math.sin(T * 0.9) * 0.05 + (hAt(0, this.boat.x + 0.4) - hAt(0, this.boat.x - 0.4)) * 0.5; this.wader.rot = Math.sin(T * 0.5) * 0.012; this.wader.dy = Math.sin(T * 0.7) * 0.015; this.sun.rot = Math.sin(T * 0.2) * 0.02; }
    if (this.spread === 3) { const cut = this.book.angle[2] > 1.4 ? this.book.floorY(3) : -9; this.bust.m.uniforms.uCut.value = cut; (this.bust.shade!.material as THREE.ShaderMaterial).uniforms.uCut.value = cut; const to = 1 - Math.pow(0.5, this.halves), x = this.ax.step(to, dt); const a = this.from + 0.0, b = this.target - 1.17; this.arrow.x = lerp(a, b, Math.min(x, 1.0)); this.arrow.rot = clamp(this.ax.v * 0.004, -0.02, 0.02); for (const g of this.ghosts) if (g.show) { g.on = damp(g.on, 0.34, 1.2, dt); g.m.uniforms.uDim.value = 0; g.m.uniforms.uLit.value.setScalar(1); } if (this.zoom > 0) { this.zoom = Math.max(0, this.zoom - dt * 1.7); const z = this.zoom; this.zoom = z > 0 ? ease(1 - z) : 0; this.drawLoupe(this.loupe.g); this.loupe.needsUpdate = true; this.zoom = z; } this.tort.x = -2.9 + ((T * 0.045) % 5.6); this.tort.rot = Math.sin(T * 2.4) * 0.012; }
    if (this.spread === 4) { const [ax, ay, aw, ah] = this.area, cw = this.slate.c.width, ch = this.slate.c.height, toW = (px: number, py: number): [number, number] => [(px / cw - 0.5) * BH * 0.965, (1 - py / ch) * BW * 0.97];
      if (this.row < this.goalRow) { const before = Math.floor(this.row); this.row = Math.min(this.goalRow, this.row + dt * (this.goalRow >= this.ROWS ? 17 : 9)); const now = Math.floor(this.row); if (now > before) { const res = Theatre.written(this.slate.g, this.face, this.text(), ax, ay, aw, ah, this.ROWS, before, now, this.upto); this.upto = res[0]; this.slate.needsUpdate = true; this.onSound('pen'); if (now >= this.ROWS && !this.done) { this.done = true; this.onSound('whole'); this.onState(); } } const f = this.row % 1, [x, y] = toW(ax + aw * (0.16 + 0.68 * f), ay + (ah * (this.row + 0.4)) / this.ROWS); this.nib.x = damp(this.nib.x, x, 16, dt); this.nib.y = damp(this.nib.y, y, 10, dt); }
      else if (this.done) { this.nib.x = damp(this.nib.x, 2.6, 2, dt); this.nib.y = damp(this.nib.y, 0.7, 2, dt); } else { const [x, y] = toW(ax + aw * 0.42, ay + (ah * (this.row + 0.6)) / this.ROWS); this.nib.x = damp(this.nib.x, x + this.lag.x * 0.5 + Math.sin(T * 1.1) * 0.05, 3, dt); this.nib.y = damp(this.nib.y, (this.row < 0.5 ? 3.1 : y - 0.2) + this.lag.y * 0.3 + Math.sin(T * 1.7) * 0.05, 3, dt); } const k = 1 / this.ray.ray.origin.z, cx = this.ray.ray.origin.x, cy = this.ray.ray.origin.y; this.hand.x = lerp(this.nib.x, cx, k) + this.hand.w * 0.49; this.hand.y = lerp(this.nib.y, cy, k) - 0.22; this.hand.rot = Math.sin(T * 1.3) * 0.012; this.crowd.forEach((l, i) => { l.rot = Math.sin(T * 0.5 + i) * 0.008; }); }
  }
  private Y = V(); private A = V(); private o = V(); private q = new THREE.Quaternion(); private qz = new THREE.Quaternion(); kx = 1;
  place() {
    const { book } = this; for (const l of this.layers) {
      const al = book.angle[l.s - 1], be = book.angle[l.s], open = clamp(Math.sin(al - be)), vis = l.show && al - be > 0.03 && al > 0.03; l.g.visible = vis; if (l.foot) l.foot.visible = vis; if (!vis) continue;
      const fy = book.floorY(l.s) * Math.sin(al); this.A.set(0, Math.cos(al), Math.sin(al)); this.Y.set(0, Math.cos(be), Math.sin(be)); this.o.set((l.x + l.dx) * this.kx, fy, backZ(l.s)).addScaledVector(this.A, l.d).addScaledVector(this.Y, (l.y + l.dy) * open + 0.001);
      this.q.setFromAxisAngle(XAX, be + l.tilt.x * open); this.qz.setFromAxisAngle(ZAX, l.rot); l.g.position.copy(this.o); l.g.quaternion.copy(this.q).multiply(this.qz); const s = lerp(0.5, 1, ss(0, 0.8, open)) * l.scale * (l.word && this.kx < 1 ? 0.74 : 1); l.g.scale.set(s, s * lerp(0.75, 1, open), 1);
      const lift = l.lift * open; if (l.shade) { l.shade.position.set(lift * 0.32, -lift * 0.28, -0.03 - lift * 0.22); const u = (l.shade.material as THREE.ShaderMaterial).uniforms; u.uK.value = l.k * open; u.uBlur.value = clamp((0.05 + lift * 0.16) / Math.max(0.4, l.w) * 0.9, 0.004, 0.10); if (u.uOff) u.uOff.value = 0; }
      if (l === this.bust && this.spread !== 3) { l.m.uniforms.uCut.value = -9; }
      if (l.foot) { l.foot.position.set(this.o.x + 0.02, fy + 0.006 + l.d * 0.0006, this.o.z + 0.01); l.foot.rotation.set(-Math.PI / 2, 0, 0); l.foot.scale.set(s, s * 0.42 * open, 1); const u = (l.foot.material as THREE.ShaderMaterial).uniforms; u.uK.value = 0.30 * open * ss(0.6, 1, Math.sin(al)); }
    }
  }
  frame(dt: number) { if (!this.ready) return; this.t += dt; this.live(dt); for (const l of this.layers) { const v = (this.book.angle[l.s - 1] - this.prev[l.s - 1]) / Math.max(dt, 1e-3) - (this.book.angle[l.s] - this.prev[l.s]) / Math.max(dt, 1e-3); l.tilt.step(clamp(-v * 0.10 * (0.5 + l.d * 0.2), -0.6, 0.6), dt); } this.prev.set(this.book.angle); this.place(); }
  /** where the pointer is, on a plane standing d out from the wall */
  hit(d: number): THREE.Vector3 | null { const r = this.ray.ray, t = (backZ(Math.max(1, this.spread)) + d - r.origin.z) / r.direction.z; return t > 0 ? r.origin.clone().addScaledVector(r.direction, t) : null; }
}
const XAX = V(1, 0, 0), ZAX = V(0, 0, 1);
export const backZ = (s: number) => (0.115 * 4 + 0.07) / 2 - 0.07 - (s - 1) * 0.115;
/** The portrait as a writer needs it: how dark, which ink, and whether he is there at all. */
const FW = 300, FH = 400; type Face = Float32Array; let fc: Face | null = null;
export function faceOf(): Face {
  if (fc) return fc; const c = document.createElement('canvas'); c.width = FW; c.height = FH; const g = c.getContext('2d', { willReadFrequently: true })!; const grab = (n: Name) => { g.clearRect(0, 0, FW, FH); g.drawImage(tex(n).image as CanvasImageSource, 0, 0, FW, FH); return g.getImageData(0, 0, FW, FH).data; }; const M = grab('head-marble'), E = grab('head-eng'), out = new Float32Array(FW * FH * 4), lum = new Float32Array(FW * FH), soft = new Float32Array(FW * FH);
  for (let k = 0; k < FW * FH; k++) lum[k] = (M[k * 4] * M[k * 4 + 3] + 190 * (255 - M[k * 4 + 3])) / 65025;
  // what matters in a face is what is darker than what is round it
  const R = 26; const row = new Float32Array(FW * FH); for (let y = 0; y < FH; y++) { let s = 0, n = 0; for (let x = -R; x < FW; x++) { if (x + R < FW) { s += lum[y * FW + x + R]; n++; } if (x - R - 1 >= 0) { s -= lum[y * FW + x - R - 1]; n--; } if (x >= 0) row[y * FW + x] = s / n; } } for (let x = 0; x < FW; x++) { let s = 0, n = 0; for (let y = -R; y < FH; y++) { if (y + R < FH) { s += row[(y + R) * FW + x]; n++; } if (y - R - 1 >= 0) { s -= row[(y - R - 1) * FW + x]; n--; } if (y >= 0) soft[y * FW + x] = s / n; } }
  for (let k = 0; k < FW * FH; k++) { const L = lum[k], rel = L - soft[k], eL = (E[k * 4] * 0.3 + E[k * 4 + 1] * 0.6 + E[k * 4 + 2] * 0.1) / 255, t = clamp(0.80 - L * 0.62 - rel * 1.0 + (0.62 - eL) * 0.5); out[k * 4] = t; const r = E[k * 4], gr = E[k * 4 + 1]; out[k * 4 + 1] = r - gr > 96 ? 1 : gr - r > 12 ? -1 : 0; out[k * 4 + 3] = Math.min(M[k * 4 + 3], E[k * 4 + 3]) / 255; } return (fc = out);
}
