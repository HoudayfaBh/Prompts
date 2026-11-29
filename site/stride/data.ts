/** Colourways. Colours are sRGB hex; film 0..1 is how nacreous the upper is. */
export interface Way { id: string; name: string; ground: string; price: number; tags: [string, string]; body: string; rib: string; foam: string; low: string; sole: string; accent: string; ui: string; film: number; rough: number; metal: number }
export const WAYS: Record<string, Way> = {
  nadir: { id: 'nadir', name: 'Nadir', ground: 'Night racing', price: 240, tags: ['All ground', '5 mm lug'], body: '#101a33', rib: '#0c0d12', foam: '#cfd2f4', low: '#4a4fae', sole: '#23262f', accent: '#ff5a2a', ui: '#c8ccff', film: 1, rough: 0.3, metal: 0.82 },
  ember: { id: 'ember', name: 'Ember', ground: 'Dry rock', price: 210, tags: ['4 mm lug', 'Rock guard'], body: '#e8421a', rib: '#5a0f08', foam: '#f6d9c4', low: '#ff6a3c', sole: '#2a0e0a', accent: '#ffc38a', ui: '#ff7a4d', film: 0.0, rough: 0.46, metal: 0.0 },
  lichen: { id: 'lichen', name: 'Lichen', ground: 'Wet loam', price: 195, tags: ['6 mm lug', 'Drains fast'], body: '#c3cf2e', rib: '#3c460e', foam: '#eef0d8', low: '#93a51c', sole: '#1e2410', accent: '#ff5a2a', ui: '#d6e04a', film: 0.0, rough: 0.5, metal: 0.0 },
  heather: { id: 'heather', name: 'Heather', ground: 'Moor and bog', price: 195, tags: ['5 mm lug', 'Gaiter loop'], body: '#b54fae', rib: '#3c1240', foam: '#f0d9ee', low: '#d77fcd', sole: '#26102a', accent: '#ffd34d', ui: '#e59ae0', film: 0.12, rough: 0.46, metal: 0.05 },
  rime: { id: 'rime', name: 'Rime', ground: 'Snow and ice', price: 225, tags: ['Studded', 'Lined collar'], body: '#a9c7d6', rib: '#2c4656', foam: '#f2f7f8', low: '#6fa3bd', sole: '#16242c', accent: '#ff5a2a', ui: '#bfe0ee', film: 0.45, rough: 0.34, metal: 0.35 },
};
export const CARDS = ['ember', 'lichen', 'heather', 'rime'] as const;
export const SIZES = ['38', '39', '40', '41', '42', '43', '44', '45'];

/** What the details list turns the shoe to. Point is in shoe space: toe +x, up +y, outer side -z. */
export interface Detail { title: string; text: string; point: [number, number, number]; yaw: number; pitch: number; roll: number; zoom: number }
export const DETAILS: Detail[] = [
  { title: 'Contour upper', text: 'Welded ribs follow the load lines of the foot, so the fabric between them can stay thin.', point: [-0.32, 0.0, -0.085], yaw: 3.3, pitch: 0.1, roll: 0.02, zoom: 1.06 },
  { title: 'Knit collar', text: 'Closes around the ankle and keeps grit out. The loop takes a gloved finger.', point: [-0.345, 0.17, -0.05], yaw: 2.35, pitch: 0.4, roll: 0.0, zoom: 1.08 },
  { title: 'One-pull lace', text: 'A single cord under even tension. Shut it at the start line and leave it alone.', point: [-0.005, 0.145, 0.0], yaw: 3.88, pitch: 0.48, roll: 0.0, zoom: 0.96 },
  { title: 'Split foam', text: 'Soft above, firm below, and a carbon plate held in the line between them.', point: [-0.3, -0.115, -0.15], yaw: 3.02, pitch: -0.05, roll: -0.04, zoom: 1.06 },
  { title: 'Reversed lugs', text: 'Forward bite at the toe for climbing, backward at the heel for the way down.', point: [-0.3, -0.235, -0.04], yaw: 3.4, pitch: -0.92, roll: 0.18, zoom: 1.0 },
];

/** Top to bottom. Grams add up to the shoe. */
export interface Layer { title: string; text: string; grams: number; point: [number, number, number] }
export const LAYERS: Layer[] = [
  { title: 'Upper', text: 'Ripstop, knit and bonded ribs. Glass beads in the ribs send light back where it came from.', grams: 62, point: [-0.36, -0.01, -0.07] },
  { title: 'Sockliner', text: 'Moulded cork and rubber with a deep heel cup. Pulls out to dry overnight.', grams: 14, point: [-0.37, -0.055, -0.07] },
  { title: 'Upper foam', text: 'Supercritical foam, the soft half. It swallows the stones you did not see.', grams: 48, point: [-0.40, -0.1, -0.10] },
  { title: 'Carbon plate', text: 'Forked at the toe so each side can bend on its own when the ground tilts.', grams: 19, point: [-0.40, -0.135, -0.07] },
  { title: 'Lower foam', text: 'The firm half. A wider base than the foot above it, for standing on nothing much.', grams: 33, point: [-0.42, -0.16, -0.10] },
  { title: 'Outsole', text: 'Sticky rubber on a flexing web, five millimetres deep where it counts.', grams: 42, point: [-0.38, -0.215, -0.11] },
];
export const GRAMS = LAYERS.reduce((a, l) => a + l.grams, 0);
