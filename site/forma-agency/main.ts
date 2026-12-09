import Lenis from 'lenis';
import { Book, type BookState } from './book';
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
const out4 = (t: number) => 1 - Math.pow(1 - t, 4);
const f2 = (n: number) => n.toFixed(2);

// ---------- the brand, read from the stylesheet so one place re-skins the book and the page alike ----------
const css = getComputedStyle(document.documentElement);
const v = (n: string) => css.getPropertyValue(n).trim();
const B: Brand = {
  ivory: v('--ivory'), paper: v('--paper'), pista: v('--pista'), pistaD: v('--pista-d'), orange: v('--orange'), ink: v('--ink'),
  serif: v('--serif'), sans: v('--sans'), name: $('.logo').childNodes[0].textContent!.trim(),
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
const wins = $$('.win').map((el) => ({ el, clip: $('.clip', el), img: $<HTMLImageElement>('.pic', el), depth: +(el.dataset.depth ?? 1), l: 0, t: 0 }));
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

// ---------- timeline (in screen heights) ----------
const A0 = 0.28, A1 = 1.1;                  // the book rises while the hero leaves
const FL = [1.35, 2.5, 3.65], FD = 0.78;   // three turns
const END = 4.95;
const W0 = 0.12, WS = 0.85, WD = 0.62;      // prints 2..5 land
const WEND = W0 + 3 * WS + WD + 0.45;
const AEND = 1.75;

// ---------- layout ----------
let vw = innerWidth, vh = innerHeight;
let stageTop = 0, workTop = 0, apprTop = 0, contactTop = 0;
let mqW = 1, pageW = 500;
let picW = 1, picH = 1, picX = 0, picY = 0;
const iw = 2688, ih = 1520;
const rest = prints.map((_, k) => ({ x: [0, -2.6, 2.2, -1.4, 1.2][k], y: [0, 1.4, -1.2, 0.9, -0.6][k], r: [-2.4, 3.1, -1.6, 2.6, -0.7][k] }));
function layout() {
  vw = document.documentElement.clientWidth; vh = innerHeight;
  stage.style.height = `${(END + 2) * vh}px`;
  work.style.height = `${(WEND + 2) * vh}px`;
  appr.style.height = `${(AEND + 2) * vh}px`;
  const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
  stageTop = top(stage); workTop = top(work); apprTop = top(appr); contactTop = top(contact);
  // the page fits the tall spread between nav and the practice captions
  pageW = phone || vw < 760 ? Math.min(vw * 0.86, vh * 0.3 * 1.5) : Math.min(vw * 0.4, vh * 0.375 * 1.5);
  book.resize(vw, vh, Math.round(pageW));
  mqW = (mqTrack.firstElementChild as HTMLElement).offsetWidth;
  // one picture under all three windows, covering the screen with a little room for the cursor
  const narrow = phone || vw < 760;
  for (const w of wins) { w.l = w.el.offsetLeft - 14; w.t = w.el.offsetTop - 14; }
  if (narrow) {
    // the picture only shows through the windows, so on a tall screen it is sized to the main window
    // and aimed at the subject (about 66% across, 62% down) instead of covering the screen
    const m = wins[0].el;
    picH = m.offsetHeight / 0.6; picW = picH * iw / ih;
    picX = m.offsetLeft + m.offsetWidth / 2 - picW * 0.66;
    picY = m.offsetTop + m.offsetHeight / 2 - picH * 0.62;
  } else {
    const k = Math.max(vw / iw, vh / ih) * 1.05;
    picW = iw * k; picH = ih * k;
    picX = (vw - picW) / 2; picY = (vh - picH) / 2;
  }
  for (const w of wins) {
    w.img.style.width = `${picW}px`; w.img.style.height = `${picH}px`;
  }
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
let ready = false, t0 = 0, last = performance.now(), mqX = 0, lastY = 0, peel = 0, bookDrawn = false;
const hov = prints.map(() => 0);
const state: BookState = { x: 0, y: 0, scale: 1, rx: 0, ry: 0, rz: 0, flips: [0, 0, 0], peel: 0, shadow: 0 };

function frameLoop(now: number) {
  requestAnimationFrame(frameLoop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const y = lenis ? lenis.scroll : scrollY;
  const vel = y - lastY; lastY = y;
  const intro = ready ? out4(clamp((now - t0) / 1900)) : 0;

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
    // hero: the windows drift up at their own speeds; the picture behind them never moves
    const rh = Math.max(0, r);
    set(hero, `translate3d(0,${f2(-Math.min(rh, 1.4) * vh)}px,0)`);
    if (rh < 1.4) {
      const px = -lean.x * 22, py = -lean.y * 14;
      const s = lerp(1.1, 1, intro);
      for (const w of wins) {
        const ty = -(w.depth - 1) * rh * vh;
        set(w.el, `translate3d(${f2(lean.x * 7 * w.depth)}px,${f2(ty + lean.y * 5 * w.depth)}px,0)`);
        // undo everything the window and the hero moved, so the picture stays put on screen
        const bx = picX - w.l - lean.x * 7 * w.depth + px, by = picY - w.t + rh * vh * w.depth - lean.y * 5 * w.depth + py;
        const cx = vw / 2 - w.l, cy = vh / 2 - w.t + rh * vh * w.depth;
        set(w.img, `translate3d(${f2(cx + (bx - cx) * s)}px,${f2(cy + (by - cy) * s)}px,0) scale(${s.toFixed(4)})`);
      }
    }

    // the book rises, tilting up out of the page, and settles
    const ea = io(seg(r, A0, A1));
    const fl = FL.map((a) => io2(seg(r, a, a + FD)));
    state.flips = fl;
    const H = pageW / 1.5;
    const open = io(seg(r, FL[0] - 0.05, FL[0] + FD));
    state.x = 0;
    state.y = lerp(-vh * 0.95, 0, ea) + lerp(H / 2, 0, open) + (phone ? 0 : vh * 0.012);
    state.rx = lerp(-1.05, 0.06, ea) - lean.y * 0.1 * ea;
    state.ry = lerp(0.42, -0.1, ea) + lean.x * 0.16 * ea;
    state.rz = lerp(0.12, 0, ea);
    state.scale = lerp(0.86, 1, ea) * lerp(1, 0.96, seg(r, END - 0.2, END + 0.8));
    state.shadow = ea;
    // hover: the top page of the lower half lifts a little under the cursor
    const resting = fl.every((f) => f === 0 || f === 1) && r > A1 && r < END;
    let want = 0;
    if (resting && hasPointer && !phone) {
      const R = book.lowerRect();
      if (mx > R.l && mx < R.r && my > R.t + (R.b - R.t) * 0.35 && my < R.b + 10) want = 0.55;
    }
    peel += (want - peel) * (1 - Math.exp(-dt * 6));
    state.peel = peel;
    // nothing is drawn until the pages exist (a reload mid-page would otherwise show the shadow alone)
    if (book.leaves.length && (r > A0 - 0.1 || !bookDrawn)) { book.update(state); book.render(); bookDrawn = true; }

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
    document.fonts.load(`620 100px ${B.serif}`),
    document.fonts.load(`italic 500 100px ${B.serif}`),
    document.fonts.load(`600 30px ${B.sans}`),
    document.fonts.load(`450 30px ${B.sans}`),
  ]).catch(() => {});
  const P: Record<string, HTMLImageElement> = {};
  const names = ['hero', ...copy.pages.map((p) => p.pic)];
  await Promise.all(names.map((n) => load(n).then((im) => { P[n] = im; }).catch(() => {})));
  await fonts;
  // the hero can open as soon as its picture is decoded; the book is drawn right after
  ready = true; t0 = performance.now();
  document.body.classList.remove('boot');
  setTimeout(() => document.body.classList.add('live'), 1700);
  await new Promise((r) => setTimeout(r, 60));
  const TW = small ? 1024 : 1600, TH = Math.round(TW / 1.5);
  const pg = copy.pages;
  const leaves: Leaf[] = [
    { front: cover(B, copy.cover, TW, TH), back: photo(B, P[pg[0].pic], TW, TH), rigid: true },
    { front: text(B, pg[0], TW, TH), back: photo(B, P[pg[1].pic], TW, TH) },
    { front: text(B, pg[1], TW, TH), back: photo(B, P[pg[2].pic], TW, TH) },
    { front: text(B, pg[2], TW, TH), back: null },
  ];
  book.setLeaves(leaves, board(B, 256, 171));
  layout();
  // upload every texture now (first use mid-scroll costs 100 ms+) and compile the programs
  book.warm();
  bookDrawn = false;
  // pre-decode the pile so the first landing never waits on an image
  for (const img of $$<HTMLImageElement>('.print img, .inl img')) img.decode?.().catch(() => {});
}
start();
