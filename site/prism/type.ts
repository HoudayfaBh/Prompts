// Type drawn to canvases for the passes that must bend it (the glass cannot refract HTML).
export const DISPLAY = '"Host Grotesk Variable", "Host Grotesk", system-ui, sans-serif';

/** Draws `text` with tracking (em) letter by letter; returns the advance width. */
function tracked(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, track: number, draw = true) {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (draw) ctx.fillText(ch, x + w, y);
    w += ctx.measureText(ch).width;
    // pair kerning from the font: measure pair minus singles
    if (i < text.length - 1) {
      const pair = ctx.measureText(ch + text[i + 1]).width - ctx.measureText(ch).width - ctx.measureText(text[i + 1]).width;
      w += pair;
    }
    if (i < text.length - 1) w += track * size;
  }
  return w;
}

/** The hero wordmark: black on white, the size of the screen. Read as coverage = 1 - red. */
export function wordmark(canvas: HTMLCanvasElement, cssW: number, cssH: number, dpr: number, portrait: boolean) {
  const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'alphabetic';
  const track = -0.055;
  const word = 'PRISM';
  let size = 100;
  ctx.font = `800 ${size}px ${DISPLAY}`;
  // portrait screens set the word on its side, reading upwards, as tall as the screen allows
  const target = portrait ? H * 0.66 : W * 0.9;
  size = (size * target) / tracked(ctx, word, 0, 0, size, track, false);
  if (portrait) size = Math.min(size, W * 0.62 / 0.72);
  ctx.font = `800 ${size}px ${DISPLAY}`;
  const w = tracked(ctx, word, 0, 0, size, track, false);
  const capH = ctx.measureText('PRISM').actualBoundingBoxAscent;
  const cy = H * (portrait ? 0.41 : 0.535);
  if (portrait) {
    ctx.save();
    ctx.translate(W / 2 + capH / 2, cy);
    ctx.rotate(-Math.PI / 2);
    tracked(ctx, word, -w / 2, 0, size, track);
    ctx.restore();
  } else tracked(ctx, word, (W - w) / 2, cy + capH / 2, size, track);
  return { size: size / dpr, capH: capH / dpr, cy: cy / dpr };
}

/** The sentence of chapter 2: white on transparent, as large as the texture allows. */
export function statement(canvas: HTMLCanvasElement, lines: string[], maxW = 2048) {
  const ctx = canvas.getContext('2d')!;
  const probe = 200;
  ctx.font = `700 ${probe}px ${DISPLAY}`;
  const track = -0.035;
  const widest = Math.max(...lines.map((l) => tracked(ctx, l, 0, 0, probe, track, false)));
  const pad = 0.06;
  const size = (probe * maxW * (1 - pad * 2)) / widest;
  const lead = size * 0.98;
  const W = maxW, H = Math.ceil(lead * lines.length + size * 0.5);
  canvas.width = W; canvas.height = H;
  ctx.clearRect(0, 0, W, H);
  ctx.font = `700 ${size}px ${DISPLAY}`;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  const capH = ctx.measureText('H').actualBoundingBoxAscent;
  const top = (H - (lead * (lines.length - 1) + capH)) / 2;
  lines.forEach((l, i) => {
    const w = tracked(ctx, l, 0, 0, size, track, false);
    tracked(ctx, l, (W - w) / 2, top + capH + i * lead, size, track);
  });
  return W / H;
}

const MONO = '"Martian Mono", ui-monospace, monospace';

/** Where the print sits on a card, as fractions of the card width (m, r) and height (h). */
export const CARD_PIC = { m: 0.065, h: 0.665, r: 0.042 };

/**
 * One practice card, as it is printed inside the glass: a photograph inset with rounded
 * corners, and under it the title and one line. Everything else stays transparent, so the
 * shader shows frosted glass there.
 */
