import * as THREE from 'three';
import { asset, damp, lerp, touch } from './util';
import type { Line } from './content';

/** The plate: one turned solid, seen through a long lens, where one unit is one CSS pixel. */

export type Pose = { x: number; y: number; r: number; tiltX: number; tiltY: number; flip: number; shadow: number };
export type Face = Line | 'blank';

// Half of the section through the plate, from the middle of the face, out over the lip, to the middle of the base.
const section: [number, number, number][] = [
  [0, 0, 0], [0.2, 0.0, 0], [0.4, 0.001, 0], [0.54, 0.003, 0], [0.6, 0.009, 0], [0.635, 0.02, 0], [0.665, 0.038, 0], [0.69, 0.056, 0], [0.712, 0.068, 0], [0.735, 0.075, 0],
  [0.78, 0.083, 0], [0.84, 0.094, 0], [0.9, 0.106, 0], [0.95, 0.117, 0], [0.975, 0.1225, 0], [0.988, 0.1235, 0], [0.996, 0.119, 0], [1, 0.111, 0], [0.996, 0.102, 1],
  [0.985, 0.095, 1], [0.95, 0.083, 1], [0.88, 0.06, 1], [0.8, 0.034, 1], [0.72, 0.003, 1], [0.66, -0.024, 1], [0.61, -0.04, 1], [0.585, -0.046, 1], [0.578, -0.062, 1], [0.565, -0.07, 1],
  [0.545, -0.07, 1], [0.532, -0.062, 1], [0.525, -0.046, 1], [0.5, -0.037, 1], [0.4, -0.034, 1], [0.2, -0.032, 1], [0, -0.032, 1],
];

const vert = /* glsl */`
attribute float back;
varying vec3 vN, vP; varying vec2 vQ; varying float vBack, vSlope;
void main() {
  vQ = position.xy; vBack = back; vSlope = normal.z;
  vN = normalize(normalMatrix * normal);
  vec4 p = modelViewMatrix * vec4(position, 1.);
  vP = p.xyz; gl_Position = projectionMatrix * p;
}`;

