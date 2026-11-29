import '@fontsource-variable/familjen-grotesk';
import '@fontsource/zen-antique/400.css';
import './style.css';
import gsap from 'gsap';
import * as THREE from 'three';
import { Stage, type Projected } from './webgl/Stage';
import { Sound } from './ui/Sound';

const $ = <T extends Element>(s: string) => document.querySelector(s) as T;
const loader = $<HTMLElement>('.loader');
const disc = $<HTMLElement>('.disc');
const NS = 'http://www.w3.org/2000/svg';

async function main() {
  const canvas = $<HTMLCanvasElement>('#stage');
  const stage = new Stage(canvas);
  const sound = new Sound();

  gsap.set('.bar > *, .lede, .kanji, .hint, .notes li', { autoAlpha: 0 });
  gsap.set('.ln > span', { yPercent: 115 });

  await Promise.all([
    stage.load(`${import.meta.env.BASE_URL}models/ronin.glb`, (p) => disc.style.setProperty('--p', `${Math.round(p * 100)}%`)),
    document.fonts.ready,
  ]);

  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  stage.anchors = [
    { name: 'crest', point: V(0.57, 0.72, 0.36), normal: V(0.55, 0.1, 1).normalize() },
    { name: 'mask', point: V(-0.16, 0.0, 0.5), normal: V(0.35, 0, 1).normalize() },
    { name: 'guard', point: V(0.5, -0.12, -0.2), normal: V(1, 0, -0.75).normalize() },
  ];
  leaders(stage);
  input(stage, canvas, sound);
  // handle for tuning from the console
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).stage = stage;

  const discPx = disc.getBoundingClientRect().width;
  disc.style.setProperty('--p', '100%');
  gsap.set(disc, { y: stage.sunDrop * innerHeight });
  stage.rise(discPx);
  document.body.classList.remove('is-loading');
  const tl = gsap.timeline();
  tl.to(loader, { autoAlpha: 0, duration: 0.45, ease: 'none' }, 0)
    .to('.ln > span', { yPercent: 0, duration: 1.5, ease: 'expo.out', stagger: 0.11 }, 1.0)
    .to('.bar > *, .lede, .kanji, .hint', { autoAlpha: 1, duration: 1.1, stagger: 0.09 }, 1.5)
    .to('.notes li', { autoAlpha: 1, duration: 0.9, stagger: 0.16 }, 2.4);
  if (stage.reduced) tl.progress(1);
  document.addEventListener('visibilitychange', () => stage.pause(document.hidden));
}

/** Hairlines that tie each note to its place on the turning sculpture. */
function leaders(stage: Stage) {
  const svg = $<SVGSVGElement>('#leaders');
  const items = stage.anchors.map((a) => {
    const el = $<HTMLElement>(`[data-anchor="${a.name}"]`);
    const path = document.createElementNS(NS, 'path');
    const dot = document.createElementNS(NS, 'rect');
    svg.append(path, dot);
    return { el, path, dot, k: 0, bx: 0, by: 0 };
  });
  const measure = () => items.forEach((it) => {
    const r = it.el.getBoundingClientRect();
    const left = r.left < innerWidth / 2;
    it.bx = left ? r.right + 10 : r.left - 10;
    it.by = r.top + 9;
  });
  measure();
  addEventListener('resize', measure);
  document.fonts.ready.then(measure);
  stage.onFrame = (ps: Projected[]) => {
    ps.forEach((p, i) => {
      const it = items[i];
      it.k += ((p.visible > 0.5 ? 1 : 0) - it.k) * 0.07;
      const show = Number(getComputedStyle(it.el).opacity) * it.k;
      const o = show < 0.02 ? '0' : '1';
      it.path.style.opacity = o; it.dot.style.opacity = o;
      if (o === '0') return;
      // elbow out from the note, then run to the sculpture; drawn and withdrawn by length
      const dx = p.x - it.bx, dy = p.y - it.by;
      const ex = it.bx + Math.sign(dx) * Math.max(0, Math.abs(dx) - Math.abs(dy));
      const l1 = Math.abs(ex - it.bx), l2 = Math.hypot(p.x - ex, dy), len = l1 + l2;
      it.path.setAttribute('d', `M${it.bx.toFixed(1)} ${it.by.toFixed(1)}L${ex.toFixed(1)} ${it.by.toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
      it.path.setAttribute('stroke-dasharray', `${(len * show).toFixed(1)} ${(len + 10).toFixed(1)}`);
      const s = show > 0.94 ? 5 : 0;
      it.dot.setAttribute('x', (p.x - s / 2).toFixed(1)); it.dot.setAttribute('y', (p.y - s / 2).toFixed(1));
      it.dot.setAttribute('width', `${s}`); it.dot.setAttribute('height', `${s}`);
    });
  };
}

function input(stage: Stage, canvas: HTMLCanvasElement, sound: Sound) {
  const svg = $<SVGSVGElement>('#leaders');
  const stroke = document.createElementNS(NS, 'path');
  stroke.setAttribute('class', 'stroke');
  svg.append(stroke);

  let down: { x: number; y: number; id: number } | null = null;
  const path: { x: number; y: number; t: number }[] = [];
  addEventListener('pointermove', (e) => {
    stage.pointer(e.clientX, e.clientY);
    path.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (path.length > 24) path.shift();
    if (down && e.pointerType !== 'touch') {
      stroke.setAttribute('d', `M${down.x} ${down.y}L${e.clientX} ${e.clientY}`);
    }
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    stage.pointer(e.clientX, e.clientY);
    down = { x: e.clientX, y: e.clientY, id: e.pointerId };
    path.length = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  const up = (e: PointerEvent) => {
    if (!down) return;
    const s = down;
    down = null;
    stroke.setAttribute('d', '');
    if (e.type !== 'pointercancel') {
      let { x, y } = s;
      let ok = Math.hypot(e.clientX - x, e.clientY - y) > 70;
      if (e.pointerType === 'touch') {
        // a slow touch only scatters; a flick cuts
        const recent = path.filter((p) => e.timeStamp - p.t < 130);
        const p0 = recent[0];
        ok = !!p0 && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 60;
      }
      if (ok) { stage.cut(x, y, e.clientX, e.clientY); sound.cut((e.clientX / innerWidth) * 1.4 - 0.7); }
    }
    if (e.pointerType === 'touch') stage.leave();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  document.documentElement.addEventListener('pointerleave', () => stage.leave());
  addEventListener('wheel', (e) => { e.preventDefault(); stage.wheel(Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX); }, { passive: false });
  addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') stage.wheel(-260);
    if (e.key === 'ArrowRight') stage.wheel(260);
  });

  const btn = $<HTMLButtonElement>('.sound');
  btn.addEventListener('click', async () => {
    try {
      const on = await sound.toggle();
      btn.setAttribute('aria-pressed', String(on));
      $<HTMLElement>('.sound span').textContent = on ? 'Sound on' : 'Sound off';
    } catch { $<HTMLElement>('.sound span').textContent = 'Sound unavailable'; }
  });
}

main().catch((err) => {
  console.error(err);
  loader.innerHTML = '<p>The sculpture could not be drawn here. Try a recent desktop browser with graphics acceleration turned on.</p>';
});
