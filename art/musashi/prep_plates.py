"""Plates for site/public/musashi: ink density maps (black = no ink, white = full ink),
stored as greyscale JPEG/WebP so the page can tint them for day and dusk."""
import os
import numpy as np, cv2
from PIL import Image

OUT = '../../site/public/musashi'
os.makedirs(OUT, exist_ok=True)
P = 'plates/'

def lum(p):
    im = Image.open(p).convert('RGBA')
    a = np.array(im, np.float32) / 255
    rgb = a[..., :3] * a[..., 3:] + (1 - a[..., 3:])  # composite on white
    return rgb @ np.array([0.299, 0.587, 0.114], np.float32)

def ink(p):
    L = lum(p)
    white = np.percentile(L, 99.5)
    return np.clip(1 - L / white, 0, 1)

def save_grey(x, path, q=88):
    Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'L').save(path, quality=q)

def wrap(d, frac=0.18):
    """Make a horizontal panorama tile seamlessly by blending its tail into its head."""
    h, w = d.shape
    ov = int(w * frac)
    t = np.linspace(0, 1, ov, dtype=np.float32)[None, :]
    t = t * t * (3 - 2 * t)
    head = d[:, :ov] * t + d[:, w - ov:] * (1 - t)
    return np.concatenate([head, d[:, ov:w - ov]], 1)

# mountain layers
far = wrap(ink(P + 'far.png'))
far = cv2.resize(far, (3072, int(3072 * far.shape[0] / far.shape[1])), interpolation=cv2.INTER_AREA)
save_grey(far, f'{OUT}/far.jpg', 86)
near = wrap(ink(P + 'near.png'))
near = cv2.resize(near, (3840, int(3840 * near.shape[0] / near.shape[1])), interpolation=cv2.INTER_AREA)
save_grey(near, f'{OUT}/near.jpg', 88)
print('far', far.shape, 'near', near.shape)

# five characters -> atlas of five square cells
k = ink(P + 'kanji.png')
cols = (k > 0.25).sum(0)
on = cols > 2
runs = []; i = 0
while i < len(on):
    if on[i]:
        j = i
        while j < len(on) and (on[j] or (j + 40 < len(on) and on[j:j + 40].any())): j += 1
        runs.append((i, j)); i = j
    else:
        i += 1
runs = [r for r in runs if r[1] - r[0] > 80]
print('kanji runs', runs)
assert len(runs) == 5, runs
rows = np.where((k > 0.25).sum(1) > 2)[0]
y0, y1 = rows.min(), rows.max()
cell = 1024
atlas = np.zeros((cell, cell * 5), np.float32)
for n, (a, b) in enumerate(runs):
    g = k[max(0, y0 - 30):y1 + 30, max(0, a - 30):b + 30]
    s = (cell * 0.92) / max(g.shape)
    g = cv2.resize(g, (int(g.shape[1] * s), int(g.shape[0] * s)), interpolation=cv2.INTER_AREA)
    oy = (cell - g.shape[0]) // 2; ox = (cell - g.shape[1]) // 2
    atlas[oy:oy + g.shape[0], n * cell + ox:n * cell + ox + g.shape[1]] = g
save_grey(atlas, f'{OUT}/kanji.jpg', 90)

# enso
e = ink(P + 'enso.png')
save_grey(cv2.resize(e, (2048, 2048), interpolation=cv2.INTER_AREA), f'{OUT}/enso.jpg', 88)

# paper: keep only the fibre detail (high-pass of luminance), centred on 0.5
L = lum(P + 'paper.png')
L = cv2.resize(L, (2560, 1440), interpolation=cv2.INTER_AREA)
hp = L - cv2.GaussianBlur(L, (0, 0), 40)
hp = hp / (np.abs(hp).max() + 1e-6) * 0.5 + 0.5
save_grey(hp, f'{OUT}/paper.jpg', 84)

# seal: keep its own colours and alpha
s = Image.open(P + 'seal.png').convert('RGBA')
bb = s.getbbox(); s = s.crop(bb)
s.thumbnail((512, 512), Image.LANCZOS)
s.save(f'{OUT}/seal.png')
print('done')
