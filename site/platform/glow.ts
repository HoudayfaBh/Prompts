// The moving corner light, after the folio's: a broad sweep from just past
// one corner, through ice, aqua, turquoise and cerulean into marine and
// night, its edge slowly undulating, a deeper glow answering from the far
// corner. It leans and swells toward the cursor.
//
// One quad per lit panel, drawn at a fraction of the screen's resolution (the
// light is soft, so nothing is lost) and only while the panel is on screen.
// The panel keeps its CSS gradient underneath: no WebGL, no loss.
import { finePointer, reducedMotion } from './ui';
import { palette } from './palette';

// The light's stops, from the source out (?palette= trials recolour them).
const hex = (h: string) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(', ');
const STOPS: Record<string, string[]> = {
  '': ['#ebfbfb', '#dff6f6', '#a6e2e4', '#6bc8d9', '#308cb1', '#1c5b86', '#0f3c5c', '#0a1d2b', '#080808'],
  sunset: ['#fff4e4', '#ffe0b9', '#fbc49e', '#f7a383', '#709fad', '#3f7486', '#255c70', '#12303b', '#080808'],
  pastel: ['#ffffff', '#f9e6db', '#eadcf1', '#d4c7f4', '#a9b6e6', '#6f6aa6', '#403a68', '#201c33', '#080808'],
};
const RAMP = `vec3 ${STOPS[palette].map((c, i) => `c${i} = vec3(${hex(c)})`).join(', ')};`;
const FAR = { '': '.12, .435, .6', sunset: '.44, .62, .68', pastel: '.6, .72, .86' }[palette];

