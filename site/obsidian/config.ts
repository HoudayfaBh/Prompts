/**
 * OBSIDIAN — scene configuration.
 *
 * Every tunable of the experience lives here: density, glow, colours, camera
 * speed, interaction strength, post-processing. Values marked (live) can also
 * be adjusted at runtime with the debug panel (open the page with `?debug`).
 */

export const CONFIG = {
  colors: {
    /** Signature amber used for emissive edges, fissures and the cursor light. */
    amber: '#ff7424',
    /** Hot core of an ember (blends toward this at peak intensity). */
    emberCore: '#ffc58a',
    /** Cooler, deeper ember tone used for fading particles. */
    emberDeep: '#d9440f',
    /** Grey ash motes, the non-emissive particle layer. */
    ash: '#8d8781',
    obsidian: '#040405',
    rock: '#0a0909',
    ground: '#060506',
    /** Atmosphere: zenith → horizon gradient and the distant volcanic glow. */
    zenith: '#010102',
    horizon: '#100d0b',
    fog: '#090808',
    mist: '#0d0c0c',
    glow: '#ff5a14',
    /** Cool key light that carves the obsidian facets. */
    keyLight: '#a9bad6',
  },

  /** World is a corridor of length `wrap` that recycles around the camera. */
  world: {
    wrap: 150,
    behind: 14,
    farFade: 26,
  },

  /** Gently winding camera path: x(z) and y(z) are sums of sines (shared CPU/GPU). */
  path: {
    ax: [7.5, 3.0, 0.9],
    fx: [0.0165, 0.041, 0.107],
    px: [0.0, 1.7, 4.2],
    ay: 1.3,
    fy: 0.021,
    py: 0.6,
  },

  terrain: {
    floorHalfWidth: 4.0,
    wallHeight: 11,
    wallWidth: 24,
    noiseScale: 0.065,
    noiseAmp: 2.4,
    width: 130,
    depth: 170,
  },

  /** Base counts for the "high" quality tier; scaled down per tier. */
  density: {
    clusters: 3000,
    monoliths: 110,
    debris: 1800,
    rocks: 1300,
    crystalEmbers: 64000,
    ambientParticles: 3800,
  },

  camera: {
    fov: 48,
    near: 0.1,
    far: 280,
    height: 3.15,
    lookAhead: 16,
    lookDip: 0.95,
    /** World units per second when idle. (live) */
    speed: 2.4,
    /** How quickly velocity follows its target (higher = snappier). (live) */
    damping: 1.6,
    /** Wheel / touch impulse multiplier. (live) */
    wheelStrength: 0.018,
    maxBoost: 26,
    boostDecay: 0.9,
    /** Cursor tilt in radians. (live) */
    tiltYaw: 0.085,
    tiltPitch: 0.05,
    bank: 1.6,
  },

  interaction: {
    /** Screen-space radius of influence (fraction of viewport height). (live) */
    radius: 0.34,
    /** World-space push strength. (live) */
    push: 1.25,
    /** Additional emissive intensity near the cursor. (live) */
    glow: 1.9,
    mouseDamping: 5.5,
    lightIntensity: 2.2,
  },

  transform: {
    /** Spring angular frequency of the crystal→ember transition (higher = faster). (live) */
    frequency: 2.1,
    /** How far ember particles travel when dispersed. (live) */
    disperse: 1.0,
    /** Spread of the per-particle stagger (0 = all at once). */
    stagger: 0.75,
    emberSize: 1.0,
  },

  glow: {
    /** Amber facet-edge emission on obsidian. (live) */
    edge: 0.14,
    /** Fissure glow at crystal bases / ground cracks. (live) */
    base: 0.5,
    /** Brightness of ember particles. (live) */
    ember: 1.5,
    horizon: 0.55,
  },

  post: {
    exposure: 1.3,
    bloomStrength: 0.62,
    bloomRadius: 0.55,
    bloomThreshold: 0.78,
    /** Extra bloom while the transformation is active. */
    bloomHover: 0.55,
    focusDistance: 12,
    focusRange: 4.5,
    nearBlurRange: 7,
    farBlurRange: 70,
    farBlurMax: 0.42,
    /** Max blur radius in px at 1080p. */
    maxBlur: 10,
    edgeBlur: 0.45,
    chromatic: 0.0028,
    grain: 0.055,
    vignette: 0.6,
    haze: 0.12,
  },

  audio: {
    volume: 0.6,
    fadeIn: 2.4,
    fadeOut: 1.1,
    lowpassHover: 480,
    lowpassOpen: 18000,
  },
};

export type Config = typeof CONFIG;

export type Tier = 'low' | 'medium' | 'high';

export interface QualitySettings {
  tier: Tier;
  densityScale: number;
  maxPixelRatio: number;
  minPixelRatio: number;
  dofTaps: number;
  bloom: boolean;
  bloomScale: number;
  chromatic: boolean;
  terrainSegments: [number, number];
}

export const QUALITY: Record<Tier, Omit<QualitySettings, 'tier'>> = {
  high: {
    densityScale: 1,
    maxPixelRatio: 2,
    minPixelRatio: 1,
    dofTaps: 28,
    bloom: true,
    bloomScale: 0.5,
    chromatic: true,
    terrainSegments: [150, 190],
  },
  medium: {
    densityScale: 0.6,
    maxPixelRatio: 1.5,
    minPixelRatio: 0.85,
    dofTaps: 18,
    bloom: true,
    bloomScale: 0.5,
    chromatic: true,
    terrainSegments: [110, 140],
  },
  low: {
    densityScale: 0.34,
    maxPixelRatio: 1.25,
    minPixelRatio: 0.7,
    dofTaps: 10,
    bloom: true,
    bloomScale: 0.35,
    chromatic: false,
    terrainSegments: [72, 96],
  },
};
