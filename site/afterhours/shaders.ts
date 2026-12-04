// GLSL for AFTER HOURS. three.js adds the WebGL2 prefix (texture2D -> texture, etc.).

const common = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
`;

export const quadVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }
`;

// ---------------------------------------------------------------- a plate (one picture of the city)
export const plateFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex, uDepth;
  uniform vec2 uRes, uImg, uCenter, uPar, uDollyC;
  uniform float uDpr, uZoom, uPivot, uDolly, uFocus, uBlur, uShift, uEdge, uDim, uTime;
  uniform vec4 uGrade;
  uniform vec4 uLamp[4];
  uniform vec4 uFlick[3];
  uniform vec4 uSteam[2];
  uniform float uSteamAmt, uWindows, uBeamAmt;
  uniform vec4 uGlow[3];
  uniform vec3 uGlowC[3];
  uniform vec4 uBeam[2];
  #ifdef WINDOWS
  uniform sampler2D uWin;
  #endif
  #ifdef TRAIN
  uniform sampler2D uTrain, uOcc;
  uniform vec2 uTrainY;
  uniform float uTrainX, uTrainLen;
  #endif
  varying vec2 vUv;
  ${common}

  void main() {
    vec2 st = vec2(vUv.x, 1.0 - vUv.y);          // screen, top-down
    float yb = vUv.y;                             // screen, from the bottom
    float stray = 0.0;
    // a rising sheet: above its edge only a few scanline rows run ahead of it
    if (uEdge < 1.2) {
      float band = 0.075;
      if (yb > uEdge) {
        float k = (yb - uEdge) / band;
        if (k > 1.0) discard;
        float row = floor(gl_FragCoord.y / (3.0 * uDpr));
        if (mod(row, 2.0) < 1.0) discard;
        float r1 = hash(vec2(row, 3.1));
        float r2 = hash(vec2(row, 9.7 + floor(uTime * 10.0)));
        float len = (1.0 - k) * (1.0 - k) * (0.12 + 0.88 * r2);
        if (abs(st.x - r1) > len * 0.65) discard;
        stray = 1.0 - k;
      }
    }

    vec2 sc = st + vec2(0.0, uShift);
    float sa = uRes.x / uRes.y, ia = uImg.x / uImg.y;
    vec2 span = (sa > ia ? vec2(1.0, ia / sa) : vec2(sa / ia, 1.0)) / uZoom;
    vec2 base = uCenter + (sc - 0.5) * span;
    float d = texture2D(uDepth, base).r;
    vec2 off = (d - uPivot) * uPar * span;
    d = texture2D(uDepth, base + off).r;
    off = (d - uPivot) * uPar * span;
    vec2 uv = base + off;
    uv = uDollyC + (uv - uDollyC) / (1.0 + uDolly * d);
    // mip choice from the smooth, undisplaced coordinates: the parallax makes uv jump between
    // neighbouring pixels at depth edges, and plain sampling would pick a tiny mip there (1px seams)
    vec2 gx = dFdx(base), gy = dFdy(base);

    vec3 col = textureGrad(uTex, uv, gx, gy).rgb;
    float r = abs(d - uFocus) * uBlur;
    if (r > 0.00035) {
      vec3 acc = col;
      float j = hash(gl_FragCoord.xy) * 6.283;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 2.39996 + j;
        float rr = r * sqrt((float(i) + 0.5) / 8.0);
        acc += textureGrad(uTex, uv + vec2(cos(a), sin(a) * ia) * rr, gx, gy).rgb;
      }
      col = acc / 9.0;
    }

    #ifdef TRAIN
    if (uv.y > uTrainY.x && uv.y < uTrainY.y) {
      float v = (uv.y - uTrainY.x) / (uTrainY.y - uTrainY.x);
      float u = (uv.x - uTrainX) / uTrainLen;
      if (u > 0.0 && u < 1.0) {
        vec4 t = textureLod(uTrain, vec2(u, v), 0.0);
        float occ = textureLod(uOcc, vec2(uv.x, v), 0.0).r;
        col = mix(col, t.rgb, t.a * (1.0 - occ));
      }
    }
    #endif

    // grade toward the reference: deep blacks, a touch less exposure
    col = max(col - uGrade.z, 0.0) / (1.0 - uGrade.z);
    col = pow(max(col, 0.0), vec3(uGrade.y)) * uGrade.x;
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, uGrade.w);

    // level-crossing lamps: switch painted ones off, light the dark ones
    for (int i = 0; i < 4; i++) {
      vec4 L = uLamp[i];
      if (L.z <= 0.0) continue;
      float dist = length((uv - L.xy) * vec2(1.0, 1.0 / ia)) / L.z;
      float core = smoothstep(1.0, 0.4, dist);
      float halo = exp(-dist * dist * 0.18);
      if (L.w < 0.0) col *= mix(1.0, 0.2, core * -L.w);
      else col += vec3(1.0, 0.1, 0.07) * (core * 1.1 + halo * 0.35) * L.w;
    }
    // neon that stutters now and then
    for (int i = 0; i < 3; i++) {
      vec4 R = uFlick[i];
      if (R.z <= R.x) continue;
      vec2 q = (uv - R.xy) / (R.zw - R.xy);
      if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
      float ep = step(0.8, noise(vec2(uTime * 0.55 + float(i) * 7.0, float(i))));
      float f = ep * step(0.45, hash(vec2(floor(uTime * 22.0), float(i) + 1.0)));
      float lum = max(col.r, max(col.g, col.b));
      col *= 1.0 - f * 0.8 * smoothstep(0.22, 0.55, lum);
    }
    // lit windows switch on and off, each one whole, each at its own pace
    #ifdef WINDOWS
    float wid = texture2D(uWin, uv).r * 255.0;
    if (wid > 0.5) {
      float h = hash(vec2(wid, 7.0));
      float phase = floor(uTime * (0.035 + h * 0.09) + h * 9.0);
      float off = 1.0 - step(0.13, hash(vec2(wid, phase)));
      float lit = smoothstep(0.12, 0.32, dot(col, vec3(0.299, 0.587, 0.114)));
      col *= 1.0 - off * lit * 0.55 * uWindows;
    }
    #endif
    // vapour
    for (int i = 0; i < 2; i++) {
      vec4 R = uSteam[i];
      if (R.z <= R.x) continue;
      vec2 q = (uv - R.xy) / (R.zw - R.xy);
      float m = smoothstep(0.0, 0.3, q.x) * smoothstep(1.0, 0.7, q.x) * smoothstep(1.0, 0.6, q.y) * smoothstep(0.0, 0.35, q.y);
      if (m <= 0.0) continue;
      vec2 p = vec2(q.x * 2.6, q.y * 1.8 + uTime * 0.16);
      float n = fbm(p + vec2(fbm(p * 1.3 - uTime * 0.05) * 0.8, 0.0));
      float s = smoothstep(0.42, 0.88, n) * m;
      col += (col * 0.7 + vec3(0.1, 0.095, 0.09)) * s * uSteamAmt;
    }
    // lamps, lanterns, headlights
    for (int i = 0; i < 3; i++) {
      vec4 G = uGlow[i];
      if (G.z <= 0.0) continue;
      float dist = length((uv - G.xy) * vec2(1.0, 1.0 / ia)) / G.z;
      col += uGlowC[i] * exp(-dist * dist * 2.2) * G.w;
    }
    // searchlights, with rain in the beam
    for (int i = 0; i < 2; i++) {
      vec4 B = uBeam[i];
      if (B.w <= 0.0) continue;
      vec2 dv = (uv - B.xy) * vec2(1.0, 1.0 / ia);
      vec2 dir = vec2(cos(B.z), sin(B.z));
      float along = dot(dv, dir);
      float across = abs(dv.x * dir.y - dv.y * dir.x);
      float width = 0.006 + max(along, 0.0) * 0.2;
      float cone = smoothstep(width, width * 0.15, across) * smoothstep(0.0, 0.01, along) * smoothstep(B.w, B.w * 0.25, along);
      float streak = noise(vec2(across * 1400.0, along * 26.0 - uTime * 9.0));
      col += vec3(0.7, 0.8, 1.0) * cone * (0.07 + 0.14 * streak) * uBeamAmt;
    }

    vec2 vq = (st - 0.5) * vec2(sa, 1.0);
    col *= 1.0 - 0.38 * smoothstep(0.3, 1.05, length(vq));
    col *= 1.0 - uDim;
    col += (hash(gl_FragCoord.xy + fract(uTime * 7.31) * 113.0) - 0.5) * 0.026;
    if (stray > 0.0) col = col * vec3(1.5, 0.3, 0.42) + vec3(0.16, 0.0, 0.03) * stray;
    if (uEdge < 1.0) col += vec3(1.0, 0.1, 0.25) * (1.0 - smoothstep(0.0, 2.2 / uRes.y, abs(yb - uEdge))) * 1.2;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------- holograms
