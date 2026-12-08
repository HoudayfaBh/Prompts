import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * A half-pipe in teal and mint and a coral ball. The ball drops in from the left deck (where you are),
 * rolls through the bowl, flies off the right wall and lands on the right deck (where you land).
 * Scroll drives the distance along the path; the ball rolls by that distance.
 */

const R = 0.62;       // ball radius
const T = 4.2;        // transition radius
const FLAT = 3.2;     // half width of the flat bottom
const LIP = FLAT + T; // x of each lip
const DECK = 4.2;     // deck height = T
const COP = 0.2;      // coping radius

type Seg = { len: number; at: (u: number) => [number, number, number, number] }; // x, y, nx, ny (surface normal; 0,0 in the air)

function arcSeg(cx: number, cy: number, r: number, a0: number, a1: number, normalIn: boolean): Seg {
  const len = Math.abs(a1 - a0) * r;
  return {
    len,
    at: (u) => {
      const a = a0 + (a1 - a0) * u;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const s = normalIn ? -1 : 1;
      return [x, y, Math.cos(a) * s, Math.sin(a) * s];
    },
  };
}
function lineSeg(x0: number, y0: number, x1: number, y1: number, nx = 0, ny = 1): Seg {
  const len = Math.hypot(x1 - x0, y1 - y0);
  return { len, at: (u) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, nx, ny] };
}
function bezSeg(p0: number[], p1: number[], p2: number[], p3: number[]): Seg {
  const at = (u: number): [number, number, number, number] => {
    const v = 1 - u;
    const x = v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0];
    const y = v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1];
    return [x, y, 0, 0];
  };
  let len = 0, prev = at(0);
  for (let i = 1; i <= 64; i++) { const c = at(i / 64); len += Math.hypot(c[0] - prev[0], c[1] - prev[1]); prev = c; }
  return { len, at };
}

export class Ramp {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  ball: THREE.Mesh;
  private spin = new THREE.Group();
  private shadow: THREE.Mesh;
  private segs: Seg[] = [];
  private total = 0;
  stops: number[] = []; // arc length of each step's resting point
  stopPts: THREE.Vector3[] = [];
  private look = new THREE.Vector3(0, 2.6, 0);
  private base = new THREE.Vector3();

