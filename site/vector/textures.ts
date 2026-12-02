import * as THREE from 'three';

/** Tileable value noise heights, blurred with wrap, turned into a normal map. */
export function beadBlast(size = 256, seed = 7): THREE.DataTexture {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = rnd();
  const blur = (src: Float32Array, r: number) => {
    const a = new Float32Array(src.length), b = new Float32Array(src.length);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let t = 0; for (let k = -r; k <= r; k++) t += src[y * size + ((x + k + size) % size)];
      a[y * size + x] = t / (2 * r + 1);
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let t = 0; for (let k = -r; k <= r; k++) t += a[((y + k + size) % size) * size + x];
      b[y * size + x] = t / (2 * r + 1);
    }
    return b;
  };
  const fine = blur(h, 1), mid = blur(h, 3);
  const H = new Float32Array(h.length);
  for (let i = 0; i < H.length; i++) H[i] = fine[i] * 0.8 + mid[i] * 0.6;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = H[y * size + ((x + 1) % size)] - H[y * size + ((x - 1 + size) % size)];
    const dy = H[((y + 1) % size) * size + x] - H[((y - 1 + size) % size) * size + x];
    const n = new THREE.Vector3(-dx * 6, -dy * 6, 1).normalize();
    const i = (y * size + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Diamond knurl, one pyramid per tile. */
export function knurl(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const hgt = (u: number, v: number) => {
    const a = Math.abs(((u + v) % 1 + 1) % 1 - 0.5), b = Math.abs(((u - v) % 1 + 1) % 1 - 0.5);
    return Math.min(a, b);
  };
  const e = 1 / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const dx = (hgt(u + e, v) - hgt(u - e, v)) / (2 * e), dy = (hgt(u, v + e) - hgt(u, v - e)) / (2 * e);
    const n = new THREE.Vector3(-dx * 0.9, -dy * 0.9, 1).normalize();
    const i = (y * size + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255;
    data[i + 3] = 255 * (0.35 + hgt(u, v) * 1.3); // crest = brighter (ao in alpha)
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export const MONO = '"Fragment Mono", ui-monospace, monospace';
export const SANS = '"Archivo Variable", "Archivo", system-ui, sans-serif';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Engraving mask on the body: u = arc length (cm) around the section, v = z (cm). R channel = etched. */
export function bodyEngraving(perimeter: number, z0: number, z1: number, uSide: number, uTop: number) {
  const px = 90;
  const [c, g] = canvas(Math.round(perimeter * px), Math.round((z1 - z0) * px));
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  const at = (u: number, z: number) => [u * px, (z - z0) * px] as const;
  // canvas x = u (around, CCW seen from the front), canvas y = z (rear → front), flipY off.
  // left side (u = 3/4): reads rear → front, letter-up = +y = canvas −x
  const [x, y] = at(uSide * 3, 2.0);
  g.setTransform(0, 1, 1, 0, x, y);
  g.font = `600 ${0.36 * px}px ${SANS}`; (g as any).letterSpacing = `${0.13 * px}px`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('VECTOR', 0, 0);
  g.font = `400 ${0.12 * px}px ${MONO}`; (g as any).letterSpacing = `${0.02 * px}px`;
  g.fillText('ONE  ·  520 nm  ·  CLASS 2', 0, 0.42 * px);
  g.setTransform(1, 0, 0, 1, 0, 0);
  // fine graduations beside the display, 1 mm
  for (let mm = 0; mm <= 55; mm++) {
    const z = -2.2 + mm * 0.1;
    const [gx, gy] = at(uTop, z);
    const len = mm % 10 === 0 ? 0.13 : mm % 5 === 0 ? 0.09 : 0.05;
    g.fillRect(gx, gy - 1.2, len * px, 2.4);
  }
  // right side (u = 1/4): serial, reads front → rear
  const [sx, sy] = at(uSide, 1.0);
  g.setTransform(0, -1, -1, 0, sx, sy);
  g.font = `400 ${0.11 * px}px ${MONO}`; (g as any).letterSpacing = '0px'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('SN VX1-0412-2027  ·  CALIBRATED AT 20 °C  ·  DESIGNED IN COPENHAGEN', 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const t = tex(c, false);
  t.colorSpace = THREE.NoColorSpace; t.flipY = false;
  return t;
}

/** Retaining ring around the lens: white text around a circle. Planar UV over [-1,1]. */
export function lensRing() {
  const S = 1024;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  const text = 'VECTOR  COAXIAL OPTIC  Ø 15.6  f/1.4  ·  520 nm  ·  0.05 — 120 m  ·  ';
  g.font = `500 ${S * 0.032}px ${MONO}`;
  g.fillStyle = '#d9dad6';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const r = S * 0.45;
  const chars = [...text];
  let total = 0; const w = chars.map((ch) => { const m = g.measureText(ch).width + S * 0.004; total += m; return m; });
  const scale = (Math.PI * 2 * r) / total;
  let a = -Math.PI / 2;
  chars.forEach((ch, i) => {
    const da = (w[i] * scale) / r;
    g.save(); g.rotate(a + da / 2); g.translate(0, -r); g.fillText(ch, 0, 0); g.restore();
    a += da;
  });
  // knurled rim lines
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
  for (let i = 0; i < 180; i++) { const t = (i / 180) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(t) * S * 0.485, Math.sin(t) * S * 0.485); g.lineTo(Math.cos(t) * S * 0.498, Math.sin(t) * S * 0.498); g.stroke(); }
  return tex(c);
}

/** Mode ring band: four symbols at 90°, small ticks. u = angle around, v = across the band. */
export function ringBand() {
  const W = 2048, H = 128;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
  const s = H * 0.26;
  const sym = [
    (x: number, y: number) => { g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x - s, y - s * 0.5); g.lineTo(x - s, y + s * 0.5); g.moveTo(x + s, y - s * 0.5); g.lineTo(x + s, y + s * 0.5); g.stroke(); },
    (x: number, y: number) => { g.strokeRect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6); },
    (x: number, y: number) => { g.beginPath(); g.moveTo(x - s * 0.8, y - s * 0.3); g.lineTo(x - s * 0.3, y - s * 0.8); g.lineTo(x + s * 0.8, y - s * 0.8); g.lineTo(x + s * 0.8, y + s * 0.3); g.lineTo(x + s * 0.3, y + s * 0.8); g.lineTo(x - s * 0.8, y + s * 0.8); g.closePath(); g.moveTo(x - s * 0.8, y - s * 0.3); g.lineTo(x + s * 0.3, y - s * 0.3); g.lineTo(x + s * 0.8, y - s * 0.8); g.moveTo(x + s * 0.3, y - s * 0.3); g.lineTo(x + s * 0.3, y + s * 0.8); g.stroke(); },
    (x: number, y: number) => { g.beginPath(); g.moveTo(x + s, y + s * 0.7); g.lineTo(x - s, y + s * 0.7); g.lineTo(x + s * 0.6, y - s * 0.8); g.stroke(); g.beginPath(); g.arc(x - s, y + s * 0.7, s * 0.9, -0.75, 0); g.stroke(); },
  ];
  for (let i = 0; i < 4; i++) sym[i]((i + 0.5) * (W / 4), H / 2);
  for (let i = 0; i < 48; i++) { if (i % 12 === 6) continue; const x = (i + 0.5) * (W / 48); g.fillRect(x - 2, H * 0.12, 4, i % 3 === 0 ? H * 0.2 : H * 0.12); }
  const t = tex(c, false); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Rear datum face: concentric crosshair, USB-C slot. Planar UV over [-1,1]. R = etch, G = slot. */
export function rearFace() {
  const S = 512;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.strokeStyle = 'rgb(255,0,0)'; g.lineWidth = 3;
  g.beginPath(); g.arc(0, -S * 0.17, S * 0.06, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(-S * 0.11, -S * 0.17); g.lineTo(S * 0.11, -S * 0.17); g.moveTo(0, -S * 0.28); g.lineTo(0, -S * 0.06); g.stroke();
  g.fillStyle = 'rgb(255,0,0)'; g.font = `500 ${S * 0.035}px ${MONO}`; g.textAlign = 'center';
  g.fillText('DATUM  A', 0, -S * 0.32);
  g.fillStyle = 'rgb(0,255,0)';
  const w = S * 0.32, h = S * 0.11, r = h / 2, y = S * 0.16;
  g.beginPath(); g.roundRect(-w / 2, y - h / 2, w, h, r); g.fill();
  const t = tex(c, false); t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Main board: solder mask base, gold pads, traces, silkscreen. */
export function pcb(wcm: number, hcm: number) {
  const px = 120;
  const [c, g] = canvas(Math.round(wcm * px), Math.round(hcm * px));
  g.fillStyle = '#121513'; g.fillRect(0, 0, c.width, c.height);
  let s = 3; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = '#1d2420'; g.lineWidth = 3;
  for (let i = 0; i < 90; i++) {
    let x = rnd() * c.width, y = rnd() * c.height;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { if (rnd() < 0.5) x += (rnd() - 0.5) * 400; else y += (rnd() - 0.5) * 120; g.lineTo(x, y); }
    g.stroke();
  }
  g.fillStyle = '#c9a25a';
  for (let i = 0; i < 260; i++) { const x = rnd() * c.width, y = rnd() * c.height; g.fillRect(x, y, 7, 4); }
  for (let i = 0; i < 70; i++) { const x = rnd() * c.width, y = rnd() * c.height; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  g.fillStyle = '#e8e6df'; g.font = `500 ${0.13 * px}px ${MONO}`;
  g.fillText('VECTOR VX1-MB  REV C', 0.3 * px, 0.25 * px);
  g.fillText('U1  TDC', 3.9 * px, 1.45 * px);
  g.fillText('U2  MCU', 6.1 * px, 1.45 * px);
  g.fillText('J1', 0.4 * px, 1.5 * px);
  g.strokeStyle = '#e8e6df'; g.lineWidth = 2;
  g.strokeRect(3.1 * px, 0.35 * px, 1.0 * px, 1.0 * px);
  g.strokeRect(5.6 * px, 0.45 * px, 0.8 * px, 0.8 * px);
  return tex(c);
}

/** Chip top marking. */
export function chipTop(lines: string[]) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#16171a'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#8a8c90'; g.font = `500 30px ${MONO}`; g.textAlign = 'center';
  lines.forEach((l, i) => g.fillText(l, 128, 100 + i * 40));
  g.beginPath(); g.arc(34, 34, 10, 0, 7); g.fillStyle = '#0e0f11'; g.fill();
  return tex(c);
}

/** Battery wrap. */
export function cellWrap() {
  const [c, g] = canvas(1024, 256);
  g.fillStyle = '#1b1d20'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#2bff7a'; g.fillRect(0, 196, 1024, 10);
  g.fillStyle = '#d8d9d4'; g.font = `600 44px ${SANS}`; g.fillText('VECTOR CELL', 40, 90);
  g.font = `400 26px ${MONO}`; g.fillText('Li-ion  3.6 V  1 600 mAh  ·  USB-C 2 h', 40, 140);
  return tex(c);
}
