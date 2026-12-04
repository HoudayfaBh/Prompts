// AFTER HOURS v3, section 2: the city from straight above.
// Real 3D blocks with generated roofs (one atlas) and walls, streets, traffic, smog, a train and flying cars made in code.
// The title is painted across the roofs of eleven towers of different heights: it only reads from one point in the sky.
import * as THREE from 'three';

export interface RoofRect { x: number; y: number; w: number; h: number; aspect: number; kind: 'tall' | 'low'; pad?: number[] }
export interface CarRect { x: number; y: number; w: number; h: number; aspect: number }

const glsl = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  // the light the streets throw up into the haze: magenta, teal, a little amber, by district
  vec3 hazeAt(vec2 xz) {
    float n = noise(xz / 520.0 + 3.7), m = noise(xz / 300.0 - 1.3), k = noise(xz / 180.0 + 9.1);
    vec3 c = vec3(0.07, 0.075, 0.09);                                        // sodium-and-LED grey
    c = mix(c, vec3(0.16, 0.1, 0.05), smoothstep(0.45, 0.8, m) * 0.8);       // warm districts
    c = mix(c, vec3(0.15, 0.03, 0.11), smoothstep(0.72, 0.9, n) * 0.7);      // a neon pocket
    c = mix(c, vec3(0.03, 0.1, 0.12), smoothstep(0.75, 0.92, k) * 0.6);      // a cold one
    return c;
  }
`;

// ---------------------------------------------------------------- buildings: walls and roofs in one instanced draw
const buildVert = /* glsl */ `
  attribute vec4 aBox;   // centre x, centre z, width (x), depth (z)
  attribute vec4 aInfo;  // height, seed, lit share, flags (1 neon corners, 2 glass)
  attribute vec4 aRoof;  // atlas rect (w = 0: plain roof)
  attribute vec4 aMore;  // roof turn (0..3), id, roof index, -
  varying vec3 vW; varying vec3 vN; varying vec4 vBox; varying vec4 vInfo; varying vec4 vRoof; varying vec4 vMore;
  void main() {
    vec3 p = position;
    vec3 w = vec3(aBox.x + p.x * aBox.z, (p.y + 0.5) * aInfo.x, aBox.y + p.z * aBox.w);
    vW = w; vN = normal; vBox = aBox; vInfo = aInfo; vRoof = aRoof; vMore = aMore;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }
