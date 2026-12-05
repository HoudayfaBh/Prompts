// Colour trials, one link each: ?palette=sunset (cream, peach, teal) and
// ?palette=pastel (blush, lilac, aqua, lime). The meadow still, the fireflies,
// the headline's lit word, the light buttons and the pricing light take the
// palette (palettes.css, meadow.ts); the choice rides along on every link
// inside the site. Without the parameter the site is as it always is.
export type Palette = '' | 'sunset' | 'pastel';

const NAMES: Palette[] = ['sunset', 'pastel'];
const asked = new URLSearchParams(location.search).get('palette') as Palette;
export const palette: Palette = NAMES.includes(asked) ? asked : '';

/** The meadow still for the palette in use. */
export const meadowFile = () => (palette ? `meadow-${palette}.webp` : 'meadow.webp');

/** Firefly core, halo and the light they cast, per palette. */
export const fireflyTint = (): [number[], number[], number[]] => {
  if (palette === 'sunset') return [[1, .96, .88], [1, .72, .52], [1, .82, .62]];
  if (palette === 'pastel') return [[1, 1, 1], [.5, .44, .72], [.16, .14, .2]];
  return [[.9, 1, .98], [.45, .85, .9], [.5, .95, 1]];
};

export function initPalette() {
  if (!palette) return;
  const html = document.documentElement;
  html.dataset.palette = palette;
  // The banner stills from the first paint.
  const still = (root: string) => `url(${root}banners/${meadowFile()})`;
  const root = html.dataset.root || './';
  document.querySelectorAll<HTMLElement>('.band-still').forEach((n) => { n.style.backgroundImage = still(root); });
  document.querySelectorAll<HTMLElement>('.top.is-meadow').forEach((n) => n.style.setProperty('--meadow', still(root)));
  // Keep the palette on every link inside the site.
  const keep = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.origin !== location.origin || a.target === '_blank') return;
    const u = new URL(a.href);
    if (u.searchParams.get('palette') === palette) return;
    u.searchParams.set('palette', palette);
    a.href = u.toString();
  };
  for (const ev of ['pointerdown', 'focusin', 'click', 'auxclick']) document.addEventListener(ev, keep, true);
}
