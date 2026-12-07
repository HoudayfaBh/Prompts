// The CRUNCH can, made in code: a paper tube whose wrap is drawn on a canvas
// (vertical wordmark on the front, ingredients and a barcode on the back), a
// lacquered pop-off lid, a metal foot, and a popcorn-filled opening.
import * as THREE from 'three';
import type { Flavour } from './data';

export const R = 0.45;       // radius
export const H = 2;          // height
export const LID_H = 0.17;
const TW = 2048, TH = Math.round(TW / ((2 * Math.PI * R) / H)); // wrap texture, true aspect

const COND = '"Crunch Cond"';
const SANS = '"Crunch Sans"';

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, a: number) {
  const g = ctx.getImageData(0, 0, w, h); const d = g.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * a;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(g, 0, 0);
}

/** Draws `fn` centred at x, and again one wrap-width either side so it continues over the seam. */
function wrapped(x: number, fn: (x: number) => void) {
  for (const dx of [-TW, 0, TW]) fn(x + dx);
}

export function labelCanvas(f: Flavour): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = f.wrap; ctx.fillRect(0, 0, TW, TH);
  const front = TW / 2;
  const top = Math.round(TH * 0.085);           // under the lid
  const bandY = Math.round(TH * 0.775), bandH = Math.round(TH * 0.095);

  // Front: the wordmark, reading upwards, cropped by the curve.
  ctx.save();
  ctx.fillStyle = f.type;
  ctx.translate(front, (top + bandY) / 2 + 6);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `900 300px ${COND}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const len = bandY - top - 40;
  const m = ctx.measureText('CRUNCH');
  const sx = len / m.width;
  ctx.scale(sx, sx * 1.55);
  ctx.fillText('CRUNCH', 0, 8);
  ctx.restore();

  // Small vertical lines either side of the wordmark.
  ctx.fillStyle = f.type;
  ctx.font = `800 30px ${SANS}`;
  (ctx as any).letterSpacing = '6px';
  for (const [dx, txt] of [[-372, 'SMALL BATCH  ·  POPPED TO ORDER'], [372, `HALAL  ·  No. ${f.no}`]] as const) {
    ctx.save(); ctx.translate(front + dx, (top + bandY) / 2); ctx.rotate(dx < 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 0); ctx.restore();
  }

  // The band all the way round, with the flavour at the front.
  ctx.fillStyle = f.band; ctx.fillRect(0, bandY, TW, bandH);
  ctx.fillStyle = f.bandInk;
  ctx.font = `900 ${Math.round(bandH * 0.74)}px ${COND}`;
  (ctx as any).letterSpacing = '3px';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(f.name.toUpperCase(), front, bandY + bandH / 2 + 4);
  ctx.font = `800 24px ${SANS}`; (ctx as any).letterSpacing = '5px';
  for (const dx of [-560, 560]) ctx.fillText('CRUNCH', front + dx, bandY + bandH / 2 + 2);

  // Under the band.
  ctx.fillStyle = f.type;
  ctx.font = `700 30px ${SANS}`; (ctx as any).letterSpacing = '7px';
  ctx.fillText('GOURMET POPCORN  ·  120 G', front, bandY + bandH + 62);

  // Back: what's inside, a halal mark, a barcode.
  wrapped(0, (x) => {
    ctx.textAlign = 'center'; ctx.fillStyle = f.type;
    ctx.font = `900 92px ${COND}`; (ctx as any).letterSpacing = '2px';
    ctx.fillText("WHAT'S INSIDE", x, top + 92);
    ctx.font = `600 34px ${SANS}`; (ctx as any).letterSpacing = '1px';
    f.inside.forEach(([t], i) => ctx.fillText(t, x, top + 190 + i * 50));
    ctx.font = `500 24px ${SANS}`;
    ctx.globalAlpha = 0.8;
    ctx.fillText('No gelatine, no alcohol, no shortcuts.', x, top + 470);
    ctx.globalAlpha = 1;
    // halal roundel
    const cy = top + 600;
    ctx.lineWidth = 5; ctx.strokeStyle = f.type;
    ctx.beginPath(); ctx.arc(x - 150, cy, 64, 0, Math.PI * 2); ctx.stroke();
    ctx.font = `900 40px ${COND}`; ctx.fillText('HALAL', x - 150, cy + 4);
    ctx.font = `700 15px ${SANS}`; (ctx as any).letterSpacing = '3px'; ctx.fillText('CERTIFIED', x - 150, cy + 30);
    // barcode
    let bx = x - 40; ctx.fillStyle = f.type;
    const rnd = mulberry(7 + f.no.charCodeAt(1));
    while (bx < x + 200) { const w = 3 + Math.floor(rnd() * 4) * 3; ctx.fillRect(bx, cy - 62, w, 104); bx += w + 4 + Math.floor(rnd() * 3) * 3; }
    ctx.font = `600 20px ${SANS}`; (ctx as any).letterSpacing = '4px'; ctx.fillText(`5 060${f.no}1 42${f.no}8`, x + 80, cy + 72);
  });

  grain(ctx, TW, TH, 9);
  return c;
}

/** A disc of popcorn for the open top. */
export function pileCanvas(imgs: HTMLImageElement[], base: string): HTMLCanvasElement {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base; ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); ctx.clip();
  const rnd = mulberry(3);
  for (let i = 0; i < 46; i++) {
    const im = imgs[i % imgs.length]; if (!im?.width) continue;
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * s * 0.5;
    const w = s * (0.22 + rnd() * 0.08), h = w * im.height / im.width;
    ctx.save(); ctx.translate(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); ctx.rotate(rnd() * 6.28);
    ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  }
  ctx.restore();
  return c;
}

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface Can {
  group: THREE.Group;      // move this
  body: THREE.Group;       // tilt/turn this
  lid: THREE.Group;
  pile: THREE.Mesh;
  shadow: THREE.Mesh;
  wrapMat: THREE.MeshStandardMaterial;
  lidMat: THREE.MeshPhysicalMaterial;
  pileMat: THREE.MeshBasicMaterial;
}

let shadowTex: THREE.Texture | null = null;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 32, 0, 128, 32, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.45, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.setTransform(1, 0, 0, 0.25, 0, 24); ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

export function makeCan(f: Flavour, label: HTMLCanvasElement, maxAniso: number, lite: boolean): Can {
  const seg = lite ? 64 : 112;
  const group = new THREE.Group();
  const body = new THREE.Group(); group.add(body);

  const map = new THREE.CanvasTexture(label);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = maxAniso;
  const wrapMat = new THREE.MeshStandardMaterial({ map, roughness: 0.58, metalness: 0, envMapIntensity: 0.55 });
  // thetaStart = PI puts the seam at the back, the label's middle at the front.
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, seg, 1, true, Math.PI, Math.PI * 2), wrapMat);
  body.add(tube);

  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.985, R * 0.985, 0.2, seg, 1, true), new THREE.MeshStandardMaterial({ color: '#c49a68', roughness: 0.9, side: THREE.BackSide }));
  inner.position.y = H / 2 - 0.1; body.add(inner);
  const pileMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const pile = new THREE.Mesh(new THREE.CircleGeometry(R * 0.985, seg), pileMat);
  pile.rotation.x = -Math.PI / 2; pile.position.y = H / 2 - 0.035; body.add(pile);

  const metal = new THREE.MeshPhysicalMaterial({ color: f.lid, metalness: 0.45, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 0.9 });
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.012, R * 1.012, 0.06, seg), metal);
  foot.position.y = -H / 2 + 0.028; body.add(foot);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, seg), metal);
  floor.rotation.x = Math.PI / 2; floor.position.y = -H / 2; body.add(floor);

  const lid = new THREE.Group();
  const lidMat = metal;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.035, R * 1.035, LID_H, seg, 1, false), lidMat);
  lid.add(rim);
  const bead = new THREE.Mesh(new THREE.TorusGeometry(R * 1.035, 0.012, 8, seg), lidMat);
  bead.rotation.x = Math.PI / 2; bead.position.y = -LID_H / 2 + 0.01; lid.add(bead);
  lid.position.y = H / 2 - LID_H / 2 + 0.03;
  body.add(lid);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(R * 4.2, R * 1.05), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
  shadow.renderOrder = -1;
  group.add(shadow);

  return { group, body, lid, pile, shadow, wrapMat, lidMat, pileMat };
}
