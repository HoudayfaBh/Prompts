# Bring the GPT stills into one system: exact ink joins, side crops, light grade.
import numpy as np
from PIL import Image, ImageEnhance
INK = np.array([7, 24, 54], np.float32)  # #071836

def ink_edge(src, dst, top, frac):
    im = Image.open(src).convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    H = a.shape[0]
    n = int(H * frac)
    ramp = np.linspace(0, 1, n) ** 1.6  # 0 = untouched, 1 = exact ink
    if top:
        ramp = ramp[::-1]
        sl = slice(0, n)
    else:
        sl = slice(H - n, H)
    w = ramp[:, None, None]
    a[sl, :, :3] = a[sl, :, :3] * (1 - w) + INK * w
    a[sl, :, 3] = a[sl, :, 3] * (1 - w[..., 0]) + 255 * w[..., 0]
    Image.fromarray(np.uint8(np.clip(a, 0, 255))).save(dst)

ink_edge('gen/bank2.png', 'gen/bank_f.png', False, 0.16)
ink_edge('gen/ceiling.png', 'gen/ceiling_f.png', True, 0.12)

# side clusters cut from the bank, inner edge feathered
b = np.asarray(Image.open('gen/bank_f.png')).astype(np.float32)
H, W = b.shape[:2]
def side(x0, x1, dst, fade_right):
    c = b[:, x0:x1].copy()
    w = c.shape[1]
    f = np.ones(w, np.float32)
    k = int(w * 0.45)
    r = np.linspace(1, 0, k) ** 1.4
    if fade_right: f[w - k:] = r
    else: f[:k] = r[::-1]
    c[..., 3] *= f[None, :]
    # bottom fades out too, so the cluster floats in the ink
    k2 = int(H * 0.35)
    c[H - k2:, :, 3] *= (np.linspace(1, 0, k2) ** 1.2)[:, None]
    Image.fromarray(np.uint8(np.clip(c, 0, 255))).save(dst)
side(0, int(W * 0.42), 'gen/side_l.png', True)
side(int(W * 0.62), W, 'gen/side_r.png', False)

for s, d in [('gen/hero2.png', 'gen/hero_f.png'), ('gen/end.png', 'gen/end_f.png')]:
    im = Image.open(s).convert('RGB')
    im = ImageEnhance.Color(im).enhance(0.88 if 'hero' in s else 0.95)
    im.save(d)
print('done')
