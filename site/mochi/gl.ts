// Shaders for MOCHI. Everything is drawn in CSS pixels with a top-left origin: each material
// turns its own pixel rectangle into clip space, so there is no camera to keep in step.
import * as THREE from 'three';

export const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

const CLIP = /* glsl */ `
uniform vec2 uRes;
vec4 clip(vec2 p) { return vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.); }
`;

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;

// ------------------------------------------------------------------ sprite with press + squash
// A photographed cut-out on a grid. A fingertip dent (uPress, uDent) and a squash about the base
// (uSquash.x widens, uSquash.y flattens) move the vertices, so the photo itself gives way.
// uRegion limits the give to an ellipse (the dough in the mortar). uRot turns it about uPivot.
export const spriteMat = (tex: THREE.Texture) => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: {
    uRes: { value: new THREE.Vector2(1, 1) }, uTex: { value: tex },
    uRect: { value: new THREE.Vector4(0, 0, 100, 100) }, uRot: { value: 0 }, uPivot: { value: new THREE.Vector2(.5, .5) },
    uPress: { value: new THREE.Vector2(.5, .4) }, uDent: { value: 0 }, uRadius: { value: .28 },
    uSquash: { value: new THREE.Vector2(0, 0) }, uBase: { value: .97 }, uRegion: { value: new THREE.Vector4(.5, .5, 9, 9) },
    uOpacity: { value: 1 }, uShade: { value: 1 },
  },
  vertexShader: CLIP + /* glsl */ `
    uniform vec4 uRect; uniform float uRot; uniform vec2 uPivot;
    uniform vec2 uPress; uniform float uDent, uRadius; uniform vec2 uSquash; uniform float uBase; uniform vec4 uRegion;
    varying vec2 vUv; varying float vDent;
    void main() {
      vec2 t = vec2(uv.x, 1. - uv.y);
      float w = 1. - smoothstep(.75, 1., length((t - uRegion.xy) / uRegion.zw));
      float h = uBase - t.y;
      vec2 q = t;
      // squash: flatter, and the middle and base bulge out as the dough spreads
      float bulge = .55 + .45 * sin(clamp(1. - h / max(uBase, .01), 0., 1.) * 3.14159 * .5 + .4);
      q.y = uBase - h * (1. - uSquash.y * w);
      q.x = uRegion.x + (t.x - uRegion.x) * (1. + uSquash.x * w * bulge);
      // the dent: pushed in and down around the fingertip, the dough around it pushed out
      vec2 dp = (t - uPress) / uRadius;
      float d = uDent * exp(-dot(dp, dp) * 1.6) * w;
      q.y += d * .045;
      q += (t - uPress) * d * .16;
      vDent = d;
      vUv = t;
      vec2 p = q * uRect.zw;
      vec2 pv = uPivot * uRect.zw;
      float c = cos(uRot), s = sin(uRot);
      p = pv + mat2(c, s, -s, c) * (p - pv);
      gl_Position = clip(uRect.xy + p);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; uniform float uOpacity, uShade;
    varying vec2 vUv; varying float vDent;
    void main() {
      vec4 c = texture2D(uTex, vUv);
      c.rgb *= (1. - .2 * vDent) * uShade;
      gl_FragColor = vec4(c.rgb, c.a * uOpacity);
    }`,
});

// ------------------------------------------------------------------ pulled apart
// The left part slides left, the right part slides right, and the band between them (the strands
// of the open mochi, or one slice of a letter's stem) stretches across the gap, thinning toward its
// middle and sagging a little. The word and the mochi use the same mapping, so they tear alike.
export const pullMat = (tex: THREE.Texture) => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: {
    uRes: { value: new THREE.Vector2(1, 1) }, uTex: { value: tex },
    uRect: { value: new THREE.Vector4(0, 0, 100, 100) }, // rect of the whole quad, gap included
    uBand: { value: new THREE.Vector2(.42, .54) }, uGap: { value: 0 }, uVc: { value: .6 },
    uPinch: { value: 0 }, uSag: { value: 0 }, uErode: { value: 0 }, uOpacity: { value: 1 }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) },
  },
  vertexShader: CLIP + /* glsl */ `
    uniform vec4 uRect; varying vec2 vUv;
    void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = clip(uRect.xy + vUv * uRect.zw); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex; uniform vec2 uBand; uniform float uGap, uVc, uPinch, uSag, uErode, uOpacity; uniform vec4 uTint;
    varying vec2 vUv;
    void main() {
      float x = vUv.x * (1. + uGap);
      float L = uBand.x, R = uBand.y, u, t = -1.;
      if (x < L) u = x;
      else if (x > R + uGap) u = x - uGap;
      else { t = (x - L) / (R - L + uGap); u = L + t * (R - L); }
      float v = vUv.y, k = 0.;
      if (t >= 0.) { k = sin(3.14159 * t); v = uVc + (v - uVc) * (1. + uPinch * k) - uSag * k; }
      // mip level from the smooth coordinate: the jumps at the tear would otherwise pick a blurry level
      vec2 g = vec2(vUv.x * (1. + uGap), vUv.y);
      vec4 c = (v < 0. || v > 1.) ? vec4(0.) : textureGrad(uTex, vec2(u, v), dFdx(g), dFdy(g));
      if (t >= 0.) c.a = smoothstep(uErode * k, 1., c.a);
      c.rgb = mix(c.rgb, uTint.rgb, uTint.a);
      gl_FragColor = vec4(c.rgb, c.a * uOpacity);
    }`,
});

