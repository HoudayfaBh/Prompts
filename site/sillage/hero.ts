// The opening: one flacon, eight ingredient tiles in an inclined orbit around it.
// Tiles behind the bottle are drawn first into a texture the glass refracts.
import * as THREE from 'three';
import { SCENTS, makeBottle, setLook, studioEnv, syncGlass } from './bottle';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const smooth = (t: number) => t * t * (3 - 2 * t);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

// Two tiles per scent: the material cut out on a tinted ground, and a photograph of its place.
const TILES = [
  { k: 't-iris', cut: true, ground: '#e4dfe8' }, { k: 't-rain', cut: false },
  { k: 't-vetiver', cut: true, ground: '#e6dfd2' }, { k: 't-smoke', cut: false },
  { k: 't-resin', cut: true, ground: '#efe3d2' }, { k: 't-salt', cut: false },
  { k: 't-fig', cut: true, ground: '#e3e5d6' }, { k: 't-leaf', cut: false },
];

const tileVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const tileFrag = /* glsl */ `
  uniform sampler2D uMap; uniform float uCut; uniform vec3 uGround; uniform vec3 uPaper;
  uniform float uHaze; uniform float uAlpha; uniform float uReady; uniform float uPx;
  varying vec2 vUv;
  float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  void main() {
    vec2 p = vUv - 0.5;
    float d = sdRR(p, vec2(0.5), 0.17);
    float a = 1. - smoothstep(-uPx, uPx, d);
    if (a <= 0.001) discard;
    vec3 c;
    if (uCut > 0.5) {
      vec4 m = texture2D(uMap, (vUv - 0.5) * 1.16 + 0.5);
      c = mix(uGround, m.rgb, m.a * uReady);
    } else {
      c = mix(uGround, texture2D(uMap, (vUv - 0.5) * 0.94 + 0.5).rgb, uReady);
    }
    c = mix(c, uPaper, uHaze);
    gl_FragColor = vec4(c, a * uAlpha);
    #include <colorspace_fragment>
  }`;

