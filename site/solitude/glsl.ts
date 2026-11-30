/** Every shader. Pictures are laid on the frame like a background-size: cover, so all
 *  positions inside a picture (its light, its horizon) are in picture coordinates, y down. */

export const quadVS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const noise = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.; a *= .5; } return s; }`;

/** Two pictures and the light between them. Scene A's light swells until B shows inside it:
 *  B's own lamps and windows come through the dark first, then everything else. */
export const sceneFS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
struct Pic { vec4 map; vec2 light; float horizon, stars, dark, film, quiet, wind, water; };
uniform sampler2D stillA, filmA, stillB, filmB;
uniform Pic A, B;
uniform float t, time, aspect, calm, streak;
uniform vec2 lean;
${noise}

vec3 night(vec2 s) {
  float d = length((s - vec2(.5, .55)) * vec2(1., .8));
  return mix(vec3(.013, .024, .034), vec3(.004, .007, .010), smoothstep(0., .8, d));
}

// Small fixed stars that twinkle one at a time.
float starfield(vec2 q, float cells, float keep, float seed) {
  vec2 g = q * cells, id = floor(g), f = fract(g) - .5;
  float h = hash(id + seed);
  if (h > keep) return 0.;
  vec2 at = (vec2(hash(id + seed + 7.1), hash(id + seed + 3.7)) - .5) * .7;
  float size = mix(.03, .075, pow(hash(id + seed + 1.3), 6.));
  float tw = .55 + .45 * sin(time * mix(.4, 1.7, hash(id + 9.2)) + h * 400.);
  float d = length(f - at);
  return (smoothstep(size, size * .25, d) + .10 * smoothstep(size * 6., 0., d)) * mix(.35, 1., tw) * mix(.35, 1., hash(id + 5.5));
}

vec3 look(sampler2D still, sampler2D film, Pic p, vec2 s, float zoom) {
  if (p.dark > .5) return night(s);
  vec2 q = p.map.xy + s * p.map.zw;                    // picture coordinates
  q = p.light + (q - p.light) / zoom;
  float near = smoothstep(p.horizon - .25, 1., q.y);    // the ground leans more than the sky
  q += lean * mix(.0035, .0115, near);
  if (calm < .5) {
    // gusts cross the meadow, heads of grass bend more the nearer they are
    float g = smoothstep(p.wind, p.wind + .16, q.y);
    if (g > 0.) {
      float gust = smoothstep(.25, .8, vn(vec2(q.x * 2.2 - time * .22, q.y * 1.5 + time * .05)));
      vec2 k = q * vec2(150., 64.);
      q += g * gust * vec2(sin(time * 1.5 + vn(k) * 6.3 + q.x * 14.), .35 * sin(time * 1.9 + vn(k + 40.) * 6.3)) * .0021;
    }
    float w = smoothstep(p.water, p.water + .10, q.y);
    if (w > 0.) q += w * vec2(sin(q.y * 210. - time * 1.25 + 3. * vn(vec2(q.x * 9., q.y * 30. - time * .5))) * .0019, sin(q.y * 95. - time * .8) * .0007);
  }
  vec3 c = texture(still, q).rgb;
  if (p.film > 0.) c = mix(c, texture(film, q).rgb, p.film);
  if (p.stars > 0.) {
    float sky = smoothstep(.045, .14, c.b - c.r) * smoothstep(p.horizon, p.horizon - .22, q.y) * (1. - smoothstep(.45, .7, c.g));
    if (sky > .002) {
      vec2 w = q * vec2(16. / 9., 1.);
      float k = starfield(w, 46., .30, 0.) * .85 + starfield(w, 84., .26, 40.) * .42 + starfield(w, 19., .16, 80.) * 1.1;
      vec2 hush = (s - vec2(.5, .385)) / vec2(.26, .16);
      k *= 1. - p.quiet * smoothstep(1., .45, length(hush));
      c += vec3(.74, .92, 1.) * k * sky * p.stars;
      if (streak > 0. && streak < 1.) {
        vec2 a = vec2(1.28, .10), d = normalize(vec2(-1., .34)), r = w - a;
        float along = dot(r, d), off = abs(dot(r, vec2(-d.y, d.x))), head = streak * .75;
        float tail = smoothstep(head - .24, head, along) * step(along, head);
        c += vec3(.85, .95, 1.) * tail * tail * smoothstep(.0016, 0., off) * sin(streak * 3.1416) * .9 * sky * p.stars;
      }
    }
  }
  return c;
}

vec2 onFrame(Pic p) { return (p.light - p.map.xy) / p.map.zw; }

void main() {
  vec2 s = vec2(uv.x, 1. - uv.y);
  float still = 1. - calm, breath = 1. + .006 * sin(time * .21) * still;
  if (t <= 0.) { o = vec4(look(stillA, filmA, A, s, 1.02 * breath), 1.); return; }
  if (t >= 1.) { o = vec4(look(stillB, filmB, B, s, 1.02 * breath), 1.); return; }

  vec3 a = look(stillA, filmA, A, s, (1.02 + .20 * t * t * still) * breath);
  vec3 b = look(stillB, filmB, B, s, (1.02 + .16 * (1. - t) * (1. - t) * still) * breath);
  float la = max(a.r, a.g) , lb = max(b.r * 1.1, b.g);
  if (calm > .5) { o = vec4(mix(a, b, smoothstep(0., 1., t)), 1.); return; }

  vec2 c = mix(onFrame(A), onFrame(B), smoothstep(.15, .85, t));
  vec2 d = (s - c) * vec2(aspect, 1.);
  float r = length(d);
  float n = fbm(s * vec2(aspect, 1.) * 2.6 + vec2(0., time * .05));
  float f = r * .46 + (n - .5) * .55 - smoothstep(.12, .9, lb) * .34;
  float th = mix(-.86, 1.32, t);
  float m = 1. - smoothstep(th - .34, th + .34, f);
  float edge = m * (1. - m) * 4., bell = sin(t * 3.14159);

  // the old picture holds its own light a little longer than its shadows
  float ma = mix(m, m * m, smoothstep(.2, .9, la));
  vec3 col = mix(a, b, ma);
  vec3 warm = vec3(1., .66, .26);
  col += warm * edge * bell * (.05 + .34 * la * la + .16 * lb + .10 * n) * exp(-r * .9);
  col += warm * bell * bell * .22 * exp(-r * 4.2);
  o = vec4(col, 1.);
}`;