// ------------------------------------------------------------------ soft shadow
export const shadowMat = () => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uRect: { value: new THREE.Vector4() }, uAlpha: { value: .35 }, uCol: { value: new THREE.Vector3() } },
  vertexShader: CLIP + `uniform vec4 uRect; varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = clip(uRect.xy + uv * uRect.zw); }`,
  fragmentShader: `uniform float uAlpha; uniform vec3 uCol; varying vec2 vUv;
    void main(){ float r = length(vUv); float a = exp(-r * r * 3.2) * (1. - smoothstep(.85, 1., r)); gl_FragColor = vec4(uCol, a * uAlpha); }`,
});

// ------------------------------------------------------------------ flat page ground
export const groundMat = () => new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uCol: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector4(.5, .5, 0, 0) }, uGlowCol: { value: new THREE.Vector3(1, 1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1. - uv.y); gl_Position = vec4(position.xy * 2., 0., 1.); }`,
  fragmentShader: NOISE + /* glsl */ `
    uniform vec2 uRes; uniform vec3 uCol, uGlowCol; uniform vec4 uGlow; varying vec2 vUv;
    void main() {
      vec2 p = vUv * uRes;
      vec3 c = uCol;
      // a broad soft light from the upper left, and an optional warm pool (uGlow: centre, radius, strength)
      c *= .94 + .1 * (1. - vUv.y * .7 - vUv.x * .3);
      float g = exp(-pow(length((vUv - uGlow.xy) * vec2(uRes.x / uRes.y, 1.)) / max(uGlow.z, .001), 2.));
      c = mix(c, uGlowCol, g * uGlow.w);
      c += (hash(floor(p)) - .5) * .035;
      gl_FragColor = vec4(c, 1.);
    }`,
});

// ------------------------------------------------------------------ the powdered board
// Ultramarine lacquer under a sifted layer of potato starch. The sifting never changes, so it is
// baked once per size (powderBakeMat -> uDens: R density, G grain). uTrail holds the cursor's
// fading wipes; uWords the wordmark (R) and the names (G, shown only while uReveal is up).
export const powderBakeMat = () => new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uQuiet: { value: Array.from({ length: 3 }, () => new THREE.Vector4(-999, -999, 1, 1)) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1. - uv.y); gl_Position = vec4(position.xy * 2., 0., 1.); }`,
  fragmentShader: NOISE + /* glsl */ `
    uniform vec2 uRes; uniform vec4 uQuiet[3]; varying vec2 vUv;
    void main() {
      vec2 p = vUv * uRes;
      // sifted unevenly: a soft veil with broad drifts, a finer mottle, and loose grains where it is thin
      float drift = fbm(p / 520. + 3.1);
      float mott = fbm(p / 70. + 9.7);
      float fine = fbm(p / 9. + 1.3);
      float grain = hash(floor(p));
      float dens = .12 + .78 * smoothstep(.32, .78, drift) + .22 * (mott - .5) + .1 * (fine - .5);
      for (int i = 0; i < 3; i++) { vec2 d = (p - uQuiet[i].xy) / max(uQuiet[i].zw, vec2(1.)); dens *= 1. - .82 * exp(-dot(d, d)); }
      dens = clamp(dens, 0., 1.);
      dens *= .9 + .1 * grain;
      float fleck = hash(floor(p / 2.) + 7.);
      dens += step(.992, fleck) * (1. - dens) * .22 * smoothstep(.0, .5, mott);
      gl_FragColor = vec4(clamp(dens, 0., 1.), grain, 0., 1.);
    }`,
});

