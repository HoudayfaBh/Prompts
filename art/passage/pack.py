"""Pack the plates for the site: key the window, trim cut-outs, make panoramas wrap, write WebP in two sizes."""
import json, sys
import numpy as np
from PIL import Image
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'site/public/passage/img'
OUT.mkdir(parents=True, exist_ok=True)
info = {}

def save(name, im, full=3840, small=1600):
    for suffix, w in (('', full), ('-s', small)):
        x = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        x.save(OUT / f'{name}{suffix}.webp', 'WEBP', quality=86 if suffix == '' else 82, method=6)
    info[name] = {'w': im.width, 'h': im.height, **info.get(name, {})}

def trim(im, pad=8):
    a = np.asarray(im)[:, :, 3]
    ys, xs = np.where(a > 24)
    box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad + 1, im.width), min(ys.max() + pad + 1, im.height))
    return im.crop(box)

def wrap(im, k):
    """Cross-fade the right k pixels into the left ones so the strip repeats without a seam."""
    a = np.asarray(im).astype(np.float32); W = a.shape[1]
    t = (np.arange(k) / k)[None, :, None]
    a[:, :k] = a[:, W - k:] * (1 - t) + a[:, :k] * t
    return Image.fromarray(a[:, :W - k].round().clip(0, 255).astype(np.uint8))

# The compartment: chroma green window -> alpha, with the green spill taken out of the rim.
c = np.asarray(Image.open('compartment.png').convert('RGB')).astype(np.float32)
r, g, b = c[..., 0], c[..., 1], c[..., 2]
green = np.clip((g - np.maximum(r, b) - 40) / 90, 0, 1)
alpha = 1 - green
c[..., 1] = np.where(green > 0, np.minimum(g, np.maximum(r, b) * 1.05), g)
ys, xs = np.where(green > 0.9)
info['compartment'] = {'window': [xs.min() / c.shape[1], ys.min() / c.shape[0], xs.max() / c.shape[1], ys.max() / c.shape[0]]}
rgba = np.dstack([c, alpha * 255]).round().clip(0, 255).astype(np.uint8)
save('compartment', Image.fromarray(rgba))

for n in ('hall', 'viaduct', 'arrival', 'border'):
    save(n, Image.open(f'{n}.png').convert('RGB'))
for n in ('vines', 'lake', 'town', 'cliffs'):
    save(n, Image.open(f'{n}.png').convert('RGB'), full=1600, small=900)
save('far', wrap(Image.open('far.png').convert('RGB'), 320), full=2688, small=1400)
save('mid', wrap(Image.open('mid.png').convert('RGBA'), 260), full=2688, small=1400)
save('loco', trim(Image.open('loco.png').convert('RGBA')), full=1800, small=1000)
save('traveller', trim(Image.open('traveller.png').convert('RGBA')), full=1300, small=700)
save('train', trim(Image.open('train.png').convert('RGBA')), full=3840, small=1800)
save('harbour', Image.open('harbour.png').convert('RGB'))
save('liner', trim(Image.open('liner.png').convert('RGBA')), full=3840, small=1800)
save('crowd', trim(Image.open('crowd.png').convert('RGBA')), full=3200, small=1500)

json.dump(info, open(Path(__file__).parent / 'plates.json', 'w'), indent=1)
print(json.dumps(info, indent=1))
