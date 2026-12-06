import * as THREE from 'three';

// Film and type are drawn on 2D canvases once, at load.

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
};

const round = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

export type Strip = { tex: THREE.DataTexture; w: number; h: number; frames: number; wide: number; pitch: number };

/**
 * A length of developed film, hanging: 35mm (six frames, perforated) or 120 roll film (three square frames).
 * R = the picture as a positive, G = inside a frame, B = edge printing, A = film (0 in the perforations).
 * 's' is pixels per millimetre.
 */
export function stripTexture(imgs: HTMLImageElement[], seed: number, kind: '35' | '120', s: number, anisotropy: number): Strip {
  const rand = rng(seed * 7919 + 13);
  const is35 = kind === '35';
  const wide = is35 ? 35 : 61.5, pitch = is35 ? 38 : 62, frames = is35 ? 6 : 3;
  const fw = is35 ? 24 : 56, fh = is35 ? 36 : 56, fx = is35 ? 5.5 : 2.75;
  const w = Math.round(wide * s), h = Math.round(pitch * frames * s);
  const [, gi] = canvas(w, h);
  const [, gm] = canvas(w, h);
  gi.fillStyle = '#000'; gi.fillRect(0, 0, w, h);
  gm.fillStyle = '#000'; gm.fillRect(0, 0, w, h);
  gm.globalCompositeOperation = 'lighter';

  const first = Math.floor(rand() * 30) + 2;
  const order = imgs.map((_, i) => i).sort(() => rand() - 0.5);
  for (let f = 0; f < frames; f++) {
    const x = fx * s, y = (f * pitch + (pitch - fh) / 2) * s, ww = fw * s, hh = fh * s;
    // a crop of one photograph, as another frame of the same roll would be
    const img = imgs[order[(f + Math.floor(rand() * 2)) % order.length]];
    const pw = img.naturalWidth, ph = img.naturalHeight, fa = fw / fh;
    const zoom = 1 + rand() * 0.75;
    let cw: number, ch: number;
    if (pw / ph > fa) { ch = ph / zoom; cw = ch * fa; } else { cw = pw / zoom; ch = cw / fa; }
    const sx = (pw - cw) * rand(), sy = (ph - ch) * rand();
    gi.globalAlpha = 0.72 + rand() * 0.28;           // not every frame was exposed alike
    gi.drawImage(img, sx, sy, cw, ch, x, y, ww, hh);
    gi.globalAlpha = 1;
    gm.fillStyle = '#00ff00';
    gm.fillRect(x, y, ww, hh);

    // edge printing, running up the film
    gm.fillStyle = '#0000ff';
    const no = first + (frames - 1 - f);
    const put = (text: string, px: number, py: number, size: number) => {
      gm.save();
      gm.translate(px, py);
      gm.rotate(-Math.PI / 2);
      gm.font = `700 ${size}px "Courier Prime", "Courier New", monospace`;
      gm.textBaseline = 'middle';
      gm.fillText(text, 0, 0);
      gm.restore();
    };
    if (is35) {
      const ts = Math.max(7, 1.55 * s);
      put(String(no), 1.02 * s, y + hh * 0.92, ts);
      put(`${no}A`, 1.02 * s, y + hh * 0.42, ts);
      put(f % 2 ? 'NEGATIVE 400' : 'SAFETY FILM', (wide - 1.02) * s, y + hh * 0.86, ts);
      // the little latent bar code
      for (let j = 0; j < 9; j++) if (rand() > 0.4) gm.fillRect((wide - 1.6) * s, y + hh * 0.18 + j * 0.9 * s, 1.2 * s, 0.5 * s);
    } else {
      const ts = Math.max(8, 1.9 * s);
      put(`▸ ${no}`, 1.35 * s, y + hh * 0.62, ts);
      put('NEGATIVE PAN 400', (wide - 1.35) * s, y + hh * 0.86, ts);
      put(`${no}`, (wide - 1.35) * s, y + hh * 0.14, ts);
    }
  }
  if (is35) {
    // perforations: eight to a frame on each side
    gm.fillStyle = '#ff0000';
    const n = Math.round((pitch * frames) / 4.75);
    for (let j = 0; j < n; j++) {
      const y = ((j + 0.5) * 4.75 - 0.99) * s;
      for (const x of [2.0, wide - 2.0 - 2.8]) { round(gm, x * s, y, 2.8 * s, 1.98 * s, 0.5 * s); gm.fill(); }
    }
  }

  const a = gi.getImageData(0, 0, w, h).data, b = gm.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const src = y * w * 4, dst = (h - 1 - y) * w * 4;   // flipped: v = 1 is the top of the strip
    for (let x = 0; x < w * 4; x += 4) {
      out[dst + x] = a[src + x];
      out[dst + x + 1] = b[src + x + 1];
      out[dst + x + 2] = b[src + x + 2];
      out[dst + x + 3] = 255 - b[src + x];
    }
  }
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return { tex, w, h, frames, wide, pitch };
}

export type Type = { tex: THREE.CanvasTexture; ratio: number };
type Line = { text: string; font: string; size: number; track?: number; lead?: number };

const hasTracking = 'letterSpacing' in CanvasRenderingContext2D.prototype;

/** Lines of white type on a clear ground. Sizes are in canvas pixels; the texture is as wide as its widest line. */
export function typeTexture(lines: Line[], align: 'left' | 'center', anisotropy: number, maxW = 4096): Type {
  const [, g0] = canvas(8, 8);
  const set = (g: CanvasRenderingContext2D, l: Line) => {
    g.font = l.font.replace('$', `${l.size}px`);
    if (hasTracking) (g as unknown as { letterSpacing: string }).letterSpacing = `${(l.track ?? 0) * l.size}px`;
  };
  const widths = lines.map((l) => { set(g0, l); return g0.measureText(l.text).width; });
  const pad = Math.ceil(lines[0].size * 0.16);
  const natural = Math.max(...widths) + pad * 2;
  const k = Math.min(1, maxW / natural);
  const W = Math.ceil(natural * k);
  const H = Math.ceil((lines.reduce((sum, l) => sum + l.size * (l.lead ?? 1.06), 0) + pad * 2) * k);
  const [c, g] = canvas(W, H);
  g.scale(k, k);
  g.fillStyle = '#fff';
  g.textBaseline = 'alphabetic';
  let y = pad;
  lines.forEach((l, i) => {
    set(g, l);
    y += l.size * (l.lead ?? 1.06);
    const x = align === 'center' ? (natural - widths[i]) / 2 : pad;
    g.fillText(l.text, x, y - l.size * 0.24);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  return { tex, ratio: W / H };
}
