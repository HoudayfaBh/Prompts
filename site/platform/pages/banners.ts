// The banner lab: bands for the top of the library (a painted pond that
// ripples where you click, painted grass in a breeze, water caustics,
// reeded glass panels) with
// headline options to try on them: words, case, font.
// Not linked from the site; open /banners/.
import { initShell } from '../shell';
import { root } from '../catalog';
import { $, $$, reducedMotion } from '../ui';
import '../pages.css';
import '../banners.css';

initShell();

const still = reducedMotion();
const arrow = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10h11M11 5.5l4.5 4.5-4.5 4.5"/></svg>';
const COPY = `<div class="bn-copy">
  <h1 class="display" data-h></h1>
  <p><span class="l">Hero sections, landing pages and full websites made with AI.</span> <span class="l">Watch each one, copy its prompt, take the code.</span></p>
  <div class="actions"><a class="btn btn-primary btn-lg" href="${root}pricing/"><span>Get unlimited access</span>${arrow}</a></div>
</div>`;
for (const b of $$('.bn')) b.insertAdjacentHTML('beforeend', COPY);

// Short headlines, two lines each; the lit word is in <em>.
const HEADLINES = [
  ['Make the web', 'worth <em>staring</em> at.'],
  ['Real websites.', 'Real <em>prompts</em>.'],
  ['See it live.', 'Copy the <em>prompt</em>.'],
];

/* ---------- Headline: font and case ---------- */

// label, family, then for caps: weight, tracking, size; then for sentence
// case: weight, tracking. The three kept: free, with a hint of round.
type Font = [string, string, number, string, number, number, string];
const FONTS: Font[] = [
  ['Rubik', "'Rubik', sans-serif", 800, '-0.03em', 1, 600, '-0.025em'],
  ['Gabarito', "'Gabarito', sans-serif", 900, '-0.03em', 1, 600, '-0.025em'],
  ['Outfit', "'Outfit', sans-serif", 800, '-0.03em', 1, 600, '-0.025em'],
];
const page = $('.bn-page');
const fontBox = $('[data-fonts]');
fontBox.innerHTML = `<div class="case" role="group" aria-label="Headline">${HEADLINES.map((_h, i) => `<button type="button" data-head="${i}">${i + 1}</button>`).join('')}</div>`
  + `<div class="case" role="group" aria-label="Case"><button type="button" data-case="caps">CAPS</button><button type="button" data-case="sentence">Sentence</button></div>`
  + FONTS.map(([n, f], i) => `<button type="button" data-font="${i}" style="font-family:${f}">${n}</button>`).join('');
const slug = (n: string) => n.toLowerCase().replace(/\s+/g, '-');
let font = 0;
let caps = true;
let head = 0;
const apply = () => {
  const [n, f, cw, cl, cs, sw, sl] = FONTS[font];
  page.classList.toggle('caps', caps);
  const html = HEADLINES[head].map((l) => `<span class="l">${l}</span>`).join(' ');
  $$('[data-h]').forEach((h) => { h.innerHTML = html; });
  $$('[data-head]', fontBox).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.head === String(head))));
  page.style.setProperty('--hf', f);
  page.style.setProperty('--hw', String(caps ? cw : sw));
  page.style.setProperty('--hl', caps ? cl : sl);
  page.style.setProperty('--hs', String(caps ? cs : 1));
  $$('[data-font]', fontBox).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.font === String(font))));
  $$('[data-case]', fontBox).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.case === 'caps') === caps)));
  const u = new URL(location.href);
  if (font) u.searchParams.set('font', slug(n)); else u.searchParams.delete('font');
  if (head) u.searchParams.set('head', String(head + 1)); else u.searchParams.delete('head');
  if (caps) u.searchParams.delete('case'); else u.searchParams.set('case', 'sentence');
  history.replaceState(null, '', u);
};
fontBox.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const b = t.closest<HTMLElement>('[data-font]');
  const c = t.closest<HTMLElement>('[data-case]');
  const h = t.closest<HTMLElement>('[data-head]');
  if (h) head = Number(h.dataset.head);
  else if (b) font = Number(b.dataset.font);
  else if (c) caps = c.dataset.case === 'caps';
  else return;
  apply();
});
const qs = new URLSearchParams(location.search);
font = Math.max(0, FONTS.findIndex(([n]) => slug(n) === qs.get('font')));
caps = qs.get('case') !== 'sentence';
head = Math.min(HEADLINES.length - 1, Math.max(0, Number(qs.get('head') || 1) - 1));
apply();

