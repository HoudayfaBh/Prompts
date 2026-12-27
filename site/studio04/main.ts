import Lenis from 'lenis';
import { Word, type Box } from './elastic';
import { Grid } from './grid';
import { Stack, type Slab } from './stack';

// another session editing its own hero must not reload this page (shared dev server)
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]studio04|public[\\/]studio04)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/studio04/');
  if (!mine) return new Promise<void>(() => {});
});

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}studio04/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.max(innerWidth, innerHeight) < 1000 || phone;
const pic = (n: string) => `${base}${n}${small ? '-s' : ''}.webp`;

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (t: number) => t * t * (3 - 2 * t);
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- the brand, read from the stylesheet so one block re-skins canvas and page alike ----------
const css = getComputedStyle(document.documentElement);
const v = (n: string) => css.getPropertyValue(n).trim();
const B = { paper: v('--paper'), white: v('--white'), royal: v('--royal'), powder: v('--powder'), orange: v('--orange'), ink: v('--ink') };
const WGHT = parseFloat(v('--wght')) || 860, ROND = parseFloat(v('--rond')) || 36;

const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image();
  i.decoding = 'async';
  i.onload = () => i.decode().then(() => res(i), () => res(i));
  i.onerror = rej;
  i.src = src;
});

// ---------- elements ----------
const hero = $('.hero'), practice = $('.practice'), work = $('.work'), proc = $('.process'), contact = $('.contact');
const nav = $('.nav');
const heroStage = $('.stage', hero);
const prWordBox = $('.pr-word'), prItems = $$('.pr-item'), prIndex = $$('.pr-index li');
const wCols = $('.w-cols'), wCards = $$<HTMLAnchorElement>('.w-card');
const cards = $$('.card');
const cLines = $$('.c-line');

