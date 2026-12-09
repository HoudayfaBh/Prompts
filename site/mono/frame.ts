import * as THREE from 'three';

// Selected work: one window cut in the indigo page. Between projects the window changes shape
// (arch, circle, quarter, rounded square, leaf: the tile alphabet of the hero) while the next picture
// rises through it, and a butter cut-out of the same shape follows a beat behind, like layered paper.

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uRes;       // canvas, px
  uniform vec2 uC;         // window centre, px (y down)
  uniform float uA;        // window half size, px
  uniform float uShA, uShB, uT, uTLag;
  uniform sampler2D uTexA, uTexB; uniform vec2 uAspA, uAspB;
  uniform vec3 uBg, uPaper, uAccent;
  uniform vec2 uMouse; uniform float uHover;
  uniform vec2 uOff;       // offset of the butter cut-out, px

  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float sh(float k, vec2 q) {
    if (k < 0.5) return q.y < 0.0 ? max(abs(q.x) - 1.0, -q.y - 1.0) : length(q) - 1.0;                       // arch
    if (k < 1.5) return length(q) - 1.0;                                                                       // circle
    if (k < 2.5) return max(length(q - vec2(-1.0, -1.0)) - 2.0, box(q, vec2(1.0), 0.0));                       // quarter
    if (k < 3.5) return box(q, vec2(1.0), 0.3);                                                                // rounded square
    return max(max(length(q - vec2(1.0, -1.0)) - 2.0, length(q - vec2(-1.0, 1.0)) - 2.0), box(q, vec2(1.0), 0.0)); // leaf
  }
  float shape(vec2 q, float t) { return mix(sh(uShA, q), sh(uShB, q), t); }

  vec3 pic(sampler2D tex, vec2 asp, vec2 u, float zoom, vec2 about) {
    u = about + (u - about) / zoom;
    u = (u - 0.5) * asp + 0.5;
    return texture2D(tex, u).rgb;
  }

  void main() {
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;               // y down, like the page
    float grow = 1.0 + 0.035 * uHover;
    float a = uA * grow;
    vec2 q = (px - uC) / a; q.y = -q.y;                      // window space, y up
    float aa = 1.6 / a;

    // butter cut-out behind, a beat late
    vec2 qo = (px - uC - uOff) / a; qo.y = -qo.y;
    float dO = shape(qo, uTLag);
    vec3 col = mix(uBg, uAccent, 1.0 - smoothstep(-aa, aa, dO));

    float d = shape(q, uT);
    float m = 1.0 - smoothstep(-aa, aa, d);
    if (m > 0.0) {
      // the pictures sit on one vertical film inside the window: the next rises from below
      vec2 w = q * 0.5 + 0.5;                                  // 0..1, y up
      float G = 0.08;
      float o = (1.0 + G) * (1.0 - uT);
      float g = w.y + o;
      vec2 mo = (uMouse - uC) / a; mo.y = -mo.y; mo = mo * 0.5 + 0.5;
      float z = 1.0 + 0.07 * uHover;
      vec3 c;
      if (g < 1.0) {
        float k = 1.0 + 0.12 * (1.0 - uT);                     // settles as it arrives
        c = pic(uTexB, uAspB, vec2(w.x, g), z * k, mo);
      } else if (g < 1.0 + G) {
        c = uBg;
      } else {
        float k = 1.0 + 0.1 * uT;
        c = pic(uTexA, uAspA, vec2(w.x, g - 1.0 - G), z * k, mo);
      }
      col = mix(col, c, m);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export const SHAPES = [0, 1, 2, 3, 4];

export class Frame {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  mat: THREE.ShaderMaterial;
  tex: THREE.Texture[] = [];
  asp: THREE.Vector2[] = [];
  w = 1; h = 1;
  hover = { x: 0, v: 0 };
  mouse = new THREE.Vector2(-1e4, -1e4);
  over = false;
  off = new THREE.Vector2(26, 26);

  constructor(canvas: HTMLCanvasElement, private opts: { phone: boolean; bg: string; accent: string; paper: string }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, opts.phone ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        uRes: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() }, uA: { value: 100 },
        uShA: { value: 0 }, uShB: { value: 0 }, uT: { value: 0 }, uTLag: { value: 0 },
        uTexA: { value: null }, uTexB: { value: null }, uAspA: { value: new THREE.Vector2(1, 1) }, uAspB: { value: new THREE.Vector2(1, 1) },
        uBg: { value: new THREE.Color(opts.bg) }, uPaper: { value: new THREE.Color(opts.paper) }, uAccent: { value: new THREE.Color(opts.accent) },
        uMouse: { value: new THREE.Vector2(-1e4, -1e4) }, uHover: { value: 0 }, uOff: { value: new THREE.Vector2() },
      },
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
  }

  setPictures(imgs: HTMLImageElement[]) {
    this.tex = imgs.map((im) => {
      const t = new THREE.Texture(im);
      t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 4;
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    });
    // cover a square window
    this.asp = imgs.map((im) => { const a = im.naturalWidth / im.naturalHeight; return new THREE.Vector2(a > 1 ? 1 / a : 1, a > 1 ? 1 : a); });
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.mat.uniforms.uRes.value.set(w, h);
  }

  /** window centre + half size in px */
  get rect() {
    const { w, h } = this;
    if (this.opts.phone || w < 760) return { x: w / 2, y: h * 0.38, a: Math.min(w * 0.36, h * 0.2) };
    return { x: w * 0.665, y: h * 0.53, a: Math.min(h * 0.33, w * 0.215) };
  }

  pointer(x: number, y: number) { this.mouse.set(x, y); }

  /** P: continuous project position (0 = first, 1 = second, ...) and the eased morph inside each step */
  update(P: number, dt: number) {
    const n = this.tex.length;
    if (!n) return;
    const i = Math.max(0, Math.min(n - 1, Math.floor(P)));
    const j = Math.min(n - 1, i + 1);
    const t = P - i;
    const io = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const u = this.mat.uniforms;
    const r = this.rect;
    u.uC.value.set(r.x, r.y); u.uA.value = r.a;
    u.uShA.value = SHAPES[i % SHAPES.length]; u.uShB.value = SHAPES[j % SHAPES.length];
    u.uT.value = io(t);
    u.uTLag.value = io(Math.max(0, Math.min(1, t * 1.25 - 0.25)));
    u.uTexA.value = this.tex[i]; u.uTexB.value = this.tex[j];
    u.uAspA.value = this.asp[i]; u.uAspB.value = this.asp[j];

    // hover: the window opens a touch and the picture pushes in about the cursor; the butter layer leans away
    const dx = (this.mouse.x - r.x) / r.a, dy = (this.mouse.y - r.y) / r.a;
    this.over = !this.opts.phone && Math.hypot(dx, dy) < 1.02;
    const to = this.over ? 1 : 0;
    const k = 1 - Math.exp(-dt * 6);
    this.hover.x += (to - this.hover.x) * k;
    u.uHover.value = this.hover.x;
    u.uMouse.value.lerp(this.over ? this.mouse : new THREE.Vector2(r.x, r.y), 1 - Math.exp(-dt * 8));
    const base = r.a * 0.085;
    const tx = base - (this.over ? dx * r.a * 0.05 : 0), ty = base - (this.over ? dy * r.a * 0.05 : 0);
    this.off.x += (tx - this.off.x) * k; this.off.y += (ty - this.off.y) * k;
    u.uOff.value.copy(this.off);
  }

  warm() {
    for (const t of this.tex) this.renderer.initTexture(t);
    this.renderer.compile(this.scene, this.camera);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
