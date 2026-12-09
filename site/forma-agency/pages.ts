// Draws the book's faces onto canvases, from the brand colours and the <template id="book-copy"> text.
// Every face is drawn the way it is seen: fronts hang below the binding, backs stand above it.

export type Brand = { ivory: string; paper: string; pista: string; pistaD: string; orange: string; ink: string; serif: string; sans: string; name: string };
export type PageCopy = { n: string; name: string; line: string; items: string[]; pic: string; cap: string };
export type CoverCopy = { title: string; sub: string; vol: string };
export type Leaf = { front: HTMLCanvasElement; back: HTMLCanvasElement | null; rigid?: boolean };

const mk = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
};

function grain(g: CanvasRenderingContext2D, w: number, h: number, a: number, seed = 1) {
  // fine paper/cloth tooth, drawn once
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  g.save();
  g.globalAlpha = a;
  for (let i = 0; i < (w * h) / 900; i++) {
    g.fillStyle = rnd() > 0.5 ? '#fff' : '#000';
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  g.restore();
}

function cloth(g: CanvasRenderingContext2D, w: number, h: number, col: string) {
  g.fillStyle = col;
  g.fillRect(0, 0, w, h);
  // woven book cloth: faint warp and weft
  g.save();
  g.globalAlpha = 0.05;
  g.fillStyle = '#000';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.globalAlpha = 0.035;
  g.fillStyle = '#fff';
  for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h);
  g.restore();
  grain(g, w, h, 0.05, 3);
  // light falls off towards the edges of the board
  const r = g.createRadialGradient(w * 0.4, h * 0.35, h * 0.1, w * 0.5, h * 0.5, w * 0.8);
  r.addColorStop(0, 'rgba(255,255,255,0.06)');
  r.addColorStop(1, 'rgba(0,0,0,0.08)');
  g.fillStyle = r;
  g.fillRect(0, 0, w, h);
}

function fitText(g: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, px: number) {
  g.font = font(px);
  const w = g.measureText(text).width;
  if (w > maxW) { px *= maxW / w; g.font = font(px); }
  return px;
}

/** the cover is the hero photograph (cropped to the page at `crop`, in image pixels) with a printed title band */
export function cover(B: Brand, C: CoverCopy, W: number, H: number, img: HTMLImageElement | undefined, crop: { x: number; y: number; w: number; h: number }) {
  const [c, g] = mk(W, H);
  g.fillStyle = B.pista;
  g.fillRect(0, 0, W, H);
  if (img) g.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H);
  const u = H / 100;
  // a paper band printed across the foot of the cover
  const bandY = H * 0.74;
  g.fillStyle = B.ivory;
  g.globalAlpha = 0.96;
  g.fillRect(0, bandY, W, H - bandY);
  g.globalAlpha = 1;
  grain(g, W, H, 0.03, 5);
  const x = W * 0.055;
  g.fillStyle = B.ink;
  g.textBaseline = 'alphabetic';
  const px = fitText(g, B.name, (p) => `640 ${p}px ${B.serif}`, W * 0.4, 15 * u);
  void px;
  g.fillText(B.name, x, H - 7.4 * u);
  g.textAlign = 'right';
  g.fillStyle = B.orange;
  g.font = `600 ${2.9 * u}px ${B.sans}`;
  g.fillText(`${C.title.toUpperCase()}  ·  ${C.vol.toUpperCase()}`, W - x, H - 15.2 * u);
  g.fillStyle = B.ink;
  g.globalAlpha = 0.7;
  g.font = `500 ${2.6 * u}px ${B.sans}`;
  g.fillText(C.sub, W - x, H - 9 * u);
  g.globalAlpha = 1;
  g.textAlign = 'left';
  return c;
}

export function board(B: Brand, W: number, H: number) {
  const [c, g] = mk(W, H);
  cloth(g, W, H, B.pistaD);
  return c;
}