const frag = /* glsl */`
precision highp float;
uniform sampler2D uA, uB, uBack, uPaint;
uniform float uMix, uPainted, uSpin, uSeed;
uniform vec3 uBounce;
varying vec3 vN, vP; varying vec2 vQ; varying float vBack, vSlope;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0., w = .5; for (int i = 0; i < 4; i++) { a += w * noise(p); p = p * 2.03 + 7.1; w *= .5; } return a; }
// A softbox: how much of the reflected ray r falls in a rectangle facing c.
float box(vec3 r, vec3 c, vec2 half_, float soft, float mullion) {
  c = normalize(c); float d = dot(r, c); if (d <= 0.) return 0.;
  vec3 t = normalize(cross(vec3(0, 1, 0), c)), b = cross(c, t);
  vec2 q = vec2(dot(r, t), dot(r, b)) / d;
  vec2 e = smoothstep(half_ + soft, half_ - soft, abs(q));
  float w = e.x * e.y;
  vec2 m = smoothstep(mullion - soft * .5, mullion + soft * .5, abs(vec2(q.x, q.y - half_.y * .18)));
  return w * mix(1., m.x * m.y, step(.0001, mullion));
}
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  float rad = length(vQ);
  vec2 uv = vQ * .4965 + .5, uf = vQ * .489 + .5;
  // Glaze is never flat: slow swell, plus the rings the thrower's fingers left.
  float a = atan(vQ.y, vQ.x);
  vec2 swell = vec2(noise(vQ * 5. + uSeed) - .5, noise(vQ * 5. + 31.7 + uSeed) - .5) * .030 + vec2(noise(vQ * 26.) - .5, noise(vQ * 26. + 9.) - .5) * .012;
  float rings = sin(rad * 88. + noise(vec2(a * 2., rad * 6.)) * 2.4) * .0075;
  vec2 tangent = rad > .001 ? vQ / rad : vec2(0);
  // The swell belongs to the clay, so it turns with it.
  mat2 spin = mat2(cos(uSpin), sin(uSpin), -sin(uSpin), cos(uSpin));
  vec3 n = vN; n.xy += spin * (swell + tangent * rings) * (gl_FrontFacing ? 1. : -1.);
  float gloss = 1.; vec3 base;
  if (vBack < .5) {
    vec3 A = texture2D(uA, uf).rgb, B = texture2D(uB, uf).rgb;
    float front = rad + (fbm(vQ * 3.2 + 4.) - .5) * .42;
    float edge = uMix * 1.36 - .1;
    float m = smoothstep(edge + .012, edge - .012, front);
    base = mix(A, B, m);
    // The wet lip of the new glaze as it runs outwards.
    float lip = exp(-pow((front - edge) / .035, 2.)) * step(.001, uMix) * step(uMix, .999);
    base *= 1. - lip * .22; n.xy += spin * tangent * lip * .34;
    if (uPainted > .5) { vec4 p = texture2D(uPaint, vQ * .5 + .5); base = mix(base, p.rgb / max(p.a, .001), p.a); }
    float bare = smoothstep(.977 + .004 * noise(vQ * 11.), .985, rad); base = mix(base, vec3(.76, .58, .42) * (.9 + .2 * noise(vQ * 160.)), bare);
    gloss = mix(1., .12, bare);
  } else {
    vec4 b = texture2D(uBack, vec2(1. - uv.x, uv.y));
    base = b.rgb; gloss = mix(1., .1, b.a < .75 ? 1. : 0.);
  }
  base = lin(base);
  vec3 nd = normalize(mix(normalize(vN), n, .35)); n = normalize(n); vec3 v = normalize(-vP), r = reflect(-v, n);
  vec2 sq = spin * vQ * (vBack < .5 ? 1. : -1.); r = normalize(r + vec3(sq * .20, 0.)); // a hair of doming, so that small plates catch the window too
  vec3 key = normalize(vec3(-.45, .62, .64));
  float nl = dot(nd, key), wrap = clamp(nl * .62 + .38, 0., 1.);
  float lit = wrap / (key.z * .62 + .38);           // 1 on the flat of a plate that faces us
  float occ = vBack < .5 ? 1. - .20 * smoothstep(.52, .655, rad) * smoothstep(.76, .66, rad) : 1.;
  vec3 col = base * (vec3(.30, .31, .335) + vec3(.70, .69, .665) * lit) * occ;
  col += base * uBounce * clamp(-n.y * .5 + .12, 0., 1.) * .35;
  float fres = .04 + .96 * pow(1. - clamp(dot(n, v), 0., 1.), 5.);
  float win = box(r, vec3(-.42, .50, .76), vec2(.20, .26), mix(.05, .012, gloss), .013);
  vec3 r2 = normalize(reflect(vec3(0, 0, -1), normalize(mix(n, nd, .35))) + vec3(sq * .20, 0.)); float pane = box(r2, vec3(-.066, .082, 1.), vec2(.030, .038), .007, .0034);
  float big = box(r, vec3(-.30, .42, .86), vec2(.62, .55), .42, 0.);
  float strip = box(r, vec3(.92, -.05, .42), vec2(.16, 1.0), .12, 0.);
  float low = box(r, vec3(.1, -.95, .5), vec2(1.2, .3), .3, 0.);
  col += gloss * (win * mix(.10, .62, smoothstep(.50, .72, rad)) + pane * .26 + big * .018 + strip * .30 + low * .05) * mix(.35, 1., fres * 8. > 1. ? 1. : fres * 8.) * vec3(1., .985, .96);
  col += gloss * max(fres - .04, 0.) * .16;
  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  gl_FragColor = vec4(col + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const shadowFrag = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uA, uSoft;
void main() { float d = length(vUv * 2. - 1.); float s = smoothstep(1., 1. - uSoft, d); gl_FragColor = vec4(.05, .05, .13, s * s * uA); }`;

function turned(radial: number, fine = 4) {
  const g = new THREE.BufferGeometry(), P: number[] = [], N: number[] = [], B: number[] = [], I: number[] = [];
  const n = section.length;
  // A smooth section, resampled, with a normal at each step.
  const curve = new THREE.CatmullRomCurve3(section.map(([r, z]) => new THREE.Vector3(r, z, 0)), false, 'centripetal');
  const steps = (n - 1) * fine, lip = section.findIndex((s) => s[2] === 1) / (n - 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = curve.getPoint(t), d = curve.getTangent(t), nr = -d.y, nz = d.x;
    const flat = p.x < 0.002 ? 1 : 0;
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      P.push(p.x * c, p.x * s, p.y); B.push(t >= lip ? 1 : 0);
      if (flat) N.push(0, 0, Math.sign(nz) || 1); else N.push(nr * c, nr * s, nz);
    }
  }
  for (let i = 0; i < steps; i++) for (let k = 0; k < radial; k++) {
    const a = i * (radial + 1) + k, b = a + radial + 1;
    I.push(a, b, a + 1, b, b + 1, a + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('back', new THREE.Float32BufferAttribute(B, 1));
  g.setIndex(I);
  return g;
}

/** Small repeatable random numbers. */
const rng = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

function blankFace() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!, r = rng(7);
  g.fillStyle = '#b58a63'; g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = '#f1efe8'; g.beginPath(); g.arc(512, 512, 502, 0, 7); g.fill();
  for (let i = 0; i < 520; i++) { const a = r() * 7, d = Math.sqrt(r()) * 498; g.fillStyle = `rgba(${90 + r() * 60},${60 + r() * 30},40,${0.08 + r() * 0.3})`; g.beginPath(); g.arc(512 + Math.cos(a) * d, 512 + Math.sin(a) * d, 0.5 + r() * r() * 2, 0, 7); g.fill(); }
  return c;
}