/* ---------- Shared: pointer, visibility, one frame loop ---------- */

interface Band {
  el: HTMLElement;
  w: number;
  h: number;
  /** Pointer in band pixels; `on` while it is over the band. */
  p: { x: number; y: number; on: boolean; vx: number; vy: number };
  visible: boolean;
  frame?: (t: number, dt: number) => void;
  resize?: () => void;
}

const bands: Band[] = [];
function band(el: HTMLElement): Band {
  const b: Band = { el, w: el.clientWidth, h: el.clientHeight, p: { x: -9999, y: -9999, on: false, vx: 0, vy: 0 }, visible: false };
  let last = 0;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const now = performance.now();
    const dt = Math.max(8, now - last) / 1000;
    if (b.p.on && last) { b.p.vx = b.p.vx * 0.5 + ((x - b.p.x) / dt) * 0.5; b.p.vy = b.p.vy * 0.5 + ((y - b.p.y) / dt) * 0.5; }
    last = now;
    b.p.x = x; b.p.y = y; b.p.on = true;
  });
  el.addEventListener('pointerleave', () => { b.p.on = false; b.p.vx = b.p.vy = 0; last = 0; });
  new ResizeObserver(() => { b.w = el.clientWidth; b.h = el.clientHeight; b.resize?.(); }).observe(el);
  new IntersectionObserver(([en]) => { b.visible = en.isIntersecting; }, { rootMargin: '80px' }).observe(el);
  bands.push(b);
  return b;
}

let prev = performance.now();
const loop = (now: number) => {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  if (!document.hidden) for (const b of bands) if (b.visible && b.frame) b.frame(now / 1000, dt);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

/* ---------- WebGL: one full-band quad ---------- */

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

// The corner light, in the logo's colours: night, marine, cerulean, turquoise, aqua.
const LIGHT = `
vec3 ramp(float t) {
  t = clamp(t, 0., 1.);
  const float s[8] = float[8](0., .2, .38, .53, .67, .8, .91, 1.);
  const vec3 c[8] = vec3[8](vec3(.035, .035, .039), vec3(.039, .114, .169), vec3(.059, .235, .361), vec3(.11, .357, .525),
    vec3(.188, .549, .694), vec3(.42, .784, .851), vec3(.651, .886, .894), vec3(.875, .965, .965));
  for (int i = 0; i < 7; i++) if (t <= s[i + 1]) return mix(c[i], c[i + 1], (t - s[i]) / (s[i + 1] - s[i]));
  return c[7];
}
// p: x in [0, asp], y in [0, 1], y down. m: pointer (same units) and how present it is.
float field(vec2 p, float asp, float t, vec3 m) {
  float d = length((p - vec2(asp * 1.02, 1.12)) / vec2(asp * .95, 1.3));
  float v = pow(max(0., 1. - d), 1.6) * 1.05;
  vec2 b1 = vec2(asp * (.72 + .12 * sin(t * .21)), .3 + .22 * cos(t * .17));
  vec2 b2 = vec2(asp * (.88 + .08 * cos(t * .13)), .75 + .18 * sin(t * .19));
  vec2 b3 = vec2(asp * (.6 + .1 * sin(t * .11 + 2.)), .85 + .1 * cos(t * .23));
  v += .32 * exp(-dot(p - b1, p - b1) * 7.);
  v += .28 * exp(-dot(p - b2, p - b2) * 9.);
  v += .18 * exp(-dot(p - b3, p - b3) * 12.);
  v += m.z * .42 * exp(-dot(p - m.xy, p - m.xy) * 16.);
  v += .1 * exp(-dot(p + vec2(.1, .15), p + vec2(.1, .15)) * 3.);
  return v;
}`;

function gl(b: Band, frag: string) {
  const canvas = $<HTMLCanvasElement>('canvas', b.el);
  const g = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
  if (!g) return null;
  const sh = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s));
    return s;
  };
  const prog = g.createProgram()!;
  g.attachShader(prog, sh(g.VERTEX_SHADER, VERT));
  g.attachShader(prog, sh(g.FRAGMENT_SHADER, frag));
  g.linkProgram(prog);
  g.useProgram(prog);
  const buf = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(prog, 'a');
  g.enableVertexAttribArray(loc);
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  const dpr = () => Math.min(devicePixelRatio || 1, 1.5);
  const fit = () => {
    canvas.width = Math.round(b.w * dpr());
    canvas.height = Math.round(b.h * dpr());
    g.viewport(0, 0, canvas.width, canvas.height);
  };
  fit();
  b.resize = fit;
  const u = (n: string) => g.getUniformLocation(prog, n);
  return { g, u, dpr, draw: () => g.drawArrays(g.TRIANGLES, 0, 3), canvas };
}

