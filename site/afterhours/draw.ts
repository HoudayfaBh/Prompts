// Canvas-made graphics in the city's own red-and-black sign language.

export const RED = '#ff1f45';

// The crest of 夜光: a moth in a ring, cut like a family mon (viewBox 0 0 100 100).
export const CREST = {
  ring: 'M50 3a47 47 0 1 0 0.01 0zM50 12a38 38 0 1 1-0.01 0z',
  wings:
    'M47 43 L18 22 L13 27 L19 41 L31 52 L47 51Z M53 43 L82 22 L87 27 L81 41 L69 52 L53 51Z' +
    'M47 55 L30 58 L26 70 L35 78 L47 67Z M53 55 L70 58 L74 70 L65 78 L53 67Z',
  windows: 'M27 33 L37 39 L30 44Z M73 33 L63 39 L70 44Z M33 63 L41 61 L37 69Z M67 63 L59 61 L63 69Z',
  body: 'M47.2 33 h5.6 v44 a2.8 2.8 0 0 1 -5.6 0z',
  antennae: 'M48.5 34 L40 19 M51.5 34 L60 19',
};

export function crestSVG(cls = 'crest') {
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" d="${CREST.ring}"/>` +
    `<path fill-rule="evenodd" d="${CREST.wings}${CREST.windows}"/><path d="${CREST.body}"/>` +
    `<path d="${CREST.antennae}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"/></svg>`;
}

function crest(g: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string | CanvasPattern, knock?: string) {
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 100, size / 100);
  if (knock) {
    // red disc with the moth cut out in the body colour (as on the poster)
    g.fillStyle = fill;
    g.beginPath(); g.arc(50, 50, 50, 0, Math.PI * 2); g.fill();
    g.fillStyle = knock; g.strokeStyle = knock;
    g.fill(new Path2D(CREST.wings));
    g.fill(new Path2D(CREST.body));
    g.lineWidth = 3; g.lineCap = 'square'; g.stroke(new Path2D(CREST.antennae));
    g.beginPath(); g.arc(50, 50, 43, 0, Math.PI * 2); g.lineWidth = 3.5; g.stroke();
    g.fillStyle = fill; g.fill(new Path2D(CREST.windows));
  } else {
    g.fillStyle = fill; g.strokeStyle = fill as string;
    g.fill(new Path2D(CREST.ring), 'evenodd');
    g.fill(new Path2D(CREST.wings), 'nonzero');
    g.globalCompositeOperation = 'destination-out';
    g.fill(new Path2D(CREST.windows));
    g.globalCompositeOperation = 'source-over';
    g.fill(new Path2D(CREST.body));
    g.lineWidth = 3; g.lineCap = 'square'; g.stroke(new Path2D(CREST.antennae));
  }
  g.restore();
}

export async function loadFonts() {
  await Promise.all([
    document.fonts.load('400 100px "AH Display"', 'AFTER HOURS'),
    document.fonts.load('400 100px "AH Pixel"', 'STATUS'),
    document.fonts.load('900 100px "AH Gothic"', '眠らない街'),
  ]);
}

function stripes(g: CanvasRenderingContext2D, color: string, on: number, off: number) {
  const p = document.createElement('canvas');
  p.width = 4; p.height = on + off;
  const q = p.getContext('2d')!;
  q.fillStyle = color; q.fillRect(0, 0, 4, on);
  return g.createPattern(p, 'repeat')!;
}

function fitText(g: CanvasRenderingContext2D, text: string, font: (s: number) => string, width: number) {
  g.font = font(100);
  return (100 * width) / g.measureText(text).width;
}