async function boot() {
  await Promise.all([document.fonts.load(`${WGHT} 100px Flex`), document.fonts.load('460 16px Flex')]);
  await document.fonts.ready;

  // ---------- hero ----------
  const grid = new Grid($('.grid'), { phone, pic, weight: WGHT, rond: ROND });
  await Promise.all(grid.cells.filter((c) => c.img).map((c) => c.img!.decode().catch(() => {})));

  // ---------- practice: slab faces drawn from the page's own pictures and words ----------
  const faceImgs = await Promise.all(prItems.map((it) => load(pic(it.dataset.face!))));
  const brand = [...document.querySelectorAll('.logo span')].map((sp) => sp.textContent?.trim()).join(' ');
  const sides = [B.royal, B.white, B.orange, '#a8c3f4', B.ink, B.royal];
  const specs: Slab[] = [
    { side: sides[0], face: coverFace(brand, prItems.map((p) => p.dataset.word!)) },
    ...prItems.map((it, i) => ({ side: sides[i + 1], face: pictureFace(faceImgs[i], $('h3', it).textContent ?? '') })),
    { side: sides[5], face: plainFace(B.royal) },
  ];
  const stack = new Stack($<HTMLCanvasElement>('canvas.slabs'), specs, { phone });
  if (import.meta.env.DEV) (window as any).__stack = stack;
  const prWords = prItems.map((it) => new Word(it.dataset.word!, prWordBox, WGHT, ROND));

  // ---------- work ----------
  const wImgs: HTMLImageElement[] = [];
  const wNames: Word[] = [];
  const wViews: HTMLElement[] = [];
  const wHover = wCards.map(() => ({ on: false, k: 0, x: 0, y: 0 }));
  wCards.forEach((card, i) => {
    const img = document.createElement('img');
    img.className = 'img'; img.alt = ''; img.decoding = 'async'; img.draggable = false;
    img.src = pic(card.dataset.pic!);
    $('.w-pic', card).appendChild(img);
    wImgs.push(img);
    const view = document.createElement('span');
    view.className = 'w-view'; view.textContent = 'View';
    $('.w-pic', card).appendChild(view);
    wViews.push(view);
    const nm = $('.w-name', card);
    wNames.push(new Word(nm.dataset.word!, nm, WGHT, ROND));
    if (!phone) {
      card.addEventListener('pointerenter', () => { wHover[i].on = true; });
      card.addEventListener('pointerleave', () => { wHover[i].on = false; });
      card.addEventListener('pointermove', (e) => {
        const r = (card.firstElementChild as HTMLElement).getBoundingClientRect();
        wHover[i].x = e.clientX - r.left; wHover[i].y = e.clientY - r.top;
        wViews[i].style.left = `${wHover[i].x}px`; wViews[i].style.top = `${wHover[i].y}px`;
      });
    }
  });

  // ---------- process ----------
  const kWords = cards.map((c) => { const el = $('.k-w', c); return { el, w: new Word(el.dataset.word!, el, WGHT, ROND) }; });
  const kHover = cards.map(() => ({ on: false, k: 0 }));
  if (!phone) cards.forEach((c, i) => {
    c.addEventListener('pointerenter', () => { kHover[i].on = true; });
    c.addEventListener('pointerleave', () => { kHover[i].on = false; });
  });

  // ---------- contact ----------
  if (phone) {
    // phones: each line breaks in two, so the words keep a size worth reading
    for (const line of [...cLines]) {
      const words = [...line.children];
      if (words.length < 3) continue;
      const twin = line.cloneNode(false) as HTMLElement;
      words.slice(Math.ceil(words.length / 2)).forEach((w) => twin.appendChild(w));
      line.after(twin);
    }
    cLines.splice(0, cLines.length, ...$$('.c-line'));
  }
  const cWords = cLines.map((line) => [...line.children].map((sp) => {
    const t = sp.textContent ?? '';
    sp.textContent = '';
    return { w: new Word(t, line, WGHT, ROND), share: 1, x: 1, v: 0 };
  }));
  // every word on a line shares one baseline: the line's tallest ascent and deepest descent
  const lineMetrics = () => { for (const line of cWords) { const a = Math.max(...line.map((c) => c.w.asc)), d = Math.max(...line.map((c) => c.w.desc)); for (const c of line) { c.w.asc = a; c.w.desc = d; } } };
  const cPointer = { x: -1, line: -1 };
  if (!phone) {
    $('.c-lines').addEventListener('pointermove', (e) => {
      const r = $('.c-lines').getBoundingClientRect();
      cPointer.x = (e.clientX - r.left) / r.width;
      cPointer.line = Math.floor(((e.clientY - r.top) / r.height) * cLines.length);
    });
    $('.c-lines').addEventListener('pointerleave', () => { cPointer.x = -1; cPointer.line = -1; });
  }

  // ---------- scroll ----------
  const lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 });
  (window as any).__lenis = lenis;

  // ---------- layout ----------
  let vw = innerWidth, vh = innerHeight;
  const top = { hero: 0, practice: 0, work: 0, proc: 0, contact: 0, workH: 0, procH: 0, practiceH: 0, cols: 0 };
  const W = { cardH: 0, S: 0, nameH: 0, metaH: 0, colW: 0, gap: 16 };
  const K = { x: 0, y: 0, w: 0, h: 0, gap: 12, openW: 0, eqW: 0 };
  let endMode = false;
  const OPEN = 3.4, SHUT = 0.62;   // panel weights: the open step, the others
  const docTop = (el: HTMLElement) => { let y = 0, e: HTMLElement | null = el; while (e) { y += e.offsetTop; e = e.offsetParent as HTMLElement | null; } return y; };

  function layout() {
    // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
    vw = innerWidth; vh = heroStage.clientHeight;
    grid.layout();
    stack.setSize(vw, vh);
    for (const w of prWords) w.measure();

    // work: card height, spacing and the columns' total height
    W.gap = phone ? 0 : Math.round(clamp(vw * 0.014, 12, 22));
    W.cardH = phone ? Math.round(vh * 0.62) : Math.round(clamp(vh * 0.72, 420, 760));
    W.S = phone ? W.cardH + 56 : Math.round(W.cardH * 0.6);
    W.nameH = Math.round(W.cardH * (phone ? 0.12 : 0.13));
    W.metaH = W.nameH + 34;
    W.colW = wCols.clientWidth;
    const n = wCards.length;
    wCols.style.height = `${(phone ? n - 1 : n - 1) * W.S + W.cardH}px`;
    wImgs.forEach((img) => {
      const iw = img.naturalWidth || 1500, ih = img.naturalHeight || 1000;
      img.style.width = `${iw / 2}px`; img.style.height = `${ih / 2}px`; img.style.transformOrigin = '0 0';
    });
    for (const w of wNames) w.measure();

    // process: one lane of step panels under the title (a column of rows on phones)
    if (phone) { K.x = 14; K.y = Math.round(vh * 0.27); K.w = vw - 28; K.h = vh - K.y - 16; K.gap = 8; }
    else { K.x = 22; K.y = Math.round(vh * 0.42); K.w = vw - 44; K.h = vh - K.y - 22; K.gap = 12; }
    // the text of an open panel is set once at the open width, so it never rewraps while panels trade room
    const open = phone ? K.w : (K.w - 3 * K.gap) * (OPEN / (OPEN + 3 * SHUT));
    K.openW = open;
    K.eqW = (K.w - 3 * K.gap) / 4;
    endMode = false; document.querySelector('.lane')?.classList.remove('even');
    cards.forEach((c) => {
      c.style.height = phone ? '' : `${K.h}px`;
      if (!phone) c.style.width = '';
      ($('p', c) as HTMLElement).style.width = `${Math.round(Math.min(open - (phone ? 26 : 44), phone ? 999 : 560))}px`;
    });
    kWords.forEach(({ w }) => w.measure());

    for (const line of cWords) for (const c of line) c.w.measure();
    lineMetrics();

    top.hero = docTop(hero); top.practice = docTop(practice); top.work = docTop(work); top.proc = docTop(proc); top.contact = docTop(contact);
    top.practiceH = practice.offsetHeight; top.workH = work.offsetHeight; top.procH = proc.offsetHeight;
    top.cols = docTop(wCols);
    dirty = true;
  }

  // ---------- faces for the slabs ----------
  function canvasFace() { const c = document.createElement('canvas'); c.width = 1500; c.height = 1000; return c; }
  function pictureFace(img: HTMLImageElement, label: string) {
    const c = canvasFace(), x = c.getContext('2d')!;
    const s = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    x.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
    x.font = `700 44px Flex`;
    const tw = x.measureText(label).width;
    x.fillStyle = B.white;
    x.beginPath(); x.roundRect(64, c.height - 64 - 76, tw + 64, 76, 38); x.fill();
    x.fillStyle = B.ink; x.textBaseline = 'middle';
    x.fillText(label, 96, c.height - 64 - 38 + 2);
    return c;
  }
  function plainFace(col: string) { const c = canvasFace(), x = c.getContext('2d')!; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c; }
  function coverFace(name: string, words: string[]) {
    // a small poster of the page's own grid: four cells, one word each, the studio's name beneath
    const c = canvasFace(), x = c.getContext('2d')!;
    x.fillStyle = B.royal; x.fillRect(0, 0, c.width, c.height);
    const m = 70, g = 22, cw = [0.58, 0.42], rh = [0.55, 0.45];
    const fills = [B.powder, B.orange, B.white, B.ink], inks = [B.royal, B.ink, B.royal, B.white];
    const aw = c.width - 2 * m - g, ah = c.height - 2 * m - g - 120;
    let k = 0;
    for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) {
      const cx = m + (q ? aw * cw[0] + g : 0), cy = m + (r ? ah * rh[0] + g : 0);
      const w = aw * cw[q], h = ah * rh[r];
      x.fillStyle = fills[k]; x.beginPath(); x.roundRect(cx, cy, w, h, 36); x.fill();
      x.fillStyle = inks[k];
      let fs = 120; x.font = `850 ${fs}px Flex`;
      const word = words[k] ?? '';
      const tw = x.measureText(word).width;
      fs = Math.min(fs, (fs * (w - 64)) / tw); x.font = `850 ${fs}px Flex`;
      x.textBaseline = 'alphabetic'; x.fillText(word, cx + 32, cy + h - 34);
      k++;
    }
    x.fillStyle = B.white; x.font = `850 92px Flex`; x.textBaseline = 'alphabetic';
    x.fillText(name.toUpperCase(), m, c.height - m + 6);
    return c;
  }

  // ---------- pointer ----------
  const pointer = { x: -1, y: -1, on: false };
  if (!phone) {
    addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = true; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { pointer.on = false; });
    addEventListener('blur', () => { pointer.on = false; });
  }

  // practice index: jump to a discipline
  const S0 = 0.12, SD = 0.86;   // practice timeline: discipline k starts at S0 + k*SD screens
  prIndex.forEach((li, k) => $('button', li).addEventListener('click', () => lenis.scrollTo(top.practice + (S0 + k * SD + 0.45) * vh, { duration: 1.6 })));
  for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href')!.slice(1);
      e.preventDefault();
      const to = id === 'top' ? 0 : id === 'practice' ? top.practice : id === 'work' ? top.work + vh * 0.0 : id === 'process' ? top.proc : top.contact;
      if (id === 'work' && a.closest('.w-card')) return;
      lenis.scrollTo(to, { duration: 2 });
    });
  }

  // ---------- state ----------
  let dirty = true;
  let last = performance.now();
  let prActive = -2;
  let waveT0 = -1;
  let navOn = '';

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(document.body);
  addEventListener('resize', () => requestAnimationFrame(layout));
  layout();
  stack.update([0, 0, 0, 0, 0, 0], null, 0.016, 0);
  stack.warm();
  stack.render();

  // arrival
  if (!still) grid.arrive();
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('boot')));
  // once the arrival is over, decode the work pictures so their first appearance costs nothing
  setTimeout(() => { for (const i of wImgs) i.decode().catch(() => {}); }, 1800);

  function sheet(sec: HTMLElement, secTop: number, y: number) {
    // the section arrives as an inset card and stretches to full bleed as its top reaches the top of the screen
    const t = clamp(1 - (secTop - y) / vh);
    const e = Math.pow(t, 1.5);
    const si = (1 - e) * (phone ? 8 : 16), sr = (1 - e) * (phone ? 28 : Math.min(72, vw * 0.05));
    if (t >= 1) { if (sec.style.clipPath) sec.style.clipPath = ''; return; }
    sec.style.clipPath = `inset(0 ${si.toFixed(1)}px 0 ${si.toFixed(1)}px round ${sr.toFixed(1)}px ${sr.toFixed(1)}px 0 0)`;
  }

  // a pinned stage recedes (lifts a little, scales down) while the next section's card rises over it
  function recede(stage: HTMLElement, cover: number) {
    const c = io(clamp(cover));
    stage.style.transform = c > 0 ? `translate3d(0, ${(-c * vh * 0.1).toFixed(1)}px, 0) scale(${(1 - c * 0.06).toFixed(4)})` : '';
  }
  const prStage = $('.stage', practice), pStage = $('.stage', proc);
  let lastY = 0, navHidden = false;

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    lenis.raf(now);
    const y = lenis.animatedScroll;

    // ---- seams ----
    sheet(practice, top.practice, y);
    sheet(work, top.work, y);
    sheet(proc, top.proc, y);
    sheet(contact, top.contact, y);

    // ---- nav colour: whatever section sits under it ----
    const probe = y + 32;
    const on = probe >= top.contact ? 'orange' : probe >= top.proc ? 'light' : probe >= top.work ? 'dark' : 'light';
    if (on !== navOn) { navOn = on; nav.dataset.on = on; }
    // the nav steps aside while reading down, returns on the way up
    const hide = y > vh * 0.6 && y > lastY + 0.5 ? true : y < lastY - 2 || y < vh * 0.6 ? false : navHidden;
    if (hide !== navHidden) { navHidden = hide; nav.classList.toggle('away', hide); }
    lastY = y;

    // ---- hero ----
    const heroVis = y < top.practice + 2;
    if (heroVis) {
      const cover = clamp((y - (top.practice - vh)) / vh);
      grid.fade = 1 - cover;
      const r = grid.root.getBoundingClientRect();
      grid.pointer.on = pointer.on && pointer.y < vh * (1 - cover);
      grid.pointer.x = (pointer.x - r.left) / r.width; grid.pointer.y = (pointer.y - r.top) / r.height;
      grid.frame(dt);
      recede(heroStage, cover);
    }

    // ---- practice ----
    const prVis = y > top.practice - vh && y < top.practice + top.practiceH;
    if (prVis) {
      const q = (y - top.practice) / vh;   // screens into the pinned stage
      const n = prItems.length;
      const s = (k: number) => S0 + k * SD;
      const out = [0];
      for (let k = 0; k < n; k++) {
        const up = seg(q, s(k), s(k) + 0.4);
        const back = k < n - 1 ? seg(q, s(k + 1) - 0.1, s(k + 1) + 0.18) : 0;
        out.push(up * (1 - back));
      }
      out.push(0);
      // intro riffle once the stage has arrived
      const entry = clamp((y - (top.practice - vh)) / vh);
      if (entry > 0.55 && waveT0 < 0) waveT0 = now;
      if (entry < 0.05) waveT0 = -1;
      const wave = waveT0 < 0 ? 0 : (now - waveT0) / 1400;
      recede(prStage, clamp((y - (top.work - vh)) / vh));
      stack.update(out, pointer.on ? { x: pointer.x, y: pointer.y } : null, dt, still ? 0 : wave);
      stack.render();

      // the word behind: the outgoing word squeezes to the left edge while the next stretches in from the right
      let cur = -1, t = 1;
      for (let k = 0; k < n; k++) if (q >= s(k) - 0.02) cur = k;
      if (cur >= 0) t = ss(seg(q, s(cur) - 0.02, s(cur) + 0.34));
      const bw = prWordBox.clientWidth, bh = prWordBox.clientHeight;
      prWords.forEach((w, k) => {
        let share = 0, align: 'left' | 'right' = 'left';
        if (k === cur) { share = t; align = 'right'; }
        else if (k === cur - 1) { share = 1 - t; align = 'left'; }
        if (share < 0.004) { if (w.el.style.visibility !== 'hidden') w.el.style.visibility = 'hidden'; return; }
        if (w.el.style.visibility) w.el.style.visibility = '';
        const g = share < 1 && share > 0 ? 14 * Math.min(share, 1 - share) * 2 : 0;
        const box: Box = align === 'left' ? { x: 0, y: 0, w: bw * share - g, h: bh } : { x: bw * (1 - share) + g, y: 0, w: bw * share - g, h: bh };
        w.fit(box, k === cur ? 'right' : 'left', 151, 25, 'bottom');
      });
      const active = cur;
      if (active !== prActive) {
        prActive = active;
        prItems.forEach((it, k) => it.classList.toggle('on', k === active));
        prIndex.forEach((li, k) => li.classList.toggle('on', k === active));
      }
    } else if (prActive !== -2 && y < top.practice - vh) { prActive = -2; }

    // ---- work: two columns that breathe; the centred project gets the room ----
    const wVis = y + vh > top.work && y < top.work + top.workH;
    if (wVis) {
      const n = wCards.length;
      const uc = clamp((y + vh / 2 - (top.cols + W.cardH / 2)) / W.S, 0, n - 1);
      const sw = phone ? 0 : Math.cos(Math.PI * uc);
      const inner = W.colW - W.gap;
      const lw = phone ? W.colW : inner * (0.5 + 0.17 * sw), rw = phone ? W.colW : inner - lw;
      wCards.forEach((card, i) => {
        const right = !phone && i % 2 === 1;
        const x = right ? lw + W.gap : 0, w = right ? rw : lw;
        const ty = i * W.S;
        card.style.transform = `translate3d(${x.toFixed(2)}px, ${ty}px, 0)`;
        card.style.width = `${w.toFixed(2)}px`;
        card.style.height = `${W.cardH}px`;
        const picH = W.cardH - W.metaH;
        const pic = card.firstElementChild as HTMLElement;
        pic.style.height = `${picH}px`;
        const meta = pic.nextElementSibling as HTMLElement;
        meta.style.height = `${W.metaH - 12}px`;
        // only cards near the screen do the per-frame work
        const sy = top.cols + ty - y;
        if (sy > vh + 40 || sy + W.cardH < -40) return;
        const img = wImgs[i];
        const iw = img.naturalWidth || 1500, ih = img.naturalHeight || 1000, a = iw / ih;
        const hv = wHover[i];
        hv.k += ((hv.on ? 1 : 0) - hv.k) * Math.min(1, dt * 5);
        const zoom = 1.1 + 0.06 * hv.k;
        const dw = Math.max(w, picH * a) * zoom, dh = dw / a;
        const par = ((sy + picH / 2 - vh / 2) / vh) * 0.08 * dh;
        // hover push-in about the cursor
        const fx = hv.on || hv.k > 0.01 ? clamp(hv.x / w) : 0.5, fy = hv.on || hv.k > 0.01 ? clamp(hv.y / picH) : 0.5;
        const ix = (w - dw) * lerp(0.5, fx, hv.k), iy = (picH - dh) * lerp(0.5, fy, hv.k) - par * (1 - hv.k * 0.5);
        img.style.transform = `translate3d(${ix.toFixed(2)}px, ${iy.toFixed(2)}px, 0) scale(${(dw / (iw / 2)).toFixed(4)})`;
        wNames[i].fit({ x: 0, y: 10, w: w, h: W.nameH - 10 }, 'left', 151, 25, 'top');
      });
    }

    // ---- process: the steps share one lane; the current step takes the room, then all settle equal ----
    const pVis = y + vh > top.proc && y < top.proc + top.procH;
    if (pVis) {
      const q = (y - top.proc) / vh;
      recede(pStage, clamp((y - (top.contact - vh)) / vh));
      const n = cards.length;
      const f = clamp((q - 0.05) / 0.5, 0, n - 1);          // which step is open (continuous)
      const even = io(seg(q, 1.75, 2.25));                    // the end: every step equal
      const weights = cards.map((_c, i) => {
        const near = ss(Math.max(0, 1 - Math.abs(f - i)));
        const hv = kHover[i];
        hv.k += ((hv.on ? 1 : 0) - hv.k) * Math.min(1, dt * 6);
        return lerp(SHUT + (OPEN - SHUT) * near, 1, even) + hv.k * 0.45;
      });
      const sum = weights.reduce((a, b) => a + b, 0);
      const len = (phone ? K.h : K.w) - K.gap * (n - 1);
      // at the end every step shows its line again, set once at the equal width
      const end = !phone && even > 0.55;
      if (end !== endMode) {
        endMode = end;
        $('.lane').classList.toggle('even', end);
        cards.forEach((c) => { (c.lastElementChild as HTMLElement).style.width = `${Math.round((end ? K.eqW : Math.min(K.openW, 604)) - 44)}px`; });
      }
      let at = 0;
      cards.forEach((c, i) => {
        const size = (len * weights[i]) / sum;
        const openK = clamp((size / (phone ? len * 0.62 : K.openW) - 0.82) / 0.14);
        if (phone) {
          c.style.transform = `translate3d(${K.x}px, ${(K.y + at).toFixed(2)}px, 0)`;
          c.style.width = `${K.w}px`; c.style.height = `${size.toFixed(2)}px`;
          kWords[i].w.fit({ x: 0, y: 0, w: K.w - 26, h: clamp(size - 44, 10, 70) }, 'left', 151, 25, 'top');
        } else {
          c.style.transform = `translate3d(${(K.x + at).toFixed(2)}px, ${K.y}px, 0)`;
          c.style.width = `${size.toFixed(2)}px`;
          kWords[i].w.fit({ x: 0, y: 0, w: size - 44, h: Math.min(K.h * 0.34, 190) }, 'left', 151, 25, 'top');
        }
        const pEl = c.lastElementChild as HTMLElement;
        const o = (endMode ? seg(even, 0.6, 1) : openK).toFixed(3);
        if (pEl.style.opacity !== o) { pEl.style.opacity = o; pEl.style.transform = `translate3d(0, ${((1 - +o) * 16).toFixed(1)}px, 0)`; }
        at += size + K.gap;
      });
    }

    // ---- contact: words share each line; the one under the cursor takes more of it ----
    const cVis = y + vh > top.contact;
    if (cVis) {
      cWords.forEach((line, li) => {
        const el = cLines[li];
        const lw = el.clientWidth, lh = el.clientHeight;
        const gap = Math.max(8, lh * 0.17);
        const nat = line.map((c) => c.w.widthAt(100));
        const natSum = nat.reduce((a, b) => a + b, 0);
        let acc = 0;
        const targets = line.map((_c, k) => {
          const cx = (acc + nat[k] / 2) / natSum; acc += nat[k];
          const g = cPointer.line === li ? Math.exp(-((cPointer.x - cx) ** 2) / (2 * 0.1 * 0.1)) : 0;
          return nat[k] * (1 + 1.3 * g);
        });
        line.forEach((c, k) => { c.v += ((targets[k] - c.x) * 90 - c.v * 13) * dt; c.x += c.v * dt; if (c.x < 1) c.x = 1; });
        const sum = line.reduce((a, c) => a + c.x, 0);
        let x = 0;
        const avail = lw - gap * (line.length - 1);
        line.forEach((c) => {
          const w = (avail * c.x) / sum;
          c.w.fit({ x, y: 0, w, h: lh }, 'left', 151, 25, 'bottom');
          x += w + gap;
        });
      });
    }

    dirty = false;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  void dirty;
}

boot();