  constructor(renderer: THREE.WebGLRenderer, phone: boolean) {
    const pm = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();

    const key = new THREE.DirectionalLight('#fff6ec', 2.1);
    key.position.set(-6, 14, 10);
    this.scene.add(key, new THREE.HemisphereLight('#f4fff9', '#0e3533', 0.9));

    // profile of the solid: decks, two quarter circles, a flat bottom, cut off well below the frame
    const sh = new THREE.Shape();
    const W = 30, B = -40;
    sh.moveTo(-W, B);
    sh.lineTo(-W, DECK);
    sh.lineTo(-LIP, DECK);
    sh.absarc(-FLAT, T, T, Math.PI, Math.PI * 1.5, false);
    sh.lineTo(FLAT, 0);
    sh.absarc(FLAT, T, T, Math.PI * 1.5, Math.PI * 2, false);
    sh.lineTo(W, DECK);
    sh.lineTo(W, B);
    sh.lineTo(-W, B);
    const depth = 7;
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: phone ? 40 : 72 });
    geo.translate(0, 0, -depth / 2);
    const face = new THREE.MeshStandardMaterial({ color: '#0e3533', roughness: 0.62, metalness: 0 });
    const ride = new THREE.MeshStandardMaterial({ color: '#bff0dd', roughness: 0.5, metalness: 0 });
    const ramp = new THREE.Mesh(geo, [face, ride]);
    this.scene.add(ramp);

    // a coral line painted along the riding surface, close to the front edge
    const lineMat = new THREE.MeshStandardMaterial({ color: '#ff6a4d', roughness: 0.5 });
    const pts: THREE.Vector3[] = [];
    const zl = depth / 2 - 0.55;
    pts.push(new THREE.Vector3(-W, DECK + 0.004, zl), new THREE.Vector3(-LIP, DECK + 0.004, zl));
    for (let i = 0; i <= 40; i++) { const a = Math.PI + (Math.PI / 2) * (i / 40); pts.push(new THREE.Vector3(-FLAT + Math.cos(a) * (T - 0.004), T + Math.sin(a) * (T - 0.004), zl)); }
    for (let i = 0; i <= 40; i++) { const a = Math.PI * 1.5 + (Math.PI / 2) * (i / 40); pts.push(new THREE.Vector3(FLAT + Math.cos(a) * (T - 0.004), T + Math.sin(a) * (T - 0.004), zl)); }
    pts.push(new THREE.Vector3(LIP, DECK + 0.004, zl), new THREE.Vector3(W, DECK + 0.004, zl));
    const stripe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 600, 0.05, 6, false), lineMat);
    stripe.scale.set(1, 1, 1);
    this.scene.add(stripe);

    // coping pipes on both lips
    const copMat = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.22, metalness: 0.6 });
    for (const x of [-LIP, LIP]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(COP, COP, depth + 0.1, 24), copMat);
      c.rotation.x = Math.PI / 2;
      c.position.set(x, DECK - COP, 0);
      this.scene.add(c);
    }

    // ball: coral, clearcoated, one cream band so the roll reads
    const bc = document.createElement('canvas');
    bc.width = 512; bc.height = 256;
    const bx = bc.getContext('2d')!;
    bx.fillStyle = '#ff6a4d'; bx.fillRect(0, 0, 512, 256);
    bx.fillStyle = '#f6efe2'; bx.fillRect(0, 112, 512, 32);
    const bt = new THREE.CanvasTexture(bc);
    bt.colorSpace = THREE.SRGBColorSpace;
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(R, 64, 40),
      new THREE.MeshPhysicalMaterial({ map: bt, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }),
    );
    this.ball.rotation.x = 0.5; // the band crosses the face of the ball, so its turn shows the roll
    this.spin.add(this.ball);
    this.scene.add(this.spin);

    // soft contact shadow
    const sc = document.createElement('canvas');
    sc.width = sc.height = 128;
    const sx = sc.getContext('2d')!;
    const gr = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(8,40,38,.55)'); gr.addColorStop(0.45, 'rgba(8,40,38,.25)'); gr.addColorStop(1, 'rgba(8,40,38,0)');
    sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.2, R * 3.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.scene.add(this.shadow);

    // the ball's path (its centre)
    const startX = -LIP - 3.4;
    const cr = R + COP;
    const th = Math.acos(R / cr); // where the ball, rolling over the coping, meets the wall
    this.segs = [
      lineSeg(startX, DECK + R, -LIP, DECK + R),                                   // left deck
      arcSeg(-LIP, DECK - COP, cr, Math.PI / 2, th, false),                         // over the coping
      lineSeg(-LIP + R, DECK - COP + cr * Math.sin(th), -LIP + R, DECK, 1, 0),      // a short drop down the wall
      arcSeg(-FLAT, T, T - R, Math.PI, Math.PI * 1.5, true),                        // down the left transition
      lineSeg(-FLAT, R, FLAT, R),                                                   // flat bottom
      arcSeg(FLAT, T, T - R, Math.PI * 1.5, Math.PI * 2, true),                     // up the right transition
      bezSeg([LIP - R, DECK], [LIP - R, DECK + 4.6], [LIP + 1.9, DECK + 4.4], [LIP + 2.3, DECK + R]), // air, onto the deck
      lineSeg(LIP + 2.3, DECK + R, LIP + 3.3, DECK + R),                           // roll to a stop
    ];
    this.total = this.segs.reduce((a, s) => a + s.len, 0);
    const before = (n: number) => this.segs.slice(0, n).reduce((a, s) => a + s.len, 0);
    this.stops = [
      0.6,                                                  // 01 on the left deck
      before(4) + this.segs[4].len * 0.5,                   // 02 bottom of the bowl
      before(6) + this.segs[6].len * 0.42,                  // 03 top of the flight
      this.total,                                           // 04 landed on the right deck
    ];
    this.stopPts = this.stops.map((d) => { const [x, y] = this.at(d); return new THREE.Vector3(x, y, 0); });
  }

  private at(d: number): [number, number, number, number] {
    let rest = Math.min(Math.max(d, 0), this.total);
    for (const s of this.segs) {
      if (rest <= s.len || s === this.segs[this.segs.length - 1]) return s.at(s.len ? Math.min(1, rest / s.len) : 0);
      rest -= s.len;
    }
    return [0, 0, 0, 1];
  }

  resize(w: number, h: number) {
    const aspect = w / h;
    this.camera.aspect = aspect;
    // nearly front on, a little above: the decks sit just under the middle of the screen, the face below
    // carries the four steps; both decks stay inside the frame on any shape of screen
    const tall = aspect < 0.85;
    const need = 2 * (LIP + (tall ? 4.4 : 5.2)); // on a tall screen the outer ends of the decks may leave the frame
    const hf = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dist = Math.max(tall ? 30 : 45, (need / aspect) / hf * 1.02);
    this.base.set(-1.6, tall ? 12 : 9.4, dist);
    this.look.set(0, tall ? 5.2 : 3.9, 0);
    this.camera.updateProjectionMatrix();
  }

  /** d: distance along the path; mx,my: pointer -1..1 */
  update(d: number, mx: number, my: number) {
    const [x, y, nx, ny] = this.at(d);
    this.spin.position.set(x, y, 0);
    this.spin.rotation.z = -d / R;
    // shadow: on the surface under the ball, fading with height in the air
    if (nx || ny) {
      this.shadow.position.set(x - nx * R, y - ny * R, 0);
      this.shadow.lookAt(x, y, 0);
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = 1;
      this.shadow.scale.setScalar(1);
    } else {
      const gx = Math.max(x, LIP);
      const hgt = y - R - DECK;
      this.shadow.position.set(gx, DECK + 0.01, 0);
      this.shadow.rotation.set(-Math.PI / 2, 0, 0);
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - hgt / 4) * (x > LIP + 0.2 ? 1 : 0);
      this.shadow.scale.setScalar(1 + hgt * 0.18);
    }
    this.camera.position.set(this.base.x + mx * 1.1, this.base.y - my * 0.5, this.base.z);
    this.camera.lookAt(this.look);
  }

  /** where the step labels go: screen y of a line on the front face just below the bowl */
  faceY(h: number) {
    const v = new THREE.Vector3(0, -0.5, 3.56).project(this.camera);
    return (-v.y * 0.5 + 0.5) * h;
  }

  /** screen position of a world point, in px of a w×h viewport */
  project(p: THREE.Vector3, w: number, h: number) {
    const v = p.clone().project(this.camera);
    return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h];
  }
}
