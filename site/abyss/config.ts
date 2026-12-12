/**
 * ABYSS — every tunable in one place.
 *
 * Density, glow, palette, camera, interaction, transformation and post values
 * are read once at start-up (shader uniforms are seeded from here), and the
 * `?debug` panel edits most of them live.
 */
export const CONFIG = {
  colors: {
    background: '#02080F',
    cyan: '#65DDEB', // primary bioluminescence
    blue: '#5478C9', // secondary bioluminescence
    violet: '#9690D8', // subtle highlights
    text: '#EDF4F5',
  },

  /**
   * The journey passes through coloured waters. Each zone has three
   * bioluminescent colours (primary, secondary, accent), how common each
   * creature is there (moon, bell, comb jelly, siphonophore; 0..1) and a size
   * multiplier. Zones blend into one another, and repeat after the last one.
   */
  zoneLength: 120,
  zones: [
    { name: 'Cyan drift', colors: ['#65DDEB', '#8C82F0', '#FF8FBF'], weights: [1, 1, 0.9, 0.5], scale: 1 },
    { name: 'Violet bloom', colors: ['#B48CFF', '#FF6FB4', '#65DDEB'], weights: [0.5, 0.75, 1, 1], scale: 0.95 },
    { name: 'Ember deep', colors: ['#FFB25C', '#FF6E5E', '#6FE3D6'], weights: [0.4, 1, 0.45, 0.55], scale: 1.3 },
    { name: 'Emerald veil', colors: ['#6CF0A8', '#3FC4DC', '#EDF27A'], weights: [1, 0.55, 1, 0.8], scale: 0.85 },
  ] as { name: string; colors: [string, string, string]; weights: [number, number, number, number]; scale: number }[],

  /** Counts at the `high` tier; other tiers scale them by `densityScale`. */
  density: {
    jellyfish: 2600,
    plankton: 46000,
    motes: 260, // large, out-of-focus foreground specks
    dustPerJelly: 72, // particles each organism dissolves into on hover
    siphonophores: 300, // long glowing chains
    siphonophoreBeads: 60,
    giantsPerZone: 2, // landmark jellies near the route
  },

  /** The world is an endless tube wrapped around a winding path. */
  world: {
    window: 170, // depth of the populated window ahead of the camera
    behind: 8, // how far organisms persist behind the camera
    tubeInner: 4.6, // clear radius around the path → dark centre for the type
    tubeOuter: 27,
    clusterCount: 90, // dense shoals, mostly along the sides and below
    clusterShare: 0.64, // fraction of organisms that belong to a shoal
    clusterSpread: 3.4,
    bottomBias: 0.62, // 0 = uniform around the tube, 1 = everything below
  },

  /** Path centre as a sum of sines (mirrored exactly in GLSL). */
  path: {
    x: [
      [15, 0.0105, 0],
      [5.5, 0.0287, 1.3],
    ],
    y: [
      [5.5, 0.0081, 0.5],
      [2.2, 0.0219, 2.1],
    ],
  } as { x: [number, number, number][]; y: [number, number, number][] },

  jelly: {
    minScale: 0.18,
    maxScale: 1.05,
    giantChance: 0.012, // rare large specimens drifting further out
    glow: 1.0, // overall emissive multiplier
    rim: 0.62, // fresnel edge glow
    margin: 0.85, // bright bell margin
    body: 0.05, // translucent bell fill
    tentacleGlow: 0.42,
    tentacleWidth: 0.022,
    pulseSpeed: [0.28, 0.62] as [number, number], // pulses per second
    species: { moon: 0.38, bell: 0.42, comb: 0.2 },
  },

  plankton: {
    size: 0.045,
    glow: 1.7,
    moteSize: 0.09,
    moteGlow: 0.5,
  },

  camera: {
    fov: 55,
    near: 0.1,
    far: 420,
    speed: 3.1, // units / second when idle
    damping: 3.2, // how quickly speed follows its target
    wheelStrength: 0.032, // wheel delta → speed impulse
    boostDecay: 0.85, // how fast wheel/touch boosts fade
    maxBoost: 34,
    speedFov: 7, // degrees the view widens at full scroll speed
    lookAhead: 16,
    tiltYaw: 0.11, // radians of cursor-driven tilt
    tiltPitch: 0.075,
    tiltDamping: 2.4,
    bank: 9, // roll into the path's curves
    hoverStopDamping: 1.9, // how quickly the camera settles on hover
  },

  interaction: {
    radius: 0.24, // in screen-height units
    push: 0.34, // displacement strength; keep below ~2 × radius so organisms never overtake each other
    glow: 1.8, // bioluminescent boost near the cursor
    decay: 0.75, // seconds for the disturbed water to settle
    wake: 0.35, // how much cursor velocity drags organisms along
    mouseDamping: 7,
  },

  transform: {
    frequency: 1.45, // critically damped spring (rad/s): lower = slower
    disperse: 1.0, // how far the particles drift away
    drift: 1.0, // amplitude of the organic floating motion
    glow: 0.65, // extra emissive during the transformation
  },

  atmosphere: {
    fogDensity: 0.025,
    centerClear: 0.86, // how much organisms dim behind the typography
    scatter: 0.055, // faint light from the surface above
    rays: 0.04, // volumetric light shafts (keep barely visible)
  },

  post: {
    exposure: 1.0,
    bloomStrength: 0.62,
    bloomRadius: 0.55,
    bloomThreshold: 0.16,
    bloomHover: 0.42,
    focusDistance: 16, // world units from the camera
    focusRange: 11,
    bokeh: 13, // max point-sprite defocus in px at 1080p
    edgeBlur: 0.85, // lens blur towards the frame edges and the bottom
    maxBlur: 9, // px at 1080p
    chromatic: 0.0024,
    grain: 0.042,
    vignette: 0.62,
  },

  audio: {
    volume: 0.55,
    fadeIn: 2.6,
    fadeOut: 1.4,
    lowpassOpen: 5200,
    lowpassHover: 420,
  },
};

