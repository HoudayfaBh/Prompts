import * as THREE from 'three';
import { renderer, plateMaterial, loadTexture, col, roundRect, slab } from './gl';

// Services as a swatch fan, held like a real one: every blade keeps its place in the stack (lower
// index on top) and only ever turns in its own plane about one rivet, so no blade can pass through
// another. The rivet sits below the screen. The upright blade is the top of the pile on the right;
// scrolling swings it away to the left, over the others, far enough that the blades only overlap
// off screen near the rivet, and the next blade is revealed like a turned page. Faces are drawn from
// the page's markup.

type Brand = { cream: string; paper: string; shell: string; blush: string; rose: string; wine: string; ink: string };
export type BladeSrc = { kind: 'cover' | 'cap' | 'tint'; color?: string; img?: HTMLImageElement; num?: string; title?: string; items?: string[]; name?: string };

const DEG = Math.PI / 180;

export class Fan {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(20, 1, 10, 20000);
  fan = new THREE.Group();
  blades: { pivot: THREE.Group; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; hov: number; hovV: number }[] = [];
  rivet: THREE.Mesh;
  sun: THREE.DirectionalLight;
  ground: THREE.Mesh;
  W = 1; H = 1; bw = 300; bh = 600; rpad = 30; vis = 600; len = 900; drop = 300; swing = 55 * DEG;
  s = 0; sp = 0; lift = 0;
  step = 15 * DEG;
  ray = new THREE.Raycaster();
  ndc = new THREE.Vector2(9, 9);
  hovered = -1;
  L = new THREE.Vector3(-0.38, 0.62, 1).normalize();
  srcs: BladeSrc[];
  dpr: number;
  phone: boolean;