export function createHero(canvas: HTMLCanvasElement, o: { lite: boolean; src: (k: string) => string; paper: string }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dpr = o.lite ? Math.min(1.5, devicePixelRatio) : Math.min(2, devicePixelRatio);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NoToneMapping;
  const paper = new THREE.Color(o.paper);
  const paperLin = paper.clone().convertSRGBToLinear();

  const scene = new THREE.Scene();
  scene.background = paper;
  scene.environment = studioEnv(renderer, 'light');

  const cam = new THREE.PerspectiveCamera(26, 1, 1, 400);
  const SCALE = 1.4;

  // the flacon
  const bottle = makeBottle(SCENTS[0], o.lite);
  bottle.scale.setScalar(SCALE);
  scene.add(bottle);

  // a soft shadow and a glow of coloured light under it
  const blob = (inner: string, a: number) => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: a }));
  };
  const shadow = blob('rgba(40,28,20,1)', 0.22);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(12, 6, 1);
  scene.add(shadow);
  const glow = blob('rgba(255,255,255,1)', 0.0);
  glow.rotation.x = -Math.PI / 2;
  glow.scale.set(11, 7, 1);
  (glow.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending;
  scene.add(glow);

  // the tiles
  const loader = new THREE.TextureLoader();
  const tileGeo = new THREE.PlaneGeometry(1, 1);
  const tiles = TILES.map((t, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null }, uCut: { value: t.cut ? 1 : 0 }, uGround: { value: new THREE.Color(t.ground ?? '#d9d2c8') },
        uPaper: { value: paper.clone() }, uHaze: { value: 0 }, uAlpha: { value: 1 }, uReady: { value: 0 }, uPx: { value: 0.004 },
      },
      vertexShader: tileVert, fragmentShader: tileFrag, transparent: true, depthWrite: false,
    });
    loader.load(o.src(t.k), (tex) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; mat.uniforms.uMap.value = tex; mat.uniforms.uReady.value = 1; });
    const m = new THREE.Mesh(tileGeo, mat);
    m.renderOrder = 2;
    scene.add(m);
    return { m, mat, i, tilt: (i % 2 ? -1 : 1) * (0.05 + 0.04 * ((i * 7) % 3)), born: 0.08 * i };
  });


  // ------------------------------------------------------------ the trail the scent leaves
  // It rises from the left, passes behind the bottle and leaves at the top right.
  const BX = 5.5;
  const trailPts = (narrow: boolean) => (narrow
    ? [[-16, 6, 3], [-9, 7.5, 5], [-3, 8, 2], [1, 8.5, -7], [6, 10, -4], [11, 13, 2], [17, 17, 4]]
    : [[-40, -3, 2], [-27, 0.5, 6], [-13, 1.5, 4], [BX - 1, 2.6, -8], [BX + 10, 5.5, -4], [BX + 19, 10, 2], [BX + 32, 15, 4]]
  ).map(([x, y, z]) => new THREE.Vector3(x, y, z));
  let curve = new THREE.CatmullRomCurve3(trailPts(false), false, 'centripetal');
  const lineMat = new THREE.LineBasicMaterial({ color: '#1f1916', transparent: true, opacity: 0.16, depthWrite: false });
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(240)), lineMat);
  scene.add(line);

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, samples: 0 });

  // ------------------------------------------------------------ state
  let narrow = false, W = 1, H = 1;
  let along = 0, idle = 0;
  let shown = 0, from = 0, to = 0, turnT = -1;
  let yaw = 0.5;
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  let started = -1;
  const trail = Array.from({ length: 48 }, () => ({ x: 0, y: 0 }));
  const v = new THREE.Vector3(), tan = new THREE.Vector3();

  function resize(w: number, h: number) {
    W = w; H = h;
    const was = narrow;
    narrow = w < 760;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = narrow ? 40 : 26;
    cam.updateProjectionMatrix();
    rt.setSize(Math.round(w * dpr), Math.round(h * dpr));
    for (const t of tiles) t.mat.uniforms.uPx.value = 0.006 * (1100 / Math.min(w, h * 1.6));
    if (was !== narrow || !line.userData.set) {
      curve = new THREE.CatmullRomCurve3(trailPts(narrow), false, 'centripetal');
      line.geometry.setFromPoints(curve.getPoints(240));
      line.userData.set = true;
    }
  }

  function pointer(x: number, y: number) { ptr.x = x; ptr.y = y; }

  /** t seconds; f scent position 0..3 (scroll); burst 0..1 sends the tiles away; face 0..1 turns the bottle to the front. */
  function frame(t: number, dt: number, f: number, burst: number, want: number, face = 0) {
    if (started < 0) started = t;
    const life = t - started;

    // turning the bottle into another scent: one full turn, the liquid changing as it goes
    // one scent at a time, in order, so a quick scroll still shows every one
    if (turnT < 0 && want !== shown) { from = shown; to = shown + Math.sign(want - shown); turnT = 0; }
    let turn = 0;
    if (turnT >= 0) {
      turnT += dt / (Math.abs(want - to) > 0 ? 0.7 : 0.95);
      const k = clamp(turnT);
      turn = inOut(k) * Math.PI * 2;
      setLook(bottle, SCENTS[from], SCENTS[to], span(k, 0.2, 0.8), k >= 0.5);
      if (k >= 1) { shown = to; turnT = -1; turn = 0; setLook(bottle, SCENTS[to], SCENTS[to], 1, true); }
    }

    ptr.sx = damp(ptr.sx, ptr.x, 3, dt); ptr.sy = damp(ptr.sy, ptr.y, 3, dt);
    const intro = outCubic(clamp(life / 1.8));
    const fc = inOut(face);

    const free = 0.42 + 0.22 * Math.sin(t * 0.23) + ptr.sx * 0.28 + turn;
    yaw = free * (1 - fc);
    bottle.rotation.set((0.04 + ptr.sy * 0.05) * (1 - fc), yaw, 0);
    const lift = Math.sin(t * 0.7) * 0.12 * (1 - fc);
    const bx = narrow ? 0 : BX;
    const by = (narrow ? -1.4 : 0.6) + lift - (1 - intro) * 1.6;
    bottle.position.set(bx, by, 0);
    const scl = narrow ? 1.0 : SCALE;
    bottle.scale.setScalar(scl);
    const base = by - 5.9 * scl;
    shadow.position.set(bx, base - 0.05, 0);
    (shadow.material as THREE.MeshBasicMaterial).opacity = 0.2 * intro;
    // coloured light thrown on the ground by the juice
    const jc = new THREE.Color(SCENTS[turnT >= 0 && turnT > 0.5 ? to : shown].juice);
    (glow.material as THREE.MeshBasicMaterial).color.copy(jc);
    glow.position.set(bx - 2.2, base - 0.04, 2.6);
    (glow.material as THREE.MeshBasicMaterial).opacity = 0.42 * intro;

    // tiles drift along the trail; scrolling carries them on, the burst sends them off the top
    idle += dt;
    const target = idle * 0.006 + f * 0.085 + burst * 0.3;
    along = damp(along, target, 3.2, dt);
    const n = tiles.length;
    for (const tl of tiles) {
      const u = (((tl.i / n + along + (1 - intro) * 0.12) % 1) + 1) % 1;
      curve.getPointAt(u, v);
      curve.getTangentAt(u, tan);
      const pop = outCubic(clamp((life - 0.2 - tl.born) / 1.1));
      const ends = smooth(span(u, 0.0, 0.1)) * smooth(span(u, 1, 0.88));
      tl.m.position.copy(v);
      const size = (narrow ? 2.6 : 4.1) * pop * ends * (1 - smooth(clamp(burst / 0.7)));
      tl.m.scale.set(size, size, 1);
      tl.m.quaternion.copy(cam.quaternion);
      tl.m.rotateZ(tl.tilt + Math.atan2(tan.y, Math.abs(tan.x) + 0.001) * 0.25);
      tl.mat.uniforms.uHaze.value = clamp(-v.z / 9) * 0.18;
      tl.m.visible = size > 0.12;
    }
    lineMat.opacity = 0.16 * intro;

    // camera, with a little parallax from the cursor
    const D = narrow ? 52 : 66;
    cam.position.set(ptr.sx * 1.4 * (1 - fc) + (narrow ? 0 : 1.5), 7 + ptr.sy * -0.8 * (1 - fc), D);
    cam.lookAt(narrow ? 0 : 1.5, narrow ? 0.4 : 0.6, 0);
    cam.updateMatrixWorld();

    // pass 1: everything behind the glass
    bottle.visible = false;
    const vis = tiles.map((tl) => tl.m.visible);
    tiles.forEach((tl) => { if (tl.m.position.z > 1.5) tl.m.visible = false; });
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    tiles.forEach((tl, i) => (tl.m.visible = vis[i]));
    bottle.visible = true;

    // pass 2: the picture
    syncGlass(bottle, cam, 'light', rt.texture, paperLin, 5.5);
    renderer.render(scene, cam);

    // the trail as it lies on screen, for the picture that opens out of it
    curve.getSpacedPoints(trail.length - 1).forEach((q, i) => {
      v.copy(q).project(cam);
      trail[i].x = (v.x * 0.5 + 0.5) * W; trail[i].y = (0.5 - v.y * 0.5) * H;
    });
  }

  /** Compile and upload before the curtain opens. */
  function warm() { renderer.compile(scene, cam); }

  return { resize, frame, pointer, warm, trail, get shown() { return turnT >= 0 ? to : shown; } };
}