/** A pointer that eases in and out, in shader units (x over height). */
function softPointer(b: Band) {
  const m = { x: 0, y: 0, z: 0 };
  return (dt: number) => {
    const k = 1 - Math.exp(-dt * 7);
    if (b.p.on) {
      if (m.z < 0.01) { m.x = b.p.x / b.h; m.y = b.p.y / b.h; }
      m.x += (b.p.x / b.h - m.x) * k;
      m.y += (b.p.y / b.h - m.y) * k;
    }
    m.z += ((b.p.on ? 1 : 0) - m.z) * (1 - Math.exp(-dt * 3));
    return m;
  };
}

/** A band drawn by one fragment shader, with the light and the pointer. */
function glass(sel: string, frag: string) {
  const b = band($(sel));
  const R = gl(b, frag);
  if (!R) return;
  const { g } = R;
  const U = Object.fromEntries(['uRes', 'uDpr', 'uTime', 'uMouse'].map((n) => [n, R.u(n)]));
  const pointer = softPointer(b);
  b.frame = (t, dt) => {
    const m = pointer(dt);
    g.uniform2f(U.uRes, R.canvas.width, R.canvas.height);
    g.uniform1f(U.uDpr, R.canvas.width / b.w);
    g.uniform1f(U.uTime, still ? 4 : t);
    g.uniform3f(U.uMouse, m.x, m.y, m.z);
    R.draw();
  };
}

const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uDpr, uTime; uniform vec3 uMouse;
out vec4 o;
${LIGHT}
// Words sit on the left: keep it quiet there.
float quiet(vec2 fc) { return mix(.5, 1., smoothstep(.12, .62, fc.x / uRes.x)); }`;

/* ---------- C: caustics (water) ---------- */
glass('[data-v="caustics"]', `${HEAD}
// Light through rippled glass, gathered into bright threads on the surface.
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.;
  vec2 i = p;
  float c = 1., inten = .005;
  for (int n = 0; n < 5; n++) {
    float tt = time * (1. - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 5.;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.);
}
void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float asp = uRes.x / uRes.y, t = uTime;
  vec2 p = fc / uRes.y;
  float v = field(p, asp, t, uMouse);
  float c = caustic(p * vec2(.9, 1.1) / 1.15, t * .32 + 23.);
  float c2 = caustic((p + .013) * vec2(.9, 1.1) / 1.15, t * .32 + 23.);
  vec3 col = ramp(v * .78);
  vec3 lightCol = mix(vec3(.42, .78, .85), vec3(.88, .97, .97), clamp(v, 0., 1.));
  col += lightCol * (c * .7 + c2 * .25) * (.12 + v * .95);
  o = vec4(col * quiet(fc), 1.);
}`);

/* ---------- D: reeded glass (vertical panels) ---------- */
{
  const b = band($('[data-v="reeded"]'));
  const R = gl(b, `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uDpr, uTime; uniform vec3 uMouse;