// ---------------------------------------------------------------- hero gate
// One texture, three layers packed in R, G, B so each can float at its own depth:
// R the title, G the Japanese and the tagline, B the frame and small print.
export function gateTexture(W = 2048, H = 1024) {
  const layers = [0, 1, 2].map(() => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textBaseline = 'alphabetic';
    return g;
  });
  const [R, G, B] = layers;
  const m = 110, right = W - m;
  // title
  const disp = (s: number) => `400 ${s}px "AH Display"`;
  const size = fitText(R, 'AFTER HOURS', disp, W - 2 * m);
  R.font = disp(size);
  const capH = size * 0.7;
  const base = H * 0.5 + capH * 0.5;
  R.fillText('AFTER HOURS', m, base);
  // Japanese over the title, tagline under it
  const top = base - capH;
  G.font = '900 62px "AH Gothic"';
  G.fillText('アフター・アワーズ', m, top - 48);
  G.textAlign = 'right';
  G.fillText('[眠らない街]', right, top - 48);
  G.textAlign = 'left';
  G.font = disp(44);
  (G as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '14px';
  G.fillText('A CITY THAT NEVER SLEEPS', m + 96, base + 108);
  crest(G, m + 34, base + 92, 68, '#fff');
  G.font = '900 40px "AH Gothic"';
  G.textAlign = 'right';
  (G as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '6px';
  G.fillText('夜光市', right, base + 104);
  // frame: rules, crop corners, small print
  B.lineWidth = 4;
  const fy0 = top - 128, fy1 = base + 150;
  B.beginPath(); B.moveTo(m, top - 30); B.lineTo(right, top - 30); B.stroke();
  B.fillRect(m, base + 36, W - 2 * m, 4);
  for (const [x, y, sx, sy] of [[m - 40, fy0, 1, 1], [right + 40, fy0, -1, 1], [m - 40, fy1, 1, -1], [right + 40, fy1, -1, -1]]) {
    B.beginPath(); B.moveTo(x, y + sy * 70); B.lineTo(x, y); B.lineTo(x + sx * 70, y); B.lineWidth = 7; B.stroke();
  }
  // pack
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const o = out.getContext('2d')!;
  const img = o.createImageData(W, H);
  const d = [R, G, B].map((g) => g.getImageData(0, 0, W, H).data);
  for (let i = 0; i < W * H * 4; i += 4) {
    img.data[i] = d[0][i + 3]; img.data[i + 1] = d[1][i + 3]; img.data[i + 2] = d[2][i + 3]; img.data[i + 3] = 255;
  }
  o.putImageData(img, 0, 0);
  return out;
}

// ---------------------------------------------------------------- the last train
// A black livery train at speed, seen from the crossing: a smear of lit windows along the top,
// and every car a poster in the red-and-black language. Nose on the left (it runs to the left).
export function trainTexture(W: number, H: number) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const u = H;                                   // 1 unit = train height
  const gap = 0.04 * u;
  const carL = (W - gap * 2) / 3;
  const red = stripes(g, RED, Math.max(2, Math.round(u * 0.0045)), Math.max(1, Math.round(u * 0.003)));
  const body = '#08080b';
  const disp = (s: number) => `400 ${s}px "AH Display"`;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // gaps between cars: couplers in shadow (opaque, so the train hides what changes behind it)
  g.fillStyle = '#020203';
  for (let k = 0; k < 2; k++) g.fillRect(k * (carL + gap) + carL - 2, 0.03 * u, gap + 4, 0.95 * u);

  for (let k = 0; k < 3; k++) {
    const x0 = k * (carL + gap), x1 = x0 + carL;
    g.save();
    const path = new Path2D();
    if (k === 0) {
      path.moveTo(x0 + 0.5 * u, 0.03 * u);
      path.lineTo(x1, 0.03 * u); path.lineTo(x1, 0.985 * u); path.lineTo(x0, 0.985 * u); path.lineTo(x0, 0.55 * u);
      path.bezierCurveTo(x0, 0.22 * u, x0 + 0.16 * u, 0.05 * u, x0 + 0.5 * u, 0.03 * u);
    } else path.rect(x0, 0.03 * u, carL, 0.955 * u);
    g.clip(path);

    // wet black body with a cold sheen along the roof
    const bg = g.createLinearGradient(0, 0.03 * u, 0, u);
    bg.addColorStop(0, '#30343f'); bg.addColorStop(0.05, '#14151b'); bg.addColorStop(0.3, '#0b0b0f'); bg.addColorStop(1, '#040405');
    g.fillStyle = bg; g.fillRect(x0, 0, carL, H);
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let x = x0 + 0.2 * u; x < x1; x += 0.42 * u) g.fillRect(x, 0.04 * u, Math.max(2, u * 0.0018), 0.94 * u);

    // the windows, smeared by speed into one band of light
    const wy0 = 0.1 * u, wy1 = 0.255 * u;
    g.fillStyle = '#020203'; g.fillRect(x0, wy0 - 0.012 * u, carL, wy1 - wy0 + 0.024 * u);
    for (let x = x0 + (k === 0 ? 0.6 * u : 0.06 * u); x < x1 - 0.1 * u;) {
      const w = (0.22 + rnd() * 0.18) * u;
      const warm = rnd() > 0.28;
      const lg = g.createLinearGradient(x, 0, x + w, 0);
      const c0 = warm ? '255,214,160' : '190,226,255';
      lg.addColorStop(0, `rgba(${c0},0)`); lg.addColorStop(0.2, `rgba(${c0},0.75)`); lg.addColorStop(0.8, `rgba(${c0},0.75)`); lg.addColorStop(1, `rgba(${c0},0)`);
      g.fillStyle = lg; g.fillRect(x, wy0, w, wy1 - wy0);
      for (let i = 0; i < 9; i++) {         // horizontal streaks
        g.fillStyle = `rgba(${c0},${0.12 + rnd() * 0.25})`;
        g.fillRect(x - 0.08 * u, wy0 + rnd() * (wy1 - wy0), w + 0.16 * u, Math.max(1, u * (0.002 + rnd() * 0.004)));
      }
      g.fillStyle = 'rgba(40,24,14,0.55)'; g.fillRect(x, wy1 - 0.035 * u, w, 0.035 * u);
      x += w + (0.05 + rnd() * 0.06) * u;
    }
    g.fillStyle = RED; g.fillRect(x0, 0.29 * u, carL, Math.max(3, u * 0.007));

    // livery
    const ly0 = 0.35 * u, ly1 = 0.93 * u;
    const pad = 0.18 * u;
    if (k === 0) {
      const lx0 = x0 + 0.8 * u, lx1 = x1 - pad;
      const size = fitText(g, 'AFTER HOURS', disp, lx1 - lx0);
      g.font = disp(size); g.fillStyle = red;
      const capH = size * 0.7, base = ly0 + 0.1 * u + capH;
      g.fillText('AFTER HOURS', lx0, base);
      g.fillStyle = RED;
      g.font = `900 ${0.055 * u}px "AH Gothic"`;
      g.fillText('アフター・アワーズ', lx0, ly0 + 0.055 * u);
      g.textAlign = 'right'; g.fillText('夜光線', lx1, ly0 + 0.055 * u); g.textAlign = 'left';
      g.fillRect(lx0, base + 0.05 * u, lx1 - lx0, Math.max(3, u * 0.006));
      g.font = disp(0.05 * u);
      (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(0.012 * u)}px`;
      g.fillText('THE LAST TRAIN', lx0, base + 0.14 * u);
      (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
      // the nose: dark glass, two headlights, a red stripe
      const sg = g.createLinearGradient(x0, 0.1 * u, x0 + 0.5 * u, 0.3 * u);
      sg.addColorStop(0, '#0b1820'); sg.addColorStop(0.7, '#16303f'); sg.addColorStop(1, '#090c10');
      g.fillStyle = sg; g.fillRect(x0, 0.08 * u, 0.56 * u, 0.19 * u);
      g.fillStyle = RED; g.fillRect(x0, 0.6 * u, 0.62 * u, 0.012 * u);
      for (const hy of [0.72, 0.8]) {
        const hg = g.createRadialGradient(x0 + 0.06 * u, hy * u, 0, x0 + 0.06 * u, hy * u, 0.08 * u);
        hg.addColorStop(0, 'rgba(255,255,250,1)'); hg.addColorStop(0.35, 'rgba(255,248,230,0.6)'); hg.addColorStop(1, 'rgba(255,240,220,0)');
        g.fillStyle = hg; g.fillRect(x0, hy * u - 0.09 * u, 0.2 * u, 0.18 * u);
      }
    } else if (k === 1) {
      g.font = `900 ${0.5 * u}px "AH Gothic"`; g.fillStyle = red;
      g.fillText('終電', x0 + pad, ly1 - 0.02 * u);
      const nx = x0 + pad + 1.12 * u;
      g.font = disp(0.07 * u); g.fillStyle = RED;
      g.fillText('LAST TRAIN', nx, ly0 + 0.12 * u);
      g.font = disp(0.3 * u); g.fillStyle = red;
      g.fillText('00:24', nx, ly1 - 0.06 * u);
      const numW = g.measureText('00:24').width;
      // diagonal band with pixel noise, the poster's corner
      const dx0 = nx + numW + 0.22 * u, dx1 = x1 - pad * 0.6;
      g.save();
      g.beginPath();
      g.moveTo(dx0 + 0.32 * u, ly0); g.lineTo(dx1, ly0); g.lineTo(dx1 - 0.32 * u, ly1); g.lineTo(dx0, ly1); g.closePath();
      g.clip();
      g.fillStyle = red; g.fillRect(dx0, ly0, dx1 - dx0, ly1 - ly0);
      g.fillStyle = body;
      const cell = 0.03 * u;
      for (let y = ly0; y < ly1; y += cell) for (let x = dx0; x < dx1; x += cell) {
        const f = (x - dx0) / (dx1 - dx0);
        if (rnd() < 0.12 + f * 0.55) g.fillRect(x, y, cell * (rnd() < 0.3 ? 2 : 1), cell);
      }
      g.restore();
    } else {
      const cx = x0 + pad + 0.32 * u, cy = (ly0 + ly1) / 2;
      crest(g, cx, cy, 0.56 * u, RED, body);
      const vx = cx + 0.46 * u;
      g.strokeStyle = RED; g.lineWidth = Math.max(3, u * 0.006);
      g.strokeRect(vx, ly0, 0.19 * u, ly1 - ly0);
      g.font = `900 ${0.085 * u}px "AH Gothic"`; g.fillStyle = red; g.textAlign = 'center';
      [...'眠らない街'].forEach((ch, i) => g.fillText(ch, vx + 0.095 * u, ly0 + 0.1 * u + i * 0.112 * u));
      g.textAlign = 'left';
      const tx0 = vx + 0.36 * u, tx1 = x1 - 0.42 * u;
      const size = fitText(g, 'NEVER SLEEPS', disp, tx1 - tx0);
      g.font = disp(size); g.fillStyle = red;
      g.fillText('NEVER SLEEPS', tx0, ly1 - 0.03 * u);
      g.font = disp(0.075 * u); g.fillStyle = RED;
      g.fillText('A CITY THAT', tx0, ly1 - 0.03 * u - size * 0.7 - 0.06 * u);
      for (const hy of [0.72, 0.8]) {
        const hg = g.createRadialGradient(x1 - 0.05 * u, hy * u, 0, x1 - 0.05 * u, hy * u, 0.07 * u);
        hg.addColorStop(0, 'rgba(255,60,60,1)'); hg.addColorStop(1, 'rgba(255,0,30,0)');
        g.fillStyle = hg; g.fillRect(x1 - 0.2 * u, hy * u - 0.08 * u, 0.2 * u, 0.16 * u);
      }
    }
    g.fillStyle = '#030304'; g.fillRect(x0, 0.95 * u, carL, 0.05 * u);
    g.restore();
  }
  return c;
}

// The first train: the last train's twin in daylight steel, the same red type, its nose to the right
// (it runs left to right). Nose car: 始発 04:51. Middle: AFTER HOURS. Last car: the crest and the line.
export function firstTrainLivery(W: number, H: number) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const u = H, gap = 0.04 * u, carL = (W - gap * 2) / 3;
  const disp = (s: number) => `400 ${s}px "AH Display"`;
  const ink = '#16171b';
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#0a0a0c';
  for (let k = 0; k < 2; k++) g.fillRect(k * (carL + gap) + carL - 2, 0.03 * u, gap + 4, 0.95 * u);
  for (let k = 0; k < 3; k++) {
    const x0 = k * (carL + gap), x1 = x0 + carL;
    g.save();
    const path = new Path2D();
    if (k === 2) {
      path.moveTo(x0, 0.03 * u); path.lineTo(x1 - 0.5 * u, 0.03 * u);
      path.bezierCurveTo(x1 - 0.16 * u, 0.05 * u, x1, 0.22 * u, x1, 0.55 * u);
      path.lineTo(x1, 0.985 * u); path.lineTo(x0, 0.985 * u); path.closePath();
    } else path.rect(x0, 0.03 * u, carL, 0.955 * u);
    g.clip(path);
    // pale brushed steel in the first light
    const bg = g.createLinearGradient(0, 0.03 * u, 0, u);
    bg.addColorStop(0, '#f1f3f5'); bg.addColorStop(0.06, '#c9ced4'); bg.addColorStop(0.35, '#b3b9c0'); bg.addColorStop(0.8, '#8d939a'); bg.addColorStop(1, '#55595e');
    g.fillStyle = bg; g.fillRect(x0, 0, carL, H);
    g.fillStyle = 'rgba(0,0,0,0.06)';
    for (let x = x0 + 0.2 * u; x < x1; x += 0.42 * u) g.fillRect(x, 0.04 * u, Math.max(2, u * 0.0018), 0.94 * u);
    // the windows, smeared by speed into one band: warm lamps inside, the dawn sky on the glass
    const wy0 = 0.1 * u, wy1 = 0.255 * u;
    g.fillStyle = '#1b1d22'; g.fillRect(x0, wy0 - 0.012 * u, carL, wy1 - wy0 + 0.024 * u);
    for (let x = x0 + 0.06 * u; x < x1 - (k === 2 ? 0.7 * u : 0.1 * u);) {
      const w = (0.22 + rnd() * 0.18) * u;
      const warm = rnd() > 0.45;
      const c0 = warm ? '255,222,176' : '196,214,236';
      const lg = g.createLinearGradient(x, 0, x + w, 0);
      lg.addColorStop(0, `rgba(${c0},0)`); lg.addColorStop(0.2, `rgba(${c0},0.85)`); lg.addColorStop(0.8, `rgba(${c0},0.85)`); lg.addColorStop(1, `rgba(${c0},0)`);
      g.fillStyle = lg; g.fillRect(x, wy0, w, wy1 - wy0);
      for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${c0},${0.12 + rnd() * 0.25})`; g.fillRect(x - 0.08 * u, wy0 + rnd() * (wy1 - wy0), w + 0.16 * u, Math.max(1, u * (0.002 + rnd() * 0.004))); }
      x += w + (0.05 + rnd() * 0.06) * u;
    }
    g.fillStyle = RED; g.fillRect(x0, 0.29 * u, carL, Math.max(3, u * 0.012));
    // livery
    const ly0 = 0.35 * u, ly1 = 0.93 * u, pad = 0.18 * u;
    if (k === 2) {
      g.font = `900 ${0.5 * u}px "AH Gothic"`; g.fillStyle = RED; g.textBaseline = 'alphabetic';
      g.fillText('始発', x0 + pad, ly1 - 0.02 * u);
      const nx = x0 + pad + 1.12 * u;
      g.font = disp(0.07 * u); g.fillStyle = ink; g.fillText('FIRST TRAIN', nx, ly0 + 0.12 * u);
      g.font = disp(0.3 * u); g.fillStyle = RED; g.fillText('04:51', nx, ly1 - 0.06 * u);
      // the cab: dark glass, the headlights
      const sg = g.createLinearGradient(x1 - 0.5 * u, 0.1 * u, x1, 0.3 * u);
      sg.addColorStop(0, '#0b1820'); sg.addColorStop(0.6, '#24465a'); sg.addColorStop(1, '#090c10');
      g.fillStyle = sg; g.fillRect(x1 - 0.58 * u, 0.08 * u, 0.58 * u, 0.19 * u);
      for (const hy of [0.72, 0.8]) {
        const hg = g.createRadialGradient(x1 - 0.06 * u, hy * u, 0, x1 - 0.06 * u, hy * u, 0.08 * u);
        hg.addColorStop(0, 'rgba(255,255,250,1)'); hg.addColorStop(0.35, 'rgba(255,248,230,0.6)'); hg.addColorStop(1, 'rgba(255,240,220,0)');
        g.fillStyle = hg; g.fillRect(x1 - 0.2 * u, hy * u - 0.09 * u, 0.2 * u, 0.18 * u);
      }
    } else if (k === 1) {
      const lx0 = x0 + pad, lx1 = x1 - pad;
      const size = fitText(g, 'AFTER HOURS', disp, lx1 - lx0);
      g.font = disp(size); g.fillStyle = RED; g.textBaseline = 'alphabetic';
      const capH = size * 0.7, base = ly0 + 0.1 * u + capH;
      g.fillText('AFTER HOURS', lx0, base);
      g.fillRect(lx0, base + 0.05 * u, lx1 - lx0, Math.max(3, u * 0.006));
      g.font = disp(0.05 * u); g.fillStyle = ink;
      (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(0.012 * u)}px`;
      g.fillText('A CITY THAT NEVER SLEEPS', lx0, base + 0.14 * u);
      (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
    } else {
      const cx = x0 + pad + 0.32 * u, cy = (ly0 + ly1) / 2;
      crest(g, cx, cy, 0.56 * u, RED, '#c3c8ce');
      const tx0 = cx + 0.5 * u;
      g.font = `900 ${0.2 * u}px "AH Gothic"`; g.fillStyle = ink; g.textBaseline = 'alphabetic';
      g.fillText('夜光線', tx0, ly0 + 0.3 * u);
      g.font = disp(0.075 * u); g.fillStyle = RED; g.fillText('YAKO LINE', tx0, ly0 + 0.45 * u);
      for (const hy of [0.72, 0.8]) {
        const hg = g.createRadialGradient(x0 + 0.05 * u, hy * u, 0, x0 + 0.05 * u, hy * u, 0.07 * u);
        hg.addColorStop(0, 'rgba(255,60,60,1)'); hg.addColorStop(1, 'rgba(255,0,30,0)');
        g.fillStyle = hg; g.fillRect(x0, hy * u - 0.08 * u, 0.2 * u, 0.16 * u);
      }
    }
    g.fillStyle = '#2a2c30'; g.fillRect(x0, 0.95 * u, carL, 0.05 * u);
    g.restore();
  }
  return c;
}

// ---------------------------------------------------------------- the city's screens and signs, switched to a place's name
// A narrow vertical screen: the two kanji stacked, a rule, the hour. One channel (R).
export function screenTitle(kanji: string, time: string, aspect: number, H = 1024) {
  const W = Math.max(256, Math.round(H * aspect));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const pad = W * 0.1;
  const chars = [...kanji];
  const size = Math.min(W - 2 * pad, (H * 0.68) / chars.length);
  g.font = `900 ${size}px "AH Gothic"`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  chars.forEach((ch, i) => g.fillText(ch, W / 2, pad + size * (i + 0.5) + i * size * 0.04));
  const y = pad + size * chars.length + size * 0.2;
  g.fillRect(pad, y, W - 2 * pad, Math.max(4, H * 0.006));
  g.font = `400 ${Math.min(W * 0.2, H * 0.07)}px "AH Display"`;
  g.textBaseline = 'alphabetic';
  g.fillText(time, W / 2, H - pad * 1.2);
  g.lineWidth = Math.max(4, W * 0.025);
  g.strokeRect(g.lineWidth, g.lineWidth, W - 2 * g.lineWidth, H - 2 * g.lineWidth);
  return c;
}

// the crest as a full sign: R the crest, G a ring of type around it
export function crestTexture(N = 1024) {
  const c = document.createElement('canvas'); c.width = N; c.height = N;
  const g = c.getContext('2d')!;
  const R = document.createElement('canvas'); R.width = N; R.height = N;
  const r = R.getContext('2d')!;
  crest(r, N / 2, N / 2, N * 0.56, '#fff');
  const G = document.createElement('canvas'); G.width = N; G.height = N;
  const gg = G.getContext('2d')!;
  gg.fillStyle = '#fff'; gg.strokeStyle = '#fff';
  gg.lineWidth = N * 0.006;
  for (const rr of [0.33, 0.44]) { gg.beginPath(); gg.arc(N / 2, N / 2, N * rr, 0, Math.PI * 2); gg.stroke(); }
  const text = 'AFTER HOURS ・ 眠らない街 ・ 夜光市 ・ 始発まで ・ ';
  gg.font = `900 ${N * 0.04}px "AH Gothic"`;
  gg.textAlign = 'center'; gg.textBaseline = 'middle';
  const chars = [...text];
  chars.forEach((ch, i) => {
    const a = (i / chars.length) * Math.PI * 2 - Math.PI / 2;
    gg.save(); gg.translate(N / 2 + Math.cos(a) * N * 0.385, N / 2 + Math.sin(a) * N * 0.385); gg.rotate(a + Math.PI / 2);
    gg.fillText(ch, 0, 0); gg.restore();
  });
  const img = g.createImageData(N, N);
  const a = r.getImageData(0, 0, N, N).data, b = gg.getImageData(0, 0, N, N).data;
  for (let i = 0; i < N * N * 4; i += 4) { img.data[i] = a[i + 3]; img.data[i + 1] = b[i + 3]; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  return c;
}

// station names that flash past in the tunnel: four signs side by side (R)
export function tunnelSigns(W = 2048, H = 256) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const names: [string, string][] = [['新都', 'SHINTO'], ['港', 'HARBOUR'], ['夜光', 'YAKO'], ['始発', 'FIRST TRAIN']];
  const w = W / 4;
  names.forEach(([jp, en], i) => {
    const x = i * w;
    g.lineWidth = 6; g.strokeRect(x + 14, 14, w - 28, H - 28);
    g.font = `900 ${H * 0.46}px "AH Gothic"`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(jp, x + w / 2, H * 0.42);
    g.font = `400 ${H * 0.13}px "AH Display"`;
    g.fillText(en, x + w / 2, H * 0.8);
  });
  return c;
}

// ---------------------------------------------------------------- v3: the canyon's screens and signs
// The moth screen's lettering (R): 夜光 large at the foot, a rule, a small line, a frame.
export function adMothType(aspect: number, H = 1024) {
  const W = Math.round(H * aspect);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const pad = W * 0.08;
  g.lineWidth = Math.max(4, W * 0.012); g.strokeRect(pad * 0.5, pad * 0.5, W - pad, H - pad);
  const size = Math.min(W * 0.36, H * 0.16);
  g.font = `900 ${size}px "AH Gothic"`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const base = H - pad * 1.9 - size * 0.5;
  g.fillText('夜光', W / 2, base);
  g.fillRect(pad * 1.4, base + size * 0.18, W - pad * 2.8, Math.max(3, H * 0.004));
  g.font = `400 ${size * 0.26}px "AH Display"`;
  (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(size * 0.05)}px`;
  g.fillText('NIGHT LIGHT', W / 2, base + size * 0.5);
  g.font = `400 ${size * 0.2}px "AH Pixel"`;
  g.textAlign = 'left'; g.fillText('-- DRAWN TO THE LIGHT --', pad * 1.3, pad * 1.6);
  return c;
}

