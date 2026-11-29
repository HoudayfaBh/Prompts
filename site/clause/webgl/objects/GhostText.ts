import * as THREE from 'three';
import gsap from 'gsap';
import { fogUniforms } from './Room';

/**
 * Oversized lowercase type floating in the room behind the rail ("archive",
 * "solar / frames"…). It lives in 3D so it parallaxes and falls out of focus
 * with everything else. Two layers crossfade with a vertical slide.
 */
export class GhostText {
  readonly group = new THREE.Group();
  private layers: { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mat: THREE.ShaderMaterial }[] = [];
  private active = 0;
  private current = '';

  constructor(width: number, height: number, private color = new THREE.Color(0.11, 0.115, 0.12)) {
    for (let i = 0; i < 2; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 2048;
      canvas.height = Math.round((2048 * height) / width);
      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          map: { value: tex },
          uColor: { value: this.color },
          uOpacity: { value: 0 },
          uShift: { value: 0 },
          ...fogUniforms,
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying float vDist;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vDist = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D map;
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uShift;
          uniform vec3 uFogColor;
          uniform float uFogDensity;
          varying vec2 vUv;
          varying float vDist;
          void main() {
            float a = texture2D(map, vUv + vec2(0.0, uShift)).a;
            float f = 1.0 - exp(-uFogDensity * uFogDensity * vDist * vDist);
            vec3 c = mix(uColor, uFogColor, f * 0.7);
            gl_FragColor = vec4(c, a * uOpacity);
          }`,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
      mesh.renderOrder = -1;
      this.group.add(mesh);
      this.layers.push({ mesh, canvas, tex, mat });
    }
  }

  private draw(i: number, text: string) {
    const { canvas, tex } = this.layers[i];
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, canvas.width, canvas.height);
    const lines = text.split('\n');
    const size = Math.min(canvas.height / (lines.length * 0.92), 460);
    g.font = `500 ${size}px "Inter Tight", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${-size * 0.045}px`;
    const lh = size * 0.88;
    const y0 = canvas.height / 2 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, k) => g.fillText(l, canvas.width / 2, y0 + k * lh));
    tex.needsUpdate = true;
  }

  set(text: string, opacity = 1, immediate = false) {
    if (text === this.current) {
      gsap.to(this.layers[this.active].mat.uniforms.uOpacity, { value: opacity, duration: immediate ? 0 : 1 });
      return;
    }
    this.current = text;
    const prev = this.layers[this.active];
    this.active = 1 - this.active;
    const next = this.layers[this.active];
    this.draw(this.active, text);
    const d = immediate ? 0 : 1;
    gsap.to(prev.mat.uniforms.uOpacity, { value: 0, duration: 0.5 * d, ease: 'power2.in' });
    gsap.to(prev.mat.uniforms.uShift, { value: -0.08, duration: 0.6 * d, ease: 'power2.in' });
    gsap.fromTo(next.mat.uniforms.uShift, { value: 0.1 }, { value: 0, duration: 1.3 * d, ease: 'expo.out', delay: 0.25 * d });
    gsap.fromTo(next.mat.uniforms.uOpacity, { value: 0 }, { value: opacity, duration: 1.1 * d, ease: 'power2.out', delay: 0.25 * d });
  }
}
