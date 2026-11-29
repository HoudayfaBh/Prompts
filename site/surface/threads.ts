import * as THREE from 'three';
import { NV, Sheet } from './sheet';

const PER = 3, SEG = 9, MAX = NV * PER;
/** Luminous fibres that hold the two edges together a moment longer than the paper does, then snap. */
export class Threads {
  readonly mesh: THREE.Mesh; private pos = new Float32Array(MAX * SEG * 2 * 3); private dat = new Float32Array(MAX * SEG * 2 * 3);
  private len = new Float32Array(MAX); private cut = new Float32Array(MAX).fill(-1); private offs = new Float32Array(MAX * 2); private was = new Uint8Array(NV);
  snaps = 0;
  constructor(u: Record<string, THREE.IUniform>) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('dat', new THREE.BufferAttribute(this.dat, 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < MAX; i++) for (let s = 0; s < SEG - 1; s++) { const a = (i * SEG + s) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); this.arm();
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 dat; varying vec3 vD; void main(){ vD=dat; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 vD; uniform vec3 uGlowA,uGlowB; void main(){ if(vD.y<.003) discard; float a=exp(-vD.x*vD.x*3.2); vec3 c=mix(uGlowA,uGlowB,vD.z); gl_FragColor=vec4((c*a*1.1+vec3(1.,.95,1.4)*pow(a,5.)*.9)*vD.y,1.); }',
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  arm() { for (let i = 0; i < MAX; i++) { const r = Math.random(); this.len[i] = 0.025 + r * r * r * 0.42; this.cut[i] = -1; this.offs[i * 2] = (Math.random() - 0.5) * 1.6; this.offs[i * 2 + 1] = (Math.random() - 0.5) * 2.6; } }
  update(sheet: Sheet, dt: number, t: number) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); this.snaps = 0;
    let any = false; for (let j = 0; j < NV; j++) if (sheet.gap[j] > 0.0005) { any = true; break; }
    if (!any && !this.mesh.visible) return; this.mesh.visible = any;
    for (let j = 0; j < NV; j++) {
      const open = sheet.gap[j] > 0.0005; if (open && !this.was[j]) for (let k = 0; k < PER; k++) this.cut[j * PER + k] = -1; this.was[j] = open ? 1 : 0;
      for (let k = 0; k < PER; k++) {
        const i = j * PER + k, o0 = i * SEG * 2 * 3;
        if (!open) { this.dat.fill(0, o0, o0 + SEG * 6); continue; }
        const ja = Math.max(0, Math.min(NV - 1, Math.round(j + this.offs[i * 2]))), jb = Math.max(0, Math.min(NV - 1, Math.round(j + this.offs[i * 2 + 1])));
        sheet.edgePoint(0, ja, a); sheet.edgePoint(1, jb, b); const d = a.distanceTo(b);
        const hold = this.len[i] * Math.min(1, sheet.aspect / 1.4); if (this.cut[i] < 0 && d > hold) { this.cut[i] = 0.0001; this.snaps++; }
        let life = 1, reach = 0.5;
        if (this.cut[i] > 0) { this.cut[i] += dt; const u = Math.min(1, this.cut[i] / 0.55); life = (1 - u) * (1 - u); reach = 0.5 * Math.pow(1 - u, 3) * Math.min(0.8, hold / (d + 1e-4)); }
        if (life < 0.004) { this.dat.fill(0, o0, o0 + SEG * 6); continue; }
        const ten = Math.min(1, d / hold), w = (0.0016 + 0.0016 * this.len[i]) * (1.5 - ten) + 0.0007, sag = (1 - ten) * 0.10 * d + 0.006;
        for (let s = 0; s < SEG; s++) {
          let u = s / (SEG - 1); const half = u < 0.5 ? 0 : 1;
          if (this.cut[i] > 0) u = half ? 1 - (1 - u) * 2 * reach : u * 2 * reach;
          c.lerpVectors(a, b, u); const arc = Math.sin(u * Math.PI);
          c.y -= arc * sag; c.z += arc * sag * 1.2 + Math.sin(t * 30 + i + s) * 0.0016 * ten * arc + (this.cut[i] > 0 ? (1 - life) * 0.05 : 0);
          if (this.cut[i] > 0) c.y += Math.sin(s * 1.9 + i + this.cut[i] * 34) * 0.02 * (1 - life);
          const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) + 1e-5, nx = -dy / l, ny = dx / l, o = o0 + s * 6, mid = this.cut[i] > 0 && (s === 4) ? 0 : 1;
          const br = life * mid * (0.35 + 1.25 * ten * ten) * Math.min(1, d / 0.012);
          for (let e = 0; e < 2; e++) { const q = o + e * 3, sg = e ? 1 : -1; this.pos[q] = c.x + nx * w * sg * 2.6; this.pos[q + 1] = c.y + ny * w * sg * 2.6; this.pos[q + 2] = c.z - 0.004; this.dat[q] = sg * 1.6; this.dat[q + 1] = br; this.dat[q + 2] = ((i * 7) % 11) / 11; }
        }
      }
    }
    const g = this.mesh.geometry; (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true; (g.getAttribute('dat') as THREE.BufferAttribute).needsUpdate = true;
  }
}