`;
const buildFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uRoofs;
  uniform float uTime, uHot, uHotT;
  varying vec3 vW; varying vec3 vN; varying vec4 vBox; varying vec4 vInfo; varying vec4 vRoof; varying vec4 vMore;
  ${glsl}
  vec3 plainRoof(vec2 q, float seed, vec2 size) {
    vec2 m = q * size;
    vec3 c = vec3(0.05, 0.052, 0.058) + 0.02 * noise(m * 0.35 + seed) + 0.012 * noise(m * 3.0) + 0.006 * noise(m * 14.0);
    float edge = min(min(m.x, size.x - m.x), min(m.y, size.y - m.y));
    c = mix(vec3(0.085, 0.087, 0.095), c, smoothstep(0.5, 0.9, edge));
    c *= 1.0 - 0.35 * smoothstep(0.9, 2.4, edge) * (1.0 - smoothstep(2.4, 4.5, edge));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 bc = vec2(hash(vec2(seed, fi + 1.0)), hash(vec2(fi + 4.0, seed))) * max(size - 10.0, vec2(1.0)) + 5.0;
      vec2 bs = vec2(1.5 + 3.5 * hash(vec2(seed + fi, 3.0)), 1.5 + 3.5 * hash(vec2(seed, 4.0 + fi)));
      vec2 dd = abs(m - bc) - bs;
      c = mix(c, vec3(0.065, 0.07, 0.08) + 0.02 * step(0.5, fract((m.x - bc.x) * 0.8)), step(max(dd.x, dd.y), 0.0));
    }
    c += smoothstep(0.62, 0.76, noise(m * 0.11 + seed * 3.0)) * vec3(0.02, 0.026, 0.045);
    vec2 lc = vec2(hash(vec2(seed, 7.0)), hash(vec2(seed, 8.0))) * max(size - 8.0, vec2(1.0)) + 4.0;
    c += vec3(1.0, 0.68, 0.38) * 0.6 * exp(-dot(m - lc, m - lc) * 0.6);
    return c;
  }
  void main() {
    float h = vInfo.x, seed = vInfo.y, lit = vInfo.z, flags = vInfo.w;
    vec3 hz = hazeAt(vW.xz);
    float hot = (1.0 - step(0.5, abs(vMore.y - uHot))) * uHotT;
    vec3 col;
    if (vN.y > 0.5) {
      vec2 q = (vW.xz - (vBox.xy - vBox.zw * 0.5)) / vBox.zw;
      float k = vMore.x;
      vec2 r = q;
      if (k > 0.5 && k < 1.5) r = vec2(q.y, 1.0 - q.x);
      else if (k > 1.5 && k < 2.5) r = 1.0 - q;
      else if (k > 2.5) r = vec2(1.0 - q.y, q.x);
      if (vRoof.z > 0.0) {
        vec4 t = texture2D(uRoofs, vRoof.xy + clamp(r, 0.002, 0.998) * vRoof.zw);
        col = mix(vec3(0.035, 0.037, 0.045), t.rgb, t.a);
      } else col = plainRoof(q, seed, vBox.zw);
      // the moth's roof: its parapet lights run round, red
      vec2 m = q * vBox.zw;
      float edge = min(min(m.x, vBox.z - m.x), min(m.y, vBox.w - m.y));
      float per = (q.x + q.y) * (vBox.z + vBox.w);
      float chase = 0.35 + 0.65 * step(0.55, fract(per * 0.12 - uTime * 1.6));
      col += vec3(1.0, 0.05, 0.14) * hot * (1.0 - smoothstep(0.4, 1.2, edge)) * 2.2 * chase;
      // the helipad's ring answers too
      if (abs(vMore.z) < 0.5) {
        vec2 c = (r - vec2(0.4927, 0.5949)) * vec2(1.0, vBox.w / vBox.z);
        float ring = 1.0 - smoothstep(0.004, 0.012, abs(length(c) - 0.3493));
        float ang = atan(c.y, c.x);
        col += vec3(1.0, 0.1, 0.18) * hot * ring * step(0.5, fract(ang * 3.0 - uTime * 3.0)) * 2.5;
      }
    } else {
      float along, width, face;
      if (abs(vN.x) > 0.5) { along = vW.z - (vBox.y - vBox.w * 0.5); width = vBox.w; face = vN.x > 0.0 ? 1.0 : 3.0; }
      else { along = vW.x - (vBox.x - vBox.z * 0.5); width = vBox.z; face = vN.z > 0.0 ? 2.0 : 0.0; }
      float y = vW.y;
      float office = step(0.55, hash(vec2(seed, 31.0)));
      float colW = mix(1.5, 2.3, hash(vec2(seed, 1.0)));
      float flH = mix(3.2, 3.9, hash(vec2(seed, 2.0)));
      vec2 cell = vec2(along / colW, y / flH);
      vec2 id = floor(cell), f = fract(cell);
      vec2 fw = fwidth(cell);
      float far = smoothstep(0.3, 0.8, max(fw.x, fw.y));
      float wx = mix(0.16, 0.02, office), wy0 = mix(0.3, 0.22, office), wy1 = mix(0.82, 0.9, office);
      float win = smoothstep(wx, wx + 0.05, f.x) * smoothstep(1.0 - wx, 0.95 - wx, f.x) * smoothstep(wy0, wy0 + 0.05, f.y) * smoothstep(wy1, wy1 - 0.05, f.y);
      // lights come on in runs along a floor, not one by one
      float run = floor(id.x / mix(2.0, 6.0, hash(vec2(id.y, seed))));
      float on = step(hash(vec2(run, id.y) + vec2(seed * 13.1, face * 7.7)), lit) * step(0.3, hash(vec2(id.y, seed + face)));
      vec3 warm = vec3(1.0, 0.74, 0.48), cool = vec3(0.72, 0.84, 1.0);
      vec3 wc = mix(warm, cool, step(0.7, hash(vec2(id.y * 1.7 + run, seed))));
      // inside a lit room: the ceiling glows, blinds on some, a frame round every pane
      float wl = (f.x - wx) / (1.0 - 2.0 * wx), wv = (f.y - wy0) / (wy1 - wy0);
      float frame = smoothstep(0.0, 0.05, wl) * smoothstep(1.0, 0.95, wl) * smoothstep(0.0, 0.06, wv) * smoothstep(1.0, 0.94, wv);
      float mull = 1.0 - (1.0 - smoothstep(0.0, 0.02, abs(fract(wl * mix(1.0, 3.0, office)) - 0.5) - 0.48)) * (1.0 - far);
      float blinds = mix(1.0, 0.55 + 0.45 * step(0.5, fract(wv * 18.0)), step(0.7, hash(id + seed * 3.0)));
      float roomv = 0.5 + 0.5 * noise(vec2(along * 0.6, id.y * 2.3 + seed));
      vec3 winC = wc * mix(0.2, 0.62, hash(id * 3.1 + seed)) * on * win * frame * mull * blinds * mix(1.0, roomv, 1.0 - far);
      winC *= 0.45 + 0.75 * wv * wv;
      // unlit glass mirrors a little of the glow below, brighter near the street
      vec3 glass = vec3(0.014, 0.018, 0.028) * (1.2 - 0.6 * wv) * win * (1.0 - on) * frame;
      winC = mix(winC + glass, mix(warm, cool, 0.25) * lit * 0.4 * 0.45 + vec3(0.006, 0.008, 0.012), far);
      vec3 base = mix(vec3(0.011, 0.012, 0.016), vec3(0.022, 0.024, 0.03), hash(vec2(seed, 5.0)));
      base *= 0.85 + 0.3 * noise(vec2(along * 0.4, y * 0.25) + seed);
      if (mod(flags, 4.0) >= 2.0) {
        // a curtain wall: one dark mirror, a fine grid, whole floors lit behind it
        vec2 gc = vec2(along / 1.5, y / flH);
        vec2 gf = fract(gc);
        float grid = (1.0 - smoothstep(0.0, 0.04, min(gf.x, 1.0 - gf.x))) + (1.0 - smoothstep(0.0, 0.06, min(gf.y, 1.0 - gf.y)));
        float sky = 0.5 + 0.5 * noise(vec2(along * 0.05, y * 0.02) + seed);
        vec3 g = vec3(0.012, 0.017, 0.028) * (0.6 + 0.8 * sky) + vec3(0.02, 0.012, 0.016) * exp(-y / 60.0);
        float floorOn = step(hash(vec2(floor(gc.y), seed * 2.0)), lit * 1.4) * step(0.35, hash(vec2(floor(gc.x / 4.0), floor(gc.y) + seed)));
        // a lit floor: ceiling panels, desks and partitions breaking the light, never one flat block
        float room = 0.45 + 0.55 * noise(vec2(along * 0.35, floor(gc.y) * 3.1 + seed));
        float part = 0.55 + 0.45 * step(0.25, fract(along * 0.13 + hash(vec2(floor(gc.y), seed))));
        float ceil = smoothstep(0.55, 0.95, gf.y) * 0.8 + 0.2;
        vec3 inside = mix(vec3(1.0, 0.8, 0.58), vec3(0.76, 0.86, 1.0), step(0.5, hash(vec2(floor(gc.y), seed + 9.0)))) * ceil * room * part * floorOn;
        base = mix(g + inside * 0.32, vec3(0.022, 0.024, 0.028), clamp(grid, 0.0, 1.0) * (1.0 - far));
        winC = mix(vec3(1.0, 0.82, 0.6), vec3(0.78, 0.88, 1.0), 0.4) * lit * 0.25 * far;
      }
      base *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.06, f.y)) * (1.0 - far);
      col = base * (0.85 + 0.1 * face) + winC;
      if (mod(flags, 2.0) >= 1.0) {
        float corner = min(along, width - along);
        float s = (1.0 - smoothstep(0.1, 0.35, corner)) * step(0.55, hash(vec2(seed, face + 20.0)));
        vec3 nc = mix(vec3(0.12, 0.85, 1.0), vec3(1.0, 0.1, 0.6), step(0.5, hash(vec2(seed, 11.0))));
        col += nc * s * 1.1;
      }
      float top = smoothstep(h - 1.4, h - 0.2, y);
      col += top * 0.025 + vec3(1.0, 0.05, 0.14) * top * hot * 2.0;
    }
    // the streets' light rising into the haze
    float hzA = exp(-vW.y / 30.0);
    col = mix(col, hz * 0.6, hzA * 0.6) + hz * hzA * 0.25;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------- the streets: asphalt, lanes, traffic as light, street lamps
const groundVert = /* glsl */ `
  varying vec3 vW;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const groundFrag = /* glsl */ `
  precision highp float;
  uniform float uTime, uP, uR;
  uniform vec3 uCam;
  uniform vec2 uQuiet;
  varying vec3 vW;
  ${glsl}
  float lane(float across, float o) { return exp(-pow((across - o) / 0.85, 2.0)); }
  // cars in one lane: short bright heads with long fading tails, like a long exposure
  float cars(float a, float seedL, float v) {
    float s = a / 24.0 + seedL + uTime * v / 24.0;
    float cell = floor(s), x = fract(s) * 24.0;
    float busy = 0.15 + 0.4 * step(0.45, hash(vec2(seedL, 3.3)));
    float on = step(hash(vec2(cell, seedL * 7.0)), busy);
    return on * smoothstep(0.0, 0.6, x) * (1.0 - smoothstep(1.2, 8.0, x));
  }
  void main() {
    vec2 p = vW.xz;
    vec2 l = (fract(p / uP + 0.5) - 0.5) * uP;
    vec2 al = abs(l);
    float hw = uR * 0.5;
    float inX = 1.0 - smoothstep(hw - 0.2, hw + 0.2, al.x);
    float inZ = 1.0 - smoothstep(hw - 0.2, hw + 0.2, al.y);
    float road = max(inX, inZ), inter = inX * inZ;
    float walk = (1.0 - road) * (1.0 - smoothstep(hw + 3.2, hw + 3.6, min(al.x, al.y)));
    float eye = length(vW - uCam);
    vec3 col = vec3(0.026, 0.026, 0.03) * (0.7 + 0.5 * noise(p * 0.9)) + 0.012 * noise(p * 7.0) + 0.01 * noise(p * 31.0);
    col = mix(col, vec3(0.034, 0.034, 0.04) + 0.01 * noise(p * 3.0), walk);
    vec3 hz = hazeAt(p);
    // wet: puddles mirror the haze
    float wet = smoothstep(0.5, 0.75, noise(p * 0.07 + 2.0)) * 0.6 + 0.25;
    col += hz * 0.12 * wet;
    // lane marks and crossings
    float fwx = fwidth(l.x) + 0.02, fwz = fwidth(l.y) + 0.02;
    float dashZ = step(0.5, fract(p.y / 9.0)), dashX = step(0.5, fract(p.x / 9.0));
    float mark = (1.0 - smoothstep(0.08, 0.08 + fwx, abs(l.x))) * dashZ * inX * (1.0 - inZ)
               + (1.0 - smoothstep(0.08, 0.08 + fwz, abs(l.y))) * dashX * inZ * (1.0 - inX);
    float zebraX = inX * step(hw + 0.6, al.y) * step(al.y, hw + 3.4) * step(0.5, fract(l.x / 1.3));
    float zebraZ = inZ * step(hw + 0.6, al.x) * step(al.x, hw + 3.4) * step(0.5, fract(l.y / 1.3));
    col += vec3(0.16, 0.16, 0.15) * (mark + (zebraX + zebraZ) * 0.6);
    // traffic: white heads one way, red tails the other
    float roadX = floor(p.x / uP + 0.5), roadZ = floor(p.y / uP + 0.5);
    vec3 tw = vec3(1.0, 0.93, 0.82), tr = vec3(1.0, 0.08, 0.06);
    vec3 traffic = vec3(0.0);
    traffic += tw * lane(l.x, 2.2) * cars(-p.y, roadX * 1.3 + 0.1, 13.0) * inX;
    traffic += tw * lane(l.x, 5.5) * cars(-p.y, roadX * 1.7 + 0.4, 16.0) * inX;
    traffic += tr * lane(l.x, -2.2) * cars(p.y, roadX * 2.1 + 0.7, 12.0) * inX;
    traffic += tr * lane(l.x, -5.5) * cars(p.y, roadX * 2.9 + 0.2, 15.0) * inX;
    traffic += tw * lane(l.y, -2.2) * cars(p.x, roadZ * 1.1 + 0.3, 14.0) * inZ * (1.0 - inX);
    traffic += tr * lane(l.y, 2.2) * cars(-p.x, roadZ * 1.9 + 0.6, 13.0) * inZ * (1.0 - inX);
    traffic += tr * lane(l.y, 5.5) * cars(-p.x, roadZ * 2.3 + 0.9, 11.0) * inZ * (1.0 - inX);
    col += traffic * 1.3 * smoothstep(18.0, 60.0, length(p - uQuiet));
    // street lamps along the kerbs
    float lampSide = hw + 1.4;
    vec2 lp = vec2(al.x - lampSide, mod(p.y, 24.0) - 12.0);
    vec2 lq = vec2(al.y - lampSide, mod(p.x, 24.0) - 12.0);
    float d1 = dot(lp, lp), d2 = dot(lq, lq);
    vec3 lampC = vec3(1.0, 0.72, 0.42);
    col += lampC * (exp(-d1 * 3.0) * 1.1 + exp(-d1 * 0.04) * 0.16) * (1.0 - inZ);
    col += lampC * (exp(-d2 * 3.0) * 1.1 + exp(-d2 * 0.04) * 0.16) * (1.0 - inX);
    // the haze glow at street level, seen from far above; up close it is just wet asphalt
    float hzK = smoothstep(15.0, 220.0, eye);
    col = mix(col, hz * 0.55, 0.32 * hzK) + hz * 0.07 * hzK;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------- smog sheets between the heights
const smogFrag = /* glsl */ `
  precision highp float;
  uniform float uTime, uOp, uScale;
  varying vec3 vW;
  ${glsl}
  void main() {
    vec2 p = vW.xz / uScale + vec2(uTime * 0.012, uTime * 0.006);
    float d = fbm(p + 0.7 * vec2(noise(p * 0.6 + 3.1), noise(p * 0.6 - 1.7)));
    float dens = smoothstep(0.5, 0.86, d) * uOp;
    vec3 c = mix(vec3(0.035, 0.036, 0.045), hazeAt(vW.xz) * 0.8 + 0.025, smoothstep(0.55, 0.9, d) * 0.7);
    gl_FragColor = vec4(c * dens, dens);
  }
