import Lenis from 'lenis';
import * as THREE from 'three';
import { Book, type BookState } from './book';
import { HeroSheet } from './hero';
import { cover, board, photo, text, readCopy, type Brand, type Leaf } from './pages';

// another session editing its own hero must not reload this page (shared dev server)
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]forma-agency|public[\\/]forma-agency)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/forma-agency/');
  if (!mine) return new Promise<void>(() => {});
});

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}forma-agency/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.max(innerWidth, innerHeight) < 1000 || phone;
// the hero picture is seen enlarged on tall screens, so it always loads in full
const pic = (n: string) => `${base}${n}${small && n !== 'hero' ? '-s' : ''}.webp`;

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const io2 = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const out3 = (t: number) => 1 - Math.pow(1 - t, 3);
const outBack = (t: number) => { const c = 1.2; return t <= 0 ? 0 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const f2 = (n: number) => n.toFixed(2);

// ---------- the brand, read from the stylesheet so one place re-skins the book and the page alike ----------
const css = getComputedStyle(document.documentElement);
const v = (n: string) => css.getPropertyValue(n).trim();
const B: Brand = {
  ivory: v('--ivory'), paper: v('--paper'), pista: v('--pista'), pistaD: v('--pista-d'), orange: v('--orange'), ink: v('--ink'),
  display: v('--display'), sans: v('--sans'), name: $('.logo').childNodes[0].textContent!.trim(),
};

for (const img of $$<HTMLImageElement>('img[data-src]')) { img.decoding = 'async'; img.src = pic(img.dataset.src!); }
const load = (n: string) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image();
  i.decoding = 'async';
  i.onload = () => i.decode().then(() => res(i), () => res(i));
  i.onerror = rej;
  i.src = pic(n);
});

// ---------- elements ----------
const stage = $('.stage'), work = $('.work'), appr = $('.approach'), contact = $('.contact');
const stagePin = $('.pin', stage), workPin = $('.pin', work), apprPin = $('.pin', appr);
const stageShade = document.createElement('i'); stageShade.className = 'shade'; stagePin.append(stageShade);
const workShade = $('.shade', work), apprShade = $('.shade', appr);
const nav = $('.nav');
const hero = $('.hero');
const heroLines = $$('.hero-title .ln > span'), heroSide = $('.hero-side'), heroFoot = $('.hero-foot');
// the figure cut out of the hero photograph (its box in hero pixels, from art/forma-agency/figure.py)
const fig = $<HTMLImageElement>('.hero-fig'), figClip = $('.fig-clip');
const FX = 1306, FY = 0, FW = 1308, FH = 1520;
const FR = 2574;   // the figure's own right edge
fig.decoding = 'async';
fig.src = `${base}fig.webp`;
const mqTrack = $('.mq-track'), marquee = $('.marquee');
const prKick = $('.pr-kick'), prNames = $$('.pr-names li'), prN = $$('.pr-n b'), prCount = $('.pr-count');
const prints = $$('.print'), dims = prints.map((p) => $('.dim', p));
const wItems = $$('.w-item'), wN = $$('.w-n b');
const statement = $('.statement'), principles = $$('.principles li');
const cTitle = $$('.c-title .ln > span'), letters = $$('.wordmark span');
$$('.hero-title .ln > span').forEach((el, i) => el.style.setProperty('--i', String(i)));

// marquee: two runs so it can loop
mqTrack.append(mqTrack.firstElementChild!.cloneNode(true));

// statement: every word its own span so the reading can sweep across it
const words: HTMLElement[] = [];
const inls: { el: HTMLElement; pill: HTMLElement; img: HTMLElement; at: number; e: number }[] = [];
(function split(node: Node) {
  for (const ch of [...node.childNodes]) {
    if (ch.nodeType === 3) {
      const frag = document.createDocumentFragment();
      for (const part of ch.textContent!.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const s = document.createElement('span'); s.className = 'w'; s.textContent = part;
        frag.append(s); words.push(s);
      }
      ch.replaceWith(frag);
    } else if ((ch as HTMLElement).classList?.contains('inl')) {
      const el = ch as HTMLElement;
      inls.push({ el, pill: $('.bub', el), img: $('img', el), at: words.length, e: 0 });
    } else split(ch);
  }
})(statement);

