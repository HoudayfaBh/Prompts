// Traced glass for the flacon body. The mesh gives the entry point; inside, the ray is
// sphere-traced through three regions (glass, juice, the air above the juice), refracting,
// reflecting totally where it must, absorbing colour by distance in the liquid.
import * as THREE from 'three';

export const DIM = {
  A: 3.0, B: 1.62, H: 7.4, RC: 1.12, RE: 0.55,         // outer: half width, half depth, height, plan corner, edge
  WALL: 0.46, BASE: 1.42, TOP: 0.82,                    // glass thickness: sides, base, shoulder
  FILL: 0.8,                                            // juice level, share of the cavity
  NECK_R: 0.6, NECK_TOP: 0.32,
};

const glsl = /* glsl */ `
uniform vec3 uJuice;      // absorption per cm (linear)
uniform vec3 uGlowCol;    // light scattered by the liquid
uniform float uGlow;
uniform float uMode;      // 0 light ground, 1 dark ground
uniform sampler2D uBack;  // what is behind the bottle, rendered first
uniform float uHasBack;
uniform vec2 uRes;
uniform vec3 uGround;     // ground colour when there is no backdrop
uniform float uBackDepth;
uniform float uExposure;
uniform float uDebug;
uniform mat4 uViewProj;
uniform mat4 modelMatrix;

const float A = ${DIM.A.toFixed(3)}, B = ${DIM.B.toFixed(3)}, H = ${DIM.H.toFixed(3)}, RC = ${DIM.RC.toFixed(3)}, RE = ${DIM.RE.toFixed(3)};
const float WALL = ${DIM.WALL.toFixed(3)}, BASE = ${DIM.BASE.toFixed(3)}, TOPW = ${DIM.TOP.toFixed(3)};
const float NR = ${DIM.NECK_R.toFixed(3)}, NT = ${DIM.NECK_TOP.toFixed(3)};
const float CAV0 = BASE, CAV1 = H - TOPW;
const float FILLY = CAV0 + (CAV1 - CAV0) * ${DIM.FILL.toFixed(3)};

float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float sdSlab(vec3 p, vec2 hb, float rc, float y0, float y1, float re) {
  float d2 = sdRR(p.xz, hb - re, max(rc - re, 0.001));
  float hy = (y1 - y0) * 0.5;
  vec2 w = vec2(d2, abs(p.y - (y0 + y1) * 0.5) - (hy - re));
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - re;
}
float sdNeck(vec3 p) { vec2 d = vec2(length(p.xz) - NR, abs(p.y - (H + (NT - 0.4) * 0.5)) - (NT + 0.4) * 0.5); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float sdOut(vec3 p) { return min(sdSlab(p, vec2(A, B), RC, 0., H, RE), sdNeck(p)); }
float sdCav(vec3 p) { return sdSlab(p, vec2(A - WALL, B - WALL), RC - WALL, CAV0, CAV1, 0.3); }

vec3 gradOut(vec3 p) { const vec2 k = vec2(1, -1) * 0.002; return normalize(k.xyy * sdOut(p + k.xyy) + k.yyx * sdOut(p + k.yyx) + k.yxy * sdOut(p + k.yxy) + k.xxx * sdOut(p + k.xxx)); }
vec3 gradCav(vec3 p) { const vec2 k = vec2(1, -1) * 0.002; return normalize(k.xyy * sdCav(p + k.xyy) + k.yyx * sdCav(p + k.yyx) + k.yxy * sdCav(p + k.yxy) + k.xxx * sdCav(p + k.xxx)); }

// A photographer's studio, analytically: soft boxes give the long highlights on the glass.
float soft(float x, float a, float b, float f) { return smoothstep(a - f, a + f, x) * (1. - smoothstep(b - f, b + f, x)); }
vec3 studio(vec3 d) {
  float az = atan(d.x, d.z);       // 0 towards the camera side (+z)
  float el = asin(clamp(d.y, -1., 1.));
  vec3 c;
  if (uMode < 0.5) {
    c = uGround * mix(0.86, 1.04, smoothstep(-0.6, 0.6, d.y));
    c += vec3(1.0, 0.99, 0.97) * 2.6 * soft(az, -1.55, -1.12, 0.05) * soft(el, -0.25, 0.75, 0.08);   // strip left
    c += vec3(1.0, 0.98, 0.95) * 1.6 * soft(az, 1.25, 1.55, 0.05) * soft(el, -0.15, 0.65, 0.08);     // strip right
    c += vec3(1.0) * 1.6 * smoothstep(0.82, 0.9, d.y);                                               // overhead
    c *= 1.0 - 0.18 * smoothstep(0.0, -0.7, d.y);
  } else {
    c = vec3(0.006, 0.005, 0.005);
    c += vec3(1.0, 0.97, 0.93) * 3.2 * soft(az, -1.62, -1.18, 0.04) * soft(el, -0.3, 0.8, 0.07);
    c += vec3(0.95, 0.96, 1.0) * 2.2 * soft(az, 1.3, 1.6, 0.04) * soft(el, -0.2, 0.7, 0.07);
    c += vec3(1.0) * 0.8 * smoothstep(0.9, 0.96, d.y);
    // a warm card behind the bottle, so the liquid lights up when seen through
    float back = smoothstep(2.75, 3.1, abs(az)) * soft(el, -0.25, 0.2, 0.2);
    c += vec3(1.0, 0.85, 0.68) * 0.07 * back;
  }
  return c;
}

vec3 background(vec3 pObj, vec3 dObj) {
  vec3 dw = normalize(mat3(modelMatrix) * dObj);
  vec3 env = studio(dw);
  if (uHasBack < 0.5) return env;
  vec3 pw = (modelMatrix * vec4(pObj, 1.)).xyz + dw * uBackDepth;
  vec4 c = uViewProj * vec4(pw, 1.);
  vec2 uv = c.xy / max(c.w, 1e-3) * 0.5 + 0.5;
  vec3 back = texture2D(uBack, clamp(uv, 0.001, 0.999)).rgb;
  // highlights still come from the studio; the ground comes from the page
  vec3 hi = max(env - uGround * 1.04, 0.);
  return back + hi;
}

float field(vec3 q, int region) { return region == 0 ? min(-sdOut(q), sdCav(q)) : min(-sdCav(q), region == 1 ? FILLY - q.y : q.y - FILLY); }
float fres(float c, float e) { float r0 = (1. - e) / (1. + e); r0 *= r0; return r0 + (1. - r0) * pow(1. - c, 5.); }
`;

