import { blend, pose, type Pose } from './fish';
import { $, clamp, lite, ss } from './util';

type Key = { y: number; p: Pose | (() => Pose) };
const top = (el: Element) => el.getBoundingClientRect().top + scrollY;

/** The height of the drawing behind the page: a phone's screen with its address bar hidden. */
export const high = () => $('#ground').clientHeight;

/** Its two places beside the projects: right and left. */
export const PERCH = [pose({ x: .865, y: .80, z: -1.5, size: .38, yaw: .5, face: -1 }), pose({ x: .135, y: .22, z: -1.5, size: .38, yaw: .5, face: 1 })];

/** The swim through the page: where the fish is asked to be at each scroll position. */
export class Path {
  private keys: Key[] = [];
  measure() {
    const V = high(), small = innerWidth < 861, k: Key[] = [];
    const add = (y: number, p: Partial<Pose> | (() => Pose)) => k.push({ y, p: typeof p === 'function' ? p : pose(p) });
    const about = top($('#about')), bento = top($('#about .bento')), ap = top($('#approach')), W = top($('#work')), ix = top($('#index')), vow = top($('.vow')), sv = top($('#services')), ct = top($('#contact')), end = document.documentElement.scrollHeight - V;

    if (lite) {                                                   // the moments that matter, and off screen between them
      add(0, { x: .56, y: .47, size: 1.12, yaw: .42 }); add(V * .62, { x: 1.6, y: .34, size: .8, face: 1 }); add(V * .9, { x: 2.2, y: .3, size: .6 });
      const t = $('.tank'), m = top(t) + t.offsetHeight / 2 - V / 2;
      const inT = () => { const r = t.getBoundingClientRect(), H = high(); return pose({ x: (r.left + r.width * .54) / innerWidth, y: (r.top + r.height * .57) / H, size: Math.min((r.width * .74) / H, (r.height * .78) / H, .56) / Path.scale(), yaw: .45 }); };
      add(vow - V * 1.3, { x: .9, y: -2.4, size: .8 }); add(vow - V * .75, { x: .7, y: -1, size: 1.3, pitch: -.7 }); add(vow + V * .3, { x: .54, y: .48, size: 1.5, pitch: -.2, yaw: .42 }); add(vow + V * 1.1, { x: .48, y: .52, size: 1.5, pitch: -.25, yaw: .5 }); add(vow + V * 1.8, { x: .2, y: 1.4, size: 1.3, pitch: -.8 });
      add(m - V * .75, { x: 1.5, y: .6, size: .6 }); add(m - V * .32, inT); add(m + V * .32, inT); add(m + V * .7, { x: 1.5, y: .3, size: .6, face: 1 });
      add(end - V * .75, { x: 1.5, y: .7, size: .8 }); add(end, { x: .56, y: .5, size: 1.08, yaw: .36, flare: 1.05 });
      this.keys = k.sort((a, b) => a.y - b.y); return;
    }
    if (small) add(0, { x: .56, y: .47, size: 1.12, yaw: .42 }); else add(0, { x: .575, y: .455, size: .86, yaw: .34 });
    add(V * .5, { x: .55, y: small ? .40 : .44, size: .72, yaw: .55, pitch: .12 });
    add(about - V * .25, { x: .88, y: .74, size: .40, yaw: .6, face: 1 });
    // from the statement to the end of "Careful craft" it keeps to the right of the page: one slow drift, no crossings
    add(about - V * .06, { x: small ? 1.3 : .91, y: .30, size: .34, yaw: .5, face: -1 });
    add(about + V * .06, { x: small ? 1.3 : .93, y: .25, size: .34, yaw: .5, face: -1 });
    add(bento - V * .22, { x: 1.18, y: .16, size: .36, yaw: .4, face: -1 });
    add(ap - V * .46, { x: 1.18, y: .30, size: .42, yaw: .4, face: -1 });
    if (small) { add(W - V * .9, { x: 1.4, y: .4, size: .4 }); }
    else {
      add(ap + V * .06, { x: .865, y: .42, size: .44, yaw: .5, face: -1 });
      add(ap + V * .58, { x: .865, y: .45, size: .44, yaw: .5, face: -1 });
      add(ap + V * .90, { x: .845, y: .585, size: .40, yaw: .5, face: -1 });  // under the heading, which has moved over
      add(ap + V * 1.20, { x: .845, y: .585, size: .40, yaw: .5, face: -1 });
      add(ap + V * 1.50, { x: .868, y: .44, size: .42, yaw: .5, face: -1 });
      add(ap + V * 1.66, { x: .868, y: .42, size: .42, yaw: .5, face: -1 });
      add(ap + V * 2.06, { x: .635, y: .40, size: .42, yaw: .55, face: -1 });
      add(ap + V * 2.45, { x: .635, y: .41, size: .42, yaw: .55, face: -1 });
    }
    // among the projects it keeps its own time: see `perch` in main.ts
    add(W - V * .28, { x: .84, y: .40, z: -1.5, size: .42, yaw: .4, face: -1 });
    add(W, PERCH[0]); add(W + V * 5.5, PERCH[0]); add(W + V * 5.52, PERCH[1]); add(W + V * 6.04, PERCH[1]);
    add(ix - V * .30, { x: -.35, y: .16, z: -1.5, size: .42, yaw: .3, face: -1 });
    add(ix + V * .05, { x: -.5, y: -.6, size: .5, face: -1 }); add(ix + V * .3, { x: -.4, y: -1.6, size: .8 });
    add(vow - V * 1.0, { x: .62, y: -.95, size: 1.3, pitch: -.9, yaw: .3, face: -1 });
    add(vow - V * .12, { x: .60, y: .02, size: 1.5, pitch: -.85, yaw: .45, flare: .7 });
    add(vow + V * .55, { x: .52, y: .50, size: 1.62, pitch: -.22, yaw: .42, flare: 1.04 });
    add(vow + V * 1.05, { x: .46, y: .60, size: 1.62, pitch: -.35, yaw: .5, flare: 1.04 });
    add(vow + V * 1.80, { x: .26, y: 1.50, size: 1.5, pitch: -.7, yaw: .4, flare: .6 });
    add(vow + V * 2.0, { x: .45, y: 2.1, size: 1.1, face: 1 }); add(sv - V * .42, { x: 1.7, y: 2.2, size: .6, face: -1 }); // round, out of sight
    add(sv - V * .30, { x: 1.4, y: .9, size: .5, face: -1 });
    const tank = $('.tank');
    const inTank = () => { const r = tank.getBoundingClientRect(), H = high(); return pose({ x: (r.left + r.width * .54) / innerWidth, y: (r.top + r.height * .57) / H, size: Math.min((r.width * .74) / H, (r.height * .78) / H, .56) / Path.scale(), yaw: .45, face: -1, flare: 1 }); };
    const mid = top(tank) + tank.offsetHeight / 2 - V / 2;
    add(mid - V * .30, inTank); add(mid + V * .30, inTank);
    const c2 = top($('.code')) + $('.code').offsetHeight - V * .25;
    add(Math.max(c2, mid + V * .5), { x: small ? 1.4 : .92, y: .9, size: .34, yaw: .5, face: -1 });
    add(ct + V * .05, { x: small ? .8 : .87, y: small ? .12 : .30, size: .34, yaw: .55, face: -1 });
    add(end - V * .52, { x: small ? .85 : .87, y: .34, size: .34, yaw: .5, face: -1 });
    add(end - V * .12, { x: .56, y: .56, size: small ? 1.0 : .78, yaw: .4, face: -1 });
    add(end, { x: small ? .56 : .53, y: small ? .5 : .565, size: small ? 1.08 : .80, yaw: .36, flare: 1.05, face: -1 });
    this.keys = k.sort((a, b) => a.y - b.y);
  }
  /** On narrow screens the fish is measured against the width instead. */
  static scale() { return clamp((innerWidth / high()) / 1.45, .36, 1); }
  at(y: number): Pose {
    const K = this.keys, get = (i: number) => { const p = K[i].p; return typeof p === 'function' ? p() : p; };
    let i = 0; while (i < K.length - 2 && K[i + 1].y <= y) i++;
    const o = blend(get(i), get(i + 1), ss(K[i].y, K[i + 1].y, y));
    return { ...o, size: o.size * Path.scale() };
  }
}
