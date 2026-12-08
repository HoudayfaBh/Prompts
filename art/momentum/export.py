# Exports MOMENTUM's portraits to site/public/momentum as WebP (full + "-s" for phones).
# Cut-outs are cropped to their figure (bottom edge kept, it is the frame's bottom); card portraits get a light shared grade.
# Run with a venv that has pillow + numpy:  python art/momentum/export.py
from pathlib import Path
import numpy as np
from PIL import Image

here = Path(__file__).parent
gen = here / 'gen'
out = here.parent.parent / 'site' / 'public' / 'momentum'
out.mkdir(parents=True, exist_ok=True)


def grade(im, amt=0.10):
    """Cool the shadows towards deep teal, keep skin warm: a shared look for every card."""
    a = np.asarray(im).astype(np.float32) / 255
    rgb = a[..., :3]
    lum = (rgb @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    teal = np.array([0.05, 0.21, 0.20])
    w = amt * (1 - lum) ** 2
    rgb = rgb * (1 - w) + teal * w
    a[..., :3] = rgb
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), im.mode)


def cut(name, src, h_full, h_small):
    im = Image.open(gen / src).convert('RGBA')
    al = np.asarray(im)[..., 3]
    ys, xs = np.where(al > 8)
    pad = 12
    box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.width, xs.max() + pad), im.height)
    im = grade(im.crop(box), 0.06)
    for suffix, h in (('', h_full), ('-s', h_small)):
        r = im.resize((round(im.width * h / im.height), h), Image.LANCZOS) if im.height > h else im
        r.save(out / f'{name}{suffix}.webp', 'WEBP', quality=86, method=6)
        print(name + suffix, r.size)


def card(name, src, w_full, w_small):
    im = grade(Image.open(gen / src).convert('RGB'), 0.12)
    for suffix, w in (('', w_full), ('-s', w_small)):
        r = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        r.save(out / f'{name}{suffix}.webp', 'WEBP', quality=84, method=6)
        print(name + suffix, r.size)


for n in ['hero', 't_design', 't_build', 't_motion', 't_brand']:
    cut(n.replace('_', '-'), n + '.png', 2048, 1100)
for n in ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']:
    if (gen / f'{n}.png').exists():
        card(n, n + '.png', 720, 420)
