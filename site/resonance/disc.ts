// The approach disc: a thick coin with a reeded emerald edge and a picture on each face.
// It stands in for the O of the big word and turns over once per step.
import * as THREE from 'three';

const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = fail;
  im.src = src;
});

/** Picture cropped to the face with a fine inset ring, as a canvas texture. */
function faceTex(img: HTMLImageElement, size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  // a cylinder's cap maps its texture a quarter turn round: pre-turn the picture so it stands upright
  g.save();
  g.translate(size / 2, size / 2);
  g.rotate(-Math.PI / 2);
  g.drawImage(img, -size / 2, -size / 2, size, size);
  g.restore();
  // soft vignette towards the rim so the face reads as a curved plate
  const v = g.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.5);
  v.addColorStop(0, 'rgba(3,26,16,0)');
  v.addColorStop(1, 'rgba(3,26,16,.42)');
  g.fillStyle = v;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = 'rgba(196,242,211,.75)';
  g.lineWidth = size * 0.004;
  g.beginPath();
  g.arc(size / 2, size / 2, size * 0.455, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Reeded edge: fine light/dark ridges around the rim. */
function edgeTex() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 8;
  const g = c.getContext('2d')!;
  for (let x = 0; x < c.width; x += 8) {
    const gr = g.createLinearGradient(x, 0, x + 8, 0);
    gr.addColorStop(0, '#0a5a3d');
    gr.addColorStop(0.45, '#3fa577');
    gr.addColorStop(1, '#07402b');
    g.fillStyle = gr;
    g.fillRect(x, 0, 8, c.height);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Disc {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  private group = new THREE.Group();
  private front: THREE.MeshStandardMaterial;
  private back: THREE.MeshStandardMaterial;
  private tex: THREE.Texture[] = [];
  private frontIdx = 0;
  ready = false;
  constructor(readonly canvas: HTMLCanvasElement, private urls: string[], maxDpr: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxDpr));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera.position.set(0, 0, 1.6 / Math.tan((15 * Math.PI) / 180));
    const geo = new THREE.CylinderGeometry(1, 1, 0.15, 128, 1, false);
    geo.rotateX(Math.PI / 2); // faces towards the camera
    const side = new THREE.MeshStandardMaterial({ map: edgeTex(), roughness: 0.32, metalness: 0.35 });
    this.front = new THREE.MeshStandardMaterial({ color: 0x0d7550, roughness: 0.55, metalness: 0.05 });
    this.back = new THREE.MeshStandardMaterial({ color: 0x0d7550, roughness: 0.55, metalness: 0.05 });
    const mesh = new THREE.Mesh(geo, [side, this.front, this.back]);
    this.group.add(mesh);
    this.scene.add(this.group);
    this.scene.add(new THREE.HemisphereLight(0xf4fff7, 0x0a3324, 1.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-2.5, 3, 4);
    this.scene.add(key);
    const rimL = new THREE.DirectionalLight(0xc4f2d3, 0.9);
    rimL.position.set(3, -1, 1.5);
    this.scene.add(rimL);
  }
  async load(size: number) {
    const imgs = await Promise.all(this.urls.map(loadImg));
    this.tex = imgs.map((im) => faceTex(im, size));
    // seen after a half turn about the vertical, the back cap maps the same way as the front: no mirroring
    this.front.map = this.tex[0];
    this.front.color.set(0xffffff);
    this.back.map = this.tex[1];
    this.back.color.set(0xffffff);
    this.front.needsUpdate = this.back.needsUpdate = true;
    this.ready = true;
    // upload now, while nothing is moving
    this.renderer.compile(this.scene, this.camera);
    for (const t of this.tex) this.renderer.initTexture(t);
  }
  resize(px: number) {
    this.renderer.setSize(px, px, false);
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
  }
  /** turn: radians about the vertical axis; tilt: small lean towards the cursor */
  render(turn: number, tx: number, ty: number, scale: number) {
    // the front shows the first picture until the second turn hides it, then the third
    const want = turn > Math.PI ? 2 : 0;
    if (this.ready && want !== this.frontIdx) {
      this.frontIdx = want;
      this.front.map = this.tex[want];
      this.front.needsUpdate = true;
    }
    this.group.rotation.set(ty, turn + tx, 0, 'YXZ');
    this.group.scale.setScalar(scale);
    this.renderer.render(this.scene, this.camera);
  }
}
