import * as THREE from 'three';

/** Every ink and every paper in the book. Values are display values: nothing here is lit, it is printed. */
export const INK = '#13211b', ROSE = '#efa094', IVORY = '#f1e5cc', GREEN = '#0d4a39', RED = '#cf3a24', OCHRE = '#e5ac3b', SOOT = '#15110d', CELADON = '#a9cdb9';
export const rgb = (h: string) => new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]);

/** Width over height of every cut-out, and where its file is. */
export const ASPECT = {
  'pop-door': 0.6155, 'pop-tree': 1.0478, 'pop-ladder': 0.2821, 'pop-moon': 0.513, 'pop-chair': 0.5625, 'pop-window': 0.8889, 'pop-bird': 0.9939, 'pop-boat': 0.9297, 'pop-tower': 0.2352, 'pop-stair': 0.5339, 'pop-clock': 0.3464, 'pop-mountain': 1.03,
  men: 2.3567, rock: 1.7747, wader: 0.6693, sun: 1.7857, archer: 0.9847, arrow: 10.9589, tortoise: 1.6854, apple: 0.9839, hand: 1.7582, basket: 0.6577, wave: 3.1948,
  'head-oil': 0.75, 'head-eng': 0.75, 'head-marble': 0.75, 'head-geo': 0.75,
} as const;
export type Name = keyof typeof ASPECT;
export const FIRST: Name[] = ['head-oil', 'head-eng', 'head-marble', 'head-geo', 'pop-door', 'pop-tree', 'pop-ladder', 'pop-moon', 'pop-chair', 'pop-window', 'pop-bird', 'pop-boat', 'pop-tower', 'pop-stair', 'pop-clock', 'pop-mountain', 'basket'];
export const LATER: Name[] = ['men', 'rock', 'wader', 'sun', 'archer', 'arrow', 'tortoise', 'apple', 'hand', 'wave'];

const BASE = `${import.meta.env.BASE_URL}unwritten/`.replace(/^\.\//, '../');
const store = new Map<Name, THREE.Texture>(); let aniso = 8;
export const tex = (n: Name) => store.get(n)!;
export async function fetchAll(names: Name[], max: number, tick?: () => void) {
  aniso = max; const loader = new THREE.TextureLoader();
  await Promise.all(names.map(async (n) => { const t = await loader.loadAsync(`${BASE}${n}.webp`); t.colorSpace = THREE.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (n === 'wave') t.wrapS = THREE.RepeatWrapping; store.set(n, t); tick?.(); }));
}
export function canvasTexture(w: number, h: number, draw?: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; draw?.(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return Object.assign(t, { g, c });
}
export type Sheet = ReturnType<typeof canvasTexture>;

/** The five hands. Four wrote him down; the last is whoever is reading. */
export const HANDS = [
  { siglum: 'P', name: 'Plato', says: 'loved him, and made him beautiful' },
  { siglum: 'X', name: 'Xenophon', says: 'was a soldier, and copied him down' },
  { siglum: 'A', name: 'Aristophanes', says: 'put him in a basket, for a laugh' },
  { siglum: 'Σ', name: 'Aristotle', says: 'never met him, but measured him' },
  { siglum: '⟨ ⟩', name: 'You', says: 'have not written yet' },
];
/** What a thought is thinking, when you come near it. */
export const THOUGHTS: Partial<Record<Name, string>> = {
  'pop-door': 'what if I had stayed', 'pop-tree': 'the part I left out', 'pop-ladder': 'an idea that was right too early', 'pop-moon': 'the dream, just before it goes', 'pop-chair': 'the letter that was never posted', 'pop-window': 'a colour with no word for it',
  'pop-bird': 'a name on the tip of the tongue', 'pop-boat': 'the other road', 'pop-tower': 'who is the one that is asking', 'pop-stair': 'how does anything begin', 'pop-clock': 'the answer, two days late', 'pop-mountain': 'why there is something', basket: 'The Clouds, 423 BC. He is said to have stood up in the theatre so they could compare.',
};
export const GREEK = 'δεινὸν γάρ που, ὦ Φαῖδρε, τοῦτ’ ἔχει γραφή, καὶ ὡς ἀληθῶς ὅμοιον ζωγραφίᾳ. καὶ γὰρ τὰ ἐκείνης ἔκγονα ἕστηκε μὲν ὡς ζῶντα, ἐὰν δ’ ἀνέρῃ τι, σεμνῶς πάνυ σιγᾷ. ταὐτὸν δὲ καὶ οἱ λόγοι·';
export const SPREADS = [
  { no: 'I', title: 'The Cave', text: 'They had seen nothing of themselves, or of one another, but the shadows a fire threw on the wall.', source: 'after Plato, Republic 515a', hint: 'You are the fire. Move, and the world they believe in moves. One of them has noticed.', flood: SOOT, ink: IVORY },
  { no: 'II', title: 'The River', text: 'On those who step into the same rivers, other and again other waters flow.', source: 'Heraclitus, fragment 12', hint: 'Press anywhere to step in.', flood: CELADON, ink: INK },
  { no: 'III', title: 'The Arrow', text: 'The arrow in flight is standing still.', source: 'Zeno, in Aristotle, Physics 239b', hint: 'Before it arrives it must go half the way. Press to let it.', flood: OCHRE, ink: INK },
  { no: 'IV', title: '', text: 'Like a tablet on which nothing has actually been written.', source: 'Aristotle, On the Soul 430a', hint: 'Write one true sentence. It will be read as his face.', flood: IVORY, ink: INK },
];
