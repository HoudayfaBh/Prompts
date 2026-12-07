// The WICK collection: thirteen candles, each its own vessel. The house and its
// makers are invented.
import * as THREE from 'three';
import { type Candle, type Kit, vessel, innerAt, waxFill, waxMat, wick, wickMat, glazeLine, ribs, speckle, mottle, label, lathe } from './candle';

export interface Scent {
  id: string; no: string; name: string;
  notes: string;      // what it smells of, one sentence
  made: string;       // the vessel and the wax, one sentence
  burn: string;
  make(k: Kit): Candle;
}

const M = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);
const glass = (k: Kit, tint: string, att: string, dist: number) => k.lite
  ? M({ color: tint, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.42, clearcoat: 1, specularIntensity: 1, depthWrite: false })
  : M({ color: tint, roughness: 0.04, transmission: 1, thickness: 0.12, ior: 1.5, attenuationColor: att, attenuationDistance: dist, clearcoat: 1, specularIntensity: 1 });

// A jar candle: vessel + wax + wick(s) + label.
function jar(k: Kit, o: {
  v: Parameters<typeof vessel>[1]; mat: THREE.Material; wax: string; fill: number;
  wicks?: [number, number][]; lab?: Parameters<typeof label>[0]; labY?: number; labH?: number; labArc?: number;
  extra?: THREE.Mesh[]; flame?: number; glaze?: [string, string, (a: number) => number];
}): Candle {
  const glow = { value: 0 };
  const g = new THREE.Group();
  const vg = vessel(k, o.v);
  if (o.glaze) glazeLine(vg, ...o.glaze);
  const vm = new THREE.Mesh(vg, o.mat);
  const rIn = innerAt(o.v, o.fill) - 0.004;
  const waxTop = o.fill;
  const wax = new THREE.Mesh(waxFill(k, rIn, o.v.base, waxTop), waxMat(o.wax, glow, waxTop, 0.5));
  wax.renderOrder = 1;
  const ws = (o.wicks ?? [[0, 0]]).map(([x, z]) => new THREE.Vector3(x, waxTop - 0.012, z));
  const wm = new THREE.Mesh(mergeWicks(ws), wickMat);
  g.add(wax, wm, vm);
  if (o.lab) g.add(label(o.lab, Math.max(o.v.rb, o.v.rt) + 0.004 + (o.v.belly ?? 0) * 0.9, o.labY ?? 0.36, o.labH ?? 0.3, o.labArc ?? 1.5, k));
  for (const e of o.extra ?? []) g.add(e);
  for (const m of g.children) { m.castShadow = true; m.receiveShadow = true; }
  return { group: g, h: o.v.h, r: Math.max(o.v.rb, o.v.rt) + (o.v.belly ?? 0), wicks: ws.map((w) => w.clone().setY(w.y + 0.07)), flame: o.flame ?? 0.5, glow };
}
const mergeWicks = (ws: THREE.Vector3[]) => {
  const gs = ws.map((w) => wick(w.x, w.y, w.z));
  if (gs.length === 1) return gs[0];
  const all = new THREE.BufferGeometry();
  const pos: number[] = [], nor: number[] = [];
  for (const g of gs) {
    const n = g.toNonIndexed();
    pos.push(...(n.attributes.position.array as Float32Array));
    nor.push(...(n.attributes.normal.array as Float32Array));
  }
  all.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  all.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return all;
};

const ivory = '#f1e8d8';
const tag = (no: string, name: string, line = 'Hand-poured') => [`WICK  ·  No. ${no}`, name, line] as [string, string, string];