/** The underside: glaze, a bare foot ring, and the mark of the hand that painted it. Alpha marks bare clay. */
function underside() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!, r = rng(23);
  g.fillStyle = '#f2f0e9'; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512);
  for (let i = 0; i < 620; i++) { const a = r() * 7, d = Math.sqrt(r()) * 505; g.fillStyle = `rgba(110,72,44,${0.06 + r() * 0.28})`; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.5 + r() * r() * 2.2, 0, 7); g.fill(); }
  const ink = '#1b2a86'; g.fillStyle = ink; g.strokeStyle = ink;
  // Painted bands, uneven like a hand on a turning wheel.
  for (const [rad, w] of [[438, 9], [424, 2.5]]) for (let k = 0; k < 3; k++) { g.globalAlpha = 0.5; g.lineWidth = w * (0.75 + r() * 0.35); g.beginPath(); for (let i = 0; i <= 180; i++) { const a = (i / 180) * Math.PI * 2 + k, d = rad + Math.sin(a * 2 + k) * 1.2 + Math.sin(a * 7 + k * 2) * 0.5; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.stroke(); }
  g.globalAlpha = 0.94;
  const ring = (text: string, rad: number, size: number, spacing: number, font: string) => {
    g.font = `${font} ${size}px "Playfair Variable", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = [...text].map((ch) => g.measureText(ch).width + spacing), total = w.reduce((a, b) => a + b, 0);
    let a = -Math.PI / 2 - total / rad / 2;
    [...text].forEach((ch, i) => { a += w[i] / rad / 2; g.save(); g.rotate(a + Math.PI / 2); g.translate(0, -rad); g.fillText(ch, 0, 0); g.restore(); a += w[i] / rad / 2; });
  };
  ring('dipinto a mano  ·  Faenza  ·  cotto due volte  ·  980° / 1280°  ·  ', 200, 33, 1.2, 'italic 400');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '300 88px "Playfair Variable", serif'; g.fillText('FORMA', 0, -26);
  // The painter's sign: a lozenge and a tail, in two strokes.
  g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-4, 34); g.quadraticCurveTo(26, 58, 2, 92); g.quadraticCurveTo(-32, 62, -4, 34); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(2, 92); g.quadraticCurveTo(40, 124, 92, 96); g.stroke();
  g.font = 'italic 400 34px "Playfair Variable", serif'; g.fillText('nº 4 117', -62, 78);
  g.globalAlpha = 1;
  // Bare clay: the foot ring and the lip. Written with alpha 0.5 so the shader can tell.
  const bare = (a: number, b: number) => { g.save(); g.beginPath(); g.arc(0, 0, b * 508, 0, Math.PI * 2); g.moveTo(a * 508, 0); g.arc(0, 0, a * 508, 0, Math.PI * 2, true); g.clip(); g.clearRect(-512, -512, 1024, 1024); g.fillStyle = 'rgba(190,150,112,.5)'; g.fillRect(-512, -512, 1024, 1024);
    for (let i = 0; i < 2400; i++) { const t = r() * 7, d = (a + r() * (b - a)) * 508; g.fillStyle = `rgba(90,56,32,${r() * 0.12})`; g.fillRect(Math.cos(t) * d, Math.sin(t) * d, 2, 2); } g.restore(); };
  bare(0.526, 0.588); bare(0.982, 1.01);
  return c;
}

/** A second plate in the same light: smaller, with a lighter picture. */
export type Extra = { pose: Pose; spin: number; on: boolean; ready: Promise<void>; z: number; tilt: THREE.Group; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; shade: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; contact: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> };

export class Plate {
  private extras: Extra[] = []; private light?: THREE.BufferGeometry;
  readonly el: HTMLCanvasElement;
  pose: Pose = { x: 0, y: 0, r: 100, tiltX: 0, tiltY: 0, flip: 0, shadow: 1 };
  spin = 0; spinRate = 0.12; flick = 0;
  front: Face = 'saltimbanco';
  visible = true;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(20, 1, 10, 20000);
  private tilt = new THREE.Group();
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private shade: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private contact: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private maps = new Map<Face, THREE.Texture>();
  private loading = new Map<Face, Promise<void>>();
  private next: Face | null = null;
  private queue: Face | null = null;
  private sh!: () => THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private w = 1; private h = 1; private blankOn = false;
  readonly paint: THREE.CanvasTexture;

  constructor(el: HTMLCanvasElement, paint: HTMLCanvasElement) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0, 0);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.paint = this.tex(paint); this.paint.premultiplyAlpha = true;
    const back = this.tex(underside());
    back.premultiplyAlpha = false;
    this.maps.set('blank', this.tex(blankFace()));
    const none = this.maps.get('blank')!;
    this.mesh = new THREE.Mesh(turned(touch ? 128 : 224), new THREE.ShaderMaterial({
      transparent: true, vertexShader: vert, fragmentShader: frag, // transparent only so that it is drawn after its shadow
      uniforms: { uA: { value: none }, uB: { value: none }, uBack: { value: back }, uPaint: { value: this.paint }, uMix: { value: 0 }, uPainted: { value: 0 }, uSpin: { value: 0 }, uSeed: { value: 2.4 }, uBounce: { value: new THREE.Color(0.5, 0.5, 0.55) } },
    }));
    const sh = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uA: { value: 0.4 }, uSoft: { value: 0.6 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: shadowFrag }));
    this.sh = sh; this.shade = sh(); this.contact = sh(); this.shade.renderOrder = -2; this.contact.renderOrder = -1; this.mesh.renderOrder = 1;
    this.tilt.add(this.mesh); this.scene.add(this.shade, this.contact, this.tilt);
    this.resize();
  }

  private tex<T extends HTMLCanvasElement | HTMLImageElement>(img: T) {
    const t = new THREE.CanvasTexture(img as HTMLCanvasElement); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; return t;
  }

  load(f: Face) {
    if (f === 'blank') return Promise.resolve();
    if (!this.loading.has(f)) this.loading.set(f, new Promise((ok) => {
      const i = new Image(); i.decoding = 'async';
      i.onload = async () => { let src: HTMLImageElement | HTMLCanvasElement = i;
        if (touch) { src = document.createElement('canvas'); src.width = src.height = 1024; src.getContext('2d')!.drawImage(i, 0, 0, 1024, 1024); }
        const t = this.tex(src); this.maps.set(f, t); this.renderer.initTexture(t); ok(); };
      i.onerror = () => ok(); i.src = asset(`plate-${f}.webp`);
    }));
    return this.loading.get(f)!;
  }

  /** Puts a face on at once, without a pour. */
  wear(f: Face) {
    const t = this.maps.get(f), u = this.mesh.material.uniforms;
    this.front = f; this.next = this.queue = null;
    if (!t) return void this.load(f).then(() => { if (this.front === f && !this.next && this.maps.has(f)) this.wear(f); });
    u.uA.value = t; u.uMix.value = 0; this.blankOn = f === 'blank';
  }

  /** Pours a new glaze from the middle outwards. */
  pour(f: Face) {
    if (f === (this.next ?? this.front)) { this.queue = null; return; }
    if (this.next) { this.queue = f; return; }
    const t = this.maps.get(f);
    if (!t) { this.queue = f; void this.load(f).then(() => { if (this.queue === f && this.maps.has(f)) { this.queue = null; this.pour(f); } }); return; }
    const u = this.mesh.material.uniforms; u.uB.value = t; u.uMix.value = 0; this.next = f;
  }
  get face(): Face { return this.queue ?? this.next ?? this.front; }

  /** z, in radii, keeps plates that swing across one another apart. */
  extra(f: Line, z: number): Extra {
    const mat = this.mesh.material.clone(), u = mat.uniforms, back = this.mesh.material.uniforms.uBack.value;
    u.uBack = { value: back }; u.uPaint = { value: this.paint }; u.uPainted = { value: 0 }; const none = this.maps.get('blank')!; u.uA = { value: none }; u.uB = { value: none };
    const mesh = new THREE.Mesh(this.light ??= turned(96, 2), mat), tilt = new THREE.Group(), shade = this.sh(), contact = this.sh(); mesh.renderOrder = 1; shade.renderOrder = -2; contact.renderOrder = -1; tilt.add(mesh); this.scene.add(shade, contact, tilt);
    const ready = new Promise<void>((ok) => { const i = new Image(); i.onload = () => { const t = this.tex(i); u.uA.value = t; this.renderer.initTexture(t); ok(); }; i.onerror = () => ok(); i.src = asset(`disc-${f}.webp`); });
    const e: Extra = { pose: { x: -999, y: -999, r: 1, tiltX: 0, tiltY: 0, flip: 0, shadow: 1 }, spin: 0, on: false, ready, z, tilt, mesh, shade, contact }; this.extras.push(e); return e;
  }

  resize() {
    this.w = innerWidth; this.h = this.el.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.75 : 2)); this.renderer.setSize(this.w, this.h, false);
    const d = this.h * 2.6; this.cam.fov = (2 * Math.atan(this.h / 2 / d) * 180) / Math.PI; this.cam.aspect = this.w / this.h; this.cam.position.z = d; this.cam.near = d * 0.3; this.cam.far = d * 2; this.cam.updateProjectionMatrix();
  }

  hit(x: number, y: number) { return Math.hypot(x - this.pose.x, y - this.pose.y) / this.pose.r; }

  /** Screen point to a point on the plate's face, in plate radii, turning with the plate. */
  local(x: number, y: number): [number, number] {
    const a = -this.spin, px = (x - this.pose.x) / this.pose.r, py = -(y - this.pose.y) / this.pose.r;
    return [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)];
  }

  update(dt: number) {
    const u = this.mesh.material.uniforms, p = this.pose;
    this.spin += (this.spinRate + this.flick) * dt; this.flick *= Math.exp(-1.5 * dt);
    if (this.next) {
      u.uMix.value = Math.min(1, u.uMix.value + dt / 1.15);
      if (u.uMix.value >= 1) { u.uA.value = u.uB.value; u.uMix.value = 0; this.front = this.next; this.blankOn = this.front === 'blank'; this.next = null; if (this.queue) { const q = this.queue; this.queue = null; this.pour(q); } }
    }
    const seen = (q: Pose) => q.y + q.r * 1.5 > 0 && q.y - q.r * 1.5 < this.h && q.x + q.r * 1.5 > 0 && q.x - q.r * 1.5 < this.w;
    let any = this.visible && seen(p);
    this.tilt.visible = this.shade.visible = this.contact.visible = any;
    for (const e of this.extras) { const on = e.on && seen(e.pose); e.tilt.visible = e.shade.visible = e.contact.visible = on; any ||= on; if (on) this.place(e); }
    this.el.style.visibility = any ? 'visible' : 'hidden';
    if (!any) return;
    if (this.tilt.visible) { u.uPainted.value = this.blankOn || this.next === 'blank' ? 1 : 0; this.place({ pose: p, spin: this.spin, z: 0, tilt: this.tilt, mesh: this.mesh, shade: this.shade, contact: this.contact }); }
    this.renderer.render(this.scene, this.cam);
  }
  private place(e: Omit<Extra, 'on' | 'ready'>) {
    const p = e.pose, u = e.mesh.material.uniforms, x = p.x - this.w / 2, y = this.h / 2 - p.y;
    e.tilt.position.set(x, y, e.z * p.r); e.tilt.scale.setScalar(p.r);
    e.tilt.rotation.set(p.tiltX + p.flip * Math.PI, p.tiltY, 0); e.mesh.rotation.z = e.spin;
    u.uSpin.value = e.spin;
    const facing = Math.abs(Math.cos(p.flip * Math.PI + p.tiltX)), s = p.shadow;
    e.shade.position.set(x + p.r * 0.1, y - p.r * 0.17, -p.r * 0.1); e.shade.scale.set(p.r * 1.36, p.r * lerp(0.5, 1.36, facing), 1); e.shade.material.uniforms.uA.value = 0.3 * s; e.shade.material.uniforms.uSoft.value = 0.7;
    e.contact.position.set(x + p.r * 0.03, y - p.r * 0.05, -p.r * 0.1); e.contact.scale.set(p.r * 1.075 * Math.abs(Math.cos(p.tiltY)), p.r * 1.075 * lerp(0.25, 1, facing), 1); e.contact.material.uniforms.uA.value = 0.42 * s * facing; e.contact.material.uniforms.uSoft.value = 0.16;
  }
  bounce(c: string) { this.mesh.material.uniforms.uBounce.value.set(c); }
  approach(q: Pose, k: number, dt: number) { for (const f of Object.keys(q) as (keyof Pose)[]) this.pose[f] = damp(this.pose[f], q[f], k, dt); }
}
