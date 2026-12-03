import * as THREE from 'three';
import { BRUSH, NOISE, STROKE_VERT, strokeGeometry, type StrokeSpec } from './stroke';
import { type Layout, type Rect } from './layout';

// Every layer of the painting, back to front. World units are screen heights, y down;
// three.js gets y up, so every mesh is placed at -y.

const VERT = /* glsl */ `
varying vec2 vUv; varying vec2 vW;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = vec2(w.x, -w.y); gl_Position = projectionMatrix * viewMatrix * w; }
`;

const COMMON = /* glsl */ `
uniform float uTime;
uniform vec2 uPtr;       // the hand, in world units
uniform float uPtrOn;
uniform float uZoom;     // 0 inside the painting .. 1 stepped back to the wall
uniform vec2 uPaper;     // the painting's size (width, height)
${NOISE}
`;

// sample a texture placed on a world rect (x, y, w, h), flipY=false
const RECT = /* glsl */ `vec2 inRect(vec2 p, vec4 r){ return (p - r.xy) / r.zw; }`;

export type Tex = Record<string, THREE.Texture>;

function plane(mat: THREE.Material, r: Rect, z: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.position.set(r.x + r.w / 2, -(r.y + r.h / 2), z); m.scale.set(r.w, r.h, 1);
  m.frustumCulled = false;
  return m;
}
const v4 = (r: Rect) => new THREE.Vector4(r.x, r.y, r.w, r.h);

export class World {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
  common = { uTime: { value: 0 }, uPtr: { value: new THREE.Vector2(-9, -9) }, uPtrOn: { value: 0 }, uZoom: { value: 0 }, uPaper: { value: new THREE.Vector2(1, 1) } };
  private layers: { mesh: THREE.Object3D; base: Rect; depth: number; anchor: number }[] = [];
  private mats: THREE.ShaderMaterial[] = [];
  ground!: THREE.ShaderMaterial;
  big!: { mat: THREE.ShaderMaterial; len: number; pts: [number, number][] };
  practice: { mat: THREE.ShaderMaterial; midY: number; pts: [number, number][]; hw: number[] }[] = [];
  works: { parts: { mat: THREE.ShaderMaterial; pts: [number, number][]; hw: number[] }[]; hover: { value: number }; fill: { value: number } }[] = [];
  kanji!: THREE.ShaderMaterial;
  dragon!: THREE.ShaderMaterial;
  seal!: THREE.ShaderMaterial;
  mount!: THREE.ShaderMaterial;
  alcove!: THREE.Mesh;
  mountMesh!: THREE.Object3D;
  frame = { top: 0, bot: 0, side: 0 }; // the mounting's extent around the painting
  quiet = new THREE.Vector4(0, 0, 0, 0); // where the hero's headline sits (centre, radii)

  constructor(private T: Tex, private L: Layout, public lite: boolean) {
    this.common.uPaper.value.set(L.A, L.H);
    this.build();
  }

