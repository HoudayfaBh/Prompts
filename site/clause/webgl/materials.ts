import * as THREE from 'three';
import type { FrameMaterial, LensTint } from '../data/catalog';

/**
 * Shared material library. Translucent acetates and lenses use real
 * transmission on medium/high quality; on low quality they fall back to
 * plain transparency so no transmission pass is rendered.
 */
export class MaterialLibrary {
  private frames = new Map<string, THREE.MeshPhysicalMaterial>();
  private lenses = new Map<string, THREE.MeshPhysicalMaterial>();
  readonly wire: THREE.MeshStandardMaterial;
  readonly steel: THREE.MeshPhysicalMaterial;
  private gradient: THREE.Texture;

  constructor(private transmission: boolean) {
    this.wire = new THREE.MeshStandardMaterial({ color: 0xd8dadc, metalness: 1, roughness: 0.28 });
    this.steel = new THREE.MeshPhysicalMaterial({ color: 0xcfd1d4, metalness: 1, roughness: 0.24, clearcoat: 0.4 });
    this.gradient = makeGradientTexture();
  }

  frame(key: FrameMaterial): THREE.MeshPhysicalMaterial {
    let m = this.frames.get(key);
    if (!m) {
      m = this.buildFrame(key);
      this.frames.set(key, m);
    }
    return m;
  }

  lens(key: LensTint): THREE.MeshPhysicalMaterial {
    let m = this.lenses.get(key);
    if (!m) {
      m = this.buildLens(key);
      this.lenses.set(key, m);
    }
    return m;
  }

  private translucent(color: string, att: string, dist: number, rough: number, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
    if (this.transmission) {
      return new THREE.MeshPhysicalMaterial({
        color, roughness: rough, metalness: 0, transmission: 1, thickness: 0.05, ior: 1.5,
        attenuationColor: new THREE.Color(att), attenuationDistance: dist,
        clearcoat: 1, clearcoatRoughness: 0.06, specularIntensity: 1, envMapIntensity: 1.25, ...extra,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color).lerp(new THREE.Color(att), 0.35), roughness: rough, transparent: true, opacity: 0.78,
      clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3, ...extra,
    });
  }

  private buildFrame(key: FrameMaterial): THREE.MeshPhysicalMaterial {
    switch (key) {
      case 'chrome': return new THREE.MeshPhysicalMaterial({ color: 0xf4f5f7, metalness: 1, roughness: 0.07, envMapIntensity: 1.35 });
      case 'titanium': return new THREE.MeshPhysicalMaterial({ color: 0xc9c3b6, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 });
      case 'gunmetal': return new THREE.MeshPhysicalMaterial({ color: 0x5d6066, metalness: 1, roughness: 0.22 });
      case 'graphite': return new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 });
      case 'matteBlack': return new THREE.MeshPhysicalMaterial({ color: 0x111112, roughness: 0.62, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x3a3a3a) });
      case 'pearl': return new THREE.MeshPhysicalMaterial({ color: 0xebe8e1, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.12, iridescence: 0.35, iridescenceIOR: 1.4 });
      case 'matteGrey': return new THREE.MeshPhysicalMaterial({ color: 0x55585c, roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color(0x8a8d91) });
      case 'acidLime': return this.translucent('#e6ff4d', '#a9d10f', 0.09, 0.1);
      case 'crystal': return this.translucent('#ffffff', '#dfe7ea', 0.6, 0.03);
      case 'rust': return this.translucent('#ff8a5c', '#c2401a', 0.12, 0.12);
      case 'ice': return this.translucent('#e2f6ff', '#79bfe0', 0.12, 0.06);
      case 'amber': return this.translucent('#ffb257', '#7a3a08', 0.05, 0.1);
      case 'milk': return this.translucent('#fbf7ef', '#e2d8c8', 0.08, 0.22, { transmission: this.transmission ? 0.55 : 0 });
      case 'smokeAcetate': return this.translucent('#8a8d92', '#2b2d31', 0.06, 0.1);
    }
  }

  private buildLens(key: LensTint): THREE.MeshPhysicalMaterial {
    const glass = (color: string, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => {
      const base: THREE.MeshPhysicalMaterialParameters = this.transmission
        ? { color, transmission: 1, thickness: 0.004, ior: 1.52, roughness: 0.02, metalness: 0 }
        : { color, transparent: true, opacity: 0.55, roughness: 0.02, metalness: 0 };
      return new THREE.MeshPhysicalMaterial({
        ...base, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, envMapIntensity: 1.6,
        side: THREE.DoubleSide, depthWrite: true, ...extra,
      });
    };
    const mirror = (color: string, irid: number, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
      new THREE.MeshPhysicalMaterial({
        color, metalness: 0.92, roughness: 0.05, transparent: true, opacity: 0.97, envMapIntensity: 1.15,
        iridescence: irid, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 720,
        clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide, depthWrite: true, ...extra,
      });

    switch (key) {
      case 'smoke': return glass('#1a1b1d');
      case 'olive': return glass('#2b2e22');
      case 'limeTint': return glass('#e8ff6a');
      case 'clear': return glass('#ffffff', { envMapIntensity: 1.2 });
      case 'blueClear': return glass('#e4f1ff', { envMapIntensity: 1.2 });
      case 'roseClear': return glass('#ffc9c9');
      case 'blackMirror': return mirror('#1c1d20', 0.35, { metalness: 0.75 });
      case 'silverMirror': return mirror('#6f747b', 0.55, { metalness: 0.88 });
      case 'blueIri': return mirror('#33508f', 1.0, { metalness: 0.82 });
      case 'amberMirror': return mirror('#e0732a', 0.75, { metalness: 0.8 });
      case 'limeMirror': return mirror('#b6e02a', 0.9, { metalness: 0.82 });
      case 'brownGradient': return glass('#4a2b18', { alphaMap: this.gradient, transparent: true, transmission: this.transmission ? 0.85 : 0 });
      case 'greyGradient': return glass('#3a3c40', { alphaMap: this.gradient, transparent: true, transmission: this.transmission ? 0.85 : 0 });
    }
  }
}

/** Vertical fade used as alpha map on gradient lenses (top dark, bottom light). */
function makeGradientTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.45, '#d0d0d0');
  grad.addColorStop(1, '#383838');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
