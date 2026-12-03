// The printed sheets: eight page faces drawn once into one atlas (4 x 2 cells).
// 0 title page · 1 plate (lemons) · 2 chapter opening · 3 text · 4 poem · 5 plate (north) · 6 endpaper · 7 cloth cover

export const CELL_W = 640, CELL_H = 896, COLS = 4, ROWS = 2;
export const PAGE = { title: 0, plateA: 1, chapter: 2, text: 3, poem: 4, plateB: 5, endpaper: 6, cloth: 7 };

const SERIF = '"Literata Variable", Georgia, serif';
const INK = '#2b2520', PAPER = '#efe5d1';

function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function paper(g: CanvasRenderingContext2D, seed: number) {
  const r = rng(seed);
  g.fillStyle = PAPER; g.fillRect(0, 0, CELL_W, CELL_H);
  // laid lines and a few fibres
  g.globalAlpha = 0.05; g.strokeStyle = '#8a7a5c';
  for (let y = 0; y < CELL_H; y += 5) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(CELL_W, y + 0.5); g.stroke(); }
  g.globalAlpha = 0.07;
  for (let i = 0; i < 160; i++) { const x = r() * CELL_W, y = r() * CELL_H, a = r() * 6.28, l = 4 + r() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.globalAlpha = 1;
  // a soft tone toward the edges, as old paper has
  const e = g.createRadialGradient(CELL_W / 2, CELL_H / 2, CELL_H * 0.3, CELL_W / 2, CELL_H / 2, CELL_H * 0.75);
  e.addColorStop(0, 'rgba(160,130,80,0)'); e.addColorStop(1, 'rgba(160,120,70,0.16)');
  g.fillStyle = e; g.fillRect(0, 0, CELL_W, CELL_H);
}

/** Justified paragraph; returns the y after it. */
function para(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lh: number, indent = 0, last = true) {
  const words = text.split(/\s+/);
  let line: string[] = [], lx = x + indent, lw = w - indent;
  const flush = (justify: boolean) => {
    if (!justify || line.length < 2) { g.fillText(line.join(' '), lx, y); }
    else {
      const total = line.reduce((s, t) => s + g.measureText(t).width, 0);
      const gap = (lw - total) / (line.length - 1); let cx = lx;
      for (const t of line) { g.fillText(t, cx, y); cx += g.measureText(t).width + gap; }
    }
    y += lh; line = []; lx = x; lw = w;
  };
  for (const t of words) {
    const test = [...line, t].join(' ');
    if (g.measureText(test).width > lw && line.length) flush(true);
    line.push(t);
  }
  if (line.length) flush(!last);
  return y;
}

function folio(g: CanvasRenderingContext2D, n: string, head: string) {
  g.fillStyle = INK; g.globalAlpha = 0.75;
  g.font = `500 15px ${SERIF}`; g.textAlign = 'center';
  g.fillText(head.toUpperCase().split('').join(' '), CELL_W / 2, 62);
  g.fillText(n, CELL_W / 2, CELL_H - 48);
  g.textAlign = 'left'; g.globalAlpha = 1;
}

function plate(g: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number, caption: string) {
  const m = 78, w = CELL_W - m * 2, h = w * 1.28, y = 118;
  const s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
  g.drawImage(img, (iw - sw) / 2, (ih - sh) * 0.42, sw, sh, m, y, w, h);
  // the plate sits a little into the paper: a faint plate mark
  g.strokeStyle = 'rgba(90,70,40,0.25)'; g.lineWidth = 1; g.strokeRect(m - 14.5, y - 14.5, w + 29, h + 29);
  g.fillStyle = INK; g.font = `italic 400 19px ${SERIF}`; g.textAlign = 'center';
  g.fillText(caption, CELL_W / 2, y + h + 60); g.textAlign = 'left';
}

const LEMON = 'The summer my grandfather stopped speaking, the lemons came early. They hung over the terrace walls like small lamps, and every morning he walked the rows with his hands behind his back, counting them under his breath as if they were sentences he still meant to finish. My mother said it was the heat. My uncle said it was the war, which had ended forty years before and was still, in that house, a kind of weather.';
const LEMON2 = 'By August the kitchen smelled of rind and sugar. Jars stood in rows along the windowsill, their labels written in his careful hand: the date, the terrace, the tree. I learned that there were nineteen trees on the upper terrace and that the oldest of them had been planted by a man nobody remembered, who had carried the soil up from the shore in baskets. In the evenings we sat on the wall with our feet over the drop and watched the ferries cross to Amalfi, lit like the jars, and my grandfather would lift one finger and point, and that was a whole conversation.';
const LEMON3 = 'When the rains came in October he began to speak again, but only about the trees. The fourth one needed shade cloth. The seventh had a canker near the graft. We wrote down everything he said in a school exercise book, and it is that book, more than anything, that this one is made from.';

