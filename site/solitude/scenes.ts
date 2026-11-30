/** The seven places, in order. Positions are fractions of the picture, y down. */
export interface Scene {
  id: string;
  /** Where the one light in the picture is. Transitions start and end here. */
  light: [number, number];
  /** The part of the picture that must stay in view when the frame crops it. */
  focus: [number, number];
  /** Same, for tall frames. */
  tall?: [number, number];
  horizon: number;
  stars: number;
  /** Share of fireflies and sparks that are out, 0 to 1. */
  flies: number;
  sparks: number;
  /** How much halation the picture still needs: the bright ones came with their own. */
  glow: number;
  /** Lets the picture down by this much, with its sky mirrored above it. */
  drop?: number;
  /** Clears stars from behind the small print. */
  quiet?: number;
  /** Below these heights the meadow sways, or the water ripples. */
  wind?: number;
  water?: number;
  dark?: boolean;
  sound: 'meadow' | 'room' | 'water' | 'dawn';
}

export const scenes: Scene[] = [
  { id: 'drift', light: [.513, .75], focus: [.5, .85], tall: [.455, .7], horizon: .66, stars: 1, flies: .34, sparks: .22, glow: .85, quiet: .85, wind: .79, sound: 'meadow' },
  { id: 'leave', light: [.55, .42], focus: [.55, .5], tall: [.53, .5], horizon: .60, stars: .7, flies: .12, sparks: .12, glow: .5, drop: .055, wind: .66, sound: 'meadow' },
  { id: 'wander', light: [.835, .80], focus: [.5, .5], tall: [.66, .5], horizon: .76, stars: .55, flies: .04, sparks: .5, glow: .16, sound: 'meadow' },
  { id: 'notice', light: [.5, .5], focus: [.5, .5], horizon: 1, stars: 0, flies: .4, sparks: 0, dark: true, glow: 1, sound: 'room' },
  { id: 'remember', light: [.70, .74], focus: [.6, .5], tall: [.69, .5], horizon: .24, stars: .8, flies: .16, sparks: 0, glow: .6, water: .60, sound: 'water' },
  { id: 'see', light: [.5, .47], focus: [.5, .45], tall: [.5, .5], horizon: .3, stars: 0, flies: .14, sparks: .4, glow: .04, wind: .66, sound: 'meadow' },
  { id: 'return', light: [.522, .53], focus: [.6, .5], tall: [.46, .5], horizon: .38, stars: .6, flies: .2, sparks: .06, glow: .5, wind: .78, sound: 'dawn' },
];
