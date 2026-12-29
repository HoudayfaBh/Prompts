import * as THREE from 'three';
import type { Body } from './physics';
import type { Flavour } from './bars';
import { LETTERS, MARK_W } from './mark';

// Every length below is in bar widths. The picture of a bar is 941 x 1672.
export const RATIO = 1672 / 941;
const T = 0.075, B0 = 0.085, B1 = 0.152, TAB = 0.075, LONG = 1 + TAB;
const yOf = (v: number) => (0.5 - v) * RATIO, MOUTH = yOf(B1), STRIP_Y = (yOf(B0) + yOf(B1)) / 2, STRIP_H = yOf(B0) - yOf(B1);
const CW = 0.945, CH = 1.7;
const CUTS = [0, 0.1719, 0.3344, 0.4963, 0.6631, 0.8206, 1];
export const EYE = 2100;

const COMMON = /* glsl */ `
precision highp float;
uniform vec2 uLight; uniform float uAlpha, uGloss;
varying vec2 vUv; varying vec3 vN, vP, vL;
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float tooth(float x){ return abs(fract(x) - .5) * 2.; }
vec3 KEY = normalize(vec3(-.42, .55, .95));
float lit(vec3 n){ return clamp(.5 + .5 * dot(n, KEY) / KEY.z, .28, 1.22); }
// One tall window, up and to the left; it slides a little with the hand.
float pane(vec3 n, float soft){ vec3 r = reflect(normalize(vP - vec3(0, 0, ${EYE.toFixed(1)})), n); vec2 q = r.xy / max(r.z, .2) - uLight; float u = dot(q, vec2(.86, .5)), v = dot(q, vec2(-.5, .86)); float a = smoothstep(soft, 0., abs(u) - .06), b = smoothstep(soft * .6, 0., abs(u - .26) - .02) * .45; return (a + b) * smoothstep(1.5, .4, abs(v)); }
`;
const VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN, vP, vL;
void main(){ vUv = uv; vL = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const PAPER = COMMON + /* glsl */ `
uniform sampler2D uArt, uWrap; uniform float uPart, uOpen;
void main(){
  float v = vUv.y, x = vUv.x, top = ${B0} + (tooth(x * 40.) - .5) * .0052, bot = ${B1} + (tooth(x * 40. + .5) - .5) * .0052, w = fwidth(v) + .0004, far = uPart < .5 ? top - v : v - bot;
  float a = smoothstep(-w * .5, w * .5, far); if (a < .004) discard;
  vec2 e = vec2(.004, 0.);
  float s = texture2D(uWrap, vUv).r, sx = texture2D(uWrap, vUv + e.xy).r - texture2D(uWrap, vUv - e.xy).r, sy = texture2D(uWrap, vUv + e.yx).r - texture2D(uWrap, vUv - e.yx).r;
  vec3 col = texture2D(uArt, vUv).rgb; float shade = s / .784; col *= mix(1., shade, .96);
  col = mix(vec3(.97, .95, .91) * shade, col, smoothstep(0., .0042, far + (noise(vec2(x * 90., uPart)) - .5) * .0024) * uOpen + (1. - uOpen));
  vec3 n = normalize(vN + vec3((x - .5) * .34 - sx * 1.6, (.5 - v) * .22 + sy * 1.6, 0.));
  col *= lit(normalize(vN + vec3(-sx, sy, 0.) * .6));
  col += pane(n, .34) * uGloss * .2 * vec3(1., .985, .95);
  gl_FragColor = vec4(min(col, 1.), 1.) * a * uAlpha;
}`;

const STRIP_V = /* glsl */ `
uniform float uP, uTurn, uFree, uTime; uniform vec2 uPull;
varying vec2 vUv; varying vec3 vN, vP, vL; varying float vSide;
void main(){
  float s = uv.x * ${LONG.toFixed(3)}, d = uP - s, R = .035; vec3 p = position, n = vec3(0, 0, 1);
  p.x = s - .5 - ${TAB.toFixed(3)}; p.z = ${T.toFixed(3)} + .004;
  if (d > 0.) {
    float arc = R * uTurn, th = min(d / R, uTurn), rest = max(d - arc, 0.), far = rest / ${LONG.toFixed(3)};
    p.x = uP - .5 - ${TAB.toFixed(3)} - R * sin(th) - cos(th) * rest; p.z += R * (1. - cos(th)) + sin(th) * rest;
    n = vec3(-sin(th), 0., cos(th)); float wave = sin(rest * 7. - uTime * 5.) * .035 * far * (1. + uFree * 2.);
    p.z += wave + .05 * far; p.y += uPull.y * pow(far, 1.35); p.x += uPull.x * pow(far, 1.2); n = normalize(n + vec3(cos(rest * 7. - uTime * 5.) * .3 * far, 0., 0.));
  }
  vUv = uv; vL = p; vN = normalize(mat3(modelMatrix) * n); vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const STRIP = COMMON + /* glsl */ `
uniform sampler2D uMap, uWrap; uniform vec3 uBack; uniform float uP, uTab;
void main(){
  float s = vUv.x * ${LONG.toFixed(3)}, x = s - ${TAB.toFixed(3)}, v = vUv.y, t = (tooth(x * 40.) - .5) * .06, w = fwidth(v), a;
  if (x < 0.) { vec2 q = vec2((x + .02) / ${TAB.toFixed(3)}, (v - .5) * 1.12); a = smoothstep(.56, .56 - fwidth(q.y) * 1.4, length(vec2(min(q.x, 0.) * .74, q.y))); }
  else a = smoothstep(0., w, v - .02 - t) * smoothstep(0., w, .98 - t - v);
  a *= smoothstep(0., fwidth(x) + .0005, 1. - x); if (a < .004) discard;
  vec3 col = texture2D(uMap, vUv).rgb; vec3 n = normalize(vN); float shade = 1.;
  bool back = dot(vN, vec3(0, 0, 1)) < 0.; if (back) { n = -n; float g = noise(vUv * vec2(420., 40.)); col = mix(vec3(.965, .945, .905), col, .06) * (.97 + g * .05); }
  else if (s > uP) { shade = texture2D(uWrap, vec2(max(x, 0.), ${B0} + v * ${(B1 - B0).toFixed(3)})).r / .784; }
  n = normalize(n + vec3((x - .5) * .34, 0., 0.) * step(uP, s));
  col *= mix(1., shade, .8) * (back ? mix(1., lit(n), .45) : lit(n));
  // perforation, until it is torn
  float holes = smoothstep(.42, .3, abs(fract(x * 62.) - .5)) * (smoothstep(.045, .02, abs(v - .055)) + smoothstep(.045, .02, abs(v - .945))); if (x > 0. && s > uP) col *= 1. - holes * .28;
  col *= 1. - .35 * smoothstep(.06, 0., s - uP) * step(uP, s) * step(.001, uP);
  col += pane(n, .3) * .16; gl_FragColor = vec4(min(col, 1.), 1.) * a * uAlpha;
}`;

// The foil lies over the chocolate, then folds down on itself, crumpling as it goes.
const FOIL_V = /* glsl */ `
uniform float uQ, uTop; varying vec2 vUv; varying vec3 vN, vP, vL; varying float vFold, vEnd, vR;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main(){
  vec3 p = position, n = vec3(0, 0, 1); float x = uv.x, edge = uQ + (ns(vec2(x * 5., 3.)) - .5) * .06 * smoothstep(0., .2, uTop - uQ), d = p.y - edge, R = .045; vFold = 0.; vR = 0.; vEnd = (uTop - p.y);
  p.z = ${T.toFixed(3)} * .8;
  if (d > 0.) {
    float th = min(d / R, 3.0), rest = max(d - R * 3., 0.), len = uTop - uQ, squash = mix(1., .2, smoothstep(.1, .9, len)), r = rest * squash, c = ns(vec2(x * 11., r * 18.)) - .5;
    p.y = edge + R * sin(th) + cos(th) * r; p.z += R * (1. - cos(th)) + sin(th) * r + abs(c) * .1 * smoothstep(0., .1, rest); p.x += (ns(vec2(r * 16., x * 6. + 4.)) - .5) * .035 * smoothstep(0., .1, rest) + (x - .5) * r * .16;
    n = normalize(vec3(c * .9 * smoothstep(0., .1, rest), sin(th) + (ns(vec2(x * 9. + 7., r * 14.)) - .5) * .7 * smoothstep(0., .1, rest), cos(th))); vFold = d; vR = r;
  }
  vUv = uv; vL = p; vN = normalize(mat3(modelMatrix) * n); vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FOIL = COMMON + /* glsl */ `
uniform sampler2D uMap; uniform vec3 uTint; uniform float uPart, uShade, uMouth; varying float vFold, vEnd, vR;
void main(){
  if (uPart > .5 ? vFold <= 0. : vFold > .004) discard;
  float a = 1.; vec2 e = vec2(.004, 0.);
  if (uPart > -.5) a *= smoothstep(0., .012, vEnd - .012 - noise(vec2(vUv.x * 26., 1.)) * .045); // the torn end
  float side = .5 - abs(vUv.x - .5); a *= smoothstep(0., .006, side - .004 - noise(vec2(vUv.y * 60., step(.5, vUv.x) * 9.)) * (uPart < -.5 ? .03 : .008)); if (uPart < -.5) a *= smoothstep(0., .004, vUv.y - .004 - noise(vec2(vUv.x * 34., 5.)) * .016);
  if (uPart < -.5) a *= smoothstep(-.012, 0., vL.y - uMouth); if (a < .01) discard;
  vec2 q = vFold > .12 ? vec2(1. - vUv.x, .115 + vR * .62) : vUv;
  float s = texture2D(uMap, q).r, sx = texture2D(uMap, q + e.xy).r - texture2D(uMap, q - e.xy).r, sy = texture2D(uMap, q + e.yx).r - texture2D(uMap, q - e.yx).r;
  vec3 n = normalize(vN); bool back = n.z < 0.; if (back) n = -n; vec3 m = normalize(n + vec3(-sx * 1.5, sy * 1.5, 0.)); vec3 tint = back ? mix(uTint, vec3(.93, .93, .94), .62) : uTint;
  float k = s / .518; vec3 deep = tint * tint * .5, pale = mix(tint, vec3(1., .985, .96), .8);
  vec3 col = mix(deep, tint * .96, smoothstep(.3, 1.02, k)); col = mix(col, pale, smoothstep(1.0, 1.62, k)); col *= mix(1., lit(m), .55); col += pale * pane(m, .6) * .2;
  if (vFold > 0.) col *= 1. + .3 * smoothstep(.07, .02, abs(vFold - .05)) - .28 * smoothstep(.02, .0, vR) * step(.13, vFold);
  col *= uShade; if (uPart < .5) col *= 1. - .5 * smoothstep(.1, 0., vL.y - uMouth);
  gl_FragColor = vec4(min(col, 1.), 1.) * a * uAlpha;
}`;

const CHOC = COMMON + /* glsl */ `
uniform sampler2D uMap; uniform float uDip, uBreakA, uBreakB, uV0, uV1;
void main(){
  vec4 t = texture2D(uMap, vUv); float e = .0032, l = dot(t.rgb, vec3(.3, .6, .1)), sx = dot(texture2D(uMap, vUv + vec2(e, 0.)).rgb - texture2D(uMap, vUv - vec2(e, 0.)).rgb, vec3(.33)), sy = dot(texture2D(uMap, vUv + vec2(0., e)).rgb - texture2D(uMap, vUv - vec2(0., e)).rgb, vec3(.33));
  float a = t.a, crumb = (noise(vec2(vUv.x * 95., uV0 * 90.)) * .5 + noise(vec2(vUv.x * 24., uV0 * 70.)) * .6 + noise(vec2(vUv.x * 5., uV0 * 50.)) * .7 - .9) * .0058;
  float up = vUv.y - uV0 - crumb * uBreakA - .001, dn = uV1 - vUv.y + (noise(vec2(vUv.x * 95., uV1 * 90.)) * .5 + noise(vec2(vUv.x * 24., uV1 * 70.)) * .6 + noise(vec2(vUv.x * 5., uV1 * 50.)) * .7 - .9) * .0058 * uBreakB - .001 * uBreakB;
  if (uBreakA > .5) a *= smoothstep(0., .0015, up); if (uBreakB > .5) a *= smoothstep(0., .0015, dn); if (a < .01) discard;
  vec3 col = t.rgb / max(t.a, .01) * t.a; col = t.rgb; vec3 n = normalize(vN + vec3(-sx * 2.2 + (vUv.x - .5) * .2, sy * 2.2 + (.5 - vUv.y) * .2, 0.));
  // where it broke, the matt inside shows
  float raw = max(uBreakA * smoothstep(.0075, .0035, up), uBreakB * smoothstep(.0075, .0035, dn)); col = mix(col, col * 1.3 + .07 + noise(vUv * vec2(420., 720.)) * .1, raw);
  col *= lit(vN); col += pane(n, .3) * (1. - raw) * (.05 + .13 * smoothstep(.2, .8, l)) * vec3(1., .97, .92);
  col *= 1. - .55 * smoothstep(.11, 0., uDip);
  gl_FragColor = vec4(min(col, 1.), 1.) * a * uAlpha;
}`;

const SHADE = /* glsl */ `precision highp float; varying vec2 vQ; uniform vec2 uHalf; uniform float uBlur, uDark; uniform vec3 uCol;
float edge(float x){ return .5 + .5 * tanh(x * 1.25); }
float box(vec2 p, vec2 h, float s){ return (edge((p.x + h.x) / s) - edge((p.x - h.x) / s)) * (edge((p.y + h.y) / s) - edge((p.y - h.y) / s)); }
void main(){ float a = box(vQ, uHalf, uBlur) * uDark; gl_FragColor = vec4(uCol * a, a); }`;
const SHADE_V = /* glsl */ `varying vec2 vQ; uniform vec2 uHalf; uniform float uBlur; void main(){ vec2 h = uHalf + uBlur * 2.6; vQ = position.xy * 2. * h; gl_Position = projectionMatrix * modelViewMatrix * vec4(vQ, 0., 1.); }`;
const PIC = COMMON + /* glsl */ `uniform sampler2D uMap; void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(t.rgb, 1.) * t.a * uAlpha; }`;

const blend = { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide } as const;
const unit = new THREE.PlaneGeometry(1, 1);

/** The wrapped bar seen as a soft box: a grid that falls to the table along its four edges. */
function boxed() {
  const r = 0.03, fall = (h: number) => { const o: [number, number, number][] = [[-h, 0, -1], [-h, 1 - r / T, -.95]]; for (let i = 1; i <= 4; i++) { const t = (i / 4) * Math.PI / 2; o.push([-h + r * (1 - Math.cos(t)), 1 - (r / T) * (1 - Math.sin(t)), -Math.cos(t)]); } return [...o, ...o.slice().reverse().map(([p, z, n]) => [-p, z, -n] as [number, number, number])]; };
  const X = fall(.5), Y = fall(RATIO / 2), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [y, hy, ny] of Y) for (const [x, hx, nx] of X) { pos.push(x, y, T * Math.min(hx, hy)); const nz = Math.sqrt(Math.max(.02, 1 - Math.min(1, nx * nx + ny * ny))), l = Math.hypot(nx, ny, nz); nor.push(nx / l, ny / l, nz / l); uv.push(x + .5, .5 - y / RATIO); }
  const w = X.length; for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** A sheet, x and y in bar widths, uv from its top left. */
function sheet(w: number, h: number, nx: number, ny: number, y = 0) { const g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.getAttribute('position'), u = g.getAttribute('uv'); for (let i = 0; i < p.count; i++) { p.setY(i, p.getY(i) + y); u.setY(i, 1 - u.getY(i)); } return g; }

const light = { value: new THREE.Vector2(-.34, .3) }, clock = { value: 0 }, shadowInk = { value: new THREE.Color(0x2a1208) };
const mat = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uLight: light, uAlpha: { value: 1 }, uGloss: { value: 1 }, ...uniforms }, ...blend, ...more });

