// The site's palette. Pastel (blush, lilac, aqua, lime, with white light) is
// the main one since 2026-12-15: every platform page is written with
// <html data-palette="pastel"> and the pastel meadow still, so it is there
// from the first paint. Other palettes, one link each: ?palette=azure (the
// logo's aqua and cerulean, '' below, the earlier main look) and
// ?palette=sunset (cream, peach, teal). The meadow still, the fireflies, the
// headline's lit word, the light buttons and the pricing light take the
// palette (palettes.css, meadow.ts); an asked-for palette rides along on
// every link inside the site.
export type Palette = '' | 'sunset' | 'pastel';

const MAIN: Palette = 'pastel';
const NAMES: Palette[] = ['sunset', 'pastel'];
const asked = new URLSearchParams(location.search).get('palette');
export const palette: Palette = asked === 'azure' ? '' : NAMES.includes(asked as Palette) ? (asked as Palette) : MAIN;

/** The meadow still for the palette in use. */
export const meadowFile = () => (palette ? `meadow-${palette}.webp` : 'meadow.webp');

/** Firefly core, halo and the light they cast, per palette. */
export const fireflyTint = (): [number[], number[], number[]] => {
  if (palette === 'sunset') return [[1, .96, .88], [1, .72, .52], [1, .82, .62]];
  if (palette === 'pastel') return [[1, 1, 1], [.5, .44, .72], [.16, .14, .2]];
  return [[.9, 1, .98], [.45, .85, .9], [.5, .95, 1]];
};

export function initPalette() {
  const html = document.documentElement;
  if (palette) html.dataset.palette = palette; else delete html.dataset.palette;
  // The main palette is already in the page; only an asked-for one needs more.
  if (!asked || palette === MAIN) return;
  // The banner stills from the first paint.
  const still = (root: string) => `url(${root}banners/${meadowFile()})`;
  const root = html.dataset.root || './';
  document.querySelectorAll<HTMLElement>('.band-still').forEach((n) => { n.style.backgroundImage = still(root); });
  document.querySelectorAll<HTMLElement>('.top.is-meadow').forEach((n) => { n.style.backgroundImage = still(root); });
  // Keep the palette on every link inside the site.
  const keep = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.origin !== location.origin || a.target === '_blank') return;
    const u = new URL(a.href);
    if (u.searchParams.get('palette') === asked) return;
    u.searchParams.set('palette', asked);
    a.href = u.toString();
  };
  for (const ev of ['pointerdown', 'focusin', 'click', 'auxclick']) document.addEventListener(ev, keep, true);
}
