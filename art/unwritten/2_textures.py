"""The generated pictures -> site/public/unwritten. Run again whenever a picture is replaced."""
import numpy as np, cv2, os
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
OUT = '../../site/public/unwritten/'
def wrap(a, k=0.12):
    """make a flat texture tile: cross-fade each edge into the opposite one"""
    a = a.astype('f4'); h, w = a.shape[:2]; bx, by = int(w * k), int(h * k)
    r = np.linspace(0, 1, bx)[None, :, None]; r = r * r * (3 - 2 * r); b = a[:, :w - bx].copy(); b[:, :bx] = a[:, :bx] * r + a[:, w - bx:] * (1 - r); a = b
    r = np.linspace(0, 1, by)[:, None, None]; r = r * r * (3 - 2 * r); b = a[:h - by].copy(); b[:by] = a[:by] * r + a[h - by:] * (1 - r); return b
def flat(a, s=0.16):
    """take the large stains out, keep the grain"""
    L = a.mean(2, keepdims=True); k = int(a.shape[0] * s) | 1; low = cv2.GaussianBlur(np.pad(L[..., 0], k, mode='wrap'), (0, 0), k / 2)[k:-k, k:-k, None]; return a * (0.35 + 0.65 * L.mean() / np.maximum(low, 1))
def save(a, name, size=None, q=84):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype('u1'))
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(OUT + name, quality=q, method=6); print(name, im.size, os.path.getsize(OUT + name) // 1024, 'KB')
load = lambda n: np.array(Image.open(n).convert('RGB'))
    a = load(f); h, w = a.shape[0] // 2, a.shape[1] // 2; m = int(w * .03)
    for j in (0, 1):
# the engravings: trimmed, stood on their base, colour bled outwards past the cut so the edge never shows a halo
import json; meta = {}
for p in ['door', 'tree', 'ladder', 'moon', 'chair', 'window', 'bird', 'boat', 'tower', 'stair', 'clock', 'mountain']:
    a = np.array(Image.open(f'pop_{p}.png').convert('RGBA')); al = a[..., 3]; ys, xs = np.where(al > 100); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    a = a[y0:y1, x0:x1]; pad = 20; b = np.zeros((a.shape[0] + pad, a.shape[1] + 2 * pad, 4), 'u1'); b[pad:, pad:-pad] = a; a = b
    al = cv2.GaussianBlur(a[..., 3], (0, 0), 0.8); solid = (a[..., 3] > 235).astype('u1'); rgb = a[..., :3].astype('f4') * solid[..., None]; w = solid.astype('f4')
    for s in (1.5, 4, 12): bl, bw = cv2.GaussianBlur(rgb, (0, 0), s), cv2.GaussianBlur(w, (0, 0), s); f = (w < .5) & (bw > 1e-3); rgb[f] = (bl / np.maximum(bw, 1e-4)[..., None])[f]; w[f] = 1
    rgb[w < .5] = (236, 224, 198); H = 1152 if a.shape[0] >= a.shape[1] else 900; k = H / a.shape[0]
    save(Image.fromarray(np.dstack([rgb.clip(0, 255).astype('u1'), al])), f'pop-{p}.webp', (round(a.shape[1] * k), H), 84); meta[p] = round(a.shape[1] / a.shape[0], 4)
print(json.dumps(meta))