export const spriteVert = /* glsl */ `
  uniform vec2 uPos, uSize;
  uniform float uKey;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec2 p = position.xy;
    p.x *= 1.0 + uKey * (0.5 - uv.y);
    gl_Position = projectionMatrix * vec4(uPos + p * uSize, 0.0, 1.0);
  }
`;

export const gateFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec2 uOffG, uOffB;
  uniform float uTime, uOn, uAlpha, uDpr;
  varying vec2 vUv;
  ${common}
  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    float gs = floor(uTime * 5.0);
    float glitch = step(0.9, hash(vec2(gs, 1.0)));
    float sy = hash(vec2(gs, 2.0));
    uv.x += step(abs(uv.y - sy), 0.035) * glitch * (hash(vec2(gs, 3.0)) - 0.5) * 0.05;
    float r = texture2D(uTex, uv).r;
    float g = texture2D(uTex, uv + uOffG).g;
    float b = texture2D(uTex, uv + uOffB).b;
    vec3 bl = texture2D(uTex, uv, 4.5).rgb;
    float m = max(r, max(g * 0.95, b * 0.85));
    float halo = max(bl.r, max(bl.g, bl.b) * 0.55);
    float line = step(0.4, fract(gl_FragCoord.y / (3.0 * uDpr)));
    float rowj = hash(vec2(floor(uv.y * 120.0), 5.0));
    float rev = smoothstep(rowj * 0.25, rowj * 0.25 + 0.04, uOn * 1.3 - uv.y);
    float flick = 0.93 + 0.07 * sin(uTime * 57.0) * sin(uTime * 5.3);
    vec3 red = vec3(1.0, 0.035, 0.12);
    vec3 c = red * m * (0.1 + 0.95 * line) * 1.05 + red * halo * 0.26 + vec3(1.0, 0.4, 0.45) * m * line * 0.07;
    gl_FragColor = vec4(c * uAlpha * flick * rev, 1.0);
  }
