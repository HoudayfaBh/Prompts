// The logbook: what the society has seen through the faceplate, deeper than daylight goes.
// Each sighting is a specimen plate (GPT Image, ivory on black) on a subdivided plane that
// moves a little in the vertex shader, sits in the dark until the lamp finds it, and answers
// the lamp in its own way.
import * as THREE from 'three';

export type Sighting = {
  key: string; depth: number;
  w: number;            // width as a share of the porthole's diameter
  x: number;            // centre offset, in porthole radii
  aspect: number;       // image width / height
  // motion: travelling wave along `dir`, growing away from `anchor` (uv)
  anchor: [number, number]; dir: [number, number]; amp: number; freq: number; speed: number;
  glow?: [number, number];   // a light of its own (uv)
  react: 'lure' | 'cloak' | 'flap' | 'swing' | 'flick';
};

export const SIGHTINGS: Sighting[] = [
  { key: 'angler', depth: 1450, w: 0.66, x: 0.06, aspect: 2048 / 1360, anchor: [0.62, 0.5], dir: [1, 0], amp: 0.035, freq: 8, speed: 2.4, glow: [0.06, 0.741], react: 'lure' },
  { key: 'squid', depth: 2100, w: 0.68, x: -0.04, aspect: 1, anchor: [0.5, 0.6], dir: [0, -1], amp: 0.03, freq: 6, speed: 1.5, react: 'cloak' },
  { key: 'dumbo', depth: 3300, w: 0.6, x: 0.08, aspect: 1, anchor: [0.5, 0.6], dir: [0, -1], amp: 0.028, freq: 6, speed: 2.4, react: 'flap' },
  { key: 'bell', depth: 4700, w: 0.5, x: -0.04, aspect: 1, anchor: [0.5, 0.95], dir: [0, -1], amp: 0, freq: 1, speed: 1, react: 'swing' },
  { key: 'snail', depth: 8336, w: 0.78, x: -0.02, aspect: 1.5, anchor: [0.8, 0.5], dir: [-1, 0], amp: 0.045, freq: 7, speed: 3, react: 'flick' },
];

const vert = /* glsl */ `
uniform float uTime; uniform vec2 uAnchor; uniform vec2 uDir; uniform float uAmp; uniform float uFreq; uniform float uSpeed;
uniform float uReact; uniform float uKind; uniform vec2 uSize;
varying vec2 vUv; varying vec2 vPx;
void main(){
  vec2 uv = uv;
  vec3 p = position;
  float along = dot(uv - uAnchor, uDir);
  float reach = max(0., along);
  float sp = uSpeed * (1. + uReact * (uKind == 2. ? 1.8 : uKind == 4. ? 1.2 : .3));
  float a = uAmp * (1. + uReact * (uKind == 4. ? 1.5 : .4));
  vec2 side = vec2(-uDir.y, uDir.x);
  float wave = sin(along * uFreq - uTime * sp) * a * pow(reach * 2., 1.5);
  p.xy += side * wave * uSize;
  // the squid draws its cloak up and in when the light finds it
  if (uKind == 1.) { float k = uReact * smoothstep(.3, 1., uv.y < uAnchor.y ? (uAnchor.y - uv.y) * 2. : 0.); p.x = mix(p.x, p.x * .55, k); p.y += k * .08 * uSize.y; }
  if (uKind == 2.) { float ear = smoothstep(.62, .9, uv.y) * smoothstep(.12, .3, abs(uv.x - .5)); p.y += ear * sin(uTime * (3. + uReact * 5.)) * (.012 + uReact * .03) * uSize.y; }
  vUv = uv;
  vec4 w = modelMatrix * vec4(p, 1.);
  vPx = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
precision highp float;
uniform sampler2D uMap; uniform vec2 uLamp; uniform float uLampR; uniform float uLampAmt; uniform float uTime;
uniform vec2 uGlow; uniform float uHasGlow; uniform float uReact; uniform float uFade;
varying vec2 vUv; varying vec2 vPx;
void main(){
  vec3 c = texture2D(uMap, vUv).rgb;
  float l = dot(c, vec3(.3, .55, .15));
  float a = smoothstep(.025, .16, l);
  float d = length(vPx - uLamp) / uLampR;
  float light = .035 + 1.7 * exp(-d * d * 1.3) * uLampAmt;
  vec3 cc = pow(c, vec3(1.7)) * 1.5;
  vec3 col = cc * vec3(.95, 1., .92) * light;
  if (uHasGlow > .5) {
    float g = length((vUv - uGlow) * vec2(1.5, 1.));
    float pulse = .75 + .25 * sin(uTime * 2.3) + uReact * .8;
    vec3 gc = vec3(1.25, 1.2, .95) * (exp(-g * g * 1400.) * 2.4 + exp(-g * g * 90.) * .35) * pulse;
    col += gc; a = max(a, clamp(dot(gc, vec3(.33)), 0., 1.));
  }
  col *= uFade; a *= uFade;
  gl_FragColor = vec4(col * a, a);
}`;