export const boardMat = (mask: THREE.Texture, words: THREE.Texture, dens: THREE.Texture) => new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: {
    uRes: { value: new THREE.Vector2(1, 1) }, uTrail: { value: mask }, uWords: { value: words }, uDens: { value: dens },
    uBoard: { value: new THREE.Vector3() }, uPowder: { value: new THREE.Vector3() },
    uShadow: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
    uName: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uReveal: { value: [0, 0, 0, 0, 0] },
    uIntro: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1. - uv.y); gl_Position = vec4(position.xy * 2., 0., 1.); }`,
  fragmentShader: NOISE + /* glsl */ `
    uniform vec2 uRes; uniform sampler2D uTrail, uWords, uDens; uniform vec3 uBoard, uPowder;
    uniform vec4 uShadow[5]; uniform vec4 uName[5]; uniform float uReveal[5]; uniform float uIntro;
    varying vec2 vUv;
    float shown;
    float cleared(vec2 uv) { vec2 w = texture2D(uWords, uv).rg; return clamp(max(texture2D(uTrail, uv).r, max(w.r * uIntro, w.g * shown)), 0., 1.); }
    void main() {
      vec2 uv = vUv, p = uv * uRes;
      // names are wiped on from the left while revealed
      shown = 0.;
      for (int i = 0; i < 5; i++) {
        vec4 r = uName[i];
        if (p.x > r.x - 20. && p.x < r.x + r.z + 20. && p.y > r.y - 20. && p.y < r.y + r.w + 20.)
          shown = max(shown, 1. - smoothstep(-.04, .04, (p.x - r.x) / r.z - uReveal[i] * 1.08));
      }
      vec2 dg = texture2D(uDens, vec2(uv.x, 1. - uv.y)).rg;
      float dens = dg.r, grain = dg.g;
      vec2 sx = vec2(2. / uRes.x, 0.), sy = vec2(0., 2. / uRes.y);
      float c = cleared(uv);
      float gx = cleared(uv + sx) - cleared(uv - sx);
      float gy = cleared(uv + sy) - cleared(uv - sy);
      // powder pushed aside piles up along the edge of every wipe, lit from the upper left
      float rim = smoothstep(.04, .35, c) * (1. - smoothstep(.35, .9, c));
      float h = dens * (1. - c) + rim * .9;
      float lit = 1. + (gx + gy) * .55;
      float cover = clamp(h, 0., 1.);
      cover = mix(cover * .08, cover, 1. - c * .92);
      vec3 board = uBoard * (.88 + .22 * (1. - uv.y * .6 - uv.x * .25));
      board += .05 * pow(max(0., 1. - length((uv - vec2(.28, .12)) * vec2(1.3, 2.4))), 3.);
      vec3 powder = uPowder * (.94 + .06 * grain) * lit;
      vec3 col = mix(board, powder, cover * .9);
      // the mochi's soft contact shadows
      float sh = 0.;
      for (int i = 0; i < 5; i++) {
        vec4 e = uShadow[i]; vec2 d = (p - e.xy) / e.zw;
        sh += exp(-dot(d, d) * 2.4) * .45;
      }
      col *= 1. - clamp(sh, 0., .6);
      col += (grain - .5) * .02;
      gl_FragColor = vec4(col, 1.);
    }`,
});

// ------------------------------------------------------------------ trail painting
export const trailMat = (prev: THREE.Texture) => new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { uPrev: { value: prev }, uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uR: { value: .02 }, uAspect: { value: 1 }, uDecay: { value: .996 }, uOn: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uPrev; uniform vec2 uA, uB; uniform float uR, uAspect, uDecay, uOn; varying vec2 vUv;
    void main() {
      float v = texture2D(uPrev, vUv).r * uDecay;
      vec2 p = vUv * vec2(uAspect, 1.), a = uA * vec2(uAspect, 1.), b = uB * vec2(uAspect, 1.);
      vec2 ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.);
      float d = length(p - a - ab * t) / uR;
      v = max(v, uOn * exp(-d * d * 1.6));
      gl_FragColor = vec4(v, 0., 0., 1.);
    }`,
});