`;

// the moth: two wing halves hinged at the body, flapping in perspective
export const mothVert = /* glsl */ `
  uniform vec2 uPos;
  uniform float uSize, uRot, uFlap;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vUv = uv;
    vec2 p = position.xy;
    float w = smoothstep(0.0, 0.05, abs(p.x));
    float a = uFlap * w;
    vec3 q = vec3(p.x * cos(a), p.y, abs(p.x) * sin(a));
    float persp = 1.0 / (1.0 - q.z * 0.45);
    vec2 xy = q.xy * persp;
    float c = cos(uRot), s = sin(uRot);
    xy = vec2(c * xy.x - s * xy.y, s * xy.x + c * xy.y);
    vShade = mix(1.0, cos(a) * 0.65 + 0.35, w);
    gl_Position = projectionMatrix * vec4(uPos + xy * uSize, 0.0, 1.0);
  }
`;

export const mothHoloFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uAlpha, uDpr, uTime;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    vec4 t = texture2D(uTex, uv);
    vec4 b = texture2D(uTex, uv, 2.2);
    float halo = texture2D(uTex, uv, 5.0).a;
    float lum = dot(t.rgb, vec3(0.35, 0.45, 0.2));
    float lumB = dot(b.rgb, vec3(0.35, 0.45, 0.2));
    float edge = clamp(abs(t.a - b.a) * 3.2, 0.0, 1.0);             // the silhouette, as a drawn line
    float detail = clamp((lum - lumB) * 3.4, 0.0, 1.0) * t.a;         // the wing pattern
    float e = edge * 1.25 + detail * 1.15 + t.a * (0.06 + 0.1 * lum);
    float line = step(0.4, fract(gl_FragCoord.y / (3.0 * uDpr)));
    vec3 red = vec3(1.0, 0.035, 0.12);
    vec3 c = red * e * (0.14 + 0.95 * line) * vShade + red * halo * 0.1;
    gl_FragColor = vec4(c * uAlpha, 1.0);
  }
`;