export function photo(B: Brand, img: HTMLImageElement | undefined, W: number, H: number) {
  const [c, g] = mk(W, H);
  g.fillStyle = B.paper;
  g.fillRect(0, 0, W, H);
  if (img) {
    const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }
  // a touch of print: the ink sits a little softer at the paper's edge
  const r = g.createLinearGradient(0, 0, 0, H);
  r.addColorStop(0, 'rgba(0,0,0,0)');
  r.addColorStop(0.9, 'rgba(0,0,0,0)');
  r.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = r;
  g.fillRect(0, 0, W, H);
  return c;
}

export function text(B: Brand, P: PageCopy, W: number, H: number) {
  const [c, g] = mk(W, H);
  g.fillStyle = B.paper;
  g.fillRect(0, 0, W, H);
  grain(g, W, H, 0.035, +P.n || 2);
  const u = H / 100;
  const mx = W * 0.065;
  // the binding edge (top) stays clear for the wire
  g.strokeStyle = 'rgba(31,36,25,0.14)';
  g.lineWidth = Math.max(1, u * 0.14);
  g.beginPath(); g.moveTo(mx, 12 * u); g.lineTo(W - mx, 12 * u); g.stroke();
  g.fillStyle = B.ink;
  g.textBaseline = 'top';
  g.font = `600 ${2.7 * u}px ${B.sans}`;
  g.globalAlpha = 0.55;
  g.fillText(`${B.name.toUpperCase()} — PRACTICE`, mx, 6.4 * u);
  g.textAlign = 'right';
  g.fillText(`${P.n} / 03`, W - mx, 6.4 * u);
  g.textAlign = 'left';
  g.globalAlpha = 1;
  // a large italic number
  g.fillStyle = B.orange;
  g.textBaseline = 'alphabetic';
  g.font = `italic 500 ${46 * u}px ${B.serif}`;
  g.fillText(P.n, mx - 1.2 * u, 66 * u);
  // the name, the line, the deliverables
  const cx = W * 0.44, cw = W - cx - mx;
  g.fillStyle = B.ink;
  g.font = `620 ${10.5 * u}px ${B.serif}`;
  const words = P.name.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (g.measureText(t).width > cw && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  lines.push(cur);
  let y = 26 * u;
  for (const l of lines) { g.fillText(l, cx, y); y += 10.2 * u; }
  g.font = `450 ${3.5 * u}px ${B.sans}`;
  g.globalAlpha = 0.78;
  y += 1.5 * u;
  const lw: string[] = [];
  cur = '';
  for (const w of P.line.split(' ')) {
    const t = cur ? `${cur} ${w}` : w;
    if (g.measureText(t).width > cw * 0.92 && cur) { lw.push(cur); cur = w; } else cur = t;
  }
  lw.push(cur);
  for (const l of lw) { g.fillText(l, cx, y); y += 5 * u; }
  g.globalAlpha = 1;
  y += 3 * u;
  g.font = `600 ${3.1 * u}px ${B.sans}`;
  for (const it of P.items) {
    g.fillStyle = 'rgba(31,36,25,0.16)';
    g.fillRect(cx, y - 3.6 * u, cw, Math.max(1, u * 0.14));
    g.fillStyle = B.orange;
    g.fillRect(cx, y - 1.6 * u, 1.1 * u, 1.1 * u);
    g.fillStyle = B.ink;
    g.fillText(it, cx + 3 * u, y);
    y += 6.6 * u;
  }
  // the caption for the plate above
  g.textBaseline = 'alphabetic';
  g.font = `500 ${2.6 * u}px ${B.sans}`;
  g.globalAlpha = 0.6;
  g.fillText(`↑  Plate ${P.n} — ${P.cap}`, mx, H - 6 * u);
  g.globalAlpha = 1;
  return c;
}

export function readCopy() {
  const t = document.querySelector<HTMLTemplateElement>('#book-copy')!.content;
  const cv = t.querySelector<HTMLElement>('[data-cover]')!.dataset;
  const pages = [...t.querySelectorAll<HTMLElement>('[data-page]')].map((el) => {
    const d = el.dataset;
    return { n: d.n!, name: d.name!, line: d.line!, items: d.items!.split('|'), pic: d.pic!, cap: d.cap! } as PageCopy;
  });
  return { cover: { title: cv.title!, sub: cv.sub!, vol: cv.vol! } as CoverCopy, pages };
}
