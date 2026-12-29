// A small table: boxes that slide, spin, bump into each other and are pulled back to where they belong. Pixels and seconds, y down.
export interface Body {
  x: number; y: number; a: number; vx: number; vy: number; va: number;
  /** Width and height now; the width it is heading for. */
  w: number; h: number; ratio: number; tw: number; vw: number;
  /** Height above the table, and the lean of its face. */
  z: number; vz: number; lift: number; lx: number; ly: number; lvx: number; lvy: number; hx: number; hy: number;
  tx: number; ty: number; ta: number; k: number;
  /** 0: it slides freely after a throw. 1: held firmly by its place. */
  grip: number; free: number; wait: number;
  solid: boolean; held: boolean; gx: number; gy: number; rank: number;
}
export const body = (w: number, ratio: number): Body => ({ x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, w, h: w * ratio, ratio, tw: w, vw: 0, z: 0, vz: 0, lift: 0, lx: 0, ly: 0, lvx: 0, lvy: 0, hx: 0, hy: 0, tx: 0, ty: 0, ta: 0, k: 20, grip: 1, free: 0, wait: 0, solid: true, held: false, gx: 0, gy: 0, rank: 0 });
export const hand = { x: 0, y: 0 };
const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const near = (a: number, to: number) => to + Math.round((a - to) / TAU) * TAU;

export function hit(b: Body, x: number, y: number, eye: number, cx: number, cy: number, grow = 0) {
  const s = (eye - b.z) / eye, px = cx + (x - cx) * s - b.x, py = cy + (y - cy) * s - b.y, c = Math.cos(b.a), n = Math.sin(b.a);
  return Math.abs(px * c + py * n) < b.w / 2 + grow && Math.abs(-px * n + py * c) < b.h / 2 + grow;
}
export function grab(b: Body, x: number, y: number) {
  const c = Math.cos(b.a), n = Math.sin(b.a), dx = x - b.x, dy = y - b.y;
  b.held = true; b.gx = clamp((dx * c + dy * n) / b.w, -.5, .5); b.gy = clamp((-dx * n + dy * c) / b.h, -.5, .5); b.lift = 74; b.grip = 0;
}
export function letGo(b: Body, slide = .5) {
  b.held = false; b.lift = 0; b.grip = 0; b.free = slide;
  const v = Math.hypot(b.vx, b.vy), top = 3600; if (v > top) { b.vx *= top / v; b.vy *= top / v; } b.va = clamp(b.va, -9, 9);
}