export const mothRealFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uAlpha;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vec4 t = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y));
    gl_FragColor = vec4(t.rgb * vShade * 0.75 * uAlpha, t.a * uAlpha);   // the texture is premultiplied
  }
`;

// ---------------------------------------------------------------- rain
export const rainVert = /* glsl */ `
  attribute vec4 aDrop;
  uniform float uTime, uAspect, uAmount, uH;
  varying vec2 vQ, vS;
  varying float vA;
  void main() {
    float layer = aDrop.w;
    float speed = mix(0.5, 1.8, layer) * (0.85 + 0.3 * aDrop.z);
    float y = fract(aDrop.y - uTime * speed);
    float x = fract(aDrop.x - uTime * speed * 0.05 + y * 0.03);
    float len = mix(0.018, 0.09, layer * layer);
    float wid = mix(1.0, 2.6, layer) * 1.6 / uH;
    vec2 c = vec2((x - 0.5) * uAspect, y - 0.5);
    vec2 dir = normalize(vec2(0.055, -1.0));
    vec2 n = vec2(-dir.y, dir.x);
    vec2 p = c + n * position.x * wid + dir * position.y * len;
    vQ = position.xy;
    vS = vec2(c.x / uAspect + 0.5, 0.5 - c.y);
    vA = step(fract(aDrop.z * 7.13), uAmount) * mix(0.18, 0.75, layer);
    gl_Position = projectionMatrix * vec4(p, 0.0, 1.0);
  }
`;

export const rainFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uLight;
  uniform vec2 uLCenter, uLSpan;
  uniform vec4 uHolo;
  uniform float uHoloAmt;
  varying vec2 vQ, vS;
  varying float vA;
  void main() {
    if (vA <= 0.0) discard;
    float across = exp(-vQ.x * vQ.x * 10.0);
    float along = smoothstep(-0.5, -0.05, vQ.y) * smoothstep(0.5, 0.2, vQ.y);
    vec3 light = texture2D(uLight, uLCenter + (vS - 0.5) * uLSpan).rgb;
    vec3 c = vec3(0.3, 0.34, 0.42) * 0.3 + light * 1.7;
    vec2 hc = (uHolo.xy + uHolo.zw) * 0.5, hs = max((uHolo.zw - uHolo.xy) * 0.5, vec2(1e-4));
    vec2 hq = (vS - hc) / hs;
    c += vec3(1.0, 0.1, 0.24) * uHoloAmt * exp(-dot(hq, hq) * 0.9);
    gl_FragColor = vec4(c * across * along * vA, 1.0);
  }
`;

// ---------------------------------------------------------------- the last train, full frame
export const trainFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uX, uLen, uH, uY, uAspect, uBlur;
  varying vec2 vUv;
  void main() {
    vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
    float u = (p.x - uX) / uLen;
    float v = 1.0 - (p.y - (uY - uH * 0.5)) / uH;
    if (v < 0.0 || v > 1.0) discard;
    vec4 acc = vec4(0.0);
    for (int i = 0; i < 11; i++) {
      float uu = u + (float(i) / 10.0 - 0.5) * uBlur;
      if (uu >= 0.0 && uu <= 1.0) { vec4 t = texture2D(uTex, vec2(uu, v)); acc += vec4(t.rgb * t.a, t.a); }
    }
    acc /= 11.0;
    if (acc.a < 0.003) discard;
    gl_FragColor = acc;                 // premultiplied
  }
`;

// a soft additive light (headlights, hologram spill)
export const flareFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vUv;
  void main() {
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    float a = exp(-d * d * 4.0) * 0.8 + exp(-d * d * 40.0) * 0.6;
    gl_FragColor = vec4(uColor * a * uAlpha, 1.0);
  }
`;
