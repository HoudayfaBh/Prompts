/** Drawing No. VX1-001: three orthographic views of VECTOR One, from the same numbers as the model (mm, z from the rear face). */
const s = 4.2;
const R = 14, L = 132;
const zBody = 23, zFlat = 37, zDisp0 = 43, zDisp1 = 103, zBtn = 114.5;
const yT = (z: number) => (z >= zFlat ? 11 : Math.abs(z - zFlat) >= 30 ? R : Math.min(R, 41 - Math.sqrt(900 - (z - zFlat) ** 2)));
const yB = (z: number) => (z >= 33 ? -12 : Math.abs(z - 33) >= 20 ? -R : Math.max(-R, -32 + Math.sqrt(400 - (z - 33) ** 2)));
const f = (n: number) => n.toFixed(1);

function arrow(x: number, y: number, ang: number) {
  const a = 9, b = 2.6, c = Math.cos(ang), d = Math.sin(ang);
  return `<path class="ar" d="M${f(x)},${f(y)}L${f(x - a * c + b * d)},${f(y - a * d - b * c)}L${f(x - a * c - b * d)},${f(y - a * d + b * c)}Z"/>`;
}
function dimH(id: string, x1: number, x2: number, y: number, ext1: number, ext2: number, text: string, pre = '') {
  return `<g class="dim" data-dim="${id}"><path class="d" d="M${f(x1)},${f(ext1)}V${f(y + (y > ext1 ? 4 : -4))}M${f(x2)},${f(ext2)}V${f(y + (y > ext2 ? 4 : -4))}M${f(x1)},${f(y)}H${f(x2)}"/>${arrow(x1, y, Math.PI)}${arrow(x2, y, 0)}<text class="dimtx" x="${f((x1 + x2) / 2)}" y="${f(y - 6)}" text-anchor="middle">${pre}<tspan data-mm="${text}">${text}</tspan></text></g>`;
}
function dimV(id: string, y1: number, y2: number, x: number, ext: number, text: string) {
  return `<g class="dim" data-dim="${id}"><path class="d" d="M${f(ext)},${f(y1)}H${f(x + 4)}M${f(ext)},${f(y2)}H${f(x + 4)}M${f(x)},${f(y1)}V${f(y2)}"/>${arrow(x, y1, -Math.PI / 2)}${arrow(x, y2, Math.PI / 2)}<text class="dimtx" transform="translate(${f(x + 14)} ${f((y1 + y2) / 2)}) rotate(-90)" text-anchor="middle"><tspan data-mm="${text}">${text}</tspan></text></g>`;
}