// a tall strip of 眠らない街 for the other screen to scroll (R)
export function adStrip(W = 512, H = 2048) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff';
  const chars = [...'眠らない街・眠らない街・'];
  const step = H / chars.length;
  g.font = `900 ${step * 0.86}px "AH Gothic"`; g.textAlign = 'center'; g.textBaseline = 'middle';
  chars.forEach((ch, i) => g.fillText(ch, W * 0.36, step * (i + 0.5)));
  return c;
}
// its fixed lettering: AFTER HOURS up the right side, a frame (R)
export function adTypeOverlay(aspect: number, H = 1024) {
  const W = Math.round(H * aspect);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const pad = W * 0.07;
  g.lineWidth = Math.max(4, W * 0.01); g.strokeRect(pad * 0.5, pad * 0.5, W - pad, H - pad);
  g.fillRect(W * 0.7, pad, Math.max(3, W * 0.008), H - pad * 2);
  g.save(); g.translate(W * 0.86, H / 2); g.rotate(-Math.PI / 2);
  const size = fitText(g, 'AFTER HOURS', (s) => `400 ${s}px "AH Display"`, H - pad * 3);
  g.font = `400 ${Math.min(size, W * 0.2)}px "AH Display"`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('AFTER HOURS', 0, 0);
  g.restore();
  return c;
}

