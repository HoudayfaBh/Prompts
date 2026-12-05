// The library's top band: a night meadow seen from straight above, a
// photograph made to live in a shader (no video). Soft gusts roll across as
// lighter bands, the grass in them leaning a few pixels, tufts out of step;
// the grass leans away from the pointer and springs back. Fireflies drift
// above, blink, slide away from the pointer and light the grass beneath.
// Phones get fewer fireflies. Without WebGL the still shows (CSS).
import { root } from './catalog';
import { shaderBand } from './shaderband';
import { fireflyTint, meadowFile, palette } from './palette';

const N = 12;
const WIND = 1;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes, uImg; uniform float uDpr, uTime, uWind;
uniform sampler2D uTex;
uniform vec3 uBrush; // x, y (CSS px), presence
uniform vec2 uVel;   // pointer velocity, px/s, eased
uniform vec3 uFF[${N}]; // fireflies: x, y (CSS px), glow
uniform vec3 uFC, uFH, uFL; // firefly core, halo, and the light they cast
uniform float uSheen;       // how bright the gusts catch the light
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 size = uRes / uDpr;
  float asp = size.x / size.y, ia = uImg.x / uImg.y, t = uTime;
  vec2 sc = asp > ia ? vec2(1., ia / asp) : vec2(asp / ia, 1.);
  sc /= 1.03; // a touch of room so displaced edges never sample past the picture
  vec2 px = sc / size;
  vec2 base = .5 + (fc / size - .5) * sc;

  // The breeze: broad soft gusts drifting across, slowly turning.
  vec2 w = normalize(vec2(1., .32 + .25 * sin(t * .041)));
  vec2 n = vec2(-w.y, w.x);
  vec2 qv = vec2(dot(fc, w), dot(fc, n));
  float g = noise(vec2(qv.x / 340. - t * .55, qv.y / 300.)) * .7 + noise(vec2(qv.x / 150. - t * .85, qv.y / 140. + 5.)) * .3;
  g = smoothstep(.34, .8, g) * uWind;

  // Tufts sway at their own phase, so the field moves as grass, not as a sheet.
  float clump = noise(fc / 26.) * 6.2832;
  float clump2 = noise(fc / 9. + 3.) * 6.2832;
  float sway = sin(t * 1.4 + clump + qv.x * .006) * .7 + sin(t * 2.3 + clump2) * .3;
  vec2 off = (n * sway * (.4 + 2.2 * g) + w * g * (3.4 + 1.2 * sin(t * .9 + clump))) * uWind;

  // The pointer: the grass leans away from it, pressed a little, and lets go.
  vec2 dv = fc - uBrush.xy;
  float dl = length(dv);
  float f = exp(-dl * dl / (105. * 105.)) * uBrush.z;
  off -= (dl > .5 ? dv / dl : vec2(0.)) * f * 9.;
  float sp = length(uVel);
  off -= (sp > 1. ? uVel / sp : vec2(0.)) * f * min(sp / 600., 1.) * 6.;

  vec3 col = texture(uTex, base - off * px).rgb;
  // A faint sheen where the gusts lean the grass; the pressed grass in shade.
  float sheen = g * (.6 + .4 * noise(vec2(qv.x / 110., qv.y / 16.)));
  col *= 1. + sheen * uSheen - (1. - g) * .05 * uWind - f * .22 + f * (1. - f) * .25;

  // Fireflies: a small bright core, a soft halo, and their light on the grass.
  vec3 glow = vec3(0.);
  for (int i = 0; i < ${N}; i++) {
    vec2 d = fc - uFF[i].xy;
    float r2 = dot(d, d);
    float a = uFF[i].z;
    glow += a * (uFC * exp(-r2 / 5.) + uFH * (exp(-r2 / 70.) * .4 + exp(-r2 / 700.) * .08));
    col += col * uFL * a * exp(-r2 / 3600.) * .38;
  }
  o = vec4(col + glow, 1.);
}`;

export function createMeadow(el: HTMLElement): boolean {
  const B = shaderBand(el, FRAG, ['uRes', 'uImg', 'uDpr', 'uTime', 'uWind', 'uTex', 'uBrush', 'uVel', 'uFF', 'uFC', 'uFH', 'uFL', 'uSheen']);
  if (!B) return false;
  const { g, U, canvas } = B;
  const n = matchMedia('(max-width: 760px)').matches ? 7 : N;
  let ready = false;
  const ff = new Float32Array(N * 3);
  const flies = Array.from({ length: n }, () => ({
    hx: .04 + Math.random() * .92, hy: .1 + Math.random() * .72,
    a: Array.from({ length: 4 }, () => Math.random() * Math.PI * 2),
    blink: .14 + Math.random() * .2, phase: Math.random() * 10, px: 0, py: 0,
  }));
  let prev = 0;
  B.frame = (t, p) => {
    if (!ready) return;
    const dt = prev ? Math.min(.05, t - prev) : 1 / 60;
    prev = t;
    flies.forEach((f, i) => {
      let x = f.hx * B.w + Math.sin(t * .13 + f.a[0]) * 70 + Math.sin(t * .29 + f.a[1]) * 26;
      let y = f.hy * B.h + Math.sin(t * .11 + f.a[2]) * 34 + Math.sin(t * .23 + f.a[3]) * 14;
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
      const want = p.z * Math.max(0, 1 - d / 170) * 80;
      const k = 1 - Math.exp(-dt * 1.8);
      f.px += ((d > 1 ? dx / d : 0) * want - f.px) * k;
      f.py += ((d > 1 ? dy / d : 0) * want - f.py) * k;
      x += f.px; y += f.py;
      const b = .5 + .5 * Math.sin(t * f.blink * 6.2832 + f.phase);
      ff.set([x, y, .15 + .85 * Math.pow(b, 2.2)], i * 3);
    });
    g.uniform2f(U.uRes, canvas.width, canvas.height);
    g.uniform1f(U.uDpr, canvas.width / B.w);
    g.uniform1f(U.uTime, t);
    g.uniform1f(U.uWind, WIND);
    g.uniform3f(U.uBrush, p.x, p.y, p.z);
    g.uniform2f(U.uVel, p.vx, p.vy);
    g.uniform3fv(U.uFF, ff);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
  const im = new Image();
  im.onload = () => {
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, im);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.uniform1i(U.uTex, 0);
    g.uniform2f(U.uImg, im.naturalWidth, im.naturalHeight);
    const [fc, fh, fl] = fireflyTint();
    g.uniform1f(U.uSheen, palette === 'pastel' ? .1 : .32);
    g.uniform3fv(U.uFC, fc); g.uniform3fv(U.uFH, fh); g.uniform3fv(U.uFL, fl);
    ready = true;
    el.classList.add('band-on');
    if (B.still) B.redraw();
  };
  im.src = `${root}banners/${meadowFile()}`;
  return true;
}
