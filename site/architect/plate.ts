import * as THREE from 'three';
import { AXIS, CHROME, MARBLE, R, STONE } from './sculpture';
import type { Stage } from './stage';
import { clamp, ss } from './util';

const NS = 'http://www.w3.org/2000/svg', NAME = { [MARBLE]: 'Marble', [CHROME]: 'Chrome', [STONE]: 'Travertine' } as Record<number, string>, KG = { [MARBLE]: 2.71, [CHROME]: 7.85, [STONE]: 2.42 } as Record<number, number>;
const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const el = (n: string, parent: Element, cls = '') => { const e = document.createElementNS(NS, n); if (cls) e.setAttribute('class', cls); parent.append(e); return e as SVGElement; };
const v = new THREE.Vector3(), w = new THREE.Vector3(), x = new THREE.Vector3(), q = new THREE.Quaternion();
const litres = (m3: number) => (m3 * 1000).toFixed(1);
/** the part's own words */
const list = (a: number[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

interface Note { g: SVGElement; path: SVGElement; dot: SVGElement; text: SVGElement; sub?: SVGElement }
interface Num { g: SVGElement; line: SVGElement; text: SVGElement; x: number; y: number; a: number; side: number; set: boolean }

/** The writing on the sheet. Every figure in it is measured off the sphere. */
export class Plate {
  private svg = $<SVGSVGElement>('#sheet .lead'); private nums: Num[]; private beds: Note[]; private axis: Note; private dia: Note; private dims: { t: SVGElement; bg: SVGElement }[] = [];
  private tag = $<HTMLElement>('#sheet .tag'); private cutTag = $<HTMLElement>('#sheet .cut-tag'); private glyphs: { b: HTMLButtonElement; e: SVGElement; back: SVGElement }[] = []; private w = 1; private h = 1; private shown = -1; private skin: THREE.Vector3[];

  constructor(private stage: Stage) {
    const { work, study } = stage, S = this.svg, t1 = new THREE.Vector3(0.31, 0.1, 0.94).cross(AXIS).normalize(), t2 = new THREE.Vector3().crossVectors(AXIS, t1);
    // the middle of each part's skin: for the beds, the middle of its stretch of the ring
    this.skin = work.pieces.map((p) => {
      const a = p.mesh.geometry.getAttribute('position'), c = p.mesh.geometry.getAttribute('cut'), m = new THREE.Vector3(); let lat = 0, n = 0, cs = 0, sn = 0;
      for (let i = 0; i < a.count; i++) if (c.getX(i) < 0.5) { v.fromBufferAttribute(a, i).normalize(); m.add(v); const l = Math.asin(clamp(v.dot(AXIS), -1, 1)), f = Math.atan2(v.dot(t2), v.dot(t1)); lat += l; n++; cs += Math.cos(f) * Math.cos(l); sn += Math.sin(f) * Math.cos(l); }
      if (p.kind === MARBLE || p.key || !n) return m.normalize(); const f = Math.atan2(sn, cs), l = lat / n; return m.copy(AXIS).multiplyScalar(Math.sin(l)).addScaledVector(t1, Math.cos(l) * Math.cos(f)).addScaledVector(t2, Math.cos(l) * Math.sin(f));
    });
    const note = (cls: string, sub = false): Note => { const g = el('g', S, `note ${cls}`); return { g, path: el('path', g), dot: el('circle', g), text: el('text', g), sub: sub ? el('text', g, 'sub') : undefined }; };
    this.beds = [CHROME, STONE, MARBLE].map((k) => { const n = note('bed', true), P = work.pieces.filter((p) => p.kind === k), kg = P.reduce((a, p) => a + p.vol, 0) * 1000 * KG[k]; n.dot.setAttribute('r', '2'); n.text.textContent = NAME[k]; n.sub!.textContent = `${P.length} parts, ${Math.round(kg)} kg`; return n; });
    this.axis = note('axis'); this.axis.dot.setAttribute('r', '0'); this.dia = note('dia'); this.dia.dot.setAttribute('r', '0'); this.dia.text.textContent = `${Math.round(R * 2000)} mm`; this.dia.text.setAttribute('text-anchor', 'middle');
    this.nums = work.pieces.map((p) => { const g = el('g', S, 'num'), line = el('path', g), text = el('text', g); text.textContent = String(p.order); return { g, line, text, x: 0, y: 0, a: 0, side: 0, set: false }; });
    for (let i = 0; i < 6; i++) { const bg = el('path', S, 'dim'), t = el('text', S, 'dim'); t.setAttribute('text-anchor', 'middle'); this.dims.push({ t, bg }); }
    const ol = $<HTMLOListElement>('#sheet .cuts');
    work.cuts.forEach((c, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), s = document.createElementNS(NS, 'svg'); b.type = 'button'; s.setAttribute('viewBox', '-12 -12 24 24'); b.setAttribute('aria-label', `Cut ${i + 1}, a circle ${Math.round(2000 * Math.sqrt(R * R - c.d * c.d))} millimetres across`); s.append();
      const o = el('circle', s, 'ball'); o.setAttribute('r', '10'); const back = el('path', s, 'back'), e = el('path', s, 'front'); b.append(s); li.append(b); ol.append(li); this.glyphs.push({ b, e, back });
      const on = () => study.setCut(i), off = () => { if (study.cut === i) study.setCut(-1); };
      b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off); b.addEventListener('focus', on); b.addEventListener('blur', off);
    });
    study.on.hover = (i) => this.hover(i); study.on.cut = (i) => this.cutName(i);
  }
  resize(W: number, H: number) { this.w = W; this.h = H; this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); for (const n of this.nums) n.set = false; }
  describe(i: number) { const p = this.stage.work.pieces[i]; return { n: p.order, name: p.key ? 'Chrome, the keystone' : NAME[p.kind], l: litres(p.vol), kg: (p.vol * 1000 * KG[p.kind]).toFixed(1) }; }
  private hover(i: number) { if (i < 0) { this.tag.classList.remove('on'); return; } const d = this.describe(i); this.tag.innerHTML = `<b>${d.n}</b><span>${d.name}</span><i>${d.kg} kg</i>`; this.tag.classList.add('on'); }
  private cutName(i: number) {
    if (i < 0) { this.cutTag.classList.remove('on'); return; } const c = this.stage.work.cuts[i], dia = Math.round(2000 * Math.sqrt(R * R - c.d * c.d)), off = Math.round(Math.abs(c.d) * 1000);
    this.cutTag.innerHTML = `<b>Cut ${i + 1}</b><span>${off < 2 ? 'Through the centre' : `${off} mm off centre`}, ${dia} mm across</span>`; const r = this.glyphs[i].b.getBoundingClientRect(); this.cutTag.style.top = `${r.top + r.height / 2}px`; this.cutTag.classList.add('on');
  }
  /** the card of the part that has been taken out */
  card(i: number) {
    const c = $<HTMLElement>('#sheet .part'); if (i < 0) return; const { work, drawing } = this.stage, p = work.pieces[i], d = this.describe(i), E = drawing.edges[i], meets = [...new Set(p.across.flat())].map((j) => work.pieces[j].order).sort((a, b) => a - b), flat = p.planes.length;
    c.querySelector('h3')!.textContent = `Part ${d.n}`;
    c.querySelector('dl')!.innerHTML = ([['Stone', d.name], ['Volume', `${d.l} litres`], ['Weight', `${d.kg} kg`], ['Faces', `${flat} flat, 1 round`], ...(E.length ? [['Edge', `${E[0].mm} mm at the longest`]] : []), ['Set', d.n === 1 ? 'First of twenty' : d.n === work.count ? 'Last of twenty' : `${d.n} of twenty`], ['Meets', `Part${meets.length > 1 ? 's' : ''} ${list(meets)}`]] as string[][]).map(([a, b]) => `<div><dt>${a === 'Stone' && p.kind === CHROME ? 'Metal' : a}</dt><dd>${b}</dd></div>`).join('');
  }

  private px(p: THREE.Vector3, out: { x: number; y: number }) { x.copy(p).project(this.stage.cam); out.x = (x.x * 0.5 + 0.5) * this.w; out.y = (0.5 - x.y * 0.5) * this.h; return out; }
  private at(n: Note, ax: number, ay: number, bx: number, by: number, end: 'start' | 'end', a: number) {
    n.g.style.opacity = a.toFixed(3); if (a < 0.01) return; const k = end === 'end' ? -1 : 1, ex = bx - k * 8, knee = ex - k * 26;
    n.path.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)}L${knee.toFixed(1)} ${by.toFixed(1)}H${ex.toFixed(1)}`); n.dot.setAttribute('cx', ax.toFixed(1)); n.dot.setAttribute('cy', ay.toFixed(1));
    for (const [t, o] of [[n.text, 4], [n.sub, 22]] as const) if (t) { t.setAttribute('x', bx.toFixed(1)); t.setAttribute('y', (by + o + (n.sub ? -3 : 0)).toFixed(1)); t.setAttribute('text-anchor', end); }
  }

  frame(dt: number) {
    const { study: Q, work, cam } = this.stage; if (!Q.active) { if (this.shown !== 0) { this.svg.style.opacity = '0'; this.shown = 0; } return; }
    if (this.shown !== 1) { this.svg.style.opacity = '1'; this.shown = 1; }
    const W = this.w, H = this.h, wide = W > 820, hub = work.shared.uHub.value as THREE.Vector3, S = Q.size, A = { x: 0, y: 0 }, B = { x: 0, y: 0 }, k = H / 2, ready = Q.mode === 'on' || Q.mode === 'opening' ? ss(3.2, 4.2, Q.T) : 0, fk = ss(0, 1, Q.focusK), s = Q.s01;
    const rot = q.copy(work.rot), ax = v.copy(AXIS).applyQuaternion(rot).clone(); this.px(hub, A); const cx = A.x, cy = A.y, r = S * k;
    // ---- whole: the beds, the axis, the size of it
    const a0 = ready * (1 - ss(0.04, 0.3, Math.abs(s))) * (1 - fk) * (wide && W / H > 1.1 ? 1 : 0), lean = Math.sqrt(Math.max(1 - ax.x * ax.x, 1e-6));
    w.set(-1, 0, 0).addScaledVector(ax, ax.x).divideScalar(lean); const left = w.clone(), ys: number[] = [], lats = [0.46, 0.125, -0.42];
    const pts = lats.map((f) => { v.copy(hub).addScaledVector(ax, S * Math.sin(f)).addScaledVector(left, S * Math.cos(f)); return { ...this.px(v, B) }; });
    const order = pts.map((p, i) => ({ i, y: p.y })).sort((m, n) => m.y - n.y); order.forEach((o, i) => { ys[o.i] = Math.max(o.y - 0, i ? ys[order[i - 1].i] + 52 : -1e9); });
    this.beds.forEach((n, i) => this.at(n, pts[i].x, pts[i].y, cx - r * 1.72, ys[i], 'end', a0));
    v.copy(hub).addScaledVector(ax, S * 1.16); this.px(v, B); const plumb = Math.round((Math.acos(clamp(ax.y, -1, 1)) * 180) / Math.PI); this.axis.text.textContent = plumb === 0 ? 'Axis, plumb' : `Axis, ${plumb}° off plumb`;
    this.at(this.axis, B.x, B.y, clamp(cx + r * 1.5, 0, W - 260), clamp(B.y - 18, H * 0.08, H * 0.75), 'start', a0 * ss(-0.25, 0.05, ax.z));
    const dy = cy + r * 1.50; this.dia.g.style.opacity = (a0).toFixed(3); this.dia.path.setAttribute('d', `M${cx - r} ${cy + r * 0.2}V${dy + 6}M${cx + r} ${cy + r * 0.2}V${dy + 6}M${cx - r} ${dy}H${cx - 44}M${cx + 44} ${dy}H${cx + r}M${cx - r + 8} ${dy - 3}L${cx - r} ${dy}L${cx - r + 8} ${dy + 3}M${cx + r - 8} ${dy - 3}L${cx + r} ${dy}L${cx + r - 8} ${dy + 3}`); this.dia.text.setAttribute('x', String(cx)); this.dia.text.setAttribute('y', (dy + 5).toFixed(1));
    if (dy > H - 96) this.dia.g.style.opacity = '0';
    // ---- apart and unrolled: the numbers
    const a1 = ready * Q.apart * (1 - fk), a2 = ready * ss(0.3, 0.02, Q.bend) * (1 - fk), col = Math.min(r * 2.05, W * 0.44), sides: { n: Num; y: number; ty: number }[][] = [[], []];
    work.pieces.forEach((p, i) => {
      const n = this.nums[i];
      if (a2 > 0.01) {
        v.copy(this.skin[i]).applyQuaternion(rot); const th = Math.min(Math.acos(clamp(v.z, -1, 1)), 2.9), l = Math.hypot(v.x, v.y) || 1, rho = 2 * S * Math.tan(th / 2); w.set(hub.x + (v.x / l) * rho, hub.y + (v.y / l) * rho, hub.z); this.px(w, B);
        n.x = B.x; n.y = B.y; n.set = true; const edge = Math.min(B.x, W - B.x, B.y, H - B.y); n.a = a2 * ss(26, 70, edge); n.line.setAttribute('d', ''); n.text.setAttribute('text-anchor', 'middle');
      } else if (a1 > 0.01) {
        v.copy(p.c).applyMatrix4(p.mesh.matrix); this.px(v, B); const dx = B.x - cx; if (!n.side || Math.abs(dx) > 26) n.side = dx < 0 ? -1 : 1; sides[n.side < 0 ? 0 : 1].push({ n, y: B.y, ty: B.y }); n.line.setAttribute('data-x', B.x.toFixed(1)); n.line.setAttribute('data-y', B.y.toFixed(1)); n.a = a1;
      } else n.a = 0;
    });
    for (const L of sides) {
      L.sort((m, n) => m.y - n.y); const gap = Math.min(30, (H * 0.78) / Math.max(L.length, 1)); for (let i = 1; i < L.length; i++) L[i].ty = Math.max(L[i].ty, L[i - 1].ty + gap); const over = L.length ? Math.max(0, L[L.length - 1].ty - H * 0.84) : 0; for (let i = L.length - 1, m = 1e9; i >= 0; i--) { L[i].ty = Math.min(L[i].ty - (i === L.length - 1 ? over : 0), m - gap); m = L[i].ty; }
      for (const { n, ty } of L) { const tx = cx + n.side * col, e = n.set ? 1 - Math.exp(-7 * dt) : 1; n.x += (tx - n.x) * e; n.y += (ty - n.y) * e; n.set = true; const sd = n.x < cx ? -1 : 1; n.text.setAttribute('text-anchor', sd < 0 ? 'end' : 'start'); n.line.setAttribute('d', `M${n.line.getAttribute('data-x')} ${n.line.getAttribute('data-y')}L${(n.x - sd * 30).toFixed(1)} ${n.y.toFixed(1)}H${(n.x - sd * 8).toFixed(1)}`); }
    }
    this.nums.forEach((n, i) => { n.g.style.opacity = n.a.toFixed(3); if (n.a < 0.01) return; n.text.setAttribute('x', n.x.toFixed(1)); n.text.setAttribute('y', (n.y + 5).toFixed(1)); n.g.classList.toggle('hot', i === Q.hover); });
    // ---- one part, taken out: its edges, measured
    const F = Q.focused, E = F >= 0 ? this.stage.drawing.edges[F] : [], said: { x: number; y: number }[] = [];
    this.dims.forEach(({ t, bg }, i) => {
      const e = E[i]; let a = e && e.mm > 24 ? ss(0.8, 1, Q.focusK) * ready : 0; if (a > 0.01) {
        const m = work.pieces[F].mesh.matrix; this.px(v.copy(e.a).applyMatrix4(m), A); this.px(w.copy(e.b).applyMatrix4(m), B); const L = Math.hypot(B.x - A.x, B.y - A.y) || 1, mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, ux = (B.x - A.x) / L, uy = (B.y - A.y) / L, sg = -uy * (mx - cx) + ux * (my - cy) > 0 ? 1 : -1, nx = -uy * sg, ny = ux * sg, out = nx * (mx - cx) + ny * (my - cy), tx = mx + nx * 26, ty = my + ny * 26;
        // only the edges on the outside of the figure are measured, and no two figures stand on each other
        a *= ss(70, 130, L) * ss(18, 60, out); if (said.some((p) => Math.hypot(p.x - tx, p.y - ty) < 74)) a = 0; if (a > 0.05) said.push({ x: tx, y: ty });
        const f = (x: number) => x.toFixed(1), P = (x: number, y: number, o: number) => `${f(x + nx * o)} ${f(y + ny * o)}`, g = 24;
        bg.setAttribute('d', `M${P(A.x, A.y, 7)}L${P(A.x, A.y, 32)}M${P(B.x, B.y, 7)}L${P(B.x, B.y, 32)}M${P(A.x, A.y, 26)}L${P(mx - ux * g, my - uy * g, 26)}M${P(mx + ux * g, my + uy * g, 26)}L${P(B.x, B.y, 26)}`);
        t.setAttribute('x', f(tx)); t.setAttribute('y', f(ty + 5)); t.textContent = String(e.mm);
      }
      t.style.opacity = bg.style.opacity = a.toFixed(3);
    });
    // ---- beside the glass
    const lx = ((Q.lens.x / (W / H)) * 0.5 + 0.5) * W, ly = (0.5 - Q.lens.y * 0.5) * H, lr = Q.lens.z * k * 0.74, flip = lx > W - 300 ? -1 : 1; this.tag.style.transform = `translate(${(lx + flip * (lr + 10)).toFixed(1)}px,${(ly + lr + 8).toFixed(1)}px) translateX(${flip < 0 ? -100 : 0}%)`;
    // ---- the nineteen cuts, each as it lies now
    if (wide) this.glyphs.forEach(({ b, e, back }, i) => {
      const c = work.cuts[i], n = v.copy(c.n).applyQuaternion(rot), d = c.d / R, rr = Math.sqrt(1 - d * d) * 10, ang = (Math.atan2(-n.y, n.x) * 180) / Math.PI, gx = n.x * d * 10, gy = -n.y * d * 10, thin = Math.max(Math.abs(n.z) * rr, 0.05);
      const p0 = `rotate(${ang.toFixed(1)})`, arc = (sweep: number) => `M0 ${(-rr).toFixed(2)}A${thin.toFixed(2)} ${rr.toFixed(2)} 0 0 ${sweep} 0 ${rr.toFixed(2)}`, t = `translate(${gx.toFixed(2)} ${gy.toFixed(2)}) ${p0}`; e.setAttribute('transform', t); back.setAttribute('transform', t); e.setAttribute('d', arc(n.z > 0 ? 0 : 1)); back.setAttribute('d', arc(n.z > 0 ? 1 : 0)); b.classList.toggle('on', i === Q.cut);
    });
    void cam;
  }
}