  constructor(public canvas: HTMLCanvasElement, public B: Brand, srcs: BladeSrc[], opts: { dpr: number; phone: boolean }) {
    this.srcs = srcs;
    this.dpr = opts.dpr;
    this.phone = opts.phone;
    this.r = renderer(canvas, opts.dpr, true);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(opts.phone ? 1024 : 2048, opts.phone ? 1024 : 2048);
    this.sun.shadow.radius = 7;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: col(B.wine), opacity: 0.16 }));
    this.ground.receiveShadow = true;
    this.scene.add(this.ground, this.fan);
    this.rivet = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28), plateMaterial({ color: col(B.wine), light: this.L }));
    this.rivet.rotation.x = Math.PI / 2;
    this.rivet.castShadow = true;
    this.fan.add(this.rivet);
  }

  /** draw one blade's printed face */
  face(src: BladeSrc, w: number, h: number) {
    const k = Math.min(2, this.dpr);
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d')!;
    g.scale(k, k);
    const B = this.B;
    const m = w * 0.05;
    const rr = (x: number, y: number, ww: number, hh: number, r: number) => { g.beginPath(); g.roundRect(x, y, ww, hh, r); };
    const rivetAt = h - this.rpad;
    if (src.kind === 'cap') {
      g.fillStyle = B.paper; g.fillRect(0, 0, w, h);
      const ph = Math.max(w * 0.6, this.vis - m - w * 0.7);
      if (src.img) {
        g.save(); rr(m, m, w - 2 * m, ph, w * 0.035); g.clip();
        const iw = src.img.naturalWidth, ih = src.img.naturalHeight, a = (w - 2 * m) / ph;
        let sw = iw, sh = iw / a; if (sh > ih) { sh = ih; sw = ih * a; }
        g.drawImage(src.img, (iw - sw) / 2, (ih - sh) * 0.4, sw, sh, m, m, w - 2 * m, ph);
        g.restore();
      }
      let y = m + ph + w * 0.085;
      g.fillStyle = B.rose; g.font = `600 ${w * 0.036}px 'Hanken Grotesk Variable'`; g.textBaseline = 'alphabetic';
      g.letterSpacing = `${w * 0.004}px`;
      g.fillText(src.num ?? '', m + 2, y);
      g.letterSpacing = '0px';
      y += w * 0.13;
      g.fillStyle = B.wine; g.font = `${w * 0.14}px Gloock`;
      g.fillText(src.title ?? '', m, y);
      y += w * 0.05;
      g.font = `500 ${w * 0.038}px 'Hanken Grotesk Variable'`;
      for (const it of src.items ?? []) {
        g.fillStyle = 'rgba(107,18,48,0.16)'; g.fillRect(m, y, w - 2 * m, 1);
        y += w * 0.068;
        g.fillStyle = B.ink; g.fillText(it, m + 2, y);
        g.fillStyle = B.rose; g.textAlign = 'right'; g.fillText('+', w - m - 2, y); g.textAlign = 'left';
        y += w * 0.03;
      }
    } else if (src.kind === 'cover') {
      g.fillStyle = B.wine; g.fillRect(0, 0, w, h);
      g.fillStyle = B.blush; g.textAlign = 'center';
      g.font = `${w * 0.3}px Gloock`;
      const cy = this.vis * 0.34;
      g.fillText('VELO', w / 2, cy);
      g.font = `italic ${w * 0.13}px 'Instrument Serif'`;
      g.fillStyle = B.shell;
      g.fillText(src.name ?? 'Services', w / 2, cy + w * 0.17);
      g.font = `600 ${w * 0.035}px 'Hanken Grotesk Variable'`;
      g.letterSpacing = `${w * 0.008}px`;
      g.fillStyle = B.blush;
      g.fillText(src.num ?? '', w / 2, cy + w * 0.3);
      g.letterSpacing = '0px';
      g.textAlign = 'left';
      // a ring of small dots, like a printed seal
      g.fillStyle = B.rose;
      for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; g.beginPath(); g.arc(w / 2 + Math.cos(a) * w * 0.3, this.vis * 0.74 + Math.sin(a) * w * 0.3, w * 0.008, 0, 7); g.fill(); }
    } else {
      g.fillStyle = src.color ?? B.blush; g.fillRect(0, 0, w, h);
      const dark = src.color === B.wine || src.color === B.rose;
      g.fillStyle = dark ? B.shell : B.wine;
      g.font = `italic ${w * 0.11}px 'Instrument Serif'`;
      g.fillText(src.name ?? '', m, m + w * 0.09);
      g.globalAlpha = 0.55;
      g.font = `600 ${w * 0.03}px 'Hanken Grotesk Variable'`;
      g.letterSpacing = `${w * 0.008}px`;
      g.fillText('VELO', m, this.vis - m - w * 0.04);
      g.letterSpacing = '0px';
      g.globalAlpha = 1;
    }
    // the rivet hole, punched through every blade
    g.fillStyle = 'rgba(59,10,26,0.22)';
    g.beginPath(); g.arc(w / 2, rivetAt, w * 0.045, 0, 7); g.fill();
    return c;
  }

  resize(w: number, h: number) {
    this.W = w; this.H = h;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.position.set(0, 0, (h / 2) / Math.tan((this.cam.fov / 2) * DEG));
    this.cam.far = this.cam.position.z * 3;
    this.cam.updateProjectionMatrix();
    const portrait = w / h < 0.9;
    // long blades on a rivet below the screen: only their upper part is ever seen
    this.bw = Math.round(portrait ? w * 0.62 : Math.min(w * 0.25, h * 0.42));
    this.rpad = Math.round(this.bw * 0.11);
    const topY = portrait ? h * 0.27 : h * 0.255;
    this.vis = Math.round(h - topY);
    this.drop = Math.round(portrait ? h * 0.32 : h * 0.42);
    this.len = this.vis + this.drop;
    this.bh = this.len + this.rpad;
    // the smallest swing that takes a turned blade clear of the upright one everywhere on screen, plus a margin
    let a = 30 * DEG;
    while (a < 85 * DEG && this.drop * Math.tan(a) < this.bw / 2 + this.bw / 2 / Math.cos(a)) a += 0.5 * DEG;
    this.swing = a + 5 * DEG;
    this.fan.position.set(0, -h / 2 - this.drop, 0);

    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    const D = Math.max(w, h) * 1.4;
    this.sun.position.copy(this.L).multiplyScalar(D);
    sc.left = -w * 0.8; sc.right = w * 0.8; sc.top = h * 0.8; sc.bottom = -h * 0.8; sc.near = 1; sc.far = D * 2;
    sc.updateProjectionMatrix();
    this.ground.scale.set(w * 3, h * 3, 1);
    this.ground.position.z = -40;

    const rv = this.bw * 0.032;
    this.rivet.scale.set(rv, 6, rv);
    this.rivet.position.set(0, 0, this.srcs.length * 4 + 40);
    this.build();
  }

  build() {
    for (const b of this.blades) { this.fan.remove(b.pivot); b.mesh.geometry.dispose(); (b.mat.uniforms.map.value as THREE.Texture | null)?.dispose(); b.mat.dispose(); }
    this.blades = [];
    const n = this.srcs.length;
    const geo = slab(roundRect(this.bw, this.bh, this.bw * 0.06, -this.bw / 2, -this.rpad), 3, 10);
    this.srcs.forEach((src, i) => {
      const tex = loadTexture(this.face(src, this.bw, this.bh), this.r);
      const mat = plateMaterial({ map: tex, receive: true, light: this.L });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.i = i;
      const pivot = new THREE.Group();
      pivot.position.z = (n - i) * 5;
      pivot.add(mesh);
      this.fan.add(pivot);
      this.r.initTexture(tex);
      this.blades.push({ pivot, mesh, mat, hov: 0, hovV: 0 });
    });
  }

  /** s: fan position in blade indices; sp: how open the fan is (0 closed, 1 open); rise: closed fan offset */
  set(s: number, sp: number) { this.s = s; this.sp = sp; }

  pointer(x: number, y: number) {
    this.ndc.set((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1);
  }
  leave() { this.ndc.set(9, 9); }

  pick(): number {
    if (this.ndc.x > 2) return -1;
    this.ray.setFromCamera(this.ndc, this.cam);
    const hit = this.ray.intersectObjects(this.blades.map((b) => b.mesh), false)[0];
    return hit ? (hit.object.userData.i as number) : -1;
  }

  /** a blade's angle (radians, + = top to the left) for its distance d = s - i from the upright spot */
  angle(d: number) {
    if (d <= 0) {
      // waiting under the upright blade: fanned a little to the right, tighter further down the pile
      const x = -d;
      return -(4.2 * DEG) * Math.pow(x, 0.85) * (1 - 0.25 * Math.min(1, x / 6));
    }
    // turned: swings clear in one step, then each later turn nudges it a little further along
    const e = Math.min(d, 1), ease = e * e * (3 - 2 * e);
    const more = Math.max(0, d - 1);
    return Math.min(this.swing * ease + 6 * DEG * more, 100 * DEG);
  }

  frame(dt: number, t: number, draw: boolean) {
    dt = Math.min(dt, 1 / 30);
    this.hovered = this.sp > 0.6 ? this.pick() : -1;
    const n = this.blades.length;
    const rise = (1 - this.sp) * this.H * 0.2;
    this.fan.position.y = -this.H / 2 - this.drop - rise;
    for (let i = 0; i < n; i++) {
      const b = this.blades[i];
      const d = this.s - i;
      const target = this.hovered === i && Math.abs(d) > 0.5 ? 1 : 0;
      b.hovV += (170 * (target - b.hov) - 22 * b.hovV) * dt;
      b.hov += b.hovV * dt;
      // hovering a blade in either pile draws it out a little further, still in its own plane
      const peek = b.hov * 2.6 * DEG * (d > 0 ? 1 : -1);
      const breathe = Math.sin(t * 0.6 + i * 0.7) * 0.2 * DEG * this.sp;
      b.pivot.rotation.z = (this.angle(d) + peek) * this.sp + breathe;
      b.mat.uniforms.lift.value = b.hov;
    }
    this.canvas.style.cursor = this.hovered >= 0 && this.srcs[this.hovered].kind !== 'cover' ? 'pointer' : '';
    if (draw) this.r.render(this.scene, this.cam);
  }
}
