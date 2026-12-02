// Rubber stamps drawn in canvas, then worn: ink is never even.

export const inks = { violet: '#5b3a78', red: '#b2382c', blue: '#24477c', green: '#2f6152' };

export type StampKind = { shape: 'circle' | 'rect' | 'oct' | 'oval'; top: string; mid: string; bottom: string; ink: string };

export const visas: StampKind[] = [
  { shape: 'circle', top: 'FRONTIER · COL D’ARVEN', mid: '', bottom: 'ENTRY', ink: inks.violet },
  { shape: 'rect', top: 'PASSAGE NIGHT EXPRESS', mid: 'CONTROLLED', bottom: '00:14', ink: inks.blue },
  { shape: 'oct', top: 'SANKT ELAN', mid: 'DOUANE', bottom: 'SEEN', ink: inks.green },
  { shape: 'oval', top: 'VAL MIRÒ', mid: 'TRANSIT', bottom: 'BY RAIL', ink: inks.red },
  { shape: 'circle', top: 'LAC ORSEL · LAKE STATION', mid: '', bottom: 'ARRIVED', ink: inks.blue },
  { shape: 'rect', top: 'LINE OF THE SOUTH', mid: 'ADMITTED', bottom: 'FIRST CLASS', ink: inks.violet },
];

const COND = '"Big Shoulders Display Variable", "Arial Narrow", sans-serif';

function arcText(c: CanvasRenderingContext2D, text: string, r: number, mid: number, size: number, outward = true) {
  c.font = `700 ${size}px ${COND}`;
  const chars = [...text], widths = chars.map((ch) => c.measureText(ch).width + size * .12);
  const total = widths.reduce((a, b) => a + b, 0), ang = total / r;
  let a = mid - (outward ? ang / 2 : -ang / 2);
  for (let i = 0; i < chars.length; i++) {
    const w = widths[i] / r * (outward ? 1 : -1);
    c.save(); c.rotate(a + w / 2); c.translate(0, outward ? -r : r); if (!outward) c.rotate(Math.PI);
    c.fillText(chars[i], -widths[i] / 2 + size * .06, 0); c.restore();
    a += w;
  }
}

function wear(c: CanvasRenderingContext2D, S: number, seed: number) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) { c.globalAlpha = rnd() * .7; const r = rnd() * 1.6 + .3; c.beginPath(); c.arc(rnd() * S, rnd() * S, r, 0, 7); c.fill(); }
  // one side pressed lighter than the other
  const g = c.createLinearGradient(0, 0, S, S * (rnd() - .5));
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${.25 + rnd() * .35})`);
  c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 7; i++) { c.globalAlpha = .25 + rnd() * .3; c.fillRect(rnd() * S, rnd() * S, rnd() * S * .5, 1 + rnd() * 2.5); }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}

/** A stamp as a canvas `S` pixels across, drawn for a given date ("02 DEC"). */
export function stamp(k: StampKind, date: string, seed: number, S = 280): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d')!;
  c.fillStyle = c.strokeStyle = k.ink; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.translate(S / 2, S / 2);
  const R = S * .44;
  if (k.shape === 'circle') {
    c.lineWidth = S * .022; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
    c.lineWidth = S * .01; c.beginPath(); c.arc(0, 0, R * .7, 0, 7); c.stroke();
    arcText(c, k.top, R * .78, 0, S * .085);
    arcText(c, k.bottom, R * .78 - S * .07, Math.PI, S * .075, false);
    c.textAlign = 'center'; c.font = `800 ${S * .15}px ${COND}`; c.fillText(date, 0, S * .05);
    c.fillRect(-R * .55, -S * .1, R * 1.1, S * .012); c.fillRect(-R * .55, S * .1, R * 1.1, S * .012);
  } else if (k.shape === 'rect' || k.shape === 'oct') {
    const w = R * 1.9, h = R * 1.25;
    c.lineWidth = S * .02;
    c.beginPath();
    if (k.shape === 'rect') c.roundRect(-w / 2, -h / 2, w, h, S * .04);
    else { const e = S * .09; c.moveTo(-w / 2 + e, -h / 2); c.lineTo(w / 2 - e, -h / 2); c.lineTo(w / 2, -h / 2 + e); c.lineTo(w / 2, h / 2 - e); c.lineTo(w / 2 - e, h / 2); c.lineTo(-w / 2 + e, h / 2); c.lineTo(-w / 2, h / 2 - e); c.lineTo(-w / 2, -h / 2 + e); c.closePath(); }
    c.stroke();
    c.lineWidth = S * .008; c.strokeRect(-w / 2 + S * .035, -h / 2 + S * .035, w - S * .07, h - S * .07);
    c.textAlign = 'center';
    c.font = `700 ${S * .07}px ${COND}`; c.fillText(k.top, 0, -h / 2 + S * .13);
    c.font = `800 ${S * .14}px ${COND}`; c.fillText(k.mid, 0, S * .045);
    c.font = `700 ${S * .07}px ${COND}`; c.fillText(`${date} · ${k.bottom}`, 0, h / 2 - S * .07);
  } else {
    c.lineWidth = S * .02; c.beginPath(); c.ellipse(0, 0, R, R * .68, 0, 0, 7); c.stroke();
    c.lineWidth = S * .008; c.beginPath(); c.ellipse(0, 0, R * .9, R * .58, 0, 0, 7); c.stroke();
    c.textAlign = 'center';
    c.font = `700 ${S * .075}px ${COND}`; c.fillText(k.top, 0, -S * .11);
    c.font = `800 ${S * .13}px ${COND}`; c.fillText(k.mid, 0, S * .04);
    c.font = `700 ${S * .065}px ${COND}`; c.fillText(`${date} · ${k.bottom}`, 0, S * .14);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  wear(c, S, seed);
  return cv;
}

/** A postmark: a ring with the town and date, and wavy cancel lines beside it. */
export function postmark(town: string, date: string, ink: string, seed: number, S = 300): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = S * 2; cv.height = S;
  const c = cv.getContext('2d')!;
  c.strokeStyle = c.fillStyle = ink;
  c.save(); c.translate(S * .5, S * .5);
  c.lineWidth = S * .018; c.beginPath(); c.arc(0, 0, S * .4, 0, 7); c.stroke();
  arcText(c, town, S * .3, 0, S * .085);
  c.textAlign = 'center'; c.font = `800 ${S * .12}px ${COND}`; c.fillText(date, 0, S * .06);
  c.restore();
  c.lineWidth = S * .016;
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    for (let x = S * .95; x < S * 1.95; x += 4) { const y = S * (.3 + i * .1) + Math.sin(x / (S * .07)) * S * .025; x < S * .96 ? c.moveTo(x, y) : c.lineTo(x, y); }
    c.stroke();
  }
  wear(c, S * 2, seed);
  return cv;
}
