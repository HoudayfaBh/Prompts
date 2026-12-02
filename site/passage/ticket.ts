// The ticket: printed in code, punched for real. Holes are cut out of an SVG mask, so the poster shows through them.

const W = 460, H = 214, PERF = 338;
const NS = 'http://www.w3.org/2000/svg';

/** A punch die, centred on 0,0, about 14 units across. */
export const dies = [
  'M7 0A7 7 0 1 1-7 0A7 7 0 1 1 7 0Z',                                       // circle: the terminus
  'M0-8L8 0L0 8L-8 0Z',                                                     // diamond: the engine
  'M0-8L2.2-2.6L8-2.5L3.5 1.2L5 7L0 3.6L-5 7L-3.5 1.2L-8-2.5L-2.2-2.6Z',      // star: the night
  'M-6-6H6V6H-6Z',                                                          // square: the frontier
  'M0-7.5L7.5 6H-7.5Z',                                                     // triangle: dawn
  'M7 0L3.5 6.1H-3.5L-7 0L-3.5-6.1H3.5Z',                                   // hexagon: the south
  'M-8-4L0 3L8-4V2L0 9L-8 2Z',                                              // chevron: the sea
];

/** Guilloche: overlapping sine bands, the way security printing was engraved. */
function guilloche() {
  let d = '';
  for (let k = 0; k < 14; k++) {
    const ph = k * 0.45, amp = 14 + (k % 3) * 4, y0 = 22 + k * 13;
    d += `M0 ${y0.toFixed(1)}`;
    for (let x = 4; x <= PERF; x += 4) d += `L${x} ${(y0 + Math.sin(x / 19 + ph) * amp * Math.sin(x / 113 + k)).toFixed(1)}`;
  }
  return d;
}

function rays(cx: number, cy: number, r0: number, r1: number, n: number, a0: number, a1: number) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n), c = Math.cos(a), s = Math.sin(a);
    d += `M${(cx + c * r0).toFixed(1)} ${(cy + s * r0).toFixed(1)}L${(cx + c * r1).toFixed(1)} ${(cy + s * r1).toFixed(1)}`;
  }
  return d;
}

export type Hole = { x: number; y: number; die: number; rot: number; k?: number };

export class Ticket {
  el: HTMLElement;
  svg: SVGSVGElement;
  private mask: SVGGElement;
  private rims: SVGGElement;
  stub: SVGGElement;
  holes: Hole[] = [];
  torn = false;

