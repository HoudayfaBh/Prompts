/**
 * The paper of the first screen is engine-turned, like the dials: five zones cut round one middle, lit from the side.
 * Nothing is drawn. Each groove has two sides, one towards the light and one away, so the pattern moves when the light does.
 */
export const ENGRAVING = /* glsl */`
uniform float uEng, uEngK, uEngTurn; uniform vec2 uEngC, uRes; uniform vec3 uEngLight; uniform vec4 uQuiet;
// One side or the other of a groove, and nothing at all once it is too fine to draw.
float side(float f, float w) { float x = fract(f) - .5, s = clamp(x / max(w, .02), -1., 1.) * clamp((.5 - abs(x)) / max(w, .02), 0., 1.); return s * smoothstep(.52, .20, w); }
vec4 engraving(vec2 w) {
  vec2 p = (w - uEngC) / uEngK; float r = length(p), px = length(fwidth(p)) * .7, a = atan(p.y, p.x); vec2 er = p / max(r, 1e-3), et = vec2(-er.y, er.x), L = uEngLight.xy;
  float lit = 0., sheen = 0.; vec2 g; float f, t = uEngTurn;
  if (r < 22.) { // Sunburst, waved.
    float N = 90., k = .62; f = (a + t) * N / 6.2831853 + .85 * sin(r * k); g = et * N / 6.2831853 / max(r, .5) + er * .85 * k * cos(r * k); float m = length(g); lit = side(f, px * m) * dot(g / m, L); sheen = pow(abs(dot(normalize(vec2(-g.y, g.x)), L)), 10.) * smoothstep(1.2, 4., r);
  } else if (r < 25.4) { // The minutes.
    float s = fract((a + t) * 60. / 6.2831853 + .5) - .5, five = step(abs(fract((a + t) * 12. / 6.2831853 + .5) - .5), .1), arc = abs(s) * 6.2831853 * r / 60.; lit = -smoothstep(.13 + five * .11 + px, .13 + five * .11, arc) * step(22.9, r) * step(r, mix(24.0, 24.6, five)) * .9; sheen = pow(abs(dot(et, L)), 7.) * .7;
  } else if (r < 47.) { // Barleycorn.
    float pitch = 1.35, N = 132., q = (r - 25.4) / pitch, k0 = floor(q), best = 9., bk = 0.; for (float j = -1.; j <= 1.; j++) { float k = k0 + j, d = q - k - .5 - .40 * cos(N * (a - t * .6) + 3.14159 * k); if (abs(d) < abs(best)) { best = d; bk = k; } }
    float sl = .40 * N * sin(N * (a - t * .6) + 3.14159 * bk) * pitch / r; g = normalize(er + et * sl); lit = clamp(best / max(px / pitch, .05), -1., 1.) * dot(g, L) * smoothstep(.42, .16, px / pitch); sheen = pow(abs(dot(vec2(-g.y, g.x), L)), 6.) * .6;
  } else if (r < 49.6) { f = (r - 47.) / .65; lit = side(f, px / .65) * dot(er, L); sheen = pow(abs(dot(et, L)), 8.);
  } else if (r < 96.) { // Long waves, out to the edge.
    float N = 288., k = .26; f = (a + t * .4) * N / 6.2831853 + 2. * sin(r * k); g = et * N / 6.2831853 / r + er * 2. * k * cos(r * k); float m = length(g); lit = side(f, px * m) * dot(g / m, L) * .72; sheen = pow(abs(dot(normalize(vec2(-g.y, g.x)), L)), 9.) * .85;
  } else return vec4(0);
  // The walls between the zones, and the rim.
  vec4 R = vec4(22., 25.4, 47., 49.6), e = smoothstep(vec4(px * 1.6), vec4(px * .4), abs(r - R)); lit += dot(e, vec4(1.)) * dot(er, L) * 1.1; float rim = smoothstep(96., 90., r);
  // It keeps away from the words.
  float y = gl_FragCoord.y / uRes.y, calm = smoothstep(uQuiet.x + .03, uQuiet.x - .11, y) * mix(.34, 1., smoothstep(uQuiet.z - .05, uQuiet.z + .09, y));
  float k = uEng * calm * rim, up = (max(lit, 0.) * .25 + sheen * .30) * k, down = max(-lit, 0.) * .115 * k;
  // What is written here goes through the film curve, which darkens the darkest: undo that, so that what is asked for is what is seen.
  float c = pow(up, 2.2); c = c < .04 ? sqrt(c / 6.25) : c + .04;
  return vec4(vec3(c), up + down);
}`;