export function step(all: Body[], dt: number, W: number, H: number, bump: boolean, knock?: (v: number, x: number, y: number) => void) {
  for (const b of all) {
    if (b.wait > 0) { b.wait -= dt; continue; }
    const m = (b.w * b.w + b.h * b.h) / 12;
    if (b.held) {
      const c = Math.cos(b.a), n = Math.sin(b.a), rx = b.gx * b.w * c - b.gy * b.h * n, ry = b.gx * b.w * n + b.gy * b.h * c;
      const fx = 380 * (hand.x - b.x - rx) - 32 * (b.vx - b.va * ry), fy = 380 * (hand.y - b.y - ry) - 32 * (b.vy + b.va * rx);
      b.vx += fx * dt; b.vy += fy * dt; b.va += ((rx * fy - ry * fx) / m) * dt; b.va *= Math.exp(-5 * dt); b.va -= (b.a - near(b.a, b.ta)) * 14 * dt;
    } else {
      if (b.free > 0) b.free -= dt; else if (b.grip < 1) b.grip = Math.min(1, b.grip + dt / .9);
      const g = b.grip * b.grip * (3 - 2 * b.grip), k = b.k * g, d = 2.1 + (1.9 * Math.sqrt(b.k) - 2.1) * g;
      b.vx += (k * (b.tx - b.x) - d * b.vx) * dt; b.vy += (k * (b.ty - b.y) - d * b.vy) * dt;
      b.va += (k * .9 * (near(b.a, b.ta) - b.a) - d * .95 * b.va) * dt;
      if (b.grip < .7 && bump) { // the edge of the table is soft
        const mx = b.w * .3, my = b.w * .3;
        if (b.x < mx && b.vx < 0) { b.x = mx; b.vx *= -.55; b.va += b.vy * .002; } if (b.x > W - mx && b.vx > 0) { b.x = W - mx; b.vx *= -.55; b.va -= b.vy * .002; }
        if (b.y < my && b.vy < 0) { b.y = my; b.vy *= -.55; b.va -= b.vx * .002; } if (b.y > H - my && b.vy > 0) { b.y = H - my; b.vy *= -.55; b.va += b.vx * .002; }
      }
    }
    b.vw += (b.k * 1.15 * (b.tw - b.w) - 2.1 * Math.sqrt(b.k) * b.vw) * dt; b.w += b.vw * dt; b.h = b.w * b.ratio;
    b.vz += (260 * (b.lift - b.z) - 24 * b.vz) * dt; b.z += b.vz * dt; if (b.z < 0) { b.z = 0; b.vz *= -.2; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
    // The face leans away from the way it travels, and toward a finger resting on it.
    const lx = clamp(b.vy * .00034, -.5, .5) + b.hx, ly = clamp(b.vx * .00034, -.5, .5) + b.hy;
    b.lvx += (150 * (lx - b.lx) - 17 * b.lvx) * dt; b.lvy += (150 * (ly - b.ly) - 17 * b.lvy) * dt; b.lx += b.lvx * dt; b.ly += b.lvy * dt;
  }
  if (!bump) return;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (!a.solid || !b.solid || a.wait > 0 || b.wait > 0 || a.z > 26 || b.z > 26) continue;
    if (Math.hypot(a.x - b.x, a.y - b.y) > (Math.hypot(a.w, a.h) + Math.hypot(b.w, b.h)) / 2) continue;
    const c = contact(a, b); if (!c) continue;
    const ma = a.w * a.h, mb = b.w * b.h, ia = 1 / ma, ib = 1 / mb, Ia = 12 / (ma * (a.w * a.w + a.h * a.h)), Ib = 12 / (mb * (b.w * b.w + b.h * b.h));
    const push = Math.min(c.d * .16, 5) / (ia + ib); a.x -= c.nx * push * ia; a.y -= c.ny * push * ia; b.x += c.nx * push * ib; b.y += c.ny * push * ib;
    const rax = c.x - a.x, ray = c.y - a.y, rbx = c.x - b.x, rby = c.y - b.y;
    const vx = b.vx - b.va * rby - a.vx + a.va * ray, vy = b.vy + b.va * rbx - a.vy - a.va * rax, vn = vx * c.nx + vy * c.ny; if (vn > 0) continue;
    const na = rax * c.ny - ray * c.nx, nb = rbx * c.ny - rby * c.nx, J = (-(vn < -60 ? 1.35 : 1) * vn) / (ia + ib + na * na * Ia + nb * nb * Ib);
    const tx = -c.ny, ty = c.nx, vt = vx * tx + vy * ty, F = clamp(-vt / (3 * (ia + ib)), -.25 * J, .25 * J), px = c.nx * J + tx * F, py = c.ny * J + ty * F;
    a.vx -= px * ia; a.vy -= py * ia; a.va -= (rax * py - ray * px) * Ia; b.vx += px * ib; b.vy += py * ib; b.va += (rbx * py - rby * px) * Ib;
    if (vn < -160) knock?.(-vn, c.x, c.y);
  }
}

const corners = (b: Body) => { const c = Math.cos(b.a), n = Math.sin(b.a), x = b.w / 2, y = b.h / 2; return [[-x, -y], [x, -y], [x, y], [-x, y]].map(([u, v]) => [b.x + u * c - v * n, b.y + u * n + v * c]); };
/** Separating axes; the contact is the middle of the corners that have sunk in. */
function contact(a: Body, b: Body) {
  const A = corners(a), B = corners(b); let d = 1e9, nx = 0, ny = 0;
  for (const [ang] of [[a.a], [a.a + Math.PI / 2], [b.a], [b.a + Math.PI / 2]]) {
    const x = Math.cos(ang), y = Math.sin(ang), pa = A.map((p) => p[0] * x + p[1] * y), pb = B.map((p) => p[0] * x + p[1] * y);
    const o1 = Math.max(...pa) - Math.min(...pb), o2 = Math.max(...pb) - Math.min(...pa); if (o1 <= 0 || o2 <= 0) return null;
    if (Math.min(o1, o2) < d) { d = Math.min(o1, o2); const s = o1 < o2 ? 1 : -1; nx = x * s; ny = y * s; }
  }
  const inside = (p: number[], q: Body) => { const c = Math.cos(q.a), n = Math.sin(q.a), x = p[0] - q.x, y = p[1] - q.y; return Math.abs(x * c + y * n) <= q.w / 2 + 1 && Math.abs(-x * n + y * c) <= q.h / 2 + 1; };
  const pts = [...A.filter((p) => inside(p, b)), ...B.filter((p) => inside(p, a))]; let x = 0, y = 0;
  if (pts.length) { for (const p of pts) { x += p[0]; y += p[1]; } x /= pts.length; y /= pts.length; } else { x = (a.x + b.x) / 2; y = (a.y + b.y) / 2; }
  return { d, nx, ny, x, y };
}
