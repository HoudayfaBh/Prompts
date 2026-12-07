// Ink. The bloom: a drop of the pen's ink spreading from the nib with a wet, feathered edge until it becomes
// the pen's own page. The pad: a card you can write on with the chosen nib.
import * as THREE from 'three';

export class Bloom {
  readonly mesh: THREE.Mesh;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly u = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uC: { value: new THREE.Vector2() },     // centre of the drop, px from bottom left
    uG: { value: new THREE.Vector2() },     // where the light on the page sits
    uR: { value: 0 },                       // radius, px
    uGlowK: { value: 1 },
    uSeed: { value: 0 },
    uInk: { value: new THREE.Vector3() },
    uGround: { value: new THREE.Vector3() },
  };
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      depthTest: false, depthWrite: false, transparent: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec2 uRes, uC, uG; uniform float uR, uGlowK, uSeed; uniform vec3 uInk, uGround;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.07 + 13.1; a *= 0.5; } return s; }
        void main(){
          vec2 f = gl_FragCoord.xy;
          vec2 d = f - uC;
          float r = length(d);
          vec2 dir = d / max(r, 1e-3);
          float n = fbm(dir * 1.8 + uSeed) - 0.5;
          float n2 = fbm(d / max(uR, 1.0) * 2.6 + uSeed * 2.0) - 0.5;
          float fing = fbm(dir * 16.0 + vec2(uSeed * 3.0, r * 0.004)) - 0.5;
          float edge = uR * (1.0 + 0.26 * n + 0.12 * n2) + uR * 0.05 * fing;
          float m = smoothstep(edge + 1.2, edge - 1.2, r);
          float wet = smoothstep(edge - max(uR * 0.09, 5.0), edge, r);
          vec3 base = uGround;
          vec2 q = (f - uG) / uRes.y;
          float glow = exp(-dot(q, q) * 2.4);
          base = mix(base, base * 1.75 + 0.025, glow * uGlowK);
          base *= 1.0 - 0.18 * smoothstep(0.55, 1.3, length((f - 0.5 * uRes) / uRes.y));
          base += (hash(floor(f)) - 0.5) * 0.02;
          vec3 col = mix(base, uInk * 0.55, wet * 0.8);
          gl_FragColor = vec4(col, m);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }
}

/** sRGB hex to a vector of 0..1 values, written to the canvas as is (the bloom is not colour managed). */
export const rgb = (hex: string) => {
  const c = new THREE.Color(hex);
  const s = c.clone().convertLinearToSRGB();
  return new THREE.Vector3(s.r, s.g, s.b);
};

type Grade = 'EF' | 'F' | 'M' | 'B' | 'Stub' | 'Italic';

export class Pad {
  private ctx: CanvasRenderingContext2D;
  private wetCtx: CanvasRenderingContext2D;
  private last: { x: number; y: number; t: number } | null = null;
  private w = 2;
  private ink = '#222';
  private grade: Grade = 'F';
  private drawing = false;
  private dryTimer = 0;
  written = false;

  constructor(private cv: HTMLCanvasElement, private wet: HTMLCanvasElement, private onFirst: () => void) {
    this.ctx = cv.getContext('2d')!;
    this.wetCtx = wet.getContext('2d')!;
    const down = (e: PointerEvent) => {
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      this.drawing = true;
      this.last = this.at(e);
      this.dot(this.last.x, this.last.y);
      if (!this.written) { this.written = true; this.onFirst(); }
      clearTimeout(this.dryTimer);
      this.wet.style.transition = 'none'; this.wet.style.opacity = '1';
    };
    const move = (e: PointerEvent) => {
      if (!this.drawing || !this.last) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs.length ? evs : [e]) {
        const p = this.at(ev);
        this.segment(this.last, p);
        this.last = p;
      }
    };
    const up = () => {
      if (!this.drawing) return;
      this.drawing = false; this.last = null;
      this.dryTimer = window.setTimeout(() => {
        this.wet.style.transition = 'opacity 1.6s ease';
        this.wet.style.opacity = '0';
        this.dryTimer = window.setTimeout(() => this.wetCtx.clearRect(0, 0, this.wet.width, this.wet.height), 1700);
      }, 350);
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  }

  size() {
    const r = this.cv.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.cv, this.wet]) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    this.wetCtx.setTransform(d, 0, 0, d, 0, 0);
  }

  set(ink: string, grade: Grade) { this.ink = ink; this.grade = grade; }

  clear() {
    this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    this.wetCtx.clearRect(0, 0, this.wet.width, this.wet.height);
    this.written = false;
  }

  private at(e: PointerEvent) {
    const r = this.cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
  }

  private broad() { return this.grade === 'Stub' || this.grade === 'Italic'; }

  private dot(x: number, y: number) {
    const g = this.ctx;
    g.fillStyle = this.ink;
    if (this.broad()) { this.sweep({ x, y }, { x: x + 0.01, y: y + 0.01 }); return; }
    const base = { EF: 0.9, F: 1.3, M: 1.8, B: 2.5 }[this.grade as 'EF'] ?? 1.3;
    this.w = base;
    g.beginPath(); g.arc(x, y, base * 0.55, 0, Math.PI * 2); g.fill();
  }

  /** A broad nib is a short straight edge held at a fixed angle: sweeping it gives the thick and thin. */
  private sweep(a: { x: number; y: number }, b: { x: number; y: number }) {
    const half = this.grade === 'Italic' ? 2.9 : 2.3;
    const thin = this.grade === 'Italic' ? 0.35 : 0.6;
    const ang = -0.6;
    const ex = Math.cos(ang) * half, ey = Math.sin(ang) * half;
    const nx = -ey / half * thin, ny = ex / half * thin;
    for (const g of [this.ctx, this.wetCtx]) {
      g.fillStyle = g === this.ctx ? this.ink : 'rgba(255,255,255,0.22)';
      if (g === this.wetCtx) { g.save(); g.translate(-0.4, -0.5); }
      g.beginPath();
      g.moveTo(a.x - ex - nx, a.y - ey - ny);
      g.lineTo(a.x + ex - nx, a.y + ey - ny);
      g.lineTo(b.x + ex + nx, b.y + ey + ny);
      g.lineTo(b.x - ex + nx, b.y - ey + ny);
      g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(a.x - ex + nx, a.y - ey + ny);
      g.lineTo(a.x + ex + nx, a.y + ey + ny);
      g.lineTo(b.x + ex - nx, b.y + ey - ny);
      g.lineTo(b.x - ex - nx, b.y - ey - ny);
      g.closePath(); g.fill();
      if (g === this.wetCtx) g.restore();
    }
  }

  private segment(a: { x: number; y: number; t: number }, b: { x: number; y: number; t: number }) {
    if (this.broad()) { this.sweep(a, b); return; }
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const v = d / Math.max(1, b.t - a.t);              // px per ms
    const base = { EF: 0.9, F: 1.3, M: 1.8, B: 2.5 }[this.grade as 'EF'] ?? 1.3;
    const target = base * Math.min(1.25, Math.max(0.72, 1.2 - v * 0.18));
    this.w += (target - this.w) * 0.3;
    for (const g of [this.ctx, this.wetCtx]) {
      g.strokeStyle = g === this.ctx ? this.ink : 'rgba(255,255,255,0.2)';
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.lineWidth = g === this.ctx ? this.w : Math.max(0.5, this.w * 0.45);
      g.beginPath();
      g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
      if (g === this.wetCtx) { g.save(); g.translate(-0.3, -0.3); g.stroke(); g.restore(); } else g.stroke();
    }
  }
}