  constructor(el: HTMLElement, serial: string, date: string) {
    this.el = el;
    const perf = Array.from({ length: 19 }, (_, i) => `<circle cx="${PERF}" cy="${10 + i * 10.8}" r="2.1" fill="#000"/>`).join('');
    el.innerHTML = `
<svg viewBox="0 0 ${W} ${H}" xmlns="${NS}">
  <defs>
    <mask id="t-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="9" fill="#fff"/>
      ${perf}
      <g class="t-holes"></g>
    </mask>
    <pattern id="t-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r=".7" fill="#16203a" opacity=".18"/></pattern>
  </defs>
  <g mask="url(#t-cut)">
    <g class="t-body">
      <rect width="${PERF}" height="${H}" fill="#f2e7cd"/>
      <path d="${guilloche()}" fill="none" stroke="#7fa69b" stroke-width=".55" opacity=".55"/>
      <path d="M0 0H${PERF}V${H}H0Z" fill="none" stroke="#16203a" stroke-width="0"/>
      <rect x="9" y="9" width="${PERF - 18}" height="${H - 18}" fill="none" stroke="#16203a" stroke-width="1.6"/>
      <rect x="13" y="13" width="${PERF - 26}" height="${H - 26}" fill="none" stroke="#16203a" stroke-width=".6"/>
      <path d="M${PERF - 118} 13 L${PERF - 13} 13 L${PERF - 13} 66 Z" fill="#c23b2b"/>
      <text x="${PERF - 26}" y="34" text-anchor="end" class="t-cond" font-size="13" fill="#f2e7cd" letter-spacing="1.5">FIRST</text>
      <text x="26" y="52" class="t-deco" font-size="33" fill="#16203a" letter-spacing="5">PASSAGE</text>
      <text x="27" y="69" class="t-cond" font-size="11" fill="#16203a" letter-spacing="2.4">NIGHT EXPRESS · SLEEPING CAR</text>
      <line x1="26" y1="82" x2="${PERF - 26}" y2="82" stroke="#16203a" stroke-width=".6"/>
      <text x="26" y="101" class="t-cond" font-size="9.5" fill="#16203a" opacity=".7" letter-spacing="2">FROM</text>
      <text x="26" y="124" class="t-cond t-big" font-size="24" fill="#16203a" letter-spacing="1">THE CITY</text>
      <path d="M128 116 H190 M182 110 L190 116 L182 122" fill="none" stroke="#c23b2b" stroke-width="1.6"/>
      <text x="200" y="101" class="t-cond" font-size="9.5" fill="#16203a" opacity=".7" letter-spacing="2">TO</text>
      <text x="200" y="124" class="t-cond t-big" font-size="24" fill="#16203a" letter-spacing="1">THE SEA</text>
      <rect x="22" y="138" width="${PERF - 44}" height="30" fill="url(#t-dots)"/>
      <g class="t-cond" font-size="10" fill="#16203a" letter-spacing="1.6">
        <text x="28" y="157">CAR 7</text><text x="88" y="157">BERTH 12</text><text x="162" y="157">DEP 19:40</text><text x="232" y="157">${date}</text>
      </g>
      <text x="26" y="193" class="t-cond" font-size="8" fill="#16203a" opacity=".55" letter-spacing="1.8">FIRST CLASS · SLEEPING CAR · NOT TRANSFERABLE</text>
    </g>
    <g class="t-stub">
      <rect x="${PERF}" width="${W - PERF}" height="${H}" fill="#e9dcbc"/>
      <rect x="${PERF + 8}" y="9" width="${W - PERF - 17}" height="${H - 18}" fill="none" stroke="#16203a" stroke-width="1.2"/>
      <path d="${rays(PERF + 61, 92, 18, 40, 12, Math.PI, Math.PI * 2)}" stroke="#c9963f" stroke-width="1.6"/>
      <path d="M${PERF + 41} 92 A20 20 0 0 1 ${PERF + 81} 92 Z" fill="#c9963f"/>
      <line x1="${PERF + 18}" y1="92" x2="${PERF + 104}" y2="92" stroke="#16203a" stroke-width="1"/>
      <text x="${PERF + 61}" y="120" text-anchor="middle" class="t-cond" font-size="10" fill="#16203a" letter-spacing="2">CONTROL</text>
      <text x="${PERF + 61}" y="146" text-anchor="middle" class="t-cond t-big" font-size="20" fill="#c23b2b" letter-spacing="1">${serial}</text>
      <text x="${PERF + 61}" y="188" text-anchor="middle" class="t-cond" font-size="8" fill="#16203a" opacity=".6" letter-spacing="1.6">KEEP THIS STUB</text>
    </g>
    <g class="t-rims"></g>
  </g>
</svg>`;
    this.svg = el.querySelector('svg')!;
    this.mask = el.querySelector('.t-holes')!;
    this.rims = el.querySelector('.t-rims')!;
    this.stub = el.querySelector('.t-stub')!;
  }

  /** Client point -> ticket units, or null when outside the body (the stub is not punched). */
  toLocal(cx: number, cy: number) {
    const m = this.svg.getScreenCTM(); if (!m) return null;
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    if (p.x < 20 || p.x > PERF - 18 || p.y < 18 || p.y > H - 18) return null;
    return p;
  }

  punch(h: Hole) {
    this.holes.push(h);
    const t = `translate(${h.x.toFixed(1)} ${h.y.toFixed(1)}) rotate(${h.rot.toFixed(1)}) scale(${h.k ?? 1})`;
    const hole = document.createElementNS(NS, 'path');
    hole.setAttribute('d', dies[h.die]); hole.setAttribute('transform', t); hole.setAttribute('fill', '#000');
    this.mask.append(hole);
    const rim = document.createElementNS(NS, 'path');
    rim.setAttribute('d', dies[h.die]); rim.setAttribute('transform', `${t} scale(1.07)`);
    rim.setAttribute('fill', 'none'); rim.setAttribute('stroke', '#5b4a2c'); rim.setAttribute('stroke-width', String(1.1 / (h.k ?? 1))); rim.setAttribute('opacity', '.35');
    this.rims.append(rim);
  }

  /** The little piece of card that comes out of the punch, falling in client space. */
  chad(h: Hole) {
    const m = this.svg.getScreenCTM(); if (!m) return;
    const p = new DOMPoint(h.x, h.y).matrixTransform(m);
    const s = m.a ? Math.hypot(m.a, m.b) : 1;
    const c = document.createElement('div');
    c.className = 'chad';
    c.innerHTML = `<svg viewBox="-9 -9 18 18"><path d="${dies[h.die]}" fill="#f2e7cd" stroke="#bda97f" stroke-width=".8"/></svg>`;
    Object.assign(c.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${18 * s * (h.k ?? 1)}px`, height: `${18 * s * (h.k ?? 1)}px` });
    document.body.append(c);
    const dx = (Math.random() - .3) * 90, rot = (Math.random() - .5) * 900;
    c.animate([
      { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * .5}px), calc(-50% - 26px)) rotate(${rot * .3}deg)`, opacity: 1, offset: .18 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${innerHeight * .55}px)) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 1300, easing: 'cubic-bezier(.3,.1,.6,1)' }).onfinish = () => c.remove();
  }
}

export const TICKET_W = W, TICKET_H = H, TICKET_PERF = PERF;
