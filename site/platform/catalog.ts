// The library in the browser: designs, labels, search, filters, sort, URLs.
import data from 'virtual:catalog';

export type Access = 'free' | 'pro';
export type SortKey = 'featured' | 'newest' | 'popular';

export interface Design {
  slug: string;
  name: string;
  description: string;
  color: string;
  type: string;
  industry: string;
  styles: string[];
  access: Access;
  rank: number;
  added: string;
  cover: boolean;
  poster: string | null;
  preview: string[];
  mp4: string | null;
  prompt: { words: number; lead: string } | null;
  stack: string[];
  colors: string[];
}

export interface Catalog {
  designs: Design[];
  types: Record<string, string>;
  typeLabels: Record<string, string>;
  industries: Record<string, string>;
  styles: Record<string, string>;
  spotlight: string[];
  /** Websites still to work on (the "To work on" tab). */
  todo: string[];
  backgrounds: Background[];
  colors: Swatch[];
}

/** A colour of the colour filter. */
export interface Swatch { key: string; name: string; hex: string }

/** A scene of a design that works alone behind a hero, for the Backgrounds page. */
export interface Background {
  design: string;
  kind: 'image' | 'video';
  name: string;
  src: string;
  thumb: string;
  /** Of a video: its first frame, full size, and the small loop the wall plays. */
  still?: string;
  loop?: string;
  w: number;
  h: number;
  kb: number;
  /** dark or light (measured), and what it shows: see scripts/backgrounds/list.mjs. */
  tags: string[];
}

export const catalog = data as Catalog;
/** The "To work on" tab: not a type, a list kept in designs.mjs. Those
 *  designs show only under that tab, never with the others. */
export const TODO = 'todo';
const todoSet = new Set(catalog.todo);
export const isTodo = (d: Design) => todoSet.has(d.slug);
/** Every design, the ones still being worked on included. */
export const everything = catalog.designs;
/** The designs the library shows everywhere but the "To work on" tab. */
export const designs = everything.filter((d) => !isTodo(d));
export const bySlug = new Map(everything.map((d) => [d.slug, d]));

/** Relative path back to the site root ('./' or '../'), set on <html data-root>. */
export const root = document.documentElement.dataset.root || './';

export const coverUrl = (d: Design, size: 800 | 1600 = 800) =>
  d.cover ? `${root}covers/${d.slug}${size === 800 ? '-800' : ''}.webp` : '';
export const posterUrl = (d: Design) => (d.poster ? root + d.poster : coverUrl(d, 1600));
export const coverSrcset = (d: Design) => (d.cover ? `${root}covers/${d.slug}-800.webp 800w, ${root}covers/${d.slug}.webp 1600w` : '');
export const previewSources = (d: Design) => d.preview.map((ext) => {
  const file = ext === 'mp4' && d.mp4 ? d.mp4 : `${d.slug}.${ext}`;
  return { src: `${root}previews/${encodeURIComponent(file)}`, type: `video/${ext}` };
});
export const liveUrl = (d: Design) => `${root}${d.slug}/`;
/** For now (while the team reviews every design): "Open live" links on cards
 *  and in the viewer. Set to false to take them all away again. */
export const LIVE_LINKS = true;
export const designUrl = (d: Design) => `${root}?d=${d.slug}`;

const newest = designs.reduce((m, d) => (d.added > m ? d.added : m), '');
/** "New" marks only the latest drop, and only for two weeks. */
export const isNew = (d: Design) => d.added === newest && Date.now() - Date.parse(d.added) < 14 * 864e5;

export const typeLabel = (d: Design) => catalog.typeLabels[d.type] ?? d.type;
export const industryLabel = (d: Design) => catalog.industries[d.industry] ?? d.industry;
export const styleLabel = (s: string) => catalog.styles[s] ?? s;
export const colorName = (k: string) => catalog.colors.find((c) => c.key === k)?.name ?? k;

export const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Title case for names that are set in capitals on their own pages. */
export const displayName = (d: Design) => d.name;

export interface Query {
  type: string;
  q: string;
  industries: Set<string>;
  colors: Set<string>;
  access: 'any' | Access;
  sort: SortKey;
}

