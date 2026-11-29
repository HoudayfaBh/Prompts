import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CONFIG } from '../config';

/**
 * A low-resolution, screen-space "disturbed water" field (ping-pong render
 * targets). Every frame the previous state diffuses a little and eases towards
 * the cursor's displacement profile — an outward push plus a little of the
 * cursor's own velocity, with a soft gaussian falloff — quickly when the
 * disturbance grows and slowly when it fades. Organisms sample it at their projected position, so they
 * glide away from the cursor and drift back as the water settles.
 *
 * rg = push vector (aspect-corrected screen units), b = disturbance intensity.
 */
export class CursorField {
  private targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly quad: FullScreenQuad;
  private readonly material: THREE.ShaderMaterial;
  private readonly prevMouse = new THREE.Vector2();
  private readonly velocity = new THREE.Vector2();
  private first = true;

  constructor(private readonly baseSize: number) {
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.targets = [new THREE.WebGLRenderTarget(4, 4, opts), new THREE.WebGLRenderTarget(4, 4, opts)];
    const I = CONFIG.interaction;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tPrev: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uMouse: { value: new THREE.Vector2() },
        uVel: { value: new THREE.Vector2() },
        uActive: { value: 0 },
        uAspect: { value: 1 },
        uRadius: { value: I.radius },
        uIn: { value: 0.1 },
        uOut: { value: 0.03 },
        uWake: { value: I.wake },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tPrev;
        uniform vec2 uTexel;
        uniform vec2 uMouse;
        uniform vec2 uVel;
        uniform float uActive;
        uniform float uAspect;
        uniform float uRadius;
        uniform float uIn;
        uniform float uOut;
        uniform float uWake;
        varying vec2 vUv;
        void main() {
          // diffuse a little so the disturbance spreads like water
          vec4 prev = texture2D(tPrev, vUv) * 0.6
            + (texture2D(tPrev, vUv + vec2(uTexel.x, 0.0)) + texture2D(tPrev, vUv - vec2(uTexel.x, 0.0))
             + texture2D(tPrev, vUv + vec2(0.0, uTexel.y)) + texture2D(tPrev, vUv - vec2(0.0, uTexel.y))) * 0.1;

          vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0);
          vec2 dp = (p - uMouse) / uRadius;
          float g = exp(-dot(dp, dp)) * uActive;
          // displacement (d/R)·e^(−d²/R²): zero at the centre, soft falloff, and
          // gentle enough that neighbours never overtake each other (no ring)
          vec2 target = dp * g + uVel * uWake * g;
          // the water yields quickly and settles slowly
          float kxy = length(target) > length(prev.xy) ? uIn : uOut;
          float kz = g > prev.z ? uIn : uOut;
          gl_FragColor = vec4(mix(prev.xy, target, kxy), mix(prev.z, g, kz), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  get texture() {
    return this.targets[0].texture;
  }

  resize(aspect: number) {
    const h = this.baseSize;
    const w = Math.round(h * Math.min(Math.max(aspect, 0.4), 2.6));
    this.targets.forEach((t) => t.setSize(w, h));
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.material.uniforms.uAspect.value = aspect;
    this.first = true;
  }

  /** mouse in NDC, active ∈ [0, 1] */
  update(renderer: THREE.WebGLRenderer, mouse: THREE.Vector2, active: number, dt: number, aspect: number) {
    const u = this.material.uniforms;
    const I = CONFIG.interaction;
    const m = new THREE.Vector2(mouse.x * aspect, mouse.y);
    if (this.first) {
      this.prevMouse.copy(m);
      this.first = false;
    }
    if (dt > 0) {
      const v = m.clone().sub(this.prevMouse).divideScalar(dt);
      if (v.length() > 4) v.setLength(4);
      this.velocity.lerp(v, 1 - Math.exp(-12 * dt));
    }
    this.prevMouse.copy(m);

    u.tPrev.value = this.targets[0].texture;
    u.uMouse.value.copy(m);
    u.uVel.value.copy(this.velocity).multiplyScalar(0.25);
    u.uActive.value = active;
    u.uRadius.value = I.radius;
    u.uWake.value = I.wake;
    u.uIn.value = 1 - Math.exp(-dt / 0.14);
    u.uOut.value = 1 - Math.exp(-dt / Math.max(I.decay, 0.05));

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.targets[1]);
    this.quad.render(renderer);
    renderer.setRenderTarget(prevTarget);
    this.targets.reverse();
  }

  dispose() {
    this.targets.forEach((t) => t.dispose());
    this.material.dispose();
    this.quad.dispose();
  }
}
