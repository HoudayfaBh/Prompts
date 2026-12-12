import * as THREE from 'three';
import { CONFIG } from '../config';

const lin = (hex: string) => new THREE.Color(hex); // THREE.Color stores linear values

export const ZONE_COUNT = CONFIG.zones.length;

/** Uniform objects shared by reference across every organism material. */
export function createSharedUniforms() {
  const C = CONFIG;
  return {
    uTime: { value: 0 },
    uTravel: { value: 0 },
    uProgress: { value: 0 }, // 0 = organisms, 1 = plankton cloud
    uIntro: { value: 0 },

    // camera / screen
    uCamRight: { value: new THREE.Vector3(1, 0, 0) },
    uCamUp: { value: new THREE.Vector3(0, 1, 0) },
    uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(C.camera.fov) / 2) },
    uAspect: { value: 1 },
    uProjScale: { value: 800 }, // buffer px per world unit at depth 1
    uPxScale: { value: 1 }, // buffer height / 1080

    // world
    uWindow: { value: C.world.window },
    uBehind: { value: C.world.behind },
    uFogDensity: { value: C.atmosphere.fogDensity },
    uCenterClear: { value: C.atmosphere.centerClear },
    uCurrent: { value: new THREE.Vector3(0.4, 0.12, 0.25) },

    // cursor disturbance field
    uField: { value: null as THREE.Texture | null },
    uPush: { value: C.interaction.push },
    uProxGlow: { value: C.interaction.glow },

    // appearance
    uGlow: { value: C.jelly.glow },
    uRim: { value: C.jelly.rim },
    uMargin: { value: C.jelly.margin },
    uBody: { value: C.jelly.body },
    uTentacleGlow: { value: C.jelly.tentacleGlow },
    uTentacleWidth: { value: C.jelly.tentacleWidth },
    uPlanktonGlow: { value: C.plankton.glow },
    uCyan: { value: lin(C.colors.cyan) },
    uBlue: { value: lin(C.colors.blue) },
    uViolet: { value: lin(C.colors.violet) },

    // coloured waters (see CONFIG.zones)
    uZoneLength: { value: C.zoneLength },
    uZoneA: { value: C.zones.map((z) => lin(z.colors[0])) },
    uZoneB: { value: C.zones.map((z) => lin(z.colors[1])) },
    uZoneC: { value: C.zones.map((z) => lin(z.colors[2])) },
    uZoneW: { value: C.zones.map((z) => new THREE.Vector4(...z.weights)) },
    uZoneScale: { value: C.zones.map((z) => z.scale) },
    uHero: { value: 0 },

    // lens
    uFocus: { value: C.post.focusDistance },
    uFocusRange: { value: C.post.focusRange },
    uBokeh: { value: C.post.bokeh },

    // transformation
    uDisperse: { value: C.transform.disperse },
    uDrift: { value: C.transform.drift },
    uTransformGlow: { value: C.transform.glow },
  };
}

export type SharedUniforms = ReturnType<typeof createSharedUniforms>;
