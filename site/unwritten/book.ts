import * as THREE from 'three';
import { GREEN, IVORY, RED, OCHRE, SOOT, CELADON } from './cast';
import * as paper from './paper';
import { clamp, ease, lerp } from './util';

/** Upright, the book is BW wide and BH tall with its spine on the left. It turns on its side to open, so in the theatre BH is the width of the stage and BW its height. */
export const BW = 5.1, BH = 7.2, DEEP = 0.115, CARDS = 4;
/** Angles and hinges are in stage space: the spine lies along x at y = 0, pages stand up in y, and fall toward +z. */
export class Book {
  pivot = new THREE.Group(); body = new THREE.Group(); hinges: THREE.Group[] = []; cardFace: THREE.Object3D[] = []; coverFace = new THREE.Object3D(); fronts: THREE.Mesh[] = []; floors: THREE.Mesh[] = []; angle = new Float32Array(CARDS + 1); private boxes: THREE.Mesh[] = []; private spine: THREE.Mesh; private back: THREE.Mesh; private coverBack: THREE.Mesh; private shadow: THREE.Mesh; grown = 0;
  constructor() {
    const { pivot, body } = this; pivot.add(body); body.position.set(0, -BW / 2, 0); const total = DEEP * CARDS + 0.07;
    const inner = [SOOT, CELADON, OCHRE, IVORY];
    for (let i = 0; i <= CARDS; i++) { const h = new THREE.Group(); h.position.z = total / 2 - (i ? 0.07 + (i - 1) * DEEP : 0); body.add(h); this.hinges.push(h); }
    // the cover: its outside is made of everything that flew there, its inside is the first floor
    const cf = this.coverFace; cf.position.set(0, BW / 2, 0); cf.rotation.z = Math.PI / 2; this.hinges[0].add(cf);
    this.coverBack = new THREE.Mesh(new THREE.BoxGeometry(BH, BW, 0.06), paper.sheet(GREEN)); this.coverBack.position.set(0, BW / 2, -0.031); this.hinges[0].add(this.coverBack);
    const face = (parent: THREE.Object3D, colour: string, z: number, flip = false) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(BH * 0.965, BW * 0.97), paper.sheet(colour)); m.position.set(0, BW * 0.487, z); if (flip) (m.material as THREE.ShaderMaterial).uniforms.uDark.value = 1.28; if (flip) m.rotation.y = Math.PI; parent.add(m); return m; };
    this.floors.push(face(this.hinges[0], inner[0], -0.0625, true));
    for (let i = 1; i <= CARDS; i++) { const h = this.hinges[i], b = new THREE.Mesh(new THREE.BoxGeometry(BH * 0.965, BW * 0.97, DEEP), paper.foredge()); b.position.set(0, BW * 0.487, -DEEP / 2); h.add(b); this.boxes.push(b); this.fronts.push(face(h, inner[i - 1], 0.0012)); if (i < CARDS) this.floors.push(face(h, inner[i], -DEEP - 0.0012, true)); const f = new THREE.Object3D(); f.position.set(0, BW / 2, 0); f.rotation.z = Math.PI / 2; h.add(f); this.cardFace.push(f); }
    this.back = new THREE.Mesh(new THREE.BoxGeometry(BH, BW, 0.06), paper.sheet(GREEN)); this.back.position.set(0, BW / 2, -total / 2 - 0.03); body.add(this.back);
    const sp = new THREE.CylinderGeometry((total + 0.12) / 2, (total + 0.12) / 2, BH, 28, 1, true, 0, Math.PI); sp.rotateZ(Math.PI / 2); sp.rotateX(Math.PI); sp.scale(1, 0.42, 1); this.spine = new THREE.Mesh(sp, paper.sheet(RED)); this.spine.position.set(0, 0.02, -0.015); body.add(this.spine); for (const x of [-2.5, -1.2, 0, 1.2, 2.5]) { const r = new THREE.Mesh(new THREE.CylinderGeometry((total + 0.15) / 2, (total + 0.15) / 2, 0.11, 28, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI).scale(1, 0.44, 1), paper.sheet(OCHRE)); r.position.x = x; this.spine.add(r); }
    const e = [[1, 0, BH / 2], [-1, 0, BH / 2], [0, 1, BW / 2], [0, -1, BW / 2]].map(([x, y, d]) => new THREE.Vector3(x, y, -d)); this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(BH + 3, BW + 3), paper.scrapShadow(e, null as any, new THREE.Vector4())); (this.shadow.material as THREE.ShaderMaterial).uniforms.uPaper.value = 1; body.add(this.shadow); this.shadow.position.set(0.35, BW / 2 - 0.2, -0.9);
  }
  /** p is how gathered it is: the back board, then the leaves, then the spine */
  build(p: number) {
    const b = ease((p - 0.28) / 0.22), s = ease((p - 0.62) / 0.18); this.back.scale.set(Math.max(1e-3, b), Math.max(1e-3, b), 1); this.back.visible = b > 0.01; this.grown = b;
    const n = clamp((p - 0.42) / 0.34) * CARDS; this.boxes.forEach((m, j) => { const k = clamp(n - (CARDS - 1 - j)); m.scale.z = Math.max(0.001, k); m.position.z = -DEEP + (DEEP * k) / 2; m.visible = k > 0.01; this.fronts[j].visible = false; if (j < CARDS - 1) this.floors[j + 1].visible = false; });
    this.spine.scale.set(1, Math.max(0.001, s), 1); this.spine.visible = s > 0.01; this.coverBack.visible = p > 0.999; this.floors[0].visible = p > 0.999; const u = (this.shadow.material as THREE.ShaderMaterial).uniforms; u.uK.value = 0.34 * ease((p - 0.4) / 0.5); u.uBlur.value = lerp(0.3, 0.75, b);
  }
  /** the leaves turn about the spine; what has fallen becomes the floor for what is still standing */
  turn(open: number) {
    this.hinges.forEach((h, i) => { const a = this.angle[i] ?? 0, s = Math.sin(a); h.rotation.x = a; h.position.y = s * (i ? 0.06 + (i - 1) * DEEP : 0) + (i ? 0 : 0); if (i) { this.fronts[i - 1].visible = open > 0.001; } });
    for (let j = 0; j < this.floors.length; j++) this.floors[j].visible = open > 0.001 || (j === 0 && this.coverBack.visible); const u = (this.shadow.material as THREE.ShaderMaterial).uniforms; if (open > 0) u.uK.value = 0.34 * (1 - open);
  }
  /** the height of the floor of a spread */
  floorY(s: number) { return s <= 1 ? 0.062 : 0.062 + (s - 1) * DEEP; }
}
