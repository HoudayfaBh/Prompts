"""Lens-dream treatment, modelled on the reference portrait:
a sharp focal zone; outside it a radial (zoom) smear that grows with distance, with red and blue
pulled apart in proportion (colour bends at the edges); creamy gaussian softening on top;
optional soft light-leak blobs; a faint milky veil in the transition; fine grain.

usage: refract.py in out W fx fy rx ry [leaks]
  W      output width in px
  fx fy  focal centre (fractions of width/height)
  rx ry  sharp-zone radii (fractions of width / height)
  leaks  optional 'x,y,r,R,G,B,a;...' (fractions; colour 0-255; alpha 0-1)
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

src, dst = sys.argv[1], sys.argv[2]
OW = int(sys.argv[3])
fx, fy, rx, ry = map(float, sys.argv[4:8])
leaks = sys.argv[8] if len(sys.argv) > 8 else ''

im = Image.open(src).convert('RGB')
im = im.resize((OW, round(im.height * OW / im.width)), Image.LANCZOS)
a = np.asarray(im).astype(np.float32) / 255.0
H, W, _ = a.shape

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
cx, cy = fx * W, fy * H
vx, vy = xx - cx, yy - cy
d = np.sqrt((vx / (rx * W)) ** 2 + (vy / (ry * H)) ** 2)   # 1 = edge of the sharp zone


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


k = ss(0.75, 2.6, d)            # 0 in the sharp zone -> 1 far out
s = 0.16 * k ** 1.35            # zoom-smear length as a fraction of the radius
ca = 0.018 * k ** 1.6           # channel split grows faster at the very edge

N = 22
ts = np.linspace(-0.35, 1.0, N, dtype=np.float32)  # mostly outward, like a zoom pull
out = np.zeros_like(a)
for ch, cs in ((0, 1.0), (1, 0.0), (2, -1.0)):
    acc = np.zeros((H, W), np.float32)
    for t in ts:
        f = 1.0 + t * s + cs * ca
        qx = cx + vx * f
        qy = cy + vy * f
        acc += map_coordinates(a[..., ch], [qy, qx], order=1, mode='nearest')
    out[..., ch] = acc / N

# creamy softening that also grows outward (two levels)
g1 = np.stack([gaussian_filter(out[..., c], W * 0.004) for c in range(3)], -1)
g2 = np.stack([gaussian_filter(out[..., c], W * 0.014) for c in range(3)], -1)
m1 = ss(0.6, 1.5, d)[..., None]
m2 = ss(1.3, 2.8, d)[..., None]
res = a + (out - a) * ss(0.55, 1.2, d)[..., None]
res = res + (g1 - res) * m1 * 0.85
res = res + (g2 - res) * m2

# light leaks: big soft out-of-focus colour, screened
for spec in [x for x in leaks.split(';') if x.strip()]:
    lx, ly, lr, R, G, B, al = map(float, spec.split(','))
    dd = np.sqrt(((xx - lx * W) / (lr * W)) ** 2 + ((yy - ly * H) / (lr * W)) ** 2)
    w = (np.exp(-dd * dd * 2.2) * abs(al))[..., None]
    col = np.array([R, G, B], np.float32) / 255.0
    if al >= 0:
        res = 1 - (1 - res) * (1 - col * w)      # light: screen
    else:
        res = res + (col - res) * w             # dark out-of-focus mass: lay the colour over

# bloom from the brightest areas
lum = res @ np.array([0.3, 0.59, 0.11], np.float32)
hi = res * ss(0.62, 0.95, lum)[..., None]
glow = np.stack([gaussian_filter(hi[..., c], W * 0.02) for c in range(3)], -1)
res = 1 - (1 - res) * (1 - glow * 0.45)

# fine grain
rng = np.random.default_rng(3)
res = np.clip(res + rng.normal(0, 0.014, (H, W, 1)).astype(np.float32), 0, 1)
Image.fromarray((res * 255 + 0.5).astype(np.uint8)).save(dst)
print('ok', dst, W, H)