const BITS = 260;
/** Paper lint and stone grit. */
export class Bits {
  readonly mesh: THREE.InstancedMesh; private p: Float32Array; private v: Float32Array; private r: Float32Array; private life = new Float32Array(BITS); private size = new Float32Array(BITS); private n = 0; private o = new THREE.Object3D();
  constructor(u: Record<string, THREE.IUniform>) {
    this.p = new Float32Array(BITS * 3); this.v = new Float32Array(BITS * 3); this.r = new Float32Array(BITS * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -0.5, 0, 0.3, -0.8, 0.25, 1, 0.1, -0.1, 0.2, 0.7, 0.2, -0.8, 0.4, -0.2]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN,vW; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*vec3(.2,.1,1.)); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec3 vN,vW; uniform vec3 uKeyDir,uKeyCol,uSheetCol,uSlitCol; uniform float uDay; void main(){ float d=abs(dot(vN,uKeyDir)); gl_FragColor=vec4(uSheetCol*(uKeyCol*d*.8+.34*uDay)+uSlitCol*.10*abs(vN.x),1.); }',
    }), BITS); this.mesh.frustumCulled = false; for (let i = 0; i < BITS; i++) this.size[i] = 0; this.update(0);
  }
  spawn(x: number, y: number, z: number, k: number, size = 1) {
    const i = this.n++ % BITS, a = i * 3; this.p.set([x, y, z], a); this.v.set([(Math.random() - 0.5) * 0.9 * k, (Math.random() - 0.35) * 0.8 * k, (0.15 + Math.random() * 0.9) * k], a); this.r.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], a); this.life[i] = 1; this.size[i] = (0.0012 + Math.pow(Math.random(), 3) * 0.0062) * size;
  }
  update(dt: number) {
    for (let i = 0; i < BITS; i++) {
      const a = i * 3; if (this.life[i] > 0) { this.life[i] -= dt * 0.42; const dr = Math.pow(0.12, dt); this.v[a] *= dr; this.v[a + 1] = this.v[a + 1] * dr - dt * 0.55; this.v[a + 2] *= dr; for (let k = 0; k < 3; k++) { this.p[a + k] += this.v[a + k] * dt; this.r[a + k] += dt * (2 + (i % 5)); } this.p[a] += Math.sin(this.life[i] * 14 + i) * dt * 0.05; }
      this.o.position.set(this.p[a], this.p[a + 1], this.p[a + 2]); this.o.rotation.set(this.r[a], this.r[a + 1], this.r[a + 2]); this.o.scale.setScalar(this.life[i] > 0 ? this.size[i] * Math.min(1, this.life[i] * 4) : 0); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