/** Shared GLSL: the folio sweep and its ramp, also used by the prompt field. */
export const SWEEP_GLSL = `
// 0 at the anchor, 1 at the rim of the ellipse, more beyond.
float sweepR(vec2 uv, vec2 A, vec2 R, float t) {
  // The light sways: its source wanders, it breathes, its edge rolls.
  A += vec2(.1 * sin(t * .32), .08 * cos(t * .26));
  vec2 d = (uv - A) / R;
  float a = atan(d.y, d.x);
  float l = length(d);
  float r = l * (1. + .1 * sin(t * .45));
  // The edge undulates; near the centre the angular terms fade, so no creases.
  r += (.08 * sin(a * 3. + t * .6) + .045 * sin(a * 6. - t * .44 + 1.7)) * smoothstep(.05, .45, l)
     + .045 * sin(uv.x * 4.1 - uv.y * 2.3 + t * .38);
  return r;
}
// The logo's glass from the light out: the stops of the CSS corner light.
vec3 lightRamp(float r) {
  ${RAMP}
  if (r < 0.) return mix(c1, c0, smoothstep(0., -.25, r));
  if (r < .12) return mix(c1, c2, r / .12);
  if (r < .24) return mix(c2, c3, (r - .12) / .12);
  if (r < .38) return mix(c3, c4, (r - .24) / .14);
  if (r < .52) return mix(c4, c5, (r - .38) / .14);
  if (r < .67) return mix(c5, c6, (r - .52) / .15);
  if (r < .82) return mix(c6, c7, (r - .67) / .15);
  if (r < 1.) return mix(c7, c8, (r - .82) / .18);
  return c8;
}`;

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uA, uR, uB;     // anchor, radii, far glow (0..1, y down)
uniform vec3 uM;             // cursor (0..1) and how present it is
out vec4 o;
${SWEEP_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes;
  // The light leans toward the cursor and opens a little wider.
  vec2 A = uA + (uM.xy - uA) * .16 * uM.z;
  vec2 R = uR * (1. + .1 * uM.z);
  vec3 col = lightRamp(sweepR(uv, A, R, uTime));
  // The far corner answers in marine.
  vec2 fb = (uv - uB - vec2(.08 * sin(uTime * .17), .09 * cos(uTime * .2))) / vec2(.75, .95);
  col += vec3(${FAR}) * .34 * exp(-dot(fb, fb) * 2.4);
  // Dither, so the long falloff never bands.
  col += (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 255.;
  o = vec4(col, 1.);
}`;

// Radii are sized from the panel's width, as the folio's light is on a
// 16:10 screen, so a short wide band still gets the same broad sweep.
const CORNERS: Record<string, { A: [number, number]; K: [number, number]; B: [number, number] }> = {
  br: { A: [0.98, 1.1], K: [0.95, 0.52], B: [-0.06, -0.14] },
  bl: { A: [0.02, 1.08], K: [1.05, 0.52], B: [1.04, -0.08] },
  tr: { A: [1.0, -0.12], K: [1.0, 0.5], B: [-0.04, 1.1] },
};
/** The corner for a panel this wide: data-glow, or data-glow-m on phones. */
export function cornerFor(host: HTMLElement, width: number, fallback = 'bl') {
  const key = (width < 600 && host.dataset.glowM) || host.dataset.glow || fallback;
  return CORNERS[key] ?? CORNERS.bl;
}
/** The sweep's radii in 0..1 of the panel, from its size in CSS px. */
export function sweepRadii(k: [number, number], w: number, h: number): [number, number] {
  return [Math.max(k[0] * w, 0.6 * h) / w, Math.max(k[1] * w, 0.95 * h) / h];
}

/** Light every element marked data-glow ("bl", "br" or "tr") inside root. */
export function lightAll(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-glow]:not(.is-field)').forEach((el) => glow(el));
}

export function glow(host: HTMLElement) {
  if (host.querySelector(':scope > canvas.glow')) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'glow';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  host.prepend(canvas);

  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u('uRes'), uTime = u('uTime'), uM = u('uM'), uR = u('uR');
  const uA = u('uA'), uB = u('uB');
  let c = cornerFor(host, host.clientWidth);

  const fine = finePointer();
  const scale = fine ? 0.5 : 0.35;   // soft light: a fraction of the pixels is plenty
  const resize = () => {
    const r = host.getBoundingClientRect();
    canvas.width = Math.max(2, Math.round(r.width * scale));
    canvas.height = Math.max(2, Math.round(r.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    c = cornerFor(host, r.width);
    gl.uniform2f(uA, ...c.A);
    gl.uniform2f(uB, ...c.B);
    gl.uniform2f(uR, ...sweepRadii(c.K, r.width, r.height));
    draw();
  };

  /* The cursor, eased; the light follows it only while it is over the panel. */
  let mx = c.A[0], my = c.A[1], tx = mx, ty = my, mz = 0, tz = 0;
  if (fine) {
    const aim = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width;
      ty = (e.clientY - r.top) / r.height;
      tz = 1;
      wake();
    };
    host.addEventListener('pointerenter', aim);
    host.addEventListener('pointermove', aim);
    host.addEventListener('pointerleave', () => { tz = 0; wake(); });
  }

  const still = reducedMotion();
  const t0 = performance.now() - 30_000;
  let visible = false, raf = 0, last = 0;
  function draw(now = performance.now()) {
    mx += (tx - mx) * 0.06;
    my += (ty - my) * 0.06;
    mz += (tz - mz) * 0.05;
    gl!.uniform1f(uTime, still ? 30 : (now - t0) / 1000);
    gl!.uniform3f(uM, mx, my, mz);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (!canvas.classList.contains('on')) canvas.classList.add('on');
  }
  const frame = (now: number) => {
    raf = 0;
    if (!visible || document.hidden) return;
    // Phones: half rate is plenty for a light this slow.
    if (fine || now - last > 30) { draw(now); last = now; }
    const easing = Math.abs(tz - mz) > 0.002 || Math.abs(tx - mx) + Math.abs(ty - my) > 0.001;
    if (!still || easing) raf = requestAnimationFrame(frame);
  };
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(host);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
}