export type Tier = 'low' | 'medium' | 'high';

export interface QualitySettings {
  tier: Tier;
  densityScale: number;
  particleScale: number;
  maxPixelRatio: number;
  minPixelRatio: number;
  bellSegments: [number, number]; // around, down
  tentacles: number;
  tentacleSegments: number;
  oralArms: number;
  bloom: boolean;
  chromatic: boolean;
  lensTaps: number;
  fieldSize: number;
}

export const QUALITY: Record<Tier, Omit<QualitySettings, 'tier'>> = {
  high: {
    densityScale: 1,
    particleScale: 1,
    maxPixelRatio: 1.5, // the scene is soft by design; the type is HTML and stays sharp
    minPixelRatio: 1,
    bellSegments: [24, 12],
    tentacles: 10,
    tentacleSegments: 26,
    oralArms: 4,
    bloom: true,
    chromatic: true,
    lensTaps: 20,
    fieldSize: 160,
  },
  medium: {
    densityScale: 0.58,
    particleScale: 0.62,
    maxPixelRatio: 1.5,
    minPixelRatio: 0.85,
    bellSegments: [20, 10],
    tentacles: 8,
    tentacleSegments: 20,
    oralArms: 4,
    bloom: true,
    chromatic: true,
    lensTaps: 14,
    fieldSize: 128,
  },
  low: {
    densityScale: 0.3,
    particleScale: 0.36,
    maxPixelRatio: 1.25,
    minPixelRatio: 0.7,
    bellSegments: [16, 8],
    tentacles: 6,
    tentacleSegments: 14,
    oralArms: 3,
    bloom: true,
    chromatic: false,
    lensTaps: 8,
    fieldSize: 96,
  },
};
