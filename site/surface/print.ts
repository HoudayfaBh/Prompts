import * as THREE from 'three';

/** Sets the page's type on the sheet itself. Layout comes from the real (invisible) DOM, so text stays selectable by assistive tech and links stay links. */
export class Print {
  readonly canvas = document.createElement('canvas');
  readonly texture = new THREE.CanvasTexture(this.canvas);
  private ctx = this.canvas.getContext('2d')!;
  constructor(aniso: number) { this.texture.anisotropy = aniso; this.texture.generateMipmaps = true; this.texture.minFilter = THREE.LinearMipmapLinearFilter; }
  set(w: number, h: number, dpr: number) {
    const k = Math.min(4096 / Math.max(w, h), Math.max(2, dpr * 1.25)), W = Math.round(w * k), H = Math.round(h * k);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; this.texture.dispose(); }
    const c = this.ctx; c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
    document.querySelectorAll<HTMLElement>('[data-print]').forEach((el) => {
      const s = getComputedStyle(el); if (s.display === 'none' || !el.offsetParent) return;
      c.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      if ('letterSpacing' in c) (c as unknown as { letterSpacing: string }).letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
      const r = el.getBoundingClientRect(), m = c.measureText(el.textContent!), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent;
      c.globalAlpha = +(el.dataset.print || 1);
      c.fillText(el.textContent!, r.left, r.top + (r.height - a - d) / 2 + a);
    });
    c.globalAlpha = 1; this.texture.needsUpdate = true;
    return new THREE.Vector2(W, H);
  }
}
