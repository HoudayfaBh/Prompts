# Crop each hand to its ink, extend the sleeve to the left with a carved black band
# (long white gouge strokes, rough edges), and write a webp + geometry for the page.
import json, numpy as np
from PIL import Image, ImageDraw
OUT = '../../site/public/static/'
SCALE = 0.62
rng = np.random.default_rng(7)
meta = {}
for n in range(1, 9):
    im = Image.open(f'gen/h{n}.png').convert('RGBA')
    a = np.array(im)
    al = a[..., 3] > 24
    ys, xs = np.where(al)
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    al = a[..., 3] > 24
    h, w = al.shape
    edge = al[:, :6].any(1)
    r = np.where(edge)[0]
    s0, s1 = r.min(), r.max()
    ext = int(w * 1.1)
    E = Image.new('RGBA', (ext + 8, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(E)
    # rough band: top/bottom edges wander a few px
    xsamp = np.arange(0, ext + 9, 12)
    top = s0 + np.cumsum(rng.normal(0, .9, len(xsamp))).clip(-5, 5)
    bot = s1 + np.cumsum(rng.normal(0, .9, len(xsamp))).clip(-5, 5)
    poly = list(zip(xsamp, top)) + list(zip(xsamp[::-1], bot[::-1]))
    d.polygon(poly, fill=(14, 14, 16, 255))
    # gouge strokes: long tapered white lens shapes, mostly along the arm, a few diagonal
    band = s1 - s0
    for _ in range(int(ext / 22)):
        x = rng.uniform(-40, ext)
        y = rng.uniform(s0 + band * .12, s1 - band * .12)
        L = rng.uniform(60, 320)
        ang = rng.normal(0, .12) + (rng.random() < .25) * rng.choice([-.5, .5])
        wd = rng.uniform(1.5, 5.5)
        t = np.linspace(0, 1, 18)
        cx, cy = x + np.cos(ang) * L * t, y + np.sin(ang) * L * t + np.sin(t * 3.1) * rng.uniform(-6, 6)
        half = wd * np.sin(np.pi * t) ** .7
        nx, ny = -np.sin(ang), np.cos(ang)
        pts = list(zip(cx + nx * half, cy + ny * half)) + list(zip((cx - nx * half)[::-1], (cy - ny * half)[::-1]))
        d.polygon(pts, fill=(245, 243, 236, 255))
    E = np.array(E)
    # clip strokes to the band
    mask = np.array(Image.new('L', (ext + 8, h)))
    Mi = Image.new('L', (ext + 8, h), 0); ImageDraw.Draw(Mi).polygon(poly, fill=255)
    E[..., 3] = np.minimum(E[..., 3], np.array(Mi))
    E = E[:, :ext]  # band
    full = np.concatenate([E, np.zeros((h, w - 5, 4), np.uint8)], 1)
    base = Image.fromarray(full); base.alpha_composite(Image.fromarray(np.ascontiguousarray(a)), (ext - 5, 0)); full = np.array(base)
    W = full.shape[1]
    out = Image.fromarray(full).resize((int(W * SCALE), int(h * SCALE)), Image.LANCZOS)
    out.save(f'{OUT}h{n}.webp', quality=86, method=6)
    meta[f'h{n}'] = dict(w=out.width, h=out.height, pivot=round(float((s0 + s1) / 2 / h), 4), sleeve=round(ext / W, 4))
    print(n, meta[f'h{n}'])
json.dump(meta, open('hands.json', 'w'))