`;

// a painted letter on a roof (R = glyph); it wakes when the word comes together
const letterFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec4 uRect;
  uniform float uAlign, uTime, uSeed;
  varying vec2 vUv;
  ${glsl}
  void main() {
    vec2 uv = uRect.xy + vec2(vUv.x, 1.0 - vUv.y) * uRect.zw;
    float g = texture2D(uTex, uv).r;
    float halo = texture2D(uTex, uv, 3.5).r;
    vec2 m = vUv * 40.0 + uSeed * 13.0;
    float wear = smoothstep(0.55, 0.8, noise(m * 0.9) * 0.6 + noise(m * 4.0) * 0.4);
    vec3 red = vec3(1.0, 0.035, 0.12);
    float paint = g * (1.0 - wear * 0.55);
    float glow = uAlign * (0.8 + 0.2 * sin(uTime * 9.0 + uSeed * 4.0));
    vec3 col = red * paint * (0.32 + 1.5 * glow) + red * halo * glow * 0.45;
    float a = max(paint * 0.92, halo * glow * 0.5);
    gl_FragColor = vec4(col, a);
  }
`;

// flying cars and their lights; the train's roof
const texFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec4 uRect;
  uniform float uLevel;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(uTex, uRect.xy + vec2(vUv.x, 1.0 - vUv.y) * uRect.zw);
    gl_FragColor = vec4(t.rgb * t.a * uLevel, t.a);
  }
