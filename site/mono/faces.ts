// The printed backs of the leporello: three spreads, cover + picture, drawn once in the brand fonts.
// Everything comes from `brand` (colours, words) and the pictures handed in, so a re-brand needs no drawing code.

export type Brand = { ivory: string; paper: string; butter: string; indigo: string; ink: string; peri: string };
export type Discipline = { n: string; word: [string, string?]; items: string[]; bg: string; ink: string; accent: string; shape: 'quarter' | 'half' | 'circle' };

const W = 640, H = 1280, M = 52;
const SANS = '"Gabarito Variable", system-ui, sans-serif';
const SERIF = '"Bodoni Moda Variable", Didot, serif';

function cv() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  return [c, c.getContext('2d')!] as const;
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5) {
  const a = img.naturalWidth / img.naturalHeight, b = w / h;
  let sw = img.naturalWidth, sh = img.naturalHeight;
  if (a > b) sw = sh * b; else sh = sw / b;
  ctx.drawImage(img, (img.naturalWidth - sw) * fx, (img.naturalHeight - sh) * fy, sw, sh, x, y, w, h);
}

function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, max: number, cap: number) {
  ctx.font = font(100);
  const w = ctx.measureText(text).width;
  const px = Math.min(cap, (100 * max) / w);
  ctx.font = font(px);
  return px;
}

function discipline(d: Discipline) {
  const [c, ctx] = cv();
  ctx.fillStyle = d.bg; ctx.fillRect(0, 0, W, H);

  // the brand shape, bleeding off the bottom
  ctx.fillStyle = d.accent;
  ctx.beginPath();
  if (d.shape === 'quarter') { ctx.moveTo(0, H); ctx.arc(0, H, W - 40, -Math.PI / 2, 0); ctx.closePath(); }
  if (d.shape === 'half') { ctx.arc(W / 2, H, W / 2 - 8, Math.PI, 0); ctx.closePath(); }
  if (d.shape === 'circle') { ctx.arc(W - 150, H - 300, 210, 0, Math.PI * 2); }
  ctx.fill();

  ctx.fillStyle = d.ink;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 26px ${SANS}`;
  ctx.fillText(d.n, M, M + 30);
  ctx.textAlign = 'right';
  ctx.fillText('MONO & CO.', W - M, M + 30);
  ctx.textAlign = 'left';

  // the discipline, set as big as the panel allows
  let y = 300;
  const px = fit(ctx, d.word[0], (p) => `800 ${p}px ${SANS}`, W - 2 * M, 150);
  ctx.fillText(d.word[0], M - px * 0.04, y);
  if (d.word[1]) {
    y += px * 0.92;
    fit(ctx, d.word[1], (p) => `italic 900 ${p}px ${SERIF}`, W - 2 * M, px * 1.02);
    ctx.fillText(d.word[1], M - 4, y);
  }

  // what it covers, on hairlines
  y += 90;
  ctx.font = `500 30px ${SANS}`;
  d.items.forEach((t, i) => {
    const yy = y + i * 58;
    ctx.globalAlpha = 0.28; ctx.fillRect(M, yy - 40, W - 2 * M, 2); ctx.globalAlpha = 1;
    ctx.fillText(t, M, yy);
  });
  return c;
}

function picture(img: HTMLImageElement, fx = 0.5, fy = 0.5) {
  const [c, ctx] = cv();
  cover(ctx, img, 0, 0, W, H, fx, fy);
  return c;
}

/** a phone with a product page on it, for the digital spread */
function phone(b: Brand, img: HTMLImageElement) {
  const [c, ctx] = cv();
  ctx.fillStyle = b.indigo; ctx.fillRect(0, 0, W, H);
  // a butter disc behind the device
  ctx.fillStyle = b.butter;
  ctx.beginPath(); ctx.arc(W * 0.5, H * 0.44, 270, 0, Math.PI * 2); ctx.fill();

  const pw = 420, ph = 860, px = (W - pw) / 2, py = 170;
  const rr = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  ctx.save();
  ctx.shadowColor = 'rgba(10,8,40,.45)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 30;
  ctx.fillStyle = b.ink; rr(px - 14, py - 14, pw + 28, ph + 28, 70); ctx.fill();
  ctx.restore();
  ctx.save();
  rr(px, py, pw, ph, 56); ctx.clip();
  ctx.fillStyle = b.paper; ctx.fillRect(px, py, pw, ph);
  // status + nav
  ctx.fillStyle = b.indigo;
  ctx.font = `700 18px ${SANS}`; ctx.fillText('9:41', px + 36, py + 46);
  ctx.beginPath(); ctx.roundRect(px + pw / 2 - 56, py + 24, 112, 30, 15); ctx.fill();
  ctx.font = `800 24px ${SANS}`; ctx.fillText('pellet', px + 36, py + 112);
  for (let i = 0; i < 2; i++) ctx.fillRect(px + pw - 72, py + 96 + i * 12, 36, 3.5);
  // headline
  ctx.font = `800 60px ${SANS}`; ctx.fillText('Sound,', px + 34, py + 214);
  ctx.font = `italic 900 62px ${SERIF}`; ctx.fillText('shaped.', px + 34, py + 274);
  // arch picture
  const ax = px + 34, ay = py + 316, aw = pw - 68, ah = 380;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(ax, ay + ah); ctx.lineTo(ax, ay + aw / 2); ctx.arc(ax + aw / 2, ay + aw / 2, aw / 2, Math.PI, 0); ctx.lineTo(ax + aw, ay + ah); ctx.closePath(); ctx.clip();
  cover(ctx, img, ax, ay, aw, ah, 0.5, 0.62);
  ctx.restore();
  // button + dots
  ctx.fillStyle = b.indigo; rr(px + 34, py + 728, 210, 62, 31); ctx.fill();
  ctx.fillStyle = b.paper; ctx.font = `600 22px ${SANS}`; ctx.fillText('Listen now', px + 62, py + 767);
  ctx.fillStyle = b.butter; ctx.beginPath(); ctx.arc(px + 216, py + 759, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = b.indigo;
  for (let i = 0; i < 3; i++) { ctx.globalAlpha = i === 0 ? 1 : 0.25; ctx.beginPath(); ctx.arc(px + pw - 110 + i * 26, py + 759, 6, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.restore();
  return c;
}

/** six backs, left to right as seen in the practice view: three spreads */
export function backs(b: Brand, pic: Record<string, HTMLImageElement>) {
  return [
    discipline({ n: '01', word: ['Branding'], items: ['Identity systems', 'Naming & voice', 'Packaging', 'Guidelines'], bg: b.indigo, ink: b.ivory, accent: b.butter, shape: 'quarter' }),
    picture(pic.b3, 0.5, 0.45),
    picture(pic.b2, 0.5, 0.4),
    discipline({ n: '02', word: ['Art', 'direction'], items: ['Campaigns', 'Photography', 'Editorial', 'Set & styling'], bg: b.butter, ink: b.indigo, accent: b.indigo, shape: 'half' }),
    discipline({ n: '03', word: ['Digital'], items: ['Websites', 'Products & apps', 'Motion', 'Interaction'], bg: b.paper, ink: b.indigo, accent: b.peri, shape: 'circle' }),
    phone(b, pic.w4),
  ];
}