/** What the liquid takes away from white light per cm, and the colour it glows. */
export function juiceLook(juice: THREE.Color, density: number) {
  const lin = juice.clone().convertSRGBToLinear();
  const absorb = new THREE.Vector3(-Math.log(Math.max(lin.r, 0.02)), -Math.log(Math.max(lin.g, 0.02)), -Math.log(Math.max(lin.b, 0.02))).multiplyScalar(density);
  return { absorb, glow: new THREE.Vector3(lin.r, lin.g, lin.b) };
}

export function glassMaterial(juice: THREE.Color, density: number, glow: number, lite = false) {
  const { absorb, glow: lin } = juiceLook(juice, density);
  return new THREE.ShaderMaterial({
    uniforms: {
      uJuice: { value: absorb },
      uGlowCol: { value: lin },
      uGlow: { value: glow },
      uMode: { value: 0 },
      uBack: { value: null },
      uHasBack: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uGround: { value: new THREE.Color('#ece7df').convertSRGBToLinear() },
      uBackDepth: { value: 6 },
      uExposure: { value: 1 },
      uDebug: { value: 0 },
      uViewProj: { value: new THREE.Matrix4() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vObj; varying vec3 vCam;
      void main() {
        vObj = position;
        vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    defines: { EVENTS: lite ? 6 : 9, STEPS: lite ? 48 : 80 },
    fragmentShader: /* glsl */ `
      ${glsl}
      varying vec3 vObj; varying vec3 vCam;
      void main() {
        vec3 v = normalize(vObj - vCam);
        // settle the entry point on the exact surface
        vec3 p = vObj;
        for (int i = 0; i < 6; i++) { float s = sdOut(p); p += v * s; }
        vec3 n = gradOut(p);
        if (dot(n, v) > 0.) n = -n;
        float F = fres(clamp(-dot(v, n), 0., 1.), 1.5);
        vec3 refl = studio(normalize(mat3(modelMatrix) * reflect(v, n))) * F;
        // a calm estimate for where the traced path turns chaotic (corners, grazing rims)
        float rim = 1. - clamp(-dot(v, n), 0., 1.);
        vec3 calm = background(p, v) * mix(0.9, 0.55, rim) + refl;
        vec3 col = refl;
        vec3 thr = vec3(1. - F);
        vec3 d = refract(v, n, 1. / 1.5);
        int region = 0;                 // 0 glass, 1 juice, 2 air above the juice
        vec3 dbg = vec3(0.);
        float ior = 1.5;
        for (int ev = 0; ev < EVENTS; ev++) {
          p += d * 0.004;
          // march with a floor on the step so grazing rays cannot stall; if a step
          // crosses the interface, find it again by bisection
          float t = 0., prev = 0., s = 1.;
          for (int i = 0; i < STEPS; i++) {
            s = field(p + d * t, region);
            if (s < 0.0006) break;
            prev = t;
            t += max(s, 0.005 + t * 0.002);
          }
          if (s < 0.) {
            float a = prev, b = t;
            for (int k = 0; k < 6; k++) { float m = 0.5 * (a + b); if (field(p + d * m, region) < 0.) b = m; else a = m; }
            t = 0.5 * (a + b);
          }
          vec3 q = p + d * t;
          // colour picked up on the way
          if (region == 1) {
            vec3 tr = exp(-uJuice * t);
            col += thr * uGlowCol * uGlow * (uMode > 0.5 ? 4.2 : 1.) * (1. - exp(-t * 0.9));
            thr *= tr;
          } else if (region == 0) {
            thr *= exp(-vec3(0.012, 0.004, 0.008) * t);
          }
          p = q;
          // which interface did we reach?
          float so = -sdOut(q), sc = abs(sdCav(q)), sl = abs(q.y - FILLY);
          vec3 nn; float n2; int next;
          if (region == 0 && so <= sc) {
            // leaving the bottle
            nn = gradOut(q);
            vec3 o = refract(d, -nn, 1.5);
            float c = clamp(dot(d, nn), 0., 1.);
            if (dot(o, o) < 1e-4) { d = reflect(d, -nn); continue; }
            float Fo = fres(c, 1.5);
            col += thr * (1. - Fo) * background(q, o);
            thr *= Fo;
            d = reflect(d, -nn);
            continue;
          }
          if (region == 0) { nn = -gradCav(q); next = q.y < FILLY ? 1 : 2; }
          else if (sl < sc && region != 0) { nn = vec3(0., region == 1 ? 1. : -1., 0.); next = region == 1 ? 2 : 1; }
          else { nn = gradCav(q); next = 0; }
          // nn points out of the current region
          n2 = next == 0 ? 1.5 : next == 1 ? 1.36 : 1.22;
          vec3 o = refract(d, -nn, ior / n2);
          float c = clamp(dot(d, nn), 0., 1.);
          float Fi = fres(c, n2 / ior);
          if (dot(o, o) < 1e-4) { d = reflect(d, -nn); continue; }
          col += thr * Fi * studio(normalize(mat3(modelMatrix) * reflect(d, -nn))) * 0.5;
          thr *= 1. - Fi;
          d = o; region = next; ior = n2;
          if (region == 1) dbg.r = 1.; if (region == 2) dbg.g = 1.;
        }
        col += thr * background(p, d) * 0.6;
        // neighbouring pixels that disagree wildly are glitter, not glass: settle them
        float lum = dot(col, vec3(0.3, 0.59, 0.11));
        float jump = fwidth(lum) + 0.5 * length(fwidth(col));
        col = mix(col, calm, smoothstep(0.07, 0.32, jump) * 0.92);
        col *= uExposure;
        // soft shoulder for highlights only, so the page seen through the glass keeps its exact colour
        col = mix(col, 0.82 + 0.18 * (1. - exp(-(col - 0.82) / 0.18)), step(0.82, col));
        gl_FragColor = vec4(col, 1.);
        if (uDebug > 0.5) gl_FragColor = vec4(dbg, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------- matching meshes
/** Outer body as an indexed grid that follows the same distance field. */
export function bodyGeometry(K = 14) {
  const { A, B, H, RC, RE } = DIM;
  const rows: [number, number, number, number][] = []; // halfX, halfZ, cornerR, y
  const capRows = 5, edgeRows = 9, sideRows = 6;
  for (let i = 0; i <= capRows; i++) { const s = i / capRows; rows.push([s * (A - RE), s * (B - RE), s * (RC - RE), 0]); }
  for (let i = 1; i <= edgeRows; i++) { const f = (i / edgeRows) * Math.PI / 2, d = RE - RE * Math.sin(f); rows.push([A - d, B - d, RC - d, RE - RE * Math.cos(f)]); }
  for (let i = 1; i < sideRows; i++) rows.push([A, B, RC, RE + (H - 2 * RE) * (i / sideRows)]);
  for (let i = 0; i <= edgeRows; i++) { const f = (i / edgeRows) * Math.PI / 2, d = RE - RE * Math.cos(f); rows.push([A - d, B - d, RC - d, H - RE + RE * Math.sin(f)]); }
  for (let i = capRows - 1; i >= 0; i--) { const s = i / capRows; rows.push([s * (A - RE), s * (B - RE), s * (RC - RE), H]); }
  const ring = 4 * (K + 1);
  const pos: number[] = [], idx: number[] = [];
  const sx = [1, -1, -1, 1], sz = [1, 1, -1, -1];
  for (const [hx, hz, r, y] of rows) for (let q = 0; q < 4; q++) for (let k = 0; k <= K; k++) {
    const t = (q + k / K) * Math.PI / 2;
    pos.push(sx[q] * (hx - r) + r * Math.cos(t), y, sz[q] * (hz - r) + r * Math.sin(t));
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < ring; i++) {
    const a0 = j * ring + i, a1 = j * ring + ((i + 1) % ring), b0 = a0 + ring, b1 = a1 + ring;
    idx.push(a0, b0, a1, a1, b0, b1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // pad very slightly outward so the rasterised shell always encloses the field
  const p = g.attributes.position as THREE.BufferAttribute, nrm = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + nrm.getX(i) * 0.01, p.getY(i) + nrm.getY(i) * 0.01, p.getZ(i) + nrm.getZ(i) * 0.01);
  return g;
}

export function neckGeometry() {
  const g = new THREE.CylinderGeometry(DIM.NECK_R + 0.01, DIM.NECK_R + 0.01, DIM.NECK_TOP + 0.4, 64, 1, true);
  g.translate(0, DIM.H + (DIM.NECK_TOP - 0.4) / 2, 0);
  return g;
}