export function card(img: HTMLImageElement | ImageBitmap, title: string, line: string, W = 960, H = 1280) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const m = W * CARD_PIC.m, pw = W - 2 * m, ph = H * CARD_PIC.h, r = W * CARD_PIC.r;
  x.save();
  x.beginPath();
  x.roundRect(m, m, pw, ph, r);
  x.clip();
  const iw = img.width, ih = img.height;
  const k = Math.max(pw / iw, ph / ih);
  x.drawImage(img, m + (pw - iw * k) / 2, m + (ph - ih * k) / 2, iw * k, ih * k);
  // a breath of shade at the foot of the print, so it sits in the glass
  const g = x.createLinearGradient(0, m + ph * 0.8, 0, m + ph);
  g.addColorStop(0, 'rgba(6,6,10,0)'); g.addColorStop(1, 'rgba(6,6,10,.28)');
  x.fillStyle = g; x.fillRect(m, m, pw, ph);
  x.restore();

  x.textBaseline = 'alphabetic';
  let size = W * 0.092;
  x.font = `700 ${size}px ${DISPLAY}`;
  const tw = tracked(x, title, 0, 0, size, -0.035, false);
  if (tw > pw) size *= pw / tw;
  x.font = `700 ${size}px ${DISPLAY}`;
  x.fillStyle = '#f4f4f6';
  const ty = m + ph + H * 0.098;
  tracked(x, title, m - size * 0.03, ty, size, -0.035);

  const fs = W * 0.032;
  x.font = `500 ${fs}px ${DISPLAY}`;
  x.fillStyle = 'rgba(244,244,246,.66)';
  const lines: string[] = [];
  let cur = '';
  for (const w of line.split(' ')) { const t = cur ? `${cur} ${w}` : w; if (x.measureText(t).width > pw * 0.92) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  // no lonely last word: pull one down from the line above
  if (lines.length > 1 && !lines[lines.length - 1].includes(' ')) {
    const prev = lines[lines.length - 2].split(' ');
    lines[lines.length - 1] = `${prev.pop()} ${lines[lines.length - 1]}`;
    lines[lines.length - 2] = prev.join(' ');
  }
  lines.forEach((l, i) => x.fillText(l, m, ty + H * 0.056 + i * fs * 1.36));
  return c;
}

/** One cycle of the marquee: white on transparent, read through alpha. */
export function marquee(canvas: HTMLCanvasElement, items: string[], H = 360) {
  const x = canvas.getContext('2d')!;
  const size = H * 0.78;
  x.font = `600 ${size}px ${DISPLAY}`;
  const gap = size * 0.55;
  const mark = size * 0.3; // a small triangle between the words
  const widths = items.map((t) => tracked(x, t, 0, 0, size, -0.04, false));
  const W = Math.ceil(widths.reduce((a, b) => a + b, 0) + items.length * (gap * 2 + mark));
  canvas.width = W; canvas.height = H;
  x.clearRect(0, 0, W, H);
  x.font = `600 ${size}px ${DISPLAY}`;
  x.fillStyle = '#fff';
  x.textBaseline = 'alphabetic';
  const capH = x.measureText('H').actualBoundingBoxAscent;
  const base = (H + capH) / 2;
  let px = 0;
  items.forEach((t, i) => {
    tracked(x, t, px, base, size, -0.04);
    px += widths[i] + gap;
    const cy = H / 2;
    x.beginPath(); x.moveTo(px + mark / 2, cy - mark * 0.45); x.lineTo(px + mark, cy + mark * 0.42); x.lineTo(px, cy + mark * 0.42); x.closePath(); x.fill();
    px += mark + gap;
  });
  return W / H;
}

/** An index picture with its caption underneath, on transparent. Returns the share of the height that is picture. */
export function indexPic(img: HTMLImageElement | ImageBitmap, name: string, meta: string, maxW = 900) {
  const iw = img.width, ih = img.height;
  const k = Math.min(1, maxW / Math.max(iw, ih));
  const w = Math.round(iw * k), h = Math.round(ih * k);
  const capH = Math.round(Math.max(w, h) * 0.07);
  const c = document.createElement('canvas');
  c.width = w; c.height = h + capH;
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0, w, h);
  const fs = capH * 0.38;
  x.font = `400 ${fs}px ${MONO}`;
  x.textBaseline = 'alphabetic';
  x.fillStyle = 'rgba(244,244,246,.92)';
  x.fillText(name.toUpperCase(), 0, h + capH * 0.68);
  x.fillStyle = 'rgba(244,244,246,.5)';
  const m = meta.toUpperCase();
  x.fillText(m, w - x.measureText(m).width, h + capH * 0.68);
  return { canvas: c, aspect: w / (h + capH), picShare: h / (h + capH) };
}

/** Big words for the index, white on transparent. */
export function words(lines: string[], W = 2048) {
  const c = document.createElement('canvas');
  const aspect = statement(c, lines, W);
  return { canvas: c, aspect };
}