out vec4 o;
${LIGHT}
void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float asp = uRes.x / uRes.y;
  float fw = 30. * uDpr;
  float fi = floor(fc.x / fw), f = fract(fc.x / fw);
  // Each rib is a lens: what's behind is pulled across it and flipped.
  float k = (f - .5) * 2.;
  vec2 q = fc + vec2(-k * abs(k) * fw * 2.4, sin(fi * 1.7 + uTime * .3) * 3. * uDpr);
  float v = field(q / uRes.y, asp, uTime, uMouse);
  // Frost: lean toward the light at the rib's middle.
  v = mix(v, field(vec2((fi + .5) * fw, fc.y) / uRes.y, asp, uTime, uMouse), .35);
  vec3 col = ramp(v);
  col *= .72 + .28 * smoothstep(0., .06, f) * smoothstep(1., .94, f);
  col += exp(-pow((f - .2) * 14., 2.)) * .07 * (.4 + v);
  col += exp(-pow((f - .86) * 20., 2.)) * .03;
  col *= mix(.55, 1., smoothstep(.12, .62, fc.x / uRes.x));
  o = vec4(col, 1.);
}`);
  if (R) {
    const pointer = softPointer(b);
    const [uRes, uDpr, uTime, uMouse] = ['uRes', 'uDpr', 'uTime', 'uMouse'].map(R.u);
    b.frame = (t, dt) => {
      const m = pointer(dt);
      R.g.uniform2f(uRes, R.canvas.width, R.canvas.height);
      R.g.uniform1f(uDpr, R.canvas.width / b.w);
      R.g.uniform1f(uTime, still ? 4 : t);
      R.g.uniform3f(uMouse, m.x, m.y, m.z);
      R.draw();
    };
  }
}

/* ---------- A: the pond (painted, Higgsfield still) ---------- */
// A painted pond seen from above. The surface breathes a little; a pointer
// skimming it leaves faint rings, and a click drops a stone: rings run out
// from it, bending the painting under them, their crests drawn as thin
// broken lines of light like the ones painted on the water.
{
  const MAX = 12;
  const b = band($('[data-v="pond"]'));
  const R = gl(b, `#version 300 es