  private mat(frag: string, uniforms: Record<string, THREE.IUniform>, vert = VERT, blend = true, clip = true) {
    // everything painted stays inside the paper, so the stepped-back scroll has clean edges
    if (clip) frag = frag.replace(/void main\(\)\s*\{/, 'void main_(){') + `
      void main(){ main_(); vec2 e = min(vW, uPaper - vW); gl_FragColor *= step(0., min(e.x, e.y)); }`;
    const m = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: COMMON + RECT + frag,
      uniforms: { ...this.common, ...uniforms }, transparent: true, depthTest: false, depthWrite: false,
      premultipliedAlpha: true, blending: blend ? THREE.CustomBlending : THREE.NoBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mats.push(m);
    return m;
  }

  private add(mesh: THREE.Object3D, base: Rect, depth = 1, anchor = 0) {
    mesh.renderOrder = this.layers.length;
    this.scene.add(mesh);
    this.layers.push({ mesh, base, depth, anchor });
    return mesh;
  }

  private build() {
    const { L, T } = this;
    const A = L.A;

    // ---------------------------------------------------------------- the alcove and the mounting
    const w = A;
    const side = w * 0.16, top = w * 0.78, bot = w * 0.52;
    this.frame = { top, bot, side };
    const span = L.H + top + bot;
    const Ha = span / 0.74;
    const aW = Ha * 1.7684;
    const aRect = { x: A / 2 - aW * 0.465, y: -top - Ha * 0.07, w: aW, h: Ha }; // the lamp's pool of light falls on the scroll
    this.alcove = this.add(plane(this.mat(/* glsl */ `
      uniform sampler2D tMap; uniform vec4 uRect; uniform vec4 uScroll;
      varying vec2 vUv; varying vec2 vW;
      void main(){
        vec3 c = texture2D(tMap, inRect(vW, uRect)).rgb;
        // the scroll's soft shadow on the plaster
        vec2 q = vW - vec2(.0, .0);
        vec2 lo = uScroll.xy + vec2(.06, .14) * uScroll.z, hi = uScroll.xy + uScroll.zw + vec2(.06, .1) * uScroll.z;
        vec2 dd = max(lo - q, q - hi);
        float sh = 1. - smoothstep(-.25 * uScroll.z, .5 * uScroll.z, max(dd.x, dd.y));
        c *= 1. - .55 * sh;
        gl_FragColor = vec4(c, 1.);
      }`, { tMap: { value: T.alcove }, uRect: { value: v4(aRect) }, uScroll: { value: new THREE.Vector4(-side, -top, w + side * 2, span) } }, VERT, false, false), aRect, 0), aRect, 1, 0) as THREE.Mesh;

    const mRect = { x: -side - w * 0.12, y: -top - w * 0.14, w: w + side * 2 + w * 0.24, h: span + w * 0.2 };
    this.mount = this.mat(/* glsl */ `
      uniform vec4 uM; // side, top, bot, width
      uniform float uH;
      varying vec2 vUv; varying vec2 vW;
      vec3 silk(vec2 p, vec3 base, float scale){
        float weft = .5 + .5 * sin(p.y * 900. * scale + vn(p * 40.) * 3.);
        float warp = .5 + .5 * sin(p.x * 760. * scale);
        float n = fbm(p * vec2(3., 18.));
        return base * (.86 + .1 * weft * warp + .14 * n);
      }
      void main(){
        float side = uM.x, top = uM.y, bot = uM.z, w = uM.w;
        vec2 p = vW;
        float x0 = -side, x1 = w + side, y0 = -top, y1 = uH + bot;
        float a = 0.;
        vec3 c = vec3(0.);
        // hanging cord to the nail
        float cord = 0.;
        {
          vec2 nail = vec2(w * .5, y0 - w * .1);
          vec2 l = vec2(x0 + w * .3, y0), r = vec2(x1 - w * .3, y0);
          float d1 = abs(dot(p - nail, normalize(vec2(nail.y - l.y, l.x - nail.x)))) , d2 = abs(dot(p - nail, normalize(vec2(nail.y - r.y, r.x - nail.x))));
          float along = step(nail.y, p.y) * step(p.y, y0);
          cord = along * (step(d1, w * .006) * step(l.x, p.x) * step(p.x, nail.x) + step(d2, w * .006) * step(nail.x, p.x) * step(p.x, r.x));
        }
        bool inMount = p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1;
        if (inMount) {
          a = 1.;
          float ich = w * .045, chu = w * .09;
          // middle border round the painting (chuberi), outer panels (ten above, chi below), gold strips (ichimonji)
          vec3 outer = silk(p, vec3(.15, .115, .085), 1.);
          vec3 mid = silk(p * 1.3, vec3(.27, .075, .05), 1.2);
          float pat = step(.55, vn(floor(p * 60.) + .5)) * .05;
          vec3 gold = vec3(.52, .4, .2) * (.8 + .3 * vn(p * 120.)) + pat;
          bool inMid = p.x > -chu && p.x < w + chu && p.y > -chu - ich && p.y < uH + chu + ich;
          c = inMid ? mid : outer;
          if (p.x > 0. && p.x < w && ((p.y > -ich && p.y < 0.) || (p.y > uH && p.y < uH + ich))) c = gold;
          // futai: two strips hanging in the upper panel
          float fx = abs(abs(p.x - w * .5) - w * .27);
          if (p.y < -chu - ich && fx < w * .045) c = mix(c, silk(p * 1.1, vec3(.13, .1, .075), 1.), .9) * (1. - .25 * step(w * .04, fx));
          // rod at the top, roller at the bottom
          if (p.y < y0 + w * .045) c = vec3(.07, .05, .04) * (.8 + .4 * smoothstep(y0, y0 + w * .045, p.y));
          // a little lifted light at the top, as from the lamp above
          c *= .82 + .3 * smoothstep(uH + bot, y0, p.y);
        }
        // roller with knobs
        float ry = y1 - w * .02, rr = w * .05;
        if (abs(p.y - ry) < rr && p.x > x0 - w * .1 && p.x < x1 + w * .1) {
          float k = (p.y - ry) / rr;
          bool knob = p.x < x0 || p.x > x1;
          vec3 wood = knob ? vec3(.04, .03, .025) + .12 * pow(1. - abs(k + .3), 6.) : vec3(.11, .065, .04) * (.7 + .3 * vn(vec2(p.x * 30., k * 3.)));
          c = wood * (1. - .5 * k * k); a = 1.;
        }
        c = mix(c, vec3(.06, .045, .035), cord); a = max(a, cord);
        gl_FragColor = vec4(c * a, a);
      }`, { uM: { value: new THREE.Vector4(side, top, bot, w) }, uH: { value: L.H } }, VERT, true, false);
    this.mountMesh = this.add(plane(this.mount, mRect, 0), mRect, 1, 0);

    // ---------------------------------------------------------------- ground: storm, ink, vermilion, storm again
    const gRect = { x: 0, y: 0, w: A, h: L.H };
    this.ground = this.mat(/* glsl */ `
      uniform sampler2D tStorm, tRed;
      uniform vec4 uStorm, uRed;
      uniform float uA, uH, uRedTop, uEndTop, uBleed, uGlow;
      varying vec2 vUv; varying vec2 vW;
      vec3 inkGround(vec2 p){
        float f = vn(p * vec2(1.4, 1.1) + 3.) * .65 + vn(p * vec2(2.9, 2.2) + 1.) * .35;
        float f2 = vn(p * vec2(9., 2.5) - 7.);
        vec3 c = mix(vec3(.026, .018, .017), vec3(.07, .045, .04), f * f);
        c += vec3(.03, .012, .01) * smoothstep(.55, .9, f2) * .6;
        return c;
      }
      void main(){
        vec2 p = vW;
        // all samples first (no texture reads inside branches)
        vec2 su = inRect(p, uStorm); su.x = 1. - su.x; // mirrored: the fire breaks behind the calligraphy
        vec3 storm = texture2D(tStorm, clamp(su, 0., 1.)).rgb;
        // the foot of the painting: the storm's lower clouds again
        vec3 endStorm = texture2D(tStorm, clamp(vec2(su.x, .42 + (p.y - uEndTop) / uStorm.w), 0., 1.)).rgb;
        vec3 red = texture2D(tRed, clamp(inRect(p, uRed), 0., 1.)).rgb;

        // the bands are evaluated only where they can show (branches on y are coherent and cheap)
        vec3 c = vec3(0.);
        float dis = 1.;
        if (p.y < 2.1) {
          // storm, with light that lives in its brightest breaks and comes to the hand
          float lum = dot(storm, vec3(.3, .55, .15));
          float hot = smoothstep(.35, .75, storm.r - storm.b);
          if (hot > 0.) storm += storm * hot * .22 * (.55 + .45 * sin(uTime * .7 + vn(p * 2.5 + uTime * .05) * 6.));
          if (uPtrOn > .002) {
            float dp = length((p - uPtr) * vec2(.7, 1.2)) + (vn(p * 3. - uTime * .08) - .5) * .12;
            storm += vec3(1., .3, .09) * exp(-dp * dp / .07) * .42 * uPtrOn * uGlow * (.35 + .65 * (1. - lum));
          }
          // the lower storm dissolves into ink, lit rims last
          dis = smoothstep(1.2, 1.95, p.y + lum * .35 + (vn(p * 3.) * .6 + vn(p * 7.) * .4 - .5) * .25);
          c = storm;
        }
        if (dis > 0.) c = mix(c, inkGround(p), dis);

        if (p.y > uRedTop - .6) {
          // vermilion rises with a bleeding edge
          float edge = uRedTop - uBleed + (fbm(vec2(p.x * 2.2, 1.)) - .5) * .16;
          float fib = vn(vec2(p.x * 38., p.y * 2.5)) * .65 + vn(vec2(p.x * 90., p.y * 5.)) * .35;
          float feather = smoothstep(edge - .03 - fib * (.08 + uBleed * .5), edge + .02, p.y);
          vec3 r = red * (.82 + .18 * vn(p * 4.));
          float rim = exp(-abs(p.y - edge - .01) / .012) * smoothstep(.0, .2, feather);
          r *= 1. - .35 * rim;
          r = mix(r * .55 + vec3(.06, 0., 0.), r, smoothstep(.0, .9, feather));
          c = mix(c, r, feather);
        }
        if (p.y > uEndTop - .2) {
          // and the storm comes back at the foot of the painting
          float eb = smoothstep(uEndTop - .05, uEndTop + .2, p.y + (vn(p * 3. + 9.) - .5) * .2);
          c = mix(c, endStorm * .78, eb);
        }

        // washi fibres everywhere
        float fibre = smoothstep(.6, .95, vn(vec2(p.x * 90., p.y * 14.) + vn(p * 8.) * 4.));
        c *= .95 + .06 * fibre;
        gl_FragColor = vec4(c, 1.);
      }`, {
      tStorm: { value: T.storm }, tRed: { value: T.red },
      uStorm: { value: v4(L.storm) },
      uRed: { value: v4(this.redRect()) },
      uA: { value: A }, uH: { value: L.H }, uRedTop: { value: L.redTop }, uEndTop: { value: L.endTop }, uBleed: { value: 0 }, uGlow: { value: 1 },
    }, VERT, false);
    this.add(plane(this.ground, gRect, 0), gRect);

    // ---------------------------------------------------------------- hero: calligraphy, clouds, the dragon
    this.kanji = this.mat(/* glsl */ `
      uniform sampler2D tMap; uniform vec4 uRect; uniform float uIn;
      varying vec2 vUv; varying vec2 vW;
      void main(){
        vec2 uv = vec2(vUv.x, 1. - vUv.y);
        float m = texture2D(tMap, uv).r;
        // written in: top to bottom, left to right, with a ragged front
        float k = uv.y * .75 + uv.x * .25 + (fbm(uv * 6.) - .5) * .18;
        float shown = smoothstep(k, k + .06, uIn * 1.25 - .05);
        float tex = fbm(uv * 26.);
        // black ink, with a wet sheen where it pooled
        vec3 col = vec3(.035, .024, .022) + vec3(.09, .07, .065) * smoothstep(.55, .9, tex) * smoothstep(.6, .95, m);
        float a = smoothstep(.04, .5, m) * shown;
        gl_FragColor = vec4(col * a, a);
      }`, { tMap: { value: T.callig }, uRect: { value: v4(L.kanji) }, uIn: { value: 0 } });
    this.add(plane(this.kanji, L.kanji, 0), L.kanji, 0.92, 0);

    const cloud = (map: THREE.Texture, r: Rect, k: number, flip = 0, tint = 1) => this.mat(/* glsl */ `
      uniform sampler2D tMap; uniform vec4 uRect; uniform float uK, uFlip, uTint, uPart; uniform vec4 uQuiet;
      varying vec2 vUv; varying vec2 vW;
      void main(){
        vec2 p = vW;
        // the hand parts the clouds: they swell away from it and thin where it rests
        // wider than tall, its edge torn by the clouds' own shapes, like wind blowing them open
        vec2 d = p - uPtr; float g = 0.;
        if (uPtrOn * uPart > .002) { float r = length(d * vec2(.72, 1.3)) + (vn(p * 3.5 + uTime * .12) * .6 + vn(p * 8. - uTime * .1) * .4 - .5) * .16; g = exp(-r * r / .05) * uPtrOn * uPart; }
        vec2 uv = vec2(vUv.x, 1. - vUv.y) - d * exp(-dot(d, d) / .04) * .55 * uPtrOn * uPart / uRect.zw;
        if (uFlip > .5) uv.y = 1. - uv.y;
        // slow boiling
        vec2 b = vec2(vn(uv * 3. + uK + uTime * .025), vn(uv * 3. + uK * 2. + 5.2 - uTime * .02)) - .5;
        uv += b * .012;
        vec4 t = texture2D(tMap, uv);
        float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
        float a = t.a * inside * smoothstep(1., .7, uv.y);
        float er = g > .001 ? g * (.45 + .7 * fbm(uv * 6. + uTime * .08)) : 0.;
        a = smoothstep(er * .85, er * .85 + .45, a) * a;
        vec3 c = t.rgb * uTint;
        vec2 qz = (vW - uQuiet.xy) / max(uQuiet.zw, vec2(1e-4));
        c *= 1. - .62 * exp(-dot(qz, qz) * 1.6) * step(1e-4, uQuiet.z);
        // lit from behind where the hand is
        c += vec3(.5, .13, .05) * g * .4 * (1. - t.a * .6);
        gl_FragColor = vec4(c * a, a);
      }`, { tMap: { value: map }, uRect: { value: v4(r) }, uK: { value: k }, uFlip: { value: flip }, uTint: { value: tint }, uPart: { value: 1 }, uQuiet: { value: this.quiet } });

    this.add(plane(cloud(T.cloudsA, L.cloudsBack, 1.3, 0, 0.78), L.cloudsBack, 0), L.cloudsBack, 0.9, 0);

    this.dragon = this.mat(/* glsl */ `
      uniform sampler2D tMap; uniform vec4 uRect; uniform float uIn;
      varying vec2 vUv; varying vec2 vW;
      void main(){
        vec2 uv = vec2(vUv.x, 1. - vUv.y);
        // the body breathes and undulates; the head stays steady
        float body = smoothstep(.3, 1., uv.x);
        uv.y += sin(uv.x * 7. - uTime * .8) * .012 * body;
        uv.x += sin(uv.y * 5. + uTime * .6) * .006 * body;
        uv.y += sin(uTime * .45) * .004;
        vec4 t = texture2D(tMap, uv);
        float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
        float a = t.a * inside * uIn;
        vec3 c = t.rgb;
        // light from the break in the storm behind him
        c += vec3(.25, .07, .03) * smoothstep(.6, 1., uv.x) * (1. - uv.y) * .5;
        gl_FragColor = vec4(c * a, a);
      }`, { tMap: { value: T.dragon }, uRect: { value: v4(L.dragon) }, uIn: { value: 0 } });
    this.add(plane(this.dragon, L.dragon, 0), L.dragon, 0.97, 0);

    this.add(plane(cloud(T.cloudsA, L.cloudsFront, 4.1, 0, 0.5), L.cloudsFront, 0), L.cloudsFront, 1.22, 0);
    for (const ws of L.wisps) this.add(plane(cloud(T.cloudsB, ws, ws.k * 3.7, ws.k % 2, 0.85), ws, 0), ws, ws.d, 0);

    // ---------------------------------------------------------------- the stroke that ends the storm
    {
      const g = strokeGeometry(L.big, 260);
      const m = this.strokeMat(L.big, g.length, /* glsl */ `
        vec3 b = brush();
        // dense where it pooled, a little brown and translucent where the brush ran thin
        float dens = fbm(vec2(vUv.y * 2.5, vUv.x * uLen * 1.6) + 4.);
        float sheen = b.y * .22 * smoothstep(.45, .85, fbm(vec2(vUv.y * 5., vUv.x * uLen * 2.)));
        vec3 ink = mix(vec3(.085, .06, .055), vec3(.026, .019, .018), smoothstep(.2, .7, dens + b.z * .5)) + sheen * vec3(.6, .55, .5);
        float a = b.x * (.9 + .1 * dens);
        gl_FragColor = vec4(ink * a, a);`);
      const mesh = new THREE.Mesh(g.geometry, m); mesh.frustumCulled = false;
      this.add(mesh, { x: 0, y: 0, w: 1, h: 1 });
      this.big = { mat: m, len: g.length, pts: g.points };
    }

    // ---------------------------------------------------------------- practice: the dragon passes, three vermilion strokes
    {
      const r = L.coil;
      const coil = this.mat(/* glsl */ `
        uniform sampler2D tMap; uniform vec4 uRect;
        varying vec2 vUv; varying vec2 vW;
        void main(){
          vec2 uv = vec2(vUv.x, 1. - vUv.y);
          uv.y += sin(uv.x * 6. - uTime * .7) * .012;
          vec4 t = texture2D(tMap, uv);
          float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
          float a = t.a * inside * .42;
          gl_FragColor = vec4(t.rgb * .7 * a, a);
        }`, { tMap: { value: T.coil }, uRect: { value: v4(r) } });
      this.add(plane(coil, r, 0), r, 0.62, r.y + r.h / 2 - 0.5);
    }
    for (const pr of L.practice) {
      const g = strokeGeometry(pr.spec, 160);
      const m = this.strokeMat(pr.spec, g.length, /* glsl */ `
        vec3 b = brush();
        vec3 ver = vec3(.84, .17, .09);
        float grain = fbm(vec2(vUv.x * uLen * 9., vUv.y * 4.));
        float body = fbm(vec2(vUv.x * uLen * 1.5, vUv.y * 1.2) + 2.);
        vec3 c = mix(vec3(.62, .09, .06), ver * 1.06, smoothstep(.25, .75, grain * .5 + body * .6));
        c = mix(c, vec3(.45, .05, .04), b.z * .7);
        c += b.y * .12 * vec3(1., .7, .6);
        c *= 1. + uHover * .15;
        float a = b.x;
        gl_FragColor = vec4(c * a, a);`, { uHover: { value: 0 } });
      const mesh = new THREE.Mesh(g.geometry, m); mesh.frustumCulled = false;
      this.add(mesh, { x: 0, y: 0, w: 1, h: 1 });
      this.practice.push({ mat: m, midY: pr.spec.pts.reduce((s, q) => s + q[1], 0) / pr.spec.pts.length, pts: g.points, hw: this.hwOf(pr.spec, g.points.length) });
    }

    // ---------------------------------------------------------------- work: three pictures inside three strokes
    for (const ws of L.workWisps) this.add(plane(cloud(T.cloudsB, ws, ws.k * 2.9, 0, 0.5), ws, 0), ws, ws.d, ws.y);
    const workTex = [T.w0, T.w1, T.w2];
    L.works.forEach((wk, i) => {
      // the picture sits a little larger than its rect, so the brush never runs off its edge
      const r = wk.rect, k = 1.08;
      const img = { x: r.x + r.w / 2 - (r.w * k) / 2, y: r.y + r.h / 2 - (r.h * k) / 2, w: r.w * k, h: r.h * k };
      const hover = { value: 0 }, fill = { value: 0 };
      const parts = wk.specs.map((spec) => {
        const g = strokeGeometry(spec, 180);
        const m = this.strokeMat(spec, g.length, /* glsl */ `
          vec3 b = brush();
          vec2 uv = inRect(vW, uImg);
          uv = .5 + (uv - .5) * (1. - uHover * .035);
          vec3 c = texture2D(tMap, clamp(uv, 0., 1.)).rgb;
          c *= .8 + uHover * .22;
          c = mix(c, c * .3, b.z * .75);
          float a = b.x;
          gl_FragColor = vec4(c * a, a);`, { tMap: { value: workTex[i] }, uImg: { value: v4(img) }, uHover: hover });
        m.uniforms.uFill = fill;
        const mesh = new THREE.Mesh(g.geometry, m); mesh.frustumCulled = false;
        this.add(mesh, { x: 0, y: 0, w: 1, h: 1 });
        return { mat: m, pts: g.points, hw: this.hwOf(spec, g.points.length) };
      });
      this.works.push({ parts, hover, fill });
    });

    // ---------------------------------------------------------------- vermilion: the tail dives through
    {
      const r = L.tail;
      const tail = this.mat(/* glsl */ `
        uniform sampler2D tMap; uniform vec4 uRect;
        varying vec2 vUv; varying vec2 vW;
        void main(){
          vec2 uv = vec2(vUv.x, 1. - vUv.y);
          float end = smoothstep(.35, 1., uv.y);
          uv.x += sin(uv.y * 6. - uTime * .9) * .018 * end;
          vec4 t = texture2D(tMap, uv);
          float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
          float a = t.a * inside;
          gl_FragColor = vec4(t.rgb * a, a);
        }`, { tMap: { value: T.tail }, uRect: { value: v4(r) } });
      this.add(plane(tail, r, 0), r, 0.85, r.y + r.h / 2 - 0.5);
    }
    this.add(plane(cloud(T.cloudsA, L.endBank, 7.7, 0, 0.7), L.endBank, 0), L.endBank, 1, 0);

    // ---------------------------------------------------------------- signature and seal
    {
      const r = L.sign;
      const sig = this.mat(/* glsl */ `
        uniform sampler2D tMap; uniform vec4 uRect;
        varying vec2 vUv; varying vec2 vW;
        void main(){ vec2 uv = vec2(vUv.x, 1. - vUv.y); float m = texture2D(tMap, uv).r * step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
          vec3 c = vec3(.9, .84, .74); gl_FragColor = vec4(c * m * .9, m * .9); }`, { tMap: { value: T.callig }, uRect: { value: v4(r) } });
      this.add(plane(sig, r, 0), r);
      this.seal = this.mat(/* glsl */ `
        uniform sampler2D tMap; uniform vec4 uRect; uniform float uPress;
        varying vec2 vUv; varying vec2 vW;
        void main(){
          // the seal comes down a little large and lands at its size; the paste spreads a touch on contact
          float s = mix(1.22, 1., smoothstep(0., .7, uPress));
          vec2 c = uRect.xy + uRect.zw * .5;
          vec2 uv = inRect(c + (vW - c) / s, uRect);
          vec4 t = texture2D(tMap, uv);
          float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
          // before it lands, only the stone's shadow; on contact the paste prints, full at once
          float landed = smoothstep(.66, .72, uPress);
          float a = t.a * inside * landed;
          float fresh = landed * (1. - smoothstep(.72, 1., uPress));
          vec3 col = t.rgb * (1. + fresh * .25);
          vec2 q = (vW - c) / uRect.zw;
          float sh = (1. - landed) * smoothstep(.0, .66, uPress) * .5 * smoothstep(.75 * s, .35, max(abs(q.x), abs(q.y)) * 2.);
          gl_FragColor = vec4(col * a, max(a, sh));
        }`, { tMap: { value: T.seal }, uRect: { value: v4(L.seal) }, uPress: { value: 0 } });
      this.add(plane(this.seal, L.seal, 0), L.seal);
    }
  }

  private redRect(): Rect {
    const { L } = this;
    const top = L.redTop - 0.4, h = L.endTop - top + 0.3, w = Math.max(L.A, h * 1.7684);
    return { x: (L.A - w) / 2, y: top, w, h: w / 1.7684 };
  }

  private hwOf(spec: StrokeSpec, n: number) {
    const w = spec.width, out: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), f = Math.min(w.length - 1 - 1e-6, t * (w.length - 1)), k = Math.floor(f), u = f - k, s = u * u * (3 - 2 * u);
      out.push((w[k] * (1 - s) + w[k + 1] * s) * 0.5);
    }
    return out;
  }

  private strokeMat(spec: StrokeSpec, len: number, body: string, extra: Record<string, THREE.IUniform> = {}) {
    const decl = Object.keys(extra).map((k) => {
      const v = extra[k].value;
      const ty = v instanceof THREE.Texture ? 'sampler2D' : v instanceof THREE.Vector4 ? 'vec4' : 'float';
      return `uniform ${ty} ${k};`;
    }).join('\n');
    return this.mat(`${BRUSH}\n${decl}\nvoid main(){\n${body}\n}`, {
      uP: { value: 0 }, uLen: { value: len }, uSeed: { value: spec.seed ?? 1 }, uDry: { value: spec.dry ?? 0.4 },
      uBristles: { value: spec.bristles ?? 100 }, uSplit: { value: spec.split ?? 0.6 }, uFill: { value: 0 }, ...extra,
    }, STROKE_VERT.replace('varying vec2 vW;', 'varying vec2 vW;'));
  }

  // distance from a world point to a stroke, in units of its half width (<1 = on it)
  static onStroke(px: number, py: number, s: { pts: [number, number][]; hw: number[] }, p = 1) {
    let best = 9;
    const n = Math.floor((s.pts.length - 1) * p);
    for (let i = 0; i <= n; i += 2) {
      const d = Math.hypot(px - s.pts[i][0], py - s.pts[i][1]) / s.hw[i];
      if (d < best) best = d;
    }
    return best;
  }

  /** place the parallax layers for the camera's current focus */
  update(viewTop: number, par: number) {
    for (const l of this.layers) {
      if (l.depth === 1) continue;
      const off = (viewTop - l.anchor) * (1 - l.depth) * par;
      l.mesh.position.y = -(l.base.y + l.base.h / 2 + off);
    }
  }

  view(top: number, height: number, cx: number, asp: number) {
    const w = height * asp;
    const c = this.camera;
    c.left = cx - w / 2; c.right = cx + w / 2; c.top = -top; c.bottom = -(top + height);
    c.updateProjectionMatrix();
  }

  /** the final framing: the whole scroll in the alcove */
  finalView(asp: number) {
    const { L } = this; const f = this.frame;
    const span = L.H + f.top + f.bot;
    const h = Math.max(span / 0.86, ((L.A + f.side * 2) / 0.4) / asp);
    const cy = -f.top + span / 2 + span * 0.01;
    // the scroll hangs a little right of centre, the words sit on the wall to its left
    const cx = L.A / 2 - h * asp * (L.narrow ? 0.26 : 0.07);
    return { top: cy - h / 2, height: h, left: cx - (h * asp) / 2 };
  }
}
