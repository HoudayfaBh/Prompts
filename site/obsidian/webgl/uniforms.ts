import * as THREE from 'three';
import { CONFIG } from '../config';

/**
 * One uniform object graph shared (by reference) across every material, so a
 * single write per frame — camera z, cursor, transformation progress — drives
 * the crystals, rocks, terrain, sky and both particle systems at once.
 */
export function createSharedUniforms() {
  const c = CONFIG.colors;
  const col = (hex: string) => new THREE.Color(hex);
  return {
    uTime: { value: 0 },
    uCamZ: { value: 0 },
    uWrap: { value: CONFIG.world.wrap },
    uBehind: { value: CONFIG.world.behind },
    uFarFade: { value: CONFIG.world.farFade },

    uMouse: { value: new THREE.Vector2(0, -0.2) },
    uMouseActive: { value: 0 },
    uAspect: { value: 1 },
    uRadius: { value: CONFIG.interaction.radius },
    uPush: { value: CONFIG.interaction.push },
    uCursorWorld: { value: new THREE.Vector3() },
    uCursorLight: { value: 0 },

    uProgress: { value: 0 },
    uStagger: { value: CONFIG.transform.stagger },
    uDisperse: { value: CONFIG.transform.disperse },

    uAmber: { value: col(c.amber) },
    uEmberCore: { value: col(c.emberCore) },
    uEmberDeep: { value: col(c.emberDeep) },
    uKeyColor: { value: col(c.keyLight) },
    uKeyDir: { value: new THREE.Vector3(-0.35, 0.75, 0.55).normalize() },

    uZenith: { value: col(c.zenith) },
    uHorizon: { value: col(c.horizon) },
    uFogColor: { value: col(c.fog) },
    uMist: { value: col(c.mist) },
    uGlowColor: { value: col(c.glow) },
    uGlowDir: { value: new THREE.Vector3(0, 0, -1) },
    uGlowStrength: { value: CONFIG.glow.horizon },

    uEdgeGlow: { value: CONFIG.glow.edge },
    uBaseGlow: { value: CONFIG.glow.base },
    uProxGlow: { value: CONFIG.interaction.glow },
    uEmberGlow: { value: CONFIG.glow.ember },

    uFocus: { value: CONFIG.post.focusDistance },
    uFocusRange: { value: CONFIG.post.focusRange },
    uPixelRatio: { value: 1 },
    uViewportH: { value: 1080 },
    uProjScale: { value: 1000 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uIntro: { value: 0 },
  };
}

export type SharedUniforms = ReturnType<typeof createSharedUniforms>;