precision highp float;
uniform vec2 uRes, uImg; uniform float uDpr, uTime;
uniform sampler2D uTex;
uniform vec4 uRip[${MAX}]; // x, y (CSS px), age (s), strength
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 size = uRes / uDpr;
  float asp = size.x / size.y, ia = uImg.x / uImg.y, t = uTime;
  // Cover the band, held to the right where the light is.
  vec2 sc = asp > ia ? vec2(1., ia / asp) : vec2(asp / ia, 1.);
  sc /= 1.03;
  vec2 c = vec2(1. - sc.x * .5 - .012, .5);
  vec2 px = sc / size; // image uv per CSS px

  // The surface breathing: a slow, small drift of the reflections.
  vec2 off = vec2(noise(fc * .006 + vec2(t * .07, 0.)) - .5, noise(fc * .006 + vec2(4.1, t * .06)) - .5) * 3.2;

  // The rings: two or three crests running outward, never quite round,
  // fading as they spread.
  float H = 0.;
  vec2 S = vec2(0.);
  float lines = 0.;
  // The pond is seen at a slant, not from above: its painted wavelets run
  // long along AX (about 17 degrees up to the right) and are squashed across
  // it. Rings are measured on the water itself, so on screen they spread as
  // flattened ellipses in the same view.
  const vec2 AX = vec2(.956, -.292), AY = vec2(.292, .956);
  const float SQ = .5;
  for (int i = 0; i < ${MAX}; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.) continue;
    vec2 dv = fc - r.xy;
    vec2 pv = vec2(dot(dv, AX), dot(dv, AY) / SQ);
    float seed = float(i) * 3.7;
    float rad = r.z * 180.;
    // Wobble the circle (more as it grows): water is never a perfect ring.
    // Noise over the direction, so there is no seam around the circle.
    vec2 dir = pv / max(length(pv), 1.);
    float d = length(pv) + (noise(dir * 1.4 + seed) - .5) * min(18., rad * .1) + (noise(fc * .025 + seed) - .5) * 6.;
    float x = d - rad;
    float a = r.w * exp(-r.z * .8) * (1.2 / (1. + max(d, 0.) / 360.));
    float env = exp(-x * x / (46. * 46.)) * smoothstep(24., -8., x) * smoothstep(0., 50., d);
    float k = 6.2832 / 42.;
    float sw = sin(k * x);
    H += sw * env * a;
    S += (AX * dir.x + AY * dir.y * SQ) * cos(k * x) * env * a;
    // Thin broken lines of light on the crests, like the painted ones:
    // long strokes with gaps, thinner as the ring tires.
    float brk = smoothstep(.42, .62, noise(dir * 3. + vec2(seed, d * .012)));
    float thin = mix(.97, .88, min(a, 1.));
    lines += smoothstep(thin - .05, thin, sw) * env * min(a * 1.4, 1.) * brk;
  }
  vec2 uv = c + (fc / size - .5) * sc + (off + S * 11.) * px;
  vec3 col = texture(uTex, uv).rgb;
  float luma = dot(col, vec3(.3, .55, .15));
  // Soft shading: the near side of each crest a little lit, the far side dim.
  col *= 1. + smoothstep(.05, .35, H) * .07 - smoothstep(.05, .35, -H) * .11;
  vec3 ice = vec3(.86, .97, .98);
  col = mix(col, ice, clamp(lines, 0., 1.) * (.4 + .6 * smoothstep(.05, .45, luma)) * .8);
  // Words sit on the left (on a phone, at the bottom): keep it quiet there.
  float q = size.x < 760. ? mix(1., .45, smoothstep(.4, .9, fc.y / size.y)) : mix(.7, 1., smoothstep(.15, .55, fc.x / size.x));
  o = vec4(col * q, 1.);
}`);
  if (R) {
    const { g } = R;
    const U = Object.fromEntries(['uRes', 'uImg', 'uDpr', 'uTime', 'uTex', 'uRip'].map((n) => [n, R.u(n)]));
    const rips: { x: number; y: number; t: number; s: number }[] = [];
    const data = new Float32Array(MAX * 4);
    let clock = 0;
    let ready = false;
    const drop = (x: number, y: number, s: number, delay = 0) => {
      rips.push({ x, y, t: clock + delay, s });
      if (rips.length > MAX) rips.shift();
    };
    const local = (e: PointerEvent) => {
      const r = b.el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    // A click drops a stone: one ring, and a softer one just after.
    b.el.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('.bn-copy > *')) return;
      const [x, y] = local(e);
      drop(x, y, 1);
      drop(x, y, 0.55, 0.32);
    });
    // A pointer skimming the surface leaves faint rings behind it.
    let lx = -1e4, ly = -1e4;
    b.el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const [x, y] = local(e);
      if (Math.hypot(x - lx, y - ly) > 90) { drop(x, y, 0.3); lx = x; ly = y; }
    });
    b.el.addEventListener('pointerleave', () => { lx = ly = -1e4; });

    const img = new Image();
    img.onload = () => {
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, g.createTexture());
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, img);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.uniform1i(U.uTex, 0);
      g.uniform2f(U.uImg, img.naturalWidth, img.naturalHeight);
      ready = true;
    };
    img.src = `${root}banners/pond.webp`;

    b.frame = (t, dt) => {
      clock += dt;
      if (!ready) return;
      data.fill(0);
      let i = 0;
      for (const r of rips) {
        const age = clock - r.t;
        if (age < 0 || age > 5) continue;
        data.set([r.x, r.y, age, r.s], i * 4);
        i++;
      }
      g.uniform2f(U.uRes, R.canvas.width, R.canvas.height);
      g.uniform1f(U.uDpr, R.canvas.width / b.w);
      g.uniform1f(U.uTime, still ? 4 : t);
      g.uniform4fv(U.uRip, data);
      R.draw();
    };
  }
}

/* ---------- B: grass (painted, Higgsfield still) ---------- */
// A man lying in deep blue grass, painted. A breeze comes from the upper
// left: soft gusts travel across the field, and where one passes the grass
// sways a pixel or two sideways and presses a little flatter, clumps
// slightly out of step, with a faint sheen drawn out along the wind. The pointer leans the grass the way it moves, then
// lets go. Only the picture's own strands move; the man, and a margin round
// him, never do.
{
  const b = band($('[data-v="grass"]'));
  const R = gl(b, `#version 300 es
