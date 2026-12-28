// The hero: the page is a sheet of paper lying over a photograph. One corner is peeled back into a roll;
// the cursor lifts it further, and scrolling rolls the whole sheet up and off the top of the screen.
// The figure in the photograph reaches out over the paper (a cut-out layer in the DOM, above the type);
// here the paper only receives its shadow.
// Then the photograph shrinks onto the front of the book. Shares the book's scene and camera (1 unit = 1 CSS px).
import * as THREE from 'three';

const SHEET_VERT = /* glsl */ `
uniform vec2 uSize, uN;
uniform float uC, uR, uThick;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vWorld;
varying vec2 vFlat;
varying float vD;
// paper beyond the fold winds onto a roll that sits on the sheet, coiling towards the viewer
vec3 P(vec2 uv) {
  vec2 p = (uv - 0.5) * uSize;
  float d = dot(p, uN) - uC;
  if (d <= 0.0) return vec3(p, 0.0);
  vec2 t = vec2(-uN.y, uN.x);
  float phi = d / uR;
  float R = max(uR - uThick * phi / 6.2831853, 1.5);
  float along = uC + R * sin(phi);
  float z = uR - R * cos(phi);
  return vec3(t * dot(p, t) + uN * along, z);
}
void main() {
  vUv = uv;
  vFlat = (uv - 0.5) * uSize;
  vD = dot(vFlat, uN) - uC;
  vec3 p = P(uv);
  vec2 e = vec2(1.0) / uSize;
  vec3 du = P(uv + vec2(e.x, 0.0)) - P(uv - vec2(e.x, 0.0));
  vec3 dv = P(uv + vec2(0.0, e.y)) - P(uv - vec2(0.0, e.y));
  vN = normalize(normalMatrix * normalize(cross(du, dv)));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SHEET_FRAG = /* glsl */ `