`;
const glowFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vUv;
  void main() {
    vec2 q = vUv - 0.5; float d = length(q) * 2.0;
    gl_FragColor = vec4(uColor * (exp(-d * d * 5.0) * 0.7 + exp(-d * d * 60.0)) * uAlpha, 1.0);
  }
`;
const uvVert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// the dive ends in a puddle: it mirrors the street at eye level (screen space), with raindrop rings
const puddleFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uStreet;
  uniform vec2 uRes;
  uniform float uTime, uOn, uNear;
  varying vec2 vUv; varying vec3 vW;
  ${glsl}
  void main() {
    vec2 q = vUv - 0.5;
    float shape = length(q * vec2(1.0, 1.25)) + 0.06 * (noise(vUv * 6.0) - 0.5) + 0.04 * (noise(vUv * 15.0) - 0.5);
    float m = 1.0 - smoothstep(0.4, 0.46, shape);
    if (m <= 0.001) discard;
    vec2 s = gl_FragCoord.xy / uRes;
    // rings from drops
    vec2 off = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      float fi = float(i), t = uTime * 0.7 + fi * 0.37;
      float cyc = floor(t), ph = fract(t);
      vec2 c = vec2(hash(vec2(cyc, fi)), hash(vec2(fi, cyc + 3.0))) - 0.5;
      vec2 dq = q - c * 0.7; float d = length(dq);
      float ring = sin((d - ph * 0.25) * 90.0) * exp(-abs(d - ph * 0.25) * 40.0) * (1.0 - ph);
      off += normalize(dq + 1e-4) * ring * 0.006;
    }
    vec3 c = texture2D(uStreet, s + off * (1.0 - uNear)).rgb;
    c *= mix(0.8, 1.0, uNear);
    gl_FragColor = vec4(c * m * uOn, m * uOn);
  }