/** Fireflies wander; sparks rise from the light. One draw call, no state. */
export const moteVS = `#version 300 es
in float i;
uniform float time, aspect, px, t, fliesA, fliesB, sparksA, sparksB, flow;
uniform vec2 fromA, fromB;
out float glow; out vec3 tint;
float h(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
void main() {
  float a = h(i), b = h(i + 91.), c = h(i + 37.), d = h(i + 53.), e = h(i + 71.);
  vec2 s; float size;
  if (i < 110.) {                                      // fireflies
    float tt = time * mix(.03, .09, b) + a * 60.;
    s = vec2(a + .07 * sin(tt * 2.3 + c * 9.) + .03 * sin(tt * 5.1 + d * 7.), mix(1.04, .34, pow(b, .8)) + .05 * sin(tt * 1.7 + c * 20.) + .02 * cos(tt * 4.3));
    float blink = pow(.5 + .5 * sin(time * mix(.5, 1.3, d) + c * 60.), 3.);
    float most = mix(fliesA, fliesB, smoothstep(.15, .85, t));
    glow = blink * step(e, most) * smoothstep(1.08, .95, s.y);
    size = mix(2.2, 6.5, pow(c, 4.)) ;
    tint = mix(vec3(1., .78, .34), vec3(1., .93, .55), d);
  } else {                                              // sparks
    float life = fract(time * mix(.05, .13, b) + a);
    vec2 from = t > mix(.2, .8, c) ? fromB : fromA;
    float most = t > mix(.2, .8, c) ? sparksB : sparksA;
    float reach = mix(.12, .5, d);
    s = from + vec2((sin(c * 40.) * .10 + sin(life * 4. + e * 9.) * .05) * (life + .12) / aspect * 1.6 + (e - .5) * .05, -life * reach);
    s += (s - from) * flow * .9 + vec2(sin(e * 50.), cos(a * 70.)) * flow * .22 * life;
    glow = sin(life * 3.1416) * min(1., step(e, most) + flow * .9) * mix(.5, 1., b);
    size = mix(1.4, 4.6, pow(e, 3.)) * (1. + flow);
    tint = mix(vec3(1., .56, .18), vec3(1., .86, .48), a);
  }
  gl_Position = vec4(s.x * 2. - 1., 1. - s.y * 2., 0., 1.);
  gl_PointSize = glow > .01 ? size * px * 3.2 : 0.;
}`;
export const moteFS = `#version 300 es
precision highp float;
in float glow; in vec3 tint; out vec4 o;
void main() { float r = length(gl_PointCoord - .5) * 2.;
  float k = (exp(-r * r * 26.) * 1.2 + exp(-r * r * 4.5) * .20) * smoothstep(1., .7, r) * glow;
  o = vec4(tint * k, 0.); }`;

export const brightFS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 texel;
void main() { vec3 c = vec3(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += texture(src, uv + (vec2(x, y) - .5) * texel * 2.).rgb;
  c *= .25; float l = max(c.r, c.g * .9);
  o = vec4(c * smoothstep(.42, 1., l), 1.); }`;
export const blurFS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 dir;
void main() { vec3 c = texture(src, uv).rgb * .1964; 
  c += (texture(src, uv + dir * 1.411).rgb + texture(src, uv - dir * 1.411).rgb) * .2969;
  c += (texture(src, uv + dir * 3.294).rgb + texture(src, uv - dir * 3.294).rgb) * .0945;
  c += (texture(src, uv + dir * 5.176).rgb + texture(src, uv - dir * 5.176).rgb) * .0104;
  o = vec4(c, 1.); }`;

/** Halation, a breathing lamp, vignette and film grain. */
export const finishFS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D src, halo, wide; uniform float time, aspect, swell, dim, glow; uniform vec2 res;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 c = texture(src, uv).rgb;
  float flick = 1. + .05 * sin(time * 2.3) + .035 * sin(time * 5.9 + 1.) + .02 * sin(time * 13.1);
  vec3 h = texture(halo, uv).rgb * .20 + texture(wide, uv).rgb * vec3(1., .74, .46) * .42;
  c += h * flick * glow * (1. + swell) * (1. - clamp(c, 0., 1.) * .7);
  c = mix(c, 1. - exp(-(c - .72) / .28) * .28, step(.72, c) * .6);   // a film shoulder, so light never clips flat
  vec2 q = uv - .5; float v = dot(q * vec2(min(aspect, 1.6) * .62, .92), q * vec2(min(aspect, 1.6) * .62, .92));
  c *= 1. - smoothstep(.10, .58, v) * .55;
  c *= mix(.66, 1., smoothstep(.0, .17, 1. - uv.y));
  c *= dim;
  float l = dot(c, vec3(.3, .6, .1));
  float g = hash(floor(gl_FragCoord.xy / max(1., res.y / 1300.)) + floor(time * 18.) * 17.13) - .5;
  c += g * mix(.030, .050, smoothstep(.0, .35, l)) * (1. - smoothstep(.5, 1., l) * .7);
  o = vec4(c, 1.);
}`;