export class Logbook {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
  items: { s: Sighting; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; react: number; swing: number; swingV: number; at: number }[] = [];
  lamp = new THREE.Vector2();

  constructor() {
    for (const s of SIGHTINGS) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert, fragmentShader: frag,
        uniforms: {
          uMap: { value: null }, uTime: { value: 0 }, uAnchor: { value: new THREE.Vector2(...s.anchor) }, uDir: { value: new THREE.Vector2(...s.dir) },
          uAmp: { value: s.amp }, uFreq: { value: s.freq }, uSpeed: { value: s.speed }, uReact: { value: 0 },
          uKind: { value: ['lure', 'cloak', 'flap', 'swing', 'flick'].indexOf(s.react) }, uSize: { value: new THREE.Vector2(1, 1) },
          uLamp: { value: this.lamp }, uLampR: { value: 200 }, uLampAmt: { value: 0 },
          uGlow: { value: new THREE.Vector2(...(s.glow ?? [0, 0])) }, uHasGlow: { value: s.glow ? 1 : 0 }, uFade: { value: 0 },
        },
        transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 48, 48), mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.items.push({ s, mesh, mat, react: 0, swing: 0, swingV: 0, at: 0 });
    }
  }

  load(base: string) {
    const L = new THREE.TextureLoader();
    return Promise.all(this.items.map((it) => new Promise<void>((ok) => {
      L.load(`${base}below/log/${it.s.key}.webp`, (t) => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; it.mat.uniforms.uMap.value = t; ok(); }, undefined, () => ok());
    })));
  }

  resize(w: number, h: number) {
    this.camera.left = 0; this.camera.right = w; this.camera.top = h; this.camera.bottom = 0;
    this.camera.updateProjectionMatrix();
  }

  /** Lay the sightings out for this scroll position. y is css px from the top; returns their centres. */
  update(dt: number, t: number, port: { x: number; y: number; r: number }, H: number, at: (i: number) => number, lampPx: THREE.Vector2, lampAmt: number, fade: number, tap: number) {
    this.lamp.set(lampPx.x, H - lampPx.y);
    const centres: { x: number; y: number; w: number; h: number }[] = [];
    this.items.forEach((it, i) => {
      const s = it.s;
      const w = s.w * port.r * 2, hh = w / s.aspect;
      const off = at(i);                           // screens past this sighting's moment
      const cx = port.x + s.x * port.r + Math.sin(t * 0.21 + i * 2) * port.r * 0.03;
      const cy = port.y - off * H + Math.sin(t * 0.33 + i) * port.r * 0.025;
      const near = Math.hypot(lampPx.x - cx, lampPx.y - cy) < Math.max(w, hh) * 0.42 ? lampAmt : 0;
      it.react += (near - it.react) * (1 - Math.exp(-dt * (near > it.react ? 3 : 1.2)));
      // the bell swings when the lamp (or a tap) reaches it
      if (s.react === 'swing') {
        it.swingV += (-it.swing * 6 - it.swingV * 0.6) * dt + (it.react > 0.5 && it.at < 0.5 ? 1.2 : 0) + tap * (Math.abs(off) < 0.4 ? 1 : 0);
        it.swing += it.swingV * dt;
      }
      it.at = it.react;
      const m = it.mesh;
      const rot = (s.react === 'swing' ? it.swing * 0.16 - 0.1 : 0) + Math.sin(t * 0.27 + i * 3) * 0.03;
      // turn about the top centre (the bell's crown), which reads right for everything else too
      const py = hh * 0.45;
      m.position.set(cx - Math.sin(rot) * py, H - cy + py - Math.cos(rot) * py, 0);
      m.scale.set(w, hh, 1);
      m.rotation.z = rot;
      const u = it.mat.uniforms;
      u.uTime.value = t + i * 10; u.uReact.value = it.react; u.uSize.value.set(1, 1);
      u.uLampR.value = port.r * 0.55; u.uLampAmt.value = lampAmt;
      u.uFade.value = fade * (Math.abs(off) < 1.6 ? 1 : 0);
      m.visible = Math.abs(off) < 1.6;
      centres.push({ x: cx, y: cy, w, h: hh });
    });
    return centres;
  }
}