export const scents: Scent[] = [
  {
    id: 'fig', no: '01', name: 'Fig Leaf', burn: '55 hours',
    notes: 'Green fig leaf, cut stems and a drop of milk.',
    made: 'Celadon glaze over raw stoneware, coconut and soy wax.',
    make: (k) => jar(k, {
      v: { rb: 0.4, rt: 0.43, h: 1, wall: 0.05, base: 0.08 },
      mat: M({ vertexColors: true, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.15 }),
      glaze: ['#93b79b', '#c9b293', (a) => 0.15 + Math.max(0, Math.sin(a * 5)) * 0.06 + Math.sin(a * 13) * 0.012],
      wax: ivory, fill: 0.955,
      lab: { paper: '#efe7d6', ink: '#33442f', edge: '#7c9a7e', lines: tag('01', 'Fig Leaf') }, labY: 0.4, labH: 0.3, labArc: 1.35,
    }),
  },
  {
    id: 'tea', no: '02', name: 'Black Tea', burn: '60 hours',
    notes: 'Smoked lapsang, dried plum and old paper.',
    made: 'Matte black stoneware with a bare clay foot, soy wax.',
    make: (k) => jar(k, {
      v: { rb: 0.43, rt: 0.4, h: 0.92, wall: 0.05, base: 0.08, belly: 0.03 },
      mat: M({ vertexColors: true, roughness: 0.82, clearcoat: 0.08 }),
      glaze: ['#1f1d1c', '#7a6552', () => 0.07],
      wax: '#efe6d3', fill: 0.875,
      lab: { ink: '#d4ae69', metal: true, lines: tag('02', 'Black Tea', 'Smoke & plum') }, labY: 0.36, labH: 0.3, labArc: 1.5,
    }),
  },
  {
    id: 'amber', no: '03', name: 'Amber Room', burn: '50 hours',
    notes: 'Labdanum, warm resin and a split vanilla pod.',
    made: 'Faceted amber glass, poured with soy wax.',
    make: (k) => {
      const c = jar(k, {
        v: { rb: 0.4, rt: 0.42, h: 0.96, wall: 0.035, base: 0.11, n: 10 },
        mat: Object.assign(glass(k, '#ffd08f', '#c06a16', 0.32), { flatShading: true }),
        wax: '#f4e2bd', fill: 0.915,
        lab: { ink: '#fff6e4', lines: tag('03', 'Amber Room', 'Resin & vanilla') }, labY: 0.3, labH: 0.28, labArc: 1.2,
      });
      return c;
    },
  },
  {
    id: 'beeswax', no: '04', name: 'Beeswax', burn: '70 hours',
    notes: 'Pure beeswax, warm honeycomb and nothing else.',
    made: 'A ribbed pillar of unbleached beeswax, tied with a paper band.',
    make: (k) => {
      const glow = { value: 0 };
      const r = 0.36, h = 1.32;
      const g = new THREE.Group();
      const body = ribs(lathe([[0, 0], [r - 0.03, 0], [r, 0.03], [r, h - 0.06], [r - 0.03, h - 0.015], [r - 0.08, h - 0.02], [r * 0.45, h - 0.045], [0, h - 0.05]], k.lite ? 64 : 128), 18, 0.035, r * 0.8);
      const wax = new THREE.Mesh(body, waxMat('#d89a3a', glow, h - 0.05, 0.32, { roughness: 0.62 }));
      const top = new THREE.Vector3(0, h - 0.05, 0);
      g.add(wax, new THREE.Mesh(wick(0, top.y - 0.01, 0, 0.08), wickMat));
      g.add(label({ paper: '#c8ab82', ink: '#3a2611', lines: tag('04', 'Beeswax', 'Unbleached') }, r + 0.008, 0.42, 0.3, 1.25, k));
      for (const m of g.children) { m.castShadow = true; m.receiveShadow = true; }
      return { group: g, h, r, wicks: [top.setY(top.y + 0.07)], flame: 0.42, glow };
    },
  },
  {
    id: 'salt', no: '05', name: 'Salt Air', burn: '45 hours',
    notes: 'Sea salt, driftwood and cotton dried in the sun.',
    made: 'A wide bowl of speckled white stoneware with three wicks.',
    make: (k) => {
      const t = speckle('#ece6dc', '#4b3a2c'); t.repeat.set(3, 1.2); t.anisotropy = k.aniso;
      return jar(k, {
        v: { rb: 0.5, rt: 0.6, h: 0.52, wall: 0.05, base: 0.07, foot: 0.05 },
        mat: M({ map: t, roughness: 0.5, clearcoat: 0.35 }),
        wax: '#f3ede2', fill: 0.475, wicks: [[0, -0.22], [-0.2, 0.12], [0.2, 0.12]], flame: 0.3,
        lab: { ink: '#2f4c6e', lines: tag('05', 'Salt Air', 'Three wicks') }, labY: 0.13, labH: 0.24, labArc: 1.1,
      });
    },
  },
  {
    id: 'cedar', no: '06', name: 'Cedar Smoke', burn: '55 hours',
    notes: 'Atlas cedar, birch tar and a fireplace gone cold.',
    made: 'Smoked grey glass, soy wax.',
    make: (k) => jar(k, {
      v: { rb: 0.41, rt: 0.42, h: 1.02, wall: 0.035, base: 0.12 },
      mat: glass(k, '#c9ccd2', '#3d3c42', 0.22),
      wax: '#ece5d8', fill: 0.975,
      lab: { ink: '#f3efe8', lines: tag('06', 'Cedar Smoke', 'Wood & tar') }, labY: 0.34, labH: 0.3, labArc: 1.3,
    }),
  },
  {
    id: 'house', no: '00', name: 'Late Light', burn: '80 hours',
    notes: 'Saffron, rose absolute and a slow base of oud wood.',
    made: 'Oxblood glaze with a brass band, the house candle since the first winter.',
    make: (k) => {
      const band = lathe([[0.452, 0.2], [0.462, 0.205], [0.462, 0.245], [0.452, 0.25]], k.lite ? 48 : 96);
      const brass = new THREE.Mesh(band, M({ color: '#d0a45a', metalness: 1, roughness: 0.26 }));
      return jar(k, {
        v: { rb: 0.45, rt: 0.42, h: 1.06, wall: 0.05, base: 0.09, belly: 0.025 },
        mat: M({ vertexColors: true, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }),
        glaze: ['#5a0f14', '#c3a383', (a) => 0.1 + Math.max(0, Math.sin(a * 4 + 1)) * 0.05],
        wax: '#efe0c7', fill: 1.015, extra: [brass],
        lab: { ink: '#d9b26a', metal: true, lines: tag('00', 'Late Light', 'The house candle') }, labY: 0.45, labH: 0.32, labArc: 1.4,
      });
    },
  },
  {
    id: 'orange', no: '07', name: 'Orange Grove', burn: '40 hours',
    notes: 'Bitter orange, neroli and a warm terracotta wall.',
    made: 'A brass travel tin with a wrapped paper label, soy wax.',
    make: (k) => jar(k, {
      v: { rb: 0.47, rt: 0.47, h: 0.6, wall: 0.018, base: 0.025, foot: 0.02 },
      mat: M({ color: '#c99d55', metalness: 1, roughness: 0.3 }),
      wax: '#f6e7cf', fill: 0.565, flame: 0.32,
      lab: { paper: '#de6a2c', ink: '#fff1df', lines: tag('07', 'Orange Grove', 'Travel tin') }, labY: 0.12, labH: 0.36, labArc: 2.1,
    }),
  },
  {
    id: 'rose', no: '08', name: 'Rose Clay', burn: '50 hours',
    notes: 'Damask rose, wet clay and pink pepper.',
    made: 'An unglazed terracotta pot with a thrown collar, soy wax.',
    make: (k) => {
      const t = mottle('#b55f3d', ['#8d3f25', '#d07a52', '#a24e31']); t.repeat.set(2, 1); t.anisotropy = k.aniso;
      const mat = M({ map: t, roughness: 0.95 });
      const collar = new THREE.Mesh(lathe([[0.43, 0.8], [0.485, 0.8], [0.5, 0.82], [0.5, 0.95], [0.485, 0.97], [0.45, 0.97]], k.lite ? 48 : 96), mat);
      return jar(k, {
        v: { rb: 0.34, rt: 0.45, h: 0.97, wall: 0.05, base: 0.08 },
        mat, wax: '#f4e4dc', fill: 0.925, extra: [collar],
        lab: { paper: '#f2d3cb', ink: '#7a2e22', lines: tag('08', 'Rose Clay', 'Rose & pepper') }, labY: 0.34, labH: 0.28, labArc: 1.3,
      });
    },
  },
  {
    id: 'taper', no: '09', name: 'Long Table', burn: '10 hours a pair',
    notes: 'Unscented dinner candles, dipped by hand forty times.',
    made: 'A pair of oxblood tapers in a turned brass holder.',
    make: (k) => {
      const glow = { value: 0 };
      const g = new THREE.Group();
      const brassM = M({ color: '#cfa35b', metalness: 1, roughness: 0.24 });
      const h = 2.5, tx = 0.2;
      const holder = (x: number) => {
        const p = lathe([[0, 0], [0.19, 0], [0.205, 0.02], [0.19, 0.045], [0.06, 0.07], [0.05, 0.2], [0.085, 0.24], [0.118, 0.3], [0.108, 0.33], [0.092, 0.33], [0.092, 0.27], [0, 0.27]], k.lite ? 32 : 64);
        p.translate(x, 0, 0);
        return new THREE.Mesh(p, brassM);
      };
      const taper = (x: number) => {
        const p = lathe([[0, 0.27], [0.088, 0.27], [0.086, 1.0], [0.078, h - 0.16], [0.066, h - 0.04], [0.04, h - 0.01], [0, h]], k.lite ? 24 : 48);
        p.translate(x, 0, 0);
        return new THREE.Mesh(p, waxMat('#7c1820', glow, h, 0.22, { roughness: 0.35 }));
      };
      g.add(holder(-tx), holder(tx), taper(-tx), taper(tx));
      g.add(new THREE.Mesh(wick(-tx, h - 0.01, 0, 0.08), wickMat), new THREE.Mesh(wick(tx, h - 0.01, 0, 0.08), wickMat));
      for (const m of g.children) { m.castShadow = true; m.receiveShadow = true; }
      return { group: g, h: h + 0.06, r: 0.42, wicks: [new THREE.Vector3(-tx, h + 0.06, 0), new THREE.Vector3(tx, h + 0.06, 0)], flame: 0.36, glow };
    },
  },
  {
    id: 'vetiver', no: '10', name: 'Vetiver', burn: '65 hours',
    notes: 'Haitian vetiver, grapefruit peel and warm stone.',
    made: 'Cast concrete, thick-walled, soy wax.',
    make: (k) => {
      const t = mottle('#a19c93', ['#8a857c', '#b4afa6', '#77726a'], 1200, 14); t.repeat.set(2, 1); t.anisotropy = k.aniso;
      return jar(k, {
        v: { rb: 0.44, rt: 0.44, h: 0.78, wall: 0.09, base: 0.1, foot: 0.015 },
        mat: M({ map: t, roughness: 0.96 }),
        wax: '#ede6da', fill: 0.715,
        lab: { ink: '#2a2826', lines: tag('10', 'Vetiver', 'Root & stone') }, labY: 0.24, labH: 0.3, labArc: 1.3,
      });
    },
  },
  {
    id: 'moss', no: '11', name: 'Moss Garden', burn: '55 hours',
    notes: 'Oakmoss, rain on pine needles and green tea.',
    made: 'Hand-blown green glass with a soft belly, soy wax.',
    make: (k) => jar(k, {
      v: { rb: 0.38, rt: 0.38, h: 1, wall: 0.035, base: 0.1, belly: 0.06 },
      mat: glass(k, '#d5ebcb', '#2f6a3b', 0.3),
      wax: '#eee9dc', fill: 0.955,
      lab: { ink: '#f4f8ee', lines: tag('11', 'Moss Garden', 'Moss & rain') }, labY: 0.36, labH: 0.3, labArc: 1.25,
    }),
  },
  {
    id: 'ember', no: '12', name: 'Ember', burn: '60 hours',
    notes: 'Oud, smoked leather and black pepper.',
    made: 'Black glass with a gold-printed label, soy wax.',
    make: (k) => jar(k, {
      v: { rb: 0.42, rt: 0.42, h: 1.0, wall: 0.035, base: 0.1 },
      mat: M({ color: '#0e0c0d', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1 }),
      wax: '#efe5d4', fill: 0.955,
      lab: { ink: '#d8b46c', metal: true, lines: tag('12', 'Ember', 'Leather & pepper') }, labY: 0.36, labH: 0.3, labArc: 1.4,
    }),
  },
];

export const shelfOrder = ['fig', 'tea', 'amber', 'beeswax', 'salt', 'cedar', 'house', 'orange', 'rose', 'taper', 'vetiver', 'moss', 'ember']
  .map((id) => scents.findIndex((s) => s.id === id));
