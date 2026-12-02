import * as THREE from 'three';
import { FILM, NOISE } from './glsl';
import type { Atlas } from './sdf';
import { Medusa } from './medusa';

// One fixed canvas behind the page, drawn in three layers:
//   sky   the paper (and the night band), which the creature looks through;
//   back  the creature, then the striped type and the pictures in front of it;
//   top   realistic glass, which bends everything in `back`.

const FULL_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const PAPER_FRAG = /* glsl */ `
${NOISE}
${FILM}
uniform vec3 uBg, uNightCol;
uniform vec2 uView;
uniform vec4 uGlow;   // x, y (world px), radius, strength
uniform vec4 uBand;   // top y, bottom y (world px), amount
uniform float uTime, uScroll;
varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * uView;
  vec3 col = uBg * (1.0 + 0.014 * vUv.y);
  // the night band: its edges are slow waves that travel with the page
  float e1 = uBand.x + 16.0 * sin(p.x * 0.0041 + uTime * 0.23) + 6.0 * sin(p.x * 0.012 - uTime * 0.37);
  float e2 = uBand.y + 16.0 * sin(p.x * 0.0036 - uTime * 0.21 + 2.0) + 6.0 * sin(p.x * 0.011 + uTime * 0.31);
  float night = clamp(e1 - p.y + 0.5, 0.0, 1.0) * clamp(p.y - e2 + 0.5, 0.0, 1.0) * uBand.z;
  vec3 nc = uNightCol * (0.9 + 0.2 * vUv.y);
  // drifting dust in the dark, with a little parallax
  vec2 sp = vec2(p.x, p.y - uScroll * 0.55);
  vec2 cell = floor(sp / 3.0);
  float st = step(0.9988, hash12(cell)) * (0.45 + 0.55 * sin(uTime * 1.3 + hash12(cell + 7.0) * 40.0));
  nc += st * 0.32;
  col = mix(col, nc, night);
  // light through the body: a coloured pool on the page behind it; in the dark it glows
  vec2 d = (p - uGlow.xy) / vec2(uGlow.z * 1.25, uGlow.z);
  float r = length(d);
  float pool = exp(-r * r * 1.6);
  vec3 tint = film(atan(d.y, d.x) / 6.28318 + r * 0.35 + uTime * 0.02);
  vec3 lt = mix(vec3(1.0), tint, 0.55);
  col = mix(col, col * lt, pool * 0.22 * uGlow.w * (1.0 - night));
  col += night * uGlow.w * (pool * 0.16 * mix(vec3(0.55, 0.6, 1.0), tint, 0.6) + exp(-r * r * 0.45) * 0.05 * vec3(0.4, 0.45, 1.0));
  col += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const PLANE_VERT = /* glsl */ `
