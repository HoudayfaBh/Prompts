// The library's second top band (?hero=grass): a man lying in long blue grass, painted. A light
// breeze comes from the upper left, the way the strands lean: soft gusts
// travel across the field, the strands sway a pixel or two and press a
// little flatter, clumps slightly out of step, with a faint sheen along the
// wind. The pointer leans the grass the way it moves, then lets go. The man,
// and a margin round him, never move (grass-hold.png).
// The same shader is tried out on /banners/ (B). Returns false without WebGL;
// the band then shows the still picture (CSS).
import { root } from './catalog';
import { shaderBand } from './shaderband';

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes, uImg; uniform float uDpr, uTime;
uniform sampler2D uTex, uHold;
uniform vec3 uBrush; // x, y (CSS px), presence
uniform vec2 uVel;   // pointer velocity, px/s, eased
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 size = uRes / uDpr;
  // On a phone the words sit at the bottom: the picture takes the top two
  // thirds, centred on the man, and fades to dark under the words.
  bool phone = size.x < 761.;
  vec2 area = phone ? vec2(size.x, size.y * .66) : size;
  float asp = area.x / area.y, ia = uImg.x / uImg.y, t = uTime;
  vec2 sc = asp > ia ? vec2(1., ia / asp) : vec2(asp / ia, 1.);
  sc /= 1.02;
  vec2 c = vec2(clamp(.74, sc.x * .5 + .01, 1. - sc.x * .5 - .01), .5);
  vec2 px = sc / area;
  vec2 base = c + (fc / area - .5) * sc;
  float free = 1. - texture(uHold, base).r;

  // Wind frame: w along the strands (toward the lower right), n across them.
  vec2 w = normalize(vec2(1., .42));
  vec2 n = vec2(-w.y, w.x);
  vec2 q = vec2(dot(fc, w), dot(fc, n));

  // Gusts: broad soft patches drifting downwind.
  float g = noise(vec2(q.x / 420. - t * .16, q.y / 260.)) * .7 + noise(vec2(q.x / 190. - t * .27, q.y / 120. + 5.)) * .3;
  g = smoothstep(.38, .82, g);

  // Clumps sway at their own phase, so the field moves as tufts, not a sheet.
  float clump = noise(vec2(q.x / 70., q.y / 26.)) * 6.2832;
  float swayA = sin(t * 1.35 + clump + q.x * .004);
  float press = .5 + .5 * sin(t * .9 + clump * .5);
  vec2 off = n * swayA * (.35 + 1.5 * g) + w * g * press * 1.4;

  // The pointer leans the grass the way it moves, and lets go.
  vec2 dv = fc - uBrush.xy;
  float f = exp(-dot(dv, dv) / (90. * 90.)) * uBrush.z;
  float sp = length(uVel);
  float push = min(sp / 700., 1.);
  off += (sp > 1. ? uVel / sp : vec2(0.)) * f * push * 2.6;

  vec3 col = texture(uTex, base - off * free * px).rgb;
  float sheen = g * (.55 + .45 * press) * (.6 + .4 * noise(vec2(q.x / 120., q.y / 14.)));
  col *= 1. + (sheen * .085 + f * push * .04) * free;
  // Words sit on the left (on a phone, at the bottom): keep it quiet there.
  float qz = phone ? 1. - .88 * smoothstep(area.y - 90., area.y + 20., fc.y) : mix(.74, 1., smoothstep(.12, .52, fc.x / size.x));
  o = vec4(col * qz, 1.);
}`;

export function createGrass(el: HTMLElement): boolean {
  const B = shaderBand(el, FRAG, ['uRes', 'uImg', 'uDpr', 'uTime', 'uTex', 'uHold', 'uBrush', 'uVel']);
  if (!B) return false;
  const { g, U, canvas } = B;
  let loaded = 0;
  B.frame = (t, p) => {
    if (loaded < 2) return;
    g.uniform2f(U.uRes, canvas.width, canvas.height);
    g.uniform1f(U.uDpr, canvas.width / B.w);
    g.uniform1f(U.uTime, t);
    g.uniform3f(U.uBrush, p.x, p.y, p.z);
    g.uniform2f(U.uVel, p.vx, p.vy);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
  const load = (unit: number, src: string, fmt: number, done?: (im: HTMLImageElement) => void) => {
    const im = new Image();
    im.onload = () => {
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(g.TEXTURE_2D, g.createTexture());
      g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
      g.texImage2D(g.TEXTURE_2D, 0, fmt, fmt, g.UNSIGNED_BYTE, im);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      done?.(im);
      if (++loaded === 2) { el.classList.add('band-on'); if (B.still) B.redraw(); }
    };
    im.src = src;
  };
  load(0, `${root}banners/grass.webp`, g.RGB, (im) => g.uniform2f(U.uImg, im.naturalWidth, im.naturalHeight));
  load(1, `${root}banners/grass-hold.png`, g.LUMINANCE);
  g.uniform1i(U.uTex, 0);
  g.uniform1i(U.uHold, 1);
  return true;
}