export async function buildAtlas(imgs: { lemon: ImageBitmap; north: ImageBitmap }) {
  await document.fonts.load(`500 20px ${SERIF}`); await document.fonts.load(`italic 400 20px ${SERIF}`);
  const cv = document.createElement('canvas');
  cv.width = CELL_W * COLS; cv.height = CELL_H * ROWS;
  const g = cv.getContext('2d')!;
  const cell = (i: number, draw: () => void) => { g.save(); g.translate((i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H); g.beginPath(); g.rect(0, 0, CELL_W, CELL_H); g.clip(); draw(); g.restore(); };
  const M = 82, W = CELL_W - M * 2;

  cell(PAGE.title, () => {
    paper(g, 3);
    g.fillStyle = INK; g.textAlign = 'center';
    g.font = `300 96px ${SERIF}`; g.letterSpacing = '22px';
    g.fillText('AUREL', CELL_W / 2 + 11, 330);
    g.letterSpacing = '0px';
    g.fillRect(CELL_W / 2 - 40, 372, 80, 1.4);
    g.font = `500 17px ${SERIF}`; g.letterSpacing = '6px'; g.fillText('EDITIONS', CELL_W / 2 + 3, 416); g.letterSpacing = '0px';
    g.font = `italic 400 24px ${SERIF}`; g.fillText('Every page wants to fly.', CELL_W / 2, 520);
    g.fillText('We bind the ones worth keeping.', CELL_W / 2, 554);
    // the mark
    g.save(); g.translate(CELL_W / 2 - 24, 640); g.strokeStyle = '#9a7a3a'; g.lineWidth = 1.7; g.lineJoin = 'round';
    g.stroke(new Path2D('M24 5.5C19.6 13.5 12.6 25.4 3.5 33.6c6.9-1.6 13.8-1.3 20.5 1.4 6.7-2.7 13.6-3 20.5-1.4C35.4 25.4 28.4 13.5 24 5.5Z'));
    g.stroke(new Path2D('M24 5.5V35M14.4 24.6c3.4-.5 6.6-.1 9.6 1.3 3-1.4 6.2-1.8 9.6-1.3')); g.restore();
    g.font = `500 15px ${SERIF}`; g.letterSpacing = '5px'; g.fillText('TRIESTE · MCMXCIV', CELL_W / 2 + 2, 790); g.letterSpacing = '0px';
    g.textAlign = 'left';
  });

  cell(PAGE.plateA, () => { paper(g, 5); plate(g, imgs.lemon, imgs.lemon.width, imgs.lemon.height, 'Plate III. The upper terrace at Minori'); });
  cell(PAGE.plateB, () => { paper(g, 7); plate(g, imgs.north, imgs.north.width, imgs.north.height, 'Plate VII. The harbour at Vardø, January'); });

  cell(PAGE.chapter, () => {
    paper(g, 11);
    g.fillStyle = INK; g.textAlign = 'center';
    g.font = `400 30px ${SERIF}`; g.fillText('I', CELL_W / 2, 190);
    g.font = `italic 400 34px ${SERIF}`; g.fillText('The Lemon Year', CELL_W / 2, 244);
    g.textAlign = 'left';
    g.font = `400 118px ${SERIF}`; g.fillText('T', M - 4, 412);
    g.font = `400 19px ${SERIF}`;
    const lh = 30; let y = 330;
    // drop cap: the first lines are indented past the T
    const body = LEMON.slice(1);
    const words = body.split(' '); let i = 0;
    for (let k = 0; k < 3; k++) {
      let line = '';
      while (i < words.length && g.measureText(line + words[i] + ' ').width < W - 80) line += words[i++] + ' ';
      g.fillText(line.trim(), M + 80, y); y += lh;
    }
    y = para(g, words.slice(i).join(' '), M, y, W, lh, 0, true);
    para(g, LEMON3, M, y + 4, W, lh, 26, false);
    folio(g, '9', 'The Lemon Year');
  });

  cell(PAGE.text, () => {
    paper(g, 13);
    g.fillStyle = INK; g.font = `400 19px ${SERIF}`;
    let y = para(g, LEMON2, M, 132, W, 30, 26, true);
    para(g, LEMON3 + ' ' + LEMON.slice(0, 220), M, y, W, 30, 26, false);
    folio(g, '10', 'Matteo Rinaldi');
  });

  cell(PAGE.poem, () => {
    paper(g, 17);
    g.fillStyle = INK; g.font = `italic 400 26px ${SERIF}`; g.fillText('IV', M + 40, 220);
    g.font = `400 21px ${SERIF}`;
    const lines = ['The harbour keeps its lamps', 'the way a man keeps promises:', 'one at a time,', 'through the long blue hour,', 'until the boats come in.', '', 'I write to you by one of them.', 'The ink is slow tonight.', 'Outside, the snow', 'is setting down its own', 'unhurried sentence', 'on the roofs of Vardø.'];
    lines.forEach((l, k) => g.fillText(l, M + 40, 290 + k * 38));
    folio(g, '27', 'Letters from Vardø');
  });

  cell(PAGE.endpaper, () => {
    // marbled: combed lapis and gold
    g.fillStyle = '#1d2560'; g.fillRect(0, 0, CELL_W, CELL_H);
    const r = rng(29);
    for (let k = 0; k < 900; k++) {
      const x = r() * CELL_W, y = r() * CELL_H, rad = 6 + r() * 30;
      g.fillStyle = ['#283487', '#162058', '#b4914a', '#2e3d96', '#d8c08a', '#121a48'][Math.floor(r() * 6)];
      g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x, y, rad * 1.6, rad * 0.55, Math.sin(y * 0.02) * 0.7, 0, 6.28); g.fill();
    }
    g.globalAlpha = 1;
    // comb it
    const ox = (PAGE.endpaper % COLS) * CELL_W, oy = Math.floor(PAGE.endpaper / COLS) * CELL_H; // getImageData ignores the transform
    const src = g.getImageData(ox, oy, CELL_W, CELL_H), dst = g.createImageData(CELL_W, CELL_H);
    for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) {
      const sx = Math.round(x + Math.sin(y * 0.045) * 18 + Math.sin(x * 0.11) * 6) , sy = Math.round(y + Math.sin(x * 0.03 + y * 0.01) * 14);
      const cx = Math.min(CELL_W - 1, Math.max(0, sx)), cy = Math.min(CELL_H - 1, Math.max(0, sy));
      const a = (cy * CELL_W + cx) * 4, b = (y * CELL_W + x) * 4;
      dst.data[b] = src.data[a]; dst.data[b + 1] = src.data[a + 1]; dst.data[b + 2] = src.data[a + 2]; dst.data[b + 3] = 255;
    }
    g.putImageData(dst, ox, oy);
  });

  cell(PAGE.cloth, () => {
    g.fillStyle = '#1b2266'; g.fillRect(0, 0, CELL_W, CELL_H);
    // cloth weave
    g.globalAlpha = 0.08; g.fillStyle = '#000';
    for (let y = 0; y < CELL_H; y += 3) g.fillRect(0, y, CELL_W, 1);
    g.fillStyle = '#6a78d8'; for (let x = 0; x < CELL_W; x += 3) g.fillRect(x, 0, 1, CELL_H);
    g.globalAlpha = 1;
    // gold tooling
    g.strokeStyle = '#c9a55a'; g.lineWidth = 2; g.strokeRect(38, 38, CELL_W - 76, CELL_H - 76);
    g.lineWidth = 1; g.strokeRect(50, 50, CELL_W - 100, CELL_H - 100);
    g.fillStyle = '#d8b66a'; g.textAlign = 'center';
    g.font = `400 64px ${SERIF}`; g.letterSpacing = '16px'; g.fillText('AUREL', CELL_W / 2 + 8, 420); g.letterSpacing = '0px';
    g.save(); g.translate(CELL_W / 2 - 36, 470); g.scale(1.5, 1.5); g.strokeStyle = '#d8b66a'; g.lineWidth = 1.6; g.lineJoin = 'round';
    g.stroke(new Path2D('M24 5.5C19.6 13.5 12.6 25.4 3.5 33.6c6.9-1.6 13.8-1.3 20.5 1.4 6.7-2.7 13.6-3 20.5-1.4C35.4 25.4 28.4 13.5 24 5.5Z'));
    g.stroke(new Path2D('M24 5.5V35M14.4 24.6c3.4-.5 6.6-.1 9.6 1.3 3-1.4 6.2-1.8 9.6-1.3')); g.restore();
    g.textAlign = 'left';
  });

  return cv;
}