class Shadow {
  m: THREE.ShaderMaterial; mesh: THREE.Mesh;
  constructor(parent: THREE.Object3D) { this.m = new THREE.ShaderMaterial({ vertexShader: SHADE_V, fragmentShader: SHADE, uniforms: { uHalf: { value: new THREE.Vector2(.5, .5) }, uBlur: { value: .05 }, uDark: { value: .3 }, uCol: shadowInk }, ...blend }); this.mesh = new THREE.Mesh(unit, this.m); this.mesh.frustumCulled = false; parent.add(this.mesh); }
  /** Centre and half size in the parent's units; `up` is how high the thing hangs, `a` how far the parent is turned. */
  set(x: number, y: number, hx: number, hy: number, up: number, a: number, dark = 1) {
    const dx = .05 + up * .42, dy = -(.06 + up * .62), c = Math.cos(a), s = Math.sin(a);
    this.mesh.position.set(x + dx * c + dy * s, y - dx * s + dy * c, 0); this.m.uniforms.uHalf.value.set(hx, hy); this.m.uniforms.uBlur.value = .045 + up * .42; this.m.uniforms.uDark.value = dark * .36 / (1 + up * 1.6); this.mesh.visible = dark > .005;
  }
}

const textures = new Map<string, Promise<THREE.Texture>>();
let gpu: THREE.WebGLRenderer;
export function load(url: string): Promise<THREE.Texture> {
  let p = textures.get(url);
  if (!p) textures.set(url, p = (async () => {
    const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`);
    const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as unknown as HTMLImageElement);
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; gpu.initTexture(t); return t;
  })());
  return p;
}
export const grey = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1); grey.needsUpdate = true;
export const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); none.needsUpdate = true;

function stripPicture(f: Flavour) {
  const c = document.createElement('canvas'), h = 132, w = Math.round(h * LONG / STRIP_H); c.width = w; c.height = h; const g = c.getContext('2d')!, x0 = TAB / LONG * w;
  g.fillStyle = f.strip; g.fillRect(0, 0, w, h); g.fillStyle = f.on;
  const k = h * .5 / 1000; g.save(); g.translate(x0 + h * .3, h * .25); g.scale(k, k); for (const d of LETTERS) g.fill(new Path2D(d)); g.restore();
  g.font = `600 ${h * .4}px "Radio Canada Big", sans-serif`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.letterSpacing = '-1px'; g.fillText(`${f.cocoa}%`, w - h * .34, h * .525);
  g.globalAlpha = .9; g.lineWidth = h * .075; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = f.on; const cx = x0 * .5; g.beginPath(); g.moveTo(cx - h * .07, h * .34); g.lineTo(cx + h * .09, h * .5); g.lineTo(cx - h * .07, h * .66); g.stroke();
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; void MARK_W; return t;
}

const G = { box: boxed(), strip: sheet(LONG, STRIP_H, 110, 2, STRIP_Y), foil: sheet(CW + .04, CH + .04, 36, 90), back: sheet(CW + .15, CH + .09, 1, 1), pic: sheet(1, 1, 1, 1) };
// The strip is drawn from its far end back to the tab, so that what is folded over lands on top.
{ const i = G.strip.getIndex()!, a = Array.from(i.array), tris: number[][] = []; for (let k = 0; k < a.length; k += 3) tris.push(a.slice(k, k + 3)); const u = G.strip.getAttribute('uv'); tris.sort((p, q) => u.getX(q[0]) - u.getX(p[0])); i.array.set(tris.flat()); i.needsUpdate = true; }

/** How far a bar has been opened. */
export interface Open { tear: number; pullX: number; pullY: number; strip: number; cap: number; rise: number; peel: number }
export const shut = (): Open => ({ tear: 0, pullX: 0, pullY: 0, strip: 0, cap: 0, rise: 0, peel: 0 });

export class Bar {
  g = new THREE.Group(); face = new THREE.Group(); under: Shadow; capG = new THREE.Group(); stripG = new THREE.Group(); choc = new THREE.Group();
  cap: THREE.Mesh; sleeve: THREE.Mesh; strip: THREE.Mesh; capShadow: Shadow; stripShadow: Shadow; chocShadow: Shadow; flapShadow: Shadow;
  foilBack: THREE.Mesh; foilA: THREE.Mesh; foilB: THREE.Mesh; rows: { g: THREE.Group; mesh: THREE.Mesh; shadow: Shadow; off: Body | null }[] = [];
  open = shut(); alpha = 1; ready = false; private mats: THREE.ShaderMaterial[] = [];
  constructor(scene: THREE.Scene, public f: Flavour) {
    this.under = new Shadow(this.g); this.g.add(this.face); scene.add(this.g);
    const paper = (part: number) => { const m = mat(VERT, PAPER, { uArt: { value: grey }, uWrap: { value: grey }, uPart: { value: part }, uOpen: { value: 0 }, uGloss: { value: f.gloss } }); this.mats.push(m); return new THREE.Mesh(G.box, m); };
    const foil = (part: number, geo: THREE.BufferGeometry) => { const m = mat(part < 0 ? VERT.replace('varying vec3 vN, vP, vL;', 'varying vec3 vN, vP, vL; varying float vFold, vEnd, vR;').replace('void main(){', 'void main(){ vFold = 0.; vR = 0.; vEnd = 1.;') : FOIL_V, FOIL, { uMap: { value: grey }, uTint: { value: new THREE.Color(f.foil).convertLinearToSRGB() }, uPart: { value: part }, uQ: { value: 9 }, uTop: { value: (CH + .04) / 2 }, uShade: { value: 1 }, uMouth: { value: -9 } }, part > 0 ? { depthTest: true, depthWrite: true } : {}); this.mats.push(m); return new THREE.Mesh(geo, m); };
    this.sleeve = paper(1); this.cap = paper(0);
    this.foilBack = foil(-1, G.back); this.foilA = foil(0, G.foil); this.foilB = foil(1, G.foil); this.chocShadow = new Shadow(this.choc); this.choc.add(this.foilBack);
    for (let i = 0; i < 6; i++) {
      const v0 = CUTS[i], v1 = CUTS[i + 1], g = new THREE.PlaneGeometry(CW, (v1 - v0) * CH), u = g.getAttribute('uv'); for (let k = 0; k < u.count; k++) u.setY(k, v0 + (1 - u.getY(k)) * (v1 - v0));
      const m = mat(VERT, CHOC, { uMap: { value: none }, uDip: { value: 1 }, uBreakA: { value: 0 }, uBreakB: { value: 0 }, uV0: { value: v0 }, uV1: { value: v1 } }); this.mats.push(m);
      const mesh = new THREE.Mesh(g, m), rg = new THREE.Group(), shadow = new Shadow(rg); rg.add(mesh); rg.position.y = (.5 - (v0 + v1) / 2) * CH; this.choc.add(rg); this.rows.push({ g: rg, mesh, shadow, off: null });
    }
    this.choc.add(this.foilA, this.foilB); this.flapShadow = new Shadow(this.face); this.capShadow = new Shadow(this.face); this.stripShadow = new Shadow(this.face);
    const sm = mat(STRIP_V, STRIP, { uMap: { value: stripPicture(f) }, uWrap: { value: grey }, uBack: { value: new THREE.Color(1, 1, 1) }, uP: { value: 0 }, uTurn: { value: 2.75 }, uFree: { value: 0 }, uTab: { value: 0 }, uTime: clock, uPull: { value: new THREE.Vector2() } }); this.mats.push(sm); this.strip = new THREE.Mesh(G.strip, sm); this.strip.frustumCulled = false; this.foilA.frustumCulled = this.foilB.frustumCulled = false;
    this.capG.add(this.cap); this.stripG.add(this.strip); this.face.add(this.choc, this.sleeve, this.capG, this.stripG);
  }
  private u(m: THREE.Mesh) { return (m.material as THREE.ShaderMaterial).uniforms; }
  art(t: THREE.Texture) { this.u(this.sleeve).uArt.value = this.u(this.cap).uArt.value = t; }
  skin(wrap: THREE.Texture, foil: THREE.Texture) { for (const m of [this.sleeve, this.cap, this.strip]) this.u(m).uWrap.value = wrap; for (const m of [this.foilBack, this.foilA, this.foilB]) this.u(m).uMap.value = foil; }
  fill(t: THREE.Texture) { for (const r of this.rows) this.u(r.mesh).uMap.value = t; this.ready = true; }
  relabel() { const u = this.u(this.strip); (u.uMap.value as THREE.Texture).dispose(); u.uMap.value = stripPicture(this.f); }

  /** Puts the bar where its body is. `order` is its place in the pile. */
  place(b: Body, W: number, H: number, order: number) {
    const o = this.open, g = this.g, a = -b.a; g.position.set(b.x - W / 2, H / 2 - b.y, 0); g.rotation.z = a; g.scale.setScalar(b.w);
    const c = Math.cos(b.a), s = Math.sin(b.a), up = b.z / b.w; this.face.position.z = up; // the lean is given in the screen's own axes
    this.face.rotation.set(b.lx * c - b.ly * s, b.ly * c + b.lx * s, 0, 'XYZ');
    const opened = o.tear >= 1 || o.cap > 0, inside = opened || o.tear > 0; let n = order * 40; const put = (m: THREE.Object3D) => { m.renderOrder = n++; };
    this.under.set(0, opened ? (MOUTH - RATIO / 2) / 2 : 0, .5, opened ? (MOUTH + RATIO / 2) / 2 : RATIO / 2, up, a, this.alpha); put(this.under.mesh);
    // the chocolate, in its foil, on its way out of the sleeve
    this.choc.visible = inside; const cy = RATIO / 2 - .035 - CH / 2 + o.rise, top = (CH + .04) / 2, mouthLocal = MOUTH - cy, q = top - o.peel * (top - mouthLocal - .07);
    this.choc.position.set(0, cy, 0);
    if (inside) {
      const out = Math.max(.02, cy + CH / 2 - MOUTH); this.chocShadow.set(0, CH / 2 - out / 2, CW / 2 + .02, out / 2, up + .02, a, this.alpha * Math.min(1, o.cap)); put(this.chocShadow.mesh); put(this.foilBack);
      const open = Math.min(1, o.peel * 3); this.foilBack.scale.set(.91 + .09 * open, .955 + .045 * open, 1); this.u(this.foilBack).uShade.value = .84;
      for (const r of this.rows) { if (r.off) continue; r.g.position.x = 0; put(r.shadow.mesh); r.shadow.mesh.visible = false; put(r.mesh); }
      this.rows.forEach((r, i) => { const v = (CUTS[i] + CUTS[i + 1]) / 2; this.u(r.mesh).uDip.value = r.off ? 1 : (.5 - v) * CH - mouthLocal; });
      const lying = o.peel < 1 || q > mouthLocal; this.foilA.visible = lying; for (const m of [this.foilA, this.foilB]) this.u(m).uQ.value = o.peel > 0 ? q : 9; put(this.foilA); for (const m of [this.foilA, this.foilBack]) this.u(m).uMouth.value = mouthLocal;
      this.foilB.visible = o.peel > 0;
    }
    put(this.sleeve);
    if (inside) { this.flapShadow.set(0, MOUTH + .02 - .1 * o.peel, .47, .11 * Math.min(1, o.peel * 2), .05 + up * .4, a, this.alpha * Math.min(1, o.peel * 2) * .9); put(this.flapShadow.mesh); put(this.foilB); this.foilB.onBeforeRender = wipe; }
    for (const m of [this.sleeve, this.cap]) this.u(m).uOpen.value = inside ? 1 : 0;
    // the cap flies, the strip follows the hand
    const k = o.cap; this.capG.position.set(-.5 * k * k - .1 * k, 1.5 * k * k + .1 * k, .6 * Math.sin(Math.min(1, k) * Math.PI) * .5); this.capG.rotation.set(-.7 * k, -.3 * k, 1.5 * k); this.capG.visible = k < 1; const capY = (RATIO / 2 + yOf(B0)) / 2;
    if (opened) this.capShadow.set(this.capG.position.x - capY * Math.sin(1.5 * k), this.capG.position.y + capY * Math.cos(1.5 * k), .48, .07, up + this.capG.position.z + .02, a, this.capG.visible ? this.alpha * .8 : 0); else this.capShadow.mesh.visible = false;
    put(this.capShadow.mesh); put(this.cap);
    const u = this.u(this.strip), p = o.tear * LONG; u.uP.value = p; u.uPull.value.set(o.pullX, o.pullY); u.uFree.value = o.strip; this.stripG.visible = o.strip < 1; const f = o.strip;
    this.stripG.position.set(1.9 * f * f + .3 * f, -.35 * f + 1.15 * f * f, .9 * f); this.stripG.rotation.set(.4 * f, -.3 * f, .75 * f);
    if (p > .03 && f < .5) this.stripShadow.set(this.stripG.position.x + p - .5 - TAB + (p + o.pullX) * .5, STRIP_Y + this.stripG.position.y + o.pullY * .4 - .02, Math.max(.02, (p + o.pullX) * .5), .05, up + .06 + f * .6, a, this.alpha * .7 * (1 - f * 2) * Math.min(1, Math.max(0, (p - .14) * 3))); else this.stripShadow.mesh.visible = false;
    put(this.stripShadow.mesh); put(this.strip); this.strip.onBeforeRender = wipe;
    for (const m of this.mats) m.uniforms.uAlpha.value = this.alpha;
    return n;
  }
  /** Breaks a row off: from now on it is a thing of its own on the table. */
  snap(i: number, b: Body, scene: THREE.Scene) {
    const r = this.rows[i]; r.off = b; this.choc.remove(r.g); scene.add(r.g); this.u(r.mesh).uBreakB.value = i < 5 ? 1 : 0; if (i < 5) this.u(this.rows[i + 1].mesh).uBreakA.value = 1;
  }
  placeRow(i: number, W: number, H: number, order: number) {
    const r = this.rows[i], b = r.off!; const h = (CUTS[i + 1] - CUTS[i]) * CH; r.g.position.set(b.x - W / 2, H / 2 - b.y, 0); r.g.rotation.z = -b.a; const s = b.w / CW; r.g.scale.setScalar(s); r.mesh.position.z = b.z / s; r.mesh.rotation.set(b.lx, b.ly, 0);
    r.shadow.set(0, 0, CW / 2, h / 2, b.z / s, -b.a, this.alpha); r.shadow.mesh.renderOrder = order * 40; r.mesh.renderOrder = order * 40 + 1;
  }
  mend() { for (const [i, r] of this.rows.entries()) { if (r.off) { r.off = null; r.g.removeFromParent(); this.choc.add(r.g); r.g.rotation.z = 0; r.g.scale.setScalar(1); r.mesh.position.z = 0; r.mesh.rotation.set(0, 0, 0); r.g.position.set(0, (.5 - (CUTS[i] + CUTS[i + 1]) / 2) * CH, 0); } this.u(r.mesh).uBreakA.value = this.u(r.mesh).uBreakB.value = 0; } }
  /** Where row i is on the table now, for breaking it off. */
  rowAt(i: number, b: Body) { const y = this.choc.position.y + (.5 - (CUTS[i] + CUTS[i + 1]) / 2) * CH, c = Math.cos(b.a), s = Math.sin(b.a); return { x: b.x + y * b.w * s, y: b.y - y * b.w * c, w: CW * b.w, ratio: ((CUTS[i + 1] - CUTS[i]) * CH) / CW }; }
}
function wipe(this: unknown, r: THREE.WebGLRenderer) { r.state.buffers.depth.setMask(true); r.clearDepth(); }

/** Any other loose picture on the table: an ingredient. */
export class Loose {
  g = new THREE.Group(); mesh: THREE.Mesh; shadow: Shadow; alpha = 1;
  constructor(scene: THREE.Scene, t: THREE.Texture, private ratio: number) { this.shadow = new Shadow(this.g); this.mesh = new THREE.Mesh(G.pic, mat(VERT, PIC, { uMap: { value: t } })); this.g.add(this.mesh); scene.add(this.g); }
  place(b: Body, W: number, H: number, order: number) { this.g.position.set(b.x - W / 2, H / 2 - b.y, 0); this.g.rotation.z = -b.a; this.g.scale.setScalar(b.w); this.mesh.scale.y = this.ratio; this.mesh.position.z = b.z / b.w; this.shadow.set(0, 0, .3, .3 * this.ratio, b.z / b.w + .06, -b.a, this.alpha * .9); (this.mesh.material as THREE.ShaderMaterial).uniforms.uAlpha.value = this.alpha; this.shadow.mesh.renderOrder = order * 40; this.mesh.renderOrder = order * 40 + 1; }
  gone() { this.g.removeFromParent(); (this.mesh.material as THREE.Material).dispose(); }
}

export class Crumbs {
  n = 90; list = Array.from({ length: this.n }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, a: 0, va: 0, life: 0 })); mesh: THREE.InstancedMesh; private i = 0; private m4 = new THREE.Matrix4(); private live = false;
  constructor(scene: THREE.Scene) {
    const g = new THREE.CircleGeometry(.5, 5); this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: 'attribute vec3 tint; varying vec3 vC; varying vec2 vQ; void main(){ vC = tint; vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main(){ gl_FragColor = vec4(vC * (1. + (vQ.y - vQ.x) * .7), 1.); }', ...blend }), this.n);
    g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9000; scene.add(this.mesh); this.mesh.visible = false;
  }
  burst(x: number, y: number, a: number, wide: number, color: string, count: number, size: number, push = 1) {
    const c = new THREE.Color(color).convertLinearToSRGB(), t = this.mesh.geometry.getAttribute('tint') as THREE.InstancedBufferAttribute;
    for (let k = 0; k < count; k++) { const j = this.i++ % this.n, p = this.list[j], u = (Math.random() - .5) * wide, d = Math.random() * Math.PI * 2, v = (60 + Math.random() * 340) * push; Object.assign(p, { x: x + Math.cos(a) * u, y: y + Math.sin(a) * u, vx: Math.cos(d) * v, vy: Math.sin(d) * v, r: size * (.3 + Math.random() ** 2), a: d, va: (Math.random() - .5) * 20, life: 1 }); const s = .8 + Math.random() * .5; t.setXYZ(j, c.r * s, c.g * s, c.b * s); }
    t.needsUpdate = true; this.live = this.mesh.visible = true;
  }
  clear() { for (const p of this.list) if (p.life > 0) p.life = Math.min(p.life, .3); }
  step(dt: number, W: number, H: number, fade: boolean) {
    if (!this.live) return; let any = false;
    this.list.forEach((p, i) => { if (p.life > 0) { const d = Math.exp(-6 * dt); p.vx *= d; p.vy *= d; p.va *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; if (fade || p.life < 1) p.life -= dt * 3; any = true; } const s = p.r * Math.min(1, Math.max(0, p.life)); this.m4.makeRotationZ(p.a).scale(new THREE.Vector3(s, s * .8, 1)).setPosition(p.x - W / 2, H / 2 - p.y, 0); this.mesh.setMatrixAt(i, this.m4); });
    this.mesh.instanceMatrix.needsUpdate = true; if (!any) this.live = this.mesh.visible = false;
  }
}

export class Table {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(); W = 1; H = 1;
  constructor(canvas: HTMLCanvasElement) { this.r = gpu = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); this.r.setClearColor(0, 0); this.r.sortObjects = true; this.r.outputColorSpace = THREE.LinearSRGBColorSpace; }
  size(W: number, H: number) { this.W = W; this.H = H; this.r.setPixelRatio(Math.min(2, devicePixelRatio)); this.r.setSize(W, H, false); this.cam.fov = 2 * Math.atan(H / 2 / EYE) * 180 / Math.PI; this.cam.aspect = W / H; this.cam.near = 100; this.cam.far = EYE * 2; this.cam.position.z = EYE; this.cam.updateProjectionMatrix(); }
  draw(time: number, mx: number, my: number) { clock.value = time; light.value.x += (-.34 + mx * .22 - light.value.x) * .08; light.value.y += (.3 - my * .2 - light.value.y) * .08; this.r.render(this.scene, this.cam); }
  shade(c: string) { shadowInk.value.set(c).convertLinearToSRGB().multiplyScalar(.28); }
}
export { CUTS, CW, CH, TAB, LONG, STRIP_Y, STRIP_H };
