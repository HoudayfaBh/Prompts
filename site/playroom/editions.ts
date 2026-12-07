// The collection: seventeen editions of one figure. Each is a finish (how it is
// made) and, for printed ones, an all-over pattern: three painted artworks, the
// rest drawn here in canvas or made purely of material.
import * as THREE from 'three';
import { triplanar } from './figure';

export interface Edition {
  id: string;
  name: string;        // the edition's title
  by: string;          // the studio or hand behind it
  year: string;
  medium: string;      // the wall label's medium line
  run: string;         // the wall label's edition line
  wash: string;        // the niche light while it stands on the plinth ('' = the room's own)
  big: boolean;        // 400% on the shelf (else a smaller 100%)
  make: (k: Kit) => Mats;
}
export interface Mats { head: THREE.Material; body: THREE.Material; limbs: THREE.Material; ears: THREE.Material }
export interface Kit { aniso: number; art: Record<string, THREE.Texture>; lite: boolean }

const all = (m: THREE.Material): Mats => ({ head: m, body: m, limbs: m, ears: m });
const P = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);

const gloss = (color: string, o: THREE.MeshPhysicalMaterialParameters = {}) =>
  P({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, ...o });
const metal = (color: string, roughness: number) => P({ color, metalness: 1, roughness });

const canvasTex = (size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, k: Kit) => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = k.aniso;
  return t;
};
const printed = (map: THREE.Texture, scale: number, o: THREE.MeshPhysicalMaterialParameters = {}) =>
  triplanar(gloss('#ffffff', { map, ...o }), scale);

