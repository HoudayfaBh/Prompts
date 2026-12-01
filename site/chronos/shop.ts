import * as THREE from 'three';
import { chf, goods, makers, straps, watches, type Watch } from './content';
import { SUB, TEMPER, dial, temper, temperName, type Model } from './dialset';
import { $, $$, TAU, asset, clamp, lerp, still, touch } from './util';
import { strapLook } from './watch';
type Poses = { was: Model; model: Model; swap: number };

type Line = { k: 'watch'; id: string; heat: number; strap: string; maker: string } | { k: 'good'; id: string } | { k: 'strap'; id: string };
const KEY = 'chronos-bag'; let bag: Line[] = []; try { bag = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { bag = []; }
const drawer = $<HTMLDialogElement>('.drawer'), count = $('[data-count]'), toast = $('.toast');
const month = (n: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return d.toLocaleString('en', { month: 'long', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };

/** A small drawing of a watch as it was configured. */
export function thumb(m: Model, heat: number, size = 152) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!, k = size / 48; g.translate(size / 2, size / 2); g.scale(k, k);
  g.fillStyle = 'rgba(8,20,14,.28)'; g.beginPath(); g.ellipse(2.2, 2.8, 19.5, 19.2, 0, 0, TAU); g.fill();
  let f = g.createLinearGradient(-14, -14, 14, 14); f.addColorStop(0, '#fbfbf8'); f.addColorStop(0.5, '#9a9c9b'); f.addColorStop(1, '#4d504f'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 19.4, 0, TAU); g.fill();
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 16.4); for (let i = 0; i <= 6; i++) r.addColorStop(i / 6, `rgb(${temper(heat - 34 * (i / 6) ** 2.2).join(',')})`); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 16.4, 0, TAU); g.fill();
  const [cr, cg, cb] = temper(heat), pale = (cr * 0.3 + cg * 0.55 + cb * 0.15) / 255 > 0.45; g.strokeStyle = pale ? '#1b2566' : '#f2f2ee'; g.lineCap = 'round';
  const tick = (a: number, r0: number, r1: number, w: number, x = 0, y = 0) => { g.lineWidth = w; g.beginPath(); g.moveTo(x + Math.sin(a) * r0, y - Math.cos(a) * r0); g.lineTo(x + Math.sin(a) * r1, y - Math.cos(a) * r1); g.stroke(); };
  for (let i = 0; i < 12; i++) if (!(i === 6 && m > 1) && !(i === 9 && m > 2)) tick((i / 12) * TAU, 11.4, 13.8, 0.6); for (const [x, y, rr] of SUB[m]) { g.lineWidth = 0.3; g.beginPath(); g.arc(x, -y, rr, 0, TAU); g.stroke(); tick(0.6, 0, rr - 0.9, 0.4, x, -y); } tick(-1.05, -1.6, 8.6, 1.1); if (m > 0) tick(0.88, -2, 13, 0.8); return c.toDataURL();
}