uniform vec2 uPx;
varying vec2 vUv;
varying vec2 vWorld;
void main(){
  vUv = uv;
  vec4 w = modelMatrix * vec4(position.xy * uPx, 0.0, 1.0);
  vWorld = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const GLASS_VERT = /* glsl */ `
uniform vec2 uExt;
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position.xy * uExt, 0.0, 1.0);
}`;

const TYPE_FRAG = /* glsl */ `
${NOISE}
uniform sampler2D uSdf;
uniform vec4 uCell;
uniform vec3 uInk;
uniform vec4 uObs[3];
uniform float uPeriod, uDuty, uIntro, uExit, uSeed, uBold, uOpacity;
varying vec2 vUv;
varying vec2 vWorld;
void main(){
  // stripes are streamlines: the air parts around whatever is in it
  float psi = vWorld.y;
  for (int i = 0; i < 3; i++){
    vec2 d = vWorld - uObs[i].xy;
    float a2 = uObs[i].z * uObs[i].z;
    // strength < 1 keeps psi monotonic in y, so streamlines bend but never close into loops
    psi -= uObs[i].w * a2 * d.y / (dot(d, d) + a2);
  }
  float x = psi / uPeriod;
  float k = floor(x);
  float f = x - k;
  float h = hash11(k * 7.13 + uSeed);
  float tin = clamp(uIntro * 1.7 - h * 0.7, 0.0, 1.0);
  tin = 1.0 - pow(1.0 - tin, 3.0);
  float off = (1.0 - tin) * (-0.35 - h * 0.5) + uExit * uExit * (0.2 + h * 1.1);
  vec2 uv = vec2(vUv.x - off, vUv.y);
  float inside = step(0.0, uv.x) * step(uv.x, 1.0);
  float sd = texture(uSdf, uCell.xy + uv * uCell.zw).r;
  float aa = max(fwidth(sd) * 0.7, 1e-4);
  float letter = smoothstep(0.5 - aa, 0.5 + aa, sd + uBold) * inside;
  float fw = max(fwidth(x), 1e-4);
  float stripe = clamp((uDuty - f) / fw + 0.5, 0.0, 1.0) * clamp(f / fw + 0.5, 0.0, 1.0);
  float a = letter * stripe * uOpacity * step(0.001, tin);
  gl_FragColor = vec4(uInk, a);
}`;

// Pictures hang like silk: curled and lifted by the air while they come in,
// flat when they arrive; the hand presses a soft dent into them.
const IMAGE_VERT = /* glsl */ `
uniform vec2 uPx;
uniform float uUnfurl, uTime, uVel, uHover, uSeed;
uniform vec2 uMouse;
varying vec2 vUv;
varying vec3 vN;
varying float vLift;
vec3 shape(vec2 q){
  float e = 1.0 - uUnfurl;
  float below = clamp(1.0 - q.y, 0.0, 1.0);
  float z = e * uPx.y * 0.42 * pow(below, 2.2);
  z += e * uPx.x * 0.05 * sin(q.x * 5.0 + q.y * 3.0 - e * 5.0 + uTime * 0.8 + uSeed) * below;
  z += uVel * uPx.x * 0.018 * sin(q.y * 6.0 + q.x * 2.0 + uTime * 2.0);
  vec2 dm = (q - uMouse) * uPx / max(uPx.x, uPx.y);
  z -= uHover * min(uPx.x, uPx.y) * 0.035 * exp(-dot(dm, dm) / 0.03);
  float lift = e * uPx.y * 0.12 * pow(below, 1.5);
  return vec3((q - 0.5) * uPx + vec2(0.0, lift), z);
}
void main(){
  vUv = uv;
  vec3 p = shape(uv);
  vec3 px = shape(uv + vec2(0.01, 0.0)) - p;
  vec3 py = shape(uv + vec2(0.0, 0.01)) - p;
  vN = normalize(cross(px, py));
  vLift = 1.0 - uUnfurl;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
}`;

const IMAGE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uPx;
uniform float uAspect, uHover, uRadius, uOpacity, uReveal, uZoom;
varying vec2 vUv;
varying vec3 vN;
varying float vLift;
void main(){
  float pa = uPx.x / uPx.y;
  vec2 uv = vUv - 0.5;
  if (pa > uAspect) uv.y *= uAspect / pa; else uv.x *= pa / uAspect;
  uv *= (1.0 - 0.045 * uHover) * uZoom;
  vec3 col = texture(uMap, uv + 0.5).rgb;
  vec3 n = normalize(vN);
  vec3 L = normalize(vec3(-0.35, 0.6, 0.72));
  float lit = dot(n, L) / dot(vec3(0.0, 0.0, 1.0), L);
  col *= mix(1.0, clamp(lit, 0.6, 1.25), 0.65);
  float sheen = pow(clamp(1.0 - n.z, 0.0, 1.0), 1.5);
  col += sheen * 0.25 * vLift;
  vec2 q = abs((vUv - 0.5) * uPx) - (uPx * 0.5 - uRadius);
  float d = length(max(q, 0.0)) - uRadius;
  // a wipe from the bottom, for pictures that are shown and hidden
  float wipe = clamp((uReveal * 1.02 - vUv.y) * uPx.y + 0.5, 0.0, 1.0);
  float a = clamp(0.5 - d, 0.0, 1.0) * uOpacity * wipe;
  gl_FragColor = vec4(col, a);
}`;

// Thick clear glass with rounded, bevelled edges. The page behind bends on
// the bevel and splits into colour; a studio window slides along the edges
// as the hand moves; the slab drops a soft shadow with a caustic line in it.
const GLASS_FRAG = /* glsl */ `
uniform sampler2D uBack;
uniform vec2 uRes, uPx, uExt, uTilt;
uniform float uRadius, uBevel, uThick, uDpr, uShadow, uOpacity, uMilk, uDark;
uniform vec3 uTint;
varying vec2 vUv;
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec3 env(vec3 r){
  vec3 c = mix(vec3(0.72, 0.74, 0.8), vec3(1.0), smoothstep(-0.4, 0.7, r.y));
  c = mix(c, c * vec3(0.25, 0.28, 0.45), uDark);
  float w1 = (1.0 - smoothstep(0.06, 0.12, abs(r.x + 0.42))) * smoothstep(0.05, 0.3, r.y);
  float w2 = (1.0 - smoothstep(0.02, 0.05, abs(r.x - 0.5))) * smoothstep(-0.1, 0.4, r.y);
  float floorb = smoothstep(-0.2, -0.7, r.y) * 0.15;
  return c + w1 * 0.9 + w2 * 0.55 - floorb;
}
void main(){
  vec2 q = (vUv - 0.5) * uExt;
  vec2 hb = uPx * 0.5;
  float d = sdBox(q, hb, uRadius);
  // outside: a soft shadow below, with light focused into a line inside it
  float ds = sdBox(q - vec2(0.0, -uShadow * 0.32), hb, uRadius);
  float sh = (1.0 - smoothstep(-uShadow * 0.5, uShadow * 0.9, ds)) * 0.085 * step(0.5, uShadow);
  float caus = exp(-pow((ds + uShadow * 0.12) / max(uShadow * 0.09, 1.0), 2.0)) * 0.16 * step(q.y, 0.0) * step(0.5, uShadow);
  vec4 outside = vec4(vec3(1.0, 0.98, 0.94) * caus, sh);

  float e = -d;
  vec2 g = vec2(sdBox(q + vec2(1.0, 0.0), hb, uRadius) - sdBox(q - vec2(1.0, 0.0), hb, uRadius),
                sdBox(q + vec2(0.0, 1.0), hb, uRadius) - sdBox(q - vec2(0.0, 1.0), hb, uRadius));
  g = normalize(g + 1e-6);
  float t = clamp(e / uBevel, 0.0, 1.0);
  float s = 1.0 - t;
  float slope = s / max(sqrt(1.0 - s * s), 0.12);
  vec3 n = normalize(vec3(g * slope, 1.0));
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 o = -n.xy * uThick * (0.35 + 1.1 * s) * uDpr / uRes;
  vec3 col;
  col.r = textureLod(uBack, uv + o * 1.00, 0.0).r;
  col.g = textureLod(uBack, uv + o * 1.07, 0.0).g;
  col.b = textureLod(uBack, uv + o * 1.15, 0.0).b;
  col = col * mix(vec3(1.0), uTint, 0.05 + 0.4 * s * s) + uMilk;
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), n);
  R.xy += uTilt;
  float F = 0.04 + 0.96 * pow(1.0 - n.z, 4.0);
  col = mix(col, env(normalize(R)), clamp(F, 0.0, 0.85));
  // the flat face catches a faint, wide reflection that slides with the hand
  float band = (q.x * 0.45 + q.y) / max(uPx.y, 1.0) - 0.25 - uTilt.x * 1.5 + uTilt.y;
  col += (1.0 - smoothstep(0.0, 0.32, abs(band))) * 0.045 * t;
  // a bright hairline on the very edge
  col += exp(-pow((e - 1.0) / 0.8, 2.0)) * 0.5;
  vec4 inside = vec4(col, 1.0);
  float a = clamp(e + 0.5, 0.0, 1.0);
  gl_FragColor = mix(outside, inside, a) * uOpacity;
}`;

const BLIT_FRAG = /* glsl */ `
uniform sampler2D uTex;
varying vec2 vUv;
void main(){ gl_FragColor = vec4(textureLod(uTex, vUv, 0.0).rgb, 1.0); }`;

type Mat = THREE.ShaderMaterial;
export type TypeItem = { mesh: THREE.Mesh<THREE.PlaneGeometry, Mat>; key: string; aspect: number };
export type ImageItem = { mesh: THREE.Mesh<THREE.PlaneGeometry, Mat>; ready: boolean };
export type GlassItem = { mesh: THREE.Mesh<THREE.PlaneGeometry, Mat>; margin: number };

const premult = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation } as const;
const mipRT = () => new THREE.WebGLRenderTarget(4, 4, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(30, 1, 10, 20000);
  readonly sky = mipRT();
  readonly back: THREE.WebGLRenderTarget;
  readonly skyScene = new THREE.Scene();
  readonly scene = new THREE.Scene();
  readonly topScene = new THREE.Scene();
  readonly medusa: Medusa;
  readonly paper: THREE.Mesh<THREE.BufferGeometry, Mat>;
  readonly types: TypeItem[] = [];
  readonly images: ImageItem[] = [];
  readonly glasses: GlassItem[] = [];
  W = 1; H = 1; dpr = 1;
  private sdf?: THREE.DataTexture;
  private atlas?: Atlas;
  readonly obs = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
  private loader = new THREE.TextureLoader();
  private texCache = new Map<string, Promise<THREE.Texture>>();

  constructor(canvas: HTMLCanvasElement, readonly lite: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    // the creature is drawn here now, so this target needs its own antialiasing
    this.back = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, samples: lite ? 2 : 4 });
    this.renderer.setClearColor(0xeceef0, 1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.paper = new THREE.Mesh(tri, new THREE.ShaderMaterial({
      vertexShader: FULL_VERT, fragmentShader: PAPER_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        uBg: { value: new THREE.Color('#eceef0') }, uNightCol: { value: new THREE.Color('#0b1026') }, uView: { value: new THREE.Vector2(1, 1) },
        uGlow: { value: new THREE.Vector4(0, 0, 100, 0) }, uBand: { value: new THREE.Vector4(-1e5, -1e5, 0, 0) }, uTime: { value: 0 }, uScroll: { value: 0 },
      },
    }));
    this.paper.frustumCulled = false;
    this.skyScene.add(this.paper);
    const blit = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: BLIT_FRAG, depthTest: false, depthWrite: false, uniforms: { uTex: { value: tex } } }));
      m.frustumCulled = false; m.renderOrder = -10; return m;
    };
    this.scene.add(blit(this.sky.texture));
    this.topScene.add(blit(this.back.texture));
    this.medusa = new Medusa(this.sky.texture, lite);
    this.scene.add(this.medusa.group);
  }

  setAtlas(a: Atlas) {
    this.atlas = a;
    const t = new THREE.DataTexture(a.data, a.width, a.height, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    this.sdf = t;
  }

  addType(key: string, seed: number) {
    const a = this.atlas!, c = a.cells[key];
    const mat = new THREE.ShaderMaterial({
      vertexShader: PLANE_VERT, fragmentShader: TYPE_FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        uPx: { value: new THREE.Vector2(1, 1) }, uSdf: { value: this.sdf },
        uCell: { value: new THREE.Vector4(c.x / a.width, c.y / a.height, c.w / a.width, c.h / a.height) },
        uInk: { value: new THREE.Color('#0f1630') }, uObs: { value: this.obs },
        uPeriod: { value: 20 }, uDuty: { value: 0.6 }, uIntro: { value: 0 }, uExit: { value: 0 }, uSeed: { value: seed }, uBold: { value: 0 }, uOpacity: { value: 1 },
      },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.frustumCulled = false; mesh.renderOrder = 30;
    this.scene.add(mesh);
    const item = { mesh, key, aspect: c.w / c.h };
    this.types.push(item);
    return item;
  }

  texture(url: string) {
    let p = this.texCache.get(url);
    if (!p) {
      p = this.loader.loadAsync(url).then((tex) => {
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = 4;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        this.renderer.initTexture(tex);
        return tex;
      });
      this.texCache.set(url, p);
    }
    return p;
  }

  addImage(url: string, seed: number, opts: { radius?: number; seg?: number } = {}) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: IMAGE_VERT, fragmentShader: IMAGE_FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        uPx: { value: new THREE.Vector2(1, 1) }, uMap: { value: null }, uAspect: { value: 1 }, uUnfurl: { value: 1 }, uTime: { value: 0 },
        uVel: { value: 0 }, uHover: { value: 0 }, uMouse: { value: new THREE.Vector2(0.5, 0.5) }, uRadius: { value: opts.radius ?? 4 },
        uOpacity: { value: 1 }, uSeed: { value: seed }, uReveal: { value: 1 }, uZoom: { value: 1 },
      },
    });
    const seg = opts.seg ?? (this.lite ? 24 : 48);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, seg, seg), mat);
    mesh.geometry.translate(0.5, 0.5, 0); // uv == position, 0..1
    mesh.frustumCulled = false; mesh.renderOrder = 31;
    mesh.visible = false;
    this.scene.add(mesh);
    const item: ImageItem = { mesh, ready: false };
    const load = this.texture(url).then((tex) => {
      mat.uniforms.uMap.value = tex;
      const im = tex.image as { width: number; height: number };
      mat.uniforms.uAspect.value = im.width / im.height;
      item.ready = true;
    });
    this.images.push(item);
    return { item, load };
  }

  addGlass(opts: { radius: number; bevel: number; thick: number; shadow?: number; milk?: number; tint?: string }) {
    const margin = Math.max(6, (opts.shadow ?? 0) * 1.6);
    const mat = new THREE.ShaderMaterial({
      vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG, transparent: true, depthTest: false, depthWrite: false, ...premult,
      uniforms: {
        uBack: { value: this.back.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2(1, 1) }, uExt: { value: new THREE.Vector2(1, 1) },
        uTilt: { value: new THREE.Vector2() }, uRadius: { value: opts.radius }, uBevel: { value: opts.bevel }, uThick: { value: opts.thick },
        uDpr: { value: 1 }, uShadow: { value: opts.shadow ?? 0 }, uOpacity: { value: 1 }, uMilk: { value: opts.milk ?? 0.012 }, uDark: { value: 0 },
        uTint: { value: new THREE.Color(opts.tint ?? '#dcebe8') },
      },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.frustumCulled = false; mesh.renderOrder = 40;
    mesh.visible = false;
    this.topScene.add(mesh);
    const item = { mesh, margin };
    this.glasses.push(item);
    if (this.W > 1) { mat.uniforms.uRes.value.set(Math.round(this.W * this.dpr), Math.round(this.H * this.dpr)); mat.uniforms.uDpr.value = this.dpr; }
    return item;
  }

  /** Put a plane over a box given in viewport CSS px. */
  place(mesh: THREE.Mesh, x: number, y: number, w: number, h: number) {
    (mesh.material as Mat).uniforms.uPx.value.set(w, h);
    mesh.position.set(x + w / 2 - this.W / 2, this.H / 2 - (y + h / 2), 0);
  }
  placeGlass(g: GlassItem, x: number, y: number, w: number, h: number) {
    const u = g.mesh.material.uniforms;
    u.uPx.value.set(w, h);
    u.uExt.value.set(w + g.margin * 2, h + g.margin * 2);
    g.mesh.position.set(x + w / 2 - this.W / 2, this.H / 2 - (y + h / 2), 0);
  }

  resize(W: number, H: number) {
    this.W = W; this.H = H;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.lite ? 1.6 : 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(W, H, false);
    const dw = Math.round(W * this.dpr), dh = Math.round(H * this.dpr);
    this.sky.setSize(dw, dh);
    this.back.setSize(dw, dh);
    this.camera.aspect = W / H;
    this.camera.position.set(0, 0, (H / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.camera.near = 10; this.camera.far = this.camera.position.z * 4;
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.paper.material.uniforms.uView.value.set(W, H);
    for (const g of this.glasses) { g.mesh.material.uniforms.uRes.value.set(dw, dh); g.mesh.material.uniforms.uDpr.value = this.dpr; }
    this.medusa.resize(dw, dh, W, H);
  }

  /** World px (y up, from the centre) to viewport px. */
  private pv = new THREE.Vector3();
  toScreen(p: THREE.Vector3, out: { x: number; y: number }) {
    this.pv.copy(p).project(this.camera);
    out.x = (this.pv.x * 0.5 + 0.5) * this.W;
    out.y = (0.5 - this.pv.y * 0.5) * this.H;
    return out;
  }

  render() {
    const r = this.renderer;
    r.setRenderTarget(this.sky);
    r.render(this.skyScene, this.camera);
    r.setRenderTarget(this.back);
    r.render(this.scene, this.camera);
    r.setRenderTarget(null);
    r.render(this.topScene, this.camera);
  }

  /** Compile and upload everything before the first frame is shown. */
  warm() {
    this.renderer.compile(this.skyScene, this.camera);
    this.renderer.compile(this.scene, this.camera);
    this.renderer.compile(this.topScene, this.camera);
  }
}