uniform vec3 uFront, uBack, uL;
uniform sampler2D uGrain, uFig;
uniform vec2 uSize;
uniform vec4 uFigBox;   // the figure's rectangle on the sheet: x, y (bottom left), w, h
uniform float uFigOn, uFigK;   // strength; how far past the fold the figure is let out
varying vec2 vUv;
varying vec3 vN;
varying vec3 vWorld;
varying vec2 vFlat;
varying float vD;
float figA(vec2 off, float blur) {
  vec2 q = (vFlat - off - uFigBox.xy) / uFigBox.zw;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
  vec2 e = min(q, 1.0 - q) * uFigBox.zw;     // fade the last pixels so the box itself never shows
  return texture(uFig, q, blur).a * smoothstep(0.0, 24.0, min(e.x, e.y));
}
void main() {
  bool front = gl_FrontFacing;
  vec3 n = normalize(vN);
  if (!front) n = -n;
  vec3 L = normalize(uL);
  vec3 V = normalize(cameraPosition - vWorld);
  // lit so that the flat sheet is exactly the page colour
  float d = max(dot(n, L), 0.0) - L.z;
  float g = texture2D(uGrain, vUv * uSize / 512.0).r - 0.5;
  vec3 base = front ? uFront : uBack;
  vec3 col = base * (1.0 + 0.55 * d) * (1.0 + g * 0.05);
  vec3 h = normalize(L + V);
  col += vec3(1.0, 0.97, 0.9) * pow(max(dot(n, h), 0.0), 40.0) * 0.06 * (1.0 - n.z);
  // the underside of the roll catches less light near its contact line
  col *= 1.0 - 0.25 * smoothstep(0.35, 1.0, -n.z * (front ? 0.0 : 1.0));
  // the figure's shadow on the flat paper: a close soft one and a wide faint one, cast down and to the right
  if (front && vD <= 0.0 && uFigOn > 0.0) {
    float sh = 0.16 * figA(vec2(9.0, -11.0), 2.0) + 0.2 * figA(vec2(34.0, -40.0), 4.6);
    sh *= smoothstep(-uFigK - 70.0, -uFigK, vD);
    col *= 1.0 - sh * uFigOn * vec3(1.0, 0.94, 1.08);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const PHOTO_VERT = /* glsl */ `
uniform vec3 uC00, uC10, uC01, uC11;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec3 p = mix(mix(uC00, uC10, uv.x), mix(uC01, uC11, uv.x), uv.y);
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const PHOTO_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec4 uRect;     // uv min.xy, max.xy
uniform vec2 uN;
uniform float uC, uR, uShadow, uAlpha;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec3 col = texture2D(uMap, mix(uRect.xy, uRect.zw, vUv)).rgb;
  // the roll's soft shadow on the picture, just past the fold
  float s = dot(vWorld.xy, uN) - uC;
  float sh = uShadow * (0.42 * exp(-max(s - uR * 0.6, 0.0) / (uR * 1.5)) * smoothstep(-uR * 0.2, uR * 0.9, s));
  col *= 1.0 - sh;
  gl_FragColor = vec4(col, uAlpha);
  #include <colorspace_fragment>
}`;

export class HeroSheet {
  sheet: THREE.Mesh;
  photo: THREE.Mesh;
  sm: THREE.ShaderMaterial;
  pm: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, opts: { front: string; back: string; light: THREE.Vector3 }) {
    // paper tooth, tiled
    const gc = document.createElement('canvas');
    gc.width = gc.height = 256;
    const g = gc.getContext('2d')!;
    const im = g.createImageData(256, 256);
    let s = 7;
    for (let i = 0; i < im.data.length; i += 4) {
      s = (s * 16807) % 2147483647;
      const v = 110 + ((s / 2147483647) * 36) | 0;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const grain = new THREE.CanvasTexture(gc);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    const col = (c: string) => new THREE.Color(c);
    this.sm = new THREE.ShaderMaterial({
      vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, side: THREE.DoubleSide,
      uniforms: {
        uSize: { value: new THREE.Vector2(1, 1) }, uN: { value: new THREE.Vector2(0.6, -0.8) },
        uC: { value: 1e4 }, uR: { value: 34 }, uThick: { value: 1.4 },
        uFront: { value: col(opts.front) }, uBack: { value: col(opts.back) }, uL: { value: opts.light }, uGrain: { value: grain },
        uFig: { value: null }, uFigBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uFigOn: { value: 0 }, uFigK: { value: 1e4 },
      },
    });
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 180, 112), this.sm);
    this.sheet.frustumCulled = false;
    this.pm = new THREE.ShaderMaterial({
      vertexShader: PHOTO_VERT, fragmentShader: PHOTO_FRAG, transparent: true, depthWrite: false,
      uniforms: {
        uMap: { value: null }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
        uC00: { value: new THREE.Vector3() }, uC10: { value: new THREE.Vector3() }, uC01: { value: new THREE.Vector3() }, uC11: { value: new THREE.Vector3() },
        uN: { value: new THREE.Vector2(0.6, -0.8) }, uC: { value: 1e4 }, uR: { value: 34 }, uShadow: { value: 1 }, uAlpha: { value: 1 },
      },
    });
    this.photo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), this.pm);
    this.photo.frustumCulled = false;
    scene.add(this.photo, this.sheet);
  }

  setPhoto(t: THREE.Texture) { this.pm.uniforms.uMap.value = t; }

  /** the cut-out figure (alpha only is used) and where it lies on the sheet, in sheet units, y up */
  setFig(t: THREE.Texture) { this.sm.uniforms.uFig.value = t; }
  figure(x: number, y: number, w: number, h: number, on: number, k: number) {
    const u = this.sm.uniforms;
    u.uFigBox.value.set(x, y, w, h);
    u.uFigOn.value = u.uFig.value ? on : 0;
    u.uFigK.value = k;
  }

  /** fold: unit normal towards the free side, offset along it, roll radius */
  fold(n: THREE.Vector2, c: number, R: number) {
    const u = this.sm.uniforms;
    u.uN.value.copy(n); u.uC.value = c; u.uR.value = R;
    const p = this.pm.uniforms;
    p.uN.value.copy(n); p.uC.value = c; p.uR.value = R;
  }

  size(w: number, h: number) { this.sm.uniforms.uSize.value.set(w, h); }
}