// neon tubes for a sign box: R the glow, G the white-hot core; glyphs stacked vertically
export function neonSign(text: string, aspect: number, H = 1024) {
  const W = Math.max(128, Math.round(H * aspect));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const chars = [...text];
  const size = Math.min(W * 0.74, (H * 0.86) / chars.length);
  const draw = (ctx: CanvasRenderingContext2D, blur: number, lw: number) => {
    ctx.clearRect(0, 0, W, H);
    ctx.font = `900 ${size}px "AH Gothic"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = lw; ctx.lineJoin = 'round';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = blur;
    chars.forEach((ch, i) => ctx.strokeText(ch, W / 2, H / 2 + (i - (chars.length - 1) / 2) * size * 1.02));
  };
  const glow = document.createElement('canvas'); glow.width = W; glow.height = H;
  const core = document.createElement('canvas'); core.width = W; core.height = H;
  draw(glow.getContext('2d')!, size * 0.22, size * 0.1);
  draw(core.getContext('2d')!, 0, size * 0.035);
  const out = g.createImageData(W, H);
  const a = glow.getContext('2d')!.getImageData(0, 0, W, H).data, b = core.getContext('2d')!.getImageData(0, 0, W, H).data;
  for (let i = 0; i < W * H * 4; i += 4) { out.data[i] = a[i + 3]; out.data[i + 1] = b[i + 3]; out.data[i + 3] = 255; }
  g.putImageData(out, 0, 0);
  return c;
}
