import type { Model } from './dial';

/** What each layer of the line says when it is pointed at. */
export const layers: Record<string, [string, string]> = {
  crystal: ['Crystal', 'Sapphire, 1.2 mm thick and domed on both sides.'],
  bezel: ['Bezel', 'Turned from the same bar as the case, so that the two take the light alike.'],
  hands: ['Hands', 'Two facets each, filed until the edge between them is as straight as a ruled line.'],
  dial: ['Dial', 'Steel, cut 1,440 times and heated to 304 °C. There is no paint on it.'],
  motion: ['Motion work', 'Turns one lap in an hour into one lap in twelve.'],
  plate: ['Main plate', 'Holds everything else. The floor has 612 pearls on it, ground one at a time.'],
  train: ['The train', 'Five wheels that carry the force and count while they carry it.'],
  bridges: ['Bridges', 'German silver. Each one holds its pivot to within three microns.'],
  balance: ['Balance', 'Swings five times a second, for as long as you wind it.'],
  winding: ['Winding work', 'Thirty turns of the crown fill the spring. The click keeps them in.'],
  case: ['Case', 'Steel, 38.9 mm across, 11 mm thick.'],
  back: ['Back', 'A second crystal, so that you can check on us.'],
};

export type Watch = { m: Model; id: string; name: string; hands: string; line: string; text: string; price: number; heat: number; spec: string };
export const watches: Watch[] = [
  { m: 0, id: 'hora', name: 'Hora', hands: 'One hand', line: 'The hour, read to five minutes.', text: 'A single hand, and a track cut finely enough to read it by. Most people stop needing the minutes within a week.', price: 14800, heat: 238, spec: 'Waved sunburst dial' },
  { m: 1, id: 'prima', name: 'Prima', hands: 'Two hands', line: 'The hour, cut into sixty.', text: 'Pars minuta prima, the first small part. Hours and minutes on a barleycorn ground, and nothing that hurries.', price: 16400, heat: 272, spec: 'Barleycorn dial' },
  { m: 2, id: 'secunda', name: 'Secunda', hands: 'Three hands', line: 'And cut again.', text: 'Pars minuta secunda. The seconds have a dial of their own at six, straight off the fourth wheel.', price: 18900, heat: 304, spec: 'Hobnail dial, small seconds' },
  { m: 3, id: 'tertia', name: 'Tertia', hands: 'Four hands', line: 'And once more.', text: 'A fourth hand goes round once a second in five steps, one for each beat. You can watch the escapement from the front.', price: 34500, heat: 318, spec: 'Vortex dial, flying seconds' },
];
export const straps: { id: string; name: string; hide: string; thread: string }[] = [
  { id: 'tobacco', name: 'Tobacco calf', hide: '#4a2a17', thread: '#b99a6f' }, { id: 'black', name: 'Black calf', hide: '#17181a', thread: '#3c3d40' }, { id: 'bottle', name: 'Bottle green calf', hide: '#1d3a2c', thread: '#7f9a7c' },
  { id: 'oxblood', name: 'Oxblood calf', hide: '#4a1220', thread: '#9a5560' }, { id: 'ink', name: 'Ink blue calf', hide: '#16203f', thread: '#6a79a8' }, { id: 'natural', name: 'Natural vegetable tan', hide: '#b07c4c', thread: '#e6d1ae' },
];

/** Things for the bench and the wrist. */
export type Good = { id: string; name: string; note: string; price: number };
export const goods: Good[] = [
  { id: 'loupe', name: 'Loupe, five times', note: 'The one we use. Brass and black acetate, 5× glass.', price: 140 },
  { id: 'cushion', name: 'Winding cushion', note: 'Green leather, stuffed with horsehair. Holds one watch, crown up.', price: 95 },
  { id: 'tweezers', name: 'Tweezers no. 3', note: 'Brass, so that they cannot scratch. Ground to a point by hand.', price: 68 },
  { id: 'roll', name: 'Travel roll', note: 'Bottle-green calf outside, undyed wool inside. For two watches.', price: 320 },
  { id: 'mat', name: 'Bench mat', note: 'The green every watchmaker works on. It tires the eye least.', price: 54 },
  { id: 'drivers', name: 'Screwdrivers, set of five', note: 'From 0.6 to 1.6 mm, in a turned pear-wood stand.', price: 210 },
];

export const makers: { id: string; name: string; note: string; free: number }[] = [
  { id: 'ines', name: 'Inès Favre', note: 'Forty-one watches so far. Cuts her own pinions.', free: 3 },
  { id: 'matti', name: 'Matti Rauhala', note: 'Came for a summer in 2011. Regulates in silence.', free: 2 },
  { id: 'colette', name: 'Colette Aubert', note: 'Does the bluing for everyone, by eye.', free: 5 },
  { id: 'jun', name: 'Jun Ishikawa', note: 'Bevels under a microscope, left-handed.', free: 4 },
];
/** Parts that come from people who make nothing else. */
export const bought = (id: string) => /^(mainspring|hairspring|crystal|backcrystal|gasket|backgasket|bar-|strap-|jewel-|stone-|impulse|endstone|lyre|shock)/.test(id);
export const chf = (n: number) => `CHF ${n.toLocaleString('en-CH').replace(/[’']/g, ',')}`;