export function drawing(): { svg: string; viewBox: string } {
  const W = 940, H = 620;
  let o = '';
  // ---- side elevation (looking at the left side, front to the right) ----
  const sx = 70, sy = 170;
  const X = (z: number) => sx + z * s, Y = (y: number) => sy - y * s;
  let top = '', bot = '';
  for (let z = zBody; z <= L - 0.7 + 1e-6; z += 0.5) { top += `${top ? 'L' : 'M'}${f(X(z))},${f(Y(yT(z)))}`; }
  for (let z = L - 0.7; z >= zBody - 1e-6; z -= 0.5) { bot += `L${f(X(z))},${f(Y(yB(z)))}`; }
  o += `<path class="o" d="${top}L${f(X(L))},${f(Y(10.3))}L${f(X(L))},${f(Y(-11.3))}L${f(X(L - 0.7))},${f(Y(-12))}${bot.replace(/^L/, 'L')}Z"/>`;
  // chamfer line
  o += `<path class="t" d="M${f(X(L - 0.7))},${f(Y(11))}V${f(Y(-12))}"/>`;
  // flat run-out tangent lines (where the milled flat meets the cylinder)
  o += `<path class="t" d="M${f(X(zBody + 1))},${f(Y(13.6))}Q${f(X(30))},${f(Y(11.4))} ${f(X(zFlat))},${f(Y(11))}"/>`;
  // ring and cap
  o += `<path class="o" d="M${f(X(0.4))},${f(Y(-13.85))}H${f(X(4))}V${f(Y(13.85))}H${f(X(0.4))}Q${f(X(0))},${f(Y(13.85))} ${f(X(0))},${f(Y(13.4))}V${f(Y(-13.4))}Q${f(X(0))},${f(Y(-13.85))} ${f(X(0.4))},${f(Y(-13.85))}Z"/>`;
  o += `<path class="o" d="M${f(X(4.5))},${f(Y(13))}L${f(X(5.2))},${f(Y(14.2))}H${f(X(21.3))}L${f(X(22.2))},${f(Y(13.2))}V${f(Y(-13.2))}L${f(X(21.3))},${f(Y(-14.2))}H${f(X(5.2))}L${f(X(4.5))},${f(Y(-13))}Z"/>`;
  o += `<path class="t" d="M${f(X(15.4))},${f(Y(14.2))}V${f(Y(-14.2))}M${f(X(16.2))},${f(Y(14.2))}V${f(Y(-14.2))}"/>`;
  let hatch = '';
  for (let i = -30; i < 40; i++) { const x0 = X(5.2) + i * 4; hatch += `M${f(x0)},${f(Y(14.2))}l${f(Y(-14.2) - Y(14.2))},${f(Y(-14.2) - Y(14.2))}M${f(x0)},${f(Y(-14.2))}l${f(Y(-14.2) - Y(14.2))},${f(-(Y(-14.2) - Y(14.2)))}`; }
  o += `<clipPath id="kn"><rect x="${f(X(5.2))}" y="${f(Y(14.2))}" width="${f((15.4 - 5.2) * s)}" height="${f(28.4 * s)}"/></clipPath><path class="h" clip-path="url(#kn)" d="${hatch}"/>`;
  // hidden: bore, lens, cell, board
  o += `<path class="c" style="stroke-dasharray:5 3" d="M${f(X(L))},${f(Y(10))}H${f(X(L - 1.2))}V${f(Y(-10))}H${f(X(L))}M${f(X(L - 1.5))},${f(Y(8))}Q${f(X(L - 0.6))},${f(Y(0))} ${f(X(L - 1.5))},${f(Y(-8))}M${f(X(28))},${f(Y(-0.5))}H${f(X(82))}V${f(Y(-10.5))}H${f(X(28))}Z"/>`;
  // centre line
  o += `<path class="c" d="M${f(X(-6))},${f(Y(0))}H${f(X(L + 8))}"/>`;
  o += `<text class="vt" x="${f(X(0))}" y="${f(Y(-14) + 74)}">SIDE ELEVATION · A</text>`;
  // dims on side view
  o += dimH('len', X(0), X(L), Y(-14) + 44, Y(-13.85) + 4, Y(-12) + 4, '132');
  o += dimH('ring', X(4.5), X(22.2), Y(14.2) - 28, Y(14.2) - 4, Y(13.2) - 4, '17.7');

  // ---- top view ----
  const ty = 445;
  const TY = (x: number) => ty - x * s;
  o += `<path class="o" d="M${f(X(zBody))},${f(TY(R))}H${f(X(L - 0.7))}L${f(X(L))},${f(TY(R - 0.7))}V${f(TY(-R + 0.7))}L${f(X(L - 0.7))},${f(TY(-R))}H${f(X(zBody))}Z"/>`;
  o += `<path class="o" d="M${f(X(4.5))},${f(TY(13))}L${f(X(5.2))},${f(TY(14.2))}H${f(X(21.3))}L${f(X(22.2))},${f(TY(13.2))}V${f(TY(-13.2))}L${f(X(21.3))},${f(TY(-14.2))}H${f(X(5.2))}L${f(X(4.5))},${f(TY(-13))}Z"/>`;
  o += `<path class="o" d="M${f(X(0.4))},${f(TY(-13.85))}H${f(X(4))}V${f(TY(13.85))}H${f(X(0.4))}Q${f(X(0))},${f(TY(13.85))} ${f(X(0))},${f(TY(13.4))}V${f(TY(-13.4))}Q${f(X(0))},${f(TY(-13.85))} ${f(X(0.4))},${f(TY(-13.85))}Z"/>`;
  o += `<path class="h" clip-path="url(#kn2)" d="${hatch.replace(/M([\d.]+),([\d.]+)/g, (_m, a, b) => `M${a},${f(+b - Y(14.2) + TY(14.2))}`)}"/><clipPath id="kn2"><rect x="${f(X(5.2))}" y="${f(TY(14.2))}" width="${f((15.4 - 5.2) * s)}" height="${f(28.4 * s)}"/></clipPath>`;
  // flat outline with its run-out
  let fl = '', fr = '';
  for (let z = 24.4; z <= L - 0.7; z += 0.5) { const y = yT(z); const w = Math.sqrt(Math.max(0, R * R - y * y)); fl += `${fl ? 'L' : 'M'}${f(X(z))},${f(TY(w))}`; fr += `L${f(X(z))},${f(TY(-w))}`; }
  o += `<path class="t" d="${fl}"/><path class="t" d="M${fr.slice(1)}"/>`;
  o += `<rect class="o" x="${f(X(zDisp0))}" y="${f(TY(6.5))}" width="${f((zDisp1 - zDisp0) * s)}" height="${f(13 * s)}" rx="${f(2 * s)}"/>`;
  o += `<rect class="t" x="${f(X(zDisp0 + 1.5))}" y="${f(TY(5))}" width="${f((zDisp1 - zDisp0 - 3) * s)}" height="${f(10 * s)}" rx="${f(1 * s)}"/>`;
  o += `<circle class="o" cx="${f(X(zBtn))}" cy="${f(TY(0))}" r="${f(3.6 * s)}"/><circle class="t" cx="${f(X(zBtn))}" cy="${f(TY(0))}" r="${f(4.2 * s)}"/>`;
  o += `<path class="c" d="M${f(X(-6))},${f(TY(0))}H${f(X(L + 8))}"/>`;
  o += `<text class="vt" x="${f(X(0))}" y="${f(TY(-14) + 30)}">PLAN · B</text>`;
  o += dimH('disp', X(zDisp0), X(zDisp1), TY(14) - 24, TY(6.5) - 4, TY(6.5) - 4, '60');

  // ---- front view ----
  const fx = 790, fy = sy;
  const FX = (x: number) => fx + x * s, FY = (y: number) => fy - y * s;
  const wt = Math.sqrt(R * R - 121), wb = Math.sqrt(R * R - 144);
  const at = Math.atan2(11, wt), ab = Math.atan2(-12, wb);
  o += `<path class="o" d="M${f(FX(-wt))},${f(FY(11))}H${f(FX(wt))}A${f(R * s)},${f(R * s)} 0 0 1 ${f(FX(wb))},${f(FY(-12))}H${f(FX(-wb))}A${f(R * s)},${f(R * s)} 0 0 1 ${f(FX(-wt))},${f(FY(11))}Z"/>`;
  void at; void ab;
  const r2 = R - 0.7, wt2 = Math.sqrt(r2 * r2 - 10.3 * 10.3), wb2 = Math.sqrt(r2 * r2 - 11.3 * 11.3);
  o += `<path class="t" d="M${f(FX(-wt2))},${f(FY(10.3))}H${f(FX(wt2))}A${f(r2 * s)},${f(r2 * s)} 0 0 1 ${f(FX(wb2))},${f(FY(-11.3))}H${f(FX(-wb2))}A${f(r2 * s)},${f(r2 * s)} 0 0 1 ${f(FX(-wt2))},${f(FY(10.3))}Z"/>`;
  o += `<circle class="o" cx="${fx}" cy="${fy}" r="${f(10 * s)}"/><circle class="t" cx="${fx}" cy="${fy}" r="${f(8 * s)}"/><circle class="o" cx="${fx}" cy="${fy}" r="${f(1.2 * s)}"/>`;
  o += `<path class="c" d="M${f(FX(-18))},${fy}H${f(FX(18))}M${fx},${f(FY(18))}V${f(FY(-18))}"/>`;
  o += `<text class="vt" x="${f(FX(-14))}" y="${f(Y(-14) + 74)}">FRONT · C</text>`;
  o += dimH('dia', FX(-R), FX(R), FY(-12) + 44, FY(-7) + 4, FY(-7) + 4, '28', 'Ø ');
  o += dimV('flat', FY(11), FY(-12), FX(R) + 30, FX(wt) + 4, '23');
  o += `<g class="dim" data-dim="lens"><path class="d" d="M${f(FX(5.66))},${f(FY(5.66))}L${f(FX(19))},${f(FY(22))}H${f(FX(31))}"/><circle class="ar" cx="${f(FX(5.66))}" cy="${f(FY(5.66))}" r="2"/><text class="dimtx" x="${f(FX(19.5))}" y="${f(FY(22) - 6)}">Ø <tspan data-mm="15.6">15.6</tspan></text></g>`;

  // notes
  o += `<g transform="translate(640 360)"><text class="vt" y="0">NOTES</text>` +
    ['1  Dimensions in mm unless stated.', '2  Break sharp edges 0.2 max.', '3  Front chamfer diamond-turned, Ra 0.05.', '4  Anodise after machining, 12 µm.', '5  Datum A: rear face, flat within 5 µm.'].map((t, i) => `<text y="${24 + i * 20}" style="font-size:10.5px">${t}</text>`).join('') + `</g>`;
  // projection symbol
  o += `<g transform="translate(860 560)"><circle class="t" r="9"/><circle class="t" r="4"/><path class="t" d="M-40,-9L-18,-5V5L-40,9Z"/><path class="c" d="M-46,0H14M0,-14V14"/></g>`;
  return { svg: o, viewBox: `0 0 ${W} ${H}` };
}
