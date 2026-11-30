/** One lens: its mirror coating, what it does to the view, and the frame it ships on. */
export interface Lens {
  id: string; name: string; light: string; vlt: number; note: string;
  /** Mirror coating, from the temple to the nose to the far temple. */
  coat: [string, string, string];
  /** Colour of the lens seen from the inside. */
  tint: string;
  /** What the lens does to the view: warmth, contrast, saturation, lift. */
  see: [number, number, number, number];
  frame: string; strap: string; foam: string; mark: string; ui: string;
}

export const LENSES: Lens[] = [
  { id: 'ember', name: 'Ember', light: 'Storm and flat light', vlt: 38, note: 'Rose base under a copper mirror. Pulls the blue out of shadow so wind lips and rollers stand up.',
    coat: ['#ff8f5a', '#c2378f', '#ffd27a'], tint: '#ff9d7c', see: [0.5, 1.16, 1.18, 0.0], frame: '#ece8e1', strap: '#e6e2db', foam: '#2b2d31', mark: '#b9b3aa', ui: '#ff6a3d' },
  { id: 'glacier', name: 'Glacier', light: 'Bluebird and high sun', vlt: 12, note: 'Grey base under an ice mirror. Takes the glare off a south face without flattening it.',
    coat: ['#7fe3ff', '#3b5bff', '#b8a2ff'], tint: '#8fa6b8', see: [-0.25, 1.1, 0.96, -0.06], frame: '#1d2126', strap: '#22262c', foam: '#16181b', mark: '#4a5360', ui: '#3f7cff' },
  { id: 'polar', name: 'Polar', light: 'Dusk, trees and night', vlt: 68, note: 'Pale gold base, almost no mirror. Everything the light has left, and nothing taken away.',
    coat: ['#ffe9a8', '#b8ffd9', '#ffd0a0'], tint: '#fff0b8', see: [0.22, 1.05, 1.02, 0.08], frame: '#cfd4cf', strap: '#aeb8ad', foam: '#34393a', mark: '#8d998c', ui: '#c79a1e' },
];

/** The parts named in the exploded view. `at` is a point on the goggle; `lens` says it rides with the lifted lens. */
export const PARTS: { title: string; text: string; at: [number, number, number]; lens?: boolean; side: 'l' | 'r' }[] = [
  { title: 'Toric lens', text: 'Two curves: tight across, long down. Nothing bends at the edge of your sight.', at: [-0.3, 0.3, -0.045], lens: true, side: 'l' },
  { title: 'Eight magnets', text: 'The lens finds its seat by itself. It comes off with a gloved thumb.', at: [0.33, 0.445, -0.09], side: 'r' },
  { title: 'Triple foam', text: 'Dense, open, then fleece. The middle layer moves the damp out sideways.', at: [0.6, -0.4, -0.6], side: 'r' },
  { title: 'Outrigger strap', text: 'Pulls from the frame, not the lens, so the seal sits flat over a helmet.', at: [0.8, 0.1, -1.05], side: 'r' },
];
