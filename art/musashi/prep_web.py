"""Matted orbit frames -> web assets for site/public/musashi.

- colour decontamination at the matte edge: F = (I - (1-a) B) / a, with B the studio
  backdrop estimated by normalised convolution of the pixels outside the figure
- one crop box for all frames (union of the figure, padded), anchored to the
  full 1920x1080 frame so the page can place it in frame coordinates
- hi: full source resolution, lo: half, both lossy WebP with alpha
Also prepares the plates (paper detail, ink layers, calligraphy, enso, seal).
"""
import json, os, glob
import numpy as np, cv2
from PIL import Image

OUT = '../../site/public/musashi'
os.makedirs(f'{OUT}/hi', exist_ok=True); os.makedirs(f'{OUT}/lo', exist_ok=True)
raw = sorted(glob.glob('seq/raw/*.png'))

def islands(a):
    """Zero matte islands that lie away from the figure (bits of studio wall)."""
    m = (a > 6).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    if n <= 2: return a
    big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    x, y, w, h = st[big, :4]
    x0, y0, x1, y1 = x - 60, y - 60, x + w + 60, y + h + 60
    for i in range(1, n):
        if i == big: continue
        cx, cy = st[i, 0] + st[i, 2] / 2, st[i, 1] + st[i, 3] / 2
        if not (x0 <= cx <= x1 and y0 <= cy <= y1): a[lab == i] = 0
    return a

# union box
x0 = y0 = 10**9; x1 = y1 = 0
for p in raw:
    a = islands(np.array(Image.open(p))[..., 3])
    ys, xs = np.where(a > 6)
    x0 = min(x0, xs.min()); x1 = max(x1, xs.max()); y0 = min(y0, ys.min()); y1 = max(y1, ys.max())
pad = 24
x0 = max(0, x0 - pad) & ~1; y0 = max(0, y0 - pad) & ~1
x1 = min(1920, x1 + pad); y1 = 1080
w = (x1 - x0 + 1) & ~1; h = y1 - y0
print('crop', x0, y0, w, h)

for i, p in enumerate(raw):
    im = np.array(Image.open(p))
    im[..., 3] = islands(im[..., 3])
    im = im.astype(np.float32) / 255
    rgb, a = im[..., :3], im[..., 3:4]
    bgw = (a < 0.02).astype(np.float32)
    k = (0, 0)
    num = cv2.GaussianBlur(rgb * bgw, k, 25)
    den = cv2.GaussianBlur(bgw[..., 0], k, 25)[..., None]
    B = num / np.maximum(den, 1e-4)
    F = (rgb - (1 - a) * B) / np.maximum(a, 0.06)
    edge = (a > 0.02) & (a < 0.98)
    F = np.where(edge, np.clip(F, 0, 1), rgb)
    # a matte value below ~4% is noise from the backdrop gradient
    a2 = np.clip((a - 0.03) / 0.97, 0, 1)
    out = np.concatenate([F, a2], -1)[y0:y0 + h, x0:x0 + w]
    img = Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA')
    img.save(f'{OUT}/hi/{i:03d}.webp', quality=82, alpha_quality=90, method=5)
    img.resize((w // 2, h // 2), Image.LANCZOS).save(f'{OUT}/lo/{i:03d}.webp', quality=70, alpha_quality=80, method=5)
    if i % 30 == 0: print(i)

json.dump({'count': len(raw), 'frame': [1920, 1080], 'box': [int(x0), int(y0), int(w), int(h)]},
          open(f'{OUT}/seq.json', 'w'))