// ---------- the book ----------
const book = new Book($<HTMLCanvasElement>('canvas.book'), { phone, edge: B.paper, ink: B.ink });
const sheet = new HeroSheet(book.scene, { front: B.ivory, back: B.pista, light: book.light });
book.group.visible = false;

// ---------- timeline (in screen heights) ----------
const ROLL = 0.9;                           // the sheet rolls up and off the top
const A0 = 0.95, A1 = 1.65;                 // the photograph shrinks onto the book's cover
const FL = [1.95, 3.1, 4.25], FD = 0.78;   // three turns
const END = 5.55;
const W0 = 0.12, WS = 0.85, WD = 0.62;      // prints 2..5 land
const WEND = W0 + 3 * WS + WD + 0.45;
const AEND = 1.75;

// ---------- layout ----------
let vw = innerWidth, vh = innerHeight;
let stageTop = 0, workTop = 0, apprTop = 0, contactTop = 0;
let mqW = 1, pageW = 500;
type Pic = { w: number; h: number; x: number; y: number };
let fit: Pic = { w: 1, h: 1, x: 0, y: 0 }, restPic: Pic = { w: 1, h: 1, x: 0, y: 0 };
let narrow = false, foldC0 = 0, rollR = 34, figK0 = 1, figReach = 600, figS = 4000;
const foldN0 = new THREE.Vector2(0.6, -0.8);
let coverCrop = { x: 0, y: 0, w: 2688, h: 1520 };
const iw = 2688, ih = 1520;
const rest = prints.map((_, k) => ({ x: [0, -2.6, 2.2, -1.4, 1.2][k], y: [0, 1.4, -1.2, 0.9, -0.6][k], r: [-2.4, 3.1, -1.6, 2.6, -0.7][k] }));
function layout() {
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  vw = document.documentElement.clientWidth; vh = stagePin.clientHeight;
  stage.style.height = `${(END + 2) * vh}px`;
  work.style.height = `${(WEND + 2) * vh}px`;
  appr.style.height = `${(AEND + 2) * vh}px`;
  const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
  stageTop = top(stage); workTop = top(work); apprTop = top(appr); contactTop = top(contact);
  // the page fits the tall spread between nav and the practice captions
  pageW = phone || vw < 760 ? Math.min(vw * 0.86, vh * 0.3 * 1.5) : Math.min(vw * 0.4, vh * 0.375 * 1.5);
  book.resize(vw, vh, Math.round(pageW));
  mqW = (mqTrack.firstElementChild as HTMLElement).offsetWidth;
  // the photograph under the sheet: at rest smaller and set in the bottom right (it need only fill the peeled corner,
  // the figure crouching inside it and reaching out over the paper); then it grows to fill the screen, framed on him.
  narrow = phone || vw < 760;
  const k0 = Math.max(vw / iw, vh / ih) * 1.02;
  fit = { w: iw * k0, h: ih * k0, x: (vw - iw * k0) / 2, y: (vh - ih * k0) / 2 };
  if (narrow) fit.x = clamp(vw * 0.5 - 0.74 * fit.w, vw - fit.w, 0);
  const k1 = narrow ? (vw * 0.98) / (FR - FX) : k0 * 0.78;
  restPic = narrow
    ? { w: iw * k1, h: ih * k1, x: vw - FR * k1 + vw * 0.01, y: vh - ih * k1 + vh * 0.05 }
    : { w: iw * k1, h: ih * k1, x: vw - FR * k1 - vw * 0.015, y: vh - ih * k1 + 2 };
  // the cut-out is laid out at the larger of the two sizes and only ever scaled down (stays crisp)
  figK0 = Math.max(restPic.w, fit.w) / iw;
  fig.style.width = `${(FW * figK0).toFixed(1)}px`;
  // the peeled corner: a fold line through two screen points, the free side below and to the right
  const pa = narrow ? [0, 0.92 * vh] : [0.39 * vw, vh];
  const pb = narrow ? [vw, 0.54 * vh] : [vw, 0.25 * vh];
  const ft = new THREE.Vector2(pb[0] - pa[0], -(pb[1] - pa[1])).normalize();
  foldN0.set(ft.y, -ft.x);
  if (foldN0.y > 0) foldN0.negate();
  foldC0 = foldN0.dot(new THREE.Vector2(pa[0] - vw / 2, vh / 2 - pa[1]));
  rollR = narrow ? 24 : 34;
  // how far the figure reaches past the fold at rest (its box corners), so the arrival wipe ends just beyond him
  {
    const k = restPic.w / iw, x0 = restPic.x + FX * k, y0 = restPic.y + FY * k, x1 = x0 + FW * k, y1 = y0 + FH * k;
    const d = (sx: number, sy: number) => foldN0.x * (sx - vw / 2) + foldN0.y * (vh / 2 - sy) - foldC0;
    figReach = Math.max(0, -Math.min(d(x0, y0), d(x1, y0), d(x0, y1), d(x1, y1))) + 140;
  }
  figS = Math.ceil(Math.hypot(vw, vh) * 2.2);
  figClip.style.setProperty('--S', `${figS}px`);
  sheet.size(vw + 6, vh + 6);
  // prints: as tall as the screen allows
  const pw = phone || vw < 760 ? Math.min(vw * 0.5, vh * 0.3) : Math.min(vw * 0.25, vh * 0.43);
  prints.forEach((p) => p.style.setProperty('--pw', `${pw}px`));
  // the wordmark fills the width exactly
  const wm = $('.wordmark');
  wm.style.fontSize = '20vw';
  const ww = [...letters].reduce((s, l) => s + l.offsetWidth, 0);
  const cw = contact.clientWidth - 2 * parseFloat(getComputedStyle(contact).paddingLeft);
  wm.style.fontSize = `${(20 * cw * 0.97) / ww}vw`;
}