// ------------------------------------------------------------------ the stretching sheet
// The leaving page rides up with the scroll; its bottom edge stays stuck to the bottom of the
// screen, so the dough between them stretches. It tears open in the middle first, leaving scalloped
// webbing at both ends and a row of smooth strands, pinched in the middle, that thin as they
// stretch, snap one by one and spring back with round ends. The new page shows through.
export const sheetMat = (page: THREE.Texture) => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uPage: { value: page }, uRise: { value: 0 }, uT: { value: 0 }, uCol: { value: new THREE.Vector3() }, uSeed: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1. - uv.y); gl_Position = vec4(position.xy * 2., 0., 1.); }`,
  fragmentShader: NOISE + /* glsl */ `
    uniform vec2 uRes; uniform sampler2D uPage; uniform float uRise, uT, uSeed; uniform vec3 uCol;
    varying vec2 vUv;
    float h1(float n) { return fract(sin(n * 91.345 + uSeed * 13.1) * 47453.13); }
    void main() {
      vec2 p = vUv * uRes;
      float edge = uRes.y - uRise;
      if (p.y < edge) { gl_FragColor = vec4(texture2D(uPage, vec2(vUv.x, 1. - (p.y + uRise) / uRes.y)).rgb, 1.); return; }
      float m = (p.y - edge) / max(uRise, 1.);              // 0 at the sheet's edge, 1 where it is stuck
      float lam = uRise / (uRes.y * .07);                    // how far the dough has been stretched
      float sp = max(uRes.x / 9., 90.);                      // strand spacing
      float fade = 1. - smoothstep(.8, 1., uT);
      // nearest strand (each column may hold one, jittered, of its own thickness)
      float best = 1e9, nx = 0., wS = 0., near = 1e9;
      for (int k = -1; k <= 1; k++) {
        float i = floor(p.x / sp) + float(k);
        if (h1(i) > .86) continue;
        float th = mix(.55, 1.3, h1(i + 7.));
        float xc = (i + .5 + (h1(i + 3.) - .5) * .6) * sp;
        xc += sin(m * 3.1 + h1(i + 5.) * 6.28) * sp * .08 * smoothstep(1., 4., lam);
        // hourglass: thick at both ends, thinner as it stretches
        float w0 = sp * .2 * th;
        float mid = w0 * clamp(1.7 / max(lam, .01), .07, 1.);
        float w = mix(mid, w0 * 1.6, pow(abs(2. * m - 1.), 3.));
        // snap: a break opens at bp and both pieces spring back toward their ends
        float ls = mix(5., 10.5, h1(i + 11.));
        float r = clamp((lam - ls) / 2.6, 0., 1.);
        float bp = mix(.3, .7, h1(i + 13.));
        float topEnd = bp * (1. - (1. - pow(1. - r, 3.)) * 1.02);
        float botEnd = bp + (1. - bp) * (1. - pow(1. - r, 3.));
        if (r > 0.) {
          float u = m < bp ? clamp((topEnd - m) * uRise / (w0 * 1.2), 0., 1.) : clamp((m - botEnd) * uRise / (w0 * 1.2), 0., 1.);
          w *= sqrt(u);
        }
        w *= fade;
        float d = w < .35 ? 1e9 : abs(p.x - xc) - w;
        if (d < best) { best = d; nx = (p.x - xc) / max(w, .001); wS = w; }
        near = min(near, abs(p.x - xc) / sp);
      }
      // webbing at both ends: scallops between the strands, retreating as the sheet tears from the middle
      float open = smoothstep(1.1, 3.2, lam);
      float e = mix(.52, .05, open) * fade;
      float scal = near * near * 2.4 * open;
      float topW = e * (1. - smoothstep(.6, 1., uT) * .7) - scal;
      float botW = e * (1. - smoothstep(.5, .95, uT)) - scal;
      float sheetD = min(m - topW, (1. - botW) - m) * uRise;     // > 0 means inside the torn hole
      float aSheet = 1. - smoothstep(-1., 1., sheetD);
      float aStrand = 1. - smoothstep(-1., 1., best);
      float a = max(aSheet, aStrand);
      // shading: glossy rounded strands lit from the upper left, a highlight along the torn edges
      vec3 col = uCol;
      if (aStrand > aSheet) {
        float x = clamp(nx, -1., 1.);
        col *= .86 + .2 * sqrt(1. - x * x);
        col += .3 * exp(-pow((x + .42) / .22, 2.)) * smoothstep(1.5, 6., wS);
        a *= mix(.82, 1., smoothstep(2., 9., wS));
      } else {
        float ed = clamp(-sheetD / 26., 0., 1.);
        col *= .9 + .1 * ed;
        col += .22 * exp(-pow((ed - .18) / .12, 2.)) * open;
      }
      float shadow = .22 * exp(-(p.y - edge) / 70.) * fade;
      gl_FragColor = a > .002 ? vec4(col, a) : vec4(0., 0., 0., shadow * (1. - a));
    }`,
});

// ------------------------------------------------------------------ starch puffs
export const puffMat = () => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 } },
  vertexShader: CLIP + /* glsl */ `
    attribute float aSize; attribute float aAlpha; uniform float uDpr; varying float vA;
    void main() { vA = aAlpha; gl_PointSize = aSize * uDpr; gl_Position = clip(position.xy); }`,
  fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.97, .96, .93), vA * exp(-r * r * 3.) * (1. - smoothstep(.9, 1., r))); }`,
});
