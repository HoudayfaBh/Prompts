"""UNDERGROUND: generated stills -> web layers.

Run with a venv that has numpy, pillow and scipy:
    python art/underground/prep.py

Writes site/public/underground/<name>.webp (+ -s half size for phones) and
site/underground/art.json with each layer's pixel size.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = Path(__file__).parent
GEN = HERE / 'gen'
OUT = HERE.parents[1] / 'site' / 'public' / 'underground'
OUT.mkdir(parents=True, exist_ok=True)
meta = {}


def load(name):
    return Image.open(GEN / f'{name}.png')


def save(name, im, width=None, height=None, q=84):
    """Resize to a width or a height, write full and half size, record the size."""
    w, h = im.size
    if width:
        s = width / w
    elif height:
        s = height / h
    else:
        s = 1
    s = min(s, 1)
    full = im.resize((round(w * s), round(h * s)), Image.LANCZOS) if s < 1 else im
    full.save(OUT / f'{name}.webp', quality=q, method=6, exact=True)
    half = full.resize((max(1, full.width // 2), max(1, full.height // 2)), Image.LANCZOS)
    half.save(OUT / f'{name}-s.webp', quality=q - 4, method=6, exact=True)
    meta[name] = {'w': full.width, 'h': full.height}
    kb = (OUT / f'{name}.webp').stat().st_size // 1024
    print(f'{name:10s} {full.width}x{full.height}  {kb} kB')


def cutout(name, erode=2.0, pad=6, crop=None):
    """Transparent figure: pull the matte in past the paper fringe, trim, black under the edge."""
    im = load(name).convert('RGBA')
    a = np.asarray(im).astype(np.float32) / 255
    alpha = a[..., 3]
    # erode: a soft minimum keeps the inked outline and drops the halo outside it
    hard = ndi.minimum_filter(alpha, size=int(erode * 2 + 1))
    alpha = ndi.gaussian_filter(hard, 0.7)
    rgb = a[..., :3] * (alpha[..., None] > 0.02)
    out = np.dstack([rgb, alpha])
    ys, xs = np.where(alpha > 0.03)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    if crop:
        x0, y0, x1, y1 = crop
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(out.shape[1] - 1, x1 + pad), min(out.shape[0] - 1, y1 + pad)
    out = out[y0:y1 + 1, x0:x1 + 1]
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), 'RGBA')


# ---------------------------------------------------------------- 01 street
well = np.asarray(load('h_well').convert('RGB')).astype(np.float32) / 255
g = well[..., 1] - np.maximum(well[..., 0], well[..., 2])
key = np.clip((g - 0.12) / 0.3, 0, 1)                    # 1 inside the green opening
key = ndi.maximum_filter(key, size=5)                     # eat the green fringe
key = ndi.gaussian_filter(key, 0.8)
rgb = well.copy()
spill = key[..., None] > 0.01
rgb = np.where(spill, np.minimum(rgb, rgb[..., [0]] * 0 + rgb.min(axis=2, keepdims=True)), rgb)  # no green left at the rim
well_rgba = np.dstack([rgb, 1 - key])
ys, xs = np.where(key > 0.5)
H, W = key.shape
meta['opening'] = {'x0': xs.min() / W, 'x1': xs.max() / W, 'y0': ys.min() / H, 'y1': ys.max() / H}
save('well', Image.fromarray((np.clip(well_rgba, 0, 1) * 255).astype(np.uint8), 'RGBA'), width=2560)
save('city', load('h_city').convert('RGB'), width=1500)
save('man', cutout('h_man'), height=1000)

# ---------------------------------------------------------------- 02 descent
steps = load('d_steps').convert('RGB')
sa = np.asarray(steps).astype(np.float32) / 255
yel = ((np.minimum(sa[..., 0], sa[..., 1]) - sa[..., 2]) > 0.3).mean(axis=1)
rows = np.where(yel > 0.5)[0]
bands, s, p = [], rows[0], rows[0]
for y in rows[1:]:
    if y != p + 1:
        bands.append((s, p)); s = y
    p = y
bands.append((s, p))
top = (bands[0][0] + bands[0][1]) // 2
bot = (bands[-1][0] + bands[-1][1]) // 2
tile = steps.crop((0, top, steps.width, bot))             # cut through two yellow strips: the seam is flat colour
meta['stepsN'] = len(bands) - 1
save('steps', tile, width=2336, q=80)
save('walker', cutout('d_man'), height=1100)
save('shoe', cutout('d_shoe'), width=1100)
save('hand', cutout('d_hand', pad=0), width=1100)
save('face', cutout('d_face', crop=(600, 0, 1330, 800), pad=0), width=730)
save('side', cutout('d_face'), height=1100)

# ---------------------------------------------------------------- 03 platform
save('platform', load('p_plate').convert('RGB'), width=2560, q=82)
train = load('p_train').convert('RGBA').crop((244, 150, 2443, 1040))   # one car, joint to joint
save('train', train, width=2199, q=82)
save('front', cutout('p_front'), height=1100)
save('waiting', cutout('p_man'), height=1700)
save('eyes', load('p_eyes').convert('RGB'), width=2000, q=84)

# ---------------------------------------------------------------- 04 crew
for n in ['parka', 'work', 'vest']:
    src = f'c_{n}2' if (GEN / f'c_{n}2.png').exists() else f'c_{n}'
    save(n, cutout(src), height=1400)
save('squat', cutout('c_squat'), height=1000)

# ---------------------------------------------------------------- the pieces on their own, and up close
def pair(front, back, out, height):
    """A garment's front and back, trimmed to one shared box so the two stay in register."""
    box = None
    for n in (front, back):
        a = np.asarray(load(n).convert('RGBA'))[..., 3]
        ys, xs = np.where(a > 8)
        b = (xs.min(), ys.min(), xs.max(), ys.max())
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    save(f'{out}-f', cutout(front, crop=box, pad=4), height=height)
    save(f'{out}-b', cutout(back, crop=box, pad=4), height=height)


for n in ['work', 'parka', 'coach', 'vest']:
    pair(f'w_{n}_f', f'w_{n}_b', f'w-{n}', 1240)
for n, w in [('print', 1700), ('snap', 1080), ('hood', 960), ('quilt', 1080), ('cargo', 960), ('label', 1500)]:
    save(f'x-{n}', load(f'x_{n}').convert('RGB'), width=w, q=82)

# ---------------------------------------------------------------- 05 exit
save('exit', load('e_well').convert('RGB'), width=2560, q=82)
save('climb', cutout('e_man'), height=1000)

(HERE.parents[1] / 'site' / 'underground').mkdir(exist_ok=True)
(HERE.parents[1] / 'site' / 'underground' / 'art.json').write_text(json.dumps(meta, indent=1))
total = sum(f.stat().st_size for f in OUT.glob('*.webp') if not f.name.endswith('-s.webp'))
print(f'total {total / 1e6:.1f} MB (full size)')
