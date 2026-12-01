import { blend, pose, type Fish, type Pose } from './fish';
import { clamp, damp, ss } from './util';

/**
 * The hero's one interaction: the fish follows your hand.
 * Move and it swims after you with its fins folded; stop and it comes up, turns to you and opens them;
 * come at it fast and it flees; leave it alone and it goes back to its place.
 */
export class Lead {
  /** 0 the composition, 1 following */
  on = 0; following = 0; used = 0;
  private x = 0; private y = 0; private t = 0; private moved = -99; private still = 0; private dir = -1; private speed = 0; private lx = 0; private ly = 0; private lt = 0;
  private fleeT = 0; private fx = 0; private fy = 0; private inside = false; private px = .5; private py = .5; private fan = .34;

  /** Pointer, in pixels. `ms` is the event's own time, so speed doesn't depend on the frame rate. */
  move(x: number, y: number, ms: number) {
    const dt = Math.max((ms - this.lt) / 1000, .004);
    if (dt < .25) this.speed = this.speed * .45 + (Math.hypot(x - this.lx, y - this.ly) / dt) * .55; else this.speed = 0;
    this.lt = ms; this.lx = x; this.ly = y; this.x = x; this.y = y; this.inside = true;
    if (this.speed > 12) { this.moved = this.t; this.still = 0; }
  }
  leave() { this.inside = false; }

  /** Returns where to swim. `home` is the hero's own pose, `live` whether the hero is the place we are in. */
  pose(dt: number, fish: Fish, home: Pose, live: boolean, asp: number, vw: number, vh: number): { p: Pose; stiff: number; hold: boolean } {
    this.t += dt; this.still += dt; this.speed *= Math.exp(-dt * 7);
    const idle = this.t - this.moved;
    const want = live && this.inside && idle < 7 ? 1 : 0;
    this.following = want; this.on = damp(this.on, want, want ? 4.5 : 1.6, dt);
    if (want) this.used += dt;
    if (this.on < .004) return { p: home, stiff: 1, hold: false };

    const size = Math.min(home.size, .64), reach = size * .40;             // from its middle to just past its nose, in viewport heights
    const cx = .5 + fish.x / (10 * asp), cy = .5 - fish.y / 10;
    const mx = this.x / vw, my = this.y / vh, dx = (mx - cx) * asp, dy = my - cy, d = Math.hypot(dx, dy) || 1e-4;
    if (dx * this.dir < -size * .10) this.dir = Math.sign(dx);

    // a hand that rushes onto the body
    if (want && this.fleeT <= 0 && this.speed > 1500 && d < size * .26) {
      const l = d > .02 ? d : 1, ux = d > .02 ? -dx / l : this.dir, uy = d > .02 ? -dy / l : 0;
      this.fleeT = 1.15; this.fx = clamp(cx + (ux * .75) / asp, .16, .84); this.fy = clamp(cy + uy * .5 + (cy > .5 ? -.22 : .22), .22, .74);
      fish.startle(this.fx - cx, cy - this.fy); this.dir = Math.sign(this.fx - cx) || this.dir;
    }
    if (this.fleeT > 0) {
      this.fleeT -= dt; this.fan = .12; this.still = 0; this.px = this.fx; this.py = this.fy;
      return { p: blend(home, pose({ x: this.fx, y: this.fy, size, yaw: .2, face: this.dir, flare: .12 }), this.on), stiff: 2.1, hold: true };
    }

    // swim until the nose is at the hand, and no closer
    const gap = d - reach;
    if (gap > 0) { this.px = cx + ((dx / d) * gap) / asp; this.py = cy + (dy / d) * gap; } else { this.px = damp(this.px, cx, 6, dt); this.py = damp(this.py, cy, 6, dt); }
    const tx = clamp(this.px, (size * .36) / asp, 1 - (size * .36) / asp), ty = clamp(this.py, .20, .80);
    const there = ss(.14, .03, Math.hypot((tx - cx) * asp, ty - cy)) * ss(.10, .5, this.still);
    this.fan = damp(this.fan, there > .5 ? 1.1 : .2, there > .5 ? 5 : 7, dt);
    const aim = clamp(Math.atan2(-dy, Math.abs(dx) + .06), -.8, .8) * .75;
    const p = pose({ x: tx, y: ty, size, yaw: .16 + .46 * there, pitch: aim, flare: this.fan, face: this.dir });
    const o = blend(home, p, this.on); o.face = this.on > .25 ? this.dir : home.face;
    return { p: o, stiff: 1 + .5 * this.on, hold: this.on > .25 };
  }
}