// ---------- pointer ----------
let mx = vw / 2, my = vh / 2, hasPointer = false;
const lean = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; hasPointer = e.pointerType === 'mouse'; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { hasPointer = false; });

// ---------- smooth scroll ----------
const lenis = phone || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, autoRaf: false });
const targets: Record<string, () => number> = {
  '#top': () => 0,
  '#practice': () => stageTop + (FL[0] + FD + 0.1) * vh,
  '#work': () => workTop,
  '#approach': () => apprTop + 0.6 * vh,
  '#contact': () => contactTop,
};
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) {
  a.addEventListener('click', (e) => {
    const t = targets[a.getAttribute('href')!];
    if (!t) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(t(), { duration: 2.6, easing: (x) => 1 - Math.pow(1 - x, 4) });
    else scrollTo({ top: t(), behavior: still ? 'auto' : 'smooth' });
  });
}

// ---------- write helpers: only touch the DOM when a value changes ----------
const memo = new WeakMap<HTMLElement, string>();
const set = (el: HTMLElement, tr: string) => { if (memo.get(el) !== tr) { memo.set(el, tr); el.style.transform = tr; } };
const memoO = new WeakMap<HTMLElement, string>();
const op = (el: HTMLElement, o: number) => { const s = o.toFixed(3); if (memoO.get(el) !== s) { memoO.set(el, s); el.style.opacity = s; } };
const cls = (el: HTMLElement, c: string, on: boolean) => { if (el.classList.contains(c) !== on) el.classList.toggle(c, on); };

// ---------- the loop ----------
let ready = false, t0 = 0, last = performance.now(), mqX = 0, lastY = 0, lift = 0, tilt = 0;
const hov = prints.map(() => 0);
const state: BookState = { x: 0, y: 0, scale: 1, rx: 0, ry: 0, rz: 0, flips: [0, 0, 0], peel: 0, shadow: 0 };