`;
const puddleVert = /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

// ---------------------------------------------------------------- the city
type Building = { cx: number; cz: number; w: number; d: number; h: number; roof: number; rot: number; seed: number; lit: number; flags: number };

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// monotone keyframes for the flight
function keys(s: number[], v: number[]) {
  const n = s.length, m: number[] = [];
  const d = s.slice(0, -1).map((_, i) => (v[i + 1] - v[i]) / (s[i + 1] - s[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  for (let i = 0; i < n - 1; i++) if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; } else {
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x: number) => {
    if (x <= s[0]) return v[0];
    if (x >= s[n - 1]) return v[n - 1];
    let i = 0; while (x > s[i + 1]) i++;
    const h = s[i + 1] - s[i], t = (x - s[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * v[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

export const ABOVE = { start: 2.2, align: 4.0, dive: 4.95, land: 5.7 };
const C = { x: 0, y: 470, z: -420 };            // the one point the title reads from
const D = { x: 140, z: -1050 };                 // the gap we fall through
const P = 70, R = 16;                           // block pitch, road width

export class Above {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 1.0, 4000);
  buildings: Building[] = [];
  hot = { id: -1, t: 0 };
  align = 0;
  private bMat: THREE.ShaderMaterial;
  private smog: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private letters: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> }[] = [];
  private flyers: { mesh: THREE.Mesh; glow: THREE.Mesh[]; y: number; v: number; dir: number; lane: number; off: number; len: number }[] = [];
  private holos: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; y: number; spin: number }[] = [];
  private lanes: { curve: THREE.CatmullRomCurve3; n: number; v: number; off: number }[] = [];
  private laneMesh!: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private train!: THREE.Group;
  puddle: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private time = { value: 0 };
  private path: Record<'x' | 'y' | 'z' | 'yaw', (s: number) => number>;
  private A = 1.6;

  constructor(o: { roofs: THREE.Texture; rects: RoofRect[]; cars: THREE.Texture; carRects: CarRect[]; glyphs: { tex: THREE.Texture; rects: Record<string, number[]>; adv: Record<string, number> }; street: THREE.Texture; lite: boolean }) {
    this.scene.background = new THREE.Color(0x05050a);
    const rnd = rng(20261203);
    const tall = o.rects.map((r, i) => ({ r, i })).filter((x) => x.r.kind === 'tall');
    const low = o.rects.map((r, i) => ({ r, i })).filter((x) => x.r.kind === 'low');
    const B = this.buildings;

    // a building whose roof picture fits its lot without stretching
    const put = (cx: number, cz: number, lw: number, ld: number, h: number, pool: { r: RoofRect; i: number }[] | null, plain = false) => {
      let w = lw, d = ld, roof = -1, rot = Math.floor(rnd() * 4);
      if (!plain && pool && pool.length) {
        const pick = pool[Math.floor(rnd() * pool.length)];
        const asp = rot % 2 ? 1 / pick.r.aspect : pick.r.aspect;
        if (lw / ld > asp) w = ld * asp; else d = lw / asp;
        roof = pick.i;
      }
      const flags = (rnd() < 0.32 ? 1 : 0) + (h > 90 && rnd() < 0.5 ? 2 : 0);
      B.push({ cx, cz, w, d, h, roof, rot, seed: rnd() * 100, lit: 0.08 + rnd() * 0.3, flags });
    };

    // the title: eleven towers, tallest in the middle, each carrying one letter
    const word = 'AFTER HOURS';
    const inkSum = [...word].reduce((a, ch) => a + (ch === ' ' ? 0.5 : (o.glyphs.adv[ch] ?? 0.75) * 1.05), 0);
    const capT = 1.16 / (inkSum + 0.14 * (word.length - 1)), gapT = 0.14 * capT;
    const advs = [...word].map((ch) => (ch === ' ' ? 0.5 * capT : (o.glyphs.adv[ch] ?? 0.75) * capT * 1.05));
    const total = advs.reduce((a, b) => a + b, 0) + gapT * (word.length - 1);
    let tx = -total / 2;
    const heights = [50, 95, 140, 185, 230, 0, 230, 185, 140, 95, 50];
    const letterSpots: { ch: string; x: number; z: number; w: number; h: number; top: number }[] = [];
    [...word].forEach((ch, i) => {
      const tc = tx + advs[i] / 2; tx += advs[i] + gapT;
      if (ch === ' ') return;
      const top = heights[i], Dd = C.y - top;
      const lw = advs[i] * Dd, lh = capT * Dd;
      const x = C.x + tc * Dd, z = C.z;
      letterSpots.push({ ch, x, z, w: lw, h: lh, top });
      B.push({ cx: x, cz: z, w: lw + 8, d: lh + 10, h: top, roof: -1, rot: 0, seed: rnd() * 100, lit: 0.12 + rnd() * 0.2, flags: rnd() < 0.5 ? 1 : 0 });
    });
    const titleBox = { x0: Math.min(...letterSpots.map((l) => l.x - l.w)) - 30, x1: Math.max(...letterSpots.map((l) => l.x + l.w)) + 30, z0: C.z - 70, z1: C.z + 70 };

    // the dive: two towers either side of one street
    B.push({ cx: D.x - R / 2 - 22, cz: D.z, w: 40, d: 46, h: 262, roof: tall[1]?.i ?? -1, rot: 0, seed: 11.3, lit: 0.22, flags: 3 });
    B.push({ cx: D.x + R / 2 + 21, cz: D.z + 4, w: 38, d: 40, h: 248, roof: tall[3]?.i ?? -1, rot: 1, seed: 47.9, lit: 0.18, flags: 2 });

    // the rest of the city, block by block
    const range = o.lite ? { i0: -4, i1: 5, j0: -24, j1: 13 } : { i0: -9, i1: 10, j0: -21, j1: 9 };
    const lot = P - R - 6;
    for (let i = range.i0; i < range.i1; i++) for (let j = range.j0; j < range.j1; j++) {
      const bx = (i + 0.5) * P, bz = (j + 0.5) * P;
      if (bx + P / 2 > titleBox.x0 && bx - P / 2 < titleBox.x1 && bz + P / 2 > titleBox.z0 && bz - P / 2 < titleBox.z1) {
        // around the title only low roofs, under every letter's line of sight
        if (Math.abs(bz - C.z) < 40) continue;
        put(bx, bz, lot, lot, 12 + rnd() * 22, low, rnd() < 0.5);
        continue;
      }
      if (Math.abs(bx - D.x) < P && Math.abs(bz - D.z) < P * 0.8) continue;
      const nearPath = Math.exp(-Math.pow(bx / 260, 2));
      const r = rnd();
      if (r < 0.2 + 0.18 * nearPath) {
        put(bx, bz, lot, lot, 110 + rnd() * 150 * (0.6 + 0.4 * nearPath), tall);
      } else if (r < 0.93) {
        // split into two or four
        const four = rnd() < 0.55;
        const s = lot / 2 - 1.5;
        const spots = four ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : (rnd() < 0.5 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]]);
        for (const [a, b] of spots) {
          const w = four || a ? s : lot, d = four || b ? s : lot;
          put(bx + a * (lot / 4 + 0.75), bz + b * (lot / 4 + 0.75), w, d, 14 + Math.pow(rnd(), 1.6) * 80, low, rnd() < 0.35);
        }
      } // else: an open lot, a gap of street light
    }

    // ---- one instanced draw for every building
    const box = new THREE.BoxGeometry(1, 1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = box.index; g.setAttribute('position', box.getAttribute('position')); g.setAttribute('normal', box.getAttribute('normal'));
    const n = B.length;
    const aBox = new Float32Array(n * 4), aInfo = new Float32Array(n * 4), aRoof = new Float32Array(n * 4), aMore = new Float32Array(n * 4);
    B.forEach((b, k) => {
      aBox.set([b.cx, b.cz, b.w, b.d], k * 4);
      aInfo.set([b.h, b.seed, b.lit, b.flags], k * 4);
      const r = b.roof >= 0 ? o.rects[b.roof] : null;
      aRoof.set(r ? [r.x, r.y, r.w, r.h] : [0, 0, 0, 0], k * 4);
      aMore.set([b.rot, k, b.roof, 0], k * 4);
    });
    g.setAttribute('aBox', new THREE.InstancedBufferAttribute(aBox, 4));
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
    g.setAttribute('aRoof', new THREE.InstancedBufferAttribute(aRoof, 4));
    g.setAttribute('aMore', new THREE.InstancedBufferAttribute(aMore, 4));
    g.instanceCount = n;
    this.bMat = new THREE.ShaderMaterial({
      vertexShader: buildVert, fragmentShader: buildFrag,
      uniforms: { uRoofs: { value: o.roofs }, uTime: this.time, uHot: { value: -1 }, uHotT: { value: 0 } },
    });
    const bm = new THREE.Mesh(g, this.bMat); bm.frustumCulled = false; this.scene.add(bm);

    // ---- the ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShaderMaterial({
      vertexShader: groundVert, fragmentShader: groundFrag, uniforms: { uTime: this.time, uP: { value: P }, uR: { value: R }, uCam: { value: this.camera.position }, uQuiet: { value: new THREE.Vector2(D.x, D.z) } },
    }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -600); this.scene.add(ground);

    // ---- smog, two sheets
    for (const [y, op, sc] of (o.lite ? [[78, 0.42, 210]] : [[62, 0.45, 190], [158, 0.26, 260]]) as [number, number, number][]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), new THREE.ShaderMaterial({
        vertexShader: groundVert, fragmentShader: smogFrag, transparent: true, depthWrite: false, premultipliedAlpha: true,
        uniforms: { uTime: this.time, uOp: { value: op }, uScale: { value: sc } },
      }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 2; m.userData = { y, op };
      this.scene.add(m); this.smog.push(m);
    }

    // ---- the letters
    for (const L of letterSpots) {
      const rect = o.glyphs.rects[L.ch];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: uvVert, fragmentShader: letterFrag, transparent: true, depthWrite: false, premultipliedAlpha: false,
        uniforms: { uTex: { value: o.glyphs.tex }, uRect: { value: new THREE.Vector4(...rect) }, uAlign: { value: 0 }, uTime: this.time, uSeed: { value: rnd() * 10 } },
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(L.x, L.top + 0.15, L.z);
      m.scale.set(L.w * 1.12, L.h * 1.12, 1);
      m.renderOrder = 1;
      this.scene.add(m); this.letters.push({ mesh: m });
    }

    // ---- the elevated railway, and a train on it
    const railX = -4 * P;
    const conc = new THREE.ShaderMaterial({
      vertexShader: groundVert, uniforms: {},
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vW; ${glsl}
        void main() { vec3 c = vec3(0.04, 0.042, 0.05) + 0.015 * noise(vW.xz * 0.5);
          float hzA = exp(-vW.y / 36.0); vec3 hz = hazeAt(vW.xz); c = mix(c, hz * 0.5, hzA * 0.6) + hz * hzA * 0.2;
          float lamp = step(0.92, fract(vW.z / 12.0)) * step(23.9, vW.y);
          gl_FragColor = vec4(c + vec3(1.0, 0.75, 0.45) * lamp * 0.6, 1.0); }`,
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8, 2.2, 2600), conc); beam.position.set(railX, 22.9, -500); this.scene.add(beam);
    const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 22, 2.6), conc, 66);
    const mtx = new THREE.Matrix4();
    for (let k = 0; k < 66; k++) { mtx.makeTranslation(railX, 11, 780 - k * 40); pillars.setMatrixAt(k, mtx); }
    this.scene.add(pillars);
    this.train = new THREE.Group();
    const roofTex = new THREE.CanvasTexture(trainRoof());
    roofTex.colorSpace = THREE.NoColorSpace; roofTex.anisotropy = 4; roofTex.flipY = false;
    const carMat = new THREE.MeshBasicMaterial({ color: 0x0b0b10 });
    for (let k = 0; k < 3; k++) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 26), carMat);
      body.position.set(0, 25.7, k * 27.5);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 26), new THREE.MeshBasicMaterial({ map: roofTex }));
      top.rotation.x = -Math.PI / 2; top.position.set(0, 27.45, k * 27.5);
      const side = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.0), new THREE.MeshBasicMaterial({ color: 0xffc98a }));
      side.rotation.y = Math.PI / 2; side.position.set(1.72, 26.2, k * 27.5);
      const side2 = side.clone(); side2.rotation.y = -Math.PI / 2; side2.position.x = -1.72;
      this.train.add(body, top, side, side2);
    }
    this.train.position.x = railX; this.scene.add(this.train);

    // ---- flying cars at two heights
    const lanes = o.lite ? 4 : 7;
    for (let k = 0; k < lanes; k++) {
      const close = k === lanes - 1;
      const cr = o.carRects[(close ? 1 : k) % o.carRects.length];
      const len = 6.2;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len * cr.aspect, len), new THREE.ShaderMaterial({
        vertexShader: uvVert, fragmentShader: texFrag, transparent: true, depthWrite: false, premultipliedAlpha: true,
        uniforms: { uTex: { value: o.cars }, uRect: { value: new THREE.Vector4(cr.x, cr.y, cr.w, cr.h) }, uLevel: { value: 1.25 } },
      }));
      mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 3;
      const glow = [0, 1, 2].map((q) => {
        const gm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
          vertexShader: uvVert, fragmentShader: glowFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uColor: { value: q === 2 ? new THREE.Color(1, 0.06, 0.08) : new THREE.Color(0.85, 0.92, 1) }, uAlpha: { value: 1 } },
        }));
        gm.rotation.x = -Math.PI / 2; gm.renderOrder = 4; this.scene.add(gm);
        return gm;
      });
      this.scene.add(mesh);
      if (close) this.flyers.push({ mesh, glow, y: 405, v: 0, dir: -1, lane: 0, off: -1, len });
      else this.flyers.push({ mesh, glow, y: [205, 290, 330, 240, 185, 310][k], v: [42, 55, 36, 48, 60, 40][k], dir: k % 2 ? 1 : -1, lane: [-120, 90, 240, -40, 170, -230][k], off: k * 0.31, len });
    }

    // ---- holograms over the tallest towers: the city's ads, hanging in the air above the roofs
    const holoWords = ['夜光', '電脳', '終夜', '義体', '24H', 'YAKO', '眠らない', 'NEON'];
    const hc = document.createElement('canvas'); hc.width = 1024; hc.height = 512;
    const hg = hc.getContext('2d')!;
    hg.fillStyle = '#000'; hg.fillRect(0, 0, 1024, 512);
    holoWords.forEach((w, i) => {
      const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 256 + 128;
      hg.strokeStyle = '#fff'; hg.lineWidth = 6; hg.beginPath(); hg.arc(x, y, 112, 0, Math.PI * 2); hg.stroke();
      hg.lineWidth = 2; hg.beginPath(); hg.arc(x, y, 98, 0, Math.PI * 2); hg.stroke();
      const latin = /^[\x20-\x7e]+$/.test(w);
      hg.fillStyle = '#fff'; hg.textAlign = 'center'; hg.textBaseline = 'middle';
      let size = latin ? 64 : 88; hg.font = latin ? `400 ${size}px "AH Display"` : `900 ${size}px "AH Gothic"`;
      const mw = hg.measureText(w).width; if (mw > 170) { size *= 170 / mw; hg.font = latin ? `400 ${size}px "AH Display"` : `900 ${size}px "AH Gothic"`; }
      hg.fillText(w, x, y + 4);
    });
    const holoTex = new THREE.CanvasTexture(hc); holoTex.flipY = false; holoTex.colorSpace = THREE.NoColorSpace;
    const holoCols = [new THREE.Color(1, 0.1, 0.55), new THREE.Color(0.1, 0.85, 1), new THREE.Color(1, 0.08, 0.15), new THREE.Color(1, 0.55, 0.1)];
    // (not over the two towers we fall between)
    const towers = B.map((b, i) => ({ b, i })).filter((x) => x.b.h > 150 && x.b.roof >= 0 && Math.hypot(x.b.cx - D.x, x.b.cz - D.z) > 120)
      .sort((a, b) => b.b.h - a.b.h).slice(0, o.lite ? 5 : 10);
    towers.forEach(({ b }, k) => {
      const cell = k % holoWords.length;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: uvVert, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        fragmentShader: /* glsl */ `precision highp float; uniform sampler2D uTex; uniform vec4 uRect; uniform vec3 uColor; uniform float uTime, uSeed; varying vec2 vUv;
          uniform float uFade;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main() { vec2 uv = uRect.xy + vec2(vUv.x, 1.0 - vUv.y) * uRect.zw; float g = texture2D(uTex, uv).r;
            float halo = texture2D(uTex, uv, 3.0).r;
            float line = step(0.45, fract(vUv.y * 60.0 + uTime * 0.8));
            float fl = 0.8 + 0.2 * step(0.5, hash(vec2(floor(uTime * 14.0), uSeed)));
            gl_FragColor = vec4(uColor * (g * (0.35 + 0.9 * line) + halo * 0.5) * fl * uFade, 1.0); }`,
        uniforms: { uTex: { value: holoTex }, uRect: { value: new THREE.Vector4((cell % 4) / 4, Math.floor(cell / 4) / 2, 0.25, 0.5) }, uColor: { value: holoCols[k % holoCols.length] }, uTime: this.time, uSeed: { value: k }, uFade: { value: 1 } },
      }));
      const size = Math.min(b.w, b.d) * 1.5;
      m.rotation.x = -Math.PI / 2; m.scale.set(size, size, 1);
      m.position.set(b.cx, b.h + 26 + rnd() * 14, b.cz);
      m.renderOrder = 6;
      this.scene.add(m);
      this.holos.push({ mesh: m, y: m.position.y, spin: (rnd() - 0.5) * 0.3 });
    });

    // ---- the sky lanes: streams of flying cars, headlights one way, tail lights the other
    const laneN = o.lite ? 60 : 160;
    const laneDefs = [[-240, 230, 260, -900], [200, 270, -160, -1300], [-60, 200, 220, -1500], [-320, 310, -40, -1100]];
    for (const [x0, y, x1, z1] of laneDefs) {
      const pts = [new THREE.Vector3(x0, y, 500), new THREE.Vector3((x0 + x1) / 2 + 80, y + 20, (500 + z1) / 2), new THREE.Vector3(x1, y - 10, z1)];
      this.lanes.push({ curve: new THREE.CatmullRomCurve3(pts), n: laneN / laneDefs.length, v: 0.008 + rnd() * 0.006, off: rnd() });
    }
    const lg = new THREE.PlaneGeometry(1, 1);
    const ld = new Float32Array(laneN * 4);
    for (let i = 0; i < laneN; i++) ld.set([rnd(), rnd() < 0.5 ? 1 : 0, rnd(), 0], i * 4);
    lg.setAttribute('aCar', new THREE.InstancedBufferAttribute(ld, 4));
    this.laneMesh = new THREE.InstancedMesh(lg, new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `attribute vec4 aCar; varying vec2 vUv; varying vec4 vCar; void main() { vUv = uv; vCar = aCar; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv; varying vec4 vCar;
        void main() { vec2 q = vUv - 0.5; float d = length(q * vec2(1.0, 3.0)) * 2.0;
          vec3 c = vCar.y > 0.5 ? vec3(1.0, 0.95, 0.85) : vec3(1.0, 0.08, 0.1);
          gl_FragColor = vec4(c * (exp(-d * d * 5.0) * 1.3 + exp(-d * d * 50.0) * 1.6), 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }), laneN);
    this.laneMesh.frustumCulled = false; this.laneMesh.renderOrder = 7;
    this.scene.add(this.laneMesh);

    // ---- the puddle at the bottom of the dive
    this.puddle = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.ShaderMaterial({
      vertexShader: puddleVert, fragmentShader: puddleFrag, transparent: true, depthWrite: false, premultipliedAlpha: true,
      uniforms: { uStreet: { value: o.street }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: this.time, uOn: { value: 1 }, uNear: { value: 0 } },
    }));
    this.puddle.rotation.x = -Math.PI / 2; this.puddle.position.set(D.x + 1.2, 0.03, D.z + 0.4); this.puddle.renderOrder = 5;
    this.puddle.visible = false;
    this.scene.add(this.puddle);

    // ---- the flight, over the section's scroll (0..1): south, so the city flows up the screen like the page;
    // it slows where the title lines up, then sinks towards the roofs
    const p = [0, 0.26, 0.4, 0.5, 0.6, 0.76, 1];
    this.path = {
      x: keys(p, [-58, -24, -2, C.x, 2, 20, 46]),
      y: keys(p, [660, 556, 476, C.y, 466, 440, 400]),
      z: keys(p, [-1000, -664, -442, C.z, -398, -196, 170]),
      yaw: keys(p, [-0.13, -0.05, -0.004, 0, 0.004, 0.05, 0.12]),
    };
  }

  resize(A: number, w: number, h: number) {
    this.A = A;
    // narrow screens look through a wider lens from the same point, so the word still lines up
    const tanH = Math.min(1.6, Math.max(Math.tan((25 * Math.PI) / 180), 0.68 / A));
    this.camera.fov = (2 * Math.atan(tanH) * 180) / Math.PI;
    this.camera.aspect = A; this.camera.updateProjectionMatrix();
    this.puddle.material.uniforms.uRes.value.set(w, h);
    const k = Math.max(1, (tanH * 1.15) / 0.62);
    this.puddle.scale.set(k * Math.max(1, A / 1.6), k, 1);
  }

  /** where the camera is at a point of the section's scroll (0..1) */
  pose(p: number) {
    const k = this.path;
    return { x: k.x(p), y: k.y(p), z: k.z(p), yaw: k.yaw(p) };
  }

  /** p: how far through its section the reader is (0..1); the moth in this view's own screen units */
  update(p: number, t: number, dt: number, moth: { x: number; y: number; on: boolean }) {
    this.time.value = t;
    const c = this.pose(p);
    const cam = this.camera;
    cam.position.set(c.x, c.y, c.z);
    cam.up.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
    cam.lookAt(c.x, 0, c.z);
    cam.updateMatrixWorld();
    const nh = Math.min(1, Math.max(0, (9 - c.y) / 7.5));
    this.puddle.material.uniforms.uNear.value = nh * nh * (3 - 2 * nh);

    // the word: how close are we to the one point it reads from
    const off = Math.hypot(c.x - C.x, c.z - C.z) + Math.abs(c.y - C.y) * 0.5;
    this.align = Math.max(0, 1 - off / 34);

    // holograms breathe and turn; the sky lanes flow
    for (const hl of this.holos) {
      hl.mesh.position.y = hl.y + Math.sin(t * 0.6 + hl.y) * 2; hl.mesh.rotation.z += hl.spin * dt;
      // a hologram you fly close to thins out instead of filling the view
      const dd = hl.mesh.position.distanceTo(cam.position);
      hl.mesh.material.uniforms.uFade.value = Math.min(1, Math.max(0, (dd - 60) / 140));
    }
    {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), tan = new THREE.Vector3(), sc = new THREE.Vector3(4.5, 22, 1);
      const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      let i = 0;
      for (const L of this.lanes) {
        for (let k = 0; k < L.n; k++, i++) {
          const dir = k % 2 ? 1 : -1;
          let u = ((k / L.n + L.off + dir * t * L.v) % 1 + 1) % 1;
          L.curve.getPointAt(u, v); L.curve.getTangentAt(u, tan);
          v.x += dir * 4;
          const yaw = Math.atan2(tan.x, tan.z);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(flat);
          m4.compose(v, q, sc);
          this.laneMesh.setMatrixAt(i, m4);
          u = u + 0;
        }
      }
      this.laneMesh.instanceMatrix.needsUpdate = true;
    }
    const a = this.align * this.align * (3 - 2 * this.align);
    this.letters.forEach((L) => (L.mesh.material.uniforms.uAlign.value = a));

    // smog fades as the camera passes through it
    for (const m of this.smog) m.material.uniforms.uOp.value = m.userData.op * Math.min(1, Math.abs(c.y - m.userData.y) / 70);
    this.smog.forEach((m) => { m.position.x = c.x; m.position.z = c.z; });

    // the train runs south to north and round again
    const span = 2400, tz = ((t * 32) % span);
    this.train.position.z = 700 - tz;

    // flying cars cross the view in their lanes
    for (const f of this.flyers) {
      const L = 2400, u = (((t * f.v) / L + f.off) % 1) * L - L / 2;
      let along = c.z + u * f.dir;
      let lane = f.lane;
      if (f.off < 0) {
        // the close one: crosses under the camera late in the flight, banking a little
        const k = Math.min(1, Math.max(0, (p - 0.66) / 0.3));
        along = c.z + 70 - k * 140 + Math.sin(t * 0.8) * 1.5;
        lane = -45 + k * 90;
        f.mesh.visible = k > 0 && k < 1;
        f.mesh.rotation.y = 0;
      }
      f.mesh.position.set(c.x + lane, f.y, along);
      f.mesh.rotation.z = f.dir > 0 ? Math.PI : 0;
      const head = along + f.dir * f.len * 0.55, tail = along - f.dir * f.len * 0.5;
      f.glow[0].position.set(f.mesh.position.x - 0.9, f.y + 0.1, head + f.dir * 3); f.glow[0].scale.set(3.2, 8, 1);
      f.glow[1].position.set(f.mesh.position.x + 0.9, f.y + 0.1, head + f.dir * 3); f.glow[1].scale.set(3.2, 8, 1);
      f.glow[2].position.set(f.mesh.position.x, f.y + 0.1, tail); f.glow[2].scale.set(4.5, 2.2, 1);
    }

    // the moth's roof: a ray from the eye through the moth, against every block
    let id = -1;
    if (moth.on) {
      const ndc = new THREE.Vector3((moth.x / (this.A / 2)), moth.y * 2, 0.5).unproject(cam);
      const o = cam.position, d = ndc.sub(o).normalize();
      let best = Infinity;
      for (let k = 0; k < this.buildings.length; k++) {
        const b = this.buildings[k];
        const tmin = rayBox(o, d, b.cx - b.w / 2, 0, b.cz - b.d / 2, b.cx + b.w / 2, b.h, b.cz + b.d / 2);
        if (tmin < best) { best = tmin; id = k; }
      }
    }
    if (id !== this.hot.id && id >= 0) { this.hot.id = id; this.hot.t = 0; }
    this.hot.t = id >= 0 ? Math.min(1, this.hot.t + dt * 4) : Math.max(0, this.hot.t - dt * 2.5);
    this.bMat.uniforms.uHot.value = this.hot.id;
    this.bMat.uniforms.uHotT.value = this.hot.t;
  }
}

function rayBox(o: THREE.Vector3, d: THREE.Vector3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let tmin = -Infinity, tmax = Infinity;
  const ax = [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]];
  for (const [oo, dd, a, b] of ax) {
    if (Math.abs(dd) < 1e-9) { if (oo < a || oo > b) return Infinity; continue; }
    let t0 = (a - oo) / dd, t1 = (b - oo) / dd;
    if (t0 > t1) [t0, t1] = [t1, t0];
    tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1);
    if (tmin > tmax) return Infinity;
  }
  return tmin > 0 ? tmin : Infinity;
}

// the train seen from above: dark roofs, a red stripe, our name along it
function trainRoof() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#16171c'; g.fillRect(0, 0, 128, 1024);
  g.fillStyle = '#0a0a0d'; for (let y = 60; y < 1024; y += 150) g.fillRect(30, y, 68, 60);
  g.fillStyle = '#ff1f45'; g.fillRect(8, 0, 6, 1024); g.fillRect(114, 0, 6, 1024);
  g.save(); g.translate(64, 512); g.rotate(-Math.PI / 2);
  g.font = '400 56px "AH Display"'; g.fillStyle = '#ff1f45'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('AFTER HOURS', 0, 0); g.restore();
  return c;
}

/** the letters of the title, cut from our display face, one cell each (R) */
export function glyphAtlas(word = 'AFTER HOURS') {
  const chars = [...new Set([...word.replace(/ /g, '')])];
  const cell = 256, c = document.createElement('canvas');
  c.width = cell * chars.length; c.height = cell;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const size = 300;
  g.font = `400 ${size}px "AH Display"`;
  const capH = (() => { const m = g.measureText('H'); return m.actualBoundingBoxAscent; })();
  const scale = (cell * 0.86) / capH;
  g.font = `400 ${size * scale}px "AH Display"`;
  const rects: Record<string, number[]> = {}, adv: Record<string, number> = {};
  chars.forEach((ch, i) => {
    const m = g.measureText(ch);
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const cx = i * cell + cell / 2;
    g.fillText(ch, cx - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, cell * 0.93);
    const a = w / (capH * scale);
    // the decal is (ink width x 1.05) by cap height, both x 1.12: the same box in the texture
    const hv = 0.86 * 1.12, gw = Math.min(cell, a * 1.05 * hv * cell) / c.width;
    rects[ch] = [cx / c.width - gw / 2, 0.07 - (hv - 0.86) / 2, gw, hv];
    adv[ch] = a;
  });
  return { canvas: c, rects, adv };
}
