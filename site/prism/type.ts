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

/** One practice card: the picture, a number, a title and a line, as it is printed inside the glass. */
export function card(img: HTMLImageElement | ImageBitmap, n: string, title: string, line: string, W = 960, H = 1280) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const iw = img.width, ih = img.height;
  const k = Math.max(W / iw, H / ih);
  x.drawImage(img, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
  let g = x.createLinearGradient(0, H * 0.45, 0, H);
  g.addColorStop(0, 'rgba(6,6,10,0)'); g.addColorStop(0.55, 'rgba(6,6,10,.55)'); g.addColorStop(1, 'rgba(6,6,10,.86)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createLinearGradient(0, 0, 0, H * 0.2);
  g.addColorStop(0, 'rgba(6,6,10,.45)'); g.addColorStop(1, 'rgba(6,6,10,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H * 0.2);
  const pad = W * 0.075;
  x.fillStyle = '#f4f4f6';
  x.textBaseline = 'alphabetic';
  void n; // no small corner labels on the cards
  // title, one or two lines, as large as fits
  const words = title.split(' ');
  const lines = words.length > 1 && title.length > 11 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [title];
  let size = W * 0.135;
  x.font = `700 ${size}px ${DISPLAY}`;
  const widest = Math.max(...lines.map((l) => x.measureText(l).width));
  if (widest > W - pad * 2) size *= (W - pad * 2) / widest;
  x.font = `700 ${size}px ${DISPLAY}`;
  const lead = size * 0.92;
  // the line under the title, wrapped
  x.font = `500 ${W * 0.036}px ${DISPLAY}`;
  const words2 = line.split(' ');
  const sub: string[] = [];
  let cur = '';
  for (const w of words2) { const t = cur ? `${cur} ${w}` : w; if (x.measureText(t).width > W - pad * 2.2) { sub.push(cur); cur = w; } else cur = t; }
  if (cur) sub.push(cur);
  const subLead = W * 0.048;
  const bottom = H - pad;
  x.fillStyle = 'rgba(244,244,246,.74)';
  sub.forEach((l, i) => x.fillText(l, pad, bottom - (sub.length - 1 - i) * subLead));
  x.fillStyle = '#f4f4f6';
  x.font = `700 ${size}px ${DISPLAY}`;
  if ('letterSpacing' in x) (x as unknown as { letterSpacing: string }).letterSpacing = `${-size * 0.04}px`;
  const top = bottom - (sub.length - 1) * subLead - W * 0.075;
  lines.forEach((l, i) => x.fillText(l, pad - size * 0.04, top - (lines.length - 1 - i) * lead));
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