function frameLoop(now: number) {
  requestAnimationFrame(frameLoop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const y = lenis ? lenis.scroll : scrollY;
  const vel = y - lastY; lastY = y;

  lean.x += ((hasPointer ? mx / vw - 0.5 : 0) - lean.x) * (1 - Math.exp(-dt * 2.6));
  lean.y += ((hasPointer ? my / vh - 0.5 : 0) - lean.y) * (1 - Math.exp(-dt * 2.6));

  // ----- seams: each section rises over the last, which settles back and dims -----
  const recede = (pin: HTMLElement, shade: HTMLElement, nextTop: number) => {
    const e = clamp((vh - (nextTop - y)) / vh);
    set(pin, e > 0 ? `translate3d(0,${f2(e * vh * 0.06)}px,0) scale(${(1 - 0.05 * e).toFixed(4)})` : 'none');
    op(shade, e * 0.42);
    return e;
  };
  const eStage = recede(stagePin, stageShade, workTop);
  recede(workPin, workShade, apprTop);
  recede(apprPin, apprShade, contactTop);

  // ----- stage: hero + practice -----
  const r = (y - stageTop) / vh;
  if (r < END + 1.05 && eStage < 1) {
    // ----- hero: the sheet, its peeled corner and the picture beneath -----
    const rh = Math.max(0, r);
    const time = now / 1000;
    // the corner lifts towards the cursor, more as it comes near; at rest it breathes a little
    const mw = new THREE.Vector2(mx - vw / 2, vh / 2 - my);
    const near = hasPointer && !phone ? clamp((mw.dot(foldN0) - foldC0 + 260) / 420) : 0;
    lift += (near * near * (3 - 2 * near) - lift) * (1 - Math.exp(-dt * 3.2));
    tilt += ((hasPointer && !phone ? (mx / vw - 0.5) * 0.16 : 0) - tilt) * (1 - Math.exp(-dt * 2.4));
    const ia = outBack(clamp((now - t0 - 250) / 1500));
    const er = io(seg(rh, 0, ROLL)), ea2 = io(seg(rh, 0, ROLL * 0.6));
    const ang0 = Math.atan2(foldN0.y, foldN0.x) + tilt * (1 - ea2);
    const ang = lerp(ang0, -Math.PI / 2, ea2);
    const fn = new THREE.Vector2(Math.cos(ang), Math.sin(ang));
    const R = rollR * (1 + 0.18 * lift + 0.55 * er);
    // fully flat: the fold lies past every corner of the sheet
    const flat = Math.max(fn.x * vw / 2 + fn.y * vh / 2, fn.x * vw / 2 - fn.y * vh / 2, -fn.x * vw / 2 + fn.y * vh / 2, -fn.x * vw / 2 - fn.y * vh / 2) + 4;
    const cRest = foldC0 - 120 * lift + (still ? 0 : 4 * Math.sin(time * 0.9));
    const cEnd = -(vh / 2) - 3.2 * R - 40;
    const fc = lerp(lerp(flat, cRest, ready ? ia : 0), cEnd, er);
    sheet.fold(fn, fc, R);
    sheet.sheet.visible = rh < ROLL + 0.02;
    sheet.pm.uniforms.uShadow.value = sheet.sheet.visible ? 1 : 0;
    // hero copy leaves upward line by line before the roll reaches it
    if (ready) heroLines.forEach((el, i) => set(el, `translate3d(0,${f2(-io(seg(rh, 0.02 + i * 0.05, 0.34 + i * 0.05)) * 130)}%,0)`));
    const hs = io(seg(rh, 0.04, 0.3));
    if (ready) { set(heroSide, `translate3d(0,${f2(-hs * 60)}px,0)`); op(heroSide, 1 - hs); op(heroFoot, (1 - hs) * 0.6); }
    cls(hero, 'gone', rh > 0.5);

    // the photograph: zoomed on its subject at rest, the whole picture once the sheet is gone, then onto the cover
    const ez = io(seg(rh, 0, ROLL * 0.8));
    const pz: Pic = { w: lerp(restPic.w, fit.w, ez), h: lerp(restPic.h, fit.h, ez), x: lerp(restPic.x, fit.x, ez), y: lerp(restPic.y, fit.y, ez) };
    const sr = [-pz.x / pz.w, 1 - (vh - pz.y) / pz.h, (vw - pz.x) / pz.w, 1 + pz.y / pz.h];
    // the figure: exactly over its own pixels in the photograph, on top of the paper and the type, with its
    // shadow on the paper. It comes in as the corner opens and goes once the sheet has rolled off (then the
    // photograph underneath shows the same pixels).
    // On arrival he comes out of the page behind the opening roll: a soft edge parallel to the fold, `k` px past it,
    // travels out over the paper (the mask is static on a turned box; only transforms change, nothing repaints).
    const kp = pz.w / iw;
    const fx = pz.x + FX * kp, fy = pz.y + FY * kp;
    const ip = ready ? (still ? 1 : io(seg((now - t0 - 250) / 1500, 0.3, 1))) : 0;
    // once he is out, the edge moves well clear (the turned box is 2.2 screen diagonals, so it still covers the screen)
    const figK = ip >= 1 ? figS * 0.4 : ip * figReach;
    const ns = { x: fn.x, y: -fn.y };                               // the fold normal on screen (y down)
    const th = Math.atan2(ns.y, ns.x);
    const ox = vw / 2 + fn.x * fc - ns.x * (figK + 70), oy = vh / 2 - fn.y * fc - ns.y * (figK + 70);
    const S2 = figS / 2;
    set(figClip, `translate3d(${f2(ox)}px,${f2(oy)}px,0) rotate(${th.toFixed(5)}rad) translate3d(0,${-S2}px,0)`);
    set(fig, `translate3d(0,${S2}px,0) rotate(${(-th).toFixed(5)}rad) translate3d(${f2(fx - ox)}px,${f2(fy - oy)}px,0) scale(${(kp / figK0).toFixed(4)})`);
    op(figClip, ready ? 1 - seg(er, 0.86, 1) : 0);
    sheet.figure(fx - vw / 2, vh / 2 - (fy + FH * kp), FW * kp, FH * kp, ready ? 1 : 0, figK);
    const cr = [coverCrop.x / iw, 1 - (coverCrop.y + coverCrop.h) / ih, (coverCrop.x + coverCrop.w) / iw, 1 - coverCrop.y / ih];
    const ts = io(seg(r, A0, A1));

    // the book: at rest from the start; the picture lands on its cover
    const fl = FL.map((a) => io2(seg(r, a, a + FD)));
    state.flips = fl;
    const H = pageW / 1.5;
    const open = io(seg(r, FL[0] - 0.05, FL[0] + FD));
    state.x = 0;
    state.y = lerp(H / 2, 0, open) + (narrow ? 0 : vh * 0.012);
    state.rx = 0.06 - lean.y * 0.1 * ts;
    state.ry = -0.1 + lean.x * 0.16 * ts;
    state.rz = 0;
    state.scale = lerp(1, 0.96, seg(r, END - 0.2, END + 0.8));
    state.shadow = ts;
    state.peel = 0;
    // nothing is drawn until the pages exist (a reload mid-page would otherwise show the shadow alone)
    if (book.leaves.length) {
      book.update(state);
      book.group.visible = r > A0 - 0.02;
      book.group.updateMatrixWorld();
      // corners: the screen (just behind the sheet) -> the cover's four corners
      const D = book.camera.position.z, kz = (D + 2) / D;
      const Wc = book.W + 14, Hc = book.H + 9;
      const cc = [[-Wc / 2, -Hc], [Wc / 2, -Hc], [-Wc / 2, 0], [Wc / 2, 0]].map(([x, yy]) => new THREE.Vector3(x, yy, 0.4).applyMatrix4(book.group.matrixWorld));
      const sc = [[-vw / 2, -vh / 2], [vw / 2, -vh / 2], [-vw / 2, vh / 2], [vw / 2, vh / 2]].map(([x, yy]) => new THREE.Vector3(x * kz, yy * kz, -2));
      const u = sheet.pm.uniforms;
      [u.uC00, u.uC10, u.uC01, u.uC11].forEach((cu, i) => cu.value.lerpVectors(sc[i], cc[i], ts));
      u.uRect.value.set(lerp(sr[0], cr[0], ts), lerp(sr[1], cr[1], ts), lerp(sr[2], cr[2], ts), lerp(sr[3], cr[3], ts));
      u.uAlpha.value = 1 - seg(ts, 0.8, 1);
      sheet.photo.visible = ts < 1;
      sheet.pm.depthTest = r < A0 - 0.02;
      book.render();
    }

    // the running line rises in behind the book and keeps moving sideways
    mqX -= (dt * 48 + Math.abs(vel) * 0.3) * (still ? 0 : 1);
    if (mqX < -mqW) mqX += mqW;
    set(mqTrack, `translate3d(${f2(mqX)}px,0,0)`);
    set(marquee, `translate3d(0,${f2((1 - io(seg(r, A0 + 0.1, A1 + 0.05))) * vh * 0.75)}px,0)`);

    // captions: the name of the open part rolls in as each page turns
    const pe = io(seg(r, A1 - 0.3, A1 + 0.1));
    set(prKick, `translate3d(0,${f2((1 - pe) * 30)}px,0)`); op(prKick, pe);
    op(prCount, pe);
    const cur = fl.reduce((s, f) => s + f, 0);
    prNames.forEach((li, k) => {
      const a = clamp(cur - k, -1, 1);
      const inner = $('.ln > span', li);
      set(inner, `translate3d(0,${f2(k === 0 ? (1 - pe) * 130 - Math.max(0, a) * 130 : -a * 130)}%,0)`);
    });
    prN.forEach((b) => set(b, `translate3d(0,${f2(-cur * 100)}%,0)`));
  }

  // ----- work: prints land on the pile -----
  const rw = (y - workTop) / vh;
  if (rw > -1.05 && rw < WEND + 1.05) {
    let curW = 0, topK = 0;
    prints.forEach((p, k) => {
      const e = k === 0 ? 1 : out3(seg(rw, W0 + (k - 1) * WS, W0 + (k - 1) * WS + WD));
      const ee = k === 0 ? 1 : io(seg(rw, W0 + (k - 1) * WS, W0 + (k - 1) * WS + WD));
      if (k > 0) curW += ee;
      if (e > 0.98) topK = k;
      const R = rest[k];
      const h = hov[k];
      const swing = (k % 2 ? 1 : -1) * 11;
      const tx = R.x * vw * 0.01;
      const ty = R.y * vh * 0.01 + (1 - e) * vh * 0.95 - h * 8;
      const rot = R.r * (1 - h * 0.85) + (1 - e) * swing;
      const sc = 1 + 0.06 * (1 - e) + h * 0.02;
      set(p, `translate3d(-50%,-50%,0) translate3d(${f2(tx)}px,${f2(ty)}px,0) rotate(${f2(rot)}deg) scale(${sc.toFixed(4)})`);
    });
    // prints under the top one dim as the pile grows
    prints.forEach((_, k) => {
      let above = 0;
      for (let j = k + 1; j < prints.length; j++) above += out3(seg(rw, W0 + (j - 1) * WS + WD * 0.4, W0 + (j - 1) * WS + WD));
      op(dims[k], Math.min(0.5, above * 0.22));
    });
    // hover straightens the top print and lifts it
    prints.forEach((p, k) => {
      const on = k === topK && hasPointer && !phone && overPrint(p);
      hov[k] += ((on ? 1 : 0) - hov[k]) * (1 - Math.exp(-dt * 5));
      cls(p, 'top', k === topK);
    });
    // the words for the print on top
    wItems.forEach((it, i) => {
      const a = clamp(curW - i, -1, 1);
      const tag = it.children[0] as HTMLElement, name = $('.ln > span', it), line = it.children[2] as HTMLElement;
      set(name, `translate3d(0,${f2(-a * 130)}%,0)`);
      for (const [el, m] of [[tag, 1.5], [line, 1.25]] as const) {
        const vv = clamp(a * m, -1, 1);
        set(el, `translate3d(0,${f2(-vv * 36)}px,0)`); op(el, 1 - Math.abs(vv));
      }
    });
    wN.forEach((b) => set(b, `translate3d(0,${f2(-curW * 100)}%,0)`));
  }
  cls(nav, 'dark', y + 40 >= workTop && y + 40 < apprTop);
  cls(nav, 'orange', y + 40 >= contactTop);
  cls(nav, 'away', y > contactTop + vh * 0.12);

  // ----- approach: the statement is read at scroll speed; pictures open between its words -----
  const ra = (y - apprTop) / vh;
  if (ra > -1.05 && ra < AEND + 1.05) {
    const prog = seg(ra, -0.5, 1.15) * (words.length + 1);
    words.forEach((w, i) => op(w, 0.16 + 0.84 * clamp(prog - i)));
    // pictures grow out of their outline over ~3 words of reading, eased and then smoothed in time,
    // so a quick flick of the wheel still reads as one soft bloom
    for (const it of inls) {
      const target = io2(seg(prog, it.at - 0.8, it.at + 2.4));
      it.e += (target - it.e) * (1 - Math.exp(-dt * 6));
      if (Math.abs(target - it.e) < 0.0005) it.e = target;
      const e = it.e;
      set(it.pill, `scale(${lerp(0.35, 1, out3(e)).toFixed(4)})`);
      op(it.pill, clamp(e * 2.2));
      set(it.img, `translate(-50%,-50%) scale(${lerp(1.45, 1, out3(e)).toFixed(4)})`);
    }
    principles.forEach((li, i) => {
      const e = out3(seg(ra, 0.85 + i * 0.1, 1.35 + i * 0.1));
      set(li, `translate3d(0,${f2((1 - e) * 40)}px,0)`); op(li, e);
    });
  }

  // ----- contact -----
  const rc = (y - contactTop) / vh;
  if (rc > -1.2) {
    cTitle.forEach((el, i) => set(el, `translate3d(0,${f2((1 - io(seg(rc, -0.8 + i * 0.07, -0.3 + i * 0.07))) * 130)}%,0)`));
    const maxY = document.documentElement.scrollHeight - vh;
    const re = seg(y, maxY - vh * 0.45, maxY);
    letters.forEach((l, i) => {
      const e = io(clamp(re * 1.6 - i * 0.12));
      set(l, `translate3d(0,${f2((1 - e) * 72)}%,0)`);
    });
  }
}

function overPrint(p: HTMLElement) {
  const R = p.getBoundingClientRect();
  return mx > R.left && mx < R.right && my > R.top && my < R.bottom;
}

// ---------- start ----------
let laid = false;
const relayout = () => { laid = false; requestAnimationFrame(() => { if (!laid) { laid = true; layout(); } }); };
addEventListener('resize', relayout);
new ResizeObserver(relayout).observe($('main'));

async function start() {
  layout();
  requestAnimationFrame(frameLoop);
  const copy = readCopy();
  const fonts = Promise.all([
    document.fonts.load(`600 100px ${B.display}`),
    document.fonts.load(`700 30px ${B.sans}`),
    document.fonts.load(`500 30px ${B.sans}`),
    document.fonts.load(`400 30px ${B.sans}`),
  ]).catch(() => {});
  const P: Record<string, HTMLImageElement> = {};
  const names = ['hero', ...copy.pages.map((p) => p.pic)];
  const figLoaded = fig.decode().catch(() => {});
  await Promise.all(names.map((n) => load(n).then((im) => { P[n] = im; }).catch(() => {})));
  await fonts;
  await figLoaded;
  if (fig.naturalWidth) {
    const ft = new THREE.Texture(fig);
    ft.needsUpdate = true;
    sheet.setFig(ft);
    book.renderer.initTexture(ft);
  }
  // the hero can open as soon as its picture is decoded; the book is drawn right after
  const ht = new THREE.Texture(P.hero);
  ht.colorSpace = THREE.SRGBColorSpace;
  ht.anisotropy = 8;
  ht.needsUpdate = true;
  sheet.setPhoto(ht);
  book.renderer.initTexture(ht);
  ready = true; t0 = performance.now();
  document.body.classList.remove('boot');
  await new Promise((r) => setTimeout(r, 60));
  const TW = small ? 1024 : 1600, TH = Math.round(TW / 1.5);
  // the cover shows the hero picture cropped to the page, centred a little right of the middle (on its subject)
  const cw = Math.min(iw, ih * 1.5), ch = cw / 1.5;
  coverCrop = { x: clamp(iw * 0.6 - cw / 2, 0, iw - cw), y: (ih - ch) / 2, w: cw, h: ch };
  const pg = copy.pages;
  const leaves: Leaf[] = [
    { front: cover(B, copy.cover, TW, TH, P.hero, coverCrop), back: photo(B, P[pg[0].pic], TW, TH), rigid: true },
    { front: text(B, pg[0], TW, TH), back: photo(B, P[pg[1].pic], TW, TH) },
    { front: text(B, pg[1], TW, TH), back: photo(B, P[pg[2].pic], TW, TH) },
    { front: text(B, pg[2], TW, TH), back: null },
  ];
  book.setLeaves(leaves, board(B, 256, 171));
  layout();
  // upload every texture now (first use mid-scroll costs 100 ms+) and compile the programs
  book.warm();
  // the corner starts to peel once the sheet is actually on screen
  t0 = performance.now();
  // pre-decode the pile so the first landing never waits on an image
  for (const img of $$<HTMLImageElement>('.print img, .inl img')) img.decode?.().catch(() => {});
}
start();