// seeded, so every visit draws the same patterns
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export const editions: Edition[] = [
  {
    id: 'house', name: 'Open House', by: 'PLAYROOM', year: '2026',
    medium: 'Cream lacquer, solid brass ears', run: 'The house edition. Not for sale', wash: '', big: true,
    make: () => { const b = gloss('#efe2c8'); return { head: b, body: b, limbs: b, ears: metal('#d9a85a', 0.2) }; },
  },
  {
    id: 'velvet', name: 'Soft Hour', by: 'Maison Lune', year: '2026',
    medium: 'Flocked velvet over vinyl', run: 'Edition of 250', wash: '#f3a3bd', big: true,
    make: () => all(P({ color: '#d9476f', roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffc4d6'), sheenRoughness: 0.42 })),
  },
  {
    id: 'checker', name: 'Board Game', by: 'Studio Ottavo', year: '2025',
    medium: 'Gloss vinyl, pad-printed', run: 'Edition of 400', wash: '#f4d06f', big: false,
    make: (k) => all(printed(canvasTex(256, (c, s) => {
      const n = 4, w = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? '#161412' : '#f3ecdf'; c.fillRect(x * w, y * w, w, w); }
    }, k), 2.6)),
  },
  {
    id: 'willow', name: 'Blue Willow', by: 'Anouk de Vries', year: '2026',
    medium: 'Glazed porcelain, hand-painted cobalt', run: 'Edition of 88', wash: '#a9c3f2', big: true,
    make: (k) => all(printed(k.art.willow, 0.85, { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02 })),
  },
  {
    id: 'walnut', name: 'Carpenter', by: 'Hiroshi Mori', year: '2026',
    medium: 'Hand-turned walnut, oiled', run: 'Edition of 120', wash: '#b5d6be', big: false,
    make: (k) => all(triplanar(P({ color: '#ffffff', roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.3, map: canvasTex(512, (c, s) => {
      // straight grain running down the figure, with a few slow waves and pores
      const r = rng(3);
      c.fillStyle = '#6e4529'; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) {
        const x0 = r() * s, w = 0.6 + r() * 2.4, dark = r() < 0.6;
        c.strokeStyle = dark ? `rgba(38,20,10,${0.12 + r() * 0.22})` : `rgba(170,112,68,${0.08 + r() * 0.16})`;
        c.lineWidth = w;
        c.beginPath();
        for (let y = -8; y <= s + 8; y += 8) c.lineTo(x0 + Math.sin(y * 0.012 + x0 * 0.05) * 9 + Math.sin(y * 0.05 + i) * 1.5, y);
        c.stroke();
      }
      for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(30,15,8,${0.15 + r() * 0.2})`; c.fillRect(r() * s, r() * s, 0.8, 2 + r() * 4); }
    }, k) }), 0.9)),
  },
  {
    id: 'cobalt', name: 'Blue Hour', by: 'Kenji Arai', year: '2024',
    medium: 'High-gloss lacquer, enamel ears', run: 'Edition of 500', wash: '#8fb0ff', big: true,
    make: () => { const b = gloss('#1f3fc9'); return { head: b, body: b, limbs: b, ears: gloss('#f2c230') }; },
  },
  {
    id: 'garden', name: 'Garden Party', by: 'Lotte Hansen', year: '2026',
    medium: 'Soft vinyl, gouache print', run: 'Edition of 300', wash: '#bfe39a', big: false,
    make: (k) => all(printed(k.art.garden, 1.0, { roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2 })),
  },
  {
    id: 'smoke', name: 'Smoke Signal', by: 'Ilse Brandt', year: '2025',
    medium: 'Clear amber resin', run: 'Edition of 150', wash: '#b9d0ee', big: true,
    make: (k) => all(k.lite
      ? P({ color: '#d98a2b', roughness: 0.08, transparent: true, opacity: 0.72, clearcoat: 1 })
      : P({ color: '#ffc47a', roughness: 0.04, transmission: 1, thickness: 0.22, ior: 1.5, attenuationColor: new THREE.Color('#d9771c'), attenuationDistance: 0.45, clearcoat: 1, specularIntensity: 1 })),
  },
  {
    id: 'mint', name: 'Pistachio', by: 'Studio Ottavo', year: '2024',
    medium: 'Soft-touch matte vinyl', run: 'Edition of 600', wash: '#f6a98f', big: false,
    make: () => all(P({ color: '#a7d68d', roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.5 })),
  },
  {
    id: 'half', name: 'Split Decision', by: 'Noor Haddad', year: '2025',
    medium: 'Half chrome, half matte tangerine', run: 'Edition of 300', wash: '#ff9a6a', big: true,
    make: (k) => all(triplanar(P({ color: '#ffffff', roughness: 1, metalness: 1,
      map: canvasTex(64, (c, s) => { c.fillStyle = '#f2591f'; c.fillRect(0, 0, s, s); c.fillStyle = '#f2f2f4'; c.fillRect(s / 2, 0, s / 2, s); }, k),
      metalnessMap: canvasTex(64, (c, s) => { c.fillStyle = '#000'; c.fillRect(0, 0, s, s); c.fillStyle = '#fff'; c.fillRect(s / 2, 0, s / 2, s); }, k),
      roughnessMap: canvasTex(64, (c, s) => { c.fillStyle = '#b3b3b3'; c.fillRect(0, 0, s, s); c.fillStyle = '#1a1a1a'; c.fillRect(s / 2, 0, s / 2, s); }, k),
    }), 1 / 1.08, new THREE.Vector2(0.5, 0))),
  },
  {
    id: 'stripe', name: 'Beach Club', by: 'Lido Works', year: '2025',
    medium: 'Gloss vinyl, screen-printed', run: 'Edition of 400', wash: '#9fd6e4', big: false,
    make: (k) => all(printed(canvasTex(128, (c, s) => {
      for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#f6f1e7' : '#1f8fa6'; c.fillRect(0, (i * s) / 4, s, s / 4); }
    }, k), 3.4)),
  },
  {
    id: 'gold', name: 'Gilded', by: 'PLAYROOM', year: '2026',
    medium: 'Brushed gold plate', run: 'Edition of 50', wash: '#7fc3c0', big: true,
    make: () => all(metal('#e6bb6a', 0.24)),
  },
  {
    id: 'memphis', name: 'Riso Club', by: 'Marco Bellini Jr.', year: '2025',
    medium: 'Matte vinyl, risograph print', run: 'Edition of 350', wash: '#ff9cd0', big: false,
    make: (k) => all(printed(k.art.memphis, 0.95, { roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.35 })),
  },
  {
    id: 'noir', name: 'Nocturne', by: 'Yumi Okada', year: '2026',
    medium: 'Black lacquer, gold-leaf ears', run: 'Edition of 200', wash: '#ead27e', big: true,
    make: () => { const b = gloss('#141218', { roughness: 0.18 }); return { head: b, body: b, limbs: b, ears: metal('#e2b45e', 0.16) }; },
  },
  {
    id: 'terrazzo', name: 'Piazza', by: 'Atelier Graniglia', year: '2025',
    medium: 'Cast resin terrazzo, polished', run: 'Edition of 300', wash: '#e4d6c3', big: false,
    make: (k) => all(printed(canvasTex(512, (c, s) => {
      c.fillStyle = '#efe6d8'; c.fillRect(0, 0, s, s);
      const r = rng(7), cols = ['#c8452e', '#2f6b4f', '#e9a23b', '#8a7bb8', '#1f1f1f', '#d98ca0'];
      for (let i = 0; i < 300; i++) {
        const x = r() * s, y = r() * s, rad = 3 + r() * 13;
        c.fillStyle = cols[Math.floor(r() * cols.length)];
        c.beginPath();
        for (let a = 0; a < 7; a++) { const t = (a / 7) * Math.PI * 2, q = rad * (0.6 + r() * 0.5); c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); }
        c.fill();
      }
    }, k), 1.5, { roughness: 0.3, clearcoatRoughness: 0.12 })),
  },
  {
    id: 'pearl', name: 'Moonstone', by: 'Maison Lune', year: '2025',
    medium: 'Pearlescent coat over white vinyl', run: 'Edition of 200', wash: '#a99be0', big: true,
    make: () => all(P({ color: '#f1ecfa', roughness: 0.16, metalness: 0.15, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 900 })),
  },
  {
    id: 'dots', name: 'Polka Night', by: 'Yumi Okada', year: '2026',
    medium: 'Gloss vinyl, pad-printed', run: 'Edition of 350', wash: '#ff8577', big: false,
    make: (k) => all(printed(canvasTex(256, (c, s) => {
      c.fillStyle = '#cf2a1f'; c.fillRect(0, 0, s, s); c.fillStyle = '#fff4e6';
      for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) { c.beginPath(); c.arc(x * s, y * s, s * 0.11, 0, 7); c.fill(); }
    }, k), 4)),
  },
];

// left to right along the shelf; the house edition's place is the middle
export const shelfOrder = ['velvet', 'checker', 'willow', 'walnut', 'cobalt', 'garden', 'smoke', 'mint', 'house', 'half', 'stripe', 'gold', 'memphis', 'noir', 'terrazzo', 'pearl', 'dots']
  .map((id) => editions.findIndex((e) => e.id === id));