export const emptyQuery = (): Query => ({ type: 'all', q: '', industries: new Set(), colors: new Set(), access: 'any', sort: 'featured' });

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const haystack = new Map(everything.map((d) => [d.slug, fold([
  d.name, d.slug, d.description, typeLabel(d), industryLabel(d), ...d.styles.map(styleLabel), ...d.colors, ...d.stack, d.access,
].join(' '))]));

const inType = (d: Design, type: string) =>
  type === TODO ? isTodo(d) : !isTodo(d) && (type === 'all' || d.type === type);

export function matches(d: Design, q: Query) {
  if (!inType(d, q.type)) return false;
  if (q.industries.size && !q.industries.has(d.industry)) return false;
  if (q.colors.size && !d.colors.some((c) => q.colors.has(c))) return false;
  if (q.access !== 'any' && d.access !== q.access) return false;
  const terms = fold(q.q).split(/\s+/).filter(Boolean);
  if (terms.length) {
    const h = haystack.get(d.slug)!;
    if (!terms.every((t) => h.includes(t))) return false;
  }
  return true;
}

// Placeholder like counts until the API keeps real ones: steady per design.
// Popular sorts by them; cards show them (plus one for your own like).
export function baseLikes(slug: string) {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 18 + (h % 64);
}

export function run(q: Query) {
  const list = everything.filter((d) => matches(d, q));
  const by: Record<SortKey, (a: Design, b: Design) => number> = {
    featured: (a, b) => a.rank - b.rank,
    newest: (a, b) => b.added.localeCompare(a.added) || a.rank - b.rank,
    popular: (a, b) => baseLikes(b.slug) - baseLikes(a.slug) || a.rank - b.rank,
  };
  return list.sort(by[q.sort]);
}

/** Designs that share the most with this one. */
export function related(d: Design, n = 4) {
  const score = (x: Design) =>
    (x.industry === d.industry ? 3 : 0) + (x.type === d.type ? 2 : 0) + x.styles.filter((s) => d.styles.includes(s)).length;
  return designs.filter((x) => x.slug !== d.slug).sort((a, b) => score(b) - score(a) || a.rank - b.rank).slice(0, n);
}

/* ---------- Ambient colour ---------- */
// Each card lights its surroundings with the colour of its own picture.
// Measured once from the small cover and kept in localStorage.

const AMBIENT_KEY = 'pi.ambient.v1';
let ambientCache: Record<string, string> = {};
try { ambientCache = JSON.parse(localStorage.getItem(AMBIENT_KEY) ?? '{}'); } catch { /* private mode */ }

const hexToRgb = (hex: string) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
};

export function ambientNow(d: Design) {
  return ambientCache[`${d.slug}:${d.added}`] ?? hexToRgb(d.color || '#142028');
}

export function ambient(d: Design, img?: HTMLImageElement): Promise<string> {
  const key = `${d.slug}:${d.added}`;
  if (ambientCache[key]) return Promise.resolve(ambientCache[key]);
  if (!d.cover) return Promise.resolve(ambientNow(d));
  return new Promise((resolve) => {
    const source = img && img.complete && img.naturalWidth ? img : new Image();
    const measure = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 48; c.height = 30;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(source, 0, 0, 48, 30);
        const px = g.getImageData(0, 0, 48, 30).data;
        let r = 0, gg = 0, b = 0, w = 0;
        for (let i = 0; i < px.length; i += 4) {
          const R = px[i], G = px[i + 1], B = px[i + 2];
          const max = Math.max(R, G, B), min = Math.min(R, G, B);
          const sat = max ? (max - min) / max : 0;
          const weight = sat * sat * (max / 255) + 0.02;
          r += R * weight; gg += G * weight; b += B * weight; w += weight;
        }
        r /= w; gg /= w; b /= w;
        // Lift it to a glow: keep the hue, raise brightness.
        const m = Math.max(r, gg, b, 1);
        const lift = Math.min(2.4, 200 / m);
        const out = [r, gg, b].map((v) => Math.round(Math.min(255, v * lift))).join(', ');
        ambientCache[key] = out;
        try { localStorage.setItem(AMBIENT_KEY, JSON.stringify(ambientCache)); } catch { /* full or blocked */ }
        resolve(out);
      } catch { resolve(ambientNow(d)); }
    };
    if (source === img) measure();
    else {
      source.decoding = 'async';
      source.onload = measure;
      source.onerror = () => resolve(ambientNow(d));
      source.src = coverUrl(d, 800);
    }
  });
}