precision highp float;
uniform vec2 uRes, uImg; uniform float uDpr, uTime;
uniform sampler2D uTex, uHold;
uniform vec3 uBrush; // x, y (CSS px), presence
uniform vec2 uVel;   // pointer velocity, px/s, eased
uniform float uWind; // breeze strength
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
  bool phone = size.x < 760.;
  vec2 area = phone ? vec2(size.x, size.y * .66) : size;
  float asp = area.x / area.y, ia = uImg.x / uImg.y, t = uTime;
  vec2 sc = asp > ia ? vec2(1., ia / asp) : vec2(asp / ia, 1.);
  sc /= 1.02;
  // Held to the right (on a phone, centred on the man).
  vec2 c = vec2(clamp(.74, sc.x * .5 + .01, 1. - sc.x * .5 - .01), .5);
  vec2 px = sc / area;
  vec2 base = c + (fc / area - .5) * sc;
  float free = 1. - texture(uHold, base).r;

  // Wind frame: w along the strands (toward the lower right), n across them.
  vec2 w = normalize(vec2(1., .42));
  vec2 n = vec2(-w.y, w.x);
  vec2 q = vec2(dot(fc, w), dot(fc, n)); // along, across

  // Gusts: broad soft patches drifting downwind, longer than they are wide.
  float g = noise(vec2(q.x / 420. - t * .16, q.y / 260.)) * .7 + noise(vec2(q.x / 190. - t * .27, q.y / 120. + 5.)) * .3;
  g = smoothstep(.38, .82, g);

  // Clumps: each band of strands sways at its own phase, so the field moves
  // as many tufts, not as one sheet.
  float clump = noise(vec2(q.x / 70., q.y / 26.)) * 6.2832;
  float swayA = sin(t * 1.35 + clump + q.x * .004);
  float press = .5 + .5 * sin(t * .9 + clump * .5);
  vec2 off = (n * swayA * (.35 + 1.5 * g) + w * g * press * 1.4) * uWind;

  // The pointer leans the grass the way it moves, and lets go.
  vec2 dv = fc - uBrush.xy;
  float f = exp(-dot(dv, dv) / (90. * 90.)) * uBrush.z;
  float sp = length(uVel);
  float push = min(sp / 700., 1.);
  off += (sp > 1. ? uVel / sp : vec2(0.)) * f * push * 2.6;

  vec3 col = texture(uTex, base - off * free * px).rgb;
  // A faint sheen where the gust bends the strands, drawn out along them.
  float sheen = uWind * g * (.55 + .45 * press) * (.6 + .4 * noise(vec2(q.x / 120., q.y / 14.)));
  col *= 1. + (sheen * .085 + f * push * .04) * free;
  // Words sit on the left (on a phone, at the bottom): keep it quiet there.
  float qz = phone ? 1. - .88 * smoothstep(area.y - 90., area.y + 20., fc.y) : mix(.74, 1., smoothstep(.12, .52, fc.x / size.x));
  o = vec4(col * qz, 1.);
}`);
  if (R) {
    const { g } = R;
    const U = Object.fromEntries(['uRes', 'uImg', 'uDpr', 'uTime', 'uTex', 'uHold', 'uBrush', 'uVel', 'uWind'].map((n) => [n, R.u(n)]));
    const pointer = softPointer(b);
    let clock = 0, moved = -1, loaded = 0, wind = 1;
    // Breeze strength, to try: Softer, Medium, Stronger.
    const windBox = $('[data-wind]');
    windBox.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-w]');
      if (!btn) return;
      wind = Number(btn.dataset.w);
      $$('[data-w]', windBox).forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
    });
    const vel = { x: 0, y: 0 };
    b.el.addEventListener('pointermove', () => { moved = clock; });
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
        loaded++;
      };
      im.src = src;
    };
    load(0, `${root}banners/grass.webp`, g.RGB, (im) => g.uniform2f(U.uImg, im.naturalWidth, im.naturalHeight));
    load(1, `${root}banners/grass-hold.png`, g.LUMINANCE);
    g.uniform1i(U.uTex, 0);
    g.uniform1i(U.uHold, 1);

    b.frame = (t, dt) => {
      clock += dt;
      if (loaded < 2) return;
      const m = pointer(dt);
      // Eased velocity, back to rest as soon as the pointer stops.
      const live = clock - moved < 0.06;
      const k = 1 - Math.exp(-dt * 6);
      vel.x += ((live ? b.p.vx : 0) - vel.x) * k;
      vel.y += ((live ? b.p.vy : 0) - vel.y) * k;
      g.uniform2f(U.uRes, R.canvas.width, R.canvas.height);
      g.uniform1f(U.uDpr, R.canvas.width / b.w);
      g.uniform1f(U.uTime, still ? 4 : t);
      g.uniform3f(U.uBrush, m.x * b.h, m.y * b.h, m.z);
      g.uniform2f(U.uVel, vel.x, vel.y);
      g.uniform1f(U.uWind, wind);
      R.draw();
    };
  }
}
