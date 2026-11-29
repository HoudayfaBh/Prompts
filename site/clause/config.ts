/**
 * Every tunable of the experience lives here. `?debug` exposes most of these
 * in a live panel so the look can be dialled in without touching code.
 */
export const CONFIG = {
  /** Real eyewear is built in metres, then scaled up into sculptural display pieces. */
  displayScale: 3.4,

  rail: {
    y: 2.62,
    z: 0,
    /** Distance between two hanging frames in their resting (three-quarter) pose. */
    spacing: 0.66,
    /** Wire length from the rail to the hinge line. */
    hang: 0.86,
    /** Resting yaw of every frame: shows the temple and a sliver of the front. */
    idleYaw: -0.62,
    /** Extra room opened on each side of the focused frame. */
    focusGap: 0.34,
    inspectGap: 0.95,
    focusScale: 1.5,
    inspectScale: 1.34,
    /** Pendulum response to sideways acceleration. */
    swingGain: 1.0,
  },

  camera: {
    fov: 30,
    /** Horizontal world width that must stay visible per view (aspect-aware). */
    overviewWidth: 8.6,
    collectionWidth: 4.6,
    parallax: 0.16,
  },

  dof: {
    /** Circle-of-confusion scale, in pixels at 1080p. */
    aperture: 22,
    maxCoc: 22,
  },

  post: {
    exposure: 1.0,
    bloomStrength: 0.2,
    bloomRadius: 0.55,
    bloomThreshold: 1.1,
    grain: 0.045,
    vignette: 0.5,
    aberration: 0.0007,
  },

  room: {
    radius: 12,
    centerZ: -1.6,
    height: 7.2,
    oculus: { x: 0.8, z: -3.4, r: 3.4 },
    pillar: { x: 6.1, z: -0.6, r: 1.25 },
  },

  accent: '#d4ff3a',
} as const;

export type Quality = 'low' | 'medium' | 'high';