export class Shop {
  m: Model = 2; heat = 304; strap = 'tobacco'; maker = ''; private touched = false; private wearing = 'tobacco'; private hide = new THREE.Color(); private thread = new THREE.Color(); private hideTo = new THREE.Color(); private threadTo = new THREE.Color(); private swapT = 1; private prev: Model = 2; private els = { which: $('.which'), name: $('[data-name]'), line: $('.which [data-line]'), text: $('.which [data-text]'), price: $('[data-price]'), when: $('[data-when]'), strap: $('[data-strap]'), out: $('.temper output b'), hue: $('.temper output span'), range: $<HTMLInputElement>('#heat') };
  onHeat: (t: number) => void = () => {};
  constructor(private poses: Poses) {
    const models = $('.models [role=radiogroup]'), arms = [['M0 0V-13'], ['M0 0V-13', 'M0 0L9-5'], ['M0 0V-13', 'M0 0L9-5', 'M0 0L-5 9'], ['M0 0V-13', 'M0 0L9-5', 'M0 0L-5 9', 'M0 0L-9-3']];
    models.innerHTML = watches.map((w, i) => `<button type="button" role="radio" data-m="${w.m}" aria-checked="false" aria-label="${w.name}, ${w.hands.toLowerCase()}, ${chf(w.price)}"><svg viewBox="-17 -17 34 34" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><circle r="16"/>${arms[i].map((d) => `<path d="${d}"/>`).join('')}</svg><span>${w.name}</span></button>`).join('');
    $('.straps [role=radiogroup]').innerHTML = straps.map((s) => `<button type="button" role="radio" data-strap="${s.id}" style="--c:${s.hide}" aria-checked="false" aria-label="${s.name}"></button>`).join('');
    const lo = +this.els.range.min, hi = +this.els.range.max, stops: string[] = []; for (let i = 0; i <= 24; i++) { const t = lerp(lo, hi, i / 24); stops.push(`rgb(${temper(t).join(',')}) ${((i / 24) * 100).toFixed(1)}%`); } this.els.range.style.setProperty('--scale', `linear-gradient(90deg, ${stops.join(',')})`);
    models.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-m]'); if (b) this.pick(+b.dataset.m! as Model); });
    $('.straps').addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-strap]'); if (b) this.dress(b.dataset.strap!); });
    this.els.range.addEventListener('input', () => { this.touched = true; this.warm(+this.els.range.value); });
    $('[data-add]').addEventListener('click', () => { this.add({ k: 'watch', id: this.now.id, heat: Math.round(this.heat), strap: this.strap, maker: this.maker }); this.open(); });
    $('.benches').innerHTML = [...makers].map((m) => `<button type="button" role="radio" aria-checked="false" data-maker="${m.id}"><b>${m.name}</b><span>Free from ${month(m.free)}</span><i>${m.note}</i></button>`).join('');
    $('.benches').addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-maker]'); if (!b) return; this.maker = this.maker === b.dataset.maker ? '' : b.dataset.maker!; this.paint(); });
    $('.goods').innerHTML = goods.map((g) => `<li><figure><img src="${asset(`good-${g.id}.webp`)}" alt="${g.name}" width="900" height="900" loading="lazy" decoding="async"></figure><div class="row"><h3>${g.name}</h3><p>${chf(g.price)}</p></div><div class="row"><p>${g.note}</p><button type="button" class="line" data-good="${g.id}">Add to bag</button></div></li>`).join('');
    $('.goods').addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-good]'); if (!b) return; this.add({ k: 'good', id: b.dataset.good! }); this.say(`${goods.find((g) => g.id === b.dataset.good)!.name} is in your bag`); });
    const fig = $('.wear figure'); fig.innerHTML = straps.map((x, i) => `<img src="${asset(`strap-${x.id}.webp`)}" alt="${i ? '' : 'Two halves of a calf strap, side by side'}" width="1500" height="1000" loading="lazy" decoding="async"${i ? '' : ' class="on"'}>`).join('');
    $('.wear .sw').innerHTML = straps.map((x, i) => `<button type="button" role="radio" data-wearing="${x.id}" style="--c:${x.hide}" aria-checked="${!i}" tabindex="${i ? -1 : 0}" aria-label="${x.name}"></button>`).join('');
    $('.wear .sw').addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-wearing]'); if (!b) return; const i = straps.findIndex((x) => x.id === b.dataset.wearing); $$('.wear .sw button').forEach((x, k) => { x.setAttribute('aria-checked', String(k === i)); x.tabIndex = k === i ? 0 : -1; }); $$('.wear img').forEach((x, k) => x.classList.toggle('on', k === i)); $('[data-wear]').textContent = straps[i].name; this.wearing = straps[i].id; });
    $('[data-strapadd]').addEventListener('click', () => { this.add({ k: 'strap', id: this.wearing }); this.say(`${straps.find((x) => x.id === this.wearing)!.name} strap is in your bag`); });
    for (const g of $$('[role=radiogroup]')) g.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[(e as KeyboardEvent).key]; if (!d) return; e.preventDefault(); const bs = $$<HTMLButtonElement>('[role=radio]', g), i = bs.indexOf(document.activeElement as HTMLButtonElement), n = bs[(i + d + bs.length) % bs.length]; n.focus(); n.click(); });
    $('.bag').addEventListener('click', () => this.open()); drawer.addEventListener('click', (e) => { const t = e.target as Element; if (t === drawer || t.closest('[data-close]')) drawer.close(); const rm = t.closest<HTMLElement>('[data-rm]'); if (rm) { bag.splice(+rm.dataset.rm!, 1); this.save(); this.fill(); } if (t.closest('[data-pay]')) $('[data-said]', drawer).textContent = 'This is a concept shop, so it stops here. Nothing has been charged or sent.'; });
    drawer.addEventListener('close', () => document.documentElement.classList.remove('lenis-stopped'));
    const s = straps[0]; this.hide.set(s.hide); this.thread.set(s.thread); this.hideTo.copy(this.hide); this.threadTo.copy(this.thread); strapLook.uHide.value = this.hide; strapLook.uThread.value = this.thread; this.save(); this.paint();
  }
  get now(): Watch { return watches[this.m]; }
  pick(m: Model) {
    if (m === this.m) return; if (!this.touched) { this.warm(watches[m].heat); this.els.range.value = String(watches[m].heat); } this.prev = this.m; this.m = m; this.poses.was = this.prev; this.poses.model = m; this.poses.swap = 0; this.swapT = still ? 1 : 0; dial()?.set(m, 0.02); this.els.which.classList.add('swap'); setTimeout(() => { this.paint(); this.els.which.classList.remove('swap'); }, 230);
    $$('.models [role=radio]').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.m! === m)));
  }
  dress(id: string) { this.strap = id; const s = straps.find((x) => x.id === id)!; this.hideTo.set(s.hide); this.threadTo.set(s.thread); this.paint(); }
  warm(t: number) { this.heat = t; this.onHeat(t); this.els.out.textContent = `${Math.round(t)} °C`; this.els.hue.textContent = temperName(t); }
  step(dt: number) {
    if (this.swapT < 1) { this.swapT = Math.min(1, this.swapT + dt / 1.15); const e = 1 - (1 - this.swapT) ** 3; this.poses.swap = clamp((e - 0.35) / 0.65); dial()?.set(this.m, e); }
    const k = 1 - Math.exp(-7 * dt); this.hide.lerp(this.hideTo, k); this.thread.lerp(this.threadTo, k);
  }
  private paint() {
    const w = this.now, e = this.els; e.name.textContent = w.name; e.line.textContent = w.line; e.text.textContent = w.text; e.price.textContent = chf(w.price); e.strap.textContent = straps.find((s) => s.id === this.strap)!.name; const free = makers.find((x) => x.id === this.maker) ?? [...makers].sort((a, b) => a.free - b.free)[0];
    e.when.textContent = `Made by ${free.name}, begun in ${month(free.free)}. A deposit of ${chf(Math.round(w.price * 0.3))} holds the bench.`; $$('.models [role=radio]').forEach((b) => { const on = +b.dataset.m! === this.m; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }); $$('.straps [role=radio]').forEach((b) => { const on = b.dataset.strap === this.strap; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    $$('.benches [role=radio]').forEach((b, i) => { const on = b.dataset.maker === this.maker; b.setAttribute('aria-checked', String(on)); b.tabIndex = on || (!this.maker && !i) ? 0 : -1; });
  }
  private add(l: Line) { bag.push(l); this.save(); const b = $('.bag'); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 900); }
  private save() { count.textContent = String(bag.length); try { localStorage.setItem(KEY, JSON.stringify(bag)); } catch { /* private window */ } }
  private say(s: string) { toast.textContent = s; toast.classList.add('on'); clearTimeout(this.t); this.t = window.setTimeout(() => toast.classList.remove('on'), 2400); } private t = 0;
  private open() { this.fill(); drawer.showModal(); document.documentElement.classList.add('lenis-stopped'); }
  private fill() {
    let now = 0, later = 0; const rows = bag.map((l, i) => {
      if (l.k === 'good') { const g = goods.find((x) => x.id === l.id); if (!g) return ''; now += g.price; return `<li><i style="background-image:url(${asset(`good-${g.id}.webp`)})"></i><div><b>${g.name}</b></div><p>${chf(g.price)}</p><button type="button" data-rm="${i}" aria-label="Remove ${g.name}">Remove</button></li>`; }
      if (l.k === 'strap') { const x = straps.find((y) => y.id === l.id); if (!x) return ''; now += 260; return `<li><i style="background-image:url(${asset(`strap-${x.id}.webp`)})"></i><div><b>Strap</b><p>${x.name}</p></div><p>${chf(260)}</p><button type="button" data-rm="${i}" aria-label="Remove strap">Remove</button></li>`; }
      const w = watches.find((x) => x.id === l.id); if (!w) return ''; const dep = Math.round(w.price * 0.3); now += dep; later += w.price - dep; const mk = makers.find((x) => x.id === l.maker), st = straps.find((x) => x.id === l.strap); return `<li><i style="background-image:url(${thumb(w.m, l.heat)})"></i><div><b>${w.name}</b><p>Tempered at ${l.heat} °C, ${temperName(l.heat)}. ${st?.name ?? ''}. Made by ${mk ? mk.name : 'whoever is free first'}.</p></div><p>${chf(w.price)}</p><button type="button" data-rm="${i}" aria-label="Remove ${w.name}">Remove</button></li>`;
    }).join('');
    drawer.innerHTML = `<header><h2 class="display">Your bag</h2><button type="button" data-close>Close</button></header><div class="body">${bag.length ? `<ul>${rows}</ul>` : '<p class="empty">Nothing yet. A watch takes seven weeks to make, so there is no hurry.</p>'}</div>${bag.length ? `<footer><dl><dt>Due now</dt><dd>${chf(now)}</dd>${later ? `<dt>When the watch is finished</dt><dd>${chf(later)}</dd>` : ''}</dl><button class="add" type="button" data-pay>Continue</button><p class="small" data-said role="status"></p></footer>` : ''}`;
  }
}
void touch; void TEMPER;
