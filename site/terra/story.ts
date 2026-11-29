// What the page says, and when. One paused timeline whose clock is the scroll, in screens.
import gsap from 'gsap';
import { DAY } from './stage';

export const STOPS: Record<string, number> = { arrival: 0, rooms: 2.95, passage: 6.15, table: 8.75, night: DAY.end };
/** Hour of the day at each point of the scroll, in minutes. */
const CLOCK: [number, number][] = [[0, 372], [DAY.a1, 585], [DAY.b0, 640], [6.1, 755], [DAY.c1, 1094], [DAY.d0, 1120], [DAY.d1, 1290], [DAY.end, 1305]];
export function hourAt(p: number) {
  let i = 0; while (i < CLOCK.length - 2 && p > CLOCK[i + 1][0]) i++;
  const [a, x] = CLOCK[i], [b, y] = CLOCK[i + 1], t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return x + (y - x) * t;
}

/** Split [data-lines] into masked lines at its <br>s. */
export function splitLines() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-lines]')) el.innerHTML = el.innerHTML.split(/<br\s*\/?>/).map((l) => `<span class="ln"><span>${l.trim()}</span></span>`).join('');
}

export function story(tall: boolean) {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  const show = (s: string, a: number, b: number) => { tl.set(s, { visibility: 'visible' }, a); tl.set(s, { visibility: 'hidden' }, b); };
  const vh = (n: number) => () => innerHeight * n / 100;

  // Arrival leaves
  tl.set('.hero', { visibility: 'visible' }, 0); tl.set('.hero', { visibility: 'hidden' }, 0.95);
  tl.fromTo('.hero .say', { y: 0, clipPath: 'inset(0 0 0% 0)' }, { y: vh(-9), clipPath: 'inset(100% 0 0% 0)', duration: 0.5, ease: 'power1.in' }, 0.06);
  tl.fromTo('.hero .aside', { y: 0, clipPath: 'inset(0 0 0% 0)' }, { y: vh(-9), clipPath: 'inset(100% 0 0% 0)', duration: 0.5, ease: 'power1.in' }, 0.12);
  tl.fromTo('.facts li', { y: 0, opacity: 1 }, { y: vh(12), opacity: 0, duration: 0.4, stagger: 0.06, ease: 'power1.in' }, 0.02);

  // Rooms
  show('.rooms', 1.15, 4.5);
  tl.fromTo('.rooms .copy', { y: vh(62) }, { y: 0, duration: 1.35, ease: 'power2.out' }, 1.15);
  tl.fromTo('.rooms .ln > span', { yPercent: 112 }, { yPercent: 0, duration: 0.55, stagger: 0.13, ease: 'power3.out' }, 1.25);
  tl.fromTo('.rooms .copy > p, .rooms .go', { y: vh(16), opacity: 0 }, { y: 0, opacity: 1, duration: 0.75, stagger: 0.16, ease: 'power3.out' }, 1.65);
  tl.fromTo('.card', { y: vh(78) }, { y: 0, duration: 1.05, stagger: 0.17, ease: 'power3.out' }, 1.34);
  tl.fromTo('.card img', { yPercent: -6 }, { yPercent: 6, duration: 2.8, stagger: 0.1 }, 1.4);
  tl.to('.rooms .copy', { y: vh(-4), duration: 0.85 }, 2.5);
  tl.to('.rooms .copy', { y: vh(-70), duration: 0.95, ease: 'power2.in' }, 3.35);
  tl.to('.rooms .copy', { opacity: 0, duration: 0.45 }, 3.8);
  tl.to('.cards', { y: vh(-4), duration: 0.75 }, 2.7);
  tl.to('.card', { y: vh(-112), duration: 0.95, stagger: 0.12, ease: 'power2.in' }, 3.45);

  tl.fromTo('.rooms', { '--shade': 0 }, { '--shade': 1, duration: 0.8 }, 1.6);
  tl.to('.rooms', { '--shade': 0, duration: 0.6 }, 3.55);

  // Passage
  show('.passage', 5.75, 7.4);
  tl.fromTo('.passage p', { y: vh(14), opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out' }, 5.78);
  tl.to('.passage p', { y: vh(-12), opacity: 0, duration: 0.35, ease: 'power2.in' }, 6.5);

  tl.fromTo('.passage', { '--shade': 0 }, { '--shade': 1, duration: 0.4 }, 5.75);
  tl.to('.passage', { '--shade': 0, duration: 0.4 }, 6.5);

  // Table
  show('.table', 7.75, 10.1);
  tl.fromTo('.table .ln > span', { yPercent: 112 }, { yPercent: 0, duration: 0.6, stagger: 0.14, ease: 'power3.out' }, 7.8);
  tl.fromTo('.table .copy > p', { y: vh(9), opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out' }, 8.05);
  tl.fromTo('.table figure', { y: vh(80) }, { y: 0, duration: 1.0, ease: 'power3.out' }, 7.8);
  tl.fromTo('.table img', { yPercent: -6 }, { yPercent: 6, duration: 2.2 }, 7.8);
  tl.to('.table .copy', { y: vh(-46), duration: 0.8, ease: 'power2.in' }, 9.0);
  tl.to('.table .copy', { opacity: 0, duration: 0.35 }, 9.3);
  tl.to('.table figure', { y: vh(-115), duration: 1.0, ease: 'power2.in' }, 9.0);

  // Night
  tl.set('.night', { visibility: 'visible' }, 10.55);
  tl.fromTo('.night .ln > span', { yPercent: 112 }, { yPercent: 0, duration: 0.6, stagger: 0.16, ease: 'power3.out' }, 10.6);
  tl.fromTo('.night .end > *', { y: vh(10), opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.16, ease: 'power3.out' }, 10.8);
  tl.fromTo('.night', { '--shade': 0 }, { '--shade': 1, duration: 0.6 }, 10.5);
  tl.fromTo('#veil', { opacity: 1 }, { opacity: tall ? 0.12 : 0.35, duration: 1 }, 10.4);
  tl.set({}, {}, DAY.end + 0.2);
  return tl;
}
